// Caravan Culture: ten landmarks built from shapes in code (no downloaded models, so it works offline and in claude.ai).
// Each build(K) adds meshes through the kit K and returns { target, cam, hot } in scene units. hot has one point per fact.
// Nov 28, 2026 (Raj): rebuilt with much more detail: real architectural features, surroundings and people for scale,
// stone / marble / brick / tile surfaces painted in code (K.tex), and six stories per landmark.
import * as THREE from 'three';

// natural palette: take the toy-like edge off every colour (Nov 28, 2026, realism pass)
const NAT = new Map();
function nat(c) { if (typeof c !== 'string' || c[0] !== '#') return c; if (NAT.has(c)) return NAT.get(c); const t = new THREE.Color(c), h = {}; t.getHSL(h); t.setHSL(h.h, h.s * 0.72, Math.min(0.92, h.l * 0.95)); const o = '#' + t.getHexString(); NAT.set(c, o); return o; }
// ---------- surfaces painted in code (canvas textures, cached per page) ----------
const TEXC = new Map();
function texCanvas(kind, base) {
  base = nat(base); const key = kind + '|' + base; if (TEXC.has(key)) return TEXC.get(key);
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d');
  const col = new THREE.Color(base), sh = k => { const t = col.clone(); t.offsetHSL(0, 0, k); return '#' + t.getHexString(); };
  let r = 11 + kind.length * 7; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
  g.fillStyle = base; g.fillRect(0, 0, S, S);
  const speck = (n, a, k, sz) => { g.globalAlpha = a; for (let i = 0; i < n; i++) { g.fillStyle = sh((rnd() - 0.5) * k); g.fillRect(rnd() * S, rnd() * S, 1 + rnd() * sz, 1 + rnd() * sz); } g.globalAlpha = 1; };
  const line = (x1, y1, x2, y2, c, w, a = 1) => { g.globalAlpha = a; g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); g.globalAlpha = 1; };
  if (kind === 'blocks' || kind === 'brick' || kind === 'paving') {
    const rows = kind === 'brick' ? 16 : kind === 'paving' ? 6 : 8, cols = kind === 'brick' ? 6 : kind === 'paving' ? 4 : 4, h = S / rows, w = S / cols;
    for (let y = 0; y < rows; y++) { const off = (y % 2) * w / 2; for (let x = -1; x <= cols; x++) { g.fillStyle = sh((rnd() - 0.5) * 0.14); g.globalAlpha = 0.55; g.fillRect(x * w + off + 1, y * h + 1, w - 2, h - 2); g.globalAlpha = 1; line(x * w + off, y * h, x * w + off, y * h + h, sh(-0.2), 2, 0.8); } line(0, y * h, S, y * h, sh(-0.2), 2, 0.8); line(0, y * h + 2, S, y * h + 2, sh(0.08), 1, 0.5); }
    speck(1800, 0.35, 0.2, 2);
  } else if (kind === 'marble') {
    speck(1400, 0.25, 0.08, 3);
    for (let i = 0; i < 9; i++) { g.globalAlpha = 0.16 + rnd() * 0.14; g.strokeStyle = sh(-0.18); g.lineWidth = 0.6 + rnd() * 1.4; g.beginPath(); let x = rnd() * S, y = rnd() * S; g.moveTo(x, y); for (let k = 0; k < 6; k++) { x += (rnd() - 0.3) * 80; y += (rnd() - 0.5) * 80; g.lineTo(x, y); } g.stroke(); }
    g.globalAlpha = 1;
  } else if (kind === 'tiles') {
    const rows = 14, h = S / rows;
    for (let y = 0; y < rows; y++) { for (let x = 0; x < 16; x++) { g.fillStyle = sh((rnd() - 0.5) * 0.05); g.fillRect(x * 16 + (y % 2) * 8, y * h, 15, h - 1); } line(0, y * h + h - 1, S, y * h + h - 1, sh(-0.14), 2, 0.8); }
    for (let x = 0; x < S; x += 16) line(x, 0, x, S, sh(-0.1), 1.5, 0.5);
  } else if (kind === 'steps') {
    const rows = 10, h = S / rows; speck(1600, 0.35, 0.16, 2);
    for (let y = 0; y < rows; y++) { g.fillStyle = sh(-0.12); g.globalAlpha = 0.5; g.fillRect(0, y * h + h * 0.72, S, h * 0.28); g.globalAlpha = 1; line(0, y * h, S, y * h, sh(0.1), 2, 0.7); }
  } else if (kind === 'curtain' || kind === 'windows') {
    const cw = kind === 'curtain' ? 16 : 22, ch = kind === 'curtain' ? 12 : 26;
    for (let y = 0; y < S; y += ch) for (let x = 0; x < S; x += cw) { g.fillStyle = sh(-0.18 + rnd() * 0.12); g.fillRect(x + 2, y + 2, cw - 4, ch - (kind === 'curtain' ? 3 : 8)); if (kind === 'windows' && rnd() < 0.4) { g.fillStyle = sh(0.2); g.globalAlpha = 0.5; g.fillRect(x + 2, y + 2, cw - 4, ch - 8); g.globalAlpha = 1; } }
  } else if (kind === 'relief') {
    speck(1400, 0.35, 0.2, 3);
    for (let y = 0; y < S; y += 64) { line(0, y, S, y, sh(0.12), 3, 0.7); line(0, y + 4, S, y + 4, sh(-0.25), 2, 0.7); for (let x = 0; x < S; x += 42) { line(x, y + 6, x, y + 60, sh(-0.22), 2, 0.7); g.globalAlpha = 0.35; g.fillStyle = sh(-0.18); for (let k = 0; k < 4; k++) g.beginPath(), g.arc(x + 10 + rnd() * 22, y + 20 + rnd() * 30, 3 + rnd() * 6, 0, 6.3), g.fill(); g.globalAlpha = 1; } }
  } else if (kind === 'lattice') {
    speck(800, 0.3, 0.15, 2);
    for (let y = 0; y < S; y += 32) for (let x = 0; x < S; x += 32) { g.fillStyle = sh(-0.32); g.beginPath(); const o = (y / 32) % 2 ? 16 : 0; g.moveTo(x + o + 16, y + 6); g.lineTo(x + o + 26, y + 16); g.lineTo(x + o + 16, y + 26); g.lineTo(x + o + 6, y + 16); g.closePath(); g.fill(); }
  } else if (kind === 'mosaic') {
    for (let y = 0; y < S; y += 8) for (let x = 0; x < S; x += 8) { g.fillStyle = sh((rnd() - 0.5) * 0.1); g.beginPath(); g.moveTo(x, y); g.lineTo(x + 8, y); g.lineTo(x + ((y / 8) % 2 ? 0 : 8), y + 8); g.closePath(); g.fill(); }
    for (let y = 0; y < S; y += 8) line(0, y, S, y, sh(-0.08), 0.6, 0.5);
  } else if (kind === 'dancheong') {
    const C = ['#2F7A6A', '#3E5FA3', '#B23A30', '#E3B13A', '#2F7A6A', '#F2EEE2'];
    for (let y = 0; y < S; y += 16) { g.fillStyle = C[(y / 16) % C.length]; g.fillRect(0, y, S, 16); }
    for (let x = 0; x < S; x += 32) { g.fillStyle = '#F2EEE2'; g.beginPath(); g.arc(x + 16, 128, 10, 0, 6.3); g.fill(); g.fillStyle = '#B23A30'; g.beginPath(); g.arc(x + 16, 128, 5, 0, 6.3); g.fill(); }
  } else if (kind === 'rock') {
    speck(3000, 0.45, 0.3, 4);
    for (let i = 0; i < 40; i++) line(rnd() * S, rnd() * S, rnd() * S, rnd() * S, sh(-0.25), 1 + rnd() * 2, 0.35);
  } else if (kind === 'plaster') {
    speck(2600, 0.3, 0.12, 5);
    for (let i = 0; i < 18; i++) { g.globalAlpha = 0.08; g.fillStyle = sh(-0.15); g.beginPath(); g.arc(rnd() * S, rnd() * S, 10 + rnd() * 40, 0, 6.3); g.fill(); } g.globalAlpha = 1;
  } else { speck(kind === 'sand' ? 3200 : 2600, 0.45, kind === 'sand' ? 0.1 : 0.16, kind === 'sand' ? 2 : 4); }
  TEXC.set(key, c); return c;
}

// ---------- small kit ----------
export function kit(scene) {
  const cache = new Map();
  const mat = (c, o = {}) => {
    const k = c + JSON.stringify(o);
    if (!cache.has(k)) cache.set(k, new THREE.MeshStandardMaterial(Object.assign({ color: nat(c), roughness: 0.85, metalness: 0, flatShading: true }, o)));
    return cache.get(k);
  };
  // a painted surface: kind = blocks | brick | paving | marble | tiles | steps | curtain | windows | relief | lattice | mosaic | dancheong | rock | plaster | sand | grass
  const tex = (kind, base, rx = 1, ry = 1, o = {}) => {
    const k = 'T' + kind + base + rx + ',' + ry + JSON.stringify(o);
    if (cache.has(k)) return cache.get(k);
    const t = new THREE.CanvasTexture(texCanvas(kind, base)); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 4;
    const m = new THREE.MeshStandardMaterial(Object.assign({ map: t, bumpMap: t, bumpScale: 0.8, roughness: 0.9, metalness: 0 }, o));
    cache.set(k, m); return m;
  };
  const put = (geo, c, x = 0, y = 0, z = 0, o) => {
    const m = new THREE.Mesh(geo, typeof c === 'string' || typeof c === 'number' ? mat(c, o) : c);
    m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; scene.add(m); return m;
  };
  const K = {
    THREE, scene, mat, tex, put,
    box: (w, h, d, c, x, y, z, o) => put(new THREE.BoxGeometry(w, h, d), c, x, y, z, o),
    cyl: (rt, rb, h, s, c, x, y, z, o) => put(new THREE.CylinderGeometry(rt, rb, h, s), c, x, y, z, o),
    cone: (r, h, s, c, x, y, z, o) => put(new THREE.ConeGeometry(r, h, s), c, x, y, z, o),
    ball: (r, c, x, y, z, o, d = 1) => put(new THREE.IcosahedronGeometry(r, d), c, x, y, z, o),
    lathe: (pts, s, c, x, y, z, o) => put(new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), s), c, x, y, z, o),
    ground: (r, c, y = 0, kind) => { const m = new THREE.Mesh(new THREE.CircleGeometry(r, 64), kind ? tex(kind, c, r / 12, r / 12, { bumpScale: 0.3 }) : mat(c)); m.rotation.x = -Math.PI / 2; m.position.y = y; m.receiveShadow = true; scene.add(m); return m; },
    water: (w, d, x, y, z, c = '#2F6F9F') => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat(c, { roughness: 0.12, metalness: 0.35, flatShading: false })); m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.receiveShadow = true; scene.add(m); return m; },
    glow: [],   // materials that light up at night
    rnd: (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })(),
  };
  K.tbox = (w, h, d, kind, c, x, y, z, s = 6, o) => K.put(new THREE.BoxGeometry(w, h, d), tex(kind, c, Math.max(1, Math.round(Math.max(w, d) / s)), Math.max(1, Math.round(h / s)), o), x, y, z);
  K.tree = (x, z, h = 6, c = '#3E6B34', y = 0) => { K.cyl(0.35, 0.5, h * 0.45, 5, '#6B4A2E', x, y + h * 0.22, z); K.ball(h * 0.38, c, x, y + h * 0.62, z, undefined, 0); };
  K.cypress = (x, z, h = 7, y = 0) => K.cone(h * 0.18, h, 6, '#2E5130', x, y + h / 2, z);
  K.palm = (x, z, h = 9, y = 0) => { const t = K.cyl(0.3, 0.45, h, 5, '#8A6A48', x, y + h / 2, z); t.rotation.z = 0.08; for (let i = 0; i < 6; i++) { const l = K.box(5.2, 0.35, 1.6, '#3F7D3A', x + Math.cos(i * 1.05) * 2.2, y + h - 0.4, z + Math.sin(i * 1.05) * 2.2); l.rotation.y = -i * 1.05; l.rotation.z = -0.35; } };
  K.instanced = (geo, c, list, o) => { const m = new THREE.InstancedMesh(geo, typeof c === 'string' ? mat(c, o) : c, list.length); const d = new THREE.Object3D(); list.forEach((p, i) => { d.position.set(p[0], p[1], p[2]); d.rotation.set(0, p[3] || 0, 0); d.scale.setScalar(p[4] || 1); d.updateMatrix(); m.setMatrixAt(i, d.matrix); }); m.castShadow = true; m.receiveShadow = true; scene.add(m); return m; };
  // people for scale: list of [x, y, z], s = height in scene units (about 1.7 m in real life)
  K.crowd = (list, s = 1.7) => {
    if (!list.length) return;
    const n = list.length, IM = (geo) => { const m = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.8 }), n); m.castShadow = true; scene.add(m); return m; };
    const legs = IM(new THREE.CapsuleGeometry(0.055 * s, 0.4 * s, 3, 6)), legs2 = IM(new THREE.CapsuleGeometry(0.055 * s, 0.4 * s, 3, 6)), torso = IM(new THREE.CylinderGeometry(0.13 * s, 0.11 * s, 0.34 * s, 8));
    const arms = IM(new THREE.CapsuleGeometry(0.04 * s, 0.3 * s, 3, 6)), arms2 = IM(new THREE.CapsuleGeometry(0.04 * s, 0.3 * s, 3, 6)), head = IM(new THREE.SphereGeometry(0.075 * s, 12, 10)), hair = IM(new THREE.SphereGeometry(0.08 * s, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55));
    const shirts = ['#8E3B32', '#3E5F7E', '#C9A646', '#E6E2D8', '#4F6B4A', '#5E4A6E', '#B8703E', '#2B3A5C', '#C99A93', '#6B6B6B'], skins = ['#6B4630', '#8D5B3C', '#B07A55', '#C99772', '#E0B896', '#F0CDB0'], pants = ['#2C3440', '#3C4656', '#4E4034', '#1E242C', '#8A8F94', '#5A6878'], hairs = ['#1B1512', '#2E221A', '#4A3526', '#6B5038', '#A08060', '#151515'];
    const d = new THREE.Object3D(), c = new THREE.Color(), put = (m, i, x, y, z, rx = 0, rz = 0, ry = 0, col) => { d.position.set(x, y, z); d.rotation.set(rx, ry, rz); d.updateMatrix(); m.setMatrixAt(i, d.matrix); m.setColorAt(i, c.set(col)); };
    list.forEach((p, i) => {
      const ry = K.rnd() * 6.3, k = 0.92 + K.rnd() * 0.16, cs = Math.cos(ry), sn = Math.sin(ry), side = (o) => [p[0] + cs * o, p[2] - sn * o], step = (K.rnd() - 0.5) * 0.5;
      const sk = skins[(i * 5 + 1) % skins.length], pt = pants[(i * 3) % pants.length], sh = shirts[(i * 7 + 3) % shirts.length];
      let [x, z] = side(-0.06 * s); put(legs, i, x, p[1] + 0.25 * s * k, z, step, 0, ry, pt);
      [x, z] = side(0.06 * s); put(legs2, i, x, p[1] + 0.25 * s * k, z, -step, 0, ry, pt);
      put(torso, i, p[0], p[1] + 0.66 * s * k, p[2], 0, 0, ry, sh);
      [x, z] = side(-0.16 * s); put(arms, i, x, p[1] + 0.62 * s * k, z, -step * 0.8, 0.08, ry, sh);
      [x, z] = side(0.16 * s); put(arms2, i, x, p[1] + 0.62 * s * k, z, step * 0.8, -0.08, ry, sh);
      put(head, i, p[0], p[1] + 0.92 * s * k, p[2], 0, 0, ry, sk);
      put(hair, i, p[0], p[1] + 0.935 * s * k, p[2], -0.25, 0, ry, hairs[(i * 11) % hairs.length]);
    });
  };
  K.scatter = (n, x0, z0, rx, rz, y = 0, avoid) => { const out = []; for (let i = 0; i < n * 3 && out.length < n; i++) { const x = x0 + (K.rnd() - 0.5) * rx, z = z0 + (K.rnd() - 0.5) * rz; if (avoid && avoid(x, z)) continue; out.push([x, typeof y === 'function' ? y(x, z) : y, z]); } return out; };
  // a forest of simple trees as two instanced meshes (trunks + crowns)
  K.forest = (pts, h = 7, crown = '#3F6E2E', cone) => {
    K.instanced(new THREE.CylinderGeometry(0.3, 0.45, h * 0.45, 5), '#6B4A2E', pts.map(p => [p[0], p[1] + h * 0.22, p[2], 0, p[3] || 1]));
    K.instanced(cone ? new THREE.ConeGeometry(h * 0.22, h * 0.8, 6) : new THREE.IcosahedronGeometry(h * 0.36, 0), crown, pts.map(p => [p[0], p[1] + h * (cone ? 0.62 : 0.66), p[2], K.rnd() * 6, p[3] || 1]));
  };
  K.terrain = (size, seg, H, colorAt, c = '#888') => {
    const g = new THREE.PlaneGeometry(size, size, seg, seg); g.rotateX(-Math.PI / 2);
    const p = g.attributes.position, col = [], cc = new THREE.Color();
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), y = H(x, z); p.setY(i, y); cc.set(colorAt ? colorAt(x, y, z) : c); col.push(cc.r, cc.g, cc.b); }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 })); m.receiveShadow = true; scene.add(m); return m;
  };
  return K;
}

// pointed (Mughal) arch shape, w wide, h tall
function archShape(w, h) {
  const s = new THREE.Shape(), r = w / 2, sh = h - r * 1.2;
  s.moveTo(-r, 0); s.lineTo(-r, sh); s.quadraticCurveTo(-r, sh + r * 0.9, 0, h); s.quadraticCurveTo(r, sh + r * 0.9, r, sh); s.lineTo(r, 0); s.lineTo(-r, 0); return s;
}
function roundArch(w, h) { const s = new THREE.Shape(), r = w / 2; s.moveTo(-r, 0); s.lineTo(-r, h - r); s.absarc(0, h - r, r, Math.PI, 0, true); s.lineTo(r, 0); s.lineTo(-r, 0); return s; }
function arch(K, w, h, depth, c, x, y, z, ry = 0, round) {
  const g = new THREE.ExtrudeGeometry(round ? roundArch(w, h) : archShape(w, h), { depth, bevelEnabled: false }); g.translate(0, 0, -depth / 2);
  const m = K.put(g, c, x, y, z); m.rotation.y = ry; return m;
}
// many arches at once (instanced): list of [x, y, z, ry]
function arches(K, w, h, depth, c, list, round) {
  const g = new THREE.ExtrudeGeometry(round ? roundArch(w, h) : archShape(w, h), { depth, bevelEnabled: false }); g.translate(0, 0, -depth / 2);
  return K.instanced(g, c, list);
}
// hip roof with upturned corners (Korean / East Asian), centred at x,y,z; w along x, d along z
function hipRoof(K, w, d, h, lift, c, x, y, z, tiled) {
  const W = w / 2, D = d / 2, R = w * 0.28;
  const v = [
    [-W, lift, -D], [W, lift, -D], [W, lift, D], [-W, lift, D],   // corners (lifted)
    [0, 0, -D], [W, 0, 0], [0, 0, D], [-W, 0, 0],                  // edge mid-points (sag)
    [-R, h, 0], [R, h, 0]];                                        // ridge
  const f = [[3, 6, 8], [6, 9, 8], [6, 2, 9], [0, 8, 4], [4, 8, 9], [4, 9, 1], [1, 9, 5], [5, 9, 2], [3, 8, 7], [7, 8, 0]];
  const pos = [], uv = []; f.forEach(t => t.forEach(i => { pos.push(...v[i]); uv.push(v[i][0] / 10, (Math.abs(v[i][2]) + v[i][1]) / 6); }));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals();
  const m = K.put(g, tiled ? K.tex('tiles', c, 1, 1, { side: THREE.DoubleSide, bumpScale: 0.5, roughness: 0.75 }) : K.mat(c, { side: THREE.DoubleSide }), x, y, z); return m;
}
// stepped pyramid: n courses of blocks (casing gone) or a smooth cap
function pyramid(K, base, h, x, z, c, cap) {
  const T = THREE, g = new T.ConeGeometry(base / Math.SQRT2, h, 4, 1); g.rotateY(Math.PI / 4);
  const p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) { const px = p.getX(i), py = p.getY(i), pz = p.getZ(i); uv.setXY(i, (px + pz) / 8, py / 2.2); }
  const m = K.put(g, K.tex('blocks', c, 1, 1, { bumpScale: 1.4, roughness: 0.95 }), x, h / 2, z);
  if (cap) { const ch = h * cap, cg = new T.ConeGeometry(base / Math.SQRT2 * cap, ch, 4, 1); cg.rotateY(Math.PI / 4); K.put(cg, K.mat('#E8D7B0', { roughness: 0.6 }), x, h - ch / 2 + 0.05, z); }
  return m;
}

// ---------- the landmarks ----------
export const LANDMARKS = [
  { id: 'taj', name: 'Taj Mahal', country: 'India', cc: 356, place: 'Agra', hello: ['Namaste', 'नमस्ते', 'Hindi'], ground: '#6C8F3E', sky: 'warm',
    facts: [
      ['A promise in marble', 'The Mughal emperor Shah Jahan built it as a tomb for his wife Mumtaz Mahal. Work began in 1632 and the whole complex was finished around 1653.'],
      ['Leaning on purpose', 'The four minarets tilt very slightly outward, so that in an earthquake they would fall away from the tomb.'],
      ['A garden of paradise', 'The charbagh garden is split into four parts by water channels, a Mughal picture of the gardens of paradise. The long pool doubles the tomb in its reflection.'],
      ['Stones from across Asia', 'Flowers and verses from the Quran are inlaid into the marble with jasper, jade, turquoise, lapis lazuli and other stones, a technique called pietra dura.'],
      ['Twin red buildings', 'A red sandstone mosque stands on one side of the tomb, and an identical building, the jawab, mirrors it on the other side purely for symmetry.'],
      ['Visiting tip', 'The Taj Mahal is closed on Fridays for prayers. Come at sunrise, when the marble turns pink and the crowds are smallest. It has been a UNESCO World Heritage Site since 1983.']],
    build(K) {
      K.ground(260, '#6C8F3E', 0, 'grass');
      const W = '#F3EFE6', S = '#DCD5C6', RED = '#A44A3C', M = K.tex('marble', W, 3, 3, { roughness: 0.55, bumpScale: 0.25 }), MS = K.tex('marble', W, 1, 1, { roughness: 0.5, bumpScale: 0.2, flatShading: false });
      const SAND = K.tex('blocks', RED, 6, 2, { bumpScale: 0.6 });
      K.put(new K.THREE.BoxGeometry(70, 1.6, 66), SAND, 0, 0.8, -2);                                  // red sandstone terrace
      K.put(new K.THREE.BoxGeometry(46, 2.4, 46), M, 0, 2.8, 0);                                      // marble plinth
      const plN = []; for (let i = -9; i <= 9; i += 2) for (let a = 0; a < 4; a++) { const ang = a * Math.PI / 2; plN.push([Math.sin(ang) * 23.05 + Math.cos(ang) * i * 2.2, 1.7, Math.cos(ang) * 23.05 - Math.sin(ang) * i * 2.2, ang]); }
      arches(K, 1.4, 2, 0.3, '#B8AE9C', plN);                                                         // blind arcade round the plinth
      const body = K.put(new K.THREE.CylinderGeometry(13, 13, 18, 8), M, 0, 13, 0); body.rotation.y = Math.PI / 8;
      for (let i = 0; i < 4; i++) {                                                                    // great iwans (pishtaqs) on each face
        const a = i * Math.PI / 2, nx = Math.sin(a), nz = Math.cos(a), sx = Math.cos(a), sz = -Math.sin(a);
        K.put(new K.THREE.BoxGeometry(11.5, 17, 0.8), M, nx * 12.3, 12.6, nz * 12.3).rotation.y = a;
        arch(K, 7, 12.4, 1, '#CFC6B3', nx * 12.55, 4, nz * 12.55, a);
        arch(K, 5.2, 9.4, 1.1, '#8E8576', nx * 12.6, 4, nz * 12.6, a);                                // the deep recess
        K.box(10.2, 0.35, 0.3, '#2E2A25', nx * 12.75, 20.3, nz * 12.75).rotation.y = a;              // calligraphy band
        for (const s of [-1, 1]) { K.box(0.35, 15.6, 0.3, '#2E2A25', nx * 12.75 + sx * s * 5.1, 12.6, nz * 12.75 + sz * s * 5.1).rotation.y = a;
          K.cyl(0.35, 0.35, 2.2, 8, W, nx * 12.7 + sx * s * 5.75, 22.2, nz * 12.7 + sz * s * 5.75); K.cone(0.45, 1, 8, W, nx * 12.7 + sx * s * 5.75, 23.8, nz * 12.7 + sz * s * 5.75); }
        for (const s of [-1, 1]) for (const y of [4, 11.2]) { arch(K, 2.6, 5, 0.6, '#B5AC9A', nx * 11.9 + sx * s * 8.4, y, nz * 11.9 + sz * s * 8.4, a); }
        // flower inlay panels at the base
        for (const s of [-1, 1]) K.box(2.2, 2.4, 0.2, '#C9B38A', nx * 12.75 + sx * s * 3.9, 5.4, nz * 12.75 + sz * s * 3.9).rotation.y = a;
      }
      K.put(new K.THREE.CylinderGeometry(7.2, 7.4, 5, 32), M, 0, 24.5, 0);                            // drum
      for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; const b = K.box(0.9, 3.4, 0.3, '#CFC6B3', Math.sin(a) * 7.3, 24.5, Math.cos(a) * 7.3); b.rotation.y = a; }
      const dome = [[0, 0], [7.4, 0], [8.8, 2.6], [9.4, 6], [8.7, 9.6], [6.6, 12.6], [3.8, 15], [1.6, 17], [0.5, 18.6], [0, 19]];
      K.lathe(dome, 40, MS, 0, 27, 0);
      K.lathe([[0, 0], [2.4, 0], [1.8, 0.8], [0.6, 1.2], [0, 1.4]], 16, W, 0, 45.6, 0, { flatShading: false });   // lotus top
      K.cyl(0.18, 0.35, 4.6, 8, '#C9A54A', 0, 49.2, 0, { metalness: 0.7, roughness: 0.3 });
      for (const y of [48, 49.4, 50.6]) K.ball(0.55, '#C9A54A', 0, y, 0, { metalness: 0.7, roughness: 0.3 });
      K.cone(0.3, 1.4, 8, '#C9A54A', 0, 52, 0, { metalness: 0.7, roughness: 0.3 });
      for (const [x, z] of [[8.6, 8.6], [-8.6, 8.6], [8.6, -8.6], [-8.6, -8.6]]) {                    // chhatris
        for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; K.cyl(0.22, 0.22, 3.2, 6, W, x + Math.cos(a) * 1.9, 23.8, z + Math.sin(a) * 1.9); }
        K.cyl(2.4, 2.4, 0.5, 16, W, x, 25.6, z);
        K.lathe(dome.map(p => [p[0] * 0.3, p[1] * 0.3]), 20, W, x, 25.8, z, { flatShading: false });
        K.cyl(0.06, 0.1, 1.2, 6, '#C9A54A', x, 32, z, { metalness: 0.7, roughness: 0.3 });
      }
      for (const [x, z] of [[21, 21], [-21, 21], [21, -21], [-21, -21]]) {                            // minarets
        const mm = K.put(new K.THREE.CylinderGeometry(1.05, 1.5, 34, 16), K.tex('marble', W, 2, 6, { roughness: 0.55, bumpScale: 0.2, flatShading: false }), x, 21, z); mm.rotation.z = Math.sign(x) * 0.012; mm.rotation.x = -Math.sign(z) * 0.012;
        for (const h of [12, 22, 32]) { K.cyl(2.1, 1.6, 0.7, 16, S, x, 4 + h, z); for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2; K.box(0.15, 0.7, 0.15, S, x + Math.cos(a) * 1.95, 4.7 + h, z + Math.sin(a) * 1.95); } }
        for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; K.cyl(0.16, 0.16, 2.4, 6, W, x + Math.cos(a) * 1.2, 39.2, z + Math.sin(a) * 1.2); }
        K.cyl(1.6, 1.6, 0.4, 12, W, x, 40.6, z);
        K.lathe(dome.map(p => [p[0] * 0.2, p[1] * 0.2]), 16, W, x, 40.8, z, { flatShading: false });
        K.cyl(0.05, 0.08, 0.9, 6, '#C9A54A', x, 45.2, z, { metalness: 0.7, roughness: 0.3 });
      }
      // charbagh garden: walkways, pool, cross channel, fountains, flower beds, cypress rows
      K.box(14, 0.4, 76, '#E7E2D6', 0, 0.2, 70); K.box(76, 0.4, 8, '#E7E2D6', 0, 0.21, 72);
      K.water(5.5, 72, 0, 0.45, 70, '#3F7FA8'); K.water(70, 3.2, 0, 0.46, 72, '#3F7FA8');
      K.box(10, 1, 10, '#EDE8DC', 0, 0.5, 72); K.water(8, 8, 0, 1.05, 72, '#4C8CB4');
      const fount = []; for (let z = 38; z < 106; z += 4) if (Math.abs(z - 72) > 6) fount.push([0, 0.9, z]);
      K.instanced(new K.THREE.ConeGeometry(0.18, 1, 6), K.mat('#DDEEFF', { transparent: true, opacity: 0.75 }), fount);
      for (const sx of [-1, 1]) for (const sz of [52, 92]) K.box(26, 0.5, 30, '#5F8F3A', sx * 22, 0.25, sz);
      const cyp = []; for (let z = 36; z < 108; z += 5) for (const x of [-9, 9, -35, 35]) if (Math.abs(z - 72) > 6) cyp.push([x, 0, z]);
      K.forest(cyp.map(p => [p[0], 0, p[2], 1.1]), 7, '#2E5130', true);
      for (let i = 0; i < 70; i++) { const sx = K.rnd() < 0.5 ? -1 : 1, x = sx * (12 + K.rnd() * 22), z = 40 + K.rnd() * 64; if (Math.abs(z - 72) < 7) continue; K.ball(0.5, ['#E85A71', '#F5C542', '#FF8C42', '#C64191'][i % 4], x, 0.7, z, undefined, 0); }
      for (const s of [-1, 1]) {                                                                       // red sandstone mosque and jawab
        K.put(new K.THREE.BoxGeometry(34, 10, 14), K.tex('blocks', RED, 5, 2, { bumpScale: 0.6 }), s * 52, 5.8, 0);
        for (const dz of [-8, 0, 8]) { K.cyl(2.4, 2.6, 1.5, 16, RED, s * 52, 11.5, dz); K.lathe(dome.map(p => [p[0] * (dz ? 0.28 : 0.36), p[1] * (dz ? 0.28 : 0.36)]), 20, W, s * 52, 12.2, dz, { flatShading: false }); }
        arch(K, 5, 8.5, 0.8, '#5E2A22', s * 52 - s * 7.1, 0.8, 0, s * Math.PI / 2);
        for (const dz of [-11, -5.5, 5.5, 11]) arch(K, 2.8, 5.4, 0.6, '#6E3027', s * 52 - s * 7.1, 0.8, dz, s * Math.PI / 2);
        for (const dz of [-7, 7]) for (const dx of [-17, 17]) { K.cyl(0.9, 1, 12, 8, RED, s * 52 + dx, 6, dz); K.lathe(dome.map(p => [p[0] * 0.13, p[1] * 0.13]), 12, W, s * 52 + dx, 12, dz, { flatShading: false }); }
      }
      // the great gate (Darwaza-i-Rauza) at the far end of the garden
      K.put(new K.THREE.BoxGeometry(36, 20, 10), K.tex('blocks', RED, 6, 3, { bumpScale: 0.6 }), 0, 10, 116);
      arch(K, 9, 15, 1, '#4E241D', 0, 1, 110.6, 0);
      K.box(10, 16, 0.3, '#F3EFE6', 0, 9.5, 110.9).scale.set(1.08, 1.02, 1);
      for (let i = -5; i <= 5; i++) { K.cyl(0.6, 0.7, 1.2, 10, '#F3EFE6', i * 3, 20.6, 111.2); K.lathe(dome.map(p => [p[0] * 0.08, p[1] * 0.08]), 10, W, i * 3, 21.2, 111.2, { flatShading: false }); }
      for (const s of [-1, 1]) { K.cyl(1.5, 1.7, 24, 8, RED, s * 18, 12, 112); K.cyl(1.8, 1.8, 0.4, 8, W, s * 18, 24.2, 112); K.lathe(dome.map(p => [p[0] * 0.2, p[1] * 0.2]), 14, W, s * 18, 24.4, 112, { flatShading: false }); }
      K.box(260, 6, 3, RED, 0, 3, 120); for (const s of [-1, 1]) K.box(3, 6, 150, RED, s * 70, 3, 50);
      K.crowd(K.scatter(70, 0, 70, 12, 70, 0.4, (x, z) => Math.abs(x) < 3.2).concat(K.scatter(30, 0, 30, 60, 14, 1.6)), 0.9);
      K.forest(K.scatter(70, 0, 0, 420, 420, 0, (x, z) => Math.hypot(x, z) < 130).map(p => [p[0], 0, p[2], 1 + K.rnd()]), 8, '#4D7A35');
      return { target: [0, 20, 10], cam: [26, 24, 112], hot: [[0, 52, 0], [21, 46, 21], [0, 2, 60], [12.8, 8, 0], [-52, 15, 0], [0, 24, 112]] };
    } },

  { id: 'wall', name: 'Great Wall', country: 'China', cc: 156, place: 'Mutianyu, near Beijing', hello: ['Nǐ hǎo', '你好', 'Mandarin'], ground: '#4F7A3A', sky: 'haze',
    facts: [
      ['Ming masonry', 'Most of the wall you can walk on today, including Mutianyu, was built by the Ming dynasty between 1368 and 1644.'],
      ['21,000 km of walls', 'Counting every section from different dynasties, a 2012 survey measured about 21,196 km of walls.'],
      ['Myth buster', 'You cannot see it from space with the naked eye. It is long, but only a few metres wide.'],
      ['Watchtowers on every ridge', 'Soldiers lived and stored weapons in the towers. They signalled to each other with smoke by day and fire at night.'],
      ['Sticky rice mortar', 'Ming builders mixed sticky rice soup into their lime mortar, which helps explain why some sections have survived for 500 years.'],
      ['Visiting tip', 'Mutianyu is greener and quieter than Badaling. Ride the cable car up, and if you like, take the toboggan slide back down.']],
    build(K) {
      const T = K.THREE, H = (x, z) => 14 * Math.sin(x * 0.021) * Math.cos(z * 0.017) + 9 * Math.sin(x * 0.047 + z * 0.031) + 6 * Math.cos(z * 0.05) + 10 - Math.abs(z - 22 * Math.sin(x * 0.024)) * -0.12;
      K.terrain(520, 120, H, (x, y) => { const r = K.rnd(); return r < 0.015 ? '#B87436' : r < 0.025 ? '#9C4E32' : y > 26 ? '#5E8247' : r < 0.5 ? '#4A7238' : '#517A3C'; });
      const path = x => 22 * Math.sin(x * 0.024);
      const stone = K.tex('blocks', '#8E8474', 1, 2, { bumpScale: 1.2 }), top = '#A69C8B', walk = K.tex('paving', '#9E9585', 1, 1, { bumpScale: 0.5 }), ren = [], gaps = [], walkers = [];
      for (let x = -230; x < 230; x += 3) {
        const z = path(x), z2 = path(x + 3), y = H(x, z), y2 = H(x + 3, z2), len = Math.hypot(3, z2 - z, y2 - y), ry = -Math.atan2(z2 - z, 3), rz = Math.atan2(y2 - y, Math.hypot(3, z2 - z));
        const seg = K.put(new T.BoxGeometry(len + 0.3, 6, 5.2), stone, x + 1.5, (y + y2) / 2 + 2, (z + z2) / 2); seg.rotation.y = ry; seg.rotation.z = rz;
        const w = K.put(new T.BoxGeometry(len + 0.3, 0.15, 4.2), walk, x + 1.5, (y + y2) / 2 + 5.05, (z + z2) / 2); w.rotation.y = ry; w.rotation.z = rz;
        const n = new T.Vector3(-(z2 - z), 0, 3).normalize();
        ren.push([x + 1.5 + n.x * 2.4, (y + y2) / 2 + 5.7, (z + z2) / 2 + n.z * 2.4, ry]);           // crenellated outer parapet
        ren.push([x + 1.5 + n.x * -2.4, (y + y2) / 2 + 5.4, (z + z2) / 2 + n.z * -2.4, ry, 0.8]);   // lower inner parapet
        if (K.rnd() < 0.18 && Math.abs(x) % 45 > 8) walkers.push([x + 1.5, (y + y2) / 2 + 5.1, (z + z2) / 2]);
      }
      K.instanced(new T.BoxGeometry(1.5, 1.5, 0.6), top, ren);
      for (let x = -225; x < 230; x += 45) {                                                         // watchtowers
        const z = path(x), y = H(x, z);
        K.put(new T.BoxGeometry(9.5, 12, 9.5), K.tex('blocks', '#8A8070', 2, 2, { bumpScale: 1.2 }), x, y + 4, z);
        K.box(10.4, 0.8, 10.4, top, x, y + 10.4, z);
        for (let a = 0; a < 4; a++) for (const s of [-2.5, 0, 2.5]) { const ang = a * Math.PI / 2; arch(K, 1.3, 2.6, 0.4, '#2A2724', x + Math.sin(ang) * 4.8 + Math.cos(ang) * s, y + 5.2, z + Math.cos(ang) * 4.8 - Math.sin(ang) * s, ang, true); }
        const cr = []; for (let a = 0; a < 4; a++) for (let k = -2; k <= 2; k++) { const ang = a * Math.PI / 2; cr.push([x + Math.sin(ang) * 4.9 + Math.cos(ang) * k * 2, y + 11.5, z + Math.cos(ang) * 4.9 - Math.sin(ang) * k * 2, ang]); }
        K.instanced(new T.BoxGeometry(1.2, 1.4, 0.5), top, cr);
        if (Math.abs(x) < 50 || x === 135) { K.box(6, 2.6, 6, '#6E5E4E', x, y + 12.2, z); hipRoof(K, 9, 9, 3, 0.8, '#3E3A38', x, y + 13.5, z, true); }
      }
      K.crowd(walkers, 1.7);
      const fp = K.scatter(700, 0, 0, 500, 500, H, (x, z) => Math.abs(z - path(x)) < 7).map(p => [p[0], p[1], p[2], 0.7 + K.rnd() * 0.6]);
      K.forest(fp, 5, '#3F6A30');
      for (let i = 0; i < 26; i++) { const a = K.rnd() * Math.PI * 2, r = 280 + K.rnd() * 160; K.cone(60 + K.rnd() * 60, 70 + K.rnd() * 80, 7, i % 2 ? '#6E7F8E' : '#7F8E9B', Math.cos(a) * r, 25, Math.sin(a) * r); }
      const tx = 0, tz = path(0), ty = H(0, tz);
      return { target: [tx, ty + 6, tz], cam: [55, ty + 34, tz + 70], hot: [[tx, ty + 18, tz], [-90, H(-90, path(-90)) + 9, path(-90)], [90, H(90, path(90)) + 9, path(90)], [45, H(45, path(45)) + 14, path(45)], [20, H(20, path(20)) + 6, path(20)], [-45, H(-45, path(-45)) + 14, path(-45)]] };
    } },

  { id: 'gbg', name: 'Gyeongbokgung Palace', country: 'Korea', cc: 410, place: 'Seoul', hello: ['Annyeonghaseyo', '안녕하세요', 'Korean'], ground: '#B9B3A5', sky: 'clear',
    facts: [
      ['Palace of the Joseon kings', 'Built in 1395, three years after the Joseon dynasty was founded, it was the main royal palace in Seoul. Its name means “palace greatly blessed by heaven”.'],
      ['The throne hall', 'Geunjeongjeon, the two-storey throne hall, is where kings received officials and foreign envoys. It is a National Treasure of Korea.'],
      ['Rows of rank', 'The stone markers in the courtyard told officials where to stand, by rank, during royal ceremonies.'],
      ['Rebuilt from ashes', 'It burned during the Japanese invasions of 1592 and stood in ruins until it was rebuilt in 1867. Restoration work still continues today.'],
      ['A pavilion on the water', 'Gyeonghoeru, held up by 48 stone pillars over a square pond, was used for royal banquets and receiving foreign guests.'],
      ['Wear a hanbok', 'Visitors dressed in hanbok, Korean traditional clothing, get in free. Catch the royal guard-changing ceremony at Gwanghwamun, the main gate.']],
    build(K) {
      const T = K.THREE; K.ground(320, '#7E9A5A', 0, 'grass');
      K.put(new T.BoxGeometry(110, 0.4, 130), K.tex('paving', '#C8C1B2', 14, 16, { bumpScale: 0.4 }), 0, 0.2, 10);
      const red = '#9E2F27', roof = '#5A606A', st = '#D7D1C3', DAN = K.tex('dancheong', '#2F7A6A', 6, 1), LAT = K.tex('windows', '#C9B48E', 6, 2), STONE = K.tex('blocks', st, 4, 1, { bumpScale: 0.5 });
      K.put(new T.BoxGeometry(44, 2, 30), STONE, 0, 1.4, -10); K.put(new T.BoxGeometry(38, 2, 24), STONE, 0, 3.4, -10);      // two-tier stone terrace (woldae)
      const bal = []; for (let x = -21; x <= 21; x += 1.5) for (const z of [-24.8, 4.8]) bal.push([x, 2.9, z]); for (let z = -24; z <= 4; z += 1.5) for (const x of [-21.8, 21.8]) bal.push([x, 2.9, z]);
      K.instanced(new T.BoxGeometry(0.3, 1, 0.3), st, bal);
      for (const s of [-1, 1]) K.box(1, 1.4, 1, '#BDB6A6', s * 21.8, 3.1, 4.8);
      K.put(new T.BoxGeometry(7, 4.4, 10), K.tex('steps', st, 1, 2), 0, 2.2, 10);                                                // central stair
      const cols = []; for (let i = 0; i < 7; i++) for (let j = 0; j < 4; j++) cols.push([-15 + i * 5, 9.2, -19 + j * 6]);
      K.instanced(new T.CylinderGeometry(0.55, 0.62, 10, 10), red, cols);
      K.put(new T.BoxGeometry(30, 9.6, 17), LAT, 0, 9.4, -10);                                                                 // latticed walls
      K.put(new T.BoxGeometry(33, 1.6, 20), DAN, 0, 14.8, -10);                                                               // painted bracket band (dancheong)
      const br = []; for (let x = -15; x <= 15; x += 1.5) for (const z of [-20.4, 0.4]) br.push([x, 15.8, z]); K.instanced(new T.BoxGeometry(0.9, 0.6, 1.2), '#2F7A6A', br);
      hipRoof(K, 42, 28, 5.5, 2.4, roof, 0, 15.4, -10, true);
      K.put(new T.BoxGeometry(24, 4, 13), LAT, 0, 19, -10); K.put(new T.BoxGeometry(26, 1.2, 15), DAN, 0, 21.4, -10);
      hipRoof(K, 34, 22, 7, 2.8, roof, 0, 21.8, -10, true);
      K.box(15, 0.9, 0.9, '#5A5F66', 0, 28.8, -10); for (const s of [-1, 1]) K.box(1.2, 1.8, 1.2, '#5A5F66', s * 7.6, 29.2, -10);
      const japs = []; for (let k = 0; k < 7; k++) for (const [cx, cz] of [[-19, -22], [19, -22], [-19, 2], [19, 2]]) japs.push([cx * (1 - k * 0.04), 17.6 + k * 0.1, cz * (1 - k * 0.03) - 10 * k * 0.0, 0]);   // japsang figures on roof hips
      K.instanced(new T.BoxGeometry(0.5, 0.7, 0.5), '#5A5F66', japs.slice(0, 16));
      const rank = []; for (let z = 16; z < 54; z += 3.2) for (const s of [-1, 1]) rank.push([s * 6, 0.9, z]); K.instanced(new T.BoxGeometry(0.8, 1.2, 0.6), st, rank);
      K.box(5, 0.5, 44, '#B7AF9E', 0, 0.45, 32);                                                                                // royal walk (eodo)
      const cor = [];                                                                                                          // covered corridors (hoenang) round the courtyard
      for (const s of [-1, 1]) { K.put(new T.BoxGeometry(5, 4.6, 110), LAT, s * 52.5, 2.3, 0); hipRoof(K, 9, 112, 3, 0.4, roof, s * 52.5, 4.6, 0, true); for (let z = -54; z <= 54; z += 3.6) cor.push([s * 50, 2.3, z]); }
      K.put(new T.BoxGeometry(110, 4.6, 5), LAT, 0, 2.3, -57.5); hipRoof(K, 112, 9, 3, 0.4, roof, 0, 4.6, -57.5, true);
      K.put(new T.BoxGeometry(110, 4.6, 5), LAT, 0, 2.3, 57.5); hipRoof(K, 112, 9, 3, 0.4, roof, 0, 4.6, 57.5, true);
      for (let x = -54; x <= 54; x += 3.6) cor.push([x, 2.3, 55], [x, 2.3, -55]);
      K.instanced(new T.CylinderGeometry(0.3, 0.3, 4.6, 8), red, cor);
      K.put(new T.BoxGeometry(16, 7, 8), LAT, 0, 3.5, 57); K.put(new T.BoxGeometry(17, 1, 9), DAN, 0, 7.2, 57); hipRoof(K, 22, 12, 4, 1.6, roof, 0, 7.6, 57, true);   // Geunjeongmun
      // Gwanghwamun, the main gate, further south with its stone base and three arches
      K.put(new T.BoxGeometry(44, 10, 14), K.tex('blocks', '#CFC7B5', 6, 2, { bumpScale: 0.8 }), 0, 5, 118);
      for (const x of [-9, 0, 9]) arch(K, x ? 4.6 : 5.6, x ? 6.6 : 7.4, 14.4, '#2A2622', x, 0, 118, 0, true);
      K.put(new T.BoxGeometry(30, 5, 9), LAT, 0, 12.5, 118); K.put(new T.BoxGeometry(31, 1, 10), DAN, 0, 15.3, 118);
      hipRoof(K, 38, 16, 4.5, 1.6, roof, 0, 15.8, 118, true); K.put(new T.BoxGeometry(26, 3, 9), LAT, 0, 19.6, 118); hipRoof(K, 32, 14, 5, 1.8, roof, 0, 21.1, 118, true);
      for (const s of [-1, 1]) { K.put(new T.BoxGeometry(80, 6, 3), K.tex('blocks', '#E5DED0', 10, 1), s * 62, 3, 118); }
      K.crowd([[-6, 0.4, 128], [-3, 0.4, 128], [3, 0.4, 128], [6, 0.4, 128], [-4, 0.4, 131], [4, 0.4, 131]], 1.8);   // the gate guards
      K.crowd(K.scatter(70, 0, 30, 90, 46, 0.4, (x, z) => Math.abs(x) < 3 && z < 52).concat(K.scatter(40, 0, 90, 100, 40, 0.1)), 1.7);
      // Gyeonghoeru: a pavilion on 48 stone pillars over a square pond (to the west)
      K.water(60, 54, -100, 0.15, -30, '#3A6E86'); K.put(new T.BoxGeometry(34, 1, 28), K.tex('blocks', st, 4, 1), -100, 1.6, -30);
      const pil = []; for (let i = 0; i < 8; i++) for (let j = 0; j < 6; j++) pil.push([-114 + i * 4, 4.3, -40 + j * 4]); K.instanced(new T.BoxGeometry(0.9, 5.4, 0.9), st, pil);
      K.box(32, 1, 24, '#6E4A32', -100, 7.4, -30); for (const s of [-1, 1]) for (let i = 0; i < 8; i++) K.cyl(0.35, 0.35, 4, 8, red, -114 + i * 4, 9.8, -30 + s * 10);
      K.put(new T.BoxGeometry(33, 1, 25), DAN, -100, 12.2, -30); hipRoof(K, 40, 32, 6, 2.2, roof, -100, 12.6, -30, true);
      for (let i = 0; i < 9; i++) K.ball(55 + K.rnd() * 25, '#557A4A', -220 + i * 55, -8, -260 - K.rnd() * 40, undefined, 1);  // Bugaksan behind
      K.forest(K.scatter(60, 0, 0, 340, 340, 0, (x, z) => Math.abs(x) < 70 && z > -70 && z < 130 || (Math.abs(x + 100) < 40 && Math.abs(z + 30) < 34)).map(p => [p[0], 0, p[2], 1 + K.rnd() * 0.6]), 9, '#4F7A3C');
      K.forest(K.scatter(14, 0, 0, 300, 300, 0, (x, z) => Math.hypot(x, z) < 80).map(p => [p[0], 0, p[2], 1]), 9, '#C45A2C');
      return { target: [0, 12, 0], cam: [52, 46, 112], hot: [[0, 30, -10], [0, 18, -1], [6, 3, 30], [0, 8, 57], [-100, 18, -30], [0, 24, 118]] };
    } },

  { id: 't101', name: 'Taipei 101', country: 'Taiwan', cc: 158, place: 'Taipei', hello: ['Nǐ hǎo', '你好', 'Mandarin'], ground: '#4B5563', sky: 'clear',
    facts: [
      ['Once the world’s tallest', 'At 508 m, it was the tallest building in the world from 2004 until 2010.'],
      ['Eight times eight', 'Its eight stacked sections of eight floors each echo a growing bamboo stalk, and 8 is a lucky number in Chinese culture.'],
      ['Lucky coins', 'The giant round emblems near the base are shaped like ancient coins, a symbol of prosperity. Ruyi symbols on the tower stand for good fortune.'],
      ['A 660-tonne pendulum', 'A giant steel ball hangs near the top as a tuned mass damper, steadying the tower in typhoons and earthquakes. You can visit it.'],
      ['Express elevators', 'Its elevators climb from the 5th to the 89th-floor observatory in about 37 seconds, among the fastest in the world.'],
      ['New Year fireworks', 'Every New Year’s Eve, fireworks burst from the whole height of the tower. Hike nearby Elephant Mountain for the classic view.']],
    build(K) {
      const T = K.THREE; K.ground(420, '#6B7A5E', 0, 'grass');
      K.put(new T.BoxGeometry(260, 0.3, 260), K.tex('paving', '#5B6470', 20, 20, { bumpScale: 0.2 }), 0, 0.15, 0);
      const rd = []; for (let i = -120; i <= 120; i += 40) { K.box(260, 0.32, 5, '#3B4048', 0, 0.2, i); K.box(5, 0.33, 260, '#3B4048', i, 0.21, 0); }
      const glass = K.tex('curtain', '#4E8E8C', 3, 6, { metalness: 0.55, roughness: 0.22, bumpScale: 0.1 }); K.glow.push([glass, '#7FF2E6']);
      const sq = (rt, rb, h, y) => { const m = K.put(new T.CylinderGeometry(rt, rb, h, 4), glass, 0, y, 0); m.rotation.y = Math.PI / 4; return m; };
      K.put(new T.BoxGeometry(54, 12, 34), K.tex('windows', '#B9C3CC', 6, 2), 0, 6, 12);                             // mall podium
      K.box(20, 0.6, 6, '#C9A54A', 0, 12.4, 29, { metalness: 0.6, roughness: 0.35 });
      sq(11.5, 14.5, 64, 32);                                                                                          // base
      const gold = K.mat('#C9A54A', { metalness: 0.7, roughness: 0.3 });
      for (let i = 0; i < 8; i++) {                                                                                     // eight flared sections, each with ruyi corner ornaments
        const y = 64 + 11 + i * 22; sq(14.2, 10.6, 22, y);
        for (let a = 0; a < 4; a++) { const ang = a * Math.PI / 2 + Math.PI / 4; const o = K.put(new T.TorusGeometry(1.4, 0.4, 6, 12), gold, Math.cos(ang) * 13.2, y - 9, Math.sin(ang) * 13.2); o.rotation.y = -ang + Math.PI / 2; }
        K.box(20.4, 0.5, 20.4, '#2E5554', 0, y + 11, 0).rotation.y = Math.PI / 4;
      }
      sq(7.5, 9, 12, 246); sq(5, 6.5, 8, 256);
      K.cyl(0.6, 1.4, 44, 8, '#C8CED4', 0, 282, 0, { metalness: 0.7, roughness: 0.3 });
      const tip = K.mat('#FF4040'); K.glow.push([tip, '#FF2020']); K.put(new T.SphereGeometry(0.8, 8, 6), tip, 0, 304.5, 0);
      for (let a = 0; a < 4; a++) { const r = K.put(new T.TorusGeometry(4, 0.7, 8, 24), gold, Math.sin(a * Math.PI / 2) * 10.8, 58, Math.cos(a * Math.PI / 2) * 10.8); r.rotation.y = a * Math.PI / 2; const sqh = K.box(2.2, 2.2, 0.8, '#2E5554', Math.sin(a * Math.PI / 2) * 10.9, 58, Math.cos(a * Math.PI / 2) * 10.9); sqh.rotation.y = a * Math.PI / 2; }
      const win = K.tex('windows', '#8D99A6', 1, 3); K.glow.push([win, '#FFD58A']);
      for (let i = 0; i < 90; i++) {
        const x = (K.rnd() - 0.5) * 230, z = (K.rnd() - 0.5) * 230; if (Math.abs(x) < 34 && Math.abs(z) < 34) continue; if (Math.abs(((x % 40) + 40) % 40 - 20) > 14 || Math.abs(((z % 40) + 40) % 40 - 20) > 14) continue;
        const h = 8 + K.rnd() * 55; K.put(new T.BoxGeometry(10 + K.rnd() * 6, h, 10 + K.rnd() * 6), win, x, h / 2, z);
      }
      K.forest(K.scatter(80, 0, 0, 240, 240, 0.3, (x, z) => Math.abs(((x % 40) + 40) % 40 - 20) < 15 && Math.abs(((z % 40) + 40) % 40 - 20) < 15).map(p => [p[0], 0.3, p[2], 0.8]), 6, '#4F8A45');
      K.crowd(K.scatter(80, 0, 40, 60, 30, 0.3, (x, z) => Math.abs(x) < 27 && z < 29), 1.7);
      for (let i = 0; i < 6; i++) K.ball(70 + K.rnd() * 30, '#4C7845', 180 + i * 40, -20, -180 - K.rnd() * 60, undefined, 1);   // Elephant Mountain side
      return { target: [0, 130, 0], cam: [210, 120, 330], hot: [[0, 300, 0], [0, 160, 13], [10.8, 58, 12], [0, 232, 0], [0, 64, 15], [-240, 90, -200]] };
    } },

  { id: 'chichen', name: 'Chichén Itzá', country: 'Mexico', cc: 484, place: 'Yucatán', hello: ['Hola', 'Hola', 'Spanish'], ground: '#7A9A4A', sky: 'warm',
    facts: [
      ['Temple of Kukulcán', 'El Castillo was built by the Maya between about the 9th and 12th centuries, honouring the feathered-serpent god Kukulcán.'],
      ['A stone calendar', 'Each of the four stairways has 91 steps. Add the top platform and you get 365, one for each day of the year.'],
      ['The serpent of light', 'At the spring and autumn equinoxes, the afternoon sun casts a shadow that looks like a serpent sliding down the north staircase to the stone heads at its foot.'],
      ['Temple of the Warriors', 'Rows of carved columns, once roofed, show warriors in battle dress. A reclining chacmool figure waits at the top of the temple.'],
      ['The Great Ball Court', 'About 168 m long, it is the largest ball court in ancient Mesoamerica. Players had to send a heavy rubber ball through stone rings high on the walls.'],
      ['The Sacred Cenote', 'This natural sinkhole was a place of pilgrimage. Divers have found jade, gold and other offerings in its waters. Visit early, before the tour buses arrive.']],
    build(K) {
      const T = K.THREE; K.ground(320, '#7A9A4A', 0, 'grass'); K.ground(120, '#B8A985', 0.05, 'sand');
      const lime = '#CDBE9D', T9 = 9, th = 2.6, LIME = K.tex('blocks', lime, 6, 1, { bumpScale: 1 }), PANEL = K.tex('blocks', '#B9AA88', 3, 1, { bumpScale: 1.2 });
      for (let i = 0; i < T9; i++) {                                                     // nine terraces with recessed panels
        const s = 55 - i * 5.4; K.put(new T.BoxGeometry(s, th, s), LIME, 0, th / 2 + i * th, 0);
        K.put(new T.BoxGeometry(s + 0.4, th * 0.32, s + 0.4), PANEL, 0, i * th + th * 0.84, 0);
      }
      const topY = T9 * th, STEP = K.tex('steps', '#D9CCAE', 1, 9);
      for (let a = 0; a < 4; a++) {                                                     // four stairways (91 steps each)
        const ang = a * Math.PI / 2, n = 30;
        for (let k = 0; k < n; k++) {
          const y = k * (topY / n), d0 = 31 - k * (24 / n), half = 27.5 - y * (27.5 - 3.3) / topY;
          const len = Math.max(0.6, d0 - half + 1), c = d0 - len / 2;
          const m = K.put(new T.BoxGeometry(9, topY / n, len), STEP, Math.sin(ang) * c, y + topY / n / 2, Math.cos(ang) * c); m.rotation.y = ang;
        }
        for (const s of [-1, 1]) {                                                       // balustrades running up each side
          const L = Math.hypot(31 - 7, topY), b = K.box(1.2, 1.2, L, '#C4B592', Math.sin(ang) * 19 + Math.cos(ang) * s * 5.1, topY / 2 + 0.6, Math.cos(ang) * 19 - Math.sin(ang) * s * 5.1);
          b.rotation.y = ang; b.rotateX(Math.atan2(topY, 24));
          if (a === 0) { const hd = K.box(2.4, 2.4, 3.4, '#BFB08A', s * 5.1, 1.2, 32.8); K.box(2.2, 0.6, 1.4, '#7E2E22', s * 5.1, 0.5, 34.4); K.box(0.5, 0.5, 0.5, '#2B2620', s * 5.1 + 0.7, 2, 34.3); }   // serpent heads, north stair
        }
      }
      K.put(new T.BoxGeometry(12, 6.5, 12), K.tex('blocks', '#C9BA98', 2, 1, { bumpScale: 1 }), 0, topY + 3.25, 0);
      K.put(new T.BoxGeometry(13.4, 1.2, 13.4), K.tex('relief', '#B9AA88', 3, 1), 0, topY + 7, 0);
      for (let a = 0; a < 4; a++) { const ang = a * Math.PI / 2; for (const s of [-1.6, 0, 1.6]) { const d = K.box(1.2, 3.8, 0.4, '#2B2620', Math.sin(ang) * 6.05 + Math.cos(ang) * s, topY + 1.9, Math.cos(ang) * 6.05 - Math.sin(ang) * s); d.rotation.y = ang; } }
      for (const s of [-1, 1]) K.cyl(0.6, 0.6, 3.8, 8, '#BFB08A', s * 2.4, topY + 1.9, 6.2);    // serpent columns at the north door
      // Temple of the Warriors with the Group of a Thousand Columns (east)
      const tw = [80, -10];
      for (let i = 0; i < 4; i++) K.put(new T.BoxGeometry(34 - i * 4, 2.6, 34 - i * 4), LIME, tw[0], 1.3 + i * 2.6, tw[1]);
      K.put(new T.BoxGeometry(18, 4, 16), K.tex('relief', '#C9BA98', 3, 1), tw[0], 12.4, tw[1]);
      for (let k = 0; k < 8; k++) K.put(new T.BoxGeometry(2, 1.3 * (k + 1), 8), STEP, tw[0] - 32 + k * 1.9 + 14, 0.65 * (k + 1), tw[1]);
      const colm = []; for (let x = -4; x <= 8; x++) for (let z = -3; z <= 3; z++) colm.push([tw[0] - 34 + x * 3, 2, tw[1] + 22 + z * 3]); for (let x = 0; x < 14; x++) for (let z = 0; z < 3; z++) colm.push([tw[0] - 6 + x * 3.2, 2, tw[1] + 30 + z * 3]);
      K.instanced(new T.CylinderGeometry(0.55, 0.6, 4, 8), K.tex('relief', '#CDBE9D', 1, 1), colm);
      K.box(1.6, 0.8, 3, '#B9AA88', tw[0] - 8, 14.8, tw[1]);                                // chacmool
      // the Great Ball Court (west): two long walls with stone rings
      for (const s of [-1, 1]) { K.put(new T.BoxGeometry(8, 8, 96), LIME, -82 + s * 18, 4, 0); const ring = K.put(new T.TorusGeometry(1.5, 0.4, 8, 16), '#BFB08A', -82 + s * 13.8, 7.5, 0); ring.rotation.y = Math.PI / 2; }
      K.put(new T.BoxGeometry(28, 0.2, 96), K.tex('sand', '#D8C9A6', 3, 10), -82, 0.15, 0);
      for (const z of [-54, 54]) K.put(new T.BoxGeometry(20, 6, 8), LIME, -82, 3, z);
      // the Sacred Cenote (north): round sinkhole with cliffs and green water
      const rim = K.put(new T.TorusGeometry(16, 2.6, 6, 28), K.tex('rock', '#9C8F78', 6, 1), 0, 0.6, -120); rim.rotation.x = Math.PI / 2;
      const cw = new T.Mesh(new T.CircleGeometry(15, 28), K.mat('#2E6E5A', { roughness: 0.15, metalness: 0.3, flatShading: false })); cw.rotation.x = -Math.PI / 2; cw.position.set(0, 0.3, -120); K.scene.add(cw);
      K.box(6, 0.4, 70, '#CFC2A2', 0, 0.2, -66);                                            // sacbe (white road) to the cenote
      K.crowd(K.scatter(80, 0, 40, 100, 50, 0.1, (x, z) => Math.abs(x) < 30 && Math.abs(z) < 34).concat(K.scatter(30, -82, 0, 24, 80, 0.2)), 1.7);
      K.forest(K.scatter(320, 0, 0, 560, 560, 0, (x, z) => Math.hypot(x, z) < 110 || (Math.abs(z + 120) < 26 && Math.abs(x) < 26) || Math.abs(x) < 8 && z < 0 && z > -100).map(p => [p[0], 0, p[2], 0.8 + K.rnd() * 0.6]), 8, '#3F6E2E');
      return { target: [0, 14, 0], cam: [62, 30, 82], hot: [[0, topY + 9, 0], [0, 12, 30], [5.1, 3, 33], [tw[0], 16, tw[1]], [-82, 9, 0], [0, 2, -120]] };
    } },

  { id: 'cristo', name: 'Christ the Redeemer', country: 'Brazil', cc: 76, place: 'Rio de Janeiro', hello: ['Olá', 'Olá', 'Portuguese'], ground: '#2F6F9F', sky: 'clear',
    facts: [
      ['Arms wide open', 'Finished in 1931, the statue is 30 m tall (38 m with its pedestal) and its arms span 28 m.'],
      ['Above the city', 'It stands on top of Corcovado mountain, about 700 m above Rio de Janeiro, Guanabara Bay and Sugarloaf Mountain.'],
      ['A mosaic skin', 'The reinforced-concrete figure is covered in thousands of small triangular soapstone tiles.'],
      ['Made by many hands', 'Brazilian engineer Heitor da Silva Costa designed it, French sculptor Paul Landowski sculpted it, and Romanian sculptor Gheorghe Leonida made the face.'],
      ['A chapel inside', 'A small chapel in the base of the pedestal holds weddings and baptisms beneath the statue.'],
      ['Getting there', 'Ride the little cog train that has climbed through the Tijuca rainforest since 1884. In 2007 the statue was voted one of the New Seven Wonders of the World.']],
    build(K) {
      const T = K.THREE; K.water(1400, 1400, 0, 0, 0, '#2B6C99');
      const g = new T.ConeGeometry(78, 96, 32, 10); const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y < 47) { const k = 0.85 + K.rnd() * 0.3; p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } }
      g.computeVertexNormals(); K.put(g, '#3C7438', 0, 48, 0);
      const rockM = K.tex('rock', '#7D7B74', 4, 2, { bumpScale: 1.6 });
      const cl = new T.ConeGeometry(16, 22, 12, 3); const cp = cl.attributes.position; for (let i = 0; i < cp.count; i++) if (cp.getY(i) < 10) { const k = 0.8 + K.rnd() * 0.4; cp.setX(i, cp.getX(i) * k); cp.setZ(i, cp.getZ(i) * k); } cl.computeVertexNormals();
      K.put(cl, rockM, 0, 85, 0);
      // forest on the slopes
      const fp = []; for (let i = 0; i < 380; i++) { const a = K.rnd() * Math.PI * 2, r = 14 + K.rnd() * 60; const y = 96 * (1 - r / 78) - 1; if (y < 3) continue; fp.push([Math.cos(a) * r, y, Math.sin(a) * r, 1 + K.rnd()]); }
      K.forest(fp, 4.5, '#2F6A2E');
      // viewing terrace with railings, stairs and visitors
      K.put(new T.BoxGeometry(18, 1, 18), K.tex('paving', '#C9C2B2', 3, 3), 0, 96, 0);
      const rail = []; for (let k = -8.6; k <= 8.6; k += 1.2) rail.push([k, 97.1, 8.8], [k, 97.1, -8.8], [8.8, 97.1, k], [-8.8, 97.1, k]); K.instanced(new T.BoxGeometry(0.15, 1.2, 0.15), '#E7E2D4', rail);
      for (const s of [-1, 1]) K.box(18, 0.12, 0.12, '#E7E2D4', 0, 97.7, s * 8.8);
      for (let k = 0; k < 6; k++) K.put(new T.BoxGeometry(5, 0.5, 1), K.tex('steps', '#C9C2B2', 1, 1), 0, 95.2 - k * 0.6, 9.6 + k);
      K.crowd(K.scatter(38, 0, 0, 16, 16, 96.5, (x, z) => Math.abs(x) < 2.6 && Math.abs(z) < 2.6), 1.2);
      const sp = '#E7E2D4', sm = K.tex('mosaic', sp, 2, 4, { bumpScale: 0.3, roughness: 0.7 }); K.glow.push([sm, '#FFF2D8']);
      const P = (geo, x, y, z) => K.put(geo, sm, x, y, z);
      P(new T.BoxGeometry(5, 7, 5), 0, 100, 0);                                                         // pedestal with the chapel
      K.box(1.6, 2.6, 0.2, '#5A4632', 0, 97.8, 2.55); K.box(5.6, 0.5, 5.6, sp, 0, 103.7, 0);
      P(new T.LatheGeometry([[0, 0], [2.9, 0], [2.6, 2], [2.3, 6], [2.15, 9], [2.25, 11.5], [2.4, 13.2], [0, 13.2]].map(q => new T.Vector2(q[0], q[1])), 20), 0, 104, 0);   // robe with a slight flare
      const folds = []; for (let k = 0; k < 10; k++) { const a = k / 10 * Math.PI * 2; folds.push([Math.cos(a) * 2.45, 109, Math.sin(a) * 2.45, -a]); } K.instanced(new T.BoxGeometry(0.25, 9, 0.25), sm, folds);
      K.cyl(2.3, 2.35, 0.5, 20, '#D9D3C4', 0, 115.4, 0);                                                // belt
      P(new T.CylinderGeometry(2.4, 2.25, 5, 20), 0, 118.4, 0);                                         // chest
      K.put(new T.TorusGeometry(0.4, 0.12, 6, 12), '#D9D3C4', 0, 119, 2.35);                           // sacred heart
      for (const s of [-1, 1]) {                                                                         // outstretched arms with hanging sleeves and hands
        const arm = P(new T.CylinderGeometry(0.75, 0.95, 8.4, 12), s * 6.3, 120.4, 0); arm.rotation.z = Math.PI / 2;
        const sl = P(new T.BoxGeometry(6.6, 2.6, 0.5), s * 6.4, 118.7, 0); sl.rotation.z = s * 0.06;
        P(new T.BoxGeometry(1.2, 1.4, 0.5), s * 11, 120.2, 0);
        for (let f = 0; f < 4; f++) P(new T.BoxGeometry(0.5, 0.18, 0.18), s * 11.8, 120.7 - f * 0.32, 0);
      }
      P(new T.CylinderGeometry(0.6, 0.7, 1, 10), 0, 121.4, 0);                                          // neck
      P(new T.SphereGeometry(1.25, 16, 12), 0, 122.8, 0);                                               // head
      const hair = K.put(new T.SphereGeometry(1.32, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), sm, 0, 122.9, -0.12); hair.rotation.x = -0.25;
      K.box(1.2, 0.9, 0.5, '#E2DCCD', 0, 121.9, 1.05);                                                  // beard
      const city = K.tex('windows', '#E9E4DA', 1, 1); K.glow.push([city, '#FFD58A']);
      for (let i = 0; i < 320; i++) { const a = K.rnd() * Math.PI * 2, r = 92 + K.rnd() * 110; if (Math.sin(a) > 0.55) continue; const h = 2 + K.rnd() * (r < 140 ? 16 : 8); K.put(new T.BoxGeometry(4, h, 4), city, Math.cos(a) * r, h / 2, Math.sin(a) * r); }
      K.put(new T.CylinderGeometry(120, 135, 2, 48), '#4E7B3E', 0, 0.8, 0);
      const beach = K.put(new T.TorusGeometry(214, 6, 4, 64, Math.PI * 0.9), K.tex('sand', '#EAD9AE', 12, 1), 0, 0.3, 0); beach.rotation.x = Math.PI / 2; beach.rotation.z = Math.PI * 0.05;
      for (const [x, z, s] of [[220, -160, 1], [270, -140, 0.6]]) { const b = K.put(new T.IcosahedronGeometry(34 * s, 2), rockM, x, 30 * s, z); b.scale.set(0.8, 1.6, 0.8); }
      const c0 = new T.Vector3(220, 54, -160), c1 = new T.Vector3(270, 18, -140), cab = K.put(new T.CylinderGeometry(0.25, 0.25, c0.distanceTo(c1), 4), '#333', (c0.x + c1.x) / 2, (c0.y + c1.y) / 2, (c0.z + c1.z) / 2); cab.lookAt(c1); cab.rotateX(Math.PI / 2);
      K.box(3, 2.4, 3, '#E74C3C', 245, 35, -150);
      return { target: [0, 112, 0], cam: [44, 124, 62], hot: [[0, 125, 0], [0, 96, 18], [9, 121, 1], [0, 116, 2.6], [0, 99, 2.6], [30, 60, 40]] };
    } },

  { id: 'fuji', name: 'Mount Fuji', country: 'Japan', cc: 392, place: 'Yamanashi & Shizuoka', hello: ['Konnichiwa', 'こんにちは', 'Japanese'], ground: '#6F8F4A', sky: 'clear',
    facts: [
      ['Japan’s highest peak', 'At 3,776 m, Fuji-san is an active volcano. It last erupted in 1707.'],
      ['A sacred mountain', 'Long a place of Shinto and Buddhist pilgrimage, it became a UNESCO World Heritage cultural site in 2013.'],
      ['The postcard view', 'The five-storey Chureito Pagoda frames the classic view of Fuji, especially in cherry-blossom season. About 400 steps lead up to it.'],
      ['The Five Lakes', 'Lakes formed by old lava flows ring the northern foot of the mountain. On calm mornings, Lake Kawaguchi mirrors Fuji upside down.'],
      ['Hokusai’s muse', 'The artist Katsushika Hokusai made Fuji the star of his famous print series, Thirty-six Views of Mount Fuji, in the 1830s.'],
      ['Climbing season', 'The official climbing season runs from early July to early September. Many climbers start at night to watch sunrise from the summit.']],
    build(K) {
      const T = K.THREE; K.ground(700, '#6F8F4A', 0, 'grass'); K.water(300, 150, -40, 0.3, -130, '#3B6F95');
      const prof = [[260, 0], [215, 14], [180, 28], [140, 48], [110, 70], [86, 92], [62, 112], [44, 128], [30, 140], [16, 150], [8, 151.5], [0, 149]];
      const g = new T.LatheGeometry(prof.map(p => new T.Vector2(p[0], p[1])), 96);
      const pos = g.attributes.position, col = [], cc = new T.Color();
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), a = Math.atan2(z, x), rr = Math.hypot(x, z);
        const gully = 1 - (0.05 * Math.pow(Math.abs(Math.sin(a * 18)), 3) + 0.025 * Math.abs(Math.sin(a * 41))) * Math.min(1, y / 60);
        if (rr > 0.1) { pos.setX(i, x * gully); pos.setZ(i, z * gully); }
        const snowLine = 92 + 14 * Math.sin(a * 7) + 8 * Math.cos(a * 13) - 18 * Math.pow(Math.abs(Math.sin(a * 18)), 4);
        cc.set(y > snowLine ? '#F4F7FB' : y > snowLine - 6 ? '#B9C3D3' : y < 26 ? '#4E6B4A' : y < 40 ? '#5A6E62' : '#5D6E8C'); col.push(cc.r, cc.g, cc.b);
      }
      g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
      const fuji = new T.Mesh(g, new T.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 })); fuji.position.set(-60, 0, -420); fuji.receiveShadow = true; K.scene.add(fuji);
      K.forest(K.scatter(260, -60, -300, 420, 160, 0, (x, z) => Math.hypot(x + 60, z + 420) < 250 || (Math.abs(x + 40) < 150 && Math.abs(z + 130) < 75)).map(p => [p[0], 0, p[2], 1 + K.rnd()]), 9, '#2E5A34', true);
      K.cyl(34, 46, 10, 24, '#557A3F', 30, 5, 30);                                                     // hill the pagoda stands on
      const red = '#B33A2C', dark = '#2E2B2A', white = '#EDE6D6';
      K.put(new T.BoxGeometry(12, 1.2, 12), K.tex('blocks', '#9A9488', 2, 1), 30, 10.6, 30);
      for (let i = 0; i < 5; i++) {                                                                      // five storeys: walls, brackets, wide eaves
        const w = 9 - i * 1.15, y = 11.2 + i * 4.2;
        K.box(w, 3.2, w, white, 30, y + 1.6, 30);
        for (let a = 0; a < 4; a++) { const ang = a * Math.PI / 2; for (const s of [-1, 1]) { const pc = K.box(0.4, 3.2, 0.4, red, 30 + Math.sin(ang) * w / 2 + Math.cos(ang) * s * w * 0.42, y + 1.6, 30 + Math.cos(ang) * w / 2 - Math.sin(ang) * s * w * 0.42); pc.rotation.y = ang; } const dr = K.box(w * 0.36, 2.4, 0.15, red, 30 + Math.sin(ang) * (w / 2 + 0.05), y + 1.4, 30 + Math.cos(ang) * (w / 2 + 0.05)); dr.rotation.y = ang; }
        K.box(w + 0.8, 0.5, w + 0.8, red, 30, y + 3.3, 30);
        const r = K.put(new T.ConeGeometry(w * 1.02, 1.8, 4), K.tex('tiles', '#3A3634', 2, 1, { bumpScale: 0.4 }), 30, y + 4.1, 30); r.rotation.y = Math.PI / 4; r.scale.y = 0.65;
        if (i === 0) { const rl = []; for (let k = -5; k <= 5; k++) rl.push([30 + k, y + 0.4, 30 + 5.4], [30 + k, y + 0.4, 30 - 5.4], [30 + 5.4, y + 0.4, 30 + k], [30 - 5.4, y + 0.4, 30 + k]); K.instanced(new T.BoxGeometry(0.15, 0.8, 0.15), red, rl); }
      }
      K.cyl(0.18, 0.3, 7, 8, '#C9A54A', 30, 36, 30, { metalness: 0.6, roughness: 0.35 });
      for (let k = 0; k < 9; k++) K.cyl(0.55, 0.55, 0.16, 12, '#C9A54A', 30, 33.6 + k * 0.5, 30, { metalness: 0.6, roughness: 0.35 });
      const steps = []; for (let k = 0; k < 40; k++) steps.push([30 - 30 + k * 0.62, k * 0.26, 30 + 42 - k * 0.7, -0.7]); K.instanced(new T.BoxGeometry(3, 0.26, 0.7), '#9A9488', steps);
      const tori = (x, z, s) => { for (const d of [-1, 1]) K.cyl(0.55 * s, 0.65 * s, 9 * s, 10, red, x + d * 4 * s, 4.5 * s, z); K.box(11.5 * s, 0.9 * s, 1.1 * s, dark, x, 9.3 * s, z); K.box(10 * s, 0.7 * s, 0.8 * s, red, x, 7.6 * s, z); K.box(0.6 * s, 1.6 * s, 0.4 * s, dark, x, 8.4 * s, z); };
      tori(-14, 22, 1.2); tori(4, 66, 0.9);
      // cherry trees: dark trunks and clouds of pink blossom
      const ch = []; for (let i = 0; i < 60; i++) { const a = K.rnd() * Math.PI * 2, r = 16 + K.rnd() * 70; ch.push([30 + Math.cos(a) * r, r < 40 ? 10 : 0, 30 + Math.sin(a) * r]); }
      K.instanced(new T.CylinderGeometry(0.3, 0.5, 4, 5), '#4A3328', ch.map(p => [p[0], p[1] + 2, p[2]]));
      const bl = []; ch.forEach(p => { for (let k = 0; k < 4; k++) bl.push([p[0] + (K.rnd() - 0.5) * 3, p[1] + 4.6 + K.rnd() * 1.6, p[2] + (K.rnd() - 0.5) * 3, 0, 0.8 + K.rnd() * 0.6]); });
      K.instanced(new T.IcosahedronGeometry(1.6, 0), K.mat('#F4B6C8'), bl.filter((_, i) => i % 3)); K.instanced(new T.IcosahedronGeometry(1.6, 0), K.mat('#E98FAA'), bl.filter((_, i) => !(i % 3)));
      // a village by the lake
      const roofs = []; for (let i = 0; i < 26; i++) { const x = -120 + K.rnd() * 160, z = -40 + K.rnd() * 30; K.put(new T.BoxGeometry(5, 3, 4), K.tex('plaster', '#E8E2D4', 1, 1), x, 1.5, z); roofs.push([x, 3.8, z, Math.PI / 4]); }
      K.instanced(new T.ConeGeometry(4.3, 2.2, 4), '#3A4A5A', roofs);
      K.crowd(K.scatter(30, 30, 30, 22, 22, 10, (x, z) => Math.hypot(x - 30, z - 30) < 7).concat(K.scatter(20, 10, 60, 30, 20, 0)), 1.7);
      return { target: [10, 24, -10], cam: [62, 30, 92], hot: [[-60, 150, -420], [-60, 40, -300], [30, 36, 30], [-40, 2, -130], [-20, 4, -20], [-90, 110, -360]] };
    } },

  { id: 'boro', name: 'Borobudur', country: 'Indonesia', cc: 360, place: 'Central Java', hello: ['Halo', 'Halo', 'Indonesian'], ground: '#5E8C3E', sky: 'haze',
    facts: [
      ['The largest Buddhist temple', 'Built in the 9th century under the Sailendra dynasty, Borobudur is the largest Buddhist temple in the world.'],
      ['Seventy-two stupas', 'The round upper terraces hold 72 bell-shaped, latticed stupas, each with a seated Buddha inside. There are 504 Buddha statues in all.'],
      ['A walk to enlightenment', 'Pilgrims circle the terraces clockwise past 2,672 carved relief panels, rising from the everyday world to the plain summit.'],
      ['Lost and found', 'Over the centuries it was buried under volcanic ash and jungle. It was brought back to wider attention in 1814 and cleared in the decades after.'],
      ['Saved by the world', 'A huge restoration led by Indonesia and UNESCO from 1975 to 1982 took the monument apart and rebuilt it stone by stone.'],
      ['Under the volcano', 'Mount Merapi, one of Indonesia’s most active volcanoes, smokes on the horizon. At Vesak, monks walk to Borobudur and release lanterns.']],
    build(K) {
      const T = K.THREE; K.ground(420, '#5E8C3E', 0, 'grass');
      const REL = K.tex('relief', '#7D786F', 8, 1, { bumpScale: 1.6 }), ST = K.tex('blocks', '#857F74', 8, 1, { bumpScale: 1.2 }), fin = [];
      K.put(new T.BoxGeometry(68, 2, 68), ST, 0, 1, 0);                                                  // the hidden foot
      for (let i = 0; i < 5; i++) {                                                                      // five square terraces with carved galleries and balustrades
        const s = 62 - i * 6.4, y = 2 + i * 3;
        K.put(new T.BoxGeometry(s, 3, s), REL, 0, y + 1.5, 0);
        for (let a = 0; a < 4; a++) for (let t = -s / 2 + 1.5; t < s / 2 - 1; t += 2.6) { const ang = a * Math.PI / 2; if (Math.abs(t) < 3.2) continue; fin.push([Math.sin(ang) * (s / 2 - 0.4) + Math.cos(ang) * t, y + 3.6, Math.cos(ang) * (s / 2 - 0.4) - Math.sin(ang) * t]); }
        for (let a = 0; a < 4; a++) { const ang = a * Math.PI / 2; for (const sd of [-1, 1]) { const w = K.box(s / 2 - 3.4, 1.1, 0.6, '#6F6B63', Math.sin(ang) * (s / 2 - 0.3) + Math.cos(ang) * sd * (s / 4 + 1.7), y + 3.5, Math.cos(ang) * (s / 2 - 0.3) - Math.sin(ang) * sd * (s / 4 + 1.7)); w.rotation.y = ang; } }
      }
      K.instanced(new T.LatheGeometry([[0, 0], [0.55, 0], [0.6, 0.35], [0.4, 0.8], [0.12, 1.1], [0, 1.6]].map(q => new T.Vector2(q[0], q[1])), 8), '#6E6A62', fin);
      for (let a = 0; a < 4; a++) {                                                                      // stairways up each side, with kala gateways
        const ang = a * Math.PI / 2;
        for (let k = 0; k < 18; k++) { const d = 34 - k * 1.05, y = k * 1.0; const st = K.box(5, 1, 1.2, '#8F897D', Math.sin(ang) * d, y + 0.5, Math.cos(ang) * d); st.rotation.y = ang; }
        for (let i = 0; i < 5; i++) { const s = 62 - i * 6.4, y = 2 + i * 3; arch(K, 3, 4, 1, '#5E5A52', Math.sin(ang) * (s / 2), y + 3, Math.cos(ang) * (s / 2), ang, true); }
      }
      const base = 18;
      const LAT = K.tex('lattice', '#857F74', 4, 2, { bumpScale: 1, flatShading: false });
      [[14, 32], [11, 24], [8, 16]].forEach(([r, n], k) => {
        K.put(new T.CylinderGeometry(r + 2.2, r + 2.4, 1.6, 40), ST, 0, base + 0.8 + k * 1.6, 0);
        const list = []; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; list.push([Math.cos(a) * r, base + 1.6 + k * 1.6, Math.sin(a) * r]); }
        K.instanced(new T.LatheGeometry([[0, 0], [1.5, 0], [1.6, 0.8], [1.45, 2], [0.9, 2.8], [0.3, 3.1]].map(q => new T.Vector2(q[0], q[1])), 14), LAT, list);
        K.instanced(new T.CylinderGeometry(0.2, 0.3, 1.2, 4), '#857F74', list.map(q => [q[0], q[1] + 3.7, q[2]]));
      });
      K.lathe([[0, 0], [4.8, 0], [5.2, 2.4], [4.6, 5.4], [2.6, 7.6], [0.7, 8.4], [0.5, 11], [0, 12.4]], 28, ST, 0, base + 4.8, 0);
      K.crowd(K.scatter(60, 0, 0, 60, 60, (x, z) => { const m = Math.max(Math.abs(x), Math.abs(z)); return m > 31 ? 2 : 2 + Math.min(4, Math.floor((31 - m) / 3.2)) * 3 + 3; }, (x, z) => { const m = Math.max(Math.abs(x), Math.abs(z)); return m < 18 || Math.abs((31 - m) % 3.2) > 1.1; }).concat(K.scatter(40, 0, 60, 60, 24, 0)), 1);
      K.box(8, 0.2, 80, '#BDB29C', 0, 0.1, 74);
      for (let i = 0; i < 90; i++) { const a = K.rnd() * Math.PI * 2, r = 70 + K.rnd() * 150; K.palm(Math.cos(a) * r, Math.sin(a) * r, 8 + K.rnd() * 5); }
      K.cone(160, 130, 12, '#5D6D7E', -180, 65, -480); K.cone(120, 90, 12, '#6A7A8A', 220, 45, -520);
      const smoke = K.mat('#D9DDE2', { transparent: true, opacity: 0.55 }); for (let k = 0; k < 6; k++) K.put(new T.IcosahedronGeometry(14 + k * 5, 1), smoke, -180 + k * 14, 136 + k * 14, -480 + k * 6);
      return { target: [0, 16, 0], cam: [70, 40, 80], hot: [[0, base + 17, 0], [14, base + 4, 0], [31, 4, 0], [-31, 8, 20], [0, 6, 31], [-180, 140, -480]] };
    } },

  { id: 'hagia', name: 'Hagia Sophia', country: 'Türkiye', cc: 792, place: 'Istanbul', hello: ['Merhaba', 'Merhaba', 'Turkish'], ground: '#7E9A62', sky: 'warm',
    facts: [
      ['Fourteen centuries old', 'Completed in 537 under Emperor Justinian I, it was the largest cathedral in the world for nearly a thousand years.'],
      ['A floating dome', 'The main dome is about 31 m across and rises about 55 m above the floor. A ring of 40 windows makes it seem to float on light.'],
      ['Rebuilt higher', 'The first dome collapsed after earthquakes in 558. Its replacement, finished in 562, was built taller, and the huge buttresses outside help hold it up.'],
      ['Minarets added later', 'The four minarets were added after 1453, when the building became a mosque. Two of them are by the great Ottoman architect Mimar Sinan.'],
      ['Golden mosaics', 'Inside, Byzantine mosaics of gold glass sit alongside giant Ottoman calligraphy roundels, two empires under one dome.'],
      ['Many lives', 'Church, then mosque from 1453, museum from 1934 and a mosque again since 2020. Visitors are welcome outside prayer times; the Blue Mosque is just across the square.']],
    build(K) {
      const T = K.THREE; K.ground(380, '#7E9A62', 0, 'grass'); K.put(new T.BoxGeometry(130, 0.4, 130), K.tex('paving', '#CFC6B4', 12, 12, { bumpScale: 0.3 }), 0, 0.2, 0); K.water(900, 300, 0, 0.1, -330, '#2F6E92');
      const wall = K.tex('plaster', '#C98F6E', 5, 2), wall2 = K.tex('plaster', '#C08463', 5, 1), lead = K.tex('tiles', '#7C8A8C', 4, 2, { bumpScale: 0.3, flatShading: false, roughness: 0.6 });
      K.put(new T.BoxGeometry(50, 20, 62), wall, 0, 10, 0); K.put(new T.BoxGeometry(64, 12, 50), wall2, 0, 6, 0);
      for (const s of [-1, 1]) for (const z of [-20, 20]) { K.put(new T.BoxGeometry(5, 24, 7), K.tex('plaster', '#B97E5F', 1, 3), s * 26.5, 12, z); const fb = K.put(new T.BoxGeometry(4, 16, 9), K.tex('plaster', '#B97E5F', 1, 2), s * 30.5, 8, z); fb.rotation.z = s * 0.18; }   // great buttresses
      const lw = []; for (const s of [-1, 1]) for (let z = -26; z <= 26; z += 4.4) lw.push([s * 32.1, 9, z, Math.PI / 2]); for (const s of [-1, 1]) for (let x = -22; x <= 22; x += 4.4) lw.push([x, 15, s * 31.1, 0]);
      arches(K, 1.6, 3, 0.3, '#2A2B33', lw, true);
      K.put(new T.CylinderGeometry(16.5, 17, 5, 48), wall, 0, 22.5, 0);
      const wins = []; for (let i = 0; i < 40; i++) { const a = i / 40 * Math.PI * 2; wins.push([Math.cos(a) * 16.8, 21.4, Math.sin(a) * 16.8, -a + Math.PI / 2]); }
      arches(K, 1.1, 2.4, 0.4, '#2A2B33', wins, true);
      const dome = K.put(new T.SphereGeometry(17, 48, 16, 0, Math.PI * 2, 0, Math.PI / 2), lead, 0, 25, 0); dome.scale.y = 0.7;
      const ribs = []; for (let i = 0; i < 40; i++) ribs.push([0, 25, 0, i / 40 * Math.PI * 2]);
      const rg = new T.TorusGeometry(17.05, 0.18, 4, 24, Math.PI / 2); rg.rotateZ(0); rg.scale(1, 0.7, 1); K.instanced(rg, '#6A7678', ribs);
      K.cyl(0.4, 0.6, 2.4, 8, '#C9A54A', 0, 38.2, 0, { metalness: 0.7, roughness: 0.3 }); K.ball(0.6, '#C9A54A', 0, 39.6, 0, { metalness: 0.7, roughness: 0.3 });
      for (const s of [-1, 1]) { const h = K.put(new T.SphereGeometry(13, 32, 10, 0, Math.PI, 0, Math.PI / 2), lead, 0, 20, s * 16); h.scale.y = 0.7; h.rotation.y = s > 0 ? 0 : Math.PI; }
      for (const s of [-1, 1]) for (const x of [-9, 9]) { const q = K.put(new T.SphereGeometry(6, 20, 8, 0, Math.PI, 0, Math.PI / 2), lead, x, 15, s * 27); q.scale.y = 0.6; if (s < 0) q.rotation.y = Math.PI; }
      for (const s of [-1, 1]) { const q = K.put(new T.SphereGeometry(8, 20, 8, 0, Math.PI, 0, Math.PI / 2), lead, 0, 16, s * 29); q.scale.y = 0.6; if (s < 0) q.rotation.y = Math.PI; }
      for (const [x, z, h] of [[38, 44, 58], [-38, 44, 58], [38, -44, 52], [-38, -44, 52]]) {           // minarets with balconies (serefe)
        K.put(new T.CylinderGeometry(3, 3.2, 6, 8), K.tex('blocks', '#E3D8C4', 2, 1), x, 3, z);
        K.put(new T.CylinderGeometry(1.4, 1.8, h, 16), K.tex('plaster', '#E3D8C4', 1, 6), x, h / 2, z);
        for (const y of [h * 0.52, h * 0.76, h * 0.9]) { K.cyl(2.4, 1.8, 0.9, 16, '#CFC3AD', x, y, z); const rl = []; for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2; rl.push([x + Math.cos(a) * 2.3, y + 0.8, z + Math.sin(a) * 2.3]); } K.instanced(new T.BoxGeometry(0.15, 0.8, 0.15), '#CFC3AD', rl); }
        K.cone(1.6, 9, 16, lead, x, h + 4.4, z); K.cyl(0.08, 0.1, 2, 6, '#C9A54A', x, h + 9.6, z, { metalness: 0.7 });
      }
      // Ottoman tombs, the ablution fountain and the garden
      for (const [x, z] of [[46, -10], [52, 8], [-48, -6]]) { K.put(new T.CylinderGeometry(4, 4, 6, 8), K.tex('marble', '#E8E0CF', 2, 1), x, 3, z); const d = K.put(new T.SphereGeometry(4, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), lead, x, 6, z); d.scale.y = 0.8; }
      K.put(new T.CylinderGeometry(3, 3, 0.8, 8), '#E8E0CF', 0, 0.6, 50); for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; K.cyl(0.25, 0.25, 4, 6, '#E8E0CF', Math.cos(a) * 3.6, 2.4, 50 + Math.sin(a) * 3.6); } const sd = K.put(new T.ConeGeometry(4.8, 2.4, 8), lead, 0, 5.6, 50);
      K.forest(K.scatter(50, 0, 80, 120, 60, 0, (x, z) => Math.abs(x) < 8).map(p => [p[0], 0, p[2], 1.2]), 9, '#2E5130', true);
      K.crowd(K.scatter(90, 0, 50, 110, 50, 0.4, (x, z) => Math.abs(x) < 3 && Math.abs(z - 50) < 3), 1.4);
      // the Blue Mosque across the square: domes and six minarets
      const bm = [0, 150]; K.put(new T.BoxGeometry(46, 14, 46), K.tex('marble', '#D9D3C6', 4, 1), bm[0], 7, bm[1]);
      const bd = K.put(new T.SphereGeometry(12, 32, 10, 0, Math.PI * 2, 0, Math.PI / 2), lead, bm[0], 18, bm[1]); bd.scale.y = 0.8; K.cyl(12, 12, 4, 32, '#D9D3C6', bm[0], 16, bm[1]);
      for (const [dx, dz] of [[14, 0], [-14, 0], [0, 14], [0, -14]]) { const sdm = K.put(new T.SphereGeometry(7, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2), lead, bm[0] + dx, 14, bm[1] + dz); sdm.scale.y = 0.7; }
      for (const [dx, dz] of [[26, 26], [-26, 26], [26, -26], [-26, -26], [34, -44], [-34, -44]]) { K.cyl(1.2, 1.4, 50, 10, '#E3D8C4', bm[0] + dx, 25, bm[1] + dz); K.cyl(2, 1.4, 0.8, 10, '#CFC3AD', bm[0] + dx, 38, bm[1] + dz); K.cone(1.3, 8, 10, lead, bm[0] + dx, 54, bm[1] + dz); }
      for (let i = 0; i < 40; i++) { const a = K.rnd() * Math.PI * 2, r = 90 + K.rnd() * 90; if (Math.sin(a) < -0.6 || Math.abs(Math.cos(a) * r) < 40 && Math.sin(a) > 0.5) continue; K.cypress(Math.cos(a) * r, Math.sin(a) * r, 9); }
      return { target: [0, 20, 10], cam: [104, 36, 56], hot: [[0, 37, 0], [16.7, 23, 0], [30.5, 16, 20], [38, 62, 44], [0, 12, 31], [0, 24, 150]] };
    } },

  { id: 'giza', name: 'Pyramids of Giza', country: 'Egypt', cc: 818, place: 'Giza, near Cairo', hello: ['Ahlan', 'أهلاً', 'Arabic'], ground: '#D8B57C', sky: 'desert',
    facts: [
      ['Built for a pharaoh', 'The Great Pyramid was built for the pharaoh Khufu around 2560 BC, out of about 2.3 million stone blocks.'],
      ['3,800 years at the top', 'Originally about 146 m tall, it was the tallest human-made structure on Earth for nearly 3,800 years.'],
      ['The last wonder', 'It is the only one of the Seven Wonders of the Ancient World still standing.'],
      ['Three kings', 'Khafre’s pyramid looks tallest because it stands on higher ground. Near its top you can still see some of the smooth white limestone that once covered all three.'],
      ['The Great Sphinx', 'Carved from one ridge of bedrock, the lion with a king’s head is about 73 m long and 20 m high. It is usually linked to King Khafre.'],
      ['Visiting tip', 'Arrive when the gates open in the morning to beat the heat and crowds. Going inside the Great Pyramid needs its own ticket, and camel rides start near the plateau.']],
    build(K) {
      const T = K.THREE, g = new T.PlaneGeometry(900, 900, 90, 90); g.rotateX(-Math.PI / 2);
      const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), d = Math.hypot(x, z); p.setY(i, d > 140 ? (Math.sin(x * 0.02) * Math.cos(z * 0.025) * 6 + 3) * Math.min(1, (d - 140) / 60) : 0); }
      g.computeVertexNormals(); K.put(g, K.tex('sand', '#DDB577', 60, 60, { bumpScale: 0.4 }), 0, 0, 0);
      pyramid(K, 46, 29.3, 0, 0, '#C79A5E');                                                             // Khufu
      pyramid(K, 43, 28.7, -52, -58, '#C9A971', 0.2);                                                    // Khafre, with its casing cap
      pyramid(K, 20.6, 13, -94, -112, '#C5A36C');                                                        // Menkaure
      for (let i = 0; i < 3; i++) pyramid(K, 9, 6, 32, -14 + i * 12, '#C3A26E');                         // Khufu's queens
      for (let i = 0; i < 3; i++) pyramid(K, 6, 4, -110 + i * 11, -132, '#C3A26E');                      // Menkaure's queens
      const RK = K.tex('rock', '#C7A776', 2, 1, { bumpScale: 1.4 }), RK2 = K.tex('rock', '#B8976A', 2, 1, { bumpScale: 1.4 });
      // the Great Sphinx, facing east (+x)
      const sx = 52, sz = 46;
      const body = K.put(new T.CylinderGeometry(2.2, 2.2, 13, 14), RK, sx - 6, 2.6, sz); body.rotation.z = Math.PI / 2; body.scale.set(1, 1, 0.95);
      K.put(new T.BoxGeometry(13, 2.4, 4.2), RK, sx - 6, 1.2, sz);
      K.put(new T.BoxGeometry(3.6, 3.4, 4.4), RK, sx - 11.4, 1.7, sz);                                     // haunches
      for (const s of [-1, 1]) { K.put(new T.BoxGeometry(6.2, 1.2, 1.3), RK2, sx + 2.4, 0.6, sz + s * 1.5); K.put(new T.BoxGeometry(1, 0.7, 1.4), RK2, sx + 5.6, 0.35, sz + s * 1.5); }   // forelegs and paws
      const tail = K.put(new T.TorusGeometry(1.6, 0.25, 6, 10, Math.PI), RK2, sx - 10, 0.5, sz + 2.3); tail.rotation.x = Math.PI / 2;
      K.put(new T.BoxGeometry(2.6, 4.6, 3.6), RK, sx - 0.6, 3.4, sz);                                     // chest
      K.put(new T.BoxGeometry(1.2, 2, 2.2), RK, sx + 0.4, 6.4, sz);                                       // neck
      const nemes = K.put(new T.CylinderGeometry(1.2, 2.2, 3.4, 4), RK2, sx + 0.2, 7.4, sz); nemes.rotation.y = Math.PI / 4; nemes.scale.set(1, 1, 1.25);
      for (const s of [-1, 1]) K.put(new T.BoxGeometry(0.5, 2.8, 1), RK2, sx + 1.2, 6.2, sz + s * 1.6);    // headdress lappets
      K.put(new T.BoxGeometry(1.3, 2.4, 2), RK, sx + 1.3, 7.6, sz);                                       // face
      K.box(0.3, 0.5, 0.5, '#8E7450', sx + 2, 7.4, sz); for (const s of [-1, 1]) K.box(0.2, 0.25, 0.4, '#6E5638', sx + 2, 8.2, sz + s * 0.5);
      for (const [x, z, w, d] of [[sx - 4, sz - 6, 28, 1.6], [sx - 4, sz + 6, 28, 1.6], [sx - 18, sz, 1.6, 13.6]]) K.put(new T.BoxGeometry(w, 2.2, d), RK2, x, 1.1, z);   // the enclosure cut around it
      // valley temple, causeway and Khafre's mortuary temple
      K.put(new T.BoxGeometry(8, 3.4, 9), K.tex('blocks', '#B48F5C', 2, 1), sx + 8, 1.7, sz - 13);
      const c0 = new T.Vector3(sx + 4, 0.6, sz - 17), c1 = new T.Vector3(-29, 0.6, -56), cw = K.put(new T.BoxGeometry(3, 1.2, c0.distanceTo(c1)), K.tex('blocks', '#C4A57A', 1, 12), (c0.x + c1.x) / 2, 0.6, (c0.z + c1.z) / 2); cw.lookAt(c1.x, 0.6, c1.z);
      K.put(new T.BoxGeometry(10, 4, 14), K.tex('blocks', '#B48F5C', 2, 1), -26, 2, -58);
      // mastaba tombs of the nobles, west and east of Khufu
      const mast = []; for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) mast.push([-40 - i * 7, 1.2, 4 + j * 8]); for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) mast.push([44 + i * 7, 1.2, -36 + j * 8]);
      K.instanced(new T.BoxGeometry(5, 2.4, 6), K.tex('blocks', '#C2A271', 1, 1), mast);
      // visitors, a camel caravan and the plateau road
      K.box(4, 0.15, 120, '#9C8A6C', 70, 0.08, 10);
      K.crowd(K.scatter(46, sx + 10, sz + 8, 20, 12, 0).concat(K.scatter(30, 0, 30, 30, 8, 0)), 0.9);
      const cam = []; for (let i = 0; i < 9; i++) cam.push([58 + i * 3.6, 0, 22 - i * 1.3]);
      K.instanced(new T.BoxGeometry(2.6, 1.2, 1.1), '#A87B4A', cam.map(q => [q[0], 2.5, q[2]]));
      K.instanced(new T.IcosahedronGeometry(0.75, 1), '#9C6F40', cam.map(q => [q[0] - 0.2, 3.2, q[2]]));
      const nk = new T.BoxGeometry(0.5, 1.7, 0.5); nk.rotateZ(-0.55); K.instanced(nk, '#A87B4A', cam.map(q => [q[0] + 1.55, 3.3, q[2]]));
      K.instanced(new T.BoxGeometry(1, 0.45, 0.45), '#A87B4A', cam.map(q => [q[0] + 2.2, 3.95, q[2]]));
      K.instanced(new T.BoxGeometry(0.25, 1.9, 0.25), '#8C6438', cam.flatMap(q => [[q[0] - 0.9, 0.95, q[2] - 0.35], [q[0] - 0.9, 0.95, q[2] + 0.35], [q[0] + 0.9, 0.95, q[2] - 0.35], [q[0] + 0.9, 0.95, q[2] + 0.35]]));
      K.crowd(cam.filter((_, i) => i % 2 === 0).map(q => [q[0] - 1, 3.1, q[2]]), 1);
      // the Nile valley and Cairo on the horizon
      K.water(40, 900, 330, 0.3, 0, '#3E7FA0'); const palms = []; for (let i = 0; i < 40; i++) palms.push([300 + K.rnd() * 22, 300 - i * 15 + K.rnd() * 6]); palms.forEach(q => K.palm(q[0], q[1], 8 + K.rnd() * 4));
      const city = K.tex('windows', '#D8C8A8', 1, 2); K.glow.push([city, '#FFD58A']);
      for (let i = 0; i < 90; i++) { const x = 360 + K.rnd() * 160, z = -300 + K.rnd() * 600, h = 6 + K.rnd() * 40; K.put(new T.BoxGeometry(8 + K.rnd() * 6, h, 8 + K.rnd() * 6), city, x, h / 2, z); }
      K.cyl(1, 1.6, 60, 8, '#CFC3AD', 420, 30, -40); K.cone(1.3, 6, 8, '#CFC3AD', 420, 63, -40);         // a minaret over the city
      return { target: [-20, 10, -30], cam: [120, 30, 40], hot: [[0, 30, 0], [0, 12, 23], [-94, 14, -112], [-52, 29, -58], [sx + 1.4, 8.6, sz], [72, 4, 14]] };
    } },
];
