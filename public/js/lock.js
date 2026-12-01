// 진국어연구소 · 화면 잠금 (3×3 패턴)
// - 처음 열면 사용자가 직접 패턴을 정한다(두 번 그려 확인, 점 4개 이상).
// - 패턴은 무작위 소금값과 함께 SHA-256 해시로만 이 브라우저에 저장한다(원래 순서는 저장하지 않음).
// - 앱을 열 때마다, 「잠그기」를 누를 때, 정한 시간 동안 손대지 않을 때 잠긴다.
// - 5번 틀리면 30초 기다린다. 키보드로는 숫자 1~9 를 눌러 그린다(Enter 로 확인).
// 주의: 화면 잠금이다. 브라우저에 저장된 문서 자체를 암호화하지는 않는다.
(function () {
  'use strict';
  const JK = (window.JK = window.JK || {});
  const KEY = 'jk.lock.v1';
  const MIN = 4;
  const IDLE_CHOICES = [0, 5, 15, 30, 60];

  const css = `
#lockScreen { position: fixed; inset: 0; z-index: 1000; background: radial-gradient(circle at 50% 30%, #3a3129, #1d1814 70%); color: #f3eadb; display: flex; align-items: center; justify-content: center; font-family: var(--ui, sans-serif); }
#lockScreen[hidden] { display: none; }
body.jk-locked #app, body.jk-locked #modal, body.jk-locked #toast { visibility: hidden !important; }
.lk-box { width: min(380px, 92vw); text-align: center; user-select: none; -webkit-user-select: none; }
.lk-seal { width: 64px; height: 64px; margin: 0 auto 12px; border-radius: 16px; background: #b3261e; color: #fff6e8; font-family: var(--serif, serif); font-size: 38px; display: grid; place-items: center; transform: rotate(-4deg); box-shadow: inset 0 0 0 2px rgba(255,255,255,.25), 0 6px 18px rgba(0,0,0,.4); }
.lk-box h1 { font-size: 22px; letter-spacing: -.02em; margin: 0 0 4px; }
.lk-msg { min-height: 44px; font-size: 14.5px; color: #e6dccb; line-height: 1.5; margin: 6px 0 10px; }
.lk-msg.err { color: #ffb4a8; }
.lk-msg.ok { color: #9be3bf; }
.lk-pad { position: relative; width: 300px; height: 300px; margin: 0 auto; touch-action: none; border-radius: 22px; background: rgba(255,255,255,.04); outline: none; }
.lk-pad:focus-visible { box-shadow: 0 0 0 3px #e9b58f; }
.lk-pad svg { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
.lk-dot { position: absolute; width: 22px; height: 22px; margin: -11px 0 0 -11px; border-radius: 50%; background: #cbbfa9; box-shadow: 0 0 0 10px rgba(255,255,255,.04); transition: transform .12s, background .12s; }
.lk-dot.on { background: #e9b58f; transform: scale(1.25); box-shadow: 0 0 0 10px rgba(233,181,143,.22); }
.lk-pad.err .lk-dot.on { background: #ff8a78; box-shadow: 0 0 0 10px rgba(255,138,120,.22); }
.lk-pad.ok .lk-dot.on { background: #7fd6aa; }
.lk-foot { margin-top: 14px; display: flex; gap: 8px; justify-content: center; flex-wrap: wrap; }
.lk-foot button { background: transparent; border: 1px solid rgba(255,255,255,.25); color: #e6dccb; border-radius: 10px; padding: 7px 12px; font-size: 13px; cursor: pointer; }
.lk-foot button:hover { background: rgba(255,255,255,.08); }
.lk-hint { font-size: 12px; color: #9c907d; margin-top: 10px; }
.lock-btn { border: 1px solid rgba(255,255,255,.16); background: rgba(255,255,255,.06); color: #f3eadb; border-radius: 10px; padding: 7px 10px; font-size: 12.5px; text-align: left; cursor: pointer; }
.lock-btn:hover { background: rgba(255,255,255,.12); }
`;

  // ---------- 저장 ----------
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } };
  const save = (o) => { try { localStorage.setItem(KEY, JSON.stringify(o)); return true; } catch (e) { return false; } };
  const hex = (buf) => Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
  async function digest(salt, seq) {
    const data = new TextEncoder().encode('jinkuk-lock|' + salt + '|' + seq.join('-'));
    if (window.crypto && crypto.subtle) return hex(await crypto.subtle.digest('SHA-256', data));
    // crypto.subtle 이 없는 환경(비보안 주소)용 대체: FNV 반복
    let h = 2166136261;
    for (let r = 0; r < 2000; r++) for (let i = 0; i < data.length; i++) { h ^= data[i] + r; h = Math.imul(h, 16777619) >>> 0; }
    return 'f' + h.toString(16);
  }
  function newSalt() {
    const a = new Uint8Array(16);
    if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(a); else for (let i = 0; i < 16; i++) a[i] = Math.floor(Math.random() * 256);
    return hex(a);
  }

  // ---------- 상태 ----------
  let root = null, pad = null, svg = null, msgEl = null, titleEl = null, footEl = null;
  let mode = 'unlock'; // setup1 | setup2 | unlock | verify(설정 변경 전 확인)
  let first = null;    // setup1 에서 그린 순서
  let seq = [];        // 지금 그리는 순서 (0~8)
  let drawing = false, cursor = null;
  let fails = 0, waitUntil = 0;
  let after = null;    // verify 성공 뒤 할 일
  let idleTimer = null;

  const DOTS = Array.from({ length: 9 }, (_, i) => ({ i, x: 50 + (i % 3) * 100, y: 50 + Math.floor(i / 3) * 100 }));

  function build() {
    if (root) return;
    const st = document.createElement('style');
    st.id = 'st-lock';
    st.textContent = css;
    document.head.appendChild(st);
    root = document.createElement('div');
    root.id = 'lockScreen';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-label', '진국어연구소 화면 잠금');
    root.innerHTML = '<div class="lk-box"><div class="lk-seal" aria-hidden="true">眞</div><h1 id="lkTitle">진국어연구소</h1><p class="lk-msg" id="lkMsg" aria-live="polite"></p>' +
      '<div class="lk-pad" id="lkPad" tabindex="0" aria-label="패턴 입력판. 숫자 1부터 9로 점을 고르고 Enter로 확인합니다."><svg viewBox="0 0 300 300" aria-hidden="true"><polyline id="lkLine" fill="none" stroke="#e9b58f" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" points=""/></svg>' +
      DOTS.map((d) => '<span class="lk-dot" data-i="' + d.i + '" style="left:' + d.x + 'px;top:' + d.y + 'px"></span>').join('') + '</div>' +
      '<div class="lk-foot" id="lkFoot"></div><p class="lk-hint">점을 이어 그리세요. 키보드는 숫자 1~9 후 Enter.</p></div>';
    document.body.appendChild(root);
    pad = root.querySelector('#lkPad');
    svg = root.querySelector('#lkLine');
    msgEl = root.querySelector('#lkMsg');
    titleEl = root.querySelector('#lkTitle');
    footEl = root.querySelector('#lkFoot');
    pad.addEventListener('pointerdown', onDown);
    pad.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    pad.addEventListener('keydown', onKey);
    footEl.addEventListener('click', onFoot);
  }

  function setMsg(t, cls) { msgEl.textContent = t; msgEl.className = 'lk-msg' + (cls ? ' ' + cls : ''); }
  function setFoot(btns) { footEl.innerHTML = btns.map((b) => '<button type="button" data-f="' + b[0] + '">' + b[1] + '</button>').join(''); }

  function show(m) {
    build();
    mode = m;
    seq = []; drawPath();
    pad.classList.remove('err', 'ok');
    root.hidden = false;
    document.body.classList.add('jk-locked');
    if (m === 'setup1') {
      titleEl.textContent = '잠금 패턴 만들기';
      setMsg('처음 한 번, 앱을 열 때 쓸 패턴을 직접 그려 주세요. 점을 ' + MIN + '개 이상 이어야 합니다.');
      setFoot(load() ? [['cancel', '취소']] : []);
    } else if (m === 'setup2') {
      titleEl.textContent = '패턴 확인';
      setMsg('같은 패턴을 한 번 더 그려 주세요.');
      setFoot([['restart', '처음부터 다시']]);
    } else if (m === 'verify') {
      titleEl.textContent = '지금 패턴 확인';
      setMsg('바꾸기 전에 지금 쓰는 패턴을 그려 주세요.');
      setFoot([['cancel', '취소']]);
    } else {
      titleEl.textContent = '진국어연구소';
      setMsg('패턴을 그려 잠금을 푸세요.');
      setFoot([['forgot', '패턴을 잊었어요']]);
    }
    setTimeout(() => { try { pad.focus(); } catch (e) { /* 무시 */ } }, 30);
  }
  function hide() {
    if (!root) return;
    root.hidden = true;
    document.body.classList.remove('jk-locked');
    resetIdle();
  }

  // ---------- 그리기 ----------
  function pointToDot(ev) {
    const r = pad.getBoundingClientRect();
    const x = (ev.clientX - r.left) * (300 / r.width), y = (ev.clientY - r.top) * (300 / r.height);
    cursor = { x, y };
    return DOTS.find((d) => (d.x - x) ** 2 + (d.y - y) ** 2 <= 34 * 34);
  }
  function addDot(i) {
    if (seq.includes(i)) return;
    const last = seq[seq.length - 1];
    if (last != null) {
      // 사이에 있는 점을 건너뛰지 않도록 가운데 점을 자동으로 넣는다 (예: 1→3 이면 2)
      const a = DOTS[last], b = DOTS[i];
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      const mid = DOTS.find((d) => d.x === mx && d.y === my);
      if (mid && !seq.includes(mid.i)) seq.push(mid.i);
    }
    seq.push(i);
    drawPath();
  }
  function drawPath() {
    if (!pad) return;
    pad.querySelectorAll('.lk-dot').forEach((el) => el.classList.toggle('on', seq.includes(Number(el.dataset.i))));
    const pts = seq.map((i) => DOTS[i].x + ',' + DOTS[i].y);
    if (drawing && cursor && seq.length) pts.push(cursor.x + ',' + cursor.y);
    svg.setAttribute('points', pts.join(' '));
    svg.setAttribute('stroke', pad.classList.contains('err') ? '#ff8a78' : pad.classList.contains('ok') ? '#7fd6aa' : '#e9b58f');
  }
  function onDown(ev) {
    if (Date.now() < waitUntil) { tick(); return; }
    ev.preventDefault();
    try { pad.setPointerCapture(ev.pointerId); } catch (e) { /* 무시 */ }
    pad.classList.remove('err', 'ok');
    seq = []; drawing = true;
    const d = pointToDot(ev);
    if (d) addDot(d.i); else drawPath();
  }
  function onMove(ev) {
    if (!drawing) return;
    const d = pointToDot(ev);
    if (d) addDot(d.i); else drawPath();
  }
  function onUp() {
    if (!drawing) return;
    drawing = false; cursor = null;
    drawPath();
    if (seq.length) submit(seq.slice());
  }
  function onKey(ev) {
    if (/^[1-9]$/.test(ev.key)) {
      if (Date.now() < waitUntil) { tick(); return; }
      if (!seq.length) pad.classList.remove('err', 'ok');
      addDot(Number(ev.key) - 1);
      ev.preventDefault();
    } else if (ev.key === 'Enter' && seq.length) { ev.preventDefault(); submit(seq.slice()); }
    else if (ev.key === 'Backspace' || ev.key === 'Escape') { seq = []; drawPath(); }
  }

  function flash(kind, text) {
    pad.classList.add(kind);
    drawPath();
    setMsg(text, kind === 'err' ? 'err' : 'ok');
    setTimeout(() => { pad.classList.remove(kind); seq = []; drawPath(); }, kind === 'err' ? 900 : 450);
  }
  function tick() {
    const left = Math.ceil((waitUntil - Date.now()) / 1000);
    if (left > 0) { setMsg('여러 번 틀려서 ' + left + '초 뒤에 다시 그릴 수 있습니다.', 'err'); setTimeout(tick, 1000); }
    else { fails = 0; setMsg('패턴을 그려 잠금을 푸세요.'); }
  }

  async function submit(s) {
    if (mode === 'setup1') {
      if (s.length < MIN) { flash('err', '점을 ' + MIN + '개 이상 이어 주세요. (지금 ' + s.length + '개)'); return; }
      first = s;
      flash('ok', '좋습니다.');
      setTimeout(() => show('setup2'), 450);
      return;
    }
    if (mode === 'setup2') {
      if (s.join() !== first.join()) { flash('err', '처음 그린 패턴과 다릅니다. 한 번 더 그려 주세요.'); return; }
      const salt = newSalt();
      const hash = await digest(salt, s);
      const prev = load() || {};
      if (!save({ v: 1, salt, hash, length: s.length, idleMin: prev.idleMin != null ? prev.idleMin : 15, createdAt: new Date().toISOString() })) { flash('err', '이 브라우저에 저장하지 못했습니다.'); return; }
      first = null;
      flash('ok', '패턴을 저장했습니다.');
      setTimeout(() => { hide(); JK.ui && JK.ui.toast && JK.ui.toast('잠금 패턴을 저장했습니다. 다음부터 앱을 열 때 이 패턴을 그립니다.'); refreshRoom(); }, 500);
      return;
    }
    // unlock / verify
    const cfg = load();
    if (!cfg) { show('setup1'); return; }
    const ok = (await digest(cfg.salt, s)) === cfg.hash;
    if (ok) {
      fails = 0;
      flash('ok', '열렸습니다.');
      setTimeout(() => {
        if (mode === 'verify') { const fn = after; after = null; hide(); if (fn) fn(); }
        else hide();
      }, 350);
    } else {
      fails++;
      if (fails >= 5) { waitUntil = Date.now() + 30000; flash('err', '5번 틀렸습니다.'); setTimeout(tick, 950); }
      else flash('err', '패턴이 맞지 않습니다. (' + fails + '/5)');
    }
  }

  function onFoot(ev) {
    const b = ev.target.closest('[data-f]');
    if (!b) return;
    const f = b.dataset.f;
    if (f === 'cancel') { after = null; hide(); }
    else if (f === 'restart') { first = null; show('setup1'); }
    else if (f === 'forgot') {
      const yes = confirm('패턴을 잊으셨나요?\n\n이 브라우저에 저장된 AI API 키(주·보조 공급자)를 모두 지운 뒤 새 패턴을 만듭니다.\n보관함 문서와 출력 설정은 그대로 남습니다.\n\n계속할까요?');
      if (!yes) return;
      try {
        const s = JSON.parse(localStorage.getItem('jk.settings.v1') || '{}');
        if (s.ai) { s.ai.key = ''; s.ai.model = ''; s.ai.models = []; if (s.ai.provider !== 'none' && s.ai.provider !== 'mock') s.ai.provider = 'none'; (s.ai.fallbacks || []).forEach((x) => { x.key = ''; x.model = ''; }); }
        localStorage.setItem('jk.settings.v1', JSON.stringify(s));
        if (JK.getSettings) { const live = JK.getSettings(); if (live && live.ai) Object.assign(live.ai, s.ai); }
      } catch (e) { /* 설정이 없으면 무시 */ }
      localStorage.removeItem(KEY);
      show('setup1');
      setMsg('AI 키를 지웠습니다. 새 패턴을 그려 주세요. 점을 ' + MIN + '개 이상 이어야 합니다.');
    }
  }

  // ---------- 자동 잠금 ----------
  function resetIdle() {
    clearTimeout(idleTimer);
    const cfg = load();
    if (!cfg || !cfg.idleMin || (root && !root.hidden)) return;
    idleTimer = setTimeout(() => { if (load()) show('unlock'); }, cfg.idleMin * 60000);
  }
  ['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach((t) => window.addEventListener(t, () => { if (!root || root.hidden) resetIdle(); }, { passive: true }));

  // ---------- 사이드바 버튼 ----------
  function addSideButton() {
    const foot = document.querySelector('.side-foot');
    if (!foot || document.getElementById('lockBtn')) return;
    const b = document.createElement('button');
    b.type = 'button';
    b.id = 'lockBtn';
    b.className = 'lock-btn';
    b.textContent = '🔒 화면 잠그기';
    b.addEventListener('click', () => JK.lock.lockNow());
    foot.insertBefore(b, foot.firstChild);
  }

  // ---------- 관리 메뉴: 화면 잠금 설정 ----------
  function refreshRoom() { if (JK.app && JK.app.S && JK.app.S.view === 'lock') JK.app.render(); }
  function renderRoom(main) {
    const cfg = load();
    const wrap = document.createElement('div');
    main.innerHTML = '';
    main.appendChild(wrap);
    wrap.innerHTML = '<div class="page-head"><div><h1>화면 잠금</h1><p>앱을 열 때 패턴으로 잠금을 풉니다. 패턴은 해시로만 이 브라우저에 저장됩니다.</p></div></div>' +
      '<div class="card"><h2>상태</h2>' + (cfg
        ? '<p><span class="chip ok">켜짐</span> 점 ' + (cfg.length || '?') + '개 패턴 · ' + new Date(cfg.createdAt).toLocaleString('ko-KR') + '에 정함</p>' +
          '<label class="fld">손대지 않으면 자동으로 잠그기</label><div class="seg">' + IDLE_CHOICES.map((m) => '<button type="button" data-l="idle" data-v="' + m + '" class="' + ((cfg.idleMin || 0) === m ? 'on' : '') + '">' + (m ? m + '분' : '안 함') + '</button>').join('') + '</div>' +
          '<div class="row" style="margin-top:14px"><button class="btn" data-l="lock">지금 잠그기</button><button class="btn" data-l="change">패턴 바꾸기</button><button class="btn danger" data-l="off">잠금 끄기</button></div>'
        : '<p><span class="chip warn">꺼짐</span> 아직 패턴이 없습니다.</p><div class="row" style="margin-top:10px"><button class="btn primary" data-l="setup">패턴 만들기</button></div>') +
      '<div class="note">이 잠금은 화면을 가리는 장치입니다. 보관함 문서를 암호화하지는 않으므로, 여러 사람이 쓰는 컴퓨터에서는 브라우저 사용자 계정을 따로 쓰는 것이 안전합니다. 패턴을 잊으면 잠금 화면의 「패턴을 잊었어요」로 AI 키를 지우고 새로 만들 수 있습니다.</div></div>';
    wrap.addEventListener('click', (ev) => {
      const el = ev.target.closest('[data-l]');
      if (!el) return;
      const a = el.dataset.l;
      const c = load();
      if (a === 'idle' && c) { c.idleMin = Number(el.dataset.v); save(c); resetIdle(); renderRoom(main); }
      else if (a === 'lock') JK.lock.lockNow();
      else if (a === 'setup') show('setup1');
      else if (a === 'change') { after = () => show('setup1'); show('verify'); }
      else if (a === 'off') { after = () => { localStorage.removeItem(KEY); clearTimeout(idleTimer); renderRoom(main); JK.ui.toast('화면 잠금을 껐습니다.'); }; show('verify'); }
    });
  }

  JK.lock = {
    isSet: () => !!load(),
    lockNow() { if (load()) show('unlock'); else show('setup1'); },
    _digest: digest,
  };
  if (JK.registerRoom) JK.registerRoom({ id: 'lock', name: '화면 잠금', icon: '鎖', group: '관리', order: 98, kinds: [], render: renderRoom });

  // ---------- 시작: 앱이 그려지기 전에 가린다 ----------
  function boot() {
    build();
    addSideButton();
    if (load()) show('unlock'); else show('setup1');
  }
  if (document.body) boot(); else document.addEventListener('DOMContentLoaded', boot);
  // 사이드바는 app.js 가 다시 그리지 않으므로 한 번만 붙이면 되지만, 늦게 생기는 경우를 대비
  window.addEventListener('load', addSideButton);
})();
