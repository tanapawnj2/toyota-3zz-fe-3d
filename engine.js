/* รูปทรงเครื่อง 3ZZ-FE (หน่วยมิลลิเมตร)
   แกน x = แนวข้อเหวี่ยง (ลบ = ฝั่งโซ่, บวก = ฝั่งเกียร์), y = ขึ้น, z = บวกไปหน้ารถ (ฝั่งไอดี)
   ขนาดกระบอก ข้อเหวี่ยง วาล์ว ลูกถ้วย และลูกเบี้ยวอ้างอิงคู่มือ ส่วนที่คู่มือไม่ให้ขนาดเป็นค่าประมาณ */
const Engine = (function () {
  const T = THREE, PI = Math.PI, V = (x, y, z) => new T.Vector3(x, y, z);

  /* ---- มิติหลัก ---- */
  const CYL = [-131.25, -43.75, 43.75, 131.25];
  const MAIN = [-175, -87.5, 0, 87.5, 175];
  const BORE = 39.5, CR = 40.75, ROD = 150, DECK = 221;
  const PHASE = [0, PI, PI, 0];              // มุมข้อก้านสูบ
  const CYCLE = [2 * PI, 3 * PI, PI, 0];     // ลำดับจุดระเบิด 1-3-4-2 (0 = เริ่มจังหวะดูด)
  const TILT = 16.5 * PI / 180, SEAT_Y = 228, SEAT_Z = 18, CAMD = 112;
  const CAM_Y = SEAT_Y + CAMD * Math.cos(TILT), CAM_Z = SEAT_Z + CAMD * Math.sin(TILT);
  const LIFT = 8.4, BASE = 18, HALF = 62 * PI / 180;
  const IN_PEAK = 108 * PI / 180, EX_PEAK = 610 * PI / 180;
  const CHAIN_X = -218;

  const root = new T.Group();
  const nodes = [];               // {id, wrap, dir, box}
  const mats = {};                // id -> [material]
  const animated = [];

  /* ---- วัสดุ ---- */
  const KIND = {
    alu:    { color: 0xb4bac0, metalness: .55, roughness: .55 },
    alu2:   { color: 0x99a1a9, metalness: .6,  roughness: .5 },
    steel:  { color: 0xc6cbd0, metalness: .9,  roughness: .28 },
    dark:   { color: 0x565d64, metalness: .8,  roughness: .42 },
    iron:   { color: 0x7a736c, metalness: .6,  roughness: .65 },
    black:  { color: 0x33383d, metalness: .1,  roughness: .6 },
    rubber: { color: 0x1c1d1f, metalness: 0,   roughness: .85 },
    bronze: { color: 0xb98a4b, metalness: .8,  roughness: .38 },
    gasket: { color: 0x8b5a3c, metalness: .2,  roughness: .7 },
    ceramic:{ color: 0xf2efe8, metalness: 0,   roughness: .3 },
    paint:  { color: 0x5a6b7a, metalness: .3,  roughness: .5 },
    filter: { color: 0xe6e8ea, metalness: .2,  roughness: .4 },
    copper: { color: 0xb8673a, metalness: .8,  roughness: .4 },
    yellow: { color: 0xe0b02c, metalness: .1,  roughness: .5 },
    guide:  { color: 0x3f4a3f, metalness: .05, roughness: .6 }
  };
  function mat(id, kind) {
    const list = mats[id] || (mats[id] = []);
    let m = list.find(x => x.userData.kind === kind);
    if (!m) {
      m = new T.MeshStandardMaterial({ ...KIND[kind], side: T.DoubleSide, envMapIntensity: .9 });
      m.userData = { kind, base: KIND[kind].color, id };
      list.push(m);
    }
    return m;
  }

  /* ---- ตัวช่วยสร้างรูปทรง ---- */
  function merge(geos) {
    let n = 0; const arr = geos.map(g => { const q = g.index ? g.toNonIndexed() : g; n += q.attributes.position.count; return q; });
    const p = new Float32Array(n * 3), m = new Float32Array(n * 3); let o = 0;
    for (const g of arr) { p.set(g.attributes.position.array, o); m.set(g.attributes.normal.array, o); o += g.attributes.position.array.length; }
    const r = new T.BufferGeometry();
    r.setAttribute('position', new T.BufferAttribute(p, 3)); r.setAttribute('normal', new T.BufferAttribute(m, 3));
    return r;
  }
  const box = (x0, y0, z0, x1, y1, z1) => new T.BoxGeometry(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0)).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  const cylX = (x0, x1, y, z, r, r2, s) => new T.CylinderGeometry(r2 === undefined ? r : r2, r, Math.abs(x1 - x0), s || 32).rotateZ(-PI / 2).translate((x0 + x1) / 2, y, z);
  const cylY = (x, y0, y1, z, r, r2, s) => new T.CylinderGeometry(r2 === undefined ? r : r2, r, Math.abs(y1 - y0), s || 28).translate(x, (y0 + y1) / 2, z);
  const cylZ = (x, y, z0, z1, r, r2, s) => new T.CylinderGeometry(r2 === undefined ? r : r2, r, Math.abs(z1 - z0), s || 28).rotateX(PI / 2).translate(x, y, (z0 + z1) / 2);
  const lathe = (pts, s) => { const g = new T.LatheGeometry(pts.map(p => new T.Vector2(p[0], p[1])), s || 40); return g; };
  const latheX = (pts, s) => lathe(pts, s).rotateZ(-PI / 2);              // แกน y ของ profile -> x
  const ringY = (ri, ro, y0, y1, s) => lathe([[ri, y0], [ro, y0], [ro, y1], [ri, y1], [ri, y0]], s);
  const ringX = (ri, ro, x0, x1, s) => latheX([[ri, x0], [ro, x0], [ro, x1], [ri, x1], [ri, x0]], s);
  const arc = (cx, cy, r, a0, a1, n) => { const o = []; for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; o.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); } return o; };
  const circ = (cx, cy, r, n) => arc(cx, cy, r, 0, 2 * PI, n || 32).slice(0, -1);
  const rrect = (x0, y0, x1, y1, r) => [].concat(arc(x1 - r, y1 - r, r, 0, PI / 2, 5), arc(x0 + r, y1 - r, r, PI / 2, PI, 5), arc(x0 + r, y0 + r, r, PI, 1.5 * PI, 5), arc(x1 - r, y0 + r, r, 1.5 * PI, 2 * PI, 5));
  function shape(pts, holes, flip) {
    const f = flip ? -1 : 1, v = a => a.map(p => new T.Vector2(p[0], p[1] * f));
    const s = new T.Shape(v(pts)); (holes || []).forEach(h => s.holes.push(new T.Path(v(h)))); return s;
  }
  function ext(s, depth, bevel) {
    return new T.ExtrudeGeometry(s, bevel ? { depth: depth - 2 * bevel, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 2, curveSegments: 12 } : { depth, bevelEnabled: false, curveSegments: 12 }).translate(0, 0, bevel || 0);
  }
  const plan = (pts, holes, y0, h, bevel) => ext(shape(pts, holes, true), h, bevel).rotateX(-PI / 2).translate(0, y0, 0);   // pts = (x,z) ยืดขึ้น y
  const prof = (pts, holes, x0, len, bevel) => ext(shape(pts, holes), len, bevel).rotateY(-PI / 2).translate(x0 + len, 0, 0); // pts = (z,y) ยืดตาม x
  const tube = (pts, r, seg, rs) => new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(p => V(...p))), seg || 40, r, rs || 14, false);
  const scalePts = (pts, d) => {                                     // หดเข้าด้านในประมาณ d
    const cx = pts.reduce((a, p) => a + p[0], 0) / pts.length, cy = pts.reduce((a, p) => a + p[1], 0) / pts.length;
    const mx = Math.max(...pts.map(p => Math.abs(p[0] - cx))), my = Math.max(...pts.map(p => Math.abs(p[1] - cy)));
    return pts.map(p => [cx + (p[0] - cx) * (1 - d / mx), cy + (p[1] - cy) * (1 - d / my)]);
  };
  const boltY = (x, y, z, r, len, up) => { const s = up ? 1 : -1; return merge([cylY(x, y, y - s * len, z, r, r, 12), cylY(x, y, y + s * r * 1.3, z, r * 1.7, r * 1.7, 6)]); };
  const boltX = (x, y, z, r, len) => merge([cylX(x, x + len, y, z, r, r, 12), cylX(x - r * 1.3, x, y, z, r * 1.7, r * 1.7, 6)]);
  function gear(N, ro, ri) {
    const p = []; for (let i = 0; i < N; i++) for (const [f, r] of [[0, ri], [.28, ri], [.42, ro], [.6, ro], [.74, ri]]) { const a = (i + f) / N * 2 * PI; p.push([r * Math.cos(a), r * Math.sin(a)]); } return p;
  }
  const lobed = (N, r0, a, n) => { const p = []; for (let i = 0; i < n; i++) { const t = i / n * 2 * PI, r = r0 + a * Math.cos(N * t); p.push([r * Math.cos(t), r * Math.sin(t)]); } return p; };

  /* ---- ลงทะเบียนชิ้นส่วน ---- */
  function node(id, dir) { const w = new T.Group(); w.userData.id = id; root.add(w); const n = { id, wrap: w, dir: V(...dir) }; nodes.push(n); return w; }
  function add(id, kind, geos, dir) { const w = node(id, dir || [0, 0, 0]); w.add(new T.Mesh(merge([].concat(geos)), mat(id, kind))); return w; }
  function more(w, kind, geos) { const m = new T.Mesh(merge([].concat(geos)), mat(w.userData.id, kind)); w.add(m); return m; }

  /* ================= เสื้อสูบ ================= */
  const boltXZ = []; for (const x of MAIN) for (const z of [-50, 50]) boltXZ.push([x, z]);
  (function () {
    const bores = CYL.map(x => circ(x, 0, BORE, 48)), bh = boltXZ.map(b => circ(b[0], b[1], 5.5, 14));
    const g = [plan(rrect(-187, -68, 187, 68, 10), bores.concat(bh), DECK - 9, 9)];
    CYL.forEach(x => g.push(ringY(BORE, BORE + 4, 88, DECK - 9, 48).translate(x, 0, 0)));                     // กระบอก
    g.push(plan(rrect(-187, -68, 187, 68, 10), [rrect(-181, -61, 181, 61, 8)], 78, DECK - 87));               // ผนังเสื้อน้ำ
    g.push(plan(rrect(-187, -68, 187, 68, 10), CYL.map(x => circ(x, 0, BORE, 48)), 72, 8));
    // ห้องข้อเหวี่ยง
    const skirt = [[-88, 0], [-88, 30], [-68, 78], [-61, 78], [-80, 30], [-80, 0]];
    g.push(prof(skirt, [], -187, 374), prof(skirt.map(p => [-p[0], p[1]]).reverse(), [], -187, 374));
    for (const x of MAIN) {
      const w = Math.abs(x) > 170 ? 11 : 8;
      const saddle = [[-86, 0], [-86, 30], [-67, 76], [67, 76], [86, 30], [86, 0]].concat(arc(0, 0, 26.2, 0, PI, 20));
      g.push(prof(saddle, [], x - w, 2 * w));
    }
    // ครีบและฐานยึดด้านข้าง
    for (const s of [-1, 1]) {
      for (let x = -165; x <= 165; x += 30) g.push(box(x - 2, 80, s * 68, x + 2, 205, s * 73));
      for (const y of [110, 145, 180]) g.push(box(-180, y - 1.5, s * 68, 180, y + 1.5, s * 71));
    }
    g.push(prof(rrect(-112, 0, 112, 120, 30), [circ(0, 0, 60, 40).map(p => [p[0], Math.max(p[1], .1)])], 180, 9));  // หน้าแปลนฝั่งเกียร์
    add('block', 'alu', g, [0, 0, 0]);
  })();

  (function () {
    const g = [], y0 = -62;
    g.push(plan(rrect(-187, -88, 187, 88, 8), [rrect(-180, -80, 180, 80, 6)], y0, 62));
    for (const x of MAIN) {
      const w = Math.abs(x) > 170 ? 11 : 9;
      g.push(prof([[-84, 0]].concat(arc(0, 0, 26.2, PI, 2 * PI, 20), [[84, 0], [84, -30], [40, -52], [-40, -52], [-84, -30]]), [], x - w, 2 * w));
    }
    g.push(cylY(105, -62, -30, 104, 30), box(80, -60, 80, 130, -32, 104));           // ฐานกรองน้ำมัน
    g.push(prof(rrect(-112, -62, 112, 0, 6), [rrect(-62, -58, 62, -.1, 4)], 180, 9));
    const w = add('lowercase', 'alu2', g, [0, -560, 0]);
    const b = []; for (const x of MAIN) for (const z of [-37, 37]) b.push(boltY(x, -50, z, 5, 78, false));
    for (const x of [-140, -70, 0, 70, 140]) for (const z of [-84, 84]) if (!(x === 140 && z > 0)) b.push(boltY(x, -62, z, 4, 40, false));
    more(w, 'steel', b);
  })();

  /* ================= ข้อเหวี่ยง ================= */
  const spin = [];           // หมุนเท่าข้อเหวี่ยง
  function crankPart(id, kind, geos, dir) { const w = node(id, dir); const p = new T.Group(); p.add(new T.Mesh(merge([].concat(geos)), mat(id, kind))); w.add(p); spin.push(p); return p; }
  (function () {
    const g = [];
    MAIN.forEach((x, i) => g.push(cylX(x - (i ? 12 : 14), x + 12, 0, 0, 24, 24, 40)));
    const web = arc(0, CR, 29, -.1, PI + .1, 16).concat([[-31, 4]], arc(0, 0, 63, PI * 1.13, PI * 1.87, 22), [[31, 4]]);
    const web2 = web.map(p => [-p[0], -p[1]]);
    CYL.forEach((x, i) => {
      const up = PHASE[i] === 0, s = up ? 1 : -1;
      g.push(cylX(x - 16, x + 16, s * CR, 0, 22, 22, 40));
      g.push(prof(up ? web : web2, [], x - 31, 16, 1.5), prof(up ? web : web2, [], x + 15, 16, 1.5));
    });
    g.push(cylX(-190, -258, 0, 0, 17, 17, 32), cylX(-258, -296, 0, 0, 14, 14, 32), cylX(184, 194, 0, 0, 40, 40, 40));
    crankPart('crank', 'steel', g, [0, -380, 0]);
  })();
  for (const s of [1, -1]) {
    const g = MAIN.map(x => prof(arc(0, 0, 26, s > 0 ? 0 : PI, s > 0 ? PI : 2 * PI, 20).concat(arc(0, 0, 24.1, s > 0 ? PI : 2 * PI, s > 0 ? 0 : PI, 20)), [], x - 9, 18));
    add('mainbrg', 'bronze', g, [0, s > 0 ? -300 : -480, 0]);
  }
  add('thrust', 'bronze', [-1, 1].map(s => prof(arc(0, 0, 34, 0, PI, 20).concat(arc(0, 0, 26, PI, 0, 20)), [], s * 10 - 1.2, 2.4)), [0, -270, 0]);
  add('rearseal', 'rubber', ringX(39.5, 52, 183, 192, 44), [90, 0, 0]);
  (function () {
    const p = crankPart('flywheel', 'iron', [latheX([[14, 195], [60, 195], [70, 200], [128, 200], [128, 220], [60, 220], [50, 208], [14, 208], [14, 195]], 60)], [190, 0, 0]);
    p.add(new T.Mesh(merge([prof(gear(110, 138, 132), [circ(0, 0, 127, 60)], 202, 12)]), mat('flywheel', 'dark')));
    p.add(new T.Mesh(merge(Array.from({ length: 8 }, (_, i) => boltX(208, 29 * Math.sin(i * PI / 4), 29 * Math.cos(i * PI / 4), 5, -12))), mat('flywheel', 'steel')));
  })();
  (function () {
    const p = crankPart('clutch', 'black', [ringX(72, 106, 221, 229, 56)], [330, 0, 0]);
    p.add(new T.Mesh(merge([ringX(14, 74, 223, 227, 48), ringX(13, 22, 215, 238, 24)]), mat('clutch', 'dark')));
    p.add(new T.Mesh(merge([latheX([[112, 221], [122, 221], [122, 224], [116, 228], [108, 252], [70, 260], [70, 256], [104, 248], [112, 226], [112, 221]], 56)].concat(Array.from({ length: 18 }, (_, i) => box(258, 26, -4, 261, 72, 4).rotateX(i * PI / 9)))), mat('clutch', 'steel')));
  })();

  /* ================= ลูกสูบ ================= */
  const pistonSets = [];
  (function () {
    const R = 39.45, pin = 10;
    const body = [lathe([[0, 30], [33, 30], [35, 31], [R, 31], [R, 25], [35.5, 25], [35.5, 23.4], [R, 23.4], [R, 18], [35.5, 18], [35.5, 16.4], [R, 16.4], [R, 12], [35.5, 12], [35.5, 9], [R, 9], [R, 5], [35, 5], [35, 24], [0, 24]], 48)];
    const sk = (a0, a1) => prof2(a0, a1);
    function prof2(a0, a1) { return ext(shape(arc(0, 0, R, a0, a1, 16).concat(arc(0, 0, R - 3.5, a1, a0, 16))), 29).rotateX(-PI / 2).translate(0, -24, 0); }
    body.push(sk(PI / 2 - .85, PI / 2 + .85), sk(1.5 * PI - .85, 1.5 * PI + .85));
    const boss = prof(rrect(-15, -14, 15, 24, 8), [circ(0, 0, pin, 24)], 12, 15);
    body.push(boss, boss.clone().translate(-39, 0, 0));
    const P = merge(body);
    const ring = (y0, y1) => ext(shape(arc(0, 0, 39.5, .06, 2 * PI - .06, 48).concat(arc(0, 0, 36, 2 * PI - .06, .06, 48))), y1 - y0).rotateX(-PI / 2).translate(0, y0, 0);
    const r1 = ring(23.5, 24.9), r2 = ring(16.5, 17.9), ro = merge([ring(9.1, 9.7), ring(11.3, 11.9), lathe([[36.5, 9.8], [38.5, 9.8], [38.5, 11.2], [36.5, 11.2], [36.5, 9.8]], 40)]);
    const pinG = ringX(5.5, pin, -25, 25, 28), sn = merge([-1, 1].map(s => new T.TorusGeometry(9.4, .9, 6, 24, 5.4).rotateY(PI / 2).translate(s * 26.2, 0, 0)));
    // ก้านสูบ จุดเริ่มที่ข้อเหวี่ยง
    const big = arc(0, 0, 23.8, PI, 0, 20), shank = [
      prof([[-34, 0], [-34, 14], [-24, 27], [-11, 44], [-8, 128], [-12, 142], [12, 142], [8, 128], [11, 44], [24, 27], [34, 14], [34, 0]].reverse().concat(big), [], -10, 20, 1),
      prof([[-5, 50], [5, 50], [4, 126], [-4, 126]], [], -6, 12), prof(circ(0, ROD, 16, 28), [circ(0, ROD, 10.2, 24)], -11, 22, 1)];
    const cap = prof(arc(0, 0, 23.8, 2 * PI, PI, 20).concat([[-34, 0], [-34, -12], [-24, -26], [-10, -32], [10, -32], [24, -26], [34, -12], [34, 0]]), [], -10, 20, 1);
    const brg = s => prof(arc(0, 0, 23.7, s > 0 ? 0 : PI, s > 0 ? PI : 2 * PI, 18).concat(arc(0, 0, 22.1, s > 0 ? PI : 2 * PI, s > 0 ? 0 : PI, 18)), [], -9, 18);
    const bolts = merge([-29, 29].map(z => boltY(0, -20, z, 3.6, 42, false)));
    CYL.forEach((x, i) => {
      const set = { i, up: [], rod: [] };
      const mk = (id, kind, g, dir, arrName) => { const w = node(id, dir), q = new T.Group(); q.position.x = x; q.add(new T.Mesh(g, mat(id, kind))); w.add(q); set[arrName].push(q); };
      mk('piston', 'alu', P, [0, 170, 0], 'up'); mk('ring1', 'dark', r1, [0, 262, 0], 'up'); mk('ring2', 'steel', r2, [0, 244, 0], 'up'); mk('oilring', 'bronze', ro, [0, 226, 0], 'up');
      mk('pin', 'steel', pinG, [0, 170, 95], 'up'); mk('snap', 'dark', sn, [0, 170, 125], 'up');
      const G = merge(shank);
      mk('rod', 'iron', G, [0, -150, 0], 'rod'); mk('rodcap', 'iron', cap, [0, -190, 0], 'rod');
      mk('rodbrg', 'bronze', brg(1), [0, -165, 0], 'rod'); mk('rodbrg', 'bronze', brg(-1), [0, -178, 0], 'rod'); mk('rodbolt', 'steel', bolts, [0, -225, 0], 'rod');
      pistonSets.push(set);
    });
  })();

  /* ================= ฝาสูบ ================= */
  const HY = 370;   // ระยะยกฝาสูบตอนแยกชิ้น
  const VX = [-17.5, 17.5];
  (function () {
    const outline = rrect(-187, -84, 187, 84, 10), bh = boltXZ.map(b => circ(b[0], b[1], 6, 14)), ph = CYL.map(x => circ(x, 0, 12, 20));
    const chamber = CYL.map(x => circ(x, 0, BORE - 1, 40));
    const g = [plan(outline, chamber.concat(bh), 222.5, 10), plan(outline, bh.concat(ph), 232.5, 43)];
    g.push(plan(outline, [rrect(-179, -76, 179, 76, 7)], 275.5, 59.5));
    CYL.forEach(x => g.push(ringY(12, 15, 275, 388, 24).translate(x, 0, 0)));
    for (const s of [1, -1]) {                                             // แถวรูลูกถ้วยและที่รองแคม
      const holes = []; CYL.forEach(x => VX.forEach(v => holes.push(circ(x + v, 0, 15.7, 26))));
      g.push(plan(rrect(-172, -20, 172, 20, 6), holes, 66, 20).rotateX(s * TILT).translate(0, SEAT_Y, s * SEAT_Z));
      const sad = x => prof([[-22, 275], [-22, CAM_Y]].concat(arc(0, CAM_Y, 11.6, PI, 2 * PI, 14), [[22, CAM_Y], [22, 275]]).map(p => [p[0] + s * CAM_Z, p[1]]).reverse(), [], x - 1.6, 3.2);
      CYL.forEach(x => g.push(sad(x)));
      g.push(prof([[-24, 275], [-24, CAM_Y]].concat(arc(0, CAM_Y, 17.4, PI, 2 * PI, 14), [[24, CAM_Y], [24, 275]]).map(p => [p[0] + s * CAM_Z, p[1]]).reverse(), [], -178, 14));
    }
    // หน้าแปลนช่องไอดีและไอเสีย
    CYL.forEach(x => {
      g.push(ext(shape(rrect(x - 32, 240, x + 32, 284, 14), [rrect(x - 24, 247, x + 24, 277, 14)]), 5).translate(0, 0, 84));
      g.push(ext(shape(rrect(x - 30, 236, x + 30, 276, 12), [rrect(x - 21, 243, x + 21, 269, 12)]), 5).translate(0, 0, -89));
    });
    const w = add('head', 'alu', g, [0, HY, 0]);
    more(w, 'black', CYL.map(x => ext(shape(rrect(x - 24, 247, x + 24, 277, 14)), 1).translate(0, 0, 84)).concat(CYL.map(x => ext(shape(rrect(x - 21, 243, x + 21, 269, 12)), 1).translate(0, 0, -85))));
    add('headgasket', 'gasket', plan(rrect(-187, -70, 187, 70, 10), CYL.map(x => circ(x, 0, BORE + .8, 44)).concat(bh), DECK, 1.5), [0, HY - 75, 0]);
    const bolts = boltXZ.map(b => merge([boltY(b[0], 279, b[1], 5, 147, true), cylY(b[0], 276, 279, b[1], 10)]));
    add('headbolt', 'dark', bolts, [0, HY + 185, 0]);
  })();

  /* ---- ชุดวาล์ว 16 ชุด ---- */
  const valves = [];
  (function () {
    const vG = (r, L) => lathe([[0, 0], [r, 0], [r, 1.2], [r - 2.6, 4], [6, 10], [2.74, 19], [2.74, L - 5], [2.2, L - 4.6], [2.2, L - 3.4], [2.74, L - 3], [2.74, L], [0, L]], 30);
    const inG = vG(15.6, 88.65), exG = vG(13.6, 88.69);
    const helix = []; for (let i = 0; i <= 150; i++) { const a = i / 150 * 2 * PI * 5.5; helix.push(V(11 * Math.cos(a), 1.7 + 30.2 * i / 150, 11 * Math.sin(a))); }
    const spG = new T.TubeGeometry(new T.CatmullRomCurve3(helix), 170, 1.6, 7, false);
    const reG = lathe([[4.5, 84.5], [13, 84.5], [13, 83], [9, 81], [7, 78], [4, 78], [4.5, 84.5]], 26);
    const keG = lathe([[2.8, 79], [4, 79], [4.9, 86], [2.8, 86], [2.8, 79]], 18);
    const seG = lathe([[2.9, 57], [6.4, 57], [6.4, 64], [4.4, 67], [2.9, 67], [2.9, 57]], 20);
    const stG = ringY(6.2, 13.6, 48.6, 50, 26), guG = ringY(2.85, 5.2, 24, 59, 20);
    const liG = lathe([[0, 94], [14.6, 94], [15.5, 93.2], [15.5, 71], [14, 71], [14, 89], [0, 89]], 32);
    for (const s of [1, -1]) CYL.forEach((cx, ci) => VX.forEach(vx => {
      const ax = V(0, Math.cos(TILT), s * Math.sin(TILT)), rec = { s, ci, move: [], spring: null };
      const mk = (id, kind, g, k, mv) => {
        const d = [ax.x * k, HY + ax.y * k, ax.z * k], w = node(id, d), f = new T.Group(), q = new T.Group();
        f.position.set(cx + vx, SEAT_Y, s * SEAT_Z); f.rotation.x = s * TILT; q.add(new T.Mesh(g, mat(id, kind))); f.add(q); w.add(f);
        if (mv === 1) rec.move.push(q); if (mv === 2) { q.position.y = 50; rec.spring = q; }
      };
      mk(s > 0 ? 'invalve' : 'exvalve', s > 0 ? 'steel' : 'copper', s > 0 ? inG : exG, -120, 1);
      mk('guide', 'bronze', guG, 52); mk('springseat', 'dark', stG, 62); mk('stemseal', s > 0 ? 'guide' : 'rubber', seG, 72);
      mk('spring', 'steel', spG, 82, 2); mk('retainer', 'dark', reG, 92, 1); mk('keeper', 'yellow', keG, 104, 1); mk('lifter', 'alu2', liG, 122, 1);
      valves.push(rec);
    }));
  })();

  /* ================= แคม ================= */
  const lift = a => { a = Math.atan2(Math.sin(a), Math.cos(a)); return Math.abs(a) >= HALF ? 0 : LIFT * Math.cos(a / HALF * PI / 2) ** 2; };
  const cams = [];
  const peakOf = s => s > 0 ? IN_PEAK : EX_PEAK;
  const HC = HY + 195;
  for (const s of [1, -1]) {
    const id = s > 0 ? 'incam' : 'excam', g = [], down = Math.atan2(-s * Math.sin(TILT), -Math.cos(TILT)); // atan2(z,y)
    g.push(cylX(-182, 172, 0, 0, 10, 10, 26), cylX(-182, -163, 0, 0, 17.2, 17.2, 32), cylX(-224, -182, 0, 0, 12, 12, 24));
    CYL.forEach((cx, ci) => {
      g.push(cylX(cx - 7, cx + 7, 0, 0, 11.45, 11.45, 28));
      const a0 = down - (peakOf(s) - CYCLE[ci]) / 2, pts = [];
      for (let i = 0; i < 72; i++) { const a = i / 72 * 2 * PI, r = BASE + lift(a - a0); pts.push([r * Math.sin(a), r * Math.cos(a)]); }
      VX.forEach(v => g.push(prof(pts, [], cx + v - 6.5, 13)));
    });
    if (s > 0) g.push(prof(gear(3, 17, 11), [], 158, 6));
    const w = node(id, [0, HC, s * 25]), p = new T.Group(); p.position.set(0, CAM_Y, s * CAM_Z); p.add(new T.Mesh(merge(g), mat(id, 'steel'))); w.add(p); cams.push(p);
  }
  (function () {
    const g = [], b = [];
    const cap = (z, r, hw, h) => [[z + hw, CAM_Y], [z + hw, CAM_Y + h * .55], [z + hw * .45, CAM_Y + h], [z - hw * .45, CAM_Y + h], [z - hw, CAM_Y + h * .55], [z - hw, CAM_Y]].concat(arc(z, CAM_Y, r, PI, 0, 14));
    for (const s of [1, -1]) {
      CYL.forEach(x => { g.push(prof(cap(s * CAM_Z, 11.7, 22, 19), [], x - 6, 12, .8)); for (const q of [-17, 17]) b.push(boltY(x, CAM_Y + 12, s * CAM_Z + q, 3, 26, true)); });
      g.push(prof(cap(s * CAM_Z, 17.5, 26, 25), [], -178, 14, .8)); b.push(boltY(-171, CAM_Y + 14, s * (CAM_Z + 22), 4, 34, true));
    }
    g.push(box(-178, CAM_Y, -26, -164, CAM_Y + 12, 26)); b.push(boltY(-171, CAM_Y + 12, 0, 4, 34, true));
    more(add('camcap', 'alu2', g, [0, HC + 70, 0]), 'dark', b);
  })();

  /* ---- เฟืองแคม ---- */
  const camSpin = [];
  function camPart(id, z, dir, parts) { const w = node(id, dir), p = new T.Group(); p.position.set(0, CAM_Y, z); parts.forEach(q => p.add(new T.Mesh(merge(q[1]), mat(id, q[0])))); w.add(p); camSpin.push(p); }
  const RC = 45.3, RK = 22.65;
  camPart('vvt', CAM_Z, [-110, HC, 25], [
    ['dark', [prof(gear(36, RC + 2.6, RC - 3.4), [circ(0, 0, 12, 20)], CHAIN_X - 3, 6)]],
    ['alu2', [latheX([[12, -243], [34, -243], [38, -240], [38, -221], [12, -221], [12, -243]], 44), latheX([[12, -215], [34, -215], [34, -200], [12, -200], [12, -215]], 40)]],
    ['steel', [boltX(-243, 0, 0, 6, 30)].concat([0, 1, 2, 3].map(i => boltX(-243, 26 * Math.sin(i * PI / 2 + .6), 26 * Math.cos(i * PI / 2 + .6), 3, 10)))]]);
  camPart('exsprocket', -CAM_Z, [-110, HC, -25], [
    ['dark', [prof(gear(36, RC + 2.6, RC - 3.4), [circ(0, 0, 12, 20)].concat(Array.from({ length: 8 }, (_, i) => circ(28 * Math.cos(i * PI / 4), 28 * Math.sin(i * PI / 4), 7, 18))), CHAIN_X - 3, 6), ringX(12, 19, -226, -206, 28)]],
    ['steel', [boltX(-226, 0, 0, 6, 24)]]]);
  crankPart('cranksprocket', 'dark', [prof(gear(18, RK + 2.6, RK - 3.2), [circ(0, 0, 17, 26)], CHAIN_X - 3, 6), ringX(17, 21, -215, -208, 26)], [-190, 0, 0]);

  /* ---- เส้นทางโซ่และสายพาน (ระนาบ z,y) ---- */
  function loop(cs) {   // cs = [z, y, r, sign] เรียงทวนเข็ม
    const n = cs.length, seg = [], na = [];
    for (let i = 0; i < n; i++) {
      const a = cs[i], b = cs[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], D = Math.hypot(dx, dy);
      na.push(Math.atan2(dy, dx) - Math.acos((a[2] * a[3] - b[2] * b[3]) / D));
    }
    for (let i = 0; i < n; i++) {
      const c = cs[i], R = c[2] * c[3]; let a0 = na[(i + n - 1) % n], sw = na[i] - a0;
      sw = ((sw % (2 * PI)) + 2 * PI) % (2 * PI); if (c[3] < 0) sw -= 2 * PI; if (Math.abs(sw) > 2 * PI - .02) sw = 0;
      seg.push({ arc: 1, c, a0, sw, R, len: Math.abs(sw * R) });
      const b = cs[(i + 1) % n], p = [c[0] + R * Math.cos(na[i]), c[1] + R * Math.sin(na[i])], Q = b[2] * b[3], q = [b[0] + Q * Math.cos(na[i]), b[1] + Q * Math.sin(na[i])];
      seg.push({ p, q, len: Math.hypot(q[0] - p[0], q[1] - p[1]) });
    }
    const L = seg.reduce((s, x) => s + x.len, 0);
    return { L, at(t) {
      t = ((t % L) + L) % L;
      for (const s of seg) { if (t <= s.len) {
        const f = s.len ? t / s.len : 0;
        if (s.arc) { const a = s.a0 + s.sw * f; return [s.c[0] + s.R * Math.cos(a), s.c[1] + s.R * Math.sin(a), a + PI / 2]; }
        return [s.p[0] + (s.q[0] - s.p[0]) * f, s.p[1] + (s.q[1] - s.p[1]) * f, Math.atan2(s.q[1] - s.p[1], s.q[0] - s.p[0])];
      } t -= s.len; }
      return this.at(0);
    } };
  }
  const chainPath = loop([[0, 0, RK, 1], [CAM_Z, CAM_Y, RC, 1], [-CAM_Z, CAM_Y, RC, 1]]);
  let chainMesh, chainN;
  (function () {
    chainN = Math.round(chainPath.L / 7.9 / 2) * 2;
    const lk = arc(3.95, 0, 3, -PI / 2, PI / 2, 6).concat(arc(-3.95, 0, 3, PI / 2, 1.5 * PI, 6));
    const g = merge([prof(lk, [], -4.6, 1.4), prof(lk, [], 3.2, 1.4), cylX(-4, 4, 0, -3.95, 2.3, 2.3, 8)]);
    chainMesh = new T.InstancedMesh(g, mat('chain', 'steel'), chainN); chainMesh.frustumCulled = false;
    const col = new T.Color(); for (let i = 0; i < chainN; i++) { col.set(i === 0 || i === 60 || i === 72 ? 0xe8b200 : 0xffffff); chainMesh.setColorAt(i, col); }
    node('chain', [-190, 190, 0]).add(chainMesh);
  })();
  const M4 = new T.Matrix4(), QX = new T.Quaternion(), P3 = V(0, 0, 0), S1 = V(1, 1, 1), X1 = V(1, 0, 0);
  function placeChain(th) {
    const off = -th * RK, p = chainPath.L / chainN;
    for (let i = 0; i < chainN; i++) { const c = chainPath.at(off + i * p); P3.set(CHAIN_X, c[1], c[0]); QX.setFromAxisAngle(X1, -c[2]); M4.compose(P3, QX, S1); chainMesh.setMatrixAt(i, M4); }
    chainMesh.instanceMatrix.needsUpdate = true;
  }

  /* ---- รางโซ่และตัวดัน ---- */
  (function () {
    const rail = (s, y0, y1, bow) => {            // วางแนบด้านนอกของโซ่ ฝั่ง s
      const pt = (y, o) => { const t = (y - 0) / CAM_Y, z = s * (RK + (CAM_Z + RC - RK) * t + 4 + o); return [z, y]; };
      const a = [], b = []; for (let i = 0; i <= 14; i++) { const f = i / 14, y = y0 + (y1 - y0) * f, k = Math.sin(f * PI); a.push(pt(y, 0)); b.push(pt(y, 5 + bow * k)); }
      const pts = a.concat(b.reverse()); return s > 0 ? pts : pts.reverse();
    };
    more(add('slipper', 'guide', prof(rail(-1, 30, 262, 12), [], CHAIN_X - 6, 12), [-190, 60, -150]), 'steel', boltX(CHAIN_X - 7, 38, -(RK + 15), 4, 24));
    more(add('damper', 'guide', prof(rail(1, 50, 268, 7), [], CHAIN_X - 6, 12), [-190, 60, 150]), 'steel', [boltX(CHAIN_X - 7, 80, RK + 27, 3, 24), boltX(CHAIN_X - 7, 240, RK + 60, 3, 24)]);
    const w = add('tensioner', 'alu2', [cylZ(CHAIN_X, 175, -128, -96, 13), ext(shape(rrect(-26, -11, 26, 11, 9)), 5).translate(CHAIN_X, 175, -118)], [-190, 60, -250]);
    more(w, 'steel', [cylZ(CHAIN_X, 175, -98, -84, 6), cylZ(CHAIN_X - 19, 175, -124, -110, 4), cylZ(CHAIN_X + 19, 175, -124, -110, 4)]);
  })();

  /* ---- ฝาครอบโซ่ ---- */
  const PUMP = [96, 86];
  (function () {
    const out = [[-60, -62], [62, -62], [82, -10], [104, 40], [134, 62], [138, 100], [118, 128], [106, 150], [114, 334], [-114, 334], [-110, 150], [-90, 60], [-78, 0]];
    const inn = [[-54, -55], [56, -55], [75, -8], [96, 45], [124, 68], [127, 96], [110, 121], [98, 146], [107, 334], [-107, 334], [-102, 150], [-82, 62], [-71, 2]];
    const g = [prof(out, [inn], -250, 62), prof(out, [circ(0, 0, 30, 32), circ(PUMP[0], PUMP[1], 27, 28)], -253, 4)];
    for (const [z, y0, y1] of [[-60, 90, 320], [0, 60, 320], [60, 140, 320]]) g.push(box(-257, y0, z - 2.5, -253, y1, z + 2.5));
    g.push(box(-256, 200, -95, -253, 205, 95), ringX(30, 38, -258, -250, 36));
    const w = add('timingcover', 'alu', g, [-330, 0, 0]);
    more(w, 'steel', [[-109, 300], [109, 300], [-105, 200], [104, 200], [-96, 90], [-80, 20], [-66, -45], [66, -45], [-60, 326], [60, 326]].map(p => boltX(-254, p[1], p[0], 3.5, 20)));
  })();
  add('frontseal', 'rubber', ringX(17.4, 29.6, -258, -250, 36), [-385, 0, 0]);
  crankPart('sensorplate', 'steel', [prof(gear(36, 38, 34).filter((p, i) => i < 34 * 5), [circ(0, 0, 17, 26)], -236, 3)], [-255, 0, 0]);
  (function () {
    const rib = [[60, -290], [70, -290]]; for (let i = 0; i < 6; i++) rib.push([72, -289 + i * 4], [67.5, -287 + i * 4]); rib.push([72, -265], [72, -262], [60, -262], [60, -290]);
    const p = crankPart('pulley', 'dark', [latheX(rib, 56), latheX([[14, -292], [26, -292], [26, -262], [14, -262], [14, -292]], 32)].concat(Array.from({ length: 5 }, (_, i) => box(-282, 24, -9, -270, 56, 9).rotateX(i * 2 * PI / 5))), [-440, 0, 0]);
    p.add(new T.Mesh(ringX(55, 60.2, -288, -264, 48), mat('pulley', 'rubber'))); p.add(new T.Mesh(boltX(-294, 0, 0, 9, 20), mat('pulley', 'steel')));
  })();
  (function () {
    const g = [prof([[-62, 215], [28, 215], [40, 235], [12, 318], [-46, 318], [-74, 240]], [circ(-18, 262, 18, 24)], -272, 16, 2), box(-330, 300, -46, -258, 314, 12), box(-326, 262, -20, -268, 302, -14)];
    more(add('mount', 'iron', g, [-400, 120, -40]), 'steel', [boltX(-274, 228, -48, 6, 22), boltX(-274, 228, 22, 6, 22), boltX(-274, 306, -38, 6, 22)]);
  })();

  /* ---- OCV ---- */
  (function () {
    const w = add('ocv', 'black', [cylZ(-160, 306, 98, 132, 14), box(-168, 310, 108, -152, 328, 124)], [0, HY, 170]);
    more(w, 'steel', [cylZ(-160, 306, 40, 98, 7), box(-178, 296, 95, -150, 316, 99), cylZ(-173, 299, 99, 104, 5, 5, 6)]);
    const f = add('ocvfilter', 'steel', [cylZ(-160, 274, 93, 101, 11, 11, 6), cylZ(-160, 274, 90, 93, 12)], [0, HY, 110]);
    more(f, 'copper', [cylZ(-160, 274, 62, 90, 5.5)]);
  })();

  /* ================= หล่อลื่น ================= */
  (function () {
    const o = []; for (let i = 0; i < 60; i++) { const a = i / 60 * 2 * PI, bump = 14 * Math.exp(-(((a - 2.5) / .35) ** 2)) + 10 * Math.exp(-(((a - 5.4) / .4) ** 2)) + 8 * Math.exp(-(((a - .6) / .3) ** 2)); const r = 53 + bump; o.push([r * Math.cos(a), r * Math.sin(a)]); }
    const w = add('oilpump', 'alu', [prof(o, [circ(0, 0, 43.5, 44)], -204, 14), prof(o, [circ(0, 0, 21, 30)], -190, 3), prof(o, [circ(0, 0, 25, 30)], -207, 3), cylY(-198, 38, 70, -46, 11)], [-110, -20, 0]);
    more(w, 'steel', [[.6, 58], [2, 50], [3.4, 50], [4.4, 50], [5.4, 58]].map(q => boltX(-207, q[1] * Math.sin(q[0]), q[1] * Math.cos(q[0]), 3, 18)));
    crankPart('driverotor', 'dark', [prof(lobed(9, 29.5, 3, 140), [circ(0, 0, 19, 30)], -203, 12)], [-160, -20, 0]);
    const n = node('drivenrotor', [-135, -20, 0]), p = new T.Group(); p.position.set(0, 0, 3);
    p.add(new T.Mesh(prof(circ(0, 0, 40, 60), [lobed(10, 32.5, 3, 150)], -203, 12), mat('drivenrotor', 'iron'))); n.add(p); animated.push(th => { p.rotation.x = th * .9; });
    const hel = []; for (let i = 0; i <= 70; i++) { const a = i / 70 * 2 * PI * 5; hel.push([-198 + 4.5 * Math.cos(a), 52 + i / 70 * 22, -46 + 4.5 * Math.sin(a)]); }
    add('relief', 'steel', [tube(hel, 1, 120, 6), lathe([[0, 40], [7, 40], [7, 52], [5.5, 52], [5.5, 43], [0, 43]], 22).translate(-198, 0, -46), cylY(-198, 74, 84, -46, 10, 10, 6)], [-110, 60, -70]);
  })();
  (function () {
    const bell = lathe([[0, -8], [26, -8], [27, -4], [20, 6], [9, 12], [7, 12], [18, 4], [24, -5], [0, -5]], 32).translate(-20, -142, 0);
    more(add('strainer', 'steel', [tube([[-150, -50, 46], [-148, -80, 44], [-120, -104, 34], [-60, -118, 12], [-20, -130, 0]], 8, 50, 14), bell, box(-168, -54, 28, -132, -49, 64), box(-18, -130, -3, 40, -126, 5), box(36, -130, -4, 42, -60, 6)], [0, -640, 0]), 'dark', [cylY(-20, -152, -149, 0, 23)]);
    const fl = rrect(-187, -86, 187, 86, 8), hole = rrect(-172, -72, 172, 72, 8), top = rrect(-175, -75, 175, 75, 9), sump = rrect(-170, -70, 60, 70, 16), sumpI = rrect(-166, -66, 56, 66, 14);
    const g = [plan(fl, [hole], -65, 3), plan(top, [hole], -95, 30), plan(top, [sumpI], -98, 3), plan(sump, [sumpI], -165, 68), plan(sump, [], -168, 3)];
    const w = add('oilpan', 'paint', g, [0, -720, 0]); const b = [];
    for (const x of [-170, -115, -58, 0, 58, 115, 170]) for (const z of [-80, 80]) b.push(boltY(x, -65, z, 3, 14, false)); for (const x of [-181, 181]) b.push(boltY(x, -65, 0, 3, 14, false));
    more(w, 'steel', b);
    more(add('drainplug', 'steel', [cylZ(-110, -150, 71, 82, 10, 10, 6), cylZ(-110, -150, 56, 71, 6)], [0, -720, 90]), 'copper', cylZ(-110, -150, 69, 71, 12));
    add('filterunion', 'steel', [cylY(105, -84, -60, 104, 9.5), cylY(105, -72, -66, 104, 13, 13, 6)], [0, -640, 40]);
    const cup = lathe([[0, -148], [24, -148], [29, -144], [32, -128], [33, -74], [34, -72], [34, -68], [14, -68], [14, -72], [0, -72]], 40).translate(105, 0, 104);
    const f = add('oilfilter', 'filter', [cup].concat(Array.from({ length: 14 }, (_, i) => box(-2, -146, 27, 2, -126, 32).rotateY(i * PI / 7).translate(105, 0, 104))), [0, -720, 40]);
    more(f, 'rubber', ringY(26, 32, -68, -64, 36).translate(105, 0, 104));
    const d = add('dipstick', 'yellow', [new T.TorusGeometry(9, 2.2, 8, 24).translate(-87.5, 372, 112), cylY(-87.5, 352, 363, 112, 4)], [0, 170, 190]);
    more(d, 'dark', tube([[-87.5, 352, 112], [-87.5, 300, 104], [-87.5, 200, 92], [-87.5, 90, 84], [-87.5, 20, 92]], 3.4, 40, 10));
  })();

  /* ================= ระบายความร้อน ================= */
  const pspin = [];
  (function () {
    const [z, y] = PUMP;
    add('waterpump', 'alu2', [prof(circ(z, y, 34, 40), [], -262, 9), cylX(-272, -262, y, z, 16), cylX(-253, -236, y, z, 9)].concat([.3, 1.3, 2.4, 3.4, 4.5, 5.4].map(a => cylX(-261, -250, y + 37 * Math.sin(a), z + 37 * Math.cos(a), 6, 6, 14))), [-460, 0, 130]);
    const im = node('waterpump', [-460, 0, 130]), p = new T.Group(); p.position.set(0, y, z);
    p.add(new T.Mesh(merge([latheX([[0, -290], [30, -290], [37, -288], [37, -264], [33, -264], [33, -284], [0, -284]], 44)].concat(Array.from({ length: 7 }, (_, i) => box(-240, 6, -1.2, -230, 24, 1.2).rotateX(i * 2 * PI / 7)))), mat('waterpump', 'dark'))); im.add(p); pspin.push([p, 72 / 37]);
    add('pumporing', 'rubber', new T.TorusGeometry(29, 1.8, 10, 48).rotateY(PI / 2).translate(-251, y, z), [-400, 0, 130]);
    more(add('waterinlet', 'alu2', [cylZ(-135, 112, 82, 92, 27), tube([[-135, 112, 88], [-135, 110, 104], [-128, 100, 122], [-118, 88, 136]], 15, 26, 20)], [0, 0, 260]), 'steel', [cylZ(-135, 145, 78, 96, 5, 5, 6), cylZ(-135, 79, 84, 96, 5, 5, 6)]);
    const t = add('thermostat', 'bronze', [ringY(12, 24, -1.5, 1.5, 32).rotateX(PI / 2).translate(-135, 112, 79), cylZ(-135, 112, 50, 74, 7), cylZ(-135, 112, 74, 78, 13)], [0, 0, 190]);
    more(t, 'rubber', ringY(23, 26, -2.5, 2.5, 32).rotateX(PI / 2).translate(-135, 112, 79));
    more(add('draincock', 'bronze', [cylZ(120, 100, -90, -68, 6), cylY(120, 78, 100, -88, 4.5)], [0, 0, -130]), 'steel', cylZ(120, 100, -104, -90, 7, 7, 6));
  })();

  /* ================= ฝาครอบวาล์ว ================= */
  const HV = HC + 190;
  (function () {
    const o = [[-90, 336], [-90, 366], [-84, 384], [-66, 396], [66, 396], [84, 384], [90, 366], [90, 336]].reverse(), i = [[-85, 335], [-85, 365], [-80, 380], [-64, 391], [64, 391], [80, 380], [85, 365], [85, 335]].reverse();
    const tun = o.concat(i.slice().reverse());
    const wide = p => p.map(q => [q[0] * 1.27, q[1] + (q[1] > 340 ? 2 : 0)]), og = o.concat(wide(o).reverse());
    const g = [prof(tun, [], -192, 382), prof(wide(tun), [], -250, 62), prof(wide(o), [], -254, 5, 1), prof(og, [], -192, 4), prof(o, [], 185, 5, 1), plan(rrect(-196, -97, 192, 97, 6), [rrect(-190, -86, 184, 86, 5)], 336.5, 7)];
    for (const z of [-46, 46]) g.push(box(-235, 395, z - 8, 175, 400, z + 8));
    g.push(box(-160, 395, -18, 160, 399, 18), cylY(160, 394, 408, 48, 21));
    more(add('headcover', 'alu2', g, [0, HV, 0]), 'steel', [-150, -80, 0, 80, 150].flatMap(x => [-92, 92].map(z => boltY(x, 344, z, 3, 16, true))));
    add('covergasket', 'gasket', plan([[-250, -112], [-190, -112], [-190, -90], [188, -90], [188, 90], [-190, 90], [-190, 112], [-250, 112]], [[[-246, -107], [-195, -107], [-195, -85], [183, -85], [183, 85], [-195, 85], [-195, 107], [-246, 107]]], 334.4, 2.4), [0, HV - 60, 0]);
    more(add('fillercap', 'black', [cylY(160, 408, 420, 48, 20, 19, 24), box(144, 420, 45, 176, 430, 51)], [0, HV + 80, 0]), 'rubber', ringY(12, 19, 405, 408, 26).translate(160, 0, 48));
    more(add('pcv', 'steel', [cylZ(-10, 372, -96, -84, 8, 8, 6)], [0, HV, -130]), 'black', [cylZ(-10, 372, -112, -96, 5.5), cylX(-10, 14, 372, -110, 4.5)]);
    const hook = (x, z, s) => tube([[x, 262, z], [x, 300, z], [x, 345, z + s * 4], [x - 9, 362, z + s * 4], [x - 6, 378, z + s * 4], [x + 8, 376, z + s * 4]], 4.5, 40, 10);
    more(add('hanger', 'dark', hook(-182, -96, -1), [0, HY, -150]), 'steel', cylZ(-182, 266, -106, -90, 6, 6, 6));
    more(add('hanger', 'dark', hook(180, 96, 1), [0, HY, 150]), 'steel', cylZ(180, 266, 90, 106, 6, 6, 6));
  })();

  /* ================= หัวเทียน คอยล์ ================= */
  (function () {
    const a = [], b = [], c = [], d = [];
    CYL.forEach(x => {
      a.push(cylY(x, 230, 249, 0, 7), cylY(x, 249, 252, 0, 10), cylY(x, 252, 261, 0, 9.2, 9.2, 6), cylY(x, 226, 230, 0, 1.4), box(x - 1.5, 222.5, -6, x + 1.5, 224, 1), box(x - 1.5, 222.5, -7, x + 1.5, 231, -5.5));
      b.push(lathe([[0, 261], [6, 261], [5.4, 285], [4, 287], [0, 287]], 20).translate(x, 0, 0));
      c.push(cylY(x, 285, 390, 0, 9), box(x - 15, 398, -17, x + 15, 420, 20), box(x - 9, 402, 20, x + 9, 418, 38), box(x + 14, 399, -8, x + 32, 404, 8));
      d.push(boltY(x + 25, 404, 0, 3, 14, true), cylY(x, 287, 291, 0, 3));
    });
    more(add('plug', 'steel', a, [0, HC + 90, 0]), 'ceramic', b); more(add('coil', 'black', c, [0, HV + 95, 0]), 'steel', d);
  })();

  /* ================= ท่อไอดี เชื้อเพลิง ================= */
  (function () {
    const g = [];
    CYL.forEach(x => g.push(tube([[x, 262, 92], [x, 252, 122], [x, 238, 160], [x, 244, 204], [x, 282, 226], [x, 326, 214], [x + 3, 352, 180], [x + 6, 356, 158]], 19, 46, 20)));
    g.push(plan(rrect(-165, 128, 166, 176, 20), [], 334, 42, 6), cylX(162, 190, 354, 152, 27), ext(shape(rrect(-164, 240, 164, 284, 14), CYL.map(x => rrect(x - 22, 248, x + 22, 276, 13))), 9).translate(0, 0, 91));
    for (const x of [-88, 0, 88]) g.push(box(x - 3, 242, 150, x + 3, 340, 156));
    add('intake', 'black', g, [0, HY - 150, 330]);
    add('intakegasket', 'copper', CYL.map(x => ext(shape(rrect(x - 27, 244, x + 27, 280, 15), [rrect(x - 23, 248, x + 23, 276, 13)]), 2).translate(0, 0, 89)), [0, HY - 100, 190]);
    const t = add('throttle', 'alu', [ringX(26, 32, 190, 232, 40).translate(0, 354, 152), prof(rrect(116, 318, 188, 390, 8), [circ(152, 354, 26, 32)], 190, 6), box(200, 318, 110, 226, 344, 126)], [130, HY - 150, 330]);
    more(t, 'bronze', cylX(-1, 1, 0, 0, 25.5).rotateZ(.35).translate(212, 354, 152)); more(t, 'black', [box(198, 366, 176, 226, 390, 196), cylZ(212, 354, 108, 196, 4)]);
    const tilt = q => q.rotateX(.62), inj = [], inm = [];
    CYL.forEach(x => { inj.push(tilt(cylY(0, 14, 40, 0, 8)).translate(x, 283, 90), tilt(box(-6, 24, 6, 6, 36, 20)).translate(x, 283, 90)); inm.push(tilt(cylY(0, -8, 14, 0, 5)).translate(x, 283, 90), tilt(cylY(0, 40, 50, 0, 5.5)).translate(x, 283, 90)); });
    more(add('injector', 'yellow', inj, [0, HY + 40, 170]), 'steel', inm);
    add('fuelrail', 'steel', [cylX(-158, 166, 330, 122, 9), box(-90, 318, 100, -84, 330, 122), box(84, 318, 100, 90, 330, 122), cylX(-172, -158, 330, 122, 6)], [0, HY + 80, 240]);
  })();
  (function () {
    const g = [], E = [[-8, 128, -178], [-3, 112, -186], [3, 112, -176], [8, 128, -170]];
    CYL.forEach((x, i) => g.push(tube([[x, 256, -92], [x, 252, -122], [x * .72, 222, -158], [x * .3, 172, -178], [E[i][0], E[i][1], E[i][2]]], 16.5, 46, 18)));
    g.push(ext(shape(rrect(-164, 234, 164, 278, 12), CYL.map(x => rrect(x - 20, 244, x + 20, 268, 12))), 8).translate(0, 0, -98));
    g.push(lathe([[34, 128], [40, 118], [40, 40], [30, 26], [30, 14], [46, 14], [46, 6], [24, 6], [24, 26], [34, 42], [34, 116], [28, 128]], 36).translate(0, 0, -178));
    add('exhaust', 'iron', g, [0, HY - 150, -240]);
    add('exgasket', 'steel', ext(shape(rrect(-164, 234, 164, 278, 12), CYL.map(x => rrect(x - 21, 243, x + 21, 269, 12))), 1.4).translate(0, 0, -90.4), [0, HY - 100, -150]);
    const s = arc(-150, 205, 82, PI * .62, PI * 1.12, 16); // โค้งครอบท่อ
    add('heatshield', 'alu', [prof(s.concat(s.slice().reverse().map(p => [p[0] + 1.6 * (p[0] < -200 ? 1 : .6), p[1] - 1.2])), [], -140, 280)], [0, HY - 150, -420]);
    more(add('o2', 'steel', [cylZ(0, 84, -238, -216, 9, 9, 6), cylZ(0, 84, -262, -238, 7)], [0, HY - 150, -330]), 'black', tube([[0, 84, -260], [10, 100, -276], [40, 140, -276]], 3, 20, 8));
  })();

  /* ================= สายพานและอุปกรณ์ไฟฟ้า ================= */
  const ALT = [156, 172], IDL = [24, 138];
  (function () {
    const path = loop([[0, 0, 72, 1], [PUMP[0], PUMP[1], 38, 1], [ALT[0], ALT[1], 28, 1], [IDL[0], IDL[1], 25, -1]]);
    const N = 260, pos = [], idx = [], X0 = -287, X1b = -266;
    for (let i = 0; i <= N; i++) { const c = path.at(i / N * path.L * .99999), nx = Math.sin(c[2]), ny = -Math.cos(c[2]); for (const [x, o] of [[X0, 0], [X1b, 0], [X1b, 4], [X0, 4]]) pos.push(x, c[1] + ny * o, c[0] + nx * o); }
    for (let i = 0; i < N; i++) for (let k = 0; k < 4; k++) { const a = i * 4 + k, b = i * 4 + (k + 1) % 4; idx.push(a, b, a + 4, b, b + 4, a + 4); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); const f = g.toNonIndexed(); f.computeVertexNormals();
    node('belt', [-560, 0, 0]).add(new T.Mesh(f, mat('belt', 'rubber')));
    const q = node('belttens', [-500, 90, -70]), p = new T.Group(); p.position.set(0, IDL[1], IDL[0]); p.add(new T.Mesh(latheX([[7, -289], [23.5, -289], [24.8, -287], [24.8, -266], [23.5, -264], [7, -264], [7, -289]], 40), mat('belttens', 'black'))); q.add(p); pspin.push([p, -72 / 25]);
    more(q, 'alu2', [prof([[14, 146], [34, 130], [-8, 92], [-30, 104]], [], -263, 7), cylX(-268, -254, 98, -20, 15), cylX(-292, -260, IDL[1], IDL[0], 5)]); more(q, 'dark', cylX(-272, -268, 98, -20, 8, 8, 6));
  })();
  (function () {
    const [z, y] = ALT, dir = [-90, 0, 260];
    const g = [latheX([[0, -256], [42, -256], [56, -248], [58, -240], [58, -208], [0, -208]], 48), latheX([[0, -194], [58, -194], [58, -176], [50, -162], [0, -162]], 48)].map(q => q.translate(0, y, z));
    g.push(box(-250, y - 78, z - 10, -236, y - 50, z + 10), box(-196, y - 78, z - 10, -182, y - 50, z + 10), box(-250, y + 48, z - 30, -238, y + 66, z - 12));
    const w = add('alternator', 'alu', g, dir); more(w, 'copper', latheX([[50, -208], [57, -208], [57, -194], [50, -194], [50, -208]], 48).translate(0, y, z));
    more(w, 'black', [box(-168, y - 24, z - 30, -154, y + 24, z + 20), ...Array.from({ length: 16 }, (_, i) => box(-257, 24, -1.6, -254, 44, 1.6).rotateX(i * PI / 8).translate(0, y, z))]);
    const n = node('alternator', dir), p = new T.Group(); p.position.set(0, y, z); p.add(new T.Mesh(merge([latheX([[0, -290], [22, -290], [27, -288], [27, -265], [0, -265]], 36), cylX(-298, -290, 0, 0, 10, 10, 6)]), mat('alternator', 'dark'))); n.add(p); pspin.push([p, 72 / 27]);
  })();
  (function () {
    const z = 126, y = 78, w = add('starter', 'dark', [cylX(60, 150, y, z, 34), cylX(52, 60, y, z, 30), cylX(82, 148, y + 50, z + 8, 20)], [0, -40, 280]);
    more(w, 'alu', [latheX([[0, 150], [36, 150], [40, 158], [40, 178], [30, 186], [14, 196], [0, 196]], 36).translate(0, y, z), box(172, y - 12, z - 58, 180, y + 12, z + 58), cylX(148, 164, y + 50, z + 8, 22)]);
    more(w, 'bronze', [prof(gear(9, 11, 7), [], 198, 14).translate(0, y, z), cylX(74, 82, y + 56, z + 8, 4), cylX(74, 82, y + 42, z + 8, 4)]);
  })();
  (function () {
    const s = (id, geoB, geoS, dir) => more(add(id, 'black', geoB, dir), 'steel', geoS);
    s('ckp', [cylZ(-234, 8, -112, -86, 9), box(-242, 2, -128, -226, 16, -110)], [cylZ(-234, 8, -86, -40, 5)], [-330, 0, -110]);
    s('cmp', [cylZ(161, 330, 98, 116, 9), box(153, 332, 104, 169, 346, 118)], [cylZ(161, 330, 70, 98, 6)], [0, HY, 130]);
    s('knock', [cylZ(20, 162, 76, 90, 13), box(12, 172, 78, 28, 192, 90)], [cylZ(20, 162, 66, 76, 6), cylZ(20, 162, 90, 96, 7, 7, 6)], [0, 0, 150]);
    s('ect', [cylX(200, 220, 262, -30, 8), box(214, 256, -36, 230, 268, -24)], [cylX(180, 200, 262, -30, 7)], [90, HY, 0]);
    s('oilsw', [cylZ(-30, 60, 98, 116, 9)], [cylZ(-30, 60, 74, 98, 7), cylZ(-30, 60, 94, 99, 11, 11, 6)], [0, 0, 140]);
  })();

  /* ---- แก๊สในกระบอก ---- */
  const gas = CYL.map(x => { const m = new T.Mesh(new T.CylinderGeometry(BORE - 1, BORE - 1, 1, 36), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false })); m.position.x = x; m.visible = false; m.userData.gas = true; m.raycast = () => {}; root.add(m); return m; });
  const GAS = [[0x4aa3df, .32], [0x8f7be0, .42], [0xff7a1a, .75], [0x8a8f94, .4]];

  /* ================= การเคลื่อนไหว ================= */
  const state = { theta: 0 };
  function pose(th, showGas) {
    state.theta = th;
    spin.forEach(p => { p.rotation.x = th; });
    pistonSets.forEach(({ i, up, rod }) => {
      const a = th + PHASE[i], y = CR * Math.cos(a), z = CR * Math.sin(a), py = y + Math.sqrt(ROD * ROD - z * z), r = Math.asin(-z / ROD);
      up.forEach(q => { q.position.y = py; }); rod.forEach(q => { q.position.y = y; q.position.z = z; q.rotation.x = r; });
      const crown = py + 30, m = gas[i], st = stroke(i, th); m.visible = !!showGas;
      if (showGas) { const h = Math.max(2, 231 - crown); m.scale.y = h; m.position.y = crown + h / 2; m.material.color.setHex(GAS[st.k][0]); m.material.opacity = GAS[st.k][1] * (st.k === 2 ? 1 - st.f * .75 : 1); }
    });
    cams.forEach(p => { p.rotation.x = th / 2; }); camSpin.forEach(p => { p.rotation.x = th / 2; });
    valves.forEach(v => { const l = lift((th + CYCLE[v.ci] - peakOf(v.s)) / 2); v.move.forEach(q => { q.position.y = -l; }); v.spring.scale.y = 1 - l / 33.6; });
    pspin.forEach(([p, k]) => { p.rotation.x = th * k; }); animated.forEach(f => f(th)); placeChain(th);
  }
  function stroke(i, th) { let c = (th + CYCLE[i]) % (4 * PI); if (c < 0) c += 4 * PI; const k = Math.min(3, Math.floor(c / PI + 1e-9)); return { k, f: c / PI - k }; }

  pose(0, false); root.updateMatrixWorld(true);
  nodes.forEach(n => { n.box = new T.Box3().setFromObject(n.wrap, true); n.center = n.box.getCenter(V(0, 0, 0)); });
  function explode(e) { nodes.forEach(n => n.wrap.position.copy(n.dir).multiplyScalar(e)); }

  return { root, nodes, mats, pose, stroke, explode, state, chainMesh };
})();
