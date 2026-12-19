'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
import { flagSrc, type Country } from '@/lib/countries';
import { createFlagCycle } from '@/lib/flagCycle';

/** One full turn of the inner sphere, so one flag, every TURN_S seconds. */
export const TURN_S = 4.2;

const VERT = 'attribute vec2 a;varying vec2 v;void main(){v=a*.5+.5;gl_Position=vec4(a,0.,1.);}';
// Glass orb on a dark backdrop (evolves the Caravan atlas sphere): a frosted shell with a Fresnel rim, a top-left specular
// and a soft inner glow; inside it, refracted slightly, a sphere that turns with the current flag wrapped on its front.
const FRAG = `precision mediump float;
uniform float a,px,show;uniform sampler2D tex;varying vec2 v;
void main(){
  vec2 p=v*2.-1.;float d=length(p);
  float z=sqrt(max(0.,1.-d*d));vec3 n=normalize(vec3(p,z+1e-4));
  vec3 col=vec3(.05,.06,.08)+vec3(.10,.13,.20)*smoothstep(1.,.0,length(p-vec2(.1,-.35)));
  vec2 q=p/.8*(1.+.07*(1.-z));float dq=length(q);
  if(dq<1.){
    vec3 m=vec3(q,sqrt(1.-dq*dq));float ca=cos(a),sa=sin(a);
    vec3 r=vec3(m.x*ca+m.z*sa,m.y,-m.x*sa+m.z*ca);
    vec2 uv=vec2(atan(r.x,r.z)/1.9+.5,.5-asin(clamp(r.y,-1.,1.))/1.42);
    float e=min(min(uv.x,1.-uv.x),min(uv.y,1.-uv.y));
    float on=smoothstep(0.,.025,e)*step(0.,r.z+.35);
    float lam=.38+.62*max(0.,dot(m,normalize(vec3(-.4,.5,.75))));
    vec3 core=vec3(.09,.11,.15)*(.55+.45*m.z);
    col=mix(col,mix(core,texture2D(tex,clamp(uv,0.,1.)).rgb*lam,on*show),smoothstep(1.,.97,dq));
  }
  float fres=pow(1.-z,2.3);
  col=mix(col,vec3(.72,.82,1.),fres*.6);
  col=mix(col,vec3(1.),.05);
  vec3 L=normalize(vec3(-.5,.62,.62));
  col+=pow(max(dot(reflect(-L,n),vec3(0.,0.,1.)),0.),48.)*.9;
  col+=vec3(.9,.94,1.)*smoothstep(.5,0.,length(p-vec2(-.36,.42)))*.16;
  float al=1.-smoothstep(1.-px,1.,d);
  gl_FragColor=vec4(col*al,al);
}`;

function program(gl: WebGLRenderingContext) {
  const sh = (type: number, src: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null; };
  const vs = sh(gl.VERTEX_SHADER, VERT), fs = sh(gl.FRAGMENT_SHADER, FRAG);
  if (!vs || !fs) return null;
  const pr = gl.createProgram()!; gl.attachShader(pr, vs); gl.attachShader(pr, fs); gl.linkProgram(pr);
  return gl.getProgramParameter(pr, gl.LINK_STATUS) ? pr : null;
}

/** Load a flag SVG into a 4:3 canvas ready to upload; null if it fails (that country is skipped). */
function loadFlag(code: string): Promise<HTMLCanvasElement | null> {
  return new Promise(res => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      const c = document.createElement('canvas'); c.width = 320; c.height = 240;
      const x = c.getContext('2d'); if (!x) return res(null);
      x.drawImage(img, 0, 0, c.width, c.height); res(c);
    };
    img.onerror = () => res(null);
    img.src = flagSrc(code);
  });
}

const webglOk = () => {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl') && window.WebGLRenderingContext); } catch { return false; }
};

/**
 * Welcome back flag orb (Dec 18, 2026, behind the `welcomeOrb` flag). A glass sphere turns continuously; each time the
 * flag on its inner sphere faces away it is swapped for the next country (lib/flagCycle), and the caption pill under it
 * (flag + name, aria-live polite) fades out and back with it. Pause stops the turn. Without WebGL, or with Reduce motion,
 * it is a CSS glass orb with Previous / Next (no automatic movement under Reduce motion).
 *
 * `ambient` (the members' welcome, Dec 18, 2026): purely visual. Hidden from assistive tech, ignores pointers, no caption
 * and no buttons; the CSS fallback is a still glass orb with one flag.
 */
export function WelcomeFlagOrb({ size = 240, first, onPausedChange, ambient = false }: { size?: number; first?: string; onPausedChange?: (paused: boolean) => void; ambient?: boolean }) {
  const cv = useRef<HTMLCanvasElement>(null);
  const cycle = useRef(createFlagCycle({ first }));
  const [mode, setMode] = useState<'gl' | 'css' | null>(null);
  const [still, setStill] = useState(false);
  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(false);
  const [shown, setShown] = useState<Country | null>(null);
  const [captionOn, setCaptionOn] = useState(true);
  const history = useRef<Country[]>([]), at = useRef(-1);

  useEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    setStill(reduce);
    setMode(!reduce && webglOk() ? 'gl' : 'css');
  }, []);

  const togglePause = () => { const p = !pausedRef.current; pausedRef.current = p; setPaused(p); onPausedChange?.(p); };

  /* ---------- CSS orb: Previous / Next through the same weighted cycle (a history, so Previous really goes back) */
  const step = useCallback((dir: 1 | -1) => {
    if (dir < 0) { if (at.current > 0) at.current -= 1; }
    else if (at.current < history.current.length - 1) at.current += 1;
    else { history.current.push(cycle.current.next()); at.current = history.current.length - 1; }
    setShown(history.current[at.current] ?? null);
  }, []);
  /** A flag file that fails to load (missing or blocked): drop that country from this visit and move on to the next. */
  const missing = useCallback((code: string) => {
    const i = history.current.findIndex(c => c.code === code);
    if (i < 0) return;
    history.current.splice(i, 1);
    if (at.current >= i) at.current -= 1;
    step(1);
  }, [step]);
  useEffect(() => {
    if (mode !== 'css') return;
    if (at.current < 0) step(1);
    if (still || ambient) return;
    const t = setInterval(() => { if (!pausedRef.current && !document.hidden) step(1); }, TURN_S * 1000);
    return () => clearInterval(t);
  }, [mode, still, step, ambient]);

  /* ---------- WebGL orb */
  useEffect(() => {
    if (mode !== 'gl') return;
    const c = cv.current; if (!c) return;
    const gl = c.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'low-power' }) as WebGLRenderingContext | null;
    const pr = gl && program(gl);
    if (!gl || !pr) { setMode('css'); return; }
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = c.height = Math.round(size * dpr);
    gl.viewport(0, 0, c.width, c.height);
    gl.useProgram(pr);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(pr, 'a'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]] as const) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([22, 26, 34, 255]));
    const uA = gl.getUniformLocation(pr, 'a'), uShow = gl.getUniformLocation(pr, 'show');
    gl.uniform1f(gl.getUniformLocation(pr, 'px'), 2 / c.width * 1.5);
    gl.uniform1i(gl.getUniformLocation(pr, 'tex'), 0);

    let alive = true, raf = 0, last = 0, onScreen = true, angle = 0, show = 0;
    let current: Country | null = null;
    let queued: { country: Country; img: HTMLCanvasElement } | null = null;
    const prepare = async () => {
      for (let tries = 0; tries < 6 && alive; tries++) {
        const country = cycle.current.next(), img = await loadFlag(country.code);
        if (img && alive) { queued = { country, img }; return; }
      }
    };
    const swap = () => {
      if (!queued) return false;
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, queued.img);
      current = queued.country; queued = null; setShown(current);
      void prepare();
      return true;
    };
    const draw = () => { gl.uniform1f(uA, angle); gl.uniform1f(uShow, show); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); };
    let front = true;
    const frame = (now: number) => {
      raf = 0;
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0; last = now;
      if (!pausedRef.current) {
        const before = angle;
        angle += dt * (2 * Math.PI / TURN_S);
        // The flag is fully behind at angle ≡ π: swap it there, unseen.
        const crossed = Math.floor((before - Math.PI) / (2 * Math.PI)) !== Math.floor((angle - Math.PI) / (2 * Math.PI));
        if (crossed) swap();
        if (angle > 1e4) angle -= 2 * Math.PI * Math.floor(angle / (2 * Math.PI));
      }
      if (current && show < 1) show = Math.min(1, show + dt * 2.5);
      const isFront = Math.cos(angle) > -0.15;
      if (isFront !== front) { front = isFront; setCaptionOn(isFront); }
      draw();
      if (alive && onScreen && !document.hidden) raf = requestAnimationFrame(frame); else last = 0;
    };
    const start = () => { if (!raf && alive) raf = requestAnimationFrame(frame); };
    const io = new IntersectionObserver(([en]) => { onScreen = !!en?.isIntersecting; if (onScreen) start(); });
    io.observe(c);
    const vis = () => { if (!document.hidden) start(); };
    document.addEventListener('visibilitychange', vis);
    const lost = (ev: Event) => { ev.preventDefault(); cancelAnimationFrame(raf); setMode('css'); };
    c.addEventListener('webglcontextlost', lost);
    void prepare().then(() => { if (alive) { swap(); start(); } });
    draw();
    return () => {
      alive = false; cancelAnimationFrame(raf); io.disconnect();
      document.removeEventListener('visibilitychange', vis); c.removeEventListener('webglcontextlost', lost);
    };
  }, [mode, size]);

  const ctrl = 'inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/15 bg-white/[0.06] text-ink transition-colors duration-150 hover:bg-white/[0.12] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand';
  const sphere = (
      <div aria-hidden className="pointer-events-none relative rounded-full shadow-[0_30px_80px_-30px_rgb(120_150_255/0.45)]" style={{ width: size, height: size }}>
        {mode === 'gl' && <canvas ref={cv} className="block h-full w-full rounded-full" />}
        {mode === 'css' && (
          <span className="wfo-css absolute inset-0 overflow-hidden rounded-full">
            {shown && (
              // eslint-disable-next-line @next/next/no-img-element -- a static SVG flag; next/image adds nothing in a static export
              <img key={shown.code} src={flagSrc(shown.code)} alt="" onError={() => missing(shown.code)} className="wfo-flag absolute inset-[10%] h-[80%] w-[80%] rounded-full object-cover" />
            )}
          </span>
        )}
      </div>
  );
  if (ambient) return sphere;
  return (
    <div className="grid justify-items-center gap-4">
      {sphere}
      <p aria-live="polite" className={`inline-flex min-h-9 items-center gap-2 rounded-full border border-white/12 bg-white/[0.06] px-3.5 text-[14px] font-medium text-ink backdrop-blur-md transition-opacity duration-300 motion-reduce:transition-none ${shown && (captionOn || mode === 'css') ? 'opacity-100' : 'opacity-0'}`}>
        {shown && <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img key={shown.code} src={flagSrc(shown.code)} alt="" width={20} height={15} onError={e => { e.currentTarget.hidden = true; }} className="h-[15px] w-5 rounded-[3px] object-cover" />
          <span>{shown.name}</span>
        </>}
      </p>
      {mode === 'css' && (
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => step(-1)} className={ctrl} aria-label="Previous country"><ChevronLeft size={20} aria-hidden /></button>
          {!still && <button type="button" onClick={togglePause} className={ctrl} aria-label={paused ? 'Play' : 'Pause'}>{paused ? <Play size={18} aria-hidden /> : <Pause size={18} aria-hidden />}</button>}
          <button type="button" onClick={() => step(1)} className={ctrl} aria-label="Next country"><ChevronRight size={20} aria-hidden /></button>
        </div>
      )}
      {mode === 'gl' && (
        <button type="button" onClick={togglePause} className={ctrl} aria-label={paused ? 'Play the globe' : 'Pause the globe'}>{paused ? <Play size={18} aria-hidden /> : <Pause size={18} aria-hidden />}</button>
      )}
    </div>
  );
}
