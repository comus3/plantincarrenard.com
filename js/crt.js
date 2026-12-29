// The picture tube. Takes the text framebuffer and shows it through a WebGL
// shader: curved glass, scanlines, aperture grille, bloom, phosphor afterglow,
// static, sync glitches and the power on / off picture collapse.
// Falls back to a plain 2D canvas when WebGL is missing.

const VS = `
attribute vec2 aPos;
varying vec2 vUv;
void main(){ vUv = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }`;

// afterglow: keep the brighter of the new frame and the decayed old one
const FS_PERSIST = `
precision mediump float;
uniform sampler2D uNew, uOld;
uniform float uDecay;
varying vec2 vUv;
void main(){
  vec3 n = texture2D(uNew, vec2(vUv.x, 1.0 - vUv.y)).rgb;
  vec3 o = texture2D(uOld, vUv).rgb * uDecay;
  gl_FragColor = vec4(max(n, o), 1.0);
}`;

const FS_CRT = `
precision highp float;
uniform sampler2D uTex;
uniform vec2 uRes;      // text framebuffer size in pixels
uniform vec2 uOut;      // canvas size in device pixels
uniform float uTime;
uniform float uCurv;
uniform vec2 uPic;      // picture scale (power on/off collapse)
uniform float uBright;
uniform float uSat;
uniform vec3 uTint;
uniform float uStatic;  // 0..1 snow
uniform float uGlitch;  // 0..1 horizontal tearing
uniform float uRoll;    // vertical roll offset
uniform float uCalm;    // 1 = reduced motion
uniform float uWarp;    // degauss wobble
varying vec2 vUv;

float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }

vec2 warp(vec2 uv){
  // radial bulge measured in real proportions, so a tall tube bends like a wide one
  vec2 c = uv * 2.0 - 1.0;
  vec2 asp = uOut / max(uOut.x, uOut.y);
  vec2 p = c * asp;
  float m = min(asp.x, asp.y);
  c *= 1.025 * (1.0 + uCurv * dot(p, p)) / (1.0 + uCurv * m * m); // 1.025: overscan margin, corners stay readable
  return c * 0.5 + 0.5;
}

vec3 tex(vec2 uv){
  // crisp-but-soft sampling of the pixel grid
  vec2 px = uv * uRes;
  vec2 scale = max(uOut / uRes, vec2(1.0));
  vec2 f = fract(px) - 0.5;
  vec2 p = floor(px) + 0.5 + clamp(f * scale, -0.5, 0.5);
  return texture2D(uTex, p / uRes).rgb;
}

void main(){
  vec2 uv = warp(vUv);
  // degauss: the whole picture shivers
  uv += uWarp * 0.012 * vec2(sin(uv.y * 31.0 + uTime * 47.0), cos(uv.x * 23.0 + uTime * 53.0));
  vec2 edge = smoothstep(vec2(0.0), vec2(0.006), uv) * smoothstep(vec2(0.0), vec2(0.006), 1.0 - uv);
  float inside = edge.x * edge.y;

  // picture collapse around the centre
  vec2 c = (uv - 0.5) / max(uPic, vec2(0.0005)) + 0.5;
  float inPic = step(0.0, c.x) * step(c.x, 1.0) * step(0.0, c.y) * step(c.y, 1.0);

  float line = floor(c.y * uRes.y);
  // tearing: some lines slide sideways
  float tear = (hash(vec2(line * 0.37, floor(uTime * 30.0))) - 0.5) * step(0.6, hash(vec2(floor(line / 7.0), floor(uTime * 12.0))));
  c.x += uGlitch * tear * 0.25;
  c.y = fract(c.y + uRoll);
  // tiny constant horizontal jitter, like a tired sync circuit
  c.x += (1.0 - uCalm) * 0.00035 * sin(uTime * 3.1 + line * 0.9) ;

  vec3 col = tex(c);
  // horizontal smear + bloom
  vec2 t = 1.0 / uRes;
  vec3 smear = tex(c + vec2(t.x * 0.9, 0.0)) + tex(c - vec2(t.x * 0.9, 0.0));
  col = col * 0.62 + smear * 0.19;
  vec3 glow = vec3(0.0);
  glow += texture2D(uTex, c + t * vec2( 2.5,  0.0)).rgb + texture2D(uTex, c + t * vec2(-2.5,  0.0)).rgb;
  glow += texture2D(uTex, c + t * vec2( 0.0,  2.0)).rgb + texture2D(uTex, c + t * vec2( 0.0, -2.0)).rgb;
  glow += texture2D(uTex, c + t * vec2( 5.0,  2.5)).rgb + texture2D(uTex, c + t * vec2(-5.0,  2.5)).rgb;
  glow += texture2D(uTex, c + t * vec2( 5.0, -2.5)).rgb + texture2D(uTex, c + t * vec2(-5.0, -2.5)).rgb;
  col += glow * 0.045;

  // snow
  float n = hash(gl_FragCoord.xy * 0.5 + vec2(uTime * 91.7, uTime * 57.3));
  float n2 = hash(vec2(floor(c.x * uRes.x * 0.5), line) + floor(uTime * 60.0) * 7.13);
  col = mix(col, vec3(n2 * n2 * 1.25), uStatic);

  // colour knob: blend towards a single phosphor
  float lum = dot(col, vec3(0.30, 0.59, 0.11));
  col = mix(lum * uTint, col, uSat);

  // scanlines, thinner where the beam is bright
  float sy = uOut.y / uRes.y;
  float sstr = clamp((sy - 1.2) / 1.6, 0.0, 1.0) * 0.55;
  float sl = 0.5 + 0.5 * cos(6.28318 * (c.y * uRes.y - 0.5));
  col *= 1.0 - sstr * (1.0 - sl) * (1.0 - 0.45 * lum);

  // aperture grille
  float m = mod(gl_FragCoord.x, 3.0);
  vec3 mask = vec3(m < 1.0 ? 1.0 : 0.82, (m >= 1.0 && m < 2.0) ? 1.0 : 0.82, m >= 2.0 ? 1.0 : 0.82);
  col *= mix(vec3(1.0), mask * 1.12, step(1.5, sy));

  // hum bar and flicker
  float hum = 0.035 * sin((uv.y * 2.2 - uTime * 0.21) * 6.28318);
  float flick = 0.012 * sin(uTime * 377.0);
  col *= 1.0 + (1.0 - uCalm) * (hum + flick);
  col += (n - 0.5) * 0.035;

  col *= inPic * uBright;
  // the collapsed picture burns brighter
  col *= 1.0 + 2.5 * (1.0 - min(uPic.y, 1.0));

  // glass: faint glow of a lit tube, vignette, edge
  vec2 v = vUv * 2.0 - 1.0;
  float vig = 1.0 - 0.2 * dot(v, v) * dot(v, v);
  col = (col + vec3(0.018, 0.022, 0.02) * min(uBright, 1.0)) * vig;
  col *= inside;
  // reflection of the room on the glass
  float refl = smoothstep(0.9, 0.0, distance(vUv, vec2(0.22, 0.86))) * 0.028 + smoothstep(0.5, 0.0, distance(vUv, vec2(0.8, 0.9))) * 0.012;
  col += vec3(refl) * inside;
  gl_FragColor = vec4(col, 1.0);
}`;

export class CRT {
  constructor(canvas) {
    this.canvas = canvas;
    this.u = {
      curv: 0.06, pic: [1, 1], bright: 1, sat: 1, tint: [0.35, 1.0, 0.45],
      stat: 0, glitch: 0, roll: 0, warp: 0, decay: 0.72, calm: 0,
    };
    this.time = 0;
    const gl = canvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' });
    if (gl) { try { this._initGL(gl);
      // phones drop the context in the background; ask for it back and rebuild
      canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());
      canvas.addEventListener('webglcontextrestored', () => { try { this._initGL(gl); } catch (e) { console.warn('crt: restore failed', e); } });
    } catch (e) { console.warn('crt: webgl init failed, 2d fallback', e); this.gl = null; } }
    if (!this.gl) {
      const c2 = canvas.cloneNode(false);
      canvas.replaceWith(c2);
      this.canvas = c2;
      this.ctx = c2.getContext('2d');
      c2.classList.add('flat');
    }
  }
  get webgl() { return !!this.gl; }

  _prog(vs, fs) {
    const gl = this.gl, p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    gl.bindAttribLocation(p, 0, 'aPos');
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const loc = {};
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const name = gl.getActiveUniform(p, i).name; loc[name] = gl.getUniformLocation(p, name); }
    return { p, loc };
  }
  _tex(filter) {
    const gl = this.gl, t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }
  _initGL(gl) {
    this.gl = gl;
    this.persist = this._prog(VS, FS_PERSIST);
    this.crt = this._prog(VS, FS_CRT);
    const b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.src = this._tex(gl.NEAREST);
    this.acc = [this._tex(gl.LINEAR), this._tex(gl.LINEAR)];
    this.fbo = [gl.createFramebuffer(), gl.createFramebuffer()];
    this.flip = 0; this.tw = 0; this.th = 0;
    try { this.gpu = gl.getParameter((gl.getExtension('WEBGL_debug_renderer_info') || {}).UNMASKED_RENDERER_WEBGL || gl.RENDERER); } catch { this.gpu = null; }
  }
  _alloc(w, h) {
    const gl = this.gl;
    this.tw = w; this.th = h;
    gl.bindTexture(gl.TEXTURE_2D, this.src);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (let i = 0; i < 2; i++) {
      gl.bindTexture(gl.TEXTURE_2D, this.acc[i]);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo[i]);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.acc[i], 0);
      gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  // same barrel mapping as the shader: canvas uv (0..1, y down) -> picture uv
  toPicture(u, v) {
    let cx = u * 2 - 1, cy = v * 2 - 1;
    if (this.gl) {
      const w = this.canvas.width, h = this.canvas.height, big = Math.max(w, h), ax = w / big, ay = h / big, m = Math.min(ax, ay);
      const k = this.u.curv, f = 1.025 * (1 + k * (cx * ax * cx * ax + cy * ay * cy * ay)) / (1 + k * m * m);
      cx *= f; cy *= f;
    }
    return [cx * 0.5 + 0.5, cy * 0.5 + 0.5];
  }

  draw(screen, changed, dt) {
    this.time += dt;
    const cv = this.canvas, u = this.u;
    if (!this.gl) {
      if (cv.width !== screen.width || cv.height !== screen.height) { cv.width = screen.width; cv.height = screen.height; changed = true; }
      if (changed || this._img === undefined) {
        this._img = new ImageData(screen.pixels, screen.width, screen.height);
        this.ctx.putImageData(this._img, 0, 0);
      }
      cv.style.transform = `scale(${Math.max(u.pic[0], 0.002)}, ${Math.max(u.pic[1], 0.002)})`;
      cv.style.filter = `brightness(${Math.min(u.bright, 1.6)}) saturate(${0.2 + 0.8 * u.sat})`;
      return;
    }
    const gl = this.gl;
    if (this.tw !== screen.width || this.th !== screen.height) { this._alloc(screen.width, screen.height); changed = true; }
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.src);
    if (changed) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, screen.width, screen.height, gl.RGBA, gl.UNSIGNED_BYTE, screen.pixels);

    // afterglow pass
    const from = this.flip, to = 1 - this.flip;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo[to]);
    gl.viewport(0, 0, this.tw, this.th);
    gl.useProgram(this.persist.p);
    gl.uniform1i(this.persist.loc.uNew, 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.acc[from]);
    gl.uniform1i(this.persist.loc.uOld, 1);
    gl.uniform1f(this.persist.loc.uDecay, Math.pow(u.decay, dt * 60));
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    this.flip = to;

    // tube pass
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, cv.width, cv.height);
    gl.useProgram(this.crt.p);
    const L = this.crt.loc;
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.acc[to]);
    gl.uniform1i(L.uTex, 0);
    gl.uniform2f(L.uRes, this.tw, this.th);
    gl.uniform2f(L.uOut, cv.width, cv.height);
    gl.uniform1f(L.uTime, this.time % 1000);
    gl.uniform1f(L.uCurv, u.curv);
    gl.uniform2f(L.uPic, u.pic[0], u.pic[1]);
    gl.uniform1f(L.uBright, u.bright);
    gl.uniform1f(L.uSat, u.sat);
    gl.uniform3f(L.uTint, u.tint[0], u.tint[1], u.tint[2]);
    gl.uniform1f(L.uStatic, u.stat);
    gl.uniform1f(L.uGlitch, u.glitch);
    gl.uniform1f(L.uRoll, u.roll);
    gl.uniform1f(L.uCalm, u.calm);
    gl.uniform1f(L.uWarp, u.warp);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
}
