// The frame pass: merges the still board (rendered once into a big picture of ours) with the live pieces (rendered each
// frame without the board), adds the desk lamp's pool as a 2D glow on the board, and draws the screen-space halo
// (Jordan's outline style D: the board darkens in a soft 2-art-pixel band round every piece).
//
// Which pixels are live, and where they are in depth, comes from the renderer's own ownership pass: for every art
// pixel it records the splat that won it (index + 1, 24-bit, in rgb) and that splat's depth (24-bit, in rgb, alpha set
// where anything was drawn), handed out mid-frame through the render-graph owner hook. Depth is decoded to a position
// along the camera's back axis, so the board picture (rendered from another camera position) and the live frame
// compare directly: a live pixel shows unless the board is nearer there by more than DEPTH_SLACK (the frame's rails in
// front of a piece). A lookup texture says which world splats are pieces, for the halo.
// The camera never turns and moves in whole art pixels, so the board picture lines up with the live frame by a whole-
// pixel shift.
const VS = `#version 300 es
void main() { vec2 p = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4. - 1.; gl_Position = vec4(p, 0, 1); }`;
const FS = `#version 300 es
precision highp float;
precision highp usampler2D;
uniform sampler2D u_main, u_owner, u_ldepth, u_board, u_bdepth;
uniform usampler2D u_pieces;   // one byte per world splat, 4096 wide: 1 where the splat belongs to a piece, 2 the player's
uniform int u_count;           // world splats (live owners are below this)
uniform ivec2 u_shift;         // live pixel + shift = the same spot in the board picture
uniform vec3 u_lrange, u_brange;   // near, far, eye along the back axis: live frame and board picture
uniform vec2 u_inner;          // halo: x 1-px band multiplier, y 2-px band multiplier
uniform int u_halo, u_debug, u_full;   // u_full: the live frame has the board in it (no board picture this frame)
uniform vec4 u_glow;           // lamp: x art px in world units, y sin(pitch), z lamp foot below the screen centre, w gain
uniform vec4 u_glowAt;         // x,y screen centre (art px), z lamp height, w lamp reach
uniform vec3 u_lamp;           // lamp colour, linear
out vec4 color;
const float DEPTH_SLACK = 0.15;
int ownerAt(ivec2 q) {
  ivec2 s = textureSize(u_owner, 0);
  if (any(lessThan(q, ivec2(0))) || any(greaterThanEqual(q, s))) return -1;
  ivec3 b = ivec3(round(texelFetch(u_owner, q, 0).rgb * 255.));
  return b.r + b.g * 256 + b.b * 65536 - 1;
}
// position along the back axis (bigger is nearer the camera); false where nothing was drawn
bool along(sampler2D t, ivec2 q, vec3 r, out float at) {
  ivec2 s = textureSize(t, 0);
  q = clamp(q, ivec2(0), s - 1);
  vec4 v = texelFetch(t, q, 0);
  float packed = dot(round(v.rgb * 255.), vec3(1., 256., 65536.));
  at = r.z - (r.x + (r.y - r.x) * packed / 16777215.);
  return v.a > .5;
}
// the live splat that shows at q (its index), or -1 where the board shows
int live(ivec2 q) {
  int ix = ownerAt(q);
  if (ix < 0 || ix >= u_count) return -1;
  if (u_full == 1) return ix;
  float l, b;
  if (!along(u_ldepth, q, u_lrange, l)) return -1;
  if (along(u_bdepth, q + u_shift, u_brange, b) && b > l + DEPTH_SLACK) return -1;
  return ix;
}
bool piece(ivec2 q) {
  int ix = live(q);
  return ix >= 0 && texelFetch(u_pieces, ivec2(ix % 4096, ix / 4096), 0).r > 0u;
}
vec3 lin(vec3 c) { return mix(c / 12.92, pow((c + .055) / 1.055, vec3(2.4)), step(.04045, c)); }
vec3 srgb(vec3 c) { return mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c)); }
const float BAYER[16] = float[16](0., 8., 2., 10., 12., 4., 14., 6., 3., 11., 1., 9., 15., 7., 13., 5.);
// the lamp's pool on the board: the lamp hangs over the camera target, so its pool is fixed on the screen. The board
// is taken as flat at y = 0; the light steps in eighths with an ordered dither tied to the board picture's pixels, so
// the pattern scrolls with the board instead of crawling over it
vec3 glow(vec3 c, ivec2 p, ivec2 bp) {
  if (u_glow.w <= 0.) return c;
  vec2 o = (vec2(p) + .5 - u_glowAt.xy) * u_glow.x;
  float s = (o.y + u_glow.z) / u_glow.y;          // ground distance into the screen from the lamp's foot
  float d = sqrt(o.x * o.x + s * s + u_glowAt.z * u_glowAt.z);
  float fade = max(0., 1. - d / u_glowAt.w);
  float light = u_glow.w * fade * fade * (.2 + .8 * u_glowAt.z / d);   // the falloff of the stage's own lamps
  float t = (BAYER[(bp.y & 3) * 4 + (bp.x & 3)] + .5) / 16.;
  light = floor(light * 8. + t) / 8.;
  return srgb(min(vec3(1), lin(c) * (vec3(1) + light * u_lamp)));
}
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy), bp = p + u_shift;
  int ix = live(p);
  vec4 c;
  if (ix >= 0 || u_full == 1) c = texelFetch(u_main, p, 0);
  else c = vec4(glow(texelFetch(u_board, clamp(bp, ivec2(0), textureSize(u_board, 0) - 1), 0).rgb, p, bp), 1);
  // the player behind something on the board (a wall): shown through it as a 50% checker, so it is never lost
  int ox = ownerAt(p);
  if (ix < 0 && u_full == 0 && ox >= 0 && ox < u_count && ((p.x + p.y) & 1) == 0
      && texelFetch(u_pieces, ivec2(ox % 4096, ox / 4096), 0).r == 2u) { color = vec4(texelFetch(u_main, p, 0).rgb, 1); return; }
  if (u_debug == 1) { color = ix >= 0 ? (piece(p) ? vec4(1) : vec4(1, .3, .3, 1)) : vec4(c.rgb * .25, 1); return; }
  if (u_halo == 0 || (ix >= 0 && texelFetch(u_pieces, ivec2(ix % 4096, ix / 4096), 0).r > 0u)) { color = vec4(c.rgb, 1); return; }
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
  const U = {};
  for (const n of ['u_main', 'u_owner', 'u_ldepth', 'u_board', 'u_bdepth', 'u_pieces', 'u_count', 'u_shift', 'u_lrange', 'u_brange',
    'u_inner', 'u_halo', 'u_debug', 'u_full', 'u_glow', 'u_glowAt', 'u_lamp']) U[n] = gl.getUniformLocation(prog, n);
  const nearest = () => {
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]])
      gl.texParameteri(gl.TEXTURE_2D, k, v);
  };
  const surface = () => ({ framebuffer: gl.createFramebuffer(), tex: gl.createTexture(), width: 0, height: 0 });
  const main = surface(), tile = surface(), reader = gl.createFramebuffer();
  // board pictures by key (one per zoom step), each with its depth and range; `board` is the one in use
  const boards = new Map();
  let board = null;
  const pieces = gl.createTexture();
  let count = 0, owner = null, liveDepth = null, liveRange = null;
  function size(t, w, h) {
    if (t.width === w && t.height === h) return;
    const prevTex = gl.getParameter(gl.TEXTURE_BINDING_2D), prevFb = gl.getParameter(gl.FRAMEBUFFER_BINDING);
    gl.bindTexture(gl.TEXTURE_2D, t.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    nearest();
    gl.bindFramebuffer(gl.FRAMEBUFFER, t.framebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.tex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, prevFb); gl.bindTexture(gl.TEXTURE_2D, prevTex);
    t.width = w; t.height = h;
  }
  // near, far, and the eye's position along the back axis, from the camera the renderer drew with
  const rangeOf = view => [view.depthRange[0], view.depthRange[1],
    view.eye[0] * view.view[2] + view.eye[1] * view.view[6] + view.eye[2] * view.view[10]];
  const hook = fn => Object.assign(fn, { depth: true });
  function copyInto(source, dest, x, y, w, h) {
    const prevTex = gl.getParameter(gl.TEXTURE_BINDING_2D), prevRead = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, reader);
    gl.framebufferTexture2D(gl.READ_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, source, 0);
    gl.readBuffer(gl.COLOR_ATTACHMENT0);
    gl.bindTexture(gl.TEXTURE_2D, dest);
    gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, x, y, 0, 0, w, h);
    gl.bindTexture(gl.TEXTURE_2D, prevTex); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, prevRead);
  }
  return {
    // which world splats are pieces (one byte each, 1 = piece); upload once after the bake. Its length is the
    // world's splat count: live owners are below it, the board's instanced splats at or past it.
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
    // The board picture is assembled from tiles, each rendered at the live frame's size with the same camera distance
    // (so depth means the same thing in every tile and in the live frame). boardSize(w, h) sizes the picture; then for
    // each tile, renderer.render(world, { target: tileTarget(w, h), [graphOwner]: tileHook(x, y), ... }) and
    // placeTile(x, y) copy it into the picture at (x, y).
    // Several pictures can be kept, by key (one per zoom step): boardSize(w, h, key) starts one (or resizes it) and
    // makes it the one tiles go into and composite draws; useBoard(key) switches to a kept one; dropBoards() frees them.
    boardSize(w, h, key = '') {
      let b = boards.get(key);
      if (!b) { b = { ...surface(), depth: gl.createTexture(), range: null }; boards.set(key, b); }
      board = b;
      size(b, w, h); b.range = null;
      const prevTex = gl.getParameter(gl.TEXTURE_BINDING_2D);
      gl.bindTexture(gl.TEXTURE_2D, b.depth);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      nearest(); gl.bindTexture(gl.TEXTURE_2D, prevTex);
    },
    hasBoard: key => boards.has(key),
    useBoard(key) { board = boards.get(key) ?? null; return !!board; },
    dropBoards() {
      for (const b of boards.values()) { gl.deleteTexture(b.tex); gl.deleteTexture(b.depth); gl.deleteFramebuffer(b.framebuffer); }
      boards.clear(); board = null;
    },
    tileTarget(w, h) { size(tile, w, h); return { framebuffer: tile.framebuffer, width: w, height: h }; },
    // copies the tile's depth into the picture (the renderer reuses its own texture on the next render)
    tileHook: (x, y) => hook((scene, own, depth, view) => {
      if (!depth) return;
      copyInto(depth, board.depth, x, y, tile.width, tile.height);
      board.range = rangeOf(view);
    }),
    placeTile(x, y) { copyInto(tile.tex, board.tex, x, y, tile.width, tile.height); },
    // the live frame: renderer.render(world, { target: target(w, h), [graphOwner]: liveHook, ... })
    target(w, h) { size(main, w, h); owner = null; return { framebuffer: main.framebuffer, width: w, height: h }; },
    liveHook: hook((scene, own, depth, view) => { owner = own; liveDepth = depth; liveRange = rangeOf(view); }),
    // whether both pictures arrived with their ownership and depth (false: the last frame can't be merged)
    ready(full) { return !!(owner && (full || liveDepth && board?.range)); },
    // draw the merged frame to the canvas (which is the art grid's size; CSS does the pixelated upscale).
    // shift: live pixel + shift = board picture pixel. lamp: { px, pitch, foot, height, reach, gain, color } or null.
    composite({ shift = [0, 0], full = false, halo = true, lamp = null, debug = 0 }) {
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
      for (const [unit, t] of [[0, main.tex], [1, owner], [2, liveDepth], [3, board?.tex ?? null], [4, board?.depth ?? null], [5, pieces]]) {
        gl.activeTexture(gl.TEXTURE0 + unit); saved.push(gl.getParameter(gl.TEXTURE_BINDING_2D)); gl.bindTexture(gl.TEXTURE_2D, t);
      }
      gl.uniform1i(U.u_main, 0); gl.uniform1i(U.u_owner, 1); gl.uniform1i(U.u_ldepth, 2); gl.uniform1i(U.u_board, 3);
      gl.uniform1i(U.u_bdepth, 4); gl.uniform1i(U.u_pieces, 5);
      gl.uniform1i(U.u_count, count); gl.uniform2i(U.u_shift, shift[0], shift[1]);
      gl.uniform3fv(U.u_lrange, liveRange ?? [0, 1, 0]); gl.uniform3fv(U.u_brange, board?.range ?? [0, 1, 0]);
      gl.uniform1i(U.u_full, +full);
      gl.uniform2f(U.u_inner, inner, outer); gl.uniform1i(U.u_halo, +halo); gl.uniform1i(U.u_debug, debug);
      if (lamp && !full) {
        gl.uniform4f(U.u_glow, lamp.px, Math.sin(lamp.pitch), lamp.foot, lamp.gain);
        gl.uniform4f(U.u_glowAt, main.width / 2, main.height / 2, lamp.height, lamp.reach);
        gl.uniform3fv(U.u_lamp, lamp.color);
      } else gl.uniform4f(U.u_glow, 1, 1, 0, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      for (const [unit, t] of saved.entries()) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); }
      gl.activeTexture(prevUnit); gl.bindVertexArray(prevVao); gl.useProgram(prevProg);
    }
  };
}
