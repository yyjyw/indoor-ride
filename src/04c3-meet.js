/* ===== 맞은편에서 오는 자전거 (자유 라이드·워크아웃, 고급 3D 에서만) =====
   혼자 또는 두셋이 줄지어 맞은편 차로로 온다. 내리막을 내려오는 사람은 엎드려 빠르게, 오르막을 오르는 사람은 천천히 온다. 가끔 지나가며 한마디씩 건넨다.
   한강 자전거길(hangang)에는 차가 없고 자전거만 다닌다. 다른 길에서는 차와 번갈아 온다(같은 차로에서 차가 자전거를 뚫고 지나가지 않게).
   그리는 방법은 함께 달리는 선수와 같다(구워 둔 페달 자세, T3.bot): 한 사람에 그리기 호출 한 번. 상태는 T3.lv.cyc = [{ on, k 차림 번호, z, lx 옆(m), v, ph, low, say }] */
// 코스 id 나 테마마다: [다음 무리까지 가장 짧은 시간, 가장 긴 시간(초), 한 번에 오는 사람(많아야)]
const T3_MEET = {
  hangang: [5, 14, 3], river: [20, 48, 3], gyeongju: [18, 44, 2], jeju: [22, 55, 3], saemangeum: [26, 60, 3], namsan: [14, 36, 2], bugak: [18, 45, 2], dongbu: [28, 70, 3], jirisan: [30, 75, 2],
  night: [40, 90, 1], hills: [30, 75, 2], alpine: [34, 80, 2], blossom: [20, 50, 2], forest: [24, 60, 2], coast: [22, 55, 3]
};
// 차림 다섯 벌 (04d-kit.js 의 LOOKS 와 같은 꼴, 이름과 등 번호는 없다)
const T3_MEET_LOOKS = [
  { jersey: '#2f6fb0', d: 'plain', c2: '#ffffff', c3: '#ffffff', helmet: '#f4f4f4', bike: '#2b2f38', shorts: '#1b1f27', sock: '#ffffff', skin: '#e6b795', pose: 2, size: [1, 1.07], opt: 2 },
  { jersey: '#f0785a', d: 'yoke', c2: '#fff1e4', c3: '#7a2f22', helmet: '#fff1e4', bike: '#f1f2ee', shorts: '#23262d', sock: '#f0785a', skin: '#edc4a4', hair: '#4a2f22', pose: 0, size: [0.96, 0.93], opt: 1 },
  { jersey: '#343a46', d: 'hoops', c2: '#c9f24a', c3: '#c9f24a', helmet: '#22262c', aero: 1, bike: '#c9f24a', rim: '#23262d', shorts: '#14161b', sock: '#c9f24a', skin: '#d9a27d', pose: 1, size: [1.02, 1], opt: 0 },
  { jersey: '#eef1f4', d: 'sash', c2: '#2b57c4', c3: '#2b57c4', helmet: '#2b57c4', bike: '#1d4fa3', shorts: '#16213a', sock: '#ffffff', skin: '#e2b08e', arm: '#2b57c4', pose: 0, size: [0.99, 0.97], opt: 0 },
  { jersey: '#7d55bd', d: 'fade', c2: '#ff9ec4', c3: '#ffffff', helmet: '#ffffff', bike: '#e9d9f5', shorts: '#2a2140', sock: '#ffffff', skin: '#e9bd9c', leg: '#2a2140', hair: '#201713', pose: 0, size: [0.955, 0.92], opt: 1 }
];
const T3_MEET_SAY = ['화이팅!', '안녕하세요!', '힘내요!', '화이팅!'];
Object.assign(T3, {
  // 차림 하나를 준비한다(모델·저지 그림). 색을 입혀 볼 부품 모델은 하나를 함께 쓰므로 색을 옮기기 바로 전에 칠한다
  meetMan(k, r) {
    const M = this.meetO || (this.meetO = []), K = T3_MEET_LOOKS[k]; let o = M[k]; if (!o) o = M[k] = { kit: K, colors: T3Kit.cols(K), tex: this.manOn ? null : T3Kit.tex(K, this.lite ? 2 : 4), obj: this.manOn ? T3_NOMAN() : this.don1 || (this.don1 = T3Rider.make({ lod: 1 })), key: 'meet' + k };
    if (this.manOn) { o.mL = this.manL(o.mL, 9, r.d == null ? 99 : r.d); return this.man(o, o.mL, 1, this.manPose(o, r, k + 11, 0)); } if (o.obj.no) o.obj = this.don1 || (this.don1 = T3Rider.make({ lod: 1 }));
    if (!o.fm || !o.fm[1]) { o.obj.setColors(o.colors); o.obj.setOpt(K.opt); } return this.bot(o, r, 1, 1);
  },
  // 코스를 준비할 때(「코스 준비 중」 덮개 아래에서) 미리 만들어 두어 달리는 중에 멈칫하지 않게 한다
  meetReset() {
    const S = this.lv, ride = typeof Game !== 'undefined' ? Game.ride : null; S.cyc = []; S.ct = 5 + Math.random() * 8; for (const o of this.meetO || []) if (o) this.botHide(o);
    if (ride && ride.mode !== 'race' && typeof T3Kit !== 'undefined' && typeof T3Rider !== 'undefined') for (let k = 0; k < this.meetN(); k++) this.meetMan(k, { phase: 0, z: 0 }).visible = false;
  },
  meetN() { return this.mobile ? 4 : 5; },
  meetStep(v, dt, camS) {
    const S = this.lv, C = S.cyc || (S.cyc = []), ride = typeof Game !== 'undefined' ? Game.ride : null, me = v.riders[0], pt = this.pt;
    if (this.liveOff || !ride || (ride.mode !== 'free' && ride.mode !== 'workout') || typeof T3Kit === 'undefined' || typeof T3Rider === 'undefined') { for (const c of C) c.on = false; return; }
    let live = 0;
    for (const c of C) {      // up: 그 사람에게 오르막이면 +
      if (!c.on) continue; const up = -this.at(c.z, pt).g, tv = up > 0 ? c.sp / (1 + up * 13) : Math.min(13, c.sp - up * 88); c.v += (tv - c.v) * Math.min(1, dt * 0.5); c.z -= c.v * dt;
      c.low += ((up < -0.03 ? 1 : 0) - c.low) * Math.min(1, dt * 1.5); if (up > -0.04) c.ph += dt * c.cad * (up > 0.03 ? 0.85 : 1); if (c.z < camS - (this.finB ? 170 : 9)) c.on = false; else live++;
    }
    if ((S.ct -= dt) > 0 || ride.done || ride.ini) return;
    const cfg = T3_MEET[this.rt.id] || T3_MEET[this.rt.def.theme] || T3_MEET.hills, max = this.q >= 2 ? 2 : this.meetN(); S.ct = lerp(cfg[0], cfg[1], Math.random());
    if (S.cars.some(c => c.on)) { S.ct = 2; return; }      // 차가 지나간 다음에
    const n = Math.min(cfg[2], 1 + Math.floor(Math.random() * cfg[2]), max - live); if (n < 1) return;
    let z = me.z + (this.P.night ? 230 : 360); for (const c of C) if (c.on && Math.abs(c.z - z) < 14) { S.ct = 2; return; }
    const path = !!this.roadStyle(this.rt).lane, base = path ? -1.75 : -2.5, sp = 5.4 + Math.random() * 2.2, free = []; for (let k = 0; k < this.meetN(); k++) if (!C.some(c => c.on && c.k === k)) free.push(k);
    for (let q = 0; q < n && free.length; q++) {
      const k = free.splice(Math.floor(Math.random() * free.length), 1)[0]; let c = C.find(x => !x.on); if (!c) C.push(c = {});
      Object.assign(c, { on: true, k, z, lx: base - (path && q === 1 ? 0.85 : 0) + (Math.random() - 0.5) * 0.3, sp, v: sp, ph: Math.random() * 6.28, cad: 7.6 + Math.random() * 1.7, low: 0, say: !q && Math.random() < 0.55 ? T3_MEET_SAY[Math.floor(Math.random() * T3_MEET_SAY.length)] : '' }); z += path && !q && n > 1 ? 0.7 : 2.5 + Math.random();
    }
  },
  meetDraw(v) {
    const S = this.lv, me = v.riders[0], pt = this.pt; if (!this.meetO) return; const used = this.meetU || (this.meetU = new Set()); used.clear();
    for (const c of S.cyc || []) {
      if (!c.on) continue; const p = this.at(c.z, pt), X = p.x + Math.cos(p.h) * c.lx - this.ox, Y = p.y + 0.02, Z = p.z + Math.sin(p.h) * c.lx - this.oz, z = T3_MEET_LOOKS[c.k].size, m = this.meetMan(c.k, { phase: c.ph, stand: 0, low: c.low, z: -c.z, d: Math.hypot(X - this.cam.position.x, Z - this.cam.position.z) });
      used.add(c.k); m.position.set(X, Y, Z); m.rotation.set(-Math.atan(p.g), Math.PI - p.h, 0); m.scale.set(z[0] * z[1], z[0], z[0]); c.ly = this.rd.shadowMap.enabled ? 0 : clamp((15 - Math.abs(c.z - me.z)) / 3, 0, 1); this.lay(this.manOn ? this.meetO[c.k].mn : this.meetO[c.k].fm[1], c.ly, X, Y, Z, p.g, p.h);
      const rel = c.z - me.z; if (c.say && rel > 5 && rel < 34) { const q = this.v1.set(X, Y + 1.95, Z).project(this.cam); if (q.z < 1 && Math.abs(q.x) < 1.05) this.tags.push({ r: { name: c.say, say: 1 }, rel, x: (q.x + 1) / 2 * this.W, y: (1 - q.y) / 2 * this.H, sc: this.H / 2 / Math.tan(this.cam.fov * Math.PI / 360) / Math.max(2, rel + CAM_BACK) }); }
    }
    for (let k = 0; k < this.meetO.length; k++) if (this.meetO[k] && !used.has(k)) this.botHide(this.meetO[k]);
  }
});
