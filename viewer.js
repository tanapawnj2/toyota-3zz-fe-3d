/* การแสดงผลและการโต้ตอบ */
(function () {
  const T = THREE, $ = s => document.querySelector(s), E = Engine;
  const stage = $('#stage'), info = $('#info'), list = $('#list');
  const S = { sel: null, iso: false, sys: null, mode: 'solid', ex: 0, play: false, rpm: 22, labels: true, bySys: false, hidden: new Set() };

  /* ---- ฉาก ---- */
  let renderer;
  try { renderer = new T.WebGLRenderer({ antialias: true, alpha: true }); }
  catch (e) { stage.insertAdjacentHTML('beforeend', '<p style="padding:24px">เบราว์เซอร์นี้เปิด WebGL ไม่ได้ จึงแสดงโมเดล 3D ไม่ได้ ลองเปิดด้วย Chrome หรือ Edge ที่เปิดการเร่งด้วยฮาร์ดแวร์</p>'); }
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(32, 1, 10, 12000);
  scene.add(E.root);
  if (renderer) {
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); renderer.localClippingEnabled = true;
    renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.12;
    stage.prepend(renderer.domElement);
    renderer.domElement.tabIndex = 0; renderer.domElement.setAttribute('aria-label', 'โมเดล 3D เครื่อง 3ZZ-FE');
    // แสงสะท้อนแบบห้องอู่ มีโคมยาวด้านบน
    const room = new T.Scene(); room.background = new T.Color(0x5b656d);
    const lamp = (x, y, z, w, h, d, i) => { const m = new T.Mesh(new T.BoxGeometry(w, h, d), new T.MeshBasicMaterial({ color: new T.Color(i, i, i) })); m.position.set(x, y, z); room.add(m); };
    lamp(-4, 9, 0, 1.2, .2, 14, 9); lamp(4, 9, 0, 1.2, .2, 14, 9); lamp(0, 2, 12, 12, 5, .2, 1.6); lamp(-12, 3, 0, .2, 5, 10, 1.8); lamp(12, 1, -4, .2, 6, 10, 1); lamp(0, -9, 0, 20, .2, 20, .25);
    const pm = new T.PMREMGenerator(renderer); scene.environment = pm.fromScene(room, .03).texture;
  }
  scene.add(new T.HemisphereLight(0xffffff, 0x77808a, .7));
  const key = new T.DirectionalLight(0xffffff, 1.7); key.position.set(-500, 1100, 900); scene.add(key);
  const back = new T.DirectionalLight(0xdfe9f2, .9); back.position.set(600, 400, -900); scene.add(back);
  const ctl = renderer ? new T.OrbitControls(cam, renderer.domElement) : null;
  if (ctl) { ctl.enableDamping = true; ctl.dampingFactor = .12; ctl.minDistance = 90; ctl.maxDistance = 9000; }
  const HOME = new T.Vector3(-.62, .42, .95).normalize();
  const CUTV = new T.Vector3(-.42, .2, 1).normalize();
  const clip = [new T.Plane(new T.Vector3(0, 0, -1), .01)];

  /* ---- จัดมุมกล้อง ---- */
  let tween = null, dirty = true;
  const v = new T.Vector3(), bb = new T.Box3(), tb = new T.Box3();
  function fit(ids, opt = {}) {
    bb.makeEmpty();
    E.nodes.forEach(n => { if (ids ? ids.includes(n.id) : shown(n.id)) { tb.copy(n.box).translate(v.copy(n.dir).multiplyScalar(S.ex)); bb.union(tb); } });
    if (bb.isEmpty()) return;
    const c = bb.getCenter(new T.Vector3()), dir = opt.dir ? opt.dir.clone() : cam.position.clone().sub(ctl.target).normalize();
    const r = new T.Vector3().crossVectors(new T.Vector3(0, 1, 0), dir).normalize(), u = new T.Vector3().crossVectors(dir, r);
    const tv = Math.tan(cam.fov * Math.PI / 360), th = tv * cam.aspect; let d = 0;
    for (let i = 0; i < 8; i++) { v.set(i & 1 ? bb.max.x : bb.min.x, i & 2 ? bb.max.y : bb.min.y, i & 4 ? bb.max.z : bb.min.z).sub(c); const f = v.dot(dir); d = Math.max(d, Math.abs(v.dot(r)) / th + f, Math.abs(v.dot(u)) / tv + f); }
    d = Math.max(d * 1.03, opt.min || 160);
    const to = { t: c, p: c.clone().addScaledVector(dir, d) };
    if (opt.now || matchMedia('(prefers-reduced-motion:reduce)').matches) { ctl.target.copy(to.t); cam.position.copy(to.p); ctl.update(); tween = null; }
    else tween = { t0: ctl.target.clone(), p0: cam.position.clone(), ...to, k: 0 };
    dirty = true;
  }

  /* ---- สถานะการมองเห็น ---- */
  const cutOf = id => S.sys ? (PARTS[id].cut === 'clip' ? 'clip' : null) : PARTS[id].cut;
  function shown(id) {
    if (S.hidden.has(id) || (S.sys && PARTS[id].sys !== S.sys)) return false;
    return !(S.mode === 'cut' && cutOf(id) === 'hide' && id !== S.sel);
  }
  const ghost = id => S.iso && S.sel && id !== S.sel;
  const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  function paint() {
    const acc = new T.Color(css('--accent'));
    E.nodes.forEach(n => { n.wrap.visible = shown(n.id); });
    for (const id in E.mats) {
      const sel = id === S.sel, g = ghost(id), x = S.mode === 'xray' && PARTS[id].cut && !sel;
      const op = g ? .07 : x ? .13 : 1, cl = S.mode === 'cut' && cutOf(id) === 'clip' && !(sel && S.iso);
      E.mats[id].forEach(m => {
        m.color.set(S.bySys ? SYSTEMS[PARTS[id].sys].color : m.userData.base);
        if (S.bySys && m !== E.mats[id][0]) m.color.offsetHSL(0, -.1, -.12);
        const tr = op < 1; if (m.transparent !== tr) { m.transparent = tr; m.needsUpdate = true; }
        m.opacity = op; m.depthWrite = !tr;
        const want = cl ? clip : null; if (m.clippingPlanes !== want) { m.clippingPlanes = want; m.needsUpdate = true; }
        m.emissive.copy(sel ? acc : new T.Color(0)); m.emissiveIntensity = sel ? .55 : 0;
      });
    }
    pose(); dirty = true; visSoon();
  }
  const gasOn = () => S.mode !== 'solid' && S.ex === 0 && !S.iso && (!S.sys || S.sys === 'piston');
  function pose() { E.pose(E.state.theta, gasOn()); cyc(); }

  /* ---- หาแผ่นที่คลิก ---- */
  const ray = new T.Raycaster(), m2 = new T.Vector2();
  const idOf = o => { while (o && !o.userData.id) o = o.parent; return o && o.userData.id; };
  function cast(nx, ny) {
    ray.setFromCamera(m2.set(nx, ny), cam);
    const objs = E.nodes.filter(n => n.wrap.visible && !ghost(n.id) && !(S.mode === 'xray' && PARTS[n.id].cut && n.id !== S.sel)).map(n => n.wrap);
    for (const h of ray.intersectObjects(objs, true)) { const m = h.object.material; if (m.clippingPlanes && h.point.z > 0) continue; return idOf(h.object); }
    return null;
  }
  const ndc = e => { const r = stage.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2, e.clientX - r.left, e.clientY - r.top]; };

  /* ---- เลือกชิ้นส่วน ---- */
  function select(id, from) {
    S.sel = id;
    if (!id) S.iso = false;
    if (id) { S.hidden.delete(id); if (S.sys && PARTS[id].sys !== S.sys) setSys(null, true); }
    if (from === 'list') { S.iso = true; paint(); fit([id], { min: 620 }); } else paint();
    list.querySelectorAll('button').forEach(b => b.setAttribute('aria-current', b.dataset.id === id));
    const b = id && list.querySelector(`[data-id="${id}"]`);
    if (b && from !== 'list' && innerWidth > 900) b.scrollIntoView({ block: 'nearest' });
    showInfo();
  }
  function showInfo() {
    const id = S.sel, p = PARTS[id], hid = S.hidden.size ? `<button class="btn" data-a="all">แสดงชิ้นที่ซ่อน (${S.hidden.size})</button>` : '';
    if (!p) {
      info.innerHTML = `<div><h2>แตะชิ้นส่วนเพื่อดูรายละเอียด</h2><p class="en">มี ${Object.keys(PARTS).length} รายการในโมเดลนี้</p></div>
      <dl><dt>รุ่นเครื่อง</dt><dd>3ZZ-FE 4 สูบ 16 วาล์ว VVT-i</dd><dt>ปริมาตร</dt><dd>1,598 ซีซี</dd><dt>กระบอกสูบ × ช่วงชัก</dt><dd>79.0 × 81.5 มม.</dd><dt>ลำดับจุดระเบิด</dt><dd>1-3-4-2</dd></dl>
      <section><h3>ลองเริ่มจาก</h3><ol><li>กด <b>ผ่าครึ่ง</b> แล้วกด <b>เดินเครื่อง</b> เพื่อดูลูกสูบ วาล์ว และโซ่ทำงาน</li><li>เลื่อน <b>แยกชิ้น</b> เพื่อดึงชิ้นส่วนออกจากกัน</li><li>เลือกระบบด้านบน แล้วแยกชิ้นเพื่อดูชิ้นเล็กชัดขึ้น</li></ol></section>
      <div class="acts">${hid}</div>
      <p class="note">รายการชิ้นส่วนและค่าซ่อมมาจากคู่มือ RM823E และ RM1099E ส่วนหน้าที่และอาการเสียเป็นความรู้ช่างทั่วไป รูปทรงเป็นแบบจำลองเพื่อการเรียนรู้ ห้ามใช้วัดขนาด</p>`;
      return;
    }
    const sys = SYSTEMS[p.sys], rows = [['จำนวน', p.qty]].concat(p.code ? [['รหัสในภาพแยกชิ้น', p.code]] : [], p.spec, [['หน้าในไฟล์ PDF', p.page]]);
    info.innerHTML = `<div><p class="sys"><i class="dot" style="--c:${sys.color}"></i>${sys.th}</p><h2>${p.th}</h2><p class="en" lang="en">${p.en}</p></div>
      <section><h3>หน้าที่</h3><p>${p.fn}</p></section><section><h3>ทำงานร่วมกับอะไร</h3><p>${p.link}</p></section><section><h3>อาการเมื่อเสียหรือเสื่อม</h3>${p.bad.map(b => `<p>${b}</p>`).join('')}</section>
      <dl>${rows.map(r => `<dt>${r[0]}</dt><dd>${r[1]}</dd>`).join('')}</dl>
      <div class="acts"><button class="btn" data-a="iso" aria-pressed="${S.iso}">ดูเฉพาะชิ้นนี้</button><button class="btn" data-a="zoom">ซูมไปที่ชิ้นนี้</button><button class="btn" data-a="hide">ซ่อนชิ้นนี้</button>${hid}<button class="btn" data-a="none">ยกเลิกการเลือก</button></div>`;
  }
  info.addEventListener('click', e => {
    const a = e.target.dataset.a; if (!a) return;
    if (a === 'iso') { S.iso = !S.iso; paint(); fit(S.iso ? [S.sel] : null, S.iso ? { min: 620 } : {}); }
    if (a === 'zoom') { fit([S.sel], { min: 260 }); return; }
    if (a === 'hide') { S.hidden.add(S.sel); select(null); return; }
    if (a === 'all') { S.hidden.clear(); paint(); }
    if (a === 'none') { select(null); fit(); return; }
    showInfo();
  });

  /* ---- รายชื่อและระบบ ---- */
  function buildList() {
    const q = $('#q').value.trim().toLowerCase(); let h = '';
    for (const s in SYSTEMS) {
      const it = Object.entries(PARTS).filter(([, p]) => p.sys === s && (!q || (p.th + p.en + (p.code || '')).toLowerCase().includes(q)));
      if (it.length) h += `<h3><i class="dot" style="--c:${SYSTEMS[s].color}"></i>${SYSTEMS[s].th}</h3>` + it.map(([id, p]) => `<button data-id="${id}" aria-current="${id === S.sel}">${p.th}<small lang="en">${p.en}</small></button>`).join('');
    }
    list.innerHTML = h || '<p id="none">ไม่พบชิ้นส่วนที่ตรงกับคำค้น ลองพิมพ์ให้สั้นลง</p>';
  }
  $('#q').addEventListener('input', buildList);
  list.addEventListener('click', e => { const b = e.target.closest('button'); if (b) { select(b.dataset.id, 'list'); if (innerWidth <= 900) $('main').scrollIntoView({ behavior: 'smooth' }); } });
  $('#chips').innerHTML = '<button data-s="">ทั้งเครื่อง</button>' + Object.entries(SYSTEMS).map(([k, s]) => `<button data-s="${k}"><i class="dot" style="--c:${s.color}"></i>${s.th}</button>`).join('');
  function setSys(s, quiet) {
    S.sys = s || null; $('#chips').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.s === (s || '')));
    if (quiet) return; if (S.sel && S.sys && PARTS[S.sel].sys !== S.sys) S.sel = null; S.iso = false; paint(); showInfo(); buildList(); fit();
  }
  $('#chips').addEventListener('click', e => { const b = e.target.closest('button'); if (b) setSys(b.dataset.s); });

  /* ---- แถบควบคุม ---- */
  function setEx(x) { S.ex = x; $('#ex').value = Math.round(x * 100); $('#exO').textContent = Math.round(x * 100) + '%'; E.explode(x); pose(); if (ctl) fit(S.iso && S.sel ? [S.sel] : null, S.iso ? { min: 620 } : {}); visSoon(); }
  $('#ex').addEventListener('input', e => setEx(e.target.value / 100));
  const rpmTxt = () => { $('#rpmO').textContent = S.rpm + ' rpm'; };
  $('#rpm').addEventListener('input', e => { S.rpm = +e.target.value; rpmTxt(); }); rpmTxt();
  function setPlay(p) { S.play = p; $('#play').textContent = p ? 'หยุดเครื่อง' : 'เดินเครื่อง'; $('#play').setAttribute('aria-pressed', p); cyc(); dirty = true; if (!p) visSoon(); }
  $('#play').addEventListener('click', () => setPlay(!S.play));
  $('#mode').addEventListener('click', e => { const m = e.target.dataset.m; if (!m) return; S.mode = m; $('#mode').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.m === m)); paint(); if (m === 'cut' && !S.iso) fit(null, { dir: CUTV }); });
  const tog = (id, k, f) => $(id).addEventListener('click', e => { S[k] = !S[k]; e.currentTarget.setAttribute('aria-pressed', S[k]); f(); });
  tog('#lab', 'labels', () => { dirty = true; visSoon(); }); tog('#col', 'bySys', paint);
  $('#home').addEventListener('click', () => { S.sel = null; S.iso = false; S.hidden.clear(); $('#q').value = ''; setSys(null, true); S.mode = 'solid'; $('#mode').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.m === 'solid')); buildList(); setEx(0); paint(); showInfo(); fit(null, { dir: HOME }); });

  /* ---- จังหวะแต่ละสูบ ---- */
  const ST = ['ดูด', 'อัด', 'ระเบิด', 'คาย'], SC = ['#4aa3df', '#8f7be0', '#ff7a1a', '#8a8f94'];
  $('#cyc').innerHTML = [1, 2, 3, 4].map(i => `<div>สูบ ${i}<b></b></div>`).join('') + '<p></p>';
  const cd = [...$('#cyc').querySelectorAll('div')];
  function cyc() {
    $('#cyc').classList.toggle('show', S.play || S.mode !== 'solid');
    cd.forEach((d, i) => { const k = E.stroke(i, E.state.theta).k; if (d.dataset.k !== '' + k) { d.dataset.k = k; d.lastChild.textContent = ST[k]; d.style.setProperty('--s', SC[k]); } });
    $('#cyc p').textContent = 'ข้อเหวี่ยง ' + Math.floor(E.state.theta * 180 / Math.PI % 720) + '° จาก 720°';
  }

  /* ---- ป้ายชื่อ ---- */
  const lbBox = $('#labels'), lb = {}; let visSet = new Map(), visT = 0;
  for (const id in PARTS) { const b = document.createElement('button'); b.className = 'lb'; b.textContent = PARTS[id].th; b.style.setProperty('--c', SYSTEMS[PARTS[id].sys].color); b.tabIndex = -1; b.hidden = true; b.onclick = () => select(id); lbBox.append(b); lb[id] = b; }
  // วาดภาพรหัสชิ้นส่วนขนาดเล็ก แล้ววางป้ายตรงจุดที่มองเห็นชิ้นนั้นจริง
  const IDS = Object.keys(PARTS), idMat = {}, rt = new T.WebGLRenderTarget(4, 4);
  IDS.forEach((id, i) => { idMat[id] = [0, 1].map(k => { const m = new T.MeshBasicMaterial({ side: T.DoubleSide, clippingPlanes: k ? clip : null }); m.color.setRGB((i + 1) / 255, 0, 0); return m; }); });
  function scan() {
    const w = 360, h = Math.max(40, Math.round(w / cam.aspect)), old = [], px = new Uint8Array(w * h * 4), chainCol = E.chainMesh.instanceColor;
    rt.setSize(w, h); E.chainMesh.instanceColor = null;
    E.nodes.forEach(n => { const v0 = n.wrap.visible, skip = !v0 || ghost(n.id) || (S.mode === 'xray' && PARTS[n.id].cut && n.id !== S.sel);
      n.wrap.visible = !skip; n.wrap.traverse(o => { if (o.isMesh) { old.push([o, o.material]); o.material = idMat[n.id][o.material.clippingPlanes ? 1 : 0]; } }); old.push([n.wrap, null, v0]); });
    const gasV = E.root.children.filter(o => o.userData.gas && o.visible); gasV.forEach(o => { o.visible = false; });
    const env = scene.environment; scene.environment = null;
    renderer.setRenderTarget(rt); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(scene, cam); renderer.readRenderTargetPixels(rt, 0, 0, w, h, px); renderer.setRenderTarget(null);
    scene.environment = env; gasV.forEach(o => { o.visible = true; }); E.chainMesh.instanceColor = chainCol; old.forEach(([o, m, vis]) => { if (m) o.material = m; else o.visible = vis; });
    const acc = {}; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const k = px[(y * w + x) * 4]; if (k) (acc[k] || (acc[k] = [])).push(x, y); }
    const out = new Map();
    for (const k in acc) { const a = acc[k], n = a.length / 2, id = IDS[k - 1]; if (n < 5 && id !== S.sel) continue; let sx = 0, sy = 0; for (let i = 0; i < a.length; i += 2) { sx += a[i]; sy += a[i + 1]; } sx /= n; sy /= n;
      let b = 1e9, bx = 0, by = 0; for (let i = 0; i < a.length; i += 2) { const d = (a[i] - sx) ** 2 + (a[i + 1] - sy) ** 2; if (d < b) { b = d; bx = a[i]; by = a[i + 1]; } }
      out.set(id, { x: (bx + .5) / w, y: 1 - (by + .5) / h, n }); }
    return out;
  }
  function visSoon() { visSet = new Map(); clearTimeout(visT); visT = setTimeout(() => { if (!renderer || S.play || !S.labels || tween) return; visSet = scan(); dirty = true; }, 160); }
  function labels() {
    const W = stage.clientWidth, H = stage.clientHeight, used = [], max = W < 600 ? 12 : 40, on = new Set(); let c = 0;
    if ($('#cyc').classList.contains('show')) used.push([0, 0, W < 600 ? 250 : 290, 92]);
    const show = S.labels && !S.play ? visSet : new Map();
    const ord = [...show.entries()].sort((a, b) => (b[0] === S.sel) - (a[0] === S.sel) || b[1].n - a[1].n);
    for (const [id, n] of ord) {
      if (c >= max) break;
      const w = PARTS[id].th.replace(/[\u0E31\u0E34-\u0E3A\u0E47-\u0E4E]/g, '').length * 7.2 + 18, h = 23;
      const x = Math.max(4, Math.min(W - w - 4, n.x * W - w / 2)), y = Math.max(4, Math.min(H - h - 4, n.y * H - h / 2));
      if (used.some(u => x < u[0] + u[2] + 3 && x + w + 3 > u[0] && y < u[1] + u[3] + 2 && y + h + 2 > u[1])) continue;
      used.push([x, y, w, h]); lb[id].style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; lb[id].classList.toggle('on', id === S.sel); on.add(id); c++;
    }
    for (const id in lb) lb[id].hidden = !on.has(id);
  }

  /* ---- เมาส์และนิ้ว ---- */
  if (renderer) {
    const cv = renderer.domElement; let dn = null, hv = 0;
    cv.addEventListener('pointerdown', e => { dn = [e.clientX, e.clientY, e.button]; tween = null; });
    cv.addEventListener('pointerup', e => { if (dn && dn[2] === 0 && Math.hypot(e.clientX - dn[0], e.clientY - dn[1]) < 6) { const n = ndc(e); select(cast(n[0], n[1])); } dn = null; });
    cv.addEventListener('wheel', () => { tween = null; }, { passive: true });
    cv.addEventListener('pointermove', e => { if (e.pointerType !== 'mouse' || e.buttons || S.play) { $('#tip').style.display = 'none'; return; } if (hv) return; hv = requestAnimationFrame(() => { hv = 0; const n = ndc(e), id = cast(n[0], n[1]), t = $('#tip'); cv.style.cursor = id ? 'pointer' : 'grab'; t.style.display = id ? 'block' : 'none'; if (id) { t.textContent = PARTS[id].th; const w = t.offsetWidth; t.style.left = Math.min(n[2] + 14, stage.clientWidth - w - 6) + 'px'; t.style.top = Math.max(4, n[3] - 34) + 'px'; } }); });
    cv.addEventListener('pointerleave', () => { $('#tip').style.display = 'none'; });
    ctl.addEventListener('change', () => { dirty = true; visSoon(); });
    const size = () => { const w = stage.clientWidth, h = stage.clientHeight; if (!w || !h) return; renderer.setSize(w, h); cam.aspect = w / h; cam.updateProjectionMatrix(); dirty = true; };
    let first = true; new ResizeObserver(() => { size(); if (first) { first = false; ctl.target.set(0, 150, 0); cam.position.copy(HOME).multiplyScalar(1500); fit(null, { dir: HOME, now: true }); } visSoon(); }).observe(stage);
    const face = $('#face'); let last = performance.now();
    (function loop(now) {
      requestAnimationFrame(loop); const dt = Math.min(.05, (now - last) / 1000 || 0); last = now;
      if (tween) { tween.k = Math.min(1, tween.k + dt / .55); const k = 1 - (1 - tween.k) ** 3; ctl.target.lerpVectors(tween.t0, tween.t, k); cam.position.lerpVectors(tween.p0, tween.p, k); if (tween.k === 1) { tween = null; visSoon(); } dirty = true; }
      ctl.update();
      if (S.play) { E.pose((E.state.theta + dt * S.rpm / 60 * 2 * Math.PI) % (Math.PI * 720), gasOn()); cyc(); dirty = true; }
      if (!dirty) return; dirty = false;
      const d = v.copy(cam.position).sub(ctl.target); const ax = Math.abs(d.x) > Math.abs(d.z) ? (d.x < 0 ? 'ฝั่งโซ่ราวลิ้น' : 'ฝั่งเกียร์') : (d.z > 0 ? 'ด้านหน้ารถ (ฝั่งไอดี)' : 'ด้านผนังห้องเครื่อง (ฝั่งไอเสีย)');
      face.textContent = 'กำลังมองจาก' + ax; renderer.render(scene, cam); labels();
    })(last);
  }
  matchMedia('(prefers-color-scheme:dark)').addEventListener('change', paint);
  new MutationObserver(paint).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  buildList(); setSys(null, true); paint(); showInfo();
  window.viewer = { S, select, setEx, setPlay, setSys, fit, cam, ctl };
})();
