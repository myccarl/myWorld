// 压缩 glb（D12）：贴图转 WebP，几何体用 meshopt 压缩（不做量化，游戏的合并逻辑需要浮点顶点）。
//   node tools/compress_glb.mjs <输入.glb> <输出.glb> [颜色质量=82] [法线质量=90] [--hand-take]
// 运行环境：tools/node_tools 里装好的 gltf-transform（开发用，不进游戏）。游戏端用 three 的 MeshoptDecoder 解压。

import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(path.join(here, 'node_tools', 'package.json'));
const { NodeIO } = require('@gltf-transform/core');
const { ALL_EXTENSIONS, EXTMeshoptCompression } = require('@gltf-transform/extensions');
const { textureCompress, reorder, dedup, prune, resample, weld } = require('@gltf-transform/functions');
const { MeshoptEncoder, MeshoptDecoder } = require('meshoptimizer');
const sharp = require('sharp');

const handTake = process.argv.includes('--hand-take');
const [input, output, colorQ = '82', normalQ = '90'] = process.argv.slice(2).filter(arg=>arg!=='--hand-take');
if (!input || !output) { console.error('用法：node tools/compress_glb.mjs 输入.glb 输出.glb [颜色质量] [法线质量]'); process.exit(1); }

await MeshoptEncoder.ready;
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(input);

// 仅用于 author_hands 导出的独立特写。人物骨架会被游戏里同一套骨架替换。
// 先去掉重复静止轨道，再用插值误差挑选保留帧，送纸、落键等短动作仍按 30 fps 采样。
if (handTake) {
  for (const anim of doc.getRoot().listAnimations()) {
    for (const channel of anim.listChannels()) {
      const node = channel.getTargetNode(), sampler = channel.getSampler();
      const prop = channel.getTargetPath();
      const base = {translation: node.getTranslation(), rotation: node.getRotation(), scale: node.getScale()}[prop];
      const values = sampler.getOutput().getArray();
      if (base && values.every((v,i) => Math.abs(v-base[i%base.length]) < 0.000004)) {
        channel.dispose();
        anim.removeSampler(sampler);
        sampler.dispose();
      }
    }
  }
  await doc.transform(resample({tolerance: 0.00005, cleanup: false}));
  for (const anim of doc.getRoot().listAnimations()) {
    for (const channel of anim.listChannels()) {
      if (channel.getTargetPath() !== 'rotation') continue;
      const output = channel.getSampler().getOutput();
      output.setArray(Int16Array.from(output.getArray(), v => Math.round(Math.max(-1, Math.min(1, v))*32767)));
      output.setNormalized(true);
    }
  }
  // 浮点坐标仍用米，顶点最多挪 0.016 毫米。共面重复顶点可焊接，保留法线、UV 接缝。
  for (const mesh of doc.getRoot().listMeshes()) for (const prim of mesh.listPrimitives()) {
    for (const [semantic, grid] of [['POSITION',32768], ['NORMAL',512]]) {
      const data = prim.getAttribute(semantic)?.getArray();
      if (data) for (let i=0; i<data.length; ++i) data[i] = Math.round(data[i]*grid)/grid || 0;
    }
  }
  await doc.transform(weld({cleanup:false}));
}

await doc.transform(
  dedup(),
  // 法线贴图质量高一点（有损压缩的块状瑕疵在法线上最明显）
  textureCompress({ encoder: sharp, targetFormat: 'webp', slots: /^normalTexture$/, quality: Number(normalQ) }),
  textureCompress({ encoder: sharp, targetFormat: 'webp', slots: /^(?!normalTexture$).*/, quality: Number(colorQ) })
);
// sharp 给的贴图数据和后面 meshopt 重排用的内存会撞上（贴图随机坏掉几张）：压完立刻各拷一份独立的
for (const texture of doc.getRoot().listTextures()) {
  const image = texture.getImage();
  if (image) texture.setImage(new Uint8Array(image));
}
await doc.transform(
  reorder({ encoder: MeshoptEncoder, target: 'size' }),
  prune({ keepLeaves: true, keepExtras: true, keepAttributes: true })
);
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
await io.write(output, doc);
console.log('完成：', output);
