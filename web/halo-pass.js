// Screen-space halo (Jordan's outline style D): the board darkens in a soft 2-art-pixel band round every piece.
// The frame and a characters-only mask are both rendered at art resolution into textures of ours; this pass then
// draws the frame to the canvas, multiplying board pixels next to a piece by `inner` (1 px) or `outer` (2 px).
// A pixel counts as a piece where the mask drew something and the frame shows that same colour, so pieces hidden
// behind the frame's rails, or the rails in front of them, never cast a ring.
const VS = `#version 300 es
void main() { vec2 p = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4. - 1.; gl_Position = vec4(p, 0, 1); }`;
const FS = `#version 300 es
precision highp float;
uniform sampler2D u_main, u_mask;
uniform vec2 u_inner;   // x: 1-px band multiplier, y: 2-px band multiplier
uniform int u_debug;
uniform vec3 u_bg;      // the mask renderer's empty background (palette 0)
out vec4 color;
bool piece(ivec2 q) {
  ivec2 s = textureSize(u_main, 0);
  if (any(lessThan(q, ivec2(0))) || any(greaterThanEqual(q, s))) return false;
  vec4 k = texelFetch(u_mask, q, 0);
  return k.a > .5 && distance(k.rgb, texelFetch(u_main, q, 0).rgb) < .02;
}
// where the mask drew nothing: only these pixels are ever darkened, so a piece's own pixels never are, even where the
// two renders disagree by a shade (that disagreement flickered as dark specks inside the pieces)
bool empty(ivec2 q) { return distance(texelFetch(u_mask, q, 0).rgb, u_bg) < .01; }
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec4 c = texelFetch(u_main, p, 0);
  if (u_debug == 1) { vec4 k = texelFetch(u_mask, p, 0); color = vec4(k.rgb, 1) * k.a + vec4(0,0,.5,1) * (1. - k.a); return; }
  if (!empty(p)) { color = c; return; }
  float k = 1.;
  for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) {
    int d2 = x * x + y * y;
    if (d2 == 0 || d2 > 5) continue;            // a round 2-px disc: the corners stay open
    if (piece(p + ivec2(x, y))) k = min(k, max(abs(x), abs(y)) <= 1 ? u_inner.x : u_inner.y);
  }
  color = vec4(c.rgb * k, 1);
}`;

export function createHaloPass(gl, { inner = 0.45, outer = 0.72, background = 0x0b0d14 } = {}) {
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
  const vao = gl.createVertexArray();
  const U = n => gl.getUniformLocation(prog, n);
  const uMain = U('u_main'), uMask = U('u_mask'), uInner = U('u_inner'), uDebug = U('u_debug'), uBg = U('u_bg');
  const make = () => ({ framebuffer: gl.createFramebuffer(), tex: gl.createTexture(), width: 0, height: 0 });
  const main = make(), mask = make();
  function size(t, w, h) {
    if (t.width === w && t.height === h) return;
    const prevTex = gl.getParameter(gl.TEXTURE_BINDING_2D), prevFb = gl.getParameter(gl.FRAMEBUFFER_BINDING);
    gl.bindTexture(gl.TEXTURE_2D, t.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]])
      gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.bindFramebuffer(gl.FRAMEBUFFER, t.framebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.tex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, prevFb); gl.bindTexture(gl.TEXTURE_2D, prevTex);
    t.width = w; t.height = h;
  }
  return {
    // the two draw targets for renderer.render(world, { target }), sized to this frame's art grid
    targets(w, h) {
      size(main, w, h); size(mask, w, h);
      // the mask starts transparent, so empty pixels read alpha 0 even if the renderer leaves them alone
      gl.bindFramebuffer(gl.FRAMEBUFFER, mask.framebuffer); gl.viewport(0, 0, w, h);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      return { main: { framebuffer: main.framebuffer, width: w, height: h }, mask: { framebuffer: mask.framebuffer, width: w, height: h } };
    },
    // the mask from another canvas (a renderer of its own, in its own WebGL context), copied up as the mask texture;
    // a canvas's rows run top-down, a framebuffer's bottom-up, so it is flipped on the way
    maskFrom(source) {
      const prevTex = gl.getParameter(gl.TEXTURE_BINDING_2D), flip = gl.getParameter(gl.UNPACK_FLIP_Y_WEBGL);
      gl.bindTexture(gl.TEXTURE_2D, mask.tex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, source);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, flip);
      gl.bindTexture(gl.TEXTURE_2D, prevTex);
      mask.width = source.width; mask.height = source.height;
    },
    // draw the halo'd frame to the canvas (which is the art grid's size; CSS does the pixelated upscale)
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
      for (const [unit, t] of [[0, main.tex], [1, mask.tex]]) {
        gl.activeTexture(gl.TEXTURE0 + unit); saved.push(gl.getParameter(gl.TEXTURE_BINDING_2D)); gl.bindTexture(gl.TEXTURE_2D, t);
      }
      gl.uniform1i(uMain, 0); gl.uniform1i(uMask, 1); gl.uniform2f(uInner, inner, outer); gl.uniform1i(uDebug, debug);
      gl.uniform3f(uBg, (background >> 16 & 255) / 255, (background >> 8 & 255) / 255, (background & 255) / 255);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      for (const [unit, t] of saved.entries()) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); }
      gl.activeTexture(prevUnit); gl.bindVertexArray(prevVao); gl.useProgram(prevProg);
    }
  };
}
