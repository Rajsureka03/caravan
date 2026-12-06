// Usage: node optimize.mjs in.glb out.glb [targetTriangles] [textureSize]
import fs from 'fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, KHRDracoMeshCompression, KHRMaterialsUnlit } from '@gltf-transform/extensions';
import { weld, simplify, dedup, prune, textureCompress, join, flatten } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import draco3d from 'draco3dgltf';
import sharp from 'sharp';
const [inp, out, T = '180000', S = '2048', mode = '', E = '0.001'] = process.argv.slice(2);   // mode 'unlit': photo scans show their baked-in light
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'draco3d.encoder': await draco3d.createEncoderModule(), 'draco3d.decoder': await draco3d.createDecoderModule() });
const doc = await io.read(inp); const r = doc.getRoot();
const count = () => { let t = 0; r.listMeshes().forEach(m => m.listPrimitives().forEach(p => { const i = p.getIndices(); t += (i ? i.getCount() : p.getAttribute('POSITION').getCount()) / 3; })); return t; };
const t0 = count(); await MeshoptSimplifier.ready;
await doc.transform(dedup(), flatten(), join(), weld(), simplify({ simplifier: MeshoptSimplifier, ratio: Math.min(1, +T / t0), error: +E }), prune(),
  textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [+S, +S], quality: 82 }));
r.listExtensionsUsed().filter(e => e.extensionName === 'KHR_draco_mesh_compression').forEach(e => e.dispose());
doc.createExtension(KHRDracoMeshCompression).setRequired(true).setEncoderOptions({ method: KHRDracoMeshCompression.EncoderMethod.EDGEBREAKER, encodeSpeed: 5, decodeSpeed: 5 });
if (mode.startsWith('stone')) { r.listMaterials().forEach(m => { if (!m.getBaseColorTexture()) m.setBaseColorFactor([0.84, 0.84, 0.8, 1]).setRoughnessFactor(0.85).setMetallicFactor(0); }); }   // untextured sculpts: soapstone grey
if (mode === 'unlit') { const ul = doc.createExtension(KHRMaterialsUnlit); const u = ul.createUnlit(); r.listMaterials().forEach(m => m.setExtension('KHR_materials_unlit', u)); }
const buf = await io.writeBinary(doc); fs.writeFileSync(out, buf);
console.log('triangles', t0, '->', count(), '| size', (fs.statSync(inp).size / 1e6).toFixed(1), 'MB ->', (buf.length / 1e6).toFixed(2), 'MB');
