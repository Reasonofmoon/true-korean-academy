// 진국어연구소 · OCR 작업실 (PDF·이미지 여러 개 → 원문 / 시험지 정리 / 해설 보완 / 독립 검토 → 편집 → HWPX·TXT·출제실·기출실)
(function () {
  'use strict';
  const JK = window.JK;
  const { esc, $, toast } = JK.ui;

  const STAGES = [
    { id: 1, name: '원문만', desc: '보이는 글자를 그대로 옮깁니다. AI 호출 1회.' },
    { id: 2, name: '시험지 정리', desc: '문항 번호·발문·<보기>·선택지 구조로 정리합니다. AI 호출 1회.' },
    { id: 3, name: '해설 보완', desc: '시험지 정리 뒤, 정답·해설이 없는 문항만 AI가 채웁니다. AI 호출 2회.' },
    { id: 4, name: '독립 검토', desc: '해설 보완 뒤, 다른 공급자(없으면 같은 공급자)가 원본과 대조해 고칩니다. AI 호출 3회.' },
  ];
  const ACCEPT = '.pdf,.png,.jpg,.jpeg,.webp';

  const st = { files: [], stage: 2, sel: 0, busy: false, stop: false, doc: null, title: '' };
  let rootEl = null;
  let saver = null;
  let ctxRef = null;
  const setSave = (s) => { const e = $('#ocrSave'); if (e) e.textContent = s; };

  async function countPdfPages(file) {
    try {
      const buf = new Uint8Array(await file.arrayBuffer());
      let s = '';
      for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
      const m = s.match(/\/Type\s*\/Page(?!s)/g);
      return m ? m.length : 0;
    } catch (e) { return 0; }
  }

  // ---------- 단계 ----------
  const SUPPLY_SYSTEM = [
    '당신은 진국어연구소의 국어 문항 해설 연구원입니다.',
    '아래는 OCR로 옮긴 시험지입니다. 규칙:',
    '1. 시험지 본문(지문·발문·보기·선택지)은 한 글자도 고치지 않고 그대로 둡니다.',
    '2. 정답·해설이 이미 있는 문항은 그대로 둡니다.',
    '3. 정답·해설이 없는 문항만 맨 끝 [정답과 해설] 아래에 "번호. [정답] ③ [해설] …" 형식으로 덧붙입니다. 해설은 지문 근거를 들어 두세 문장으로 씁니다.',
    '4. 지문만으로 정답을 확정할 수 없으면 [정답] 판단 보류 라고 쓰고 이유를 적습니다.',
    '5. 출력은 고친 전체 글 하나뿐입니다. 설명을 붙이지 않습니다.',
  ].join('\n');
  const REVIEW_SYSTEM = [
    '당신은 OCR 결과를 원본 문서와 대조하는 교정 담당자입니다. 앞 단계 결과를 보지 못한 사람처럼 원본을 직접 읽고 판단합니다.',
    '1. 원본 이미지·PDF와 OCR 글을 한 줄씩 대조해 잘못 읽은 글자, 빠진 줄, 뒤바뀐 순서, 잘못된 선택지 번호를 고칩니다.',
    '2. [정답과 해설] 부분은 지문과 대조해 명백히 틀린 정답만 고칩니다.',
    '3. 출력은 JSON 하나: {"text":"고친 전체 글","changes":[{"before":"고치기 전","after":"고친 뒤","reason":"이유"}]}',
  ].join('\n');

  async function runStage(f) {
    const log = (m) => { f.log.push(new Date().toLocaleTimeString('ko-KR') + ' ' + m); };
    f.log = [];
    const r1 = await JK.ocr.extract(f.file, { mode: st.stage === 1 ? 'raw' : 'exam' });
    f.text = r1.text; f.provider = r1.provider;
    log((st.stage === 1 ? '원문 OCR' : '시험지 정리 OCR') + ' · ' + r1.provider + (r1.model ? ' ' + r1.model : '') + (r1.switched ? ' (주 공급자 실패 → 자동 전환)' : '') + ' · ' + f.text.length.toLocaleString() + '자');
    if (st.stage >= 3 && !st.stop) {
      const r2 = await JK.ai.generateText({
        system: SUPPLY_SYSTEM, user: '[OCR 시험지]\n' + f.text, temperature: 0.3,
        meta: { purpose: 'ocr', label: f.name + ' · 해설 보완', mock: () => f.text + '\n\n[정답과 해설]\n1. [정답] ③ [해설] (모의 보완) 지문 2문단의 내용과 일치한다.' },
      });
      const t2 = String(r2.text || '').replace(/^```[a-z]*\n?/i, '').replace(/```\s*$/, '').trim();
      if (t2.length > f.text.length * 0.6) f.text = t2;
      log('해설 보완 · ' + r2.provider + (r2.switched ? ' (자동 전환)' : ''));
    }
    if (st.stage >= 4 && !st.stop) {
      const chain = JK.ai.chain();
      const reviewer = chain[1] || chain[0];
      const data = await JK.ui.fileToBase64(f.file);
      const ext = f.name.split('.').pop().toLowerCase();
      const mime = { pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp' }[ext];
      const r3 = await JK.ai.generateJson({
        cfg: reviewer, system: REVIEW_SYSTEM, user: '[OCR 글]\n' + f.text, attachments: [{ mimeType: mime, data, name: f.name }], temperature: 0,
        meta: { purpose: 'ocr', label: f.name + ' · 독립 검토', mock: () => ({ text: f.text, changes: [{ before: '(모의)', after: '(모의)', reason: '모의 검토: 바뀐 곳 없음' }] }) },
      });
      const d = r3.data || {};
      if (typeof d.text === 'string' && d.text.length > f.text.length * 0.6) f.text = d.text.trim();
      f.changes = Array.isArray(d.changes) ? d.changes : [];
      log('독립 검토 · ' + r3.provider + (chain[1] ? ' (보조 공급자)' : ' (같은 공급자 2차)') + ' · 고친 곳 ' + f.changes.length);
    }
  }

  async function runAll() {
    if (st.busy) return;
    if (!JK.ai.isOn()) { toast('OCR은 AI 연결이 필요합니다. 설정에서 공급자와 키를 넣어 주세요.'); return; }
    const todo = st.files.filter((f) => f.file && f.state !== 'done');
    if (!todo.length) { toast(st.files.length ? '새로 읽을 파일이 없습니다. 다시 읽으려면 파일의 「다시」를 눌러 주세요.' : '파일을 먼저 넣어 주세요.'); return; }
    st.busy = true; st.stop = false;
    if (!st.doc) { st.doc = { id: JK.ui.uid('o'), kind: 'ocr', title: st.title || (todo[0].name.replace(/\.[^.]+$/, '') + ' OCR'), files: [], itemCount: 0 }; saver = JK.autosaver(() => syncDoc(), setSave); }
    draw();
    for (const f of todo) {
      if (st.stop) break;
      f.state = 'run'; f.msg = STAGES[st.stage - 1].name + ' 진행 중'; f.stage = st.stage; draw();
      try { await runStage(f); f.state = 'done'; f.msg = f.text.length.toLocaleString() + '자 · ' + f.provider; }
      catch (e) { f.state = 'fail'; f.msg = e.message; }
      saver && saver.touch();
      draw();
    }
    st.busy = false;
    toast(st.stop ? '멈췄습니다.' : 'OCR을 마쳤습니다. 결과를 확인하고 고쳐 주세요.');
    draw();
  }
  function syncDoc() {
    if (!st.doc) return null;
    st.doc.title = st.title || st.doc.title;
    st.doc.stage = st.stage;
    st.doc.files = st.files.map((f) => ({ name: f.name, size: f.size, pages: f.pages, stage: f.stage, text: f.text || '', provider: f.provider || '', log: f.log || [], changes: f.changes || [], state: f.state === 'run' ? 'wait' : f.state, msg: f.msg || '' }));
    st.doc.itemCount = st.files.filter((f) => f.text).length;
    return st.doc;
  }

  // ---------- 내보내기 ----------
  function lineRuns(line) {
    const runs = [];
    const re = /<u>([\s\S]*?)<\/u>/g;
    let last = 0, m;
    while ((m = re.exec(line))) { if (m.index > last) runs.push({ t: line.slice(last, m.index) }); runs.push({ t: m[1], s: 'u' }); last = re.lastIndex; }
    if (last < line.length) runs.push({ t: line.slice(last) });
    if (!runs.length) runs.push({ t: '' });
    if (/^\s*\d{1,2}\.\s/.test(line)) runs[0].s = runs[0].s || 'b';
    if (/^\s*\[(정답|해설|정답과 해설)/.test(line)) runs.forEach((r) => { r.s = 'r'; });
    return runs;
  }
  function textBlocks(text) {
    return String(text || '').split('\n').map((l) => ({ p: /^\s*[①-⑤]/.test(l) ? 'i' : /^\s*\[(정답|해설)/.test(l) ? 'a' : 'n', runs: lineRuns(l) }));
  }
  const plain = (t) => String(t || '').replace(/<\/?u>/g, '');

  JK.ui.addStyle('room-ocr', `
.ocr-layout { display: grid; grid-template-columns: minmax(340px, 430px) minmax(0, 1fr); gap: 18px; align-items: start; }
.ocr-drop { border: 2px dashed var(--line); border-radius: 12px; padding: 22px 12px; text-align: center; color: var(--ink2); background: #fffdf8; cursor: pointer; }
.ocr-drop.over { border-color: var(--accent); background: var(--accent-soft); }
.ocr-stages { display: grid; gap: 6px; }
.ocr-stage { border: 1.5px solid var(--line); border-radius: 10px; padding: 8px 10px; background: #fffdf9; cursor: pointer; text-align: left; }
.ocr-stage.on { border-color: var(--accent); background: var(--accent-soft); }
.ocr-stage b { display: block; font-size: 14px; }
.ocr-stage span { font-size: 12px; color: var(--ink2); }
.ocr-file { display: grid; grid-template-columns: 1fr auto; gap: 4px 8px; border: 1px solid var(--line); border-radius: 10px; padding: 8px 10px; margin-top: 6px; background: #fff; cursor: pointer; }
.ocr-file.sel { border-color: var(--accent); box-shadow: 0 0 0 2px var(--accent-soft); }
.ocr-file small { grid-column: 1 / -1; color: var(--ink2); font-size: 12px; }
.ocr-file .warn { color: var(--warn); }
.ocr-edit { width: 100%; min-height: 520px; font-family: var(--serif); font-size: 14.5px; line-height: 1.75; }
.ocr-log { font-family: Consolas, monospace; font-size: 12px; color: var(--ink2); background: #faf6ee; border-radius: 8px; padding: 8px 10px; margin-top: 8px; white-space: pre-wrap; }
.ocr-chg { font-size: 12.5px; margin-top: 6px; }
.ocr-chg li { margin-bottom: 3px; }
@media (max-width: 1100px) { .ocr-layout { grid-template-columns: 1fr; } }
`);

  function draw() {
    if (!rootEl) return;
    const on = JK.ai.isOn();
    const f = st.files[st.sel];
    const left = (on ? '' : '<div class="note" style="margin:0 0 12px">PDF·이미지의 글자 읽기는 AI 연결이 필요합니다. 설정에서 Gemini·OpenAI·Claude 중 하나의 키를 넣어 주세요. 보조 공급자를 함께 넣으면 저작권 차단·한도 초과 때 자동으로 넘어갑니다.</div>') +
      '<div class="card"><h2><span class="step">1</span>파일</h2><input type="text" id="ocrTitle" value="' + esc(st.title) + '" placeholder="작업 제목(선택)" style="margin-bottom:8px">' +
      '<div class="ocr-drop" id="ocrDrop" data-oc="pick">PDF·이미지를 여기에 끌어 놓거나 눌러서 고르세요<br><small>여러 개 가능 · 파일당 18MB 이하 · PDF는 20쪽 이하 권장</small></div>' +
      st.files.map((x, i) => '<div class="ocr-file' + (i === st.sel ? ' sel' : '') + '" data-oc="sel" data-i="' + i + '"><b>' + esc(x.name) + '</b><span class="row">' +
        '<span class="chip ' + ({ done: 'ok', fail: 'fail', run: 'blue' }[x.state] || '') + '">' + esc({ done: '완료', fail: '실패', run: '읽는 중', wait: '대기' }[x.state] || '대기') + '</span>' +
        (x.file && x.state !== 'run' && x.state !== 'wait' ? '<button class="btn sm" data-oc="again" data-i="' + i + '">다시</button>' : '') + '<button class="btn sm danger" data-oc="del" data-i="' + i + '">빼기</button></span>' +
        '<small>' + (x.size ? Math.round(x.size / 1024).toLocaleString() + 'KB' : '') + (x.pages ? ' · ' + x.pages + '쪽' : '') + (x.pages > 20 ? ' · <span class="warn">쪽이 많아 시간이 오래 걸리거나 중간에 끊길 수 있습니다. 나눠 넣기를 권합니다.</span>' : '') + (!x.file ? ' · 저장된 결과(원본 파일 없음)' : '') + (x.msg ? ' · ' + esc(x.msg) : '') + '</small></div>').join('') + '</div>' +
      '<div class="card"><h2><span class="step">2</span>처리 단계</h2><div class="ocr-stages">' + STAGES.map((s) => '<button type="button" class="ocr-stage' + (s.id === st.stage ? ' on' : '') + '" data-oc="stage" data-v="' + s.id + '"><b>' + s.id + '. ' + esc(s.name) + '</b><span>' + esc(s.desc) + '</span></button>').join('') + '</div>' +
      '<div class="gen-bar" style="margin-top:12px"><div class="gen-sum">' + (on ? '<span class="chip violet">' + esc(JK.ai.chain().map((c) => c.provider).join(' → ')) + '</span>' : '<span class="chip warn">AI 연결 필요</span>') + '</div><div class="row">' +
      (st.busy ? '<button class="btn" data-oc="stop">중지</button>' : '') + '<button class="btn primary" data-oc="run"' + (st.busy || !on ? ' disabled' : '') + '>' + (st.busy ? '읽는 중…' : '읽기 시작') + '</button></div></div></div>';
    let right;
    if (!f) right = '<div class="empty"><b>읽은 결과가 여기에 나옵니다</b>왼쪽에 파일을 넣고 처리 단계를 고른 뒤 「읽기 시작」을 눌러 주세요.</div>';
    else {
      right = '<div class="pane-head"><div class="sumbar" style="margin:0"><span class="chip violet">' + esc(f.name) + '</span>' + (f.provider ? '<span class="chip blue">' + esc(f.provider) + '</span>' : '') + (f.stage ? '<span class="chip">' + esc(STAGES[f.stage - 1].name) + '</span>' : '') + '<span class="chip">' + (f.text || '').length.toLocaleString() + '자</span></div>' +
        '<div class="toolbar"><button class="btn sm" data-oc="hwpx">HWPX</button><button class="btn sm" data-oc="txt">TXT</button><button class="btn sm" data-oc="copy">복사</button><button class="btn sm primary" data-oc="studio">출제실로 보내기</button><button class="btn sm" data-oc="review">기출실로 보내기</button></div></div>' +
        '<textarea class="ocr-edit" id="ocrText" placeholder="아직 읽지 않았습니다.">' + esc(f.text || '') + '</textarea>' +
        ((f.changes || []).length ? '<div class="card" style="margin-top:8px"><h2>독립 검토에서 고친 곳</h2><ol class="ocr-chg">' + f.changes.map((c) => '<li><s>' + esc(c.before) + '</s> → <b>' + esc(c.after) + '</b> <span class="hint">' + esc(c.reason) + '</span></li>').join('') + '</ol></div>' : '') +
        ((f.log || []).length ? '<div class="ocr-log">' + esc(f.log.join('\n')) + '</div>' : '') +
        '<p class="hint" style="margin-top:6px">밑줄은 &lt;u&gt;…&lt;/u&gt;로 표시되며 HWPX에서 밑줄로 바뀝니다. 고친 내용은 자동 저장됩니다.</p>';
    }
    rootEl.innerHTML = '<div class="page-head"><div><h1>OCR 작업실</h1><p>PDF·사진 속 글자를 AI로 읽어 편집 가능한 글로 바꾸고, 시험지 정리·해설 보완·독립 검토까지 이어 합니다.</p></div><div class="head-actions"><span class="save-state" id="ocrSave"></span><button class="btn" data-oc="new">새 작업</button></div></div>' +
      '<div class="ocr-layout"><section>' + left + '</section><section>' + right + '</section></div>';
    const drop = $('#ocrDrop', rootEl);
    drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
    drop.addEventListener('dragleave', () => drop.classList.remove('over'));
    drop.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('over'); addFiles(Array.from(e.dataTransfer.files || [])); });
  }

  async function addFiles(list) {
    for (const file of list) {
      const ext = (file.name.split('.').pop() || '').toLowerCase();
      if (!ACCEPT.includes('.' + ext)) { toast(file.name + ': PDF·PNG·JPG·WEBP만 넣을 수 있습니다.'); continue; }
      const pages = ext === 'pdf' ? await countPdfPages(file) : 1;
      st.files.push({ id: JK.ui.uid('f'), file, name: file.name, size: file.size, pages, state: 'wait', msg: '', text: '', log: [] });
      if (pages > 20) toast(file.name + ' 은(는) ' + pages + '쪽입니다. 20쪽이 넘으면 나눠 넣기를 권합니다.');
    }
    if (!st.title && st.files[0]) st.title = st.files[0].name.replace(/\.[^.]+$/, '') + ' OCR';
    st.sel = Math.max(0, st.files.length - 1);
    draw();
  }

  async function onClick(ev) {
    const b = ev.target.closest('[data-oc]');
    if (!b) return;
    const a = b.dataset.oc;
    const f = st.files[st.sel];
    if (a === 'pick') { const inp = document.createElement('input'); inp.type = 'file'; inp.multiple = true; inp.accept = ACCEPT; inp.onchange = () => addFiles(Array.from(inp.files)); inp.click(); }
    else if (a === 'sel') { if (ev.target.closest('button')) return; st.sel = Number(b.dataset.i); draw(); }
    else if (a === 'del') { st.files.splice(Number(b.dataset.i), 1); st.sel = Math.min(st.sel, Math.max(0, st.files.length - 1)); saver && saver.touch(); draw(); }
    else if (a === 'again') { const x = st.files[Number(b.dataset.i)]; x.state = 'wait'; x.msg = ''; draw(); }
    else if (a === 'stage') { st.stage = Number(b.dataset.v); draw(); }
    else if (a === 'run') runAll();
    else if (a === 'stop') { st.stop = true; toast('지금 파일까지만 하고 멈춥니다.'); }
    else if (a === 'new') { if (st.busy) return; st.files = []; st.doc = null; st.title = ''; st.sel = 0; setSave(''); draw(); }
    else if (!f) return;
    else if (a === 'hwpx') {
      try { await JK.exporter.hwpx({ title: st.title || f.name, paper: 'A4', cols: st.stage >= 2 ? 2 : 1, blocks: textBlocks(f.text) }, f.name.replace(/\.[^.]+$/, '') + ' OCR'); toast('HWPX를 내려받았습니다.'); }
      catch (e) { toast('실패: ' + e.message); }
    }
    else if (a === 'txt') JK.ui.download(JK.ui.safeName(f.name.replace(/\.[^.]+$/, '') + ' OCR') + '.txt', new Blob(['\ufeff' + plain(f.text)], { type: 'text/plain;charset=utf-8' }));
    else if (a === 'copy') { navigator.clipboard.writeText(plain(f.text)).then(() => toast('복사했습니다.'), () => toast('복사하지 못했습니다. 글 상자에서 직접 복사해 주세요.')); }
    else if (a === 'studio') { if (!f.text) { toast('먼저 글자를 읽어 주세요.'); return; } ctxRef.sendToStudio({ title: f.name.replace(/\.[^.]+$/, ''), passage: plain(f.text) }); }
    else if (a === 'review') {
      if (!f.text) { toast('먼저 글자를 읽어 주세요.'); return; }
      const text = plain(f.text), title = f.name.replace(/\.[^.]+$/, '');
      const room = JK.rooms.review;
      // 클립보드 복사는 권한 창 때문에 멈출 수 있어 기다리지 않는다
      try { navigator.clipboard.writeText(text).catch(() => {}); } catch (e) { /* 복사 권한 없음 */ }
      if (!room) { toast('기출실이 아직 없습니다. 글을 클립보드에 복사해 두었습니다.'); return; }
      ctxRef.go('review');
      await JK.ui.sleep(50);
      if (typeof room.receiveText === 'function') { room.receiveText(text, { title }); toast('기출실로 보냈습니다.'); }
      else {
        const ta = document.querySelector('#main textarea');
        if (ta) { ta.value = text; ta.dispatchEvent(new Event('input', { bubbles: true })); toast('기출실 입력란에 넣었습니다.'); }
        else toast('기출실로 이동했습니다. 글은 클립보드에 복사해 두었으니 붙여 넣어 주세요.');
      }
    }
  }
  function onInput(ev) {
    const t = ev.target;
    if (t.id === 'ocrTitle') { st.title = t.value; saver && saver.touch(); }
    else if (t.id === 'ocrText') { const f = st.files[st.sel]; if (f) { f.text = t.value; if (!st.doc) { st.doc = { id: JK.ui.uid('o'), kind: 'ocr', title: st.title || f.name, files: [] }; saver = JK.autosaver(() => syncDoc(), setSave); } saver.touch(); } }
  }

  JK.registerRoom({
    id: 'ocr', name: 'OCR 작업실', icon: '讀', group: '분석', order: 20, kinds: ['ocr'],
    render(main, ctx) {
      ctxRef = ctx;
      rootEl = document.createElement('div');
      main.innerHTML = '';
      main.appendChild(rootEl);
      rootEl.addEventListener('click', onClick);
      rootEl.addEventListener('input', onInput);
      draw();
    },
    openDoc(doc, ctx) {
      ctxRef = ctx || ctxRef;
      st.doc = doc; st.title = doc.title || ''; st.stage = doc.stage || 2; st.sel = 0;
      st.files = (doc.files || []).map((x) => Object.assign({ id: JK.ui.uid('f'), file: null, log: [] }, x));
      saver = JK.autosaver(() => syncDoc(), setSave);
      draw();
      setSave('저장됨');
    },
  });
  JK.ocrRoom = { textBlocks, STAGES };
})();
