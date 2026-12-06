// Caravan Culture (Nov 23, 2026): a "Culture" tab with ten landmarks from the countries most international students come
// from, each an explorable 3D scene in the style of Caravan Arena (dark glass panels, gold accents). Phone first: drag to
// look around, pinch to zoom, tap the gold pins for stories, Day / Sunset / Night. Built with three.js, all shapes made in
// code (no downloads), so it runs inside the single-file app and on claude.ai. Exposes window.CaravanCulture.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { LANDMARKS, kit } from './models.js';
import { MESHY, meshyFor, DRACO_PATH } from './meshy.js';
import { INTERIORS } from './interiors.js';
import THUMBS from './thumbs.json';
import CSS from './style.css';
if (!document.getElementById('wl-css')) { const st = document.createElement('style'); st.id = 'wl-css'; st.textContent = CSS; document.head.appendChild(st); }

const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ST = { get(k, d) { try { const v = localStorage.getItem('caravan2.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('caravan2.' + k, JSON.stringify(v)); } catch (e) {} } };
const byId = id => LANDMARKS.find(l => l.id === id);
// Stories: inside views use interiors.js; a loaded Meshy model uses its culturalNotes (if any); otherwise models.js facts.
const NOTES = m => m && m.culturalNotes && m.culturalNotes.length ? m.culturalNotes.map(n => [n.title, n.text, n.highlights || []]) : null;
const FACTS = () => (V.inside ? INTERIORS[V.l.id].facts : (V.glb && NOTES(V.glb)) || V.l.facts);
const IC = {
  x: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  l: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
  r: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>',
  play: '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M7 4l13 8-13 8z"/></svg>',
  stop: '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M6 6h12v12H6z"/></svg>',
  cube: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M12 2l9 5v10l-9 5-9-5V7z"/><path d="M3 7l9 5 9-5M12 12v10"/></svg>',
  door: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 21V5a7 7 0 0 1 14 0v16M3 21h18M10 13v2"/></svg>',
  check: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
};

// ---------- photo-style pictures (Nov 28, 2026, Raj) ----------
// AI-generated photorealistic pictures of each landmark, served by the website at /culture/<id>.jpg (cards: <id>-card.jpg).
// Where they can't load (the claude.ai version), cards fall back to the 3D snapshots in thumbs.json and the photo panel stays hidden.
const PHOTO = (id, card) => '/culture/' + id + (card ? '-card' : '') + '.jpg';
document.addEventListener('error', e => { const i = e.target; if (!i || !i.dataset) return;
  if (i.dataset.wlfb) { const id = i.dataset.wlfb; i.removeAttribute('data-wlfb'); i.src = THUMBS[id] || ''; const b = i.parentNode && i.parentNode.querySelector('.wl-ai'); if (b) b.remove(); }
  if (i.hasAttribute('data-wlph')) { const f = i.closest('.wl-photo'); if (f) f.hidden = true; const pb = V.el && V.el.querySelector('[data-wlphoto]'); if (pb) pb.hidden = true; } }, true);

// ---------- the Culture page ----------
function page() {
  const visited = ST.get('cultVisits', {}), o = +ST.get('origin', 0);
  const home = LANDMARKS.find(l => l.cc === o), list = home ? [home].concat(LANDMARKS.filter(l => l !== home)) : LANDMARKS;
  const lead = list[0], rest = list.slice(1), n = Object.keys(visited).filter(k => byId(k)).length;
  const card = (l, big) => `<li class="wl-card${big ? ' wl-lead' : ''}"><button type="button" class="wl-open" data-wlopen="${l.id}" aria-label="Explore ${esc(l.name)}, ${esc(l.country)}, in 3D">
      <span class="wl-img"><img src="${PHOTO(l.id, true)}" data-wlfb="${l.id}" alt="" loading="lazy"><span class="wl-ai">AI image</span>${visited[l.id] ? `<span class="wl-seen">${IC.check} Visited</span>` : ''}${INTERIORS[l.id] ? `<span class="wl-inb">${IC.door} Go inside</span>` : ''}${meshyReady(l) ? `<span class="wl-3dm">${IC.cube} 3D model</span>` : ''}${big && home ? '<span class="wl-home">From your home</span>' : ''}</span>
      <span class="wl-tx"><b>${esc(l.name)}</b><small>${esc(l.place)}, ${esc(l.country)}</small>${big ? `<span class="wl-go">${IC.cube} Step inside in 3D</span>` : ''}</span></button></li>`;
  return `<div class="pagehead wl-head"><div><h1>Culture</h1></div><span class="wl-count">${n} of ${LANDMARKS.length} visited</span></div>
    <ul class="wl-grid">${card(lead, true)}${rest.map(l => card(l)).join('')}</ul>`;
}

// ---------- the 3D viewer ----------
const V = { el: null, renderer: null, scene: null, cam: null, ctl: null, raf: 0, l: null, info: null, pins: [], mood: 'day', tour: null, opener: null, idle: 0, sky: null, sun: null, hemi: null, stars: null };
const MOODS = {
  day: { top: '#3E7CC8', hor: '#CFE4F5', sun: [0.55, 1, 0.35], sunC: '#FFF6E5', sunI: 2.4, hemiI: 1.1, fog: '#CFE4F5', glow: 0, ground: 1 },
  sunset: { top: '#2B3F7A', hor: '#F6A35C', sun: [-1, 0.22, 0.25], sunC: '#FFB070', sunI: 2.1, hemiI: 0.7, fog: '#E7A06E', glow: 0.35, ground: 0.9 },
  night: { top: '#050B22', hor: '#22356A', sun: [-0.4, 0.8, -0.5], sunC: '#AFC2FF', sunI: 0.7, hemiI: 0.45, fog: '#13224A', glow: 1, ground: 0.6 },
};
const SKYTINT = { warm: ['#F7DDB6', '#F1B47A'], haze: ['#D6E2E6', '#C9C2B0'], desert: ['#EBD7B0', '#E9B87E'], clear: null };

function skyDome() {
  const g = new THREE.SphereGeometry(2400, 32, 16);
  const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color() }, hor: { value: new THREE.Color() } },
    vertexShader: 'varying vec3 vp; void main(){ vp = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 top; uniform vec3 hor; varying vec3 vp; void main(){ float h = clamp(vp.y*1.6+0.08,0.0,1.0); gl_FragColor = vec4(mix(hor, top, pow(h,0.8)),1.0); }' });
  return new THREE.Mesh(g, m);
}
function starField() {
  const n = 900, p = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, y = 0.08 + Math.random() * 0.92, r = Math.sqrt(1 - y * y); p.set([Math.cos(a) * r * 2000, y * 2000, Math.sin(a) * r * 2000], i * 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  return new THREE.Points(g, new THREE.PointsMaterial({ color: '#FFFFFF', size: 2.2, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.9 }));
}

function setMood(k) {
  V.mood = k;
  if (V.inside && !V.box.sky) { V.sky2.visible = false; V.sky.visible = true; V.scene.environment = null; V.sky.material.uniforms.top.value.set('#1A1A1A'); V.sky.material.uniforms.hor.value.set('#2A2A2A'); V.sun.intensity = 0.15; V.flood.intensity = 0; V.hemi.intensity = V.box.light || 1.1; V.hemi.color.set('#FFF1DE'); V.hemi.groundColor.set('#5A4A3A'); V.stars.visible = false; V.el.dataset.mood = k; return; } const M = MOODS[k], tint = k === 'day' && SKYTINT[V.l.sky];
  V.sky.material.uniforms.top.value.set(M.top); V.sky.material.uniforms.hor.value.set(tint ? tint[0] : M.hor);
  V.scene.fog.color.set(tint ? tint[0] : M.fog);
  const t = new THREE.Vector3(...V.box.target), d = new THREE.Vector3(...M.sun).normalize();
  V.sun.position.copy(t).addScaledVector(d, 400); V.sun.target.position.copy(t); V.sun.color.set(M.sunC); V.sun.intensity = M.sunI;
  V.flood.position.set(t.x + 30, t.y * 0.6 + 10, t.z + 40); V.flood.intensity = k === 'night' ? 950 * Math.max(1, t.y / 20) : 0;
  V.hemi.intensity = M.hemiI; V.hemi.color.set(k === 'night' ? '#6F86C8' : '#FFFFFF'); V.hemi.groundColor.set(k === 'sunset' ? '#7A4A3A' : '#4A5A3A');
  V.stars.visible = k === 'night';
  const useSky = k !== 'night';
  V.sky.visible = !useSky; V.sky2.visible = useSky;
  if (useSky) {
    const sp = new THREE.Vector3(...M.sun).normalize(); if (k === 'sunset') sp.y = 0.035;
    const turb = { haze: 4.5, desert: 3.5, warm: 3, clear: 1.8 }[V.l.sky] || 2.4, U = [V.sky2.material.uniforms, V.envSky.material.uniforms];
    U.forEach(u => { u.turbidity.value = turb; u.rayleigh.value = k === 'sunset' ? 2.6 : 1.1; u.mieCoefficient.value = 0.004; u.mieDirectionalG.value = 0.82; u.sunPosition.value.copy(sp); });
    if (V.envRT) V.envRT.dispose(); V.envRT = V.pmrem.fromScene(V.envScene, 0.04); V.scene.environment = V.envRT.texture; V.scene.environmentIntensity = k === 'sunset' ? 0.3 : 0.4;
    V.hemi.intensity = M.hemiI * 0.5; V.sun.intensity = M.sunI * 1.25;
  } else { V.scene.environment = null; }
  if (V.box && V.box.glb) { V.scene.environment = studioEnv(); V.scene.environmentIntensity = { day: 0.55, sunset: 0.38, night: 0.18 }[k]; V.hemi.intensity = MOODS[k].hemiI * 0.35; }
  V.K.glow.forEach(([m, c]) => { m.emissive = new THREE.Color(c); m.emissiveIntensity = M.glow * (k === 'night' ? 0.55 : 0.18); });
  V.el.querySelectorAll('[data-wlmood]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.wlmood === k)));
  V.el.dataset.mood = k;
}

// ---------- Meshy .glb models (Nov 29, 2026, Raj) ----------
// Progressive: the landmark built in code shows instantly; if meshy.js marks a .glb as ready, it loads in the background
// (Draco supported) with a small loading bar, then replaces the code-built model. Loaded models are kept in memory, so
// stepping back to a landmark is instant. Any load error keeps the code-built model. Only one WebGL canvas exists.
const GL = { loader: null, cache: new Map(), failed: new Set(), pending: new Map() };
function gltfLoader() {
  if (GL.loader) return GL.loader;
  const d = new DRACOLoader(); d.setDecoderPath(DRACO_PATH); d.setDecoderConfig({ type: 'wasm' }); d.preload();
  GL.loader = new GLTFLoader(); GL.loader.setDRACOLoader(d); return GL.loader;
}
const meshyReady = l => { const m = meshyFor(l.id); return m && m.ready && m.modelUrl && !GL.failed.has(m.modelUrl) ? m : null; };
function loadGlb(m, onProgress) {
  if (GL.cache.has(m.modelUrl)) return Promise.resolve(GL.cache.get(m.modelUrl));
  if (GL.pending.has(m.modelUrl)) return GL.pending.get(m.modelUrl);
  const p = new Promise((ok, bad) => gltfLoader().load(m.modelUrl, g => ok(g), e => onProgress && e.total && onProgress(e.loaded / e.total), bad))
    .then(g => { GL.cache.set(m.modelUrl, g.scene); GL.pending.delete(m.modelUrl); return g.scene; })
    .catch(e => { GL.failed.add(m.modelUrl); GL.pending.delete(m.modelUrl); console.warn('Culture: could not load', m.modelUrl, e && e.message); throw e; });
  GL.pending.set(m.modelUrl, p); return p;
}
function loadBar(on, frac) {
  const b = V.el && V.el.querySelector('.wl-load'); if (!b) return;
  b.hidden = !on; if (on) b.querySelector('i').style.width = Math.round(100 * (frac || 0.05)) + '%';
}
// Fit any Meshy export to the viewer's scale: longest side ≈ 120 units × scale, standing on the ground, centred.
const FIT = 120;
function placeGlb(l, m, src, scene) {
  const g = src.clone(true); g.rotation.y = m.rotationY || 0; let unlit = false;
  const b = new THREE.Box3().setFromObject(g), sz = b.getSize(new THREE.Vector3()), k = FIT * (m.scale || 1) / Math.max(sz.x, sz.y, sz.z, 1e-6);
  g.scale.setScalar(k); b.setFromObject(g); const c = b.getCenter(new THREE.Vector3()); g.position.x -= c.x; g.position.z -= c.z; g.position.y -= b.min.y + (m.sink || 0) * (b.max.y - b.min.y);   // sink: push uneven scan edges into the ground
  g.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; [].concat(o.material).forEach(mt => { if (mt && mt.map) mt.map.anisotropy = 8; if (mt && mt.isMeshBasicMaterial) { unlit = true; mt.toneMapped = false; mt.fog = false; mt.color.setScalar(m.brightness || 1); } /* photo scans (unlit): show the photo's own light; meshy.js brightness lifts dark scans */ }); } });
  scene.add(g);
  const box = new THREE.Box3().setFromObject(g), s = box.getBoundingSphere(new THREE.Sphere()), r = s.radius, H = box.max.y;
  const ground = new THREE.Mesh(new THREE.CircleGeometry(r * 6, 64), new THREE.MeshStandardMaterial({ color: l.ground || '#7A8A6A', roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
  const target = m.target || [0, Math.min(H * 0.45, r), 0];
  const cam = m.cameraPosition || [r * 1.55, Math.max(H * 0.55, r * 0.55), r * 1.75];
  // pins: from culturalNotes anchors, else spread around the model
  const notes = NOTES(m) ? m.culturalNotes : (l.facts || []).map(() => ({}));
  const hot = notes.map((n, i) => n.anchor || (m.pins && m.pins[i]) || (() => { const a = (i / Math.max(1, notes.length)) * Math.PI * 2 + 0.6, rr = r * 0.45; return [Math.cos(a) * rr, H * (0.35 + 0.5 * ((i % 3) / 2)), Math.sin(a) * rr]; })());
  return { target, cam, hot, radius: r, glb: true, unlit };
}
function studioEnv() {   // neutral studio reflections for PBR textures (the equivalent of Drei's <Environment preset>)
  if (!V.studio) V.studio = V.pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  return V.studio;
}

const HQ = () => { try { return innerWidth >= 900 && !matchMedia('(pointer: coarse)').matches && !matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };
const span0 = b => Math.max(...b.target.map(Math.abs), 60);
function build(l, inside) {
  V.inside = !!(inside && INTERIORS[l.id]);
  if (V.scene) { V.scene.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) [].concat(o.material).forEach(m => m.dispose()); }); }
  const scene = new THREE.Scene(); V.scene = scene;
  scene.fog = new THREE.Fog('#CFE4F5', 260, 1500);
  V.sky = skyDome(); scene.add(V.sky); V.stars = starField(); scene.add(V.stars);
  // Nov 28, 2026: physically based sky + image-based lighting from it, for a more photographic look
  V.sky2 = new Sky(); V.sky2.scale.setScalar(4200); V.sky2.material.fog = false; scene.add(V.sky2);
  V.envSky = V.envSky || new Sky(); V.envScene = V.envScene || new THREE.Scene(); if (!V.envSky.parent) { V.envSky.scale.setScalar(1000); V.envScene.add(V.envSky); }
  V.pmrem = V.pmrem || new THREE.PMREMGenerator(V.renderer);
  V.hemi = new THREE.HemisphereLight('#FFFFFF', '#4A5A3A', 1.1); scene.add(V.hemi);
  const sun = new THREE.DirectionalLight('#FFF6E5', 2.4); sun.castShadow = true;
  const sm = innerWidth < 760 ? 1024 : 2048; sun.shadow.mapSize.set(sm, sm);
  Object.assign(sun.shadow.camera, { left: -160, right: 160, top: 160, bottom: -160, near: 10, far: 900 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.6;
  scene.add(sun); scene.add(sun.target); V.sun = sun;
  V.flood = new THREE.PointLight('#FFD9A8', 0, 0, 1.2); scene.add(V.flood);   // floodlights on the monument at night
  V.K = kit(scene); V.l = l;
  if (V.inside) { V.glb = null; V.tok = (V.tok || 0) + 1; loadBar(false); return buildIn(l, scene, sun); }
  const m = meshyReady(l), cached = m && GL.cache.get(m.modelUrl);
  V.glb = cached ? m : null;
  V.box = cached ? placeGlb(l, m, cached, scene) : l.build(V.K); looks(false);
  if (m && !cached) {   // show the code-built landmark now, swap in the Meshy model when it arrives
    const tok = V.tok = (V.tok || 0) + 1; loadBar(true, 0.05);
    loadGlb(m, f => { if (V.tok === tok) loadBar(true, f); })
      .then(() => { if (V.tok !== tok || V.inside || V.l !== l || !V.el || V.el.hidden) return; loadBar(false); const info = V.info; build(l, false); ui(l); if (info != null && info < FACTS().length) openInfo(info, false); })
      .catch(() => { if (V.tok === tok) loadBar(false); });
  } else { V.tok = (V.tok || 0) + 1; loadBar(false); }
  if (V.comp) { V.comp.dispose(); V.comp = null; }
  if (HQ() && !V.box.unlit) { const w = V.renderer.domElement.clientWidth || 1, h = V.renderer.domElement.clientHeight || 1;
    V.comp = new EffectComposer(V.renderer); V.comp.addPass(new RenderPass(scene, V.cam));
    const ao = new GTAOPass(scene, V.cam, w, h); ao.updateGtaoMaterial({ radius: Math.max(2, Math.min(12, span0(V.box) / 18)), distanceExponent: 1.4, thickness: 2, scale: 1.1 }); ao.blendIntensity = 0.85; V.comp.addPass(ao);
    V.comp.addPass(new OutputPass()); V.comp.setPixelRatio(V.renderer.getPixelRatio()); V.comp.setSize(w, h); }
  const span = Math.max(...V.box.target.map(Math.abs), 60);
  Object.assign(sun.shadow.camera, { left: -span * 1.6, right: span * 1.6, top: span * 1.6, bottom: -span * 1.6 }); sun.shadow.camera.updateProjectionMatrix();
  V.ctl.target.set(...V.box.target); V.cam.position.set(...V.box.cam);
  if (V.cam.aspect < 0.9) V.cam.position.sub(V.ctl.target).multiplyScalar(V.cam.aspect < 0.6 ? 1.55 : 1.3).add(V.ctl.target);   // tall phone screens: step back so the whole landmark fits
  const dist = V.cam.position.distanceTo(V.ctl.target); V.ctl.minDistance = dist * 0.28; V.ctl.maxDistance = dist * 2.4;
  if (V.box.glb) { V.ctl.minDistance = V.box.radius * 1.1; V.ctl.maxDistance = V.box.radius * 4; }   // Meshy: stay outside the mesh, close enough to see detail
  V.ctl.update();
  V.home = { p: V.cam.position.clone(), t: V.ctl.target.clone() };
  setMood(V.mood);
}
// inside: stand still and look around (drag pans the view), with a few viewpoints to move between
function looks(inside) {
  Object.assign(V.ctl, inside ? { enableZoom: false, rotateSpeed: -0.42, minPolarAngle: 0.04, maxPolarAngle: Math.PI - 0.04, autoRotateSpeed: 0.35 } : { enableZoom: true, rotateSpeed: 0.7, minPolarAngle: 0.15, maxPolarAngle: Math.PI * 0.49, autoRotateSpeed: 0.6 });
  V.renderer.shadowMap.enabled = !inside;
}
function buildIn(l, scene, sun) {
  if (V.comp) { V.comp.dispose(); V.comp = null; }
  V.box = INTERIORS[l.id].build(V.K); looks(true);
  sun.castShadow = false; scene.fog.near = 1500; scene.fog.far = 6000; scene.add(new THREE.AmbientLight('#FFF4E6', V.box.amb || 0.35));
  V.box.target = V.box.spots[0].look; V.spot = 0;
  setSpot(0, true); setMood(V.box.sky ? V.mood : 'day');
}
const R0 = 0.6;
function setSpot(i, now) {
  const sp = V.box.spots[i]; if (!sp) return; V.spot = i;
  const e1 = new THREE.Vector3(...sp.eye), d1 = new THREE.Vector3(...sp.look).sub(e1).normalize(), t1 = e1.clone().addScaledVector(d1, R0);
  V.ctl.minDistance = V.ctl.maxDistance = R0;
  V.el && V.el.querySelectorAll('[data-wlspot]').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.wlspot === i)));
  if (now || RM) { V.cam.position.copy(e1); V.ctl.target.copy(t1); V.ctl.update(); V.fly = null; return; }
  const e0 = V.cam.position.clone(), d0 = V.ctl.target.clone().sub(e0).normalize(), s = performance.now(), ms = 1500;
  V.fly = t => { const k = Math.min(1, (t - s) / ms), e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; V.cam.position.lerpVectors(e0, e1, e); const d = d0.clone().lerp(d1, e).normalize(); V.ctl.target.copy(V.cam.position).addScaledVector(d, R0); if (k >= 1) V.fly = null; };
}
function lookTo(h, ms = 1200) {   // turn the head toward a point without moving
  const e = V.cam.position.clone(), d0 = V.ctl.target.clone().sub(e).normalize(), d1 = new THREE.Vector3(...h).sub(e).normalize();
  if (RM) { V.ctl.target.copy(e).addScaledVector(d1, R0); V.ctl.update(); return; }
  const s = performance.now(); V.fly = t => { const k = Math.min(1, (t - s) / ms), q = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; V.ctl.target.copy(e).addScaledVector(d0.clone().lerp(d1, q).normalize(), R0); if (k >= 1) V.fly = null; };
}

function pinHTML() { return FACTS().map((f, i) => `<button type="button" class="wl-pin" data-wlpin="${i}" aria-label="${esc(f[0])}"><span>${i + 1}</span></button>`).join(''); }

function photo(show) {
  const f = V.el.querySelector('.wl-photo'), img = f.querySelector('img'), l = V.l; if (!l) return;
  if (show) { img.src = PHOTO(l.id); img.alt = 'Photo-style picture of ' + l.name + ', ' + l.place + ', ' + l.country; f.querySelector('.wl-phc').textContent = 'AI-generated, photorealistic image of ' + l.name + '. Not a real photograph.'; }
  f.hidden = !show; V.el.querySelector('.wl-phb').setAttribute('aria-pressed', String(!!show)); V.el.classList.toggle('wl-phon', !!show);
}
function ui(l) {
  const i = LANDMARKS.indexOf(l);
  V.el.querySelector('.wl-t b').textContent = l.name;
  const mz = meshyFor(l.id); V.el.querySelector('.wl-t small').textContent = (V.inside ? INTERIORS[l.id].label + ' · ' : '') + l.place + ', ' + l.country + (mz && mz.region ? ' · ' + mz.region : '');
  V.el.querySelector('.wl-pins').innerHTML = pinHTML();
  const I = INTERIORS[l.id], inb = V.el.querySelector('[data-wlin]');
  inb.hidden = !I; inb.innerHTML = V.inside ? IC.door + '<span>Step outside</span>' : IC.door + '<span>Go inside</span>'; inb.setAttribute('aria-pressed', String(V.inside));
  V.el.querySelector('.wl-spots').innerHTML = V.inside ? V.box.spots.map((p, k) => `<button type="button" data-wlspot="${k}" aria-pressed="${k === V.spot}">${esc(p.n)}</button>`).join('') : '';
  V.el.classList.toggle('wl-inside', V.inside); V.el.classList.toggle('wl-sky', !!(V.inside && V.box.sky));
  V.el.querySelector('.wl-hi').innerHTML = `<b>${esc(l.hello[1])}</b><span>${l.hello[1] !== l.hello[0] ? esc(l.hello[0]) + ' · ' : ''}hello in ${esc(l.hello[2])}</span>`;
  V.el.querySelector('.wl-facts').innerHTML = FACTS().map((f, k) => `<li><button type="button" data-wlpin="${k}"><span class="n">${k + 1}</span><span><b>${esc(f[0])}</b></span></button></li>`).join('');
  V.el.querySelector('[data-wlstep="-1"]').setAttribute('aria-label', 'Previous: ' + LANDMARKS[(i + LANDMARKS.length - 1) % LANDMARKS.length].name);
  V.el.querySelector('[data-wlstep="1"]').setAttribute('aria-label', 'Next: ' + LANDMARKS[(i + 1) % LANDMARKS.length].name);
  V.el.querySelector('.wl-canvas').setAttribute('aria-label', V.inside ? `Inside ${l.name}. Drag to look around; the viewpoint buttons move you. The numbered pins and the list below tell its story.` : `3D view of ${l.name}. Drag to look around, pinch or scroll to zoom. The numbered pins and the list below tell its story.`);
  const cr = V.el.querySelector('.wl-credit'), C = V.glb && V.glb.credit;   // CC BY models must credit the creator
  cr.hidden = !C; cr.innerHTML = C ? `3D model: <a href="${esc(C.url)}" target="_blank" rel="noopener">${esc(C.text)}</a>, ${esc(C.license)}` : '';
  V.pins = [...V.el.querySelectorAll('.wl-pin')];
  closeInfo();
}

function openInfo(k, fly) {
  const F = FACTS(), f = F[k]; if (!f) return;
  const box = V.el.querySelector('.wl-info');
  box.innerHTML = `<span class="wl-in-k">${k + 1} of ${F.length}</span><h3>${esc(f[0])}</h3><p>${esc(f[1])}</p>${f[2] && f[2].length ? `<ul class="wl-hl" aria-label="Design highlights">${f[2].map(h => `<li>${esc(h)}</li>`).join('')}</ul>` : ''}<div class="wl-in-a"><button type="button" class="wl-b" data-wlinfo="${(k + F.length - 1) % F.length}">${IC.l}<span class="sr">Previous story</span></button><button type="button" class="wl-b" data-wlinfo="${(k + 1) % F.length}">${IC.r}<span class="sr">Next story</span></button><button type="button" class="wl-b wl-in-x" data-wlinfo="x">Close</button></div>`;
  box.hidden = false; V.info = k; V.el.classList.add('wl-reading');
  V.pins.forEach((p, i) => p.classList.toggle('on', i === k));
  if (fly !== false) (V.inside ? lookTo : flyTo)(V.box.hot[k]);
}
function closeInfo() { const b = V.el && V.el.querySelector('.wl-info'); if (b) b.hidden = true; if (V.el) V.el.classList.remove('wl-reading'); V.info = null; V.pins.forEach(p => p.classList.remove('on')); }

function flyTo(h, ms = 1400) {
  const t0 = V.ctl.target.clone(), p0 = V.cam.position.clone(), t1 = new THREE.Vector3(...h);
  const off = p0.clone().sub(t0), dist = Math.max(V.ctl.minDistance * 1.6, Math.min(off.length(), V.home.p.distanceTo(V.home.t) * 0.9));
  const p1 = t1.clone().add(off.normalize().multiplyScalar(dist)); p1.y = Math.max(p1.y, t1.y + dist * 0.15);
  if (RM) { V.ctl.target.copy(t1); V.cam.position.copy(p1); V.ctl.update(); return; }
  const s = performance.now(); V.fly = now => { const k = Math.min(1, (now - s) / ms), e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; V.ctl.target.lerpVectors(t0, t1, e); V.cam.position.lerpVectors(p0, p1, e); if (k >= 1) V.fly = null; };
}

function tourToggle(on) {
  const b = V.el.querySelector('[data-wltour]');
  if (on === undefined) on = !V.tour;
  clearTimeout(V.tour); V.tour = null;
  b.setAttribute('aria-pressed', String(on)); b.innerHTML = (on ? IC.stop + '<span>Stop tour</span>' : IC.play + '<span>Tour</span>');
  if (!on) return;
  let k = V.info == null ? 0 : V.info;
  const step = () => { openInfo(k); k = (k + 1) % FACTS().length; V.tour = setTimeout(step, RM ? 7000 : 6500); };
  step();
}

function loop(now) {
  V.raf = requestAnimationFrame(loop);
  if (document.hidden) return;
  if (V.fly) V.fly(now);
  V.ctl.autoRotate = !RM && !V.fly && !V.tour && V.info == null && now - V.idle > 4000;
  V.ctl.update();
  if (V.comp && !V.inside) V.comp.render(); else V.renderer.render(V.scene, V.cam);
  const w = V.renderer.domElement.clientWidth, h = V.renderer.domElement.clientHeight, v = new THREE.Vector3();
  V.pins.forEach((p, i) => { const hp = V.box.hot[i]; if (!hp) return; v.set(...hp).project(V.cam); const vis = v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1; p.style.transform = `translate(${(v.x * 0.5 + 0.5) * w}px,${(-v.y * 0.5 + 0.5) * h}px)`; p.style.opacity = vis ? 1 : 0; p.tabIndex = vis ? 0 : -1; });
}

function resize() { if (!V.renderer) return; const c = V.el.querySelector('.wl-stage'), w = c.clientWidth, h = c.clientHeight; V.renderer.setSize(w, h, false); if (V.comp) V.comp.setSize(w, h); V.cam.aspect = w / h; V.cam.fov = w < 600 ? 62 : 50; V.cam.updateProjectionMatrix(); }

function open(id, opener, inside) {
  const l = byId(id) || LANDMARKS[0];
  if (!V.el) {
    const el = document.createElement('div'); el.id = 'wl'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'wl-title');
    el.innerHTML = `<div class="wl-stage"><canvas class="wl-canvas" tabindex="0"></canvas><div class="wl-pins"></div><div class="wl-load wl-glass" role="status" hidden><span>Loading detailed 3D model…</span><b><i></i></b></div></div>
      <div class="wl-top wl-glass"><button type="button" class="wl-b wl-x" data-wlclose aria-label="Close and go back to Culture">${IC.x}</button><div class="wl-t" id="wl-title"><b></b><small></small></div>
        <div class="wl-nav"><button type="button" class="wl-b wl-phb" data-wlphoto aria-pressed="false"><span>Photo</span></button><button type="button" class="wl-b" data-wlstep="-1">${IC.l}</button><button type="button" class="wl-b" data-wlstep="1">${IC.r}</button></div></div>
      <figure class="wl-photo" hidden><img data-wlph alt=""><figcaption><span class="wl-phc"></span><button type="button" class="wl-b wl-ph3d" data-wlphoto>${IC.cube}<span>Explore in 3D</span></button></figcaption></figure>
      <p class="wl-hint wl-glass" hidden>Drag to look around · pinch to zoom · tap the gold pins</p>
      <section class="wl-info wl-glass" aria-live="polite" hidden></section>
      <div class="wl-bottom wl-glass">
        <div class="wl-hi"></div>
        <ol class="wl-facts" aria-label="Stories"></ol>
        <div class="wl-seg wl-spots" role="group" aria-label="Viewpoints"></div>
        <div class="wl-row"><div class="wl-seg wl-moods" role="group" aria-label="Time of day"><button type="button" data-wlmood="day">Day</button><button type="button" data-wlmood="sunset">Sunset</button><button type="button" data-wlmood="night">Night</button></div>
          <button type="button" class="wl-b wl-tour" data-wltour aria-pressed="false">${IC.play}<span>Tour</span></button></div>
        <button type="button" class="wl-b wl-inbtn" data-wlin aria-pressed="false" hidden></button>
        <p class="wl-credit" hidden></p><div class="wl-links"><a href="#people" data-wllink>Meet people from ${'<span class="wl-cn"></span>'}</a><a href="#events" data-wllink>Cultural events near you</a></div>
      </div>`;
    document.body.appendChild(el); V.el = el;
    const cv = el.querySelector('canvas');
    try { V.renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance' }); }
    catch (e) { el.remove(); V.el = null; alert('Your browser can’t show 3D right now. Try turning on hardware acceleration.'); return; }
    V.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, innerWidth < 760 ? 1.75 : 2)); V.renderer.shadowMap.enabled = true; V.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    V.renderer.outputColorSpace = THREE.SRGBColorSpace; V.renderer.toneMapping = THREE.ACESFilmicToneMapping; V.renderer.toneMappingExposure = 0.5;
    V.cam = new THREE.PerspectiveCamera(55, 1, 0.5, 5000);
    V.ctl = new OrbitControls(V.cam, cv); Object.assign(V.ctl, { enableDamping: true, dampingFactor: 0.08, enablePan: false, maxPolarAngle: Math.PI * 0.49, minPolarAngle: 0.15, autoRotateSpeed: 0.6, rotateSpeed: 0.7, zoomSpeed: 0.8 });
    V.ctl.keys = { LEFT: 'ArrowLeft', UP: 'ArrowUp', RIGHT: 'ArrowRight', BOTTOM: 'ArrowDown' }; V.ctl.listenToKeyEvents(cv);
    V.ctl.addEventListener('start', () => { V.idle = performance.now(); V.fly = null; if (V.tour) tourToggle(false); hint(false); });
    V.ctl.addEventListener('end', () => { V.idle = performance.now(); });
    el.addEventListener('click', onClick);
    el.addEventListener('keydown', onKey);
    addEventListener('resize', resize);
    cv.addEventListener('webglcontextlost', e => { e.preventDefault(); });
  }
  V.opener = opener || document.activeElement; V.el.hidden = false; document.documentElement.classList.add('wl-on');
  V.idle = performance.now();
  resize(); build(l, inside); ui(l); photo(!inside);
  V.el.querySelector('.wl-cn').textContent = l.country;
  const vis = ST.get('cultVisits', {}); if (!vis[l.id]) { vis[l.id] = new Date().toISOString(); ST.set('cultVisits', vis); }
  if (!V.raf) V.raf = requestAnimationFrame(loop);
  hint(!ST.get('cultHint', false));
  try { if (history.state == null || !history.state.cx) history.pushState({ cx: 1 }, ''); } catch (e) {}
  V.el.querySelector('.wl-x').focus({ preventScroll: true });
}
function hint(on, inside) { const h = V.el && V.el.querySelector('.wl-hint'); if (!h) return; h.hidden = !on; if (on) h.textContent = inside ? 'Drag to look around · use the viewpoints to move · tap the gold pins' : 'Drag to look around · pinch to zoom · tap the gold pins'; if (on) { clearTimeout(hint.t); hint.t = setTimeout(() => hint(false), 6000); } else ST.set('cultHint', true); }
function close(fromPop) {
  if (!V.el || V.el.hidden) return;
  tourToggle(false); cancelAnimationFrame(V.raf); V.raf = 0; V.el.hidden = true; document.documentElement.classList.remove('wl-on');
  if (!fromPop) { try { if (history.state && history.state.cx) history.back(); } catch (e) {} }
  const p = document.querySelector('.wl-grid'); if (p && location.hash === '#culture') { const y = scrollY; p.outerHTML = page().match(/<ul class="wl-grid">[\s\S]*<\/ul>/)[0]; scrollTo(0, y); }
  const o = V.opener && document.querySelector(`[data-wlopen="${V.l && V.l.id}"]`); if (o) o.focus({ preventScroll: true }); else if (V.opener && document.contains(V.opener)) V.opener.focus({ preventScroll: true });
}
addEventListener('popstate', () => { if (V.el && !V.el.hidden) close(true); });
function step(d) { const i = LANDMARKS.indexOf(V.l), l = LANDMARKS[(i + d + LANDMARKS.length) % LANDMARKS.length]; build(l, V.inside && INTERIORS[l.id]); ui(l); photo(!V.inside && !V.el.querySelector('.wl-photo').hidden); V.el.querySelector('.wl-cn').textContent = l.country; const vis = ST.get('cultVisits', {}); if (!vis[l.id]) { vis[l.id] = new Date().toISOString(); ST.set('cultVisits', vis); } }
function onClick(e) {
  const b = e.target.closest('button, a'); if (!b) return;
  if (b.hasAttribute('data-wlclose')) close();
  else if (b.hasAttribute('data-wlphoto')) photo(V.el.querySelector('.wl-photo').hidden);
  else if (b.dataset.wlstep) { tourToggle(false); step(+b.dataset.wlstep); }
  else if (b.dataset.wlpin != null) { if (V.tour) tourToggle(false); V.idle = performance.now(); openInfo(+b.dataset.wlpin); }
  else if (b.dataset.wlinfo != null) { if (V.tour) tourToggle(false); if (b.dataset.wlinfo === 'x') { closeInfo(); if (V.inside) lookTo(V.box.spots[V.spot].look); else flyTo(V.box.target); } else openInfo(+b.dataset.wlinfo); }
  else if (b.dataset.wlmood) setMood(b.dataset.wlmood);
  else if (b.dataset.wlspot != null) { if (V.tour) tourToggle(false); closeInfo(); V.idle = performance.now(); setSpot(+b.dataset.wlspot); }
  else if (b.hasAttribute('data-wlin')) { tourToggle(false); build(V.l, !V.inside); ui(V.l); hint(true, V.inside); }
  else if (b.hasAttribute('data-wltour')) tourToggle();
  else if (b.hasAttribute('data-wllink')) close(true);
}
function onKey(e) {
  if (e.key === 'Escape') { e.stopPropagation(); if (V.info != null) { closeInfo(); return; } close(); return; }
  if (e.key === 'Tab') { const f = [...V.el.querySelectorAll('button:not([tabindex="-1"]), a, canvas')].filter(x => x.offsetParent !== null); const i = f.indexOf(document.activeElement); if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); } }
}
document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-wlopen]'); if (!b) return; e.preventDefault(); open(b.dataset.wlopen, b, b.hasAttribute('data-wlinside')); });

// thumbnail maker (used once at build time to render the card pictures)
function snap(id, w = 640, h = 420, inside) {
  open(id, null, inside); V.el.querySelector('.wl-hint').hidden = true;
  V.renderer.setPixelRatio(1); V.renderer.setSize(w, h, false); V.cam.aspect = w / h; V.cam.fov = 50; V.cam.updateProjectionMatrix();
  V.ctl.update(); V.renderer.render(V.scene, V.cam); return V.renderer.domElement.toDataURL('image/jpeg', 0.78);
}

window.CaravanCulture = { page, open, close, LANDMARKS, MESHY, snap, count: LANDMARKS.length };
