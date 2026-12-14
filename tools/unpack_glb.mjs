// 把游戏里压缩过的 glb（meshopt + webp）解成 Blender 能直接读的：node tools/unpack_glb.mjs <输入> <输出>
import { createRequire } from 'node:module';
const require = createRequire(new URL('./node_tools/package.json', import.meta.url));
const { NodeIO } = require('@gltf-transform/core');
const { ALL_EXTENSIONS } = require('@gltf-transform/extensions');
const { textureCompress } = require('@gltf-transform/functions');
const { MeshoptDecoder } = require('meshoptimizer');
const sharp = require('sharp');
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const [, , input, output] = process.argv;
const doc = await io.read(input);
for (const e of doc.getRoot().listExtensionsUsed()) if (/meshopt|webp/i.test(e.extensionName)) e.dispose();
await doc.transform(textureCompress({ encoder: sharp, targetFormat: 'png', resize: [512, 512] }));
await io.write(output, doc);
