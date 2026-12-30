# 검사 도우미: 사진 같은 화면(assets/ 의 그림과 모델)과 코드로 그린 예전 화면을 같은 방법으로 다룬다.
# 그림을 못 받은 기기(인터넷 없이 처음 여는 경우)는 예전 화면으로 달리므로 두 길을 모두 검사한다.
# 환경변수 OLDGFX=1 로 돌리면 그림을 하나도 못 받은 것으로 한다
import os
OLD = bool(os.environ.get('OLDGFX'))
JS = """window.RM = {
  // 라이더 하나를 지금 그리고 있는 덩이들(꼭 하나여야 한다): 새 모델 mn, 예전 봇 fm[], 예전 나 wm
  of: o => o ? [o.mn, ...(o.fm || []), o.wm].filter(W => W && W.mesh.parent && W.mesh.visible) : [],
  isNew: W => !!(W && W.mesh.userData.man),
  // 지금 자세에서 가장 낮은 곳과 높은 곳(모델 좌표, m)
  span(o) { const W = this.of(o)[0]; let lo = 9, hi = -9; const put = y => { if (y < lo) lo = y; if (y > hi) hi = y; };
    if (this.isNew(W)) { const g = W.mesh.geometry.attributes, P = g.position.array, I = g.aBi.array, B = g.aBw.array, M = W.U.uB.value, q = 1.7 / 32767; for (let i = 0; i < g.position.count; i++) { let y = 0; for (let k = 0; k < 4; k++) { const w = B[i * 4 + k] / 255; if (!w) continue; const m = I[i * 4 + k] * 12 + 4; y += w * (M[m] * P[i * 4] * q + M[m + 1] * P[i * 4 + 1] * q + M[m + 2] * P[i * 4 + 2] * q + M[m + 3]); } put(y); } }
    else if (W === o.wm) { const b = new THREE.Box3().setFromObject(o.obj.group, true); put(b.min.y); put(b.max.y); }
    else { const p = W.mesh.geometry.attributes.position; for (let i = 0; i < p.count; i++) put(p.getY(i)); }
    return [lo, hi]; },
  // 페달이 돌면 바뀌는 수
  turn(o) { const W = this.of(o)[0]; return !W ? -1 : this.isNew(W) ? W.U.uB.value[53] + W.U.uB.value[54] * 7 : W === o.wm ? W.ms.reduce((s, m) => s + m.matrixWorld.elements[5], 0) : W.ps + W.U.uMix.value; },
  tris: o => RM.of(o).reduce((s, W) => s + W.mesh.geometry.index.count / 3, 0)
}; 0"""


async def ready(pg):      # 앱을 연 뒤(새로고침할 때마다) 한 번 부른다
    await pg.evaluate(JS)
    if OLD: await pg.evaluate("T3Photo.get = () => Promise.resolve(null); 0")
