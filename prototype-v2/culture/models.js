// Caravan Culture: ten landmarks built from simple shapes (no downloaded models, so it works offline and in claude.ai).
// Each build(K) adds meshes through the kit K and returns { target, cam, hot } in scene units.
import * as THREE from 'three';

// ---------- small kit ----------
export function kit(scene) {
  const cache = new Map();
  const mat = (c, o = {}) => {
    const k = c + JSON.stringify(o);
    if (!cache.has(k)) cache.set(k, new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.85, metalness: 0, flatShading: true }, o)));
    return cache.get(k);
  };
  const put = (geo, c, x = 0, y = 0, z = 0, o) => {
    const m = new THREE.Mesh(geo, typeof c === 'string' || typeof c === 'number' ? mat(c, o) : c);
    m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; scene.add(m); return m;
  };
  const K = {
    THREE, scene, mat, put,
    box: (w, h, d, c, x, y, z, o) => put(new THREE.BoxGeometry(w, h, d), c, x, y, z, o),
    cyl: (rt, rb, h, s, c, x, y, z, o) => put(new THREE.CylinderGeometry(rt, rb, h, s), c, x, y, z, o),
    cone: (r, h, s, c, x, y, z, o) => put(new THREE.ConeGeometry(r, h, s), c, x, y, z, o),
    ball: (r, c, x, y, z, o, d = 1) => put(new THREE.IcosahedronGeometry(r, d), c, x, y, z, o),
    lathe: (pts, s, c, x, y, z, o) => put(new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), s), c, x, y, z, o),
    ground: (r, c, y = 0) => { const m = new THREE.Mesh(new THREE.CircleGeometry(r, 64), mat(c)); m.rotation.x = -Math.PI / 2; m.position.y = y; m.receiveShadow = true; scene.add(m); return m; },
    water: (w, d, x, y, z, c = '#2F6F9F') => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat(c, { roughness: 0.12, metalness: 0.35, flatShading: false })); m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.receiveShadow = true; scene.add(m); return m; },
    glow: [],   // materials that light up at night
    rnd: (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })(),
  };
  K.tree = (x, z, h = 6, c = '#3E6B34', y = 0) => { K.cyl(0.35, 0.5, h * 0.45, 5, '#6B4A2E', x, y + h * 0.22, z); K.ball(h * 0.38, c, x, y + h * 0.62, z, undefined, 0); };
  K.cypress = (x, z, h = 7, y = 0) => K.cone(h * 0.18, h, 6, '#2E5130', x, y + h / 2, z);
  K.palm = (x, z, h = 9, y = 0) => { const t = K.cyl(0.3, 0.45, h, 5, '#8A6A48', x, y + h / 2, z); t.rotation.z = 0.08; for (let i = 0; i < 6; i++) { const l = K.box(5.2, 0.35, 1.6, '#3F7D3A', x + Math.cos(i) * 1.8, y + h, z + Math.sin(i) * 1.8); l.rotation.y = -i; l.rotation.z = -0.35; } };
  K.instanced = (geo, c, list, o) => { const m = new THREE.InstancedMesh(geo, mat(c, o), list.length); const d = new THREE.Object3D(); list.forEach((p, i) => { d.position.set(p[0], p[1], p[2]); d.rotation.set(0, p[3] || 0, 0); d.scale.setScalar(p[4] || 1); d.updateMatrix(); m.setMatrixAt(i, d.matrix); }); m.castShadow = true; m.receiveShadow = true; scene.add(m); return m; };
  return K;
}

// pointed (Mughal) arch shape, w wide, h tall
function archShape(w, h) {
  const s = new THREE.Shape(), r = w / 2, sh = h - r * 1.2;
  s.moveTo(-r, 0); s.lineTo(-r, sh); s.quadraticCurveTo(-r, sh + r * 0.9, 0, h); s.quadraticCurveTo(r, sh + r * 0.9, r, sh); s.lineTo(r, 0); s.lineTo(-r, 0); return s;
}
function arch(K, w, h, depth, c, x, y, z, ry = 0) {
  const g = new THREE.ExtrudeGeometry(archShape(w, h), { depth, bevelEnabled: false }); g.translate(0, 0, -depth / 2);
  const m = K.put(g, c, x, y, z); m.rotation.y = ry; return m;
}
// hip roof with upturned corners (Korean / East Asian), centred at x,y,z; w along x, d along z
function hipRoof(K, w, d, h, lift, c, x, y, z) {
  const W = w / 2, D = d / 2, R = w * 0.28;
  const v = [
    [-W, lift, -D], [W, lift, -D], [W, lift, D], [-W, lift, D],   // corners (lifted)
    [0, 0, -D], [W, 0, 0], [0, 0, D], [-W, 0, 0],                  // edge mid-points (sag)
    [-R, h, 0], [R, h, 0]];                                        // ridge
  const f = [[3, 6, 8], [6, 9, 8], [6, 2, 9], [0, 8, 4], [4, 8, 9], [4, 9, 1], [1, 9, 5], [5, 9, 2], [3, 8, 7], [7, 8, 0]];
  const pos = []; f.forEach(t => t.forEach(i => pos.push(...v[i])));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
  const m = K.put(g, K.mat(c, { side: THREE.DoubleSide }), x, y, z); return m;
}

// ---------- the landmarks ----------
export const LANDMARKS = [
  { id: 'taj', name: 'Taj Mahal', country: 'India', cc: 356, place: 'Agra', hello: ['Namaste', 'नमस्ते', 'Hindi'], ground: '#6C8F3E', sky: 'warm',
    facts: [
      ['A promise in marble', 'The Mughal emperor Shah Jahan built it as a tomb for his wife Mumtaz Mahal. Work began in 1632 and the whole complex was finished around 1653.'],
      ['Leaning on purpose', 'The four minarets tilt very slightly outward, so that in an earthquake they would fall away from the tomb.'],
      ['Changing colour', 'The white Makrana marble looks pink at dawn, white at noon and golden under the moon. It has been a UNESCO World Heritage Site since 1983.']],
    build(K) {
      K.ground(260, '#6C8F3E');
      const W = '#F3EFE6', S = '#DCD5C6';
      K.box(46, 2.4, 46, W, 0, 1.2, 0);                                   // plinth
      const body = K.cyl(13, 13, 18, 8, W, 0, 11.4, 0); body.rotation.y = Math.PI / 8;
      for (let i = 0; i < 4; i++) {                                         // great iwans on each face
        const a = i * Math.PI / 2, nx = Math.sin(a), nz = Math.cos(a);
        K.box(11, 15, 0.6, W, nx * 12.2, 10, nz * 12.2).rotation.y = a;
        arch(K, 7, 12, 0.8, S, nx * 12.4, 2.6, nz * 12.4, a);
        for (const s of [-1, 1]) arch(K, 2.4, 4.4, 0.6, S, nx * 12 + Math.cos(a) * s * 8.3, 9.6, nz * 12 - Math.sin(a) * s * 8.3, a);
      }
      K.cyl(7.2, 7.4, 5, 24, W, 0, 23, 0);                                  // drum
      const dome = [[0, 0], [7.4, 0], [8.8, 2.6], [9.4, 6], [8.7, 9.6], [6.6, 12.6], [3.8, 15], [1.6, 17], [0.5, 18.6], [0, 19]];
      K.lathe(dome, 28, W, 0, 25.4, 0, { flatShading: false });
      K.cyl(0.25, 0.4, 4, 8, '#C9A54A', 0, 45.8, 0, { metalness: 0.6, roughness: 0.35 });
      K.ball(0.7, '#C9A54A', 0, 47.2, 0, { metalness: 0.6, roughness: 0.35 });
      for (const [x, z] of [[8.5, 8.5], [-8.5, 8.5], [8.5, -8.5], [-8.5, -8.5]]) {   // chhatris
        K.cyl(2.2, 2.4, 3.4, 8, W, x, 22.2, z);
        K.lathe(dome.map(p => [p[0] * 0.3, p[1] * 0.3]), 16, W, x, 23.9, z, { flatShading: false });
      }
      for (const [x, z] of [[21, 21], [-21, 21], [21, -21], [-21, -21]]) {  // minarets
        K.cyl(1.05, 1.5, 34, 12, W, x, 19.4, z);
        for (const h of [12, 22, 32]) K.cyl(2.1, 1.6, 0.7, 12, S, x, 2.4 + h, z);
        K.cyl(1.4, 1.4, 2.4, 8, W, x, 37.6, z);
        K.lathe(dome.map(p => [p[0] * 0.2, p[1] * 0.2]), 12, W, x, 38.8, z, { flatShading: false });
      }
      K.box(14, 0.4, 72, '#E7E2D6', 0, 0.2, 60);                          // walkway
      K.water(5.5, 70, 0, 0.45, 60, '#3F7FA8');                            // reflecting pool
      for (let z = 30; z < 96; z += 6) for (const x of [-9, 9, -15, 15]) K.cypress(x, z, 7.5);
      for (const s of [-1, 1]) {                                            // red sandstone mosque and guest house
        K.box(34, 10, 14, '#A44A3C', s * 52, 5, 0);
        for (const dz of [-8, 0, 8]) { K.cyl(2.4, 2.6, 1.5, 12, '#A44A3C', s * 52, 10.7, dz); K.lathe(dome.map(p => [p[0] * 0.32, p[1] * 0.32]), 16, W, s * 52, 11.4, dz, { flatShading: false }); }
        arch(K, 5, 7.5, 0.6, '#7E352B', s * 52 - s * 7.2, 0, 0, s * Math.PI / 2);
      }
      for (let i = 0; i < 40; i++) { const a = K.rnd() * Math.PI * 2, r = 95 + K.rnd() * 90; K.tree(Math.cos(a) * r, Math.sin(a) * r, 7 + K.rnd() * 6, '#4D7A35'); }
      return { target: [0, 18, 0], cam: [0, 22, 96], hot: [[0, 46, 0], [21, 38, 21], [0, 2, 46]] };
    } },

  { id: 'wall', name: 'Great Wall', country: 'China', cc: 156, place: 'Mutianyu, near Beijing', hello: ['Nǐ hǎo', '你好', 'Mandarin'], ground: '#4F7A3A', sky: 'haze',
    facts: [
      ['Ming masonry', 'Most of the wall you can walk on today, including Mutianyu, was built by the Ming dynasty between 1368 and 1644.'],
      ['21,000 km of walls', 'Counting every section from different dynasties, a 2012 survey measured about 21,196 km of walls.'],
      ['Myth buster', 'You cannot see it from space with the naked eye. It is long, but only a few metres wide.']],
    build(K) {
      const T = K.THREE, H = (x, z) => 14 * Math.sin(x * 0.021) * Math.cos(z * 0.017) + 9 * Math.sin(x * 0.047 + z * 0.031) + 6 * Math.cos(z * 0.05) + 10 - Math.abs(z - 22 * Math.sin(x * 0.024)) * -0.12;
      const g = new T.PlaneGeometry(520, 520, 110, 110); g.rotateX(-Math.PI / 2);
      const p = g.attributes.position, col = [];
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), z = p.getZ(i), y = H(x, z); p.setY(i, y);
        const r = K.rnd(), c = new T.Color(r < 0.045 ? '#B87436' : r < 0.07 ? '#9C4E32' : y > 24 ? '#5E8247' : r < 0.5 ? '#4A7238' : '#517A3C'); col.push(c.r, c.g, c.b);
      }
      g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
      const land = new T.Mesh(g, new T.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 })); land.receiveShadow = true; K.scene.add(land);
      const path = x => 22 * Math.sin(x * 0.024);
      const stone = '#8E8474', top = '#A69C8B', ren = [];
      for (let x = -230; x < 230; x += 3) {
        const z = path(x), z2 = path(x + 3), y = H(x, z), y2 = H(x + 3, z2), len = Math.hypot(3, z2 - z, y2 - y);
        const seg = K.box(len + 0.3, 6, 5.2, stone, x + 1.5, (y + y2) / 2 + 2, (z + z2) / 2);
        seg.rotation.y = -Math.atan2(z2 - z, 3); seg.rotation.z = Math.atan2(y2 - y, Math.hypot(3, z2 - z));
        const n = new T.Vector3(-(z2 - z), 0, 3).normalize();
        for (const s of [-1, 1]) ren.push([x + 1.5 + n.x * s * 2.4, (y + y2) / 2 + 5.6, (z + z2) / 2 + n.z * s * 2.4, -Math.atan2(z2 - z, 3)]);
      }
      K.instanced(new T.BoxGeometry(1.4, 1.4, 0.6), top, ren);
      for (let x = -225; x < 230; x += 45) {                                // watchtowers
        const z = path(x), y = H(x, z);
        K.box(9.5, 12, 9.5, stone, x, y + 4, z);
        K.box(10.4, 0.8, 10.4, top, x, y + 10.4, z);
        for (const a of [0, 1, 2, 3]) { const w = K.box(1.6, 2.6, 0.4, '#2A2724', x + Math.sin(a * Math.PI / 2) * 4.8, y + 6.5, z + Math.cos(a * Math.PI / 2) * 4.8); w.rotation.y = a * Math.PI / 2; }
        if (Math.abs(x) < 50) { const r = K.cone(7.5, 4, 4, '#4A4240', x, y + 13, z); r.rotation.y = Math.PI / 4; }
      }
      for (let i = 0; i < 18; i++) { const a = K.rnd() * Math.PI * 2, r = 280 + K.rnd() * 120; K.cone(60 + K.rnd() * 50, 70 + K.rnd() * 60, 7, '#6E7F8E', Math.cos(a) * r, 25, Math.sin(a) * r); }
      const tx = 0, tz = path(0), ty = H(0, tz);
      return { target: [tx, ty + 6, tz], cam: [55, ty + 34, tz + 70], hot: [[tx, ty + 15, tz], [45, H(45, path(45)) + 12, path(45)], [-90, H(-90, path(-90)) + 9, path(-90)]] };
    } },

  { id: 'gbg', name: 'Gyeongbokgung Palace', country: 'Korea', cc: 410, place: 'Seoul', hello: ['Annyeonghaseyo', '안녕하세요', 'Korean'], ground: '#B9B3A5', sky: 'clear',
    facts: [
      ['Palace of the Joseon kings', 'Built in 1395, three years after the Joseon dynasty was founded, it was the main royal palace in Seoul.'],
      ['Rebuilt from ashes', 'It burned during the Japanese invasions of 1592 and stood in ruins until it was rebuilt in 1867.'],
      ['Wear a hanbok', 'Visitors dressed in hanbok, Korean traditional clothing, get in free. Catch the royal guard-changing ceremony at the main gate.']],
    build(K) {
      K.ground(300, '#7E9A5A'); K.box(110, 0.4, 110, '#C8C1B2', 0, 0.2, 0);
      const red = '#9E2F27', grn = '#2F7A6A', roof = '#3A3E45', st = '#D7D1C3';
      K.box(44, 2, 30, st, 0, 1.4, -10); K.box(38, 2, 24, st, 0, 3.4, -10);          // two-tier stone terrace
      K.box(7, 4.4, 10, st, 0, 2.2, 10);                                               // central stair
      const cols = [];
      for (let i = 0; i < 7; i++) for (let j = 0; j < 4; j++) cols.push([-15 + i * 5, 9, -19 + j * 6]);
      cols.forEach(c => K.cyl(0.55, 0.62, 10, 10, red, c[0], c[1], c[2]));
      K.box(30, 9.6, 17, '#C9B48E', 0, 9.2, -10);                                    // latticed walls
      K.box(33, 1.6, 20, grn, 0, 14.6, -10);                                           // painted bracket band (dancheong)
      hipRoof(K, 42, 28, 5.5, 2.4, roof, 0, 15.2, -10);
      K.box(24, 4, 13, '#C9B48E', 0, 18.8, -10); K.box(26, 1.2, 15, grn, 0, 21.2, -10);
      hipRoof(K, 34, 22, 7, 2.8, roof, 0, 21.6, -10);
      K.box(15, 0.9, 0.9, '#5A5F66', 0, 28.6, -10);
      for (let z = 14; z < 50; z += 4) for (const s of [-1, 1]) K.box(0.8, 1.2, 0.6, st, s * 6, 0.9, z);   // rank stones
      for (const s of [-1, 1]) { K.box(110, 5, 4, '#E5DED0', 0, 2.5, s * 55); K.box(4, 5, 110, '#E5DED0', s * 55, 2.5, 0); }
      hipRoof(K, 112, 7, 2, 0.6, roof, 0, 5, 55); hipRoof(K, 112, 7, 2, 0.6, roof, 0, 5, -55);
      K.box(16, 7, 8, '#C9B48E', 0, 3.5, 55); hipRoof(K, 22, 12, 4, 1.6, roof, 0, 7.4, 55);   // Geunjeongmun gate
      for (let i = 0; i < 9; i++) K.ball(55 + K.rnd() * 25, '#557A4A', -220 + i * 55, -8, -260 - K.rnd() * 40, undefined, 1);  // Bugaksan behind
      for (let i = 0; i < 30; i++) { const a = K.rnd() * Math.PI * 2, r = 75 + K.rnd() * 80; K.tree(Math.cos(a) * r, Math.sin(a) * r, 8 + K.rnd() * 5, K.rnd() < 0.3 ? '#C45A2C' : '#4F7A3C'); }
      return { target: [0, 12, -8], cam: [46, 40, 98], hot: [[0, 30, -10], [-15, 9, -6], [0, 8, 55]] };
    } },

  { id: 't101', name: 'Taipei 101', country: 'Taiwan', cc: 158, place: 'Taipei', hello: ['Nǐ hǎo', '你好', 'Mandarin'], ground: '#4B5563', sky: 'clear',
    facts: [
      ['Once the world’s tallest', 'At 508 m, it was the tallest building in the world from 2004 until 2010.'],
      ['Eight times eight', 'Its eight stacked sections of eight floors echo bamboo, and 8 is a lucky number in Chinese culture.'],
      ['A 660-tonne pendulum', 'A giant steel ball hangs near the top as a tuned mass damper, steadying the tower in typhoons and earthquakes. You can visit it.']],
    build(K) {
      K.ground(420, '#6B7A5E'); K.box(220, 0.3, 220, '#5B6470', 0, 0.15, 0);
      const glass = K.mat('#4E8E8C', { metalness: 0.55, roughness: 0.22 }); K.glow.push([glass, '#7FF2E6']);
      const sq = (rt, rb, h, y) => { const m = K.put(new K.THREE.CylinderGeometry(rt, rb, h, 4), glass, 0, y, 0); m.rotation.y = Math.PI / 4; return m; };
      K.box(54, 12, 34, '#B9C3CC', 0, 6, 12);                                   // mall podium
      sq(11.5, 14.5, 64, 32);                                                    // base
      for (let i = 0; i < 8; i++) sq(14.2, 10.6, 22, 64 + 11 + i * 22);           // eight flared sections
      sq(7.5, 9, 12, 246); sq(5, 6.5, 8, 256);
      K.cyl(0.6, 1.4, 44, 8, '#C8CED4', 0, 282, 0, { metalness: 0.7, roughness: 0.3 });
      for (let a = 0; a < 4; a++) { const r = K.cyl(4, 4, 0.8, 24, '#C9A54A', Math.sin(a * Math.PI / 2) * 10.8, 58, Math.cos(a * Math.PI / 2) * 10.8, { metalness: 0.7, roughness: 0.3 }); r.rotation.x = Math.PI / 2; r.rotation.z = a * Math.PI / 2; }
      const win = K.mat('#8D99A6', { roughness: 0.6 }); K.glow.push([win, '#FFD58A']);
      for (let i = 0; i < 70; i++) {
        const x = (K.rnd() - 0.5) * 200, z = (K.rnd() - 0.5) * 200; if (Math.abs(x) < 34 && Math.abs(z) < 30) continue;
        const h = 8 + K.rnd() * 45; K.put(new K.THREE.BoxGeometry(10 + K.rnd() * 8, h, 10 + K.rnd() * 8), win, x, h / 2, z);
      }
      for (let i = 0; i < 6; i++) K.ball(70 + K.rnd() * 30, '#4C7845', 180 + i * 40, -20, -180 - K.rnd() * 60, undefined, 1);   // Elephant Mountain side
      return { target: [0, 130, 0], cam: [210, 120, 330], hot: [[0, 300, 0], [0, 160, 13], [0, 232, 0]] };
    } },

  { id: 'chichen', name: 'Chichén Itzá', country: 'Mexico', cc: 484, place: 'Yucatán', hello: ['Hola', 'Hola', 'Spanish'], ground: '#7A9A4A', sky: 'warm',
    facts: [
      ['Temple of Kukulcán', 'El Castillo was built by the Maya between about the 9th and 12th centuries, honouring the feathered-serpent god Kukulcán.'],
      ['A stone calendar', 'Each of the four stairways has 91 steps. Add the top platform and you get 365, one for each day of the year.'],
      ['The serpent of light', 'At the spring and autumn equinoxes, the afternoon sun casts a shadow that looks like a serpent sliding down the north staircase.']],
    build(K) {
      K.ground(300, '#7A9A4A');
      const lime = ['#CDBE9D', '#C2B392', '#D6C8A8'], T = 9, th = 2.6;
      for (let i = 0; i < T; i++) K.box(55 - i * 5.4, th, 55 - i * 5.4, lime[i % 3], 0, th / 2 + i * th, 0);
      const topY = T * th;
      for (let a = 0; a < 4; a++) {                                           // four stairways
        const ang = a * Math.PI / 2, n = 30;
        for (let k = 0; k < n; k++) {
          const y = k * (topY / n), d0 = 31 - k * (24 / n), half = 27.5 - y * (27.5 - 3.3) / topY;
          const len = Math.max(0.6, d0 - half + 1), c = d0 - len / 2;
          const m = K.box(9, topY / n, len, '#D9CCAE', Math.sin(ang) * c, y + topY / n / 2, Math.cos(ang) * c); m.rotation.y = ang;
        }
        for (const s of [-1, 1]) { const b = K.box(1.2, 1.6, 2.4, '#8E8268', Math.sin(ang) * 31.5 + Math.cos(ang) * s * 5, 0.8, Math.cos(ang) * 31.5 - Math.sin(ang) * s * 5); b.rotation.y = ang; }
      }
      K.box(12, 6.5, 12, '#C9BA98', 0, topY + 3.25, 0);
      K.box(13.4, 1.2, 13.4, '#B9AA88', 0, topY + 7, 0);
      for (let a = 0; a < 4; a++) { const d = K.box(2, 3.6, 0.4, '#2B2620', Math.sin(a * Math.PI / 2) * 6.05, topY + 1.8, Math.cos(a * Math.PI / 2) * 6.05); d.rotation.y = a * Math.PI / 2; }
      for (let i = 0; i < 160; i++) { const a = K.rnd() * Math.PI * 2, r = 70 + K.rnd() * 140; K.ball(4 + K.rnd() * 5, K.rnd() < 0.5 ? '#3F6E2E' : '#4E7F36', Math.cos(a) * r, 3 + K.rnd() * 3, Math.sin(a) * r, undefined, 0); }
      return { target: [0, 14, 0], cam: [62, 28, 78], hot: [[0, topY + 9, 0], [0, 12, 30], [-29, 3, 0]] };
    } },

  { id: 'cristo', name: 'Christ the Redeemer', country: 'Brazil', cc: 76, place: 'Rio de Janeiro', hello: ['Olá', 'Olá', 'Portuguese'], ground: '#2F6F9F', sky: 'clear',
    facts: [
      ['Arms wide open', 'Finished in 1931, the statue is 30 m tall (38 m with its pedestal) and its arms span 28 m.'],
      ['Above the city', 'It stands on top of Corcovado mountain, about 700 m above Rio de Janeiro, Guanabara Bay and Sugarloaf Mountain.'],
      ['A mosaic skin', 'The reinforced-concrete figure is covered in thousands of small triangular soapstone tiles.']],
    build(K) {
      const T = K.THREE; K.water(1400, 1400, 0, 0, 0, '#2B6C99');
      const g = new T.ConeGeometry(78, 96, 22, 8); const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y < 47) { p.setX(i, p.getX(i) * (0.85 + K.rnd() * 0.3)); p.setZ(i, p.getZ(i) * (0.85 + K.rnd() * 0.3)); } }
      g.computeVertexNormals(); K.put(g, '#3C7438', 0, 48, 0);
      K.cone(9, 10, 10, '#7D7B74', 0, 92, 0);
      K.box(10, 1, 10, '#BDB7A8', 0, 96.5, 0);
      const sp = '#E7E2D4', sm = K.mat(sp); K.glow.push([sm, '#FFF2D8']);
      const P = (geo, x, y, z) => K.put(geo, sm, x, y, z);
      P(new T.BoxGeometry(4.2, 7, 4.2), 0, 100.5, 0);                        // pedestal
      P(new T.CylinderGeometry(1.9, 2.9, 13, 12), 0, 110.5, 0);              // robe
      P(new T.CylinderGeometry(2.3, 1.9, 5, 12), 0, 119.5, 0);               // chest
      P(new T.BoxGeometry(19, 1.6, 1.5), 0, 121, 0);                         // outstretched arms
      for (const s of [-1, 1]) { const sl = P(new T.BoxGeometry(5, 3.2, 1.2), s * 6.5, 119.5, 0); sl.rotation.z = s * 0.15; P(new T.BoxGeometry(0.9, 1.1, 1.1), s * 10, 121, 0); }
      P(new T.SphereGeometry(1.35, 12, 10), 0, 123.6, 0);
      const city = K.mat('#E9E4DA'); K.glow.push([city, '#FFD58A']);
      for (let i = 0; i < 220; i++) { const a = K.rnd() * Math.PI * 2, r = 95 + K.rnd() * 90; if (Math.sin(a) > 0.55) continue; const h = 2 + K.rnd() * 10; K.put(new T.BoxGeometry(4, h, 4), city, Math.cos(a) * r, h / 2, Math.sin(a) * r); }
      K.put(new T.CylinderGeometry(120, 135, 2, 40), '#4E7B3E', 0, 0.8, 0);
      for (const [x, z, s] of [[220, -160, 1], [270, -140, 0.6]]) { const b = K.ball(34 * s, '#5C6E5A', x, 30 * s, z, undefined, 2); b.scale.set(0.8, 1.6, 0.8); }
      return { target: [0, 112, 0], cam: [44, 124, 62], hot: [[0, 125.5, 0], [0, 96, 18], [9, 121, 1]] };
    } },

  { id: 'fuji', name: 'Mount Fuji', country: 'Japan', cc: 392, place: 'Yamanashi & Shizuoka', hello: ['Konnichiwa', 'こんにちは', 'Japanese'], ground: '#6F8F4A', sky: 'clear',
    facts: [
      ['Japan’s highest peak', 'At 3,776 m, Fuji-san is an active volcano. It last erupted in 1707.'],
      ['A sacred mountain', 'Long a place of Shinto and Buddhist pilgrimage, it became a UNESCO World Heritage cultural site in 2013.'],
      ['The postcard view', 'The five-storey Chureito Pagoda frames the classic view of Fuji, especially in cherry-blossom season.']],
    build(K) {
      const T = K.THREE; K.ground(700, '#6F8F4A'); K.water(260, 140, -40, 0.3, -120, '#3B6F95');
      const prof = [[260, 0], [190, 22], [140, 48], [96, 82], [62, 112], [34, 136], [16, 150], [0, 152]];
      const g = new T.LatheGeometry(prof.map(p => new T.Vector2(p[0], p[1])), 40);
      const pos = g.attributes.position, col = [];
      for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), a = Math.atan2(z, x); const snow = y > 96 + 12 * Math.sin(a * 7) + 6 * Math.cos(a * 13); const c = new T.Color(snow ? '#F4F7FB' : y < 30 ? '#4E6B4A' : '#5D6E8C'); col.push(c.r, c.g, c.b); }
      g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
      const fuji = new T.Mesh(g, new T.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 })); fuji.position.set(-60, 0, -420); fuji.receiveShadow = true; K.scene.add(fuji);
      K.cyl(34, 46, 10, 10, '#557A3F', 30, 5, 30);                                // hill the pagoda stands on
      const red = '#B33A2C', dark = '#2E2B2A';
      K.box(12, 1.2, 12, '#9A9488', 30, 10.6, 30);
      for (let i = 0; i < 5; i++) { const w = 9 - i * 1.15, y = 11.2 + i * 4.2; K.box(w, 3.2, w, red, 30, y + 1.6, 30); const r = K.cone(w * 0.95, 1.6, 4, dark, 30, y + 3.8, 30); r.rotation.y = Math.PI / 4; r.scale.y = 0.7; }
      K.cyl(0.25, 0.4, 7, 8, '#C9A54A', 30, 36, 30, { metalness: 0.6, roughness: 0.35 });
      const tori = (x, z, s) => { for (const d of [-1, 1]) K.cyl(0.55 * s, 0.65 * s, 9 * s, 10, red, x + d * 4 * s, 4.5 * s, z); K.box(11.5 * s, 0.9 * s, 1.1 * s, dark, x, 9.3 * s, z); K.box(10 * s, 0.7 * s, 0.8 * s, red, x, 7.6 * s, z); };
      tori(-14, 22, 1.2);
      for (let i = 0; i < 28; i++) { const a = K.rnd() * Math.PI * 2, r = 22 + K.rnd() * 60; K.tree(30 + Math.cos(a) * r, 30 + Math.sin(a) * r, 6 + K.rnd() * 3, K.rnd() < 0.7 ? '#F2B3C6' : '#E99AB2', 0); }
      return { target: [10, 24, -10], cam: [62, 30, 92], hot: [[-60, 150, -420], [-60, 40, -300], [30, 36, 30]] };
    } },

  { id: 'boro', name: 'Borobudur', country: 'Indonesia', cc: 360, place: 'Central Java', hello: ['Halo', 'Halo', 'Indonesian'], ground: '#5E8C3E', sky: 'haze',
    facts: [
      ['The largest Buddhist temple', 'Built in the 9th century under the Sailendra dynasty, Borobudur is the largest Buddhist temple in the world.'],
      ['Seventy-two stupas', 'The round upper terraces hold 72 bell-shaped, latticed stupas, each with a seated Buddha inside. There are 504 Buddha statues in all.'],
      ['A walk to enlightenment', 'Pilgrims circle the terraces clockwise past 2,672 carved relief panels, rising from the everyday world to the plain summit.']],
    build(K) {
      const T = K.THREE; K.ground(420, '#5E8C3E');
      const st = ['#7D786F', '#888277', '#6F6B63'];
      for (let i = 0; i < 6; i++) { const s = 62 - i * 6.4; K.box(s, 3, s, st[i % 3], 0, 1.5 + i * 3, 0); }
      const niches = []; for (let i = 0; i < 5; i++) { const s = (62 - i * 6.4) / 2 - 0.6, y = 3 + i * 3 + 0.9; for (let t = -s + 2; t < s; t += 4.2) niches.push([t, y, s], [t, y, -s], [s, y, t], [-s, y, t]); }
      K.instanced(new T.ConeGeometry(0.9, 1.9, 6), '#6E6A62', niches);
      const base = 18 + 0.0;
      [[14, 32], [11, 24], [8, 16]].forEach(([r, n], k) => {
        K.cyl(r + 2.2, r + 2.4, 1.6, 32, st[k % 3], 0, base + 0.8 + k * 1.6, 0);
        const list = []; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; list.push([Math.cos(a) * r, base + 1.6 + k * 1.6, Math.sin(a) * r]); }
        K.instanced(new T.LatheGeometry([[0, 0], [1.5, 0], [1.6, 0.8], [1.45, 2], [0.9, 2.8], [0.3, 3.1], [0.25, 3.8], [0, 4.2]].map(p => new T.Vector2(p[0], p[1])), 10), '#857F74', list);
      });
      K.lathe([[0, 0], [4.8, 0], [5.2, 2.4], [4.6, 5.4], [2.6, 7.6], [0.7, 8.4], [0.5, 11], [0, 12.4]], 20, '#7B766C', 0, base + 4.8, 0);
      for (let a = 0; a < 4; a++) { const m = K.box(4, 18, 34, '#8F897D', Math.sin(a * Math.PI / 2) * 23, 9, Math.cos(a * Math.PI / 2) * 23); m.rotation.y = a * Math.PI / 2; m.rotation.x = 0; m.scale.set(1, 1, 0.5); }
      for (let i = 0; i < 60; i++) { const a = K.rnd() * Math.PI * 2, r = 70 + K.rnd() * 140; K.palm(Math.cos(a) * r, Math.sin(a) * r, 8 + K.rnd() * 5); }
      K.cone(160, 130, 9, '#5D6D7E', -180, 65, -480); K.cone(120, 90, 9, '#6A7A8A', 220, 45, -520);
      return { target: [0, 16, 0], cam: [70, 40, 80], hot: [[0, base + 17, 0], [14, base + 4, 0], [31, 4, 0]] };
    } },

  { id: 'hagia', name: 'Hagia Sophia', country: 'Türkiye', cc: 792, place: 'Istanbul', hello: ['Merhaba', 'Merhaba', 'Turkish'], ground: '#7E9A62', sky: 'warm',
    facts: [
      ['Fourteen centuries old', 'Completed in 537 under Emperor Justinian I, it was the largest cathedral in the world for nearly a thousand years.'],
      ['A floating dome', 'The main dome is about 31 m across and rises about 55 m above the floor. A ring of 40 windows makes it seem to float on light.'],
      ['Many lives', 'Church, then mosque from 1453, museum from 1934 and a mosque again since 2020. Visitors are welcome outside prayer times.']],
    build(K) {
      const T = K.THREE; K.ground(380, '#7E9A62'); K.box(130, 0.4, 130, '#CFC6B4', 0, 0.2, 0); K.water(900, 300, 0, 0.1, -330, '#2F6E92');
      const wall = '#C98F6E', lead = '#7C8A8C';
      K.box(50, 20, 62, wall, 0, 10, 0); K.box(64, 12, 50, '#C08463', 0, 6, 0);
      for (const s of [-1, 1]) for (const z of [-20, 20]) K.box(4, 22, 6, '#B97E5F', s * 26.5, 11, z);
      K.cyl(16.5, 17, 5, 40, wall, 0, 22.5, 0);
      const wins = []; for (let i = 0; i < 40; i++) { const a = i / 40 * Math.PI * 2; wins.push([Math.cos(a) * 16.7, 22.8, Math.sin(a) * 16.7, -a + Math.PI / 2]); }
      K.instanced(new T.BoxGeometry(1.2, 2, 0.5), '#2A2B33', wins);
      const dome = K.put(new T.SphereGeometry(17, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2), lead, 0, 25, 0); dome.scale.y = 0.7;
      for (const s of [-1, 1]) { const h = K.put(new T.SphereGeometry(13, 24, 10, 0, Math.PI, 0, Math.PI / 2), lead, 0, 20, s * 16); h.scale.y = 0.7; h.rotation.y = s > 0 ? 0 : Math.PI; }
      for (const s of [-1, 1]) { const q = K.put(new T.SphereGeometry(8, 16, 8, 0, Math.PI, 0, Math.PI / 2), lead, 0, 16, s * 29); q.scale.y = 0.6; if (s < 0) q.rotation.y = Math.PI; }
      for (const [x, z] of [[38, 44], [-38, 44], [38, -44], [-38, -44]]) {
        K.cyl(1.4, 1.8, 58, 12, '#E3D8C4', x, 29, z);
        for (const h of [30, 44, 52]) K.cyl(2.3, 1.8, 0.8, 12, '#CFC3AD', x, h, z);
        K.cone(1.5, 8, 12, lead, x, 62, z);
      }
      for (let i = 0; i < 40; i++) { const a = K.rnd() * Math.PI * 2, r = 80 + K.rnd() * 90; if (Math.sin(a) < -0.6) continue; K.cypress(Math.cos(a) * r, Math.sin(a) * r, 9); }
      return { target: [0, 18, 0], cam: [96, 30, 38], hot: [[0, 37, 0], [16.7, 23, 0], [38, 62, 44]] };
    } },

  { id: 'giza', name: 'Pyramids of Giza', country: 'Egypt', cc: 818, place: 'Giza, near Cairo', hello: ['Ahlan', 'أهلاً', 'Arabic'], ground: '#D8B57C', sky: 'desert',
    facts: [
      ['Built for a pharaoh', 'The Great Pyramid was built for the pharaoh Khufu around 2560 BC, out of about 2.3 million stone blocks.'],
      ['3,800 years at the top', 'Originally about 146 m tall, it was the tallest human-made structure on Earth for nearly 3,800 years.'],
      ['The last wonder', 'It is the only one of the Seven Wonders of the Ancient World still standing. The Great Sphinx guards the plateau nearby.']],
    build(K) {
      const T = K.THREE, g = new T.PlaneGeometry(900, 900, 80, 80); g.rotateX(-Math.PI / 2);
      const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), d = Math.hypot(x, z); p.setY(i, d > 120 ? Math.sin(x * 0.02) * Math.cos(z * 0.025) * 6 + 3 : 0); }
      g.computeVertexNormals(); K.put(g, '#DDB577', 0, 0, 0);
      const pyr = (base, h, x, z, c = '#C79A5E') => { const m = K.cone(base / Math.SQRT2, h, 4, c, x, h / 2, z); m.rotation.y = Math.PI / 4; return m; };
      pyr(46, 29.3, 0, 0);
      pyr(43, 28.7, -52, -58, '#C9A971'); const cap = K.cone(5.2 / Math.SQRT2 * 2, 5, 4, '#E2CFA4', -52, 26.2, -58); cap.rotation.y = Math.PI / 4;
      pyr(20.6, 13, -94, -112, '#C5A36C');
      for (let i = 0; i < 3; i++) pyr(9, 6, 32, -14 + i * 12, '#C3A26E');
      K.box(14, 4, 4, '#C7A776', 46, 2, 46);                              // Sphinx body
      K.box(4, 1.5, 6, '#C7A776', 52, 0.75, 46);                         // paws
      K.box(2.8, 3.2, 2.8, '#C7A776', 52.4, 5.4, 46); K.box(3.2, 1.6, 4.4, '#BC9C6B', 51.6, 5.8, 46);
      for (let i = 0; i < 6; i++) K.palm(90 + i * 7, 110 + (i % 2) * 6, 9);
      return { target: [-14, 12, -22], cam: [62, 20, 66], hot: [[0, 30, 0], [-52, 30, -58], [52.4, 7.4, 46]] };
    } },
];
