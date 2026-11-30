// 진국어연구소 · 원클릭 교재 (지문 여러 개 → 표지·목차·단원별 자료·문제·빠른 정답·해설 한 권)
// 자료는 JK.materials, 문제는 출제실과 같은 경로(JK.prompts.build → JK.ai.generateJson → JK.engine.normalize)를 쓴다.
(function () {
  'use strict';
  const JK = window.JK;
  const { esc, $, toast } = JK.ui;
  const C = () => JK.engine.CIRCLED;

  const COLORS = [
    { id: 'jjok', name: '쪽빛', hex: '#2f4f8f', mt: 'jjok' },
    { id: 'yeonji', name: '연지', hex: '#a3324a', mt: 'dancheong' },
    { id: 'chija', name: '치자', hex: '#b8862b', mt: 'mosi' },
    { id: 'odi', name: '오디', hex: '#5b3f8c', mt: 'jjok' },
    { id: 'cheongja', name: '청자', hex: '#2e8b7a', mt: 'celadon' },
    { id: 'songhwa', name: '송화', hex: '#6b7d2a', mt: 'celadon' },
    { id: 'meok', name: '먹', hex: '#3e4248', mt: 'meok' },
  ];
  const COVERS = [
    { id: 'seocheop', name: '서첩', desc: '이중 테두리 안에 세로 제목 띠' },
    { id: 'tti', name: '띠지', desc: '아래쪽 굵은 색 띠와 큰 제목' },
    { id: 'yeobaek', name: '여백', desc: '흰 바탕에 가는 선과 작은 제목' },
    { id: 'gyeokja', name: '원고지', desc: '원고지 격자 무늬 바탕' },
    { id: 'nakgwan', name: '낙관', desc: '붉은 도장 무늬와 먹 제목' },
  ];
  const FONTS = [['small', '작게'], ['normal', '보통'], ['large', '크게']];

  const ai = () => JK.ai.isOn();
  function recommend(genreId) {
    const fam = JK.genre(genreId).family;
    const mats = fam === 'lit' ? ['wing', 'points'] : fam === 'gram' ? ['grammar', 'chosung'] : ['structure', 'points'];
    const slots = ai()
      ? (fam === 'lit' ? { '02': 10, '03': 5, '06': 3, '07-2': 2 } : { '02': 10, '04': 5, '05': 3, '07-2': 2 })
      : { '02': 10, '04': 5, '07': 8 };
    return { mats, slots };
  }

  // ---------- 상태 ----------
  const st = {
    units: [], // { id, title, passage }
    cfg: { title: '국어 교재', mode: 'recommend', mats: ['structure', 'points'], slots: { '02': 10, '04': 5 }, cover: true, toc: true, coverStyle: 'seocheop', font: 'normal', color: 'jjok', review: true, autoRetry: true, difficulty: 'HIGHEST', view: 'teacher' },
    book: null, jobs: [], busy: false, stop: false, tab: 'setup',
  };
  let rootEl = null;
  let saver = null;
  const setSave = (s) => { const e = $('#obSave'); if (e) e.textContent = s; };

  function unitPlan(u) {
    const g = JK.engine.detectGenre(u.passage).genre;
    if (st.cfg.mode === 'recommend') return Object.assign({ genre: g }, recommend(g));
    return { genre: g, mats: st.cfg.mats.slice(), slots: Object.assign({}, st.cfg.slots) };
  }
  function buildJobs() {
    const jobs = [];
    st.book.units.forEach((u, ui) => {
      u.plan.mats.forEach((m) => { const t = JK.materials.TYPE(m); if (t) jobs.push({ key: ui + ':m:' + m, ui, kind: 'mat', id: m, name: (ui + 1) + '단원 · ' + t.name }); });
      Object.keys(u.plan.slots).forEach((sid) => { const s = JK.slot(sid); if (s && u.plan.slots[sid] > 0) jobs.push({ key: ui + ':s:' + sid, ui, kind: 'slot', id: sid, name: (ui + 1) + '단원 · ' + JK.slotName(s, u.genre) }); });
      if (st.book.cfg.review) jobs.push({ key: ui + ':r', ui, kind: 'review', id: 'review', name: (ui + 1) + '단원 · 검토' });
    });
    return jobs.map((j) => Object.assign(j, { state: st.book.done[j.key] ? 'done' : st.book.failed[j.key] ? 'fail' : 'wait', msg: st.book.done[j.key] || st.book.failed[j.key] || '' }));
  }
  function newBook() {
    const units = st.units.filter((u) => u.passage.trim().length >= 20).map((u) => {
      const plan = unitPlan(u);
      return { id: u.id, title: u.title || '제목 없는 단원', passage: u.passage.trim(), genre: plan.genre, plan, mats: {}, sections: [] };
    });
    return { id: JK.ui.uid('b'), kind: 'oneclick', title: st.cfg.title || '국어 교재', cfg: JSON.parse(JSON.stringify(st.cfg)), units, done: {}, failed: {}, itemCount: 0, createdAt: new Date().toISOString() };
  }

  // ---------- 생성 ----------
  async function makeSection(u, sid) {
    const slot = JK.slot(sid);
    const count = u.plan.slots[sid];
    const project = { title: u.title, passage: u.passage, genre: u.genre, level: 'HIGH', difficulty: st.book.cfg.difficulty, extra: '', sections: u.sections };
    const base = { id: JK.ui.uid('s'), slot: sid, type: slot.type, mode: slot.mode, kind: slot.kind, title: JK.slotName(slot, u.genre), recipe: JK.recipeCode(u.genre, sid, project.difficulty), warnings: [] };
    if (!ai()) {
      if (!slot.practice) throw new Error('AI 연결 필요');
      const r = JK.engine.practice(project, slot, count);
      if (!r.items.length && !r.analysis) throw new Error('원문이 짧아 문항을 만들지 못했습니다.');
      return Object.assign(base, { engine: 'practice', model: '', items: r.items, analysis: r.analysis, warnings: r.warnings.slice(0, 1) });
    }
    const pr = JK.prompts.build({ project, slot, count, avoid: u.sections.flatMap((s) => (s.items || []).map(JK.engine.signature)) });
    const r = await JK.ai.generateJson({ system: pr.system, user: pr.user, meta: { purpose: 'generate', label: st.book.title + ' · ' + u.title + ' · ' + base.title, project, slot, count } });
    const norm = JK.engine.normalize(slot.type, r.data);
    if (!norm.items.length && !(norm.analysis && norm.analysis.blocks && norm.analysis.blocks.length)) throw new Error('쓸 수 있는 문항이 없습니다.');
    return Object.assign(base, { engine: 'ai', model: r.model || r.provider, items: norm.items, analysis: norm.analysis, warnings: r.switched ? ['보조 공급자(' + r.provider + ')로 만들었습니다.'] : [] });
  }
  async function reviewUnit(u) {
    if (!ai()) return '연습 모드라 구조·근거 검사만 했습니다';
    let n = 0, bad = 0;
    for (const sec of u.sections) {
      if (!(sec.type === 'mcq' || sec.type === 'ox') || !sec.items.length) continue;
      const pr = JK.prompts.buildSolver({ passage: u.passage }, sec);
      const r = await JK.ai.generateJson({ system: pr.system, user: pr.user, meta: { purpose: 'solve', label: '원클릭 검토 · ' + u.title, section: sec } });
      const answers = Array.isArray(r.data.answers) ? r.data.answers : [];
      sec.items.forEach((item, i) => {
        item.checks = (item.checks || []).filter((c) => c.id !== 'solver');
        const a = answers.find((x) => Number(x.n) === i + 1);
        if (!a) return;
        let got;
        if (item.type === 'ox') got = String(a.answer).trim().toUpperCase().charAt(0);
        else { const s = String(a.answer).trim(); const ci = C().indexOf(s.charAt(0)); got = ci >= 0 ? ci + 1 : Number((s.match(/\d+/) || [0])[0]); }
        n++;
        if (String(got) === String(item.answer)) item.checks.push({ id: 'solver', level: 'ok', msg: '독립 풀이 일치' });
        else { bad++; item.checks.push({ id: 'solver', level: 'fail', msg: '독립 풀이 불일치 (풀이 ' + (got || '?') + ', 정답 ' + item.answer + ')' }); }
      });
    }
    return '독립 풀이 ' + n + '문항 · 불일치 ' + bad;
  }

  async function runJobs(onlyFailed) {
    if (st.busy || !st.book) return;
    st.busy = true; st.stop = false;
    if (onlyFailed) Object.keys(st.book.failed).forEach((k) => delete st.book.failed[k]);
    st.tab = 'setup';
    st.jobs = buildJobs();
    draw();
    for (let pass = 0; pass < 2; pass++) {
      st.jobs = buildJobs();
      drawRun();
      for (const j of st.jobs) {
        if (st.stop) break;
        if (j.state === 'done' || j.state === 'fail') continue;
        const u = st.book.units[j.ui];
        j.state = 'run'; drawRun();
        try {
          if (j.kind === 'mat') {
            const res = await JK.materials.generate(j.id, { title: u.title, passage: u.passage });
            u.mats[j.id] = { data: res.data, engine: res.engine, model: res.model };
            j.msg = res.engine === 'ai' ? 'AI' : '연습 초안';
          } else if (j.kind === 'slot') {
            u.sections = u.sections.filter((s) => s.slot !== j.id);
            const sec = await makeSection(u, j.id);
            u.sections.push(sec);
            JK.engine.validateProject({ passage: u.passage, sections: u.sections });
            j.msg = sec.analysis ? '정리 1부' : sec.items.length + '문항';
          } else {
            JK.engine.validateProject({ passage: u.passage, sections: u.sections });
            j.msg = await reviewUnit(u);
          }
          j.state = 'done'; st.book.done[j.key] = j.msg;
        } catch (e) {
          j.state = /AI 연결 필요/.test(e.message) ? 'skip' : 'fail'; j.msg = e.message;
          if (j.state === 'fail') st.book.failed[j.key] = e.message; else st.book.done[j.key] = '건너뜀: ' + e.message;
        }
        st.book.itemCount = st.book.units.reduce((n, x) => n + x.sections.reduce((m, s) => m + (s.items || []).length, 0), 0);
        saver && saver.touch();
        drawRun();
      }
      // 빠진 부분 자동으로 한 번 더
      if (st.stop || !st.book.cfg.autoRetry || pass === 1 || !Object.keys(st.book.failed).length) break;
      Object.keys(st.book.failed).forEach((k) => delete st.book.failed[k]);
    }
    st.busy = false;
    st.jobs = buildJobs();
    const failed = st.jobs.filter((j) => j.state === 'fail').length;
    toast(st.stop ? '멈췄습니다. 「이어서 만들기」로 남은 부분을 만듭니다.' : failed ? '완료했지만 ' + failed + '개 부분이 빠졌습니다. 「빠진 부분 다시 만들기」를 눌러 주세요.' : '교재를 완성했습니다.');
    if (!st.stop && !failed) st.tab = 'book';
    draw();
  }

  // ---------- 한 권 조판 ----------
  function colorOf(id) { return COLORS.find((c) => c.id === id) || COLORS[0]; }
  function qHtml(item, n) {
    let h = '<div class="ob-q"><p class="ob-stem"><b>' + n + '.</b> ';
    if (item.type === 'mcq') {
      h += esc(item.stem) + '</p>' + (item.boogi ? '<div class="ob-boogi"><span>보 기</span>' + esc(item.boogi).replace(/\n/g, '<br>') + '</div>' : '') + '<ol class="ob-ch">' + item.choices.map((c, i) => '<li>' + C()[i] + ' ' + esc(c.text) + '</li>').join('') + '</ol>';
    } else if (item.type === 'ox') h += esc(item.statement) + ' <span class="ob-ox">( O / X )</span></p>';
    else if (item.type === 'blank') h += esc(item.question) + '</p><p class="ob-sub">▷ ' + esc(item.modelAnswer) + '</p>';
    else if (item.type === 'short') h += esc(item.question) + '</p>' + (item.condition ? '<p class="ob-sub">[조건] ' + esc(item.condition) + '</p>' : '') + '<div class="ob-write"></div>';
    else if (item.type === 'dd') h += esc(item.stem) + '</p><ol class="ob-ch">' + item.statements.map((s, i) => '<li>' + C()[i] + ' ' + esc(s.text) + '</li>').join('') + '</ol>';
    else h += '</p>';
    return h + '</div>';
  }
  function bookHtml(book) {
    const col = colorOf(book.cfg.color);
    const cv = book.cfg.coverStyle;
    let n = 0;
    const all = [];
    let h = '<div class="ob-book ob-fs-' + book.cfg.font + '" style="--ob:' + col.hex + '">';
    if (book.cfg.cover) {
      h += '<section class="ob-page ob-cover ob-cv-' + cv + '"><div class="ob-cv-inner"><small>' + esc((JK.getSettings && JK.getSettings().design.academy) || '진국어연구소') + '</small><h1>' + esc(book.title) + '</h1><p>' + book.units.length + '개 단원 · 자료와 문제, 정답과 해설</p>' + (cv === 'nakgwan' ? '<div class="ob-seal">眞</div>' : '') + '</div></section>';
    }
    if (book.cfg.toc) {
      h += '<section class="ob-page"><h2 class="ob-h2">차례</h2><ol class="ob-toc">' + book.units.map((u, i) => '<li><b>' + (i + 1) + '단원</b> ' + esc(u.title) + '<span>' + esc(JK.genre(u.genre).name) + ' · 자료 ' + Object.keys(u.mats).length + ' · 문제 ' + u.sections.reduce((m, s) => m + (s.items || []).length, 0) + '</span></li>').join('') + '<li><b>부록</b> 빠른 정답 · 정답과 해설</li></ol></section>';
    }
    book.units.forEach((u, i) => {
      h += '<section class="ob-page"><div class="ob-unit"><span>' + (i + 1) + '단원</span><h2>' + esc(u.title) + '</h2><em>' + esc(JK.genre(u.genre).name) + '</em></div>';
      h += '<div class="ob-passage' + (u.genre === 'POETRY' ? ' verse' : '') + '">' + u.passage.split(/\n\s*\n+/).map((p) => '<p>' + esc(p).replace(/\n/g, '<br>') + '</p>').join('') + '</div>';
      u.plan.mats.forEach((m) => { const r = u.mats[m]; if (r) h += JK.materials.renderHtml({ type: m, data: r.data, passage: u.passage, theme: col.mt, view: book.cfg.view || 'teacher' }, { bare: true }); });
      u.sections.forEach((sec) => {
        if (!(sec.items || []).length) return;
        h += '<h3 class="ob-sec">' + esc(sec.title) + '</h3><div class="ob-qs">';
        sec.items.forEach((item) => { n++; all.push({ n, item }); h += qHtml(item, n); });
        h += '</div>';
      });
      h += '</section>';
    });
    if (all.length) {
      h += '<section class="ob-page"><h2 class="ob-h2">빠른 정답</h2><table class="ob-quick">';
      for (let i = 0; i < all.length; i += 5) h += '<tr>' + all.slice(i, i + 5).map((x) => '<td><b>' + x.n + '</b> ' + esc(JK.sheet.answerShort(x.item)) + '</td>').join('') + '</tr>';
      h += '</table><h2 class="ob-h2">정답과 해설</h2><div class="ob-expl">' + all.map((x) => '<div class="ob-ex"><b>' + x.n + '.</b> ' + JK.sheet.answerLines(x.item).map((l) => esc(l)).join('<br>') + '</div>').join('') + '</div></section>';
    }
    return h + '</div>';
  }
  function bookBlocks(book) {
    const B = [];
    const P = (t, s, p) => B.push({ p: p || 'n', runs: [{ t, s }] });
    let first = true;
    const brk = () => { if (!first) B.push({ p: 'n', runs: [{ t: '' }], pageBreak: true }); first = false; };
    if (book.cfg.cover) { P(''); P(book.title, 'title', 'c'); P(book.units.length + '개 단원 · 자료와 문제, 정답과 해설', 'small', 'c'); first = false; }
    if (book.cfg.toc) { brk(); P('차례', 'sec'); book.units.forEach((u, i) => P((i + 1) + '단원  ' + u.title + '  (' + JK.genre(u.genre).name + ')')); P('부록  빠른 정답 · 정답과 해설'); }
    let n = 0;
    const all = [];
    book.units.forEach((u, i) => {
      brk();
      P((i + 1) + '단원  ' + u.title, 'sec');
      u.passage.split(/\n\s*\n+/).forEach((p) => { if (u.genre === 'POETRY') { p.split('\n').forEach((l) => P(l, undefined, 'i')); P(''); } else P('  ' + p.replace(/\n/g, ' ')); });
      u.plan.mats.forEach((m) => { const r = u.mats[m]; if (r) { P('■ ' + JK.materials.TYPE(m).name, 'sec'); JK.materials.toBlocks({ type: m, data: r.data, passage: u.passage, view: book.cfg.view || 'teacher' }).slice(1).forEach((b) => B.push(b)); } });
      u.sections.forEach((sec) => {
        if (!(sec.items || []).length) return;
        P('■ ' + sec.title, 'sec');
        sec.items.forEach((item) => {
          n++; all.push({ n, item });
          const lead = item.type === 'mcq' ? item.stem : item.type === 'ox' ? item.statement + '  ( O / X )' : item.type === 'dd' ? item.stem : item.question;
          B.push({ p: 'n', runs: [{ t: n + '. ', s: 'b' }, { t: lead }] });
          if (item.boogi) { P('< 보 기 >', 'b', 'i'); item.boogi.split('\n').forEach((l) => P(l, undefined, 'i')); }
          if (item.type === 'mcq') item.choices.forEach((c, k) => P(C()[k] + ' ' + c.text, undefined, 'i'));
          if (item.type === 'dd') item.statements.forEach((s, k) => P(C()[k] + ' ' + s.text, undefined, 'i'));
          if (item.type === 'blank') P('▷ ' + item.modelAnswer, undefined, 'i');
          if (item.type === 'short' && item.condition) P('[조건] ' + item.condition, undefined, 'i');
          P('');
        });
      });
    });
    if (all.length) {
      brk();
      P('빠른 정답', 'sec');
      for (let i = 0; i < all.length; i += 5) P(all.slice(i, i + 5).map((x) => x.n + ') ' + JK.sheet.answerShort(x.item)).join('     '), 'b');
      P('');
      P('정답과 해설', 'sec');
      all.forEach((x) => { P(x.n + '.', 'b'); JK.sheet.answerLines(x.item).forEach((l) => B.push({ p: 'a', runs: [{ t: l, s: 'r' }] })); });
    }
    return B;
  }

  JK.ui.addStyle('room-oneclick', `
.ob-layout { display: grid; grid-template-columns: minmax(360px, 480px) minmax(0, 1fr); gap: 18px; align-items: start; }
.ob-unit-in { border: 1px solid var(--line); border-radius: 12px; padding: 10px; margin-bottom: 8px; background: #fffdf9; }
.ob-unit-in .row { margin-bottom: 6px; }
.ob-unit-in textarea { min-height: 90px; font-family: var(--serif); }
.ob-chk { display: grid; grid-template-columns: 1fr 1fr; gap: 4px 10px; font-size: 13.5px; }
.ob-chk label { display: flex; gap: 6px; align-items: center; }
.ob-slot { display: grid; grid-template-columns: 1fr 70px; gap: 6px; align-items: center; font-size: 13.5px; }
.ob-slot input { padding: 4px 6px; }
.ob-colors { display: flex; gap: 6px; flex-wrap: wrap; }
.ob-color { border: 2px solid transparent; border-radius: 999px; padding: 3px 10px 3px 4px; background: var(--line2); display: inline-flex; gap: 6px; align-items: center; font-size: 13px; cursor: pointer; }
.ob-color i { width: 16px; height: 16px; border-radius: 50%; display: inline-block; }
.ob-color.on { border-color: var(--ink); background: #fff; }
.ob-book { --ob: #2f4f8f; font-family: var(--serif); color: #1a1a1a; font-size: 10.3pt; line-height: 1.65; }
.ob-fs-small { font-size: 9.3pt; } .ob-fs-large { font-size: 11.5pt; }
.ob-page { background: #fff; width: 210mm; min-height: 297mm; margin: 0 auto 14px; padding: 14mm 13mm; box-shadow: 0 6px 24px rgba(40,25,5,.18); break-after: page; }
.ob-cover { display: flex; align-items: stretch; padding: 0; overflow: hidden; }
.ob-cv-inner { flex: 1; display: flex; flex-direction: column; justify-content: center; align-items: center; text-align: center; padding: 30mm 20mm; position: relative; }
.ob-cover h1 { font-size: 30pt; margin: 14px 0 8px; letter-spacing: -.02em; }
.ob-cover small { font-family: var(--ui); letter-spacing: .2em; color: var(--ob); }
.ob-cv-seocheop .ob-cv-inner { margin: 14mm; border: 3px double var(--ob); }
.ob-cv-seocheop h1 { writing-mode: vertical-rl; font-size: 34pt; border-left: 1px solid var(--ob); border-right: 1px solid var(--ob); padding: 0 10px; }
.ob-cv-tti .ob-cv-inner { justify-content: flex-end; padding-bottom: 0; }
.ob-cv-tti .ob-cv-inner::after { content: ""; display: block; width: 100%; height: 70mm; background: var(--ob); margin-top: 20mm; }
.ob-cv-yeobaek .ob-cv-inner { align-items: flex-start; text-align: left; }
.ob-cv-yeobaek h1 { font-weight: 400; border-top: 1px solid var(--ob); padding-top: 10px; }
.ob-cv-gyeokja .ob-cv-inner { background-image: linear-gradient(color-mix(in srgb, var(--ob) 25%, #fff) 1px, transparent 1px), linear-gradient(90deg, color-mix(in srgb, var(--ob) 25%, #fff) 1px, transparent 1px); background-size: 11mm 11mm; }
.ob-cv-gyeokja h1 { background: #fff; padding: 6px 16px; border: 2px solid var(--ob); }
.ob-cv-nakgwan h1 { color: #222; }
.ob-seal { width: 26mm; height: 26mm; background: #b3261e; color: #fff; font-size: 48pt; display: grid; place-items: center; border-radius: 4mm; transform: rotate(-6deg); margin-top: 16mm; }
.ob-h2 { color: var(--ob); border-bottom: 2px solid var(--ob); padding-bottom: 4px; font-family: var(--ui); }
.ob-toc { list-style: none; padding: 0; }
.ob-toc li { padding: 8px 0; border-bottom: 1px dotted #bbb; display: flex; gap: 10px; align-items: baseline; flex-wrap: wrap; }
.ob-toc b { color: var(--ob); font-family: var(--ui); min-width: 52px; }
.ob-toc span { margin-left: auto; font-family: var(--ui); font-size: 9pt; color: #777; }
.ob-unit { display: flex; align-items: baseline; gap: 10px; border-bottom: 3px solid var(--ob); padding-bottom: 6px; margin-bottom: 10px; }
.ob-unit span { background: var(--ob); color: #fff; font-family: var(--ui); font-weight: 700; border-radius: 6px; padding: 2px 8px; }
.ob-unit h2 { margin: 0; font-size: 17pt; }
.ob-unit em { margin-left: auto; font-style: normal; color: #777; font-family: var(--ui); font-size: 9pt; }
.ob-passage { border: 1px solid #555; padding: 8px 11px; margin-bottom: 10px; text-align: justify; }
.ob-passage p { text-indent: 1em; margin: 0 0 4px; }
.ob-passage.verse p { text-indent: 0; padding-left: 1em; margin-bottom: 9px; }
.ob-sec { font-family: var(--ui); font-size: 11pt; color: var(--ob); border-left: 4px solid var(--ob); padding-left: 8px; margin: 14px 0 6px; }
.ob-qs { column-count: 2; column-gap: 8mm; column-rule: 1px solid #ccc; }
.ob-q { break-inside: avoid; margin-bottom: 10px; }
.ob-stem { margin: 0 0 3px; }
.ob-stem b { font-style: italic; }
.ob-ch { list-style: none; margin: 0; padding: 0; }
.ob-ch li { padding-left: 1.3em; text-indent: -1.3em; }
.ob-sub { margin: 0; padding-left: 1em; }
.ob-ox { font-family: var(--ui); color: #666; }
.ob-write { height: 46px; border-bottom: 1px dotted #999; }
.ob-boogi { border: 1px solid #333; padding: 9px 8px 4px; margin: 6px 0; position: relative; font-size: 9.5pt; }
.ob-boogi span { position: absolute; top: -9px; left: 50%; transform: translateX(-50%); background: #fff; padding: 0 8px; font-size: 8.5pt; }
.ob-quick { width: 100%; border-collapse: collapse; font-family: var(--ui); font-size: 9pt; margin-bottom: 12px; }
.ob-quick td { border: 1px solid #999; padding: 3px 6px; width: 20%; }
.ob-expl { column-count: 2; column-gap: 8mm; font-family: var(--ui); font-size: 8.4pt; color: #b00000; line-height: 1.5; }
.ob-ex { break-inside: avoid; margin-bottom: 6px; }
.ob-ex b { color: #222; }
.ob-wrap { background: #e9e1d2; border-radius: var(--r); padding: 18px; max-height: calc(100vh - 150px); overflow: auto; }
@media print { #printRoot .ob-page { box-shadow: none; margin: 0; width: auto; min-height: 0; padding: 0; } #printRoot .ob-cover { min-height: 270mm; } }
@media (max-width: 1100px) { .ob-layout { grid-template-columns: 1fr; } }
`);

  // ---------- 화면 ----------
  function render(main) {
    rootEl = document.createElement('div');
    main.innerHTML = '';
    main.appendChild(rootEl);
    if (!st.units.length) st.units.push({ id: JK.ui.uid('u'), title: '', passage: '' });
    rootEl.addEventListener('click', onClick);
    rootEl.addEventListener('input', onInput);
    rootEl.addEventListener('change', onChange);
    draw();
  }
  function draw() {
    if (!rootEl) return;
    const c = st.cfg;
    const mats = JK.materials ? JK.materials.TYPES.filter((t) => !t.needMode && t.id !== 'cover' && t.id !== 'compare') : [];
    let left = '<div class="card"><h2><span class="step">1</span>단원(지문) <span class="hint">한 지문 = 한 단원</span></h2>' +
      '<input type="text" data-cf="title" value="' + esc(c.title) + '" placeholder="교재 제목" style="margin-bottom:8px">' +
      st.units.map((u, i) => '<div class="ob-unit-in"><div class="row"><b>' + (i + 1) + '단원</b><input type="text" data-u="title" data-i="' + i + '" value="' + esc(u.title) + '" placeholder="단원 제목(작품명)" style="flex:1"><button class="btn sm danger" data-ob="delu" data-i="' + i + '">삭제</button></div><textarea data-u="passage" data-i="' + i + '" placeholder="지문을 붙여 넣으세요.">' + esc(u.passage) + '</textarea></div>').join('') +
      '<div class="row"><button class="btn sm" data-ob="addu">단원 추가</button><button class="btn sm" data-ob="files">파일로 여러 단원 추가</button><button class="btn sm" data-ob="samples">샘플 2단원</button></div></div>';
    left += '<div class="card"><h2><span class="step">2</span>구성</h2><div class="seg">' + [['recommend', '추천 구성'], ['custom', '직접 고르기']].map((m) => '<button type="button" data-ob="mode" data-v="' + m[0] + '" class="' + (c.mode === m[0] ? 'on' : '') + '">' + m[1] + '</button>').join('') + '</div>';
    if (c.mode === 'recommend') {
      left += '<p class="hint" style="margin-top:8px">단원마다 갈래를 보고 고릅니다. 문학: 날개형 정리 + 출제포인트 독해 + OX·표현·보기 연계·서술형 / 비문학: 구조도 + 출제포인트 + OX·불일치·고난도·서술형' + (ai() ? '' : ' (지금은 연습 모드라 OX·불일치·키워드 빈칸만 만듭니다)') + '.</p>';
    } else {
      left += '<label class="fld">앞부분 자료</label><div class="ob-chk">' + mats.map((t) => '<label><input type="checkbox" data-mat="' + t.id + '"' + (c.mats.includes(t.id) ? ' checked' : '') + '>' + esc(t.name) + '</label>').join('') + '</div>' +
        '<label class="fld">문제 (문항 수, 0이면 빼기)</label>' + JK.SLOTS.map((s) => '<div class="ob-slot"><span>' + esc(s.id + ' ' + s.name) + (s.practice ? '' : ' <span class="tag ai">AI</span>') + '</span><input type="number" min="0" max="' + s.max + '" data-slot="' + s.id + '" value="' + (c.slots[s.id] || 0) + '"></div>').join('');
    }
    left += '</div><div class="card"><h2><span class="step">3</span>모양</h2><div class="ob-chk"><label><input type="checkbox" data-cf="cover"' + (c.cover ? ' checked' : '') + '>표지 넣기</label><label><input type="checkbox" data-cf="toc"' + (c.toc ? ' checked' : '') + '>목차 넣기</label>' +
      '<label><input type="checkbox" data-cf="review"' + (c.review ? ' checked' : '') + '>AI 검토(독립 풀이)</label><label><input type="checkbox" data-cf="autoRetry"' + (c.autoRetry ? ' checked' : '') + '>빠진 부분 자동 재시도</label></div>' +
      '<label class="fld">표지 디자인</label><select data-cf="coverStyle">' + COVERS.map((x) => '<option value="' + x.id + '"' + (x.id === c.coverStyle ? ' selected' : '') + '>' + esc(x.name + ' — ' + x.desc) + '</option>').join('') + '</select>' +
      '<label class="fld">테마 색</label><div class="ob-colors">' + COLORS.map((x) => '<button type="button" class="ob-color' + (x.id === c.color ? ' on' : '') + '" data-ob="color" data-v="' + x.id + '"><i style="background:' + x.hex + '"></i>' + esc(x.name) + '</button>').join('') + '</div>' +
      '<div class="cond-grid"><div><label class="fld">글자 크기</label><div class="seg">' + FONTS.map((f) => '<button type="button" data-ob="font" data-v="' + f[0] + '" class="' + (c.font === f[0] ? 'on' : '') + '">' + f[1] + '</button>').join('') + '</div></div>' +
      '<div><label class="fld">난도</label><div class="seg">' + JK.DIFFS.map((d) => '<button type="button" data-ob="diff" data-v="' + d.id + '" class="' + (c.difficulty === d.id ? 'on' : '') + '">' + esc(d.name) + '</button>').join('') + '</div></div></div>' +
      '<div class="gen-bar" style="margin-top:14px"><div class="gen-sum">' + (ai() ? '<span class="chip violet">AI로 만들기</span>' : '<span class="chip warn">연습 모드</span>') + '</div><div class="row">' +
      (st.busy ? '<button class="btn" data-ob="stop">중지</button>' : '') +
      (!st.busy && st.book && st.jobs.some((j) => j.state === 'wait') ? '<button class="btn" data-ob="resume">이어서 만들기</button>' : '') +
      (!st.busy && st.book && st.jobs.some((j) => j.state === 'fail') ? '<button class="btn" data-ob="retry">빠진 부분 다시 만들기</button>' : '') +
      '<button class="btn primary" data-ob="make"' + (st.busy ? ' disabled' : '') + '>' + (st.busy ? '만드는 중…' : '교재 만들기') + '</button></div></div><div id="obRun"></div></div>';

    let right = '<div class="pane-head"><div class="tabs"><button type="button" data-ob="tab" data-v="setup" class="' + (st.tab === 'setup' ? 'on' : '') + '">진행</button><button type="button" data-ob="tab" data-v="book" class="' + (st.tab === 'book' ? 'on' : '') + '">한 권 미리보기</button></div>' +
      (st.book ? '<div class="toolbar"><div class="seg">' + [['student', '학생용 자료'], ['teacher', '교사용 자료']].map((m) => '<button type="button" data-ob="view" data-v="' + m[0] + '" class="' + ((st.book.cfg.view || 'teacher') === m[0] ? 'on' : '') + '">' + m[1] + '</button>').join('') + '</div><button class="btn sm dark" data-ob="print">인쇄·PDF</button><button class="btn sm" data-ob="hwpx">HWPX</button><button class="btn sm" data-ob="json">JSON</button></div>' : '') + '</div>';
    if (!st.book) right += '<div class="empty"><b>아직 만든 교재가 없습니다</b>왼쪽에 단원을 넣고 「교재 만들기」를 눌러 주세요. 표지 → 목차 → 단원별 자료·문제 → 빠른 정답 → 해설 순서로 한 권이 됩니다.</div>';
    else if (st.tab === 'book') right += '<div class="ob-wrap"><div style="zoom:.72">' + bookHtml(st.book) + '</div></div>';
    else right += '<div class="card"><h2>' + esc(st.book.title) + '</h2><p class="hint">단원 ' + st.book.units.length + '개 · 문항 ' + st.book.itemCount + '개</p>' + JK.ui.progressHtml(st.jobs) + '</div>';
    rootEl.innerHTML = '<div class="page-head"><div><h1>원클릭 교재</h1><p>지문 여러 개를 넣으면 표지·목차·단원별 정리 자료·문제·정답과 해설까지 한 권으로 묶습니다.</p></div><div class="head-actions"><span class="save-state" id="obSave"></span><button class="btn" data-ob="newbook">새 교재</button></div></div>' +
      '<div class="ob-layout"><section>' + left + '</section><section id="obRight">' + right + '</section></div>';
  }
  function drawRun() {
    const box = rootEl && $('#obRight', rootEl);
    if (!box) return;
    if (st.tab !== 'setup') { st.tab = 'setup'; draw(); return; }
    const card = box.querySelector('.card');
    if (card) card.innerHTML = '<h2>' + esc(st.book.title) + '</h2><p class="hint">단원 ' + st.book.units.length + '개 · 문항 ' + st.book.itemCount + '개</p>' + JK.ui.progressHtml(st.jobs);
    else draw();
  }

  async function addFiles() {
    const inp = document.createElement('input');
    inp.type = 'file'; inp.multiple = true; inp.accept = '.txt,.hwpx,.pdf,.png,.jpg,.jpeg,.webp';
    inp.onchange = async () => {
      for (const f of Array.from(inp.files)) {
        try { toast(f.name + ' 읽는 중…'); const r = await JK.ui.readFileText(f, { mode: 'passage' }); st.units = st.units.filter((u) => u.passage.trim()); st.units.push({ id: JK.ui.uid('u'), title: f.name.replace(/\.[^.]+$/, ''), passage: r.text }); }
        catch (e) { toast(f.name + ': ' + e.message); }
      }
      draw();
    };
    inp.click();
  }

  async function onClick(ev) {
    const b = ev.target.closest('[data-ob]');
    if (!b) return;
    const a = b.dataset.ob, c = st.cfg;
    if (a === 'addu') { st.units.push({ id: JK.ui.uid('u'), title: '', passage: '' }); draw(); }
    else if (a === 'delu') { st.units.splice(Number(b.dataset.i), 1); if (!st.units.length) st.units.push({ id: JK.ui.uid('u'), title: '', passage: '' }); draw(); }
    else if (a === 'files') addFiles();
    else if (a === 'samples') { st.units = JK.SAMPLES.map((s) => ({ id: JK.ui.uid('u'), title: s.title, passage: s.text })); draw(); }
    else if (a === 'mode') { c.mode = b.dataset.v; draw(); }
    else if (a === 'color') { c.color = b.dataset.v; if (st.book) { st.book.cfg.color = c.color; saver && saver.touch(); } draw(); }
    else if (a === 'font') { c.font = b.dataset.v; if (st.book) { st.book.cfg.font = c.font; saver && saver.touch(); } draw(); }
    else if (a === 'diff') { c.difficulty = b.dataset.v; draw(); }
    else if (a === 'tab') { st.tab = b.dataset.v; draw(); }
    else if (a === 'view' && st.book) { st.book.cfg.view = b.dataset.v; saver && saver.touch(); draw(); }
    else if (a === 'newbook') { if (st.busy) return; st.book = null; st.jobs = []; st.tab = 'setup'; setSave(''); draw(); }
    else if (a === 'make') {
      if (st.busy) return;
      if (!st.units.some((u) => u.passage.trim().length >= 20)) { toast('지문을 20자 이상 넣은 단원이 하나 이상 있어야 합니다.'); return; }
      st.book = newBook();
      saver = JK.autosaver(() => st.book, setSave);
      st.tab = 'setup';
      draw();
      runJobs(false);
    }
    else if (a === 'resume') runJobs(false);
    else if (a === 'retry') runJobs(true);
    else if (a === 'stop') { st.stop = true; toast('지금 만드는 부분까지만 하고 멈춥니다.'); }
    else if (a === 'print' && st.book) JK.exporter.print(bookHtml(st.book), { paper: 'A4', title: st.book.title, margin: '8mm 8mm' });
    else if (a === 'hwpx' && st.book) {
      try { await JK.exporter.hwpx({ title: st.book.title, paper: 'A4', cols: 1, blocks: bookBlocks(st.book) }, st.book.title); toast('HWPX를 내려받았습니다. 단원마다 쪽이 나뉩니다.'); }
      catch (e) { toast('실패: ' + e.message); }
    }
    else if (a === 'json' && st.book) JK.exporter.json(Object.assign({ schema: 'jinkuk.oneclick/v1' }, st.book), st.book.title);
  }
  function onInput(ev) {
    const t = ev.target;
    if (t.dataset.u) { const u = st.units[Number(t.dataset.i)]; if (u) u[t.dataset.u] = t.value; }
    else if (t.dataset.cf === 'title') { st.cfg.title = t.value; if (st.book) { st.book.title = t.value; saver && saver.touch(); } }
  }
  function onChange(ev) {
    const t = ev.target, c = st.cfg;
    if (t.dataset.mat) { c.mats = c.mats.filter((x) => x !== t.dataset.mat); if (t.checked) c.mats.push(t.dataset.mat); }
    else if (t.dataset.slot) { const s = JK.slot(t.dataset.slot); c.slots[t.dataset.slot] = Math.max(0, Math.min(s.max, Number(t.value) || 0)); }
    else if (t.dataset.cf && t.type === 'checkbox') { c[t.dataset.cf] = t.checked; if (st.book && ['cover', 'toc'].includes(t.dataset.cf)) { st.book.cfg[t.dataset.cf] = t.checked; saver && saver.touch(); draw(); } }
    else if (t.dataset.cf === 'coverStyle') { c.coverStyle = t.value; if (st.book) { st.book.cfg.coverStyle = t.value; saver && saver.touch(); } }
  }

  JK.registerRoom({
    id: 'oneclick', name: '원클릭 교재', icon: '卷', group: '자료', order: 10, kinds: ['oneclick'],
    render,
    openDoc(doc) {
      st.book = doc; st.book.done = st.book.done || {}; st.book.failed = st.book.failed || {};
      st.cfg = Object.assign({}, st.cfg, doc.cfg || {});
      st.units = doc.units.map((u) => ({ id: u.id, title: u.title, passage: u.passage }));
      st.jobs = buildJobs();
      st.tab = 'book';
      saver = JK.autosaver(() => st.book, setSave);
      draw();
      setSave('저장됨');
    },
  });
  JK.oneclick = { bookHtml, bookBlocks, COLORS, COVERS };
})();
