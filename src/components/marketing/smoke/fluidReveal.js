/**
 * Smoke that uncovers what is behind it: a small Navier–Stokes fluid on the GPU.
 *
 * The pointer (and a slow wandering emitter when nobody moves) pushes velocity
 * and dye into the fluid. The dye is used twice when drawing:
 *  - as a mask, so where smoke is thick the `scene` canvas (real app crops)
 *    shows through, bent a little by the flow like heat haze;
 *  - as the smoke itself, a thin tinted rim where the dye thins out.
 *
 * Returns null when WebGL2 or float render targets are missing, so the caller
 * keeps its 2D fallback. Plain JS on purpose: this file is copied as-is into
 * the AXE Companion landing, which is a different app and build.
 */

const VERT = `#version 300 es
precision highp float;
in vec2 aPos;
uniform vec2 texelSize;
out vec2 vUv, vL, vR, vT, vB;
void main () {
  vUv = aPos * .5 + .5;
  vL = vUv - vec2(texelSize.x, 0.);
  vR = vUv + vec2(texelSize.x, 0.);
  vT = vUv + vec2(0., texelSize.y);
  vB = vUv - vec2(0., texelSize.y);
  gl_Position = vec4(aPos, 0., 1.);
}`;

const HEAD = `#version 300 es
precision highp float;
precision highp sampler2D;
in vec2 vUv, vL, vR, vT, vB;
out vec4 o;
`;

const FRAG = {
  splat: `
uniform sampler2D uTarget;
uniform float aspect, radius;
uniform vec3 color;
uniform vec2 point;
void main () {
  vec2 p = vUv - point;
  p.x *= aspect;
  o = vec4(texture(uTarget, vUv).xyz + exp(-dot(p, p) / radius) * color, 1.);
}`,
  advect: `
uniform sampler2D uVelocity, uSource;
uniform vec2 velTexel;
uniform float dt, dissipation;
void main () {
  vec2 c = vUv - dt * texture(uVelocity, vUv).xy * velTexel;
  o = texture(uSource, c) / (1. + dissipation * dt);
}`,
  divergence: `
uniform sampler2D uVelocity;
void main () {
  float L = texture(uVelocity, vL).x, R = texture(uVelocity, vR).x;
  float T = texture(uVelocity, vT).y, B = texture(uVelocity, vB).y;
  vec2 C = texture(uVelocity, vUv).xy;
  if (vL.x < 0.) L = -C.x;
  if (vR.x > 1.) R = -C.x;
  if (vT.y > 1.) T = -C.y;
  if (vB.y < 0.) B = -C.y;
  o = vec4(.5 * (R - L + T - B), 0., 0., 1.);
}`,
  curl: `
uniform sampler2D uVelocity;
void main () {
  float L = texture(uVelocity, vL).y, R = texture(uVelocity, vR).y;
  float T = texture(uVelocity, vT).x, B = texture(uVelocity, vB).x;
  o = vec4(.5 * (R - L - T + B), 0., 0., 1.);
}`,
  vorticity: `
uniform sampler2D uVelocity, uCurl;
uniform float curl, dt;
void main () {
  float L = texture(uCurl, vL).x, R = texture(uCurl, vR).x;
  float T = texture(uCurl, vT).x, B = texture(uCurl, vB).x;
  float C = texture(uCurl, vUv).x;
  vec2 f = .5 * vec2(abs(T) - abs(B), abs(R) - abs(L));
  f /= length(f) + 1e-4;
  f *= curl * C;
  f.y *= -1.;
  vec2 v = texture(uVelocity, vUv).xy + f * dt;
  o = vec4(clamp(v, -1000., 1000.), 0., 1.);
}`,
  scale: `
uniform sampler2D uTexture;
uniform float value;
void main () { o = value * texture(uTexture, vUv); }`,
  pressure: `
uniform sampler2D uPressure, uDivergence;
void main () {
  float L = texture(uPressure, vL).x, R = texture(uPressure, vR).x;
  float T = texture(uPressure, vT).x, B = texture(uPressure, vB).x;
  o = vec4((L + R + B + T - texture(uDivergence, vUv).x) * .25, 0., 0., 1.);
}`,
  gradient: `
uniform sampler2D uPressure, uVelocity;
void main () {
  float L = texture(uPressure, vL).x, R = texture(uPressure, vR).x;
  float T = texture(uPressure, vT).x, B = texture(uPressure, vB).x;
  o = vec4(texture(uVelocity, vUv).xy - vec2(R - L, T - B), 0., 1.);
}`,
  display: `
uniform sampler2D uDye, uVelocity, uScene;
uniform float hasScene, haze, rim;
void main () {
  vec3 d = texture(uDye, vUv).rgb;
  float a = max(d.r, max(d.g, d.b));
  vec2 v = texture(uVelocity, vUv).xy;
  vec4 sc = texture(uScene, vUv - v * haze) * hasScene;
  // Thick smoke opens the window; its thinning edge is the visible smoke.
  float open = smoothstep(.05, .38, a);
  // Soft falloff, no band: a band-pass here draws contour lines through turbulence.
  float wisp = (1. - exp(-a * 3.)) * (1. - open * .85);
  vec3 tint = min(d / (a + 1e-3) * 1.5, vec3(1.));
  float sa = wisp * rim;
  vec3 col = sc.rgb * sc.a * open + tint * sa * (1. - sc.a * open);
  o = vec4(col, max(sc.a * open, sa));
}`,
};

/** Brand gradient of both landings: lime → teal → violet. */
const DEFAULT_TINTS = [
  [0.81, 0.91, 0.29],
  [0.15, 0.75, 0.64],
  [0.41, 0.29, 0.93],
];

/**
 * @param {HTMLCanvasElement} canvas  drawn at its own width/height (device px)
 * @param {{ tints?: number[][], simRes?: number, dyeRes?: number, ambient?: boolean }} [opts]
 */
export function createFluidReveal(canvas, opts = {}) {
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: false });
  // A lost context (a page that was mounted before on this canvas) cannot draw.
  if (!gl || gl.isContextLost()) return null;
  // Float targets are what makes this a fluid; without them we let the caller fall back.
  if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) return null;

  const tints = opts.tints || DEFAULT_TINTS;
  const small = Math.min(innerWidth, innerHeight) < 700;
  const SIM = opts.simRes || (small ? 96 : 128);
  const DYE = opts.dyeRes || (small ? 384 : 768);

  function shader(type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'shader');
    return s;
  }
  let vs;
  const programs = {};
  try {
    vs = shader(gl.VERTEX_SHADER, VERT);
    for (const [name, body] of Object.entries(FRAG)) {
      const p = gl.createProgram();
      gl.attachShader(p, vs);
      gl.attachShader(p, shader(gl.FRAGMENT_SHADER, HEAD + body));
      gl.bindAttribLocation(p, 0, 'aPos');
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'link');
      const u = {};
      const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
      for (let i = 0; i < n; i++) {
        const info = gl.getActiveUniform(p, i);
        u[info.name] = gl.getUniformLocation(p, info.name);
      }
      programs[name] = { p, u };
    }
  } catch (e) {
    console.warn('[fluidReveal] falling back:', e);
    return null;
  }

  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, -1, 1, 1, 1, 1, -1]), gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array([0, 1, 2, 0, 2, 3]), gl.STATIC_DRAW);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.enableVertexAttribArray(0);

  function fbo(w, h) {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    return { tex, fb, w, h, tx: 1 / w, ty: 1 / h };
  }
  function pair(w, h) {
    let a = fbo(w, h), b = fbo(w, h);
    return {
      get read() { return a; },
      get write() { return b; },
      swap() { [a, b] = [b, a]; },
      free() { [a, b].forEach((f) => { gl.deleteTexture(f.tex); gl.deleteFramebuffer(f.fb); }); },
    };
  }
  function res(r) {
    const ar = canvas.width / Math.max(1, canvas.height);
    return ar >= 1 ? [Math.round(r * ar), r] : [r, Math.round(r / ar)];
  }

  let vel, dye, prs, div, crl;
  function allocate() {
    [vel, dye, prs].forEach((x) => x && x.free());
    [div, crl].forEach((f) => f && (gl.deleteTexture(f.tex), gl.deleteFramebuffer(f.fb)));
    const [sw, sh] = res(SIM), [dw, dh] = res(DYE);
    vel = pair(sw, sh);
    dye = pair(dw, dh);
    prs = pair(sw, sh);
    div = fbo(sw, sh);
    crl = fbo(sw, sh);
  }
  allocate();

  const scene = gl.createTexture();
  let hasScene = 0;
  gl.bindTexture(gl.TEXTURE_2D, scene);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));

  let unit = 0;
  function program(name, texel) {
    const pr = programs[name];
    gl.useProgram(pr.p);
    unit = 0;
    if (pr.u.texelSize && texel) gl.uniform2f(pr.u.texelSize, texel.tx, texel.ty);
    return pr.u;
  }
  function tex(loc, t) {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.uniform1i(loc, unit++);
  }
  function blit(target) {
    if (target) {
      gl.viewport(0, 0, target.w, target.h);
      gl.bindFramebuffer(gl.FRAMEBUFFER, target.fb);
    } else {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0);
  }

  const queue = [];
  function splat(x, y, dx, dy, color, radius) {
    const ar = canvas.width / Math.max(1, canvas.height);
    let u = program('splat', vel.read);
    tex(u.uTarget, vel.read.tex);
    gl.uniform1f(u.aspect, ar);
    gl.uniform2f(u.point, x, y);
    gl.uniform3f(u.color, dx, dy, 0);
    gl.uniform1f(u.radius, radius * (ar > 1 ? ar : 1));
    blit(vel.write);
    vel.swap();
    u = program('splat', dye.read);
    tex(u.uTarget, dye.read.tex);
    gl.uniform1f(u.aspect, ar);
    gl.uniform2f(u.point, x, y);
    gl.uniform3f(u.color, color[0], color[1], color[2]);
    gl.uniform1f(u.radius, radius * (ar > 1 ? ar : 1));
    blit(dye.write);
    dye.swap();
  }

  function step(dt) {
    let u = program('curl', vel.read);
    tex(u.uVelocity, vel.read.tex);
    blit(crl);

    u = program('vorticity', vel.read);
    tex(u.uVelocity, vel.read.tex);
    tex(u.uCurl, crl.tex);
    gl.uniform1f(u.curl, 22);
    gl.uniform1f(u.dt, dt);
    blit(vel.write);
    vel.swap();

    u = program('divergence', vel.read);
    tex(u.uVelocity, vel.read.tex);
    blit(div);

    u = program('scale', prs.read);
    tex(u.uTexture, prs.read.tex);
    gl.uniform1f(u.value, 0.8);
    blit(prs.write);
    prs.swap();

    u = program('pressure', vel.read);
    tex(u.uDivergence, div.tex);
    const pressureLoc = u.uPressure;
    for (let i = 0; i < 20; i++) {
      unit = 1;
      tex(pressureLoc, prs.read.tex);
      blit(prs.write);
      prs.swap();
    }

    u = program('gradient', vel.read);
    tex(u.uPressure, prs.read.tex);
    tex(u.uVelocity, vel.read.tex);
    blit(vel.write);
    vel.swap();

    u = program('advect', vel.read);
    tex(u.uVelocity, vel.read.tex);
    tex(u.uSource, vel.read.tex);
    gl.uniform2f(u.velTexel, vel.read.tx, vel.read.ty);
    gl.uniform1f(u.dt, dt);
    gl.uniform1f(u.dissipation, 0.35);
    blit(vel.write);
    vel.swap();

    u = program('advect', dye.read);
    tex(u.uVelocity, vel.read.tex);
    tex(u.uSource, dye.read.tex);
    gl.uniform2f(u.velTexel, vel.read.tx, vel.read.ty);
    gl.uniform1f(u.dt, dt);
    gl.uniform1f(u.dissipation, 1.8);
    blit(dye.write);
    dye.swap();
  }

  function draw() {
    const u = program('display', null);
    tex(u.uDye, dye.read.tex);
    tex(u.uVelocity, vel.read.tex);
    tex(u.uScene, scene);
    gl.uniform1f(u.hasScene, hasScene);
    gl.uniform1f(u.haze, 0.00028);
    gl.uniform1f(u.rim, 0.24);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(0, 0, 0, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT);
    blit(null);
    gl.disable(gl.BLEND);
  }

  // The tint walks the brand gradient slowly, so a long stroke is a gradient too.
  function tint(t, k) {
    const x = (t * 0.07) % tints.length;
    const i = Math.floor(x), f = x - i;
    const a = tints[i], b = tints[(i + 1) % tints.length];
    return [(a[0] + (b[0] - a[0]) * f) * k, (a[1] + (b[1] - a[1]) * f) * k, (a[2] + (b[2] - a[2]) * f) * k];
  }

  let raf = 0, last = 0, running = false, lastInput = -1e9, t0 = performance.now();
  const ambient = opts.ambient !== false;
  function frame(ts) {
    if (!running) return;
    const dt = Math.min(1 / 30, (ts - (last || ts)) / 1000) || 1 / 60;
    last = ts;
    const t = (ts - t0) / 1000;
    while (queue.length) {
      const q = queue.shift();
      splat(q.x, q.y, q.dx, q.dy, tint(t, q.k), q.r);
    }
    // Nobody moving: a slow emitter wanders through the hero so it is never dead.
    if (ambient && ts - lastInput > 1600) {
      const x = 0.5 + 0.36 * Math.sin(t * 0.23) + 0.08 * Math.sin(t * 0.71 + 1.3);
      const y = 0.42 + 0.22 * Math.sin(t * 0.17 + 0.6) + 0.06 * Math.cos(t * 0.53);
      const vx = 0.36 * 0.23 * Math.cos(t * 0.23) + 0.08 * 0.71 * Math.cos(t * 0.71 + 1.3);
      const vy = 0.22 * 0.17 * Math.cos(t * 0.17 + 0.6) - 0.06 * 0.53 * Math.sin(t * 0.53);
      splat(x, y, vx * 700, vy * 700, tint(t, 0.035), 0.0024);
    }
    step(dt);
    draw();
    raf = requestAnimationFrame(frame);
  }

  return {
    /** Pointer movement in canvas CSS pixels. */
    pointer(px, py, dpx, dpy, cssW, cssH) {
      lastInput = performance.now();
      const speed = Math.hypot(dpx, dpy);
      if (speed < 0.5) return;
      const steps = Math.min(6, Math.ceil(speed / 24));
      for (let i = 1; i <= steps; i++) {
        const f = i / steps;
        queue.push({
          x: (px - dpx * (1 - f)) / cssW,
          y: 1 - (py - dpy * (1 - f)) / cssH,
          dx: (dpx / steps) * 9,
          dy: (-dpy / steps) * 9,
          k: Math.min(0.55, 0.12 + speed / 160),
          r: 0.0016,
        });
      }
    },
    /** Same pixels as the canvas: real app crops, transparent elsewhere. */
    setScene(source) {
      gl.bindTexture(gl.TEXTURE_2D, scene);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      hasScene = 1;
    },
    /** Call after changing canvas.width/height. */
    resize() {
      allocate();
    },
    start() {
      if (running) return;
      running = true;
      last = 0;
      raf = requestAnimationFrame(frame);
    },
    stop() {
      running = false;
      cancelAnimationFrame(raf);
    },
    /** Frees the GPU memory but keeps the context: React can mount again on this canvas. */
    destroy() {
      this.stop();
      [vel, dye, prs].forEach((x) => x.free());
      [div, crl].forEach((f) => (gl.deleteTexture(f.tex), gl.deleteFramebuffer(f.fb)));
      gl.deleteTexture(scene);
      Object.values(programs).forEach((pr) => gl.deleteProgram(pr.p));
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
    },
  };
}
