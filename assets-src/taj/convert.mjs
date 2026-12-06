import fs from 'fs';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';
import { BufferAttribute } from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Document, NodeIO } from '@gltf-transform/core';
import { KHRDracoMeshCompression } from '@gltf-transform/extensions';
import { weld, simplify, prune, dedup } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import draco3d from 'draco3dgltf';
const TARGET = +(process.argv[2] || 120000);
const buf = fs.readFileSync('source/e3ddd63c065b4964815f76a2aabebcfb.stl');
let g = new STLLoader().parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
g.rotateX(-Math.PI / 2);                       // STL is Z-up; glTF is Y-up
{ // Nov 29, 2026: cut away the raised "Sketchfab" logo lettering on the front of the plinth (allowed: CC BY permits changes)
  g.computeBoundingBox(); const b = g.boundingBox, k = 120 / Math.max(b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z);
  const cx = (b.min.x + b.max.x) / 2, cz = (b.min.z + b.max.z) / 2, y0 = b.min.y, P = g.attributes.position.array, keep = [];
  let cut = 0;
  // the plinth floor height in that area: the most common flat-triangle height
  const hist = {}; for (let t = 0; t < P.length; t += 9) { const x = ((P[t] + P[t + 3] + P[t + 6]) / 3 - cx) * k, z = ((P[t + 2] + P[t + 5] + P[t + 8]) / 3 - cz) * k; if (x > -30 && x < 32 && z > 36.5 && z < 50) { const ys = [P[t + 1], P[t + 4], P[t + 7]].map(v => (v - y0) * k); if (Math.max(...ys) - Math.min(...ys) < 0.01) { const h = ys[0].toFixed(2); hist[h] = (hist[h] || 0) + 1; } } }
  const FLOOR = 6.76;   // measured: the marble floor; the letters run from 6.21 (sunk into it) up to 7.86 console.log('plinth floor', FLOOR, 'top heights', Object.entries(hist).sort((p, q) => q[1] - p[1]).slice(0, 4));
  for (let t = 0; t < P.length; t += 9) {
    const x = ((P[t] + P[t + 3] + P[t + 6]) / 3 - cx) * k, z = ((P[t + 2] + P[t + 5] + P[t + 8]) / 3 - cz) * k;
    const yMax = (Math.max(P[t + 1], P[t + 4], P[t + 7]) - y0) * k, yMin = (Math.min(P[t + 1], P[t + 4], P[t + 7]) - y0) * k;
    if (x > -30 && x < 32 && z > 36.5 && z < 50 && yMax > FLOOR + 0.04 && yMin < 9.5) { cut++; continue; }   // anything rising above the plinth floor   // logo box, in viewer units, above the plinth floor
    for (let i = 0; i < 9; i++) keep.push(P[t + i]);
  }
  g.setAttribute('position', new BufferAttribute(new Float32Array(keep), 3));
  console.log('logo triangles removed', cut);
}
g.deleteAttribute('normal'); g = mergeVertices(g, 1e-4); g.computeVertexNormals();
const doc = new Document(), bufr = doc.createBuffer();
const pos = doc.createAccessor().setType('VEC3').setArray(new Float32Array(g.attributes.position.array)).setBuffer(bufr);
const nor = doc.createAccessor().setType('VEC3').setArray(new Float32Array(g.attributes.normal.array)).setBuffer(bufr);
const idx = doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(g.index.array)).setBuffer(bufr);
const mat = doc.createMaterial('Makrana marble').setBaseColorFactor([0.93, 0.91, 0.87, 1]).setRoughnessFactor(0.42).setMetallicFactor(0);
const prim = doc.createPrimitive().setAttribute('POSITION', pos).setAttribute('NORMAL', nor).setIndices(idx).setMaterial(mat);
const mesh = doc.createMesh('TajMahal').addPrimitive(prim);
const scene = doc.createScene('Scene').addChild(doc.createNode('TajMahal').setMesh(mesh));
doc.getRoot().setDefaultScene(scene);
doc.getRoot().getAsset().copyright = '"Taj Mahal" by Meshick (sketchfab.com/meshick), CC BY 4.0. Converted, simplified and compressed for Caravan.';
await MeshoptSimplifier.ready;
const tris0 = idx.getCount() / 3;
await doc.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio: Math.min(1, TARGET / tris0), error: 0.002 }), dedup(), prune());
const tris1 = prim.getIndices().getCount() / 3;
doc.createExtension(KHRDracoMeshCompression).setRequired(true).setEncoderOptions({ method: KHRDracoMeshCompression.EncoderMethod.EDGEBREAKER, encodeSpeed: 5, decodeSpeed: 5 });
const io = new NodeIO().registerExtensions([KHRDracoMeshCompression]).registerDependencies({ 'draco3d.encoder': await draco3d.createEncoderModule(), 'draco3d.decoder': await draco3d.createDecoderModule() });
const out = await io.writeBinary(doc);
fs.writeFileSync('taj.glb', out);
console.log('triangles', tris0, '->', tris1, 'size', (out.length / 1e6).toFixed(2), 'MB');
