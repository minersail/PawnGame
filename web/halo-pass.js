// Screen-space halo (Jordan's outline style D): the board darkens in a soft 2-art-pixel band round every piece.
// The frame renders at art resolution into a texture of ours; this pass then draws it to the canvas, multiplying
// pixels next to a piece by `inner` (1 px) or `outer` (2 px).
// Which pixels are pieces comes from the renderer's own ownership pass: for every art pixel it records the splat that
// won it (its index + 1, 24-bit, in rgb), and hands that texture out mid-frame through the render-graph owner hook.
// A lookup texture says which splat indices are pieces. No colours are compared, so the board, palette or lighting can
// change freely; a piece hidden behind the frame's rails owns no pixels there and casts no ring.
// Instanced splats (the board) report indices at or past world.count, so they never read as pieces.
const VS = `#version 300 es
void main() { vec2 p = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4. - 1.; gl_Position = vec4(p, 0, 1); }`;
const FS = `#version 300 es
precision highp float;
precision highp usampler2D;
uniform sampler2D u_main, u_owner;
uniform usampler2D u_pieces;   // one byte per splat, PIECE_W wide: 1 where the splat belongs to a piece
uniform int u_count;           // splats in the lookup
uniform vec2 u_inner;          // x: 1-px band multiplier, y: 2-px band multiplier
uniform int u_debug;
out vec4 color;
bool piece(ivec2 q) {
  ivec2 s = textureSize(u_owner, 0);
  if (any(lessThan(q, ivec2(0))) || any(greaterThanEqual(q, s))) return false;
  ivec3 b = ivec3(round(texelFetch(u_owner, q, 0).rgb * 255.));
  int ix = b.r + b.g * 256 + b.b * 65536 - 1;
  if (ix < 0 || ix >= u_count) return false;
  return texelFetch(u_pieces, ivec2(ix % ${4096}, ix / ${4096}), 0).r > 0u;
}
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec4 c = texelFetch(u_main, p, 0);
  if (piece(p)) { color = u_debug == 1 ? vec4(1) : c; return; }
  if (u_debug == 1) { color = vec4(c.rgb * .25, 1); return; }
  float k = 1.;
  for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) {
    int d2 = x * x + y * y;
    if (d2 == 0 || d2 > 5) continue;            // a round 2-px disc: the corners stay open
    if (piece(p + ivec2(x, y))) k = min(k, max(abs(x), abs(y)) <= 1 ? u_inner.x : u_inner.y);
  }
  color = vec4(c.rgb * k, 1);
}`;
const PIECE_W = 4096;

export function createHaloPass(gl, { inner = 0.45, outer = 0.72 } = {}) {
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
  const vao = gl.createVertexArray();
  const U = n => gl.getUniformLocation(prog, n);
  const uMain = U('u_main'), uOwner = U('u_owner'), uPieces = U('u_pieces'), uCount = U('u_count'), uInner = U('u_inner'), uDebug = U('u_debug');
  const main = { framebuffer: gl.createFramebuffer(), tex: gl.createTexture(), width: 0, height: 0 };
  const pieces = gl.createTexture();
  let count = 0, owner = null;
  const nearest = () => {
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]])
      gl.texParameteri(gl.TEXTURE_2D, k, v);
  };
  function size(w, h) {
    if (main.width === w && main.height === h) return;
    const prevTex = gl.getParameter(gl.TEXTURE_BINDING_2D), prevFb = gl.getParameter(gl.FRAMEBUFFER_BINDING);
    gl.bindTexture(gl.TEXTURE_2D, main.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    nearest();
    gl.bindFramebuffer(gl.FRAMEBUFFER, main.framebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, main.tex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, prevFb); gl.bindTexture(gl.TEXTURE_2D, prevTex);
    main.width = w; main.height = h;
  }
  return {
    // which world splats are pieces (one byte each, 1 = piece); upload once after the bake
    setPieces(isPiece) {
      count = isPiece.length;
      const rows = Math.max(1, Math.ceil(count / PIECE_W)), data = new Uint8Array(rows * PIECE_W);
      data.set(isPiece);
      const prevTex = gl.getParameter(gl.TEXTURE_BINDING_2D), align = gl.getParameter(gl.UNPACK_ALIGNMENT);
      gl.bindTexture(gl.TEXTURE_2D, pieces);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8UI, PIECE_W, rows, 0, gl.RED_INTEGER, gl.UNSIGNED_BYTE, data);
      nearest();
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, align); gl.bindTexture(gl.TEXTURE_2D, prevTex);
    },
    // the draw target for renderer.render(world, { target }), sized to this frame's art grid
    target(w, h) { size(w, h); owner = null; return { framebuffer: main.framebuffer, width: w, height: h }; },
    // for renderer.render's [graphOwner] frame hook: keeps this frame's ownership texture (valid until the next render)
    owner(scene, texture) { owner = texture; },
    // draw the halo'd frame to the canvas (which is the art grid's size; CSS does the pixelated upscale).
    // Returns false (drawing the plain frame) if the renderer handed out no ownership texture this frame.
    composite({ debug = 0 } = {}) {
      const prevProg = gl.getParameter(gl.CURRENT_PROGRAM), prevVao = gl.getParameter(gl.VERTEX_ARRAY_BINDING);
      const prevUnit = gl.getParameter(gl.ACTIVE_TEXTURE);
      // the renderer only sizes the canvas when it draws to it, which it no longer does: size it here, or the frame stretches
      if (gl.canvas.width !== main.width) gl.canvas.width = main.width;
      if (gl.canvas.height !== main.height) gl.canvas.height = main.height;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, main.width, main.height);
      gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.SCISSOR_TEST); gl.disable(gl.STENCIL_TEST);
      gl.useProgram(prog); gl.bindVertexArray(vao);
      const saved = [];
      for (const [unit, t] of [[0, main.tex], [1, owner], [2, pieces]]) {
        gl.activeTexture(gl.TEXTURE0 + unit); saved.push(gl.getParameter(gl.TEXTURE_BINDING_2D)); gl.bindTexture(gl.TEXTURE_2D, t);
      }
      gl.uniform1i(uMain, 0); gl.uniform1i(uOwner, 1); gl.uniform1i(uPieces, 2);
      gl.uniform1i(uCount, owner ? count : 0);   // no ownership texture: nothing reads as a piece, the frame draws plain
      gl.uniform2f(uInner, inner, outer); gl.uniform1i(uDebug, debug);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      for (const [unit, t] of saved.entries()) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); }
      gl.activeTexture(prevUnit); gl.bindVertexArray(prevVao); gl.useProgram(prevProg);
      return !!owner;
    }
  };
}
