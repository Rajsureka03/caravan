'use client';
import { useEffect, useRef, useState } from 'react';
import { ThinkingOrb, type OrbState } from '../chat/ThinkingOrb';

export type { OrbState };

const LABEL: Record<OrbState, string> = { idle: 'Ready', thinking: 'Thinking', streaming: 'Answering', listening: 'Listening' };
/** How much the inner light swirls (warp) and glows (energy) per state. Idle is one still frame. */
const LOOK: Record<OrbState, { warp: number; energy: number; speed: number }> = {
  idle: { warp: 0.12, energy: 0.15, speed: 0 },
  listening: { warp: 0.35, energy: 0.55, speed: 0.7 },
  thinking: { warp: 0.75, energy: 0.8, speed: 1.15 },
  streaming: { warp: 0.5, energy: 0.65, speed: 0.9 },
};

const VERT = 'attribute vec2 a;varying vec2 v;void main(){v=a*.5+.5;gl_Position=vec4(a,0.,1.);}';
// Pearl white glass: a lit sphere with a soft brand-blue fresnel rim, a top-left specular, and an inner light that swirls
// with `w` (warp) and brightens with `e` (energy). Everything is computed per pixel; no textures, no extensions.
const FRAG = `precision mediump float;
uniform float t,e,w,px;varying vec2 v;
void main(){
  vec2 p=v*2.-1.;float d=length(p);
  float z=sqrt(max(0.,1.-d*d));vec3 n=normalize(vec3(p,z+1e-4));
  float k=t*.6;vec2 q=p*1.7;
  float s=sin(q.x*2.1+k*1.3+sin(q.y*3.+k)*w*2.2)*cos(q.y*1.8-k+sin(q.x*2.4-k*.8)*w*2.2);
  vec3 col=mix(vec3(.985,.99,1.),vec3(.80,.86,.99),smoothstep(.15,1.,d));
  vec3 inner=mix(vec3(.72,.81,1.),vec3(.90,.86,1.),.5+.5*s);
  col=mix(col,inner,(.16+.34*e)*(.55+.45*s)*z);
  float fres=pow(1.-z,2.4);
  col=mix(col,vec3(.24,.42,.92),fres*.6);
  vec3 L=normalize(vec3(-.5,.62,.62));
  col+=pow(max(dot(reflect(-L,n),vec3(0.,0.,1.)),0.),42.)*.85;
  col+=vec3(.92,.95,1.)*smoothstep(.55,0.,length(p-vec2(-.34,.40)))*.3;
  float a=1.-smoothstep(1.-px,1.,d);
  gl_FragColor=vec4(col*a,a);
}`;

function program(gl: WebGLRenderingContext) {
  const sh = (type: number, src: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null; };
  const vs = sh(gl.VERTEX_SHADER, VERT), fs = sh(gl.FRAGMENT_SHADER, FRAG);
  if (!vs || !fs) return null;
  const pr = gl.createProgram()!; gl.attachShader(pr, vs); gl.attachShader(pr, fs); gl.linkProgram(pr);
  return gl.getProgramParameter(pr, gl.LINK_STATUS) ? pr : null;
}

/**
 * White-glass orb drawn with a small WebGL shader (no three.js). Same props as ThinkingOrb, which it falls back to when
 * WebGL is missing or the context is lost. Motion means work: idle is a single still frame; the swirl runs only while
 * listening, thinking or answering, eases between states, pauses when the tab is hidden or the orb is off screen, and with
 * Reduce motion every state is one still frame (the label still says what it is doing). Use one per page.
 */
export function SpatialOrb({ state, size = 44, showLabel = false }: { state: OrbState; size?: number; showLabel?: boolean }) {
  const cv = useRef<HTMLCanvasElement>(null);
  const target = useRef(state);
  const kick = useRef<() => void>(() => {});
  const [fallback, setFallback] = useState(false);
  target.current = state;

  useEffect(() => {
    const c = cv.current; if (!c) return;
    const gl = c.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'low-power' }) as WebGLRenderingContext | null;
    const pr = gl && program(gl);
    if (!gl || !pr) { setFallback(true); return; }
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = c.height = Math.round(size * dpr);
    gl.viewport(0, 0, c.width, c.height);
    gl.useProgram(pr);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(pr, 'a'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const u = (n: string) => gl.getUniformLocation(pr, n);
    const uT = u('t'), uE = u('e'), uW = u('w');
    gl.uniform1f(u('px'), 2 / c.width * 1.5);

    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    let raf = 0, last = 0, time = 0, energy = LOOK[target.current].energy, warp = LOOK[target.current].warp, onScreen = true;
    const draw = () => { gl.uniform1f(uT, time); gl.uniform1f(uE, energy); gl.uniform1f(uW, warp); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); };
    const frame = (now: number) => {
      raf = 0;
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0; last = now;
      const L = LOOK[target.current], ease = Math.min(1, dt * 4);
      energy += (L.energy - energy) * ease; warp += (L.warp - warp) * ease; time += dt * L.speed;
      draw();
      const settling = Math.abs(L.energy - energy) > 0.004 || Math.abs(L.warp - warp) > 0.004;
      if ((L.speed > 0 || settling) && onScreen && !document.hidden && !reduce.matches) raf = requestAnimationFrame(frame);
      else last = 0;
    };
    const start = () => {
      if (reduce.matches) { const L = LOOK[target.current]; energy = L.energy; warp = L.warp; draw(); return; }
      if (!raf) raf = requestAnimationFrame(frame);
    };
    kick.current = start;
    const io = new IntersectionObserver(([en]) => { onScreen = !!en?.isIntersecting; if (onScreen) start(); });
    io.observe(c);
    const vis = () => { if (!document.hidden) start(); };
    document.addEventListener('visibilitychange', vis);
    const lost = (ev: Event) => { ev.preventDefault(); cancelAnimationFrame(raf); setFallback(true); };
    c.addEventListener('webglcontextlost', lost);
    draw(); start();
    return () => {
      cancelAnimationFrame(raf); io.disconnect(); document.removeEventListener('visibilitychange', vis); c.removeEventListener('webglcontextlost', lost);
      kick.current = () => {};
    };
  }, [size]);

  useEffect(() => { kick.current(); }, [state]);

  if (fallback) return <ThinkingOrb state={state} size={size} showLabel={showLabel} />;
  const busy = state !== 'idle';
  return (
    <span className="inline-flex items-center gap-2" role="status" aria-live="polite">
      <span aria-hidden className="relative shrink-0 rounded-full shadow-[0_6px_18px_-8px_rgb(29_78_216/0.5)]" style={{ width: size, height: size }}>
        <canvas ref={cv} className="block h-full w-full rounded-full" />
      </span>
      <span className={showLabel ? 'text-[13px] font-medium text-ink-soft' : 'sr-only'}>{LABEL[state]}{busy ? '…' : ''}</span>
    </span>
  );
}
