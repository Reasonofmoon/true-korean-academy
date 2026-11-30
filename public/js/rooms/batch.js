// 진국어연구소 · 연속 출제실 (여러 작품 × 레시피 × 회차 → 시험지 한 부)
(function () {
  'use strict';
  const JK = window.JK;
  const { esc, $, toast, uid } = JK.ui;
  const E = JK.engine;

  JK.ui.addStyle('room-batch', `
.bt-grid { display: grid; grid-template-columns: minmax(360px, 480px) minmax(0, 1fr); gap: 18px; align-items: start; }
.bt-item { border: 1px solid var(--line); border-radius: 12px; padding: 10px 12px; margin-bottom: 8px; background: #fffdf9; }
.bt-item header { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.bt-item header input { flex: 1; min-width: 140px; }
.bt-item header select { width: auto; }
.bt-item textarea { min-height: 90px; margin-top: 6px; font-family: var(--serif); }
.bt-recipes { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 6px; }
.bt-recipes label { font-size: 12.5px; border: 1px solid var(--line); border-radius: 8px; padding: 2px 7px; background: #fff; cursor: pointer; }
.bt-recipes label.on { background: var(--accent-soft); border-color: var(--accent); color: var(--accent); }
.bt-round { margin-bottom: 14px; }
@media (max-width: 1100px) { .bt-grid { grid-template-columns: 1fr; } }
`);

  // 영역별 추천 레시피 (시험지 제작용)
  const AUTO = {
    POETRY: { '03': 2, '05': 2, '06': 1, '99': 1 },
    NOVEL: { '04': 2, '05': 2, '06': 1 },
    READING: { '04': 1, '05': 2, '06': 1, '99': 1 },
    SPEECH: { '03': 2, '04': 1, '05': 1 }, WRITING: { '03': 2, '04': 1, '05': 1 }, SPEECH_WRITING: { '03': 2, '04': 1, '05': 1 },
    GRAMMAR: { '05': 2, '06': 2 }, MEDIA: { '03': 1, '04': 1, '05': 1 }, READING_WRITING: { '04': 1, '05': 2, '06': 1 }, SPEECH_LANG: { '03': 1, '05': 2 },
  };
  const AUTO_SUBJ = { ENGLISH: { E05: 1, E07: 1, E13: 1, E11: 1 }, KOREAN_HISTORY: { S06: 3, S07: 2 }, SOCIAL: { S06: 3, S07: 2 }, SCIENCE: { S06: 3, S07: 2 } };
  const PRACTICE_AUTO = { KOREAN: { '02': 5, '04': 3, '07': 5 }, ENGLISH: { E91: 8 }, OTHER: { S02: 8, S06: 3, S04: 5 } };

  let D = null; // 현재 연속 출제 문서
  let busy = false, stop = false, prog = [], saveState = '';
  const saver = JK.autosaver(() => D, (s) => { saveState = s; const el = document.getElementById('btSave'); if (el) el.textContent = s; });

  function blank() {
    return { id: uid('b'), kind: 'batch', title: '', subject: 'KOREAN', difficulty: 'HIGHEST', level: 'HIGH', rounds: 1, extra: '', recipeMode: 'auto', common: { '05': 2, '06': 1 }, items: [], results: [], itemCount: 0, createdAt: new Date().toISOString() };
  }
  function newItem(title, passage) {
    const det = E.detectGenre(passage || '');
    return { id: uid('i'), title: title || '', passage: passage || '', genre: det.genre, genreAuto: true };
  }
  function slotsUsed(it) {
    if (D.recipeMode === 'common') return D.common;
    if (!JK.ai.isOn()) return PRACTICE_AUTO[D.subject] || PRACTICE_AUTO.OTHER;
    if (D.subject !== 'KOREAN') return AUTO_SUBJ[D.subject];
    return AUTO[it.genre] || AUTO.READING;
  }

  function render(main, ctx) {
    if (!D) D = blank();
    const wrap = document.createElement('div');
    main.innerHTML = '';
    main.appendChild(wrap);
    const ai = JK.ai.isOn();
    const slots = JK.slotsFor(D.subject).filter((s) => s.type !== 'summary' && s.type !== 'keyread' && s.type !== 'vocab');
    wrap.innerHTML =
      '<div class="page-head"><div><h1>연속 출제</h1><p>여러 작품을 넣으면 작품마다 영역을 판별하고 레시피를 배정해, 시험지 한 부로 묶습니다. 회차를 늘리면 앞 회차와 겹치지 않게 새로 만듭니다.</p></div>' +
      '<div class="head-actions"><span class="save-state" id="btSave">' + esc(saveState) + '</span><button class="btn" data-a="new">새 작업</button></div></div>' +
      '<div class="bt-grid"><section>' +
      '<div class="card"><h2><span class="step">1</span>작품 목록 <span class="chip">' + D.items.length + '개</span></h2>' +
      '<div class="row" style="margin-bottom:8px"><button class="btn" data-a="add">작품 추가</button><button class="btn" data-a="files">파일 여러 개 불러오기</button><input type="file" id="btFiles" multiple accept=".txt,.hwpx,.pdf,.png,.jpg,.jpeg,.webp" hidden></div>' +
      (D.items.length ? D.items.map((it, i) => itemHtml(it, i)).join('') : '<div class="empty" style="padding:24px"><b>작품을 추가해 주세요</b>지문을 하나씩 붙여 넣거나 파일 여러 개를 한 번에 불러올 수 있습니다.</div>') +
      '</div>' +
      '<div class="card"><h2><span class="step">2</span>공통 설정</h2>' +
      '<input type="text" data-f="title" placeholder="시험지 제목 (예: 1학기 기말 대비 실전 1회)" value="' + esc(D.title) + '">' +
      '<label class="fld">과목</label><div class="seg">' + JK.SUBJECTS.map((x) => '<button type="button" data-a="subject" data-v="' + x.id + '" class="' + (D.subject === x.id ? 'on' : '') + '">' + esc(x.name) + '</button>').join('') + '</div>' +
      '<label class="fld">난도</label><div class="seg">' + JK.DIFFS.map((x) => '<button type="button" data-a="diff" data-v="' + x.id + '" class="' + (D.difficulty === x.id ? 'on' : '') + '">' + esc(x.name) + '</button>').join('') + '</div>' +
      '<label class="fld">레시피 배정</label><div class="seg">' +
      '<button type="button" data-a="mode" data-v="auto" class="' + (D.recipeMode === 'auto' ? 'on' : '') + '">영역별 자동 배정</button>' +
      '<button type="button" data-a="mode" data-v="common" class="' + (D.recipeMode === 'common' ? 'on' : '') + '">모든 작품 같은 레시피</button></div>' +
      (D.recipeMode === 'common'
        ? '<div class="bt-recipes">' + slots.map((s) => '<label class="' + (D.common[s.id] ? 'on' : '') + '" data-a="common" data-v="' + s.id + '">' + esc(s.id + ' ' + s.name) + (D.common[s.id] ? ' ×' + D.common[s.id] : '') + '</label>').join('') + '</div><p class="hint" style="margin-top:4px">누를 때마다 1→2→3→빼기 순서로 바뀝니다.</p>'
        : '<p class="hint" style="margin-top:6px">' + (ai ? '시 → 03·05·06·99, 소설 → 04·05·06, 비문학 → 04·05·06·99 처럼 영역에 맞춰 고릅니다.' : 'AI가 연결되지 않아 연습 모드 슬롯(OX·내용 불일치·키워드 빈칸)으로 만듭니다.') + '</p>') +
      '<label class="fld">회차</label><div class="seg">' + [1, 2, 3, 4, 5].map((n) => '<button type="button" data-a="rounds" data-v="' + n + '" class="' + (D.rounds === n ? 'on' : '') + '">' + n + '회</button>').join('') + '</div>' +
      '<label class="fld">공통 추가 요청</label><textarea data-f="extra" rows="3" placeholder="모든 작품에 함께 적용할 요청 (예: 학교 프린트의 강조 내용 반영)">' + esc(D.extra) + '</textarea>' +
      '<div class="gen-bar" style="margin-top:12px"><span class="gen-sum">작품 <b>' + D.items.length + '</b> × 회차 <b>' + D.rounds + '</b></span><div class="row">' +
      (busy ? '<button class="btn" data-a="stop">중지</button>' : '') + '<button class="btn primary" data-a="run"' + (busy ? ' disabled' : '') + '>' + (busy ? '만드는 중…' : '시험지 만들기') + '</button></div></div>' +
      JK.ui.progressHtml(prog) + '</div>' +
      '</section><section id="btOut">' + outHtml(ctx) + '</section></div>';
    bind(wrap, ctx);
  }

  function itemHtml(it, i) {
    const s = slotsUsed(it) || {};
    return '<div class="bt-item" data-i="' + i + '"><header><b>' + (i + 1) + '</b><input type="text" data-if="title" placeholder="작품 제목" value="' + esc(it.title) + '">' +
      (D.subject === 'KOREAN' ? '<select data-if="genre">' + JK.GENRES.map((g) => '<option value="' + g.id + '"' + (it.genre === g.id ? ' selected' : '') + '>' + esc(g.name) + (it.genreAuto && it.genre === g.id ? ' (자동)' : '') + '</option>').join('') + '</select>' : '') +
      '<button class="btn sm" data-a="up" data-i="' + i + '" aria-label="위로">↑</button><button class="btn sm danger" data-a="del" data-i="' + i + '">삭제</button></header>' +
      '<textarea data-if="passage" placeholder="지문을 붙여 넣으세요">' + esc(it.passage) + '</textarea>' +
      '<div class="hint">' + E.stats(it.passage, it.genre).chars.toLocaleString() + '자 · 배정: ' + Object.entries(s).map(([k, v]) => k + '×' + v).join(', ') + '</div></div>';
  }

  // 회차 결과 -> 시험지 배치 목록 (작품마다 지문 + 문항, 번호는 이어서)
  function roundBlocks(round, opts, design) {
    const blocks = [];
    let n = 0;
    const quick = [], tail = [];
    if (design.cover && design.cover !== 'none') blocks.push({ k: 'cover', cover: design.cover, academy: design.academy || JK.BRAND, title: (D.title || '연속 출제 시험지') + (D.rounds > 1 ? ' · ' + round.no + '회' : ''), sub: design.coverSub || design.header || '', date: new Date().toLocaleDateString('ko-KR') });
    blocks.push({ k: 'head', academy: design.academy || '', header: design.header || '', title: (D.title || '연속 출제 시험지') + (D.rounds > 1 ? ' · ' + round.no + '회' : ''), style: design.style || '' });
    round.parts.forEach((part) => {
      const proj = { title: part.title, passage: part.passage, genre: part.genre, sections: part.sections };
      const b = JK.sheet.layout(proj, Object.assign({}, opts, { quick: false, answers: opts.answers === 'end' ? 'below' : opts.answers }), Object.assign({}, design, { cover: 'none' }));
      const qn = b.filter((x) => x.k === 'q').length;
      blocks.push({ k: 'sec', t: '[' + (n + 1) + '~' + (n + qn) + '] ' + (/\(가\)/.test(part.passage) ? '(가), (나)를 읽고 물음에 답하시오.' : '다음 글을 읽고 물음에 답하시오.'), code: part.title });
      b.forEach((x) => {
        if (['head', 'foot', 'cover', 'anshead', 'quick', 'ansitem'].includes(x.k)) return;
        if (x.k === 'sec' && !opts.titles) return;
        if (x.k === 'q') {
          n++;
          x.n = n;
          if (opts.answers === 'end') { tail.push({ k: 'ansitem', n, lines: x.ans }); x.ans = []; }
        }
        blocks.push(x);
      });
      part.sections.forEach((sec) => (sec.items || []).forEach((it) => quick.push({ n: quick.length + 1, a: JK.sheet.answerShort(it) })));
    });
    if ((opts.quick && quick.length) || tail.length) {
      blocks.push({ k: 'anshead', t: '정답과 해설' });
      if (opts.quick) blocks.push({ k: 'quick', cells: quick });
      tail.forEach((t) => blocks.push(t));
    }
    blocks.push({ k: 'foot', t: design.footer || JK.BRAND });
    return blocks;
  }

  function outHtml(ctx) {
    if (!D.results.length) return '<div class="empty"><b>아직 만든 시험지가 없습니다</b>왼쪽에 작품을 넣고 「시험지 만들기」를 눌러 주세요.</div>';
    const opts = ctx.settings.sheet, design = ctx.settings.design;
    return D.results.map((round, ri) => {
      const proj = { passage: round.parts.map((p) => p.passage).join('\n\n'), sections: round.parts.flatMap((p) => p.sections) };
      const sum = E.summary(proj);
      return '<div class="card bt-round"><div class="pane-head"><h2 style="margin:0">' + round.no + '회 <span class="chip">' + sum.total + '문항</span><span class="chip ok">통과 ' + sum.ok + '</span><span class="chip warn">주의 ' + sum.warn + '</span><span class="chip fail">실패 ' + sum.fail + '</span></h2>' +
        '<div class="toolbar"><button class="btn sm dark" data-a="print" data-r="' + ri + '">인쇄·PDF</button><button class="btn sm" data-a="hwpx" data-r="' + ri + '">HWPX</button><button class="btn sm" data-a="json" data-r="' + ri + '">JSON</button></div></div>' +
        (round.warnings && round.warnings.length ? '<div class="note">' + round.warnings.map(esc).join('<br>') + '</div>' : '') +
        '<div class="sheet-wrap" style="max-height:620px"><div style="zoom:.7">' + JK.sheet.toHtml(roundBlocks(round, opts, design), design) + '</div></div></div>';
    }).join('');
  }

  async function makeSection(project, slot, count, avoid, round) {
    const base = { id: uid('s'), slot: slot.id, type: slot.type, mode: slot.mode, kind: slot.kind, recipe: JK.recipeCode(project.genre, slot.id, project.difficulty, project.subject), title: JK.slotName(slot, project.genre), warnings: [] };
    if (!JK.ai.isOn()) {
      const p2 = Object.assign({}, project, { sections: new Array(round - 1).fill({}) }); // 회차마다 다른 순서
      const r = E.practice(p2, slot, count);
      return Object.assign(base, { engine: 'practice', model: '', items: r.items, analysis: r.analysis });
    }
    const pr = JK.prompts.build({ project, slot, count, avoid });
    const res = await JK.ai.generateJson(Object.assign({ meta: { purpose: 'generate', label: (project.title || '연속 출제') + ' · ' + round + '회 · ' + slot.id, project, slot, count } }, pr));
    const norm = E.normalize(slot.type, res.data);
    const sec = Object.assign(base, { engine: 'ai', model: res.model, items: norm.items, analysis: norm.analysis });
    if (res.data && Array.isArray(res.data.underlines)) sec.underlines = res.data.underlines.filter((u) => u && u.text).map((u) => ({ mark: String(u.mark || ''), text: String(u.text) }));
    return sec;
  }

  async function run(ctx, rerender) {
    const items = D.items.filter((it) => E.clean(it.passage).length >= 40);
    if (!items.length) { toast('40자 이상인 작품을 하나 이상 넣어 주세요.'); return; }
    busy = true; stop = false;
    D.results = [];
    prog = [];
    for (let r = 1; r <= D.rounds; r++) items.forEach((it) => prog.push({ id: r + ':' + it.id, name: r + '회 · ' + (it.title || '제목 없음'), state: 'wait' }));
    rerender();
    const avoidAll = {};
    for (let r = 1; r <= D.rounds && !stop; r++) {
      const round = { no: r, parts: [], warnings: [] };
      for (const it of items) {
        const g = prog.find((x) => x.id === r + ':' + it.id);
        if (stop) { g.state = 'skip'; g.msg = '중지함'; continue; }
        g.state = 'run'; rerender();
        const project = { id: 'tmp', title: it.title, passage: it.passage, genre: D.subject === 'KOREAN' ? it.genre : 'READING', subject: D.subject, difficulty: D.difficulty, level: D.level, extra: D.extra, sections: [] };
        const part = { title: it.title || '제목 없음', passage: it.passage, genre: project.genre, sections: [] };
        let made = 0;
        for (const [sid, cnt] of Object.entries(slotsUsed(it) || {})) {
          const slot = JK.slot(sid);
          if (!slot || (!JK.ai.isOn() && !slot.practice)) continue;
          try {
            const key = it.id + ':' + sid;
            const avoid = avoidAll[key] || [];
            const sec = await makeSection(project, slot, cnt, avoid, r);
            part.sections.push(sec);
            avoidAll[key] = avoid.concat(sec.items.map(E.signature));
            made += sec.items.length;
          } catch (e) { round.warnings.push((it.title || '제목 없음') + ' · ' + sid + ': ' + e.message); }
        }
        E.validateProject({ passage: it.passage, sections: part.sections });
        round.parts.push(part);
        g.state = made ? 'done' : 'fail'; g.msg = made ? made + '문항' : '만든 문항 없음';
        rerender();
      }
      // 회차 간 유사도: 같은 작품·슬롯의 앞 회차 문항과 비교
      if (r > 1) {
        const prev = D.results[r - 2];
        round.parts.forEach((part, pi) => part.sections.forEach((sec) => {
          const before = prev && prev.parts[pi] ? prev.parts[pi].sections.find((s) => s.slot === sec.slot) : null;
          if (!before) return;
          sec.items.forEach((item) => {
            const top = Math.max(0, ...before.items.map((b) => E.similarity(E.signature(item), E.signature(b))));
            if (top >= 0.7) item.checks.push({ id: 'round', level: 'warn', msg: '앞 회차 문항과 비슷합니다(' + Math.round(top * 100) + '%).' });
          });
        }));
      }
      D.results.push(round);
    }
    D.itemCount = D.results.reduce((n, rd) => n + rd.parts.reduce((m, p) => m + p.sections.reduce((k, s) => k + s.items.length, 0), 0), 0);
    if (!D.title) D.title = '연속 출제 ' + new Date().toLocaleDateString('ko-KR');
    busy = false;
    saver.touch();
    rerender();
    toast('시험지를 만들었습니다.');
  }

  function bind(wrap, ctx) {
    const rerender = () => { if (JK.app.S.view === 'batch') render(document.getElementById('main'), ctx); };
    wrap.addEventListener('click', async (ev) => {
      const el = ev.target.closest('[data-a]');
      if (!el) return;
      const a = el.dataset.a, i = Number(el.dataset.i);
      if (a === 'new') { if (!busy) { D = blank(); prog = []; rerender(); } }
      else if (a === 'add') { D.items.push(newItem('', '')); rerender(); }
      else if (a === 'files') $('#btFiles', wrap).click();
      else if (a === 'del') { D.items.splice(i, 1); saver.touch(); rerender(); }
      else if (a === 'up' && i > 0) { const t = D.items[i]; D.items[i] = D.items[i - 1]; D.items[i - 1] = t; rerender(); }
      else if (a === 'subject') { D.subject = el.dataset.v; rerender(); }
      else if (a === 'diff') { D.difficulty = el.dataset.v; rerender(); }
      else if (a === 'mode') { D.recipeMode = el.dataset.v; rerender(); }
      else if (a === 'rounds') { D.rounds = Number(el.dataset.v); rerender(); }
      else if (a === 'common') { const v = el.dataset.v; const n = (D.common[v] || 0) + 1; if (n > 3) delete D.common[v]; else D.common[v] = n; rerender(); }
      else if (a === 'run') { if (!busy) run(ctx, rerender); }
      else if (a === 'stop') { stop = true; toast('지금 작품까지만 하고 멈춥니다.'); }
      else if (a === 'print' || a === 'hwpx' || a === 'json') {
        const round = D.results[Number(el.dataset.r)];
        const opts = ctx.settings.sheet, design = ctx.settings.design;
        const name = (D.title || '연속 출제') + (D.rounds > 1 ? ' ' + round.no + '회' : '');
        if (a === 'print') JK.exporter.print(JK.sheet.toHtml(roundBlocks(round, opts, design), design), { paper: design.paper, title: name });
        else if (a === 'hwpx') {
          try { await JK.exporter.hwpx({ title: name, noTitle: !!(design.cover && design.cover !== 'none'), paper: design.paper, cols: design.cols, blocks: JK.sheet.toHwp(roundBlocks(round, opts, design)) }, name); toast('HWPX를 내려받았습니다.'); }
          catch (e) { toast('실패: ' + e.message); }
        } else JK.exporter.json({ schema: 'jinkuk.batch/v1', title: D.title, round: round.no, parts: round.parts }, name);
      }
    });
    wrap.addEventListener('input', (ev) => {
      const t = ev.target;
      if (t.dataset.f) { D[t.dataset.f] = t.value; saver.touch(); return; }
      const box = t.closest('.bt-item');
      if (box && t.dataset.if) {
        const it = D.items[Number(box.dataset.i)];
        it[t.dataset.if] = t.value;
        if (t.dataset.if === 'passage' && it.genreAuto) { const det = E.detectGenre(t.value); if (det.confidence > 0) it.genre = det.genre; }
        saver.touch();
      }
    });
    wrap.addEventListener('change', async (ev) => {
      const t = ev.target;
      const box = t.closest('.bt-item');
      if (box && t.dataset.if === 'genre') { const it = D.items[Number(box.dataset.i)]; it.genre = t.value; it.genreAuto = false; saver.touch(); rerender(); }
      if (t.id === 'btFiles' && t.files && t.files.length) {
        const files = Array.from(t.files).slice(0, 20);
        t.value = '';
        for (const f of files) {
          try { const r = await JK.ui.readFileText(f, { mode: 'passage' }); D.items.push(newItem(f.name.replace(/\.[^.]+$/, ''), r.text)); }
          catch (e) { toast(f.name + ': ' + e.message); }
        }
        saver.touch(); rerender();
      }
    });
  }

  JK.batchRoundBlocks = (doc, round, opts, design) => { const keep = D; D = doc; try { return roundBlocks(round, opts, design); } finally { D = keep; } };
  JK.registerRoom({
    id: 'batch', name: '연속 출제', icon: '連', group: '출제', order: 15, kinds: ['batch'],
    render,
    openDoc(doc, ctx) { D = doc; prog = []; render(document.getElementById('main'), ctx); },
  });
})();
