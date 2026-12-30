// FBX 를 읽는 공통 부분: three.js 의 FBXLoader 를 화면 없이 돌린다
import fs from 'fs'; import { pathToFileURL } from 'url';
export async function boot(nm) {
  globalThis.self = globalThis; globalThis.window = globalThis;
  globalThis.document = { createElementNS: () => ({ style: {}, addEventListener() {}, removeEventListener() {}, set src(v) {}, get src() { return ''; } }) };
  const T = await import(pathToFileURL(nm + '/three/build/three.module.js').href), { FBXLoader } = await import(pathToFileURL(nm + '/three/examples/jsm/loaders/FBXLoader.js').href);
  const L = new FBXLoader(); const load = f => { const b = fs.readFileSync(f); return L.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), ''); };
  return { T, load };
}
