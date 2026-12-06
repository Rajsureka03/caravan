import fs from 'fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { weld, dedup, join, flatten, prune } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import draco3d from 'draco3dgltf';
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'draco3d.decoder': await draco3d.createDecoderModule(), 'draco3d.encoder': await draco3d.createEncoderModule() });
const doc = await io.read(process.argv[2]); const r = doc.getRoot();
await doc.transform(dedup(), flatten(), join(), weld(), prune());
const prims = r.listMeshes().flatMap(m => m.listPrimitives()); console.log('prims after join', prims.length);
await MeshoptSimplifier.ready;
const target = +process.argv[4];
let total = prims.reduce((t, p) => t + p.getIndices().getCount() / 3, 0);
for (const p of prims) {
  const pos = p.getAttribute('POSITION').getArray(), idx = p.getIndices().getArray();
  const want = Math.floor(idx.length * target / total / 3) * 3;
  // sloppy simplification ignores UV seams (photo scans have thousands); fine at viewing distance
  const [out] = MeshoptSimplifier.simplifySloppy(new Uint32Array(idx), new Float32Array(pos), 3, null, want, 1);
  p.getIndices().setArray(new Uint32Array(out));
}
await doc.transform(prune());
fs.writeFileSync(process.argv[3], await io.writeBinary(doc));
console.log('tris', total, '->', prims.reduce((t, p) => t + p.getIndices().getCount() / 3, 0));
