// Caravan Culture: interiors for the landmarks people can actually walk into. Each build(K) returns
// { spots: [{ n, eye, look }], hot: [...], sky?: true } where eye/look are points in scene units (about a metre each).
import * as THREE from 'three';

// ---------- canvas textures (drawn in code, nothing downloaded) ----------
function tex(w, h, draw, rep) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); }
  return t;
}
const jali = () => tex(128, 128, (g, w, h) => {   // pierced marble lattice: white where solid
  g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.strokeStyle = '#fff'; g.lineWidth = 7;
  for (let i = -1; i <= 1; i++) { g.beginPath(); g.moveTo(i * 64, 0); g.lineTo(i * 64 + 128, 128); g.stroke(); g.beginPath(); g.moveTo(i * 64 + 128, 0); g.lineTo(i * 64, 128); g.stroke(); }
  g.lineWidth = 7; g.beginPath(); g.arc(64, 64, 22, 0, Math.PI * 2); g.stroke(); g.strokeRect(2, 2, 124, 124);
}, [9, 6]);
const inlay = () => tex(256, 128, (g, w, h) => {   // pietra dura flowers on white marble
  g.fillStyle = '#F2EEE6'; g.fillRect(0, 0, w, h); g.strokeStyle = '#B9AE98'; g.lineWidth = 3; g.strokeRect(6, 6, w - 12, h - 12);
  const flower = (x, y, s) => { g.strokeStyle = '#2F6B3A'; g.lineWidth = 3; g.beginPath(); g.moveTo(x, y + s * 2.2); g.quadraticCurveTo(x - s, y + s, x, y); g.stroke();
    g.fillStyle = '#3F7D46'; g.beginPath(); g.ellipse(x - s * 0.8, y + s * 1.4, s * 0.6, s * 0.25, -0.6, 0, 7); g.fill(); g.beginPath(); g.ellipse(x + s * 0.7, y + s * 1.6, s * 0.6, s * 0.25, 0.6, 0, 7); g.fill();
    ['#B23A3A', '#C9643A', '#3557A0'].forEach((c, i) => { g.fillStyle = c; g.beginPath(); g.ellipse(x + (i - 1) * s * 0.45, y - s * 0.2, s * 0.32, s * 0.55, (i - 1) * 0.5, 0, 7); g.fill(); }); };
  flower(64, 40, 14); flower(128, 34, 17); flower(192, 40, 14);
});
const tiles = (a, b, n = 8) => tex(256, 256, (g, w) => { const s = w / n; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { g.fillStyle = (i + j) % 2 ? a : b; g.fillRect(i * s, j * s, s, s); } g.strokeStyle = 'rgba(0,0,0,.18)'; g.lineWidth = 2; for (let i = 0; i <= n; i++) { g.beginPath(); g.moveTo(i * s, 0); g.lineTo(i * s, w); g.stroke(); g.beginPath(); g.moveTo(0, i * s); g.lineTo(w, i * s); g.stroke(); } }, [4, 4]);
const blocks = (c, line, rx, ry) => tex(256, 256, (g, w) => { g.fillStyle = c; g.fillRect(0, 0, w, w); g.strokeStyle = line; g.lineWidth = 3; for (let y = 0; y < 4; y++) { g.beginPath(); g.moveTo(0, y * 64); g.lineTo(w, y * 64); g.stroke(); for (let x = 0; x < 3; x++) { const xx = x * 96 + (y % 2) * 48; g.beginPath(); g.moveTo(xx, y * 64); g.lineTo(xx, y * 64 + 64); g.stroke(); } } for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,255,255'},.06)`; g.fillRect(Math.random() * w, Math.random() * w, 3, 3); } }, [rx, ry]);
const sunMoon = () => tex(512, 300, (g, w, h) => {   // Irworobongdo: sun, moon and five peaks
  g.fillStyle = '#1F4F8F'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#F1F0E6'; g.beginPath(); g.arc(110, 70, 30, 0, 7); g.fill();   // white moon (left)
  g.fillStyle = '#D63A2B'; g.beginPath(); g.arc(402, 70, 30, 0, 7); g.fill();   // red sun (right)
  const peak = (x, ht, wd) => { g.fillStyle = '#2E8C7A'; g.beginPath(); g.moveTo(x - wd, h - 70); g.quadraticCurveTo(x - wd * 0.3, h - 70 - ht, x, h - 70 - ht); g.quadraticCurveTo(x + wd * 0.3, h - 70 - ht, x + wd, h - 70); g.fill(); g.strokeStyle = '#7FC8A8'; g.lineWidth = 3; g.stroke(); };
  peak(256, 190, 70); peak(150, 140, 60); peak(362, 140, 60); peak(60, 100, 55); peak(452, 100, 55);
  g.fillStyle = '#F4F2EC'; g.fillRect(208, h - 140, 10, 70); g.fillRect(294, h - 140, 10, 70);                  // waterfalls
  for (let i = 0; i < 9; i++) { g.fillStyle = i % 2 ? '#E9EFF7' : '#9CC3E6'; g.beginPath(); g.ellipse(30 + i * 58, h - 32, 34, 14, 0, 0, 7); g.fill(); }   // waves
  [[40, 205], [470, 205]].forEach(([x, y]) => { g.fillStyle = '#A23A2A'; g.fillRect(x - 5, y - 40, 10, 60); g.fillStyle = '#1F6B48'; g.beginPath(); g.ellipse(x, y - 52, 30, 14, 0, 0, 7); g.fill(); });   // red pines
  g.strokeStyle = '#C9A54A'; g.lineWidth = 10; g.strokeRect(5, 5, w - 10, h - 10);
});
const coffer = () => tex(256, 256, (g, w) => { g.fillStyle = '#2E6E62'; g.fillRect(0, 0, w, w); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const x = i * 64 + 32, y = j * 64 + 32; g.fillStyle = '#1F4F48'; g.fillRect(x - 28, y - 28, 56, 56); g.fillStyle = '#C9A54A'; g.beginPath(); g.arc(x, y, 14, 0, 7); g.fill(); g.fillStyle = '#B23A2E'; g.beginPath(); g.arc(x, y, 7, 0, 7); g.fill(); g.strokeStyle = '#8FD1C0'; g.lineWidth = 3; g.strokeRect(x - 28, y - 28, 56, 56); } }, [3, 2]);
const roundel = () => tex(256, 256, (g, w) => { g.fillStyle = '#1F3A2C'; g.beginPath(); g.arc(128, 128, 126, 0, 7); g.fill(); g.strokeStyle = '#D8B45A'; g.lineWidth = 10; g.beginPath(); g.arc(128, 128, 116, 0, 7); g.stroke(); g.lineWidth = 5;
  for (let i = 0; i < 7; i++) { g.beginPath(); const a = i / 7 * Math.PI * 2; g.arc(128 + Math.cos(a) * 30, 128 + Math.sin(a) * 30, 38, a + 1, a + 3.2); g.stroke(); } g.beginPath(); g.arc(128, 128, 14, 0, 7); g.stroke(); });

// helpers on top of the landmark kit
const shell = (K, geo, c, x, y, z, o = {}) => { const m = new THREE.Mesh(geo, K.mat(c, Object.assign({ side: THREE.BackSide, flatShading: false }, o))); m.position.set(x, y, z); m.receiveShadow = true; K.scene.add(m); return m; };
const plane = (K, w, h, matl, x, y, z, rx = 0, ry = 0) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), matl); m.position.set(x, y, z); m.rotation.set(rx, ry, 0); K.scene.add(m); return m; };
const glowMat = (c, i = 1) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: i, roughness: 1 });
const lamp = (K, x, y, z, c = '#FFD9A0', i = 40, d = 40) => { const l = new THREE.PointLight(c, i, d, 1.6); l.position.set(x, y, z); K.scene.add(l); return l; };

export const INTERIORS = {
  taj: { label: 'Inside the tomb', facts: [
      ['Empty on purpose', 'These two marble cenotaphs are memorials. Mumtaz Mahal and Shah Jahan are buried in a quieter crypt directly below.'],
      ['Marble lace', 'An eight-sided screen of pierced marble, carved into a lace-like lattice, surrounds the cenotaphs.'],
      ['Stone flowers', 'Semi-precious stones such as jasper, jade and lapis lazuli are inlaid into the marble as flowers. The technique is called pietra dura.'],
      ['The one thing off-centre', 'Mumtaz Mahal’s cenotaph sits at the exact centre. Shah Jahan’s, added later beside it, is the only asymmetric element in the whole complex.']],
    build(K) {
      const wall = '#F6F2EA';
      const oct = shell(K, new THREE.CylinderGeometry(10, 10, 15, 8, 1, true), wall, 0, 7.5, 0); oct.rotation.y = Math.PI / 8;
      const dome = shell(K, new THREE.SphereGeometry(10, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), '#F4F0E8', 0, 15, 0); dome.scale.y = 1.05;
      const floor = new THREE.Mesh(new THREE.CircleGeometry(10, 8), new THREE.MeshStandardMaterial({ map: tiles('#E9E3D6', '#3A3633', 10), roughness: 0.35 })); floor.rotation.set(-Math.PI / 2, 0, Math.PI / 8); K.scene.add(floor);
      const inl = new THREE.MeshStandardMaterial({ map: inlay(), roughness: 0.5 });
      for (let i = 0; i < 8; i++) {                                     // eight walls: dado of inlay, arched niche, high jali window
        const a = i * Math.PI / 4, r = 9.15, x = Math.sin(a) * r, z = Math.cos(a) * r, ry = a + Math.PI;
        plane(K, 7, 2.6, inl, x, 1.4, z, 0, ry);
        const n = plane(K, 4.2, 7.5, K.mat('#E2DBCD', { side: THREE.DoubleSide }), Math.sin(a) * 9.1, 6.6, Math.cos(a) * 9.1, 0, ry);
        if (i % 2 === 0) { const w = plane(K, 2.6, 2.4, glowMat('#FFF6E2', 1.6), Math.sin(a) * 9.05, 11.6, Math.cos(a) * 9.05, 0, ry); K.glowIn = (K.glowIn || []).concat(w.material); }
      }
      const jm = new THREE.MeshStandardMaterial({ color: '#F6F2EA', alphaMap: jali(), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.5 });
      for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + Math.PI / 8, r = 4.35; plane(K, 3.55, 2.3, jm, Math.sin(a) * r, 1.15, Math.cos(a) * r, 0, a); K.box(0.22, 2.6, 0.22, '#E9E3D6', Math.sin(a - Math.PI / 8) * 4.7, 1.3, Math.cos(a - Math.PI / 8) * 4.7); }
      const cen = (x, s) => { K.box(2.5 * s, 0.45, 1.25 * s, '#EDE7DC', x, 0.22, 0); K.box(2.2 * s, 0.4, 1.0 * s, '#F4EFE6', x, 0.65, 0); const t = K.put(new THREE.BoxGeometry(2.0 * s, 0.45, 0.7 * s), new THREE.MeshStandardMaterial({ map: inlay(), roughness: 0.45 }), x, 1.07, 0); return t; };
      cen(0, 1); cen(1.9, 1.08);
      K.cyl(0.03, 0.03, 13, 6, '#6B5B3A', 0, 14, 0); const ln = K.cyl(0.5, 0.35, 1.2, 8, '#8C6A2E', 0, 7, 0, { metalness: 0.6, roughness: 0.4 });
      const lg = K.cyl(0.32, 0.32, 0.8, 8, '#FFD58A', 0, 7, 0); lg.material = glowMat('#FFC873', 1.4);
      lamp(K, 0, 6.6, 0, '#FFD29A', 90, 30); lamp(K, 0, 12, 0, '#FFF1DA', 80, 30); lamp(K, 0, 3, 7, '#FFF1DA', 40, 20);
      return { light: 0.85, amb: 0.28, spots: [{ n: 'Entrance', eye: [0, 1.65, 8.4], look: [0, 1.6, 0] }, { n: 'By the screen', eye: [3.3, 1.65, 5.2], look: [0.6, 0.9, 0] }, { n: 'Look up', eye: [0, 1.65, 6.6], look: [0, 22, -1] }],
        hot: [[0, 1.4, 0], [0, 2.1, 4.35], [-9, 1.6, 0], [1.9, 1.4, 0]] };
    } },

  hagia: { label: 'Inside the nave', facts: [
      ['A dome of light', 'Forty windows ring the base of the main dome, so it seems to float. It is about 31 m across and 55 m above the floor.'],
      ['Giant roundels', 'Huge green-and-gold medallions, about 7.5 m across, carry the names of God, the Prophet Muhammad and the first caliphs. They were added in the 1800s.'],
      ['Two faiths, one hall', 'The mihrab, the niche that points to Mecca, sits slightly off the building’s main axis, while Byzantine mosaics survive in the upper galleries.']],
    build(K) {
      const stone = '#BFA785', gold = '#C9A24A';
      const hall = shell(K, new THREE.BoxGeometry(46, 26, 58), stone, 0, 13, 0); hall.material = [0, 1, 2, 3, 4, 5].map(i => i === 2 ? new THREE.MeshBasicMaterial({ visible: false }) : K.mat(stone, { side: THREE.BackSide, flatShading: false }));
      const cs = new THREE.Shape(); cs.moveTo(-23, -29); cs.lineTo(23, -29); cs.lineTo(23, 29); cs.lineTo(-23, 29); cs.lineTo(-23, -29); const hole = new THREE.Path(); hole.absarc(0, 0, 16.4, 0, Math.PI * 2, true); cs.holes.push(hole);
      const ceil = new THREE.Mesh(new THREE.ShapeGeometry(cs, 48), K.mat('#A88E68', { side: THREE.DoubleSide, flatShading: false })); ceil.rotation.x = Math.PI / 2; ceil.position.y = 26; K.scene.add(ceil);
      const carpet = new THREE.Mesh(new THREE.PlaneGeometry(44, 56), new THREE.MeshStandardMaterial({ map: tiles('#2E7F86', '#2A7279', 14), roughness: 1 })); carpet.rotation.x = -Math.PI / 2; carpet.position.y = 0.02; K.scene.add(carpet);
      for (const s of [-1, 1]) {
        for (let z = -18; z <= 18; z += 6) { K.cyl(0.6, 0.7, 9, 12, (z / 6) % 2 ? '#3F6B5A' : '#7A2E3A', s * 12, 4.5, z, { roughness: 0.3 }); }
        K.box(10, 0.8, 44, '#A9926F', s * 17, 9.4, 0);                                  // gallery floor
        K.box(0.4, 1.2, 44, '#9C8566', s * 12.2, 10.4, 0);                               // parapet
        for (let z = -18; z <= 18; z += 4) K.cyl(0.35, 0.4, 6, 10, '#5E7B6A', s * 12.2, 13, z);
        for (let z = -18; z <= 18; z += 4) { const w = plane(K, 1.6, 3.4, glowMat('#FFF3D6', 1.1), s * 22.9, 19, z, 0, -s * Math.PI / 2); }
      }
      const drum = shell(K, new THREE.CylinderGeometry(16.4, 16.4, 2.6, 40, 1, true), '#CDB27A', 0, 27.3, 0);
      const winM = glowMat('#FFF6E0', 1.8), w = []; for (let i = 0; i < 40; i++) { const a = i / 40 * Math.PI * 2; w.push([Math.cos(a) * 16.2, 27.4, Math.sin(a) * 16.2, -a + Math.PI / 2]); }
      const wi = new THREE.InstancedMesh(new THREE.BoxGeometry(1.2, 1.8, 0.2), winM, 40); const d = new THREE.Object3D(); w.forEach((p, i) => { d.position.set(p[0], p[1], p[2]); d.rotation.set(0, p[3], 0); d.updateMatrix(); wi.setMatrixAt(i, d.matrix); }); K.scene.add(wi);
      const ribs = tex(1024, 256, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#6B5321'); gr.addColorStop(0.35, '#C9A24A'); gr.addColorStop(1, '#E3C27A'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
        g.strokeStyle = 'rgba(90,62,20,.75)'; g.lineWidth = 6; for (let i = 0; i < 40; i++) { const x = i / 40 * w; g.beginPath(); g.moveTo(x, h * 0.12); g.lineTo(x, h); g.stroke(); }
        g.fillStyle = '#2E4A3A'; g.fillRect(0, 0, w, h * 0.12); g.strokeStyle = '#E3C27A'; g.lineWidth = 4; g.beginPath(); g.moveTo(0, h * 0.12); g.lineTo(w, h * 0.12); g.stroke();
        for (let i = 0; i < 3000; i++) { g.fillStyle = `rgba(255,240,190,${Math.random() * 0.25})`; g.fillRect(Math.random() * w, h * 0.12 + Math.random() * h * 0.88, 2, 2); } });
      const dm = new THREE.MeshStandardMaterial({ map: ribs, side: THREE.BackSide, roughness: 0.45, metalness: 0.25, emissive: '#3A2C10', emissiveIntensity: 0.3 });
      const dome = new THREE.Mesh(new THREE.SphereGeometry(16.4, 48, 20, 0, Math.PI * 2, 0, Math.PI / 2), dm); dome.position.set(0, 28.5, 0); dome.scale.y = 0.55; K.scene.add(dome);
      for (const s of [-1, 1]) { const h = shell(K, new THREE.SphereGeometry(13, 24, 10, 0, Math.PI, 0, Math.PI / 2), '#C4A66A', 0, 18, s * 15, { metalness: 0.2, roughness: 0.5 }); h.rotation.y = s > 0 ? 0 : Math.PI; }
      const rm = new THREE.MeshStandardMaterial({ map: roundel(), transparent: true, roughness: 0.5 });
      for (const [x, z] of [[-11.6, -14], [11.6, -14], [-11.6, 14], [11.6, 14]]) { const r = plane(K, 7, 7, rm, x * 1.3, 15.5, z, 0, x < 0 ? Math.PI / 2 : -Math.PI / 2); r.position.x = x < 0 ? -22.8 : 22.8; }
      plane(K, 7, 7, rm, -8, 15.5, -28.8, 0, 0); plane(K, 7, 7, rm, 8, 15.5, -28.8, 0, 0);
      const mih = K.box(3.6, 6, 1, '#D7C9A6', 3.2, 3, -28.4); mih.rotation.y = 0.12; K.box(2.2, 4.4, 0.4, '#5A4A35', 3.2, 2.4, -27.9).rotation.y = 0.12;
      const mb = K.box(1.4, 7, 6, '#E8E2D6', 8.5, 3.5, -25); mb.rotation.y = 0.12; K.cone(0.9, 2.2, 4, '#C9A24A', 8.5, 8.1, -25.5);
      const lights = []; [[0, 0, 10], [0, -16, 6], [0, 16, 6]].forEach(([x, z, r]) => {
        K.put(new THREE.TorusGeometry(r, 0.07, 6, 48), '#3A3026', x, 4.2, z).rotation.x = Math.PI / 2;
        for (let i = 0; i < r * 5; i++) { const a = i / (r * 5) * Math.PI * 2; lights.push([x + Math.cos(a) * r, 4.35, z + Math.sin(a) * r]); }
        for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; const c = K.cyl(0.015, 0.015, 22, 4, '#2A241D', x + Math.cos(a) * r * 0.98, 15.3, z + Math.sin(a) * r * 0.98); }
        lamp(K, x, 4.6, z, '#FFD7A0', 80, 30); });
      const lm = glowMat('#FFE3B0', 2.2), li = new THREE.InstancedMesh(new THREE.SphereGeometry(0.09, 6, 4), lm, lights.length); lights.forEach((p, i) => { d.position.set(...p); d.rotation.set(0, 0, 0); d.updateMatrix(); li.setMatrixAt(i, d.matrix); }); K.scene.add(li);
      lamp(K, 0, 26, 0, '#FFF2D8', 260, 80); lamp(K, 0, 10, 20, '#FFE7C2', 200, 50); lamp(K, 0, 10, -20, '#FFE7C2', 200, 50);
      return { light: 1.5, amb: 0.6, spots: [{ n: 'Entrance', eye: [0, 1.7, 26], look: [0, 12, -6] }, { n: 'Under the dome', eye: [0, 1.7, 9], look: [0, 28, -2] }, { n: 'Upper gallery', eye: [17, 11.4, 14], look: [-4, 9, -8] }],
        hot: [[0, 34, 0], [-22.8, 15.5, -14], [3.2, 3.5, -27.9]] };
    } },

  gbg: { label: 'Inside the throne hall', facts: [
      ['The sun, the moon and five peaks', 'Behind the throne stands Irworobongdo, a painted screen of the sun, the moon and five peaks that stood for the king’s rule over heaven and earth.'],
      ['Dragons on the ceiling', 'Look up: two golden dragons, each with seven claws, coil across the coffered ceiling above the throne.'],
      ['The heart of the court', 'Here Joseon kings were crowned, received officials and greeted foreign envoys, with ranks of ministers lined up outside in the courtyard.']],
    build(K) {
      const wood = '#7A3B2A', red = '#9E2F27';
      shell(K, new THREE.BoxGeometry(34, 14, 20), wood, 0, 7, 0);
      const fl = new THREE.Mesh(new THREE.PlaneGeometry(33, 19), new THREE.MeshStandardMaterial({ map: blocks('#4A4540', '#2E2A27', 4, 3), roughness: 0.9 })); fl.rotation.x = -Math.PI / 2; fl.position.y = 0.02; K.scene.add(fl);
      const paper = glowMat('#F3E2BC', 0.9); for (let x = -14; x <= 14; x += 4) { plane(K, 3.4, 6, paper, x, 3.4, 9.9, 0, Math.PI); K.box(0.15, 6, 0.15, wood, x + 1.7, 3.4, 9.8); }
      for (let x = -12.5; x <= 12.5; x += 5) for (const z of [-5, 0, 5]) { K.cyl(0.45, 0.5, 12.2, 12, red, x, 6.1, z, { roughness: 0.6 }); K.box(1.4, 0.8, 1.4, '#2F7A6A', x, 12.2, z); }
      plane(K, 34, 20, new THREE.MeshStandardMaterial({ map: coffer(), roughness: 0.8 }), 0, 13.95, 0, Math.PI / 2);
      K.box(10, 0.6, 7, '#2F7A6A', 0, 13.4, -3.5);
      const gold = K.mat('#D6A63A', { metalness: 0.6, roughness: 0.35, flatShading: false });
      for (const s of [-1, 1]) {   // two coiling golden dragons
        const pts = []; for (let t = 0; t <= 1; t += 0.05) pts.push(new THREE.Vector3(s * (3.5 - t * 7) * 0.9, 13.0 - Math.sin(t * 9) * 0.25, -3.5 + Math.sin(t * Math.PI * 3 + (s > 0 ? 0 : 1.5)) * 2.2));
        const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, 0.28, 8), gold); K.scene.add(tube);
        const hd = new THREE.Mesh(new THREE.ConeGeometry(0.5, 1.2, 6), gold); hd.position.copy(pts[pts.length - 1]); hd.rotation.z = s * Math.PI / 2; K.scene.add(hd);
      }
      for (let i = 0; i < 3; i++) K.box(9 - i * 1.6, 0.4, 5 - i * 0.9, '#5E3A2A', 0, 0.2 + i * 0.4, -6.5 + i * 0.3);
      for (const s of [-1, 1]) K.box(0.12, 0.8, 4, red, s * 3.2, 1.6, -6.2);
      K.box(1.8, 0.6, 1.2, red, 0, 1.6, -7); K.box(1.8, 1.6, 0.2, red, 0, 2.5, -7.55); K.box(2, 0.15, 1.4, '#D6A63A', 0, 1.95, -7, { metalness: 0.5 });
      plane(K, 6.4, 3.75, new THREE.MeshStandardMaterial({ map: sunMoon(), roughness: 0.8 }), 0, 3.6, -8.6);
      K.box(7, 0.5, 4, red, 0, 7.6, -7); for (let x = -3.2; x <= 3.2; x += 0.4) K.box(0.08, 0.6, 0.08, '#D6A63A', x, 7.1, -5.05);
      lamp(K, 0, 6, -3, '#FFDFAE', 90, 26); lamp(K, 0, 9, 6, '#FFF1DA', 60, 26); lamp(K, -9, 6, 4, '#FFDFAE', 40, 20); lamp(K, 9, 6, 4, '#FFDFAE', 40, 20);
      return { spots: [{ n: 'Doorway', eye: [0, 1.7, 8.2], look: [0, 3, -7] }, { n: 'Before the throne', eye: [0, 1.7, -1.5], look: [0, 3.4, -8.6] }, { n: 'Look up', eye: [0, 1.7, 0], look: [0, 13, -3.2] }],
        hot: [[0, 4.5, -8.6], [-2.2, 12.9, -3.5], [0, 2.4, -7]], light: 1.2, amb: 0.4 };
    } },

  t101: { label: 'Up in the observatory', sky: true, facts: [
      ['The 660-tonne damper', 'This steel ball, 5.5 m across, swings against the tower’s sway in typhoons and earthquakes. It hangs between the 87th and 92nd floors.'],
      ['382 m up', 'The indoor observatory on the 89th floor looks out over the whole Taipei basin and the mountains around it.'],
      ['A 37-second ride', 'The express elevators climb from the 5th to the 89th floor in about 37 seconds.']],
    build(K) {
      const fl = new THREE.Mesh(new THREE.RingGeometry(7.4, 28, 8, 1), new THREE.MeshStandardMaterial({ map: tiles('#3A3F47', '#41474F', 12), roughness: 0.5, side: THREE.DoubleSide })); fl.rotation.set(-Math.PI / 2, 0, Math.PI / 8); K.scene.add(fl);
      const ceil = new THREE.Mesh(new THREE.RingGeometry(7.4, 28, 8, 1), K.mat('#2A2E35', { side: THREE.DoubleSide })); ceil.rotation.set(Math.PI / 2, 0, Math.PI / 8); ceil.position.y = 6; K.scene.add(ceil);
      const glass = new THREE.Mesh(new THREE.CylinderGeometry(28, 28, 6, 8, 1, true), new THREE.MeshStandardMaterial({ color: '#9CC8C4', transparent: true, opacity: 0.16, metalness: 0.4, roughness: 0.05, side: THREE.DoubleSide, depthWrite: false })); glass.position.y = 3; glass.rotation.y = Math.PI / 8; K.scene.add(glass);
      for (let i = 0; i < 32; i++) { const a = i / 32 * Math.PI * 2 + Math.PI / 8; K.box(0.18, 6, 0.18, '#5A6068', Math.sin(a) * 27.4, 3, Math.cos(a) * 27.4); }
      const rail = K.put(new THREE.TorusGeometry(7.6, 0.06, 6, 48), '#C8CED4', 0, 1.1, 0, { metalness: 0.7 }); rail.rotation.x = Math.PI / 2;
      for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; K.box(0.06, 1.1, 0.06, '#C8CED4', Math.cos(a) * 7.6, 0.55, Math.sin(a) * 7.6); }
      shell(K, new THREE.CylinderGeometry(7.4, 7.4, 20, 24, 1, true), '#3B3F46', 0, -10.05, 0, { side: THREE.DoubleSide });
      const ball = K.put(new THREE.SphereGeometry(2.75, 40, 24), '#D9A53C', 0, -1.5, 0, { metalness: 0.75, roughness: 0.28, flatShading: false });
      for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; const c = K.cyl(0.06, 0.06, 14, 6, '#9AA3AD', Math.cos(a) * 2.2, 5.5, Math.sin(a) * 2.2, { metalness: 0.8 }); }
      for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; const p = K.cyl(0.18, 0.18, 4.4, 8, '#8A929B', Math.cos(a) * 4.4, -4.2, Math.sin(a) * 4.4, { metalness: 0.6 }); p.rotation.set(Math.sin(a) * 0.9, 0, -Math.cos(a) * 0.9); }
      for (const s of [-1, 1]) { K.box(3, 3, 0.3, '#B9975A', -20.5, 1.5, s * 2, { metalness: 0.7, roughness: 0.3 }).rotation.y = Math.PI / 2; }
      K.box(0.6, 3.6, 9, '#2A2E35', -21.2, 1.8, 0);
      const city = K.mat('#7C8794'); K.glow.push([city, '#FFD58A']); const list = [];
      for (let i = 0; i < 900; i++) { const a = K.rnd() * Math.PI * 2, r = 60 + Math.pow(K.rnd(), 0.7) * 1100, h = 6 + K.rnd() * 60; list.push([Math.cos(a) * r, -382 + h / 2, Math.sin(a) * r, K.rnd() * 3, 1]); }
      const g = new THREE.BoxGeometry(18, 1, 18); const im = new THREE.InstancedMesh(g, city, list.length); const o = new THREE.Object3D();
      list.forEach((p, i) => { const h = 6 + (i * 37 % 60); o.position.set(p[0], -382 + h / 2, p[2]); o.rotation.set(0, p[3], 0); o.scale.set(1, h, 1); o.updateMatrix(); im.setMatrixAt(i, o.matrix); }); K.scene.add(im);
      const gr = new THREE.Mesh(new THREE.CircleGeometry(2600, 48), K.mat('#55616B')); gr.rotation.x = -Math.PI / 2; gr.position.y = -382; K.scene.add(gr);
      for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2, r = 1500 + K.rnd() * 500; { const hl = K.ball(300 + K.rnd() * 200, '#6F8A97', Math.cos(a) * r, -382, Math.sin(a) * r, undefined, 1); hl.scale.y = 0.55; } }
      lamp(K, 0, 5.5, 14, '#FFFFFF', 80, 40); lamp(K, 0, 4, 0, '#FFE2A8', 60, 14); lamp(K, -16, 4, 0, '#FFFFFF', 60, 20); K.scene.add(new THREE.AmbientLight('#FFFFFF', 0.5));
      return { sky: true, spots: [{ n: 'The damper', eye: [0, 1.7, 9.2], look: [0, -1.5, 0] }, { n: 'City view', eye: [0, 1.7, -24], look: [0, -70, -320] }, { n: 'Elevators', eye: [-12, 1.7, 3], look: [-21, 1.6, 0] }],
        hot: [[0, 1.4, 0], [0, -200, -600], [-20.5, 3.3, 0]] };
    } },

  giza: { label: 'Inside the Great Pyramid', facts: [
      ['The Grand Gallery', 'This sloping passage is about 47 m long and 8.6 m high. Its walls step inward as they rise, a design called a corbelled vault.'],
      ['Granite from Aswan', 'The King’s Chamber is lined entirely with red granite, brought about 800 km down the Nile from Aswan.'],
      ['An empty sarcophagus', 'The granite sarcophagus was already empty when explorers reached it. It is wider than the passages, so it must have been placed while the pyramid was built.']],
    build(K) {
      const lime = new THREE.MeshStandardMaterial({ map: blocks('#C9B48C', '#9E8A66', 6, 2), roughness: 0.95, side: THREE.DoubleSide });
      const G = new THREE.Group(); G.rotation.x = 0.454; K.scene.add(G);   // 26 degrees up toward -z
      const L = 46; const add = (geo, m, x, y, z) => { const me = new THREE.Mesh(geo, m); me.position.set(x, y, z); me.receiveShadow = true; G.add(me); return me; };
      add(new THREE.BoxGeometry(2.1, 0.2, L), K.mat('#B8A37C'), 0, 0, -L / 2);
      for (let c = 0; c < 7; c++) for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.4, 1.23, L), lime, s * (1.25 - c * 0.075 + 0.2), 0.62 + c * 1.23, -L / 2);
      add(new THREE.BoxGeometry(1.3, 0.3, L), lime, 0, 8.7, -L / 2);
      const wood = K.mat('#7A5A3A'); for (let z = 0; z < L; z += 0.6) add(new THREE.BoxGeometry(1.1, 0.06, 0.12), wood, 0, 0.14, -z);
      for (const s of [-1, 1]) { add(new THREE.BoxGeometry(0.05, 0.05, L), K.mat('#B9B2A6', { metalness: 0.6 }), s * 0.7, 1.05, -L / 2); for (let z = 0; z < L; z += 3) add(new THREE.BoxGeometry(0.05, 1, 0.05), K.mat('#B9B2A6'), s * 0.7, 0.55, -z); }
      const strip = glowMat('#FFD08A', 1.6); for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.06, 0.06, L), strip, s * 1.0, 1.9, -L / 2);
      const top = new THREE.Vector3(0, Math.sin(0.454) * L, -Math.cos(0.454) * L);
      for (let i = 1; i < 6; i++) lamp(K, 0, Math.sin(0.454) * L * i / 6 + 2.5, -Math.cos(0.454) * L * i / 6, '#FFC98A', 14, 12);
      const gran = new THREE.MeshStandardMaterial({ map: blocks('#8E4A3E', '#5E2E26', 3, 2), roughness: 0.7, side: THREE.BackSide });
      const C = new THREE.Vector3(0, top.y + 2.9, top.z - 5.2);
      const room = new THREE.Mesh(new THREE.BoxGeometry(10.5, 5.8, 5.2), gran); room.position.copy(C); K.scene.add(room);
      K.box(2.1, 2.2, 4, '#B8A37C', 0, top.y + 1.1, top.z - 1.4);                               // short passage
      const sx = 3.4; K.box(2.3, 1.05, 1.0, '#7A3E34', sx, top.y + 0.52, C.z); K.box(2.0, 0.08, 0.7, '#2B1A16', sx, top.y + 1.06, C.z);
      lamp(K, 0, C.y + 2.2, C.z, '#FFC27A', 30, 18); lamp(K, sx, top.y + 2.4, C.z + 1.5, '#FFD29A', 12, 8);
      return { spots: [{ n: 'Grand Gallery', eye: [0, 1.8, 0.5], look: [0, 18, -36] }, { n: 'King’s Chamber', eye: [-3.2, top.y + 1.7, C.z + 1.6], look: [sx, top.y + 0.6, C.z] }, { n: 'Look back down', eye: [0, top.y + 1.6, top.z + 2], look: [0, 0, 0] }],
        hot: [[0.9, Math.sin(0.454) * 16 + 6, -Math.cos(0.454) * 16], [-5.2, C.y + 1, C.z], [sx, top.y + 1.3, C.z]], light: 0.9, amb: 0.3 };
    } },
  boro: { label: 'On the galleries and summit', sky: true, facts: [
      ['Stories in stone', 'The galleries are lined with 2,672 carved relief panels. Walking clockwise, pilgrims read the life of the Buddha and moral tales, panel by panel.'],
      ['A Buddha in every niche', 'Seated Buddhas look out from niches along the balustrades. Their hand gestures change with the direction they face.'],
      ['Guardians at the gates', 'Each stairway passes under a gateway crowned with a kala, a fierce protective face that guards the way up.'],
      ['Hidden in the stupas', 'Each latticed stupa on the round terraces holds a seated Buddha. Two have been left open, so you can see the statue inside.'],
      ['Sunrise over Merapi', 'From the summit at dawn, mist fills the valley and Mount Merapi rises on the horizon. Visits to the upper terraces are limited, so book ahead.']],
    build(K) {
      const S = '#7D786F', stone = new THREE.MeshStandardMaterial({ map: blocks('#837D73', '#5E5950', 6, 2), roughness: 0.95 });
      const relief = new THREE.MeshStandardMaterial({ roughness: 0.95, map: tex(512, 256, (g, w, h) => {   // carved narrative panels
        g.fillStyle = '#7A746A'; g.fillRect(0, 0, w, h);
        for (let k = 0; k < 2600; k++) { g.fillStyle = k % 2 ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.05)'; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
        g.fillStyle = '#5E594F'; g.fillRect(0, 0, w, 14); g.fillRect(0, h - 14, w, 14); for (let x = 0; x < w; x += 128) g.fillRect(x, 0, 8, h);
        for (let p = 0; p < 4; p++) { const x0 = p * 128 + 14;
          for (let f = 0; f < 3; f++) { const x = x0 + 18 + f * 32 + (p % 2) * 6, y = 150; g.fillStyle = '#6A645A'; g.beginPath(); g.arc(x, y - 70, 9, 0, 7); g.fill(); g.fillRect(x - 9, y - 60, 18, 46); g.fillRect(x - 12, y - 14, 9, 40); g.fillRect(x + 3, y - 14, 9, 40);
            g.fillStyle = '#8E887D'; g.beginPath(); g.arc(x - 2, y - 72, 4, 0, 7); g.fill(); g.fillRect(x - 7, y - 58, 5, 40); }
          g.fillStyle = '#655F55'; g.beginPath(); g.arc(x0 + 100, 70, 22, 0, 7); g.fill(); g.fillRect(x0 + 97, 70, 6, 120);   // a tree
          if (p % 2) { g.fillStyle = '#6A645A'; g.beginPath(); g.moveTo(x0 + 4, 205); g.lineTo(x0 + 110, 205); g.lineTo(x0 + 96, 225); g.lineTo(x0 + 18, 225); g.fill(); } }
      }, [5, 1]) });
      const ground = new THREE.Mesh(new THREE.PlaneGeometry(40, 60), new THREE.MeshStandardMaterial({ map: blocks('#8A8478', '#6A655C', 12, 18), roughness: 0.95 })); ground.rotation.x = -Math.PI / 2; ground.position.set(0, 0, -20); K.scene.add(ground);
      // the gallery: main wall on the left, balustrade on the right, running away from you
      const L = 44;
      const wall = new THREE.Mesh(new THREE.BoxGeometry(0.8, 4.2, L), [relief, stone, stone, stone, stone, stone]); wall.position.set(-1.6, 2.1, -L / 2 + 4); K.scene.add(wall);
      const bal = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.7, L), [stone, relief, stone, stone, stone, stone]); bal.position.set(1.6, 0.85, -L / 2 + 4); K.scene.add(bal);
      K.box(1.2, 0.3, L, '#6F6A61', -1.6, 4.35, -L / 2 + 4); K.box(1, 0.25, L, '#6F6A61', 1.6, 1.82, -L / 2 + 4);
      // Buddha (seated, meditation pose) built from simple shapes
      const buddha = (x, y, z, s = 1, ry = 0, c = '#6E695F') => {
        const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; g.scale.setScalar(s); K.scene.add(g);
        const m = K.mat(c, { flatShading: false }); const add = (geo, px, py, pz, rx = 0, rz = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(px, py, pz); o.rotation.set(rx, 0, rz); g.add(o); return o; };
        add(new THREE.CylinderGeometry(0.5, 0.55, 0.18, 16), 0, 0.09, 0);                     // lotus base
        add(new THREE.CapsuleGeometry(0.16, 0.7, 4, 10), 0, 0.3, 0.12, 0, Math.PI / 2);       // crossed legs
        add(new THREE.CylinderGeometry(0.2, 0.28, 0.6, 12), 0, 0.68, 0);                       // body
        for (const sd of [-1, 1]) { const a = add(new THREE.CapsuleGeometry(0.07, 0.4, 4, 8), sd * 0.26, 0.6, 0.06, 0.5, sd * 0.2); }
        add(new THREE.SphereGeometry(0.1, 10, 8), 0, 0.42, 0.24);                              // hands in the lap
        add(new THREE.SphereGeometry(0.17, 14, 12), 0, 1.12, 0);                                // head
        add(new THREE.SphereGeometry(0.1, 10, 8), 0, 1.3, 0);                                   // ushnisha
        for (const sd of [-1, 1]) add(new THREE.BoxGeometry(0.04, 0.18, 0.06), sd * 0.17, 1.08, 0);   // long ears
        return g;
      };
      // niches with Buddhas on top of the balustrade, and little stupa finials between them
      for (let z = 2; z > -L + 6; z -= 4) {
        K.box(0.9, 1.3, 0.9, S, 1.6, 2.6, z); K.box(0.6, 1, 0.3, '#3E3A34', 1.6, 2.5, z - 0.38);
        buddha(1.6, 1.98, z - 0.15, 0.55, Math.PI); K.cone(0.55, 0.9, 8, S, 1.6, 3.7, z);
        K.lathe([[0, 0], [0.25, 0], [0.28, 0.2], [0.18, 0.4], [0.05, 0.5], [0, 0.75]], 8, S, 1.6, 1.95, z - 2);
      }
      // a kala gateway over the gallery
      const gz = -14; for (const sd of [-1, 1]) K.box(0.9, 4, 1.2, S, sd * 1.25, 2, gz);
      K.box(3.4, 1.3, 1.2, S, 0, 4.6, gz); K.box(1.4, 1.1, 0.4, '#6A645A', 0, 4.6, gz + 0.7);
      for (const sd of [-1, 1]) { K.ball(0.18, '#3A362F', sd * 0.35, 4.85, gz + 0.92, undefined, 1); K.box(0.14, 0.22, 0.1, '#B9B2A4', sd * 0.22, 4.25, gz + 0.92); }
      K.cone(1.2, 1.6, 8, S, 0, 6, gz);
      // the summit, reached by the "Top terrace" spot: round terraces, latticed stupas, the open one with its Buddha, the great stupa
      const T0 = new THREE.Vector3(80, 12, 0);
      const terr = new THREE.Mesh(new THREE.CylinderGeometry(16, 17, 1, 48), stone); terr.position.set(T0.x, T0.y - 0.5, T0.z); K.scene.add(terr);
      const latt = new THREE.MeshStandardMaterial({ roughness: 0.9, alphaTest: 0.5, side: THREE.DoubleSide, map: tex(256, 256, (g, w) => {
        g.fillStyle = '#857F74'; g.fillRect(0, 0, w, w); g.globalCompositeOperation = 'destination-out';
        for (let y = 0; y < w; y += 32) for (let x = 0; x < w; x += 32) { const o = (y / 32) % 2 ? 16 : 0; g.beginPath(); g.moveTo(x + o + 16, y + 5); g.lineTo(x + o + 27, y + 16); g.lineTo(x + o + 16, y + 27); g.lineTo(x + o + 5, y + 16); g.closePath(); g.fill(); }
      }, [4, 2]) });
      const bell = [[0, 0], [1.5, 0], [1.6, 0.8], [1.45, 2], [0.9, 2.8], [0.3, 3.1], [0, 3.15]].map(p => new THREE.Vector2(p[0], p[1]));
      for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, x = T0.x + Math.cos(a) * 12, z = T0.z + Math.sin(a) * 12, open = i === 0;
        const st = new THREE.Mesh(new THREE.LatheGeometry(open ? [[0, 0], [1.5, 0], [1.6, 0.8], [1.52, 1.05]].map(p => new THREE.Vector2(p[0], p[1])) : bell, 18), latt); st.position.set(x, T0.y, z); K.scene.add(st);
        if (!open) { K.cyl(0.18, 0.3, 1.4, 6, S, x, T0.y + 3.8, z); }
        buddha(x, T0.y + 0.05, z, 1.35, -a - Math.PI / 2, open ? '#A39B8C' : '#8E877B');
      }
      const big = K.lathe([[0, 0], [7, 0], [7.4, 3], [6.6, 7], [3.8, 10], [1, 11], [0.7, 14], [0, 15.5]], 32, S, T0.x, T0.y, T0.z); big.material = stone;
      // the view: jungle and Mount Merapi far below and beyond
      const far = new THREE.Mesh(new THREE.CircleGeometry(1800, 48), K.mat('#4E7A3A')); far.rotation.x = -Math.PI / 2; far.position.y = -24; K.scene.add(far);
      const pts = []; for (let i = 0; i < 500; i++) { const a = Math.random() * Math.PI * 2, r = 60 + Math.random() * 600; pts.push([Math.cos(a) * r + T0.x, -24 + 4, Math.sin(a) * r]); }
      K.instanced(new THREE.IcosahedronGeometry(5, 0), '#3F6E2E', pts);
      K.cone(420, 340, 12, '#5D6D7E', T0.x - 700, 146, -1300); const smoke = K.mat('#E3E6EA', { transparent: true, opacity: 0.5 }); for (let k = 0; k < 5; k++) K.put(new THREE.IcosahedronGeometry(40 + k * 14, 1), smoke, T0.x - 700 + k * 40, 330 + k * 40, -1300);
      lamp(K, 0, 3.6, -6, '#FFE7C2', 8, 18); lamp(K, 0, 3.6, -24, '#FFE7C2', 8, 18); K.scene.add(new THREE.AmbientLight('#FFFFFF', 0.4));
      const o = Math.PI;
      return { sky: true, light: 1.1, amb: 0.4,
        spots: [{ n: 'Gallery', eye: [0, 1.65, 5], look: [0, 1.8, -30] }, { n: 'Relief panels', eye: [0.7, 1.65, -6], look: [-1.2, 2, -8] }, { n: 'Kala gate', eye: [0, 1.65, -9], look: [0, 4.6, gz] }, { n: 'Top terrace', eye: [T0.x + 8.2, T0.y + 2.6, T0.z + 1.6], look: [T0.x + 12, T0.y + 1.1, T0.z] }, { n: 'The view', eye: [T0.x - 13, T0.y + 1.7, T0.z - 4], look: [T0.x - 700, 120, -1300] }],
        hot: [[-1.2, 2.4, -8], [1.6, 2.6, -6.4], [0, 4.6, gz + 0.9], [T0.x + 12, T0.y + 2, T0.z], [T0.x - 700, 300, -1300]] };
    } },
};
