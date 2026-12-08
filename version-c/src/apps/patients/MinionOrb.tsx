import { useEffect, useRef, type CSSProperties } from 'react';

/*
 * Cara's animated orb: a port of the "minions" orb from Maisey Orb Studio
 * (maisey-orb-studio.pages.dev), "Maisey Nexus" preset. Liquid ribbons of
 * noise, always moving. One shared WebGL context renders the orb each frame and
 * copies it into every mounted <MinionOrb> canvas, so any number of avatars cost
 * one GPU draw. Where WebGL isn't available (tests), the CSS fallback shows.
 */

const PRESET = { colors: ['#8A5AFD', '#CCB9FC'], base: '#FFE1FA', seed: 6000 } as const;
const EFFECT = { swirl: 0, ribbons: 0.5, depth: 0.5, detail: 0.5, scale: 0.5, softness: 0.5 };

const VERT = `
attribute vec2 aPos;
varying vec2 vUv;
void main() { vUv = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }`;

const FRAG = `
precision mediump float;
uniform vec4 uA0;
uniform vec4 uA1;
uniform vec3 uSeed;
uniform vec3 uColor1;
uniform vec3 uColor2;
uniform vec3 uColor3;
uniform float uSurge;
uniform float uSoft;
uniform float uSwirl;
uniform float uRibbons;
uniform float uDepth;
uniform float uDetail;
uniform float uScale;
uniform float uPx;
varying vec2 vUv;
#define PX 8.0
#define PY 10.0
#define PZ 10.0
const float TAU = 6.28318530717958647692;
vec3 hash33(vec3 p3) {
  p3 = fract(p3 * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yxz + 33.33);
  return fract((p3.xxy + p3.yxx) * p3.zyx) * 2.0 - 1.0;
}
float wrapc(float x, float per) { return x - per * floor((x + 0.5) / per); }
vec3 wrapv(vec3 i, vec3 per) { return vec3(wrapc(i.x, per.x), wrapc(i.y, per.y), wrapc(i.z, per.z)); }
float gnoise(vec3 p, vec3 per) {
  vec3 i = floor(p);
  vec3 f = p - i;
  vec3 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  vec3 a = wrapv(i, per) + uSeed;
  vec3 b = wrapv(i + 1.0, per) + uSeed;
  float n000 = dot(hash33(vec3(a.x, a.y, a.z)), f);
  float n100 = dot(hash33(vec3(b.x, a.y, a.z)), f - vec3(1.0, 0.0, 0.0));
  float n010 = dot(hash33(vec3(a.x, b.y, a.z)), f - vec3(0.0, 1.0, 0.0));
  float n110 = dot(hash33(vec3(b.x, b.y, a.z)), f - vec3(1.0, 1.0, 0.0));
  float n001 = dot(hash33(vec3(a.x, a.y, b.z)), f - vec3(0.0, 0.0, 1.0));
  float n101 = dot(hash33(vec3(b.x, a.y, b.z)), f - vec3(1.0, 0.0, 1.0));
  float n011 = dot(hash33(vec3(a.x, b.y, b.z)), f - vec3(0.0, 1.0, 1.0));
  float n111 = dot(hash33(vec3(b.x, b.y, b.z)), f - vec3(1.0, 1.0, 1.0));
  return mix(mix(mix(n000, n100, u.x), mix(n010, n110, u.x), u.y),
             mix(mix(n001, n101, u.x), mix(n011, n111, u.x), u.y), u.z);
}
vec4 liquid(float a, float r, vec4 P0, vec4 P1) {
  float flow = P0.x, drift = P0.y, twist = P0.z, rot = P0.w;
  float ripPh = P1.x, ripAmp = P1.y, surge = P1.z, intro = P1.w;
  float rr = r * (1.0 - 0.3 * surge);
  float ring = sin(rr * 13.0 - ripPh) * smoothstep(0.12, 0.5, r);
  rr += ripAmp * 0.05 * ring;
  float ang = a + rot + (twist + 0.6 * uSwirl) * (1.0 - rr) * (1.0 - rr);
  vec3 p = vec3(ang * PX, rr * (0.85 * mix(0.6, 1.4, uScale) + 2.2 * intro) - drift, flow);
  vec3 pq = vec3(p.x, p.y * 0.8, p.z * 0.6);
  vec3 perQ = vec3(PX, PY * 0.8, PZ * 0.6);
  vec2 q = vec2(gnoise(pq + vec3(0.0, 0.0, 3.1), perQ), gnoise(pq + vec3(2.5, 5.2, 7.3), perQ));
  float ws = 1.0 + 0.3 * intro;
  vec3 pw = p + vec3(q.x * 0.8 * ws * smoothstep(0.0, 0.6, rr), q.y * 0.6 * ws, 0.0);
  float n = 0.78 * gnoise(pw, vec3(PX, PY, PZ))
          + 0.40 * uDetail * gnoise(pw * vec3(2.0, 1.6, 1.4) + vec3(0.0, 1.7, 4.4), vec3(2.0 * PX, PY * 1.6, PZ * 1.4));
  float streak = gnoise(pw * vec3(4.0, 0.5, 1.8) + vec3(0.0, 9.1, 1.3), vec3(4.0 * PX, PY * 0.5, PZ * 1.8))
               * smoothstep(0.15, 0.75, rr);
  return vec4(n, ring * ripAmp, streak, q.y);
}
vec3 colorRamp(float g, vec3 c1, vec3 c2, vec3 c3, vec3 c4) {
  if (g < 0.33) return mix(c1, c2, g * 3.0);
  if (g < 0.66) return mix(c2, c3, (g - 0.33) * 3.0);
  return mix(c3, c4, (g - 0.66) * 3.0);
}
void main() {
  vec2 uv = vUv * 2.0 - 1.0;
  float r = length(uv);
  if (r > 1.0 + 1.0 / uPx) { gl_FragColor = vec4(0.0); return; }
  float a = atan(uv.y, uv.x) / TAU + 0.5;
  vec4 L = liquid(a, r, uA0, uA1);
  float dn = L.x * 7.5;
  float cf = smoothstep(0.1, 0.62, r);
  dn = mix(0.0, dn, cf);
  float d = abs(dn);
  float mid = (0.92 + 0.15 * uSurge) * mix(0.7, 1.3, uRibbons);
  float soft = mix(0.3, 2.2, uSoft);
  float pool = smoothstep(mid - 0.5 * soft, mid + 0.5 * soft, d);
  float deep = smoothstep(mid + 0.2, mid + 1.2 + 0.5 * soft, d);
  float g = 1.0 - (0.30 * pool + 0.22 * deep) * mix(0.3, 1.7, uDepth);
  g += 0.08 * L.y;
  g -= 0.06 * cf * (1.0 - pool) * smoothstep(-1.0, 1.2, L.w * 7.5);
  g += 0.5 * uDetail * L.z * pool;
  g += 0.08 * uSurge * (1.0 - r);
  g = clamp(g, 0.0, 1.0);
  vec3 color = colorRamp(g, vec3(0.0), uColor1, uColor2, uColor3);
  float alpha = clamp((1.0 - r) * uPx + 0.5, 0.0, 1.0);
  gl_FragColor = vec4(color * alpha, alpha);
}`;

/* ---- Motion, as in the studio: idle drifts, thinking twists. ---- */

const MOTION = {
  idle: { flow: 0.2, drift: 0.04, twist: 0 },
  thinking: { flow: 0.26, drift: -0.4, twist: 1 },
};
const TAU = Math.PI * 2;
const wrap = (x: number, per: number) => x - per * Math.floor(x / per);
const smooth = (x: number) => x * x * (3 - 2 * x);

function toLinear(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  const c = (v: number) => (v < 0.04045 ? v * 0.0773993808 : (v * 0.9478672986 + 0.0521327014) ** 2.4);
  return [c(((n >> 16) & 255) / 255), c(((n >> 8) & 255) / 255), c((n & 255) / 255)];
}

function seed3(seed: number) {
  let e = seed | 0;
  const next = () => {
    e = (e + 2654435769) | 0;
    let t = e ^ (e >>> 16);
    t = Math.imul(t, 569420461);
    t ^= t >>> 15;
    t = Math.imul(t, 1935289751);
    return ((t ^= t >>> 15) >>> 0) / 4294967296;
  };
  return [next() * 64, next() * 64, next() * 64];
}

/* ---- The shared renderer ---- */

type Sub = { canvas: HTMLCanvasElement; busy: boolean };

class OrbRenderer {
  private subs = new Set<Sub>();
  private gl: WebGLRenderingContext | null = null;
  private glCanvas: HTMLCanvasElement | null = null;
  private loc: Record<string, WebGLUniformLocation | null> = {};
  private raf = 0;
  private last = 0;
  private flow = 0;
  private drift = 0;
  private twPh = 0;
  private ripPh = 0;
  private weight = 0; // 0 idle … 1 thinking

  /** Returns false where WebGL can't run, so the caller keeps its CSS fallback. */
  add(sub: Sub) {
    if (!this.gl && !this.init()) return false;
    this.subs.add(sub);
    if (!this.raf) {
      this.last = performance.now();
      this.raf = requestAnimationFrame(this.frame);
    }
    return true;
  }

  remove(sub: Sub) {
    this.subs.delete(sub);
    if (!this.subs.size && this.raf) {
      cancelAnimationFrame(this.raf);
      this.raf = 0;
    }
  }

  private init() {
    try {
      const c = document.createElement('canvas');
      const gl = c.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, preserveDrawingBuffer: true });
      if (!gl) return false;
      const shader = (type: number, src: string) => {
        const s = gl.createShader(type)!;
        gl.shaderSource(s, src);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader');
        return s;
      };
      const prog = gl.createProgram()!;
      gl.attachShader(prog, shader(gl.VERTEX_SHADER, VERT));
      gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FRAG));
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;
      gl.useProgram(prog);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      const aPos = gl.getAttribLocation(prog, 'aPos');
      gl.enableVertexAttribArray(aPos);
      gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
      for (const n of ['uA0', 'uA1', 'uSeed', 'uColor1', 'uColor2', 'uColor3', 'uSurge', 'uSoft', 'uSwirl', 'uRibbons', 'uDepth', 'uDetail', 'uScale', 'uPx']) {
        this.loc[n] = gl.getUniformLocation(prog, n);
      }
      gl.uniform3fv(this.loc.uSeed, seed3(PRESET.seed));
      gl.uniform3fv(this.loc.uColor1, toLinear(PRESET.colors[0]));
      gl.uniform3fv(this.loc.uColor2, toLinear(PRESET.colors[1]));
      gl.uniform3fv(this.loc.uColor3, toLinear(PRESET.base));
      gl.uniform1f(this.loc.uSurge, 0);
      gl.uniform1f(this.loc.uSoft, EFFECT.softness);
      gl.uniform1f(this.loc.uSwirl, EFFECT.swirl);
      gl.uniform1f(this.loc.uRibbons, EFFECT.ribbons);
      gl.uniform1f(this.loc.uDepth, EFFECT.depth);
      gl.uniform1f(this.loc.uDetail, EFFECT.detail);
      gl.uniform1f(this.loc.uScale, EFFECT.scale);
      gl.clearColor(0, 0, 0, 0);
      this.gl = gl;
      this.glCanvas = c;
      return true;
    } catch {
      return false;
    }
  }

  private frame = (now: number) => {
    this.raf = requestAnimationFrame(this.frame);
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    const gl = this.gl!;
    const c = this.glCanvas!;

    // Ease between idle and thinking, like the studio's state blend.
    const target = [...this.subs].some((s) => s.busy) ? 1 : 0;
    const step = 1 / 36;
    this.weight = Math.abs(target - this.weight) <= step ? target : this.weight + Math.sign(target - this.weight) * step;
    const w = smooth(this.weight);
    const mix = (k: 'flow' | 'drift' | 'twist') => MOTION.idle[k] * (1 - w) + MOTION.thinking[k] * w;
    this.flow = wrap(this.flow + dt * mix('flow'), 10);
    this.drift = wrap(this.drift + dt * mix('drift'), 10);
    this.twPh = wrap(this.twPh + dt * 1.3, TAU);
    this.ripPh = wrap(this.ripPh + dt * 5, TAU);

    // Render at the largest size on screen.
    let px = 0;
    for (const s of this.subs) px = Math.max(px, s.canvas.width);
    px = Math.max(16, Math.min(160, px));
    if (c.width !== px) c.width = c.height = px;
    gl.viewport(0, 0, px, px);
    gl.uniform4f(this.loc.uA0, this.flow, this.drift, mix('twist') * (0.3 + 0.18 * Math.sin(this.twPh)), 0);
    gl.uniform4f(this.loc.uA1, this.ripPh, 0, 0, 0);
    gl.uniform1f(this.loc.uPx, px / 2);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    for (const s of this.subs) {
      const ctx = s.canvas.getContext('2d');
      if (!ctx) continue;
      ctx.clearRect(0, 0, s.canvas.width, s.canvas.height);
      ctx.drawImage(c, 0, 0, s.canvas.width, s.canvas.height);
    }
  };
}

let renderer: OrbRenderer | null = null;

/** Cara's avatar: the studio's minion orb, always animating. `busy` twists it while she works. */
export function MinionOrb({ size, busy = false, className = '', style }: { size: number; busy?: boolean; className?: string; style?: CSSProperties }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const sub = useRef<Sub | null>(null);
  const busyRef = useRef(busy);
  busyRef.current = busy;

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = canvas.height = Math.round(size * dpr);
    renderer ??= new OrbRenderer();
    const s: Sub = { canvas, busy: busyRef.current };
    if (!renderer.add(s)) return;
    sub.current = s;
    canvas.classList.add('is-live');
    return () => {
      renderer?.remove(s);
      sub.current = null;
      canvas.classList.remove('is-live');
    };
  }, [size]);

  useEffect(() => {
    if (sub.current) sub.current.busy = busy;
  }, [busy]);

  return <canvas ref={ref} className={`pt-orb ${className}`} style={{ ...style, width: size, height: size }} aria-hidden="true" />;
}
