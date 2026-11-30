// 진국어연구소 · 화면 (출제실, 보관함, 레시피, 설정)
(function () {
  'use strict';
  const JK = window.JK;
  const E = JK.engine;
  const esc = JK.sheet.esc;
  const C = E.CIRCLED;
  const $ = (s, r) => (r || document).querySelector(s);
  const main = $('#main');
  const DEV = /[?&]dev\b/.test(location.search);

  // ---------- 상태 ----------
  const DEFAULTS = {
    ai: { provider: 'none', key: '', model: '', models: [], solver: true },
    design: { academy: '', header: '국어 영역', footer: '진국어연구소 · 수업용 자체 제작 문항', accent: '#b4532a', paper: 'A4', cols: 2 },
    // 기본 출력: 문항 바로 아래 + 미주
    sheet: { answers: 'below', endnote: true, quick: false, titles: true, passage: true },
  };
  function loadSettings() {
    let s = {};
    try { s = JSON.parse(localStorage.getItem('jk.settings.v1') || '{}'); } catch (e) { s = {}; }
    return { ai: Object.assign({}, DEFAULTS.ai, s.ai || {}), design: Object.assign({}, DEFAULTS.design, s.design || {}), sheet: Object.assign({}, DEFAULTS.sheet, s.sheet || {}), presets: Array.isArray(s.presets) ? s.presets : [] };
  }
  function saveSettings() { try { localStorage.setItem('jk.settings.v1', JSON.stringify(S.settings)); } catch (e) { /* 저장소 사용 불가 */ } }

  const S = {
    view: 'studio', pane: 'review', project: null, list: [], settings: loadSettings(),
    busy: false, cancel: false, progress: [], saveState: '',
    get sheet() { return this.settings.sheet; },
    recipeGenre: null, recipeDiff: null, aiMsg: '',
  };
  JK.getSettings = () => S.settings;

  const uid = (p) => (p || 'p') + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  function newProject() {
    const picks = {};
    JK.ALL_SLOTS().forEach((s) => { picks[s.id] = { on: false, count: s.count }; });
    picks['02'] = { on: true, count: 10 };
    picks['04'] = { on: true, count: 5 };
    const now = new Date().toISOString();
    return { id: uid('p'), kind: 'exam', subject: 'KOREAN', title: '', passage: '', genre: 'READING', genreAuto: true, level: 'HIGH', difficulty: 'HIGHEST', grammarUnit: '', rwComposition: 'AUTO', rwRoles: '', extra: '', picks, sections: [], createdAt: now, updatedAt: now };
  }
  function fixProject(p) {
    p.picks = p.picks || {};
    JK.ALL_SLOTS().forEach((s) => { if (!p.picks[s.id]) p.picks[s.id] = { on: false, count: s.count }; });
    if (!p.subject) p.subject = 'KOREAN';
    if (!p.kind) p.kind = 'exam';
    p.sections = p.sections || [];
    if (p.genreAuto == null) p.genreAuto = false;
    return p;
  }
  const aiOn = () => JK.ai.isOn();
  const providerName = (id) => (JK.ai.PROVIDERS.concat([JK.ai.MOCK]).find((p) => p.id === id) || {}).name || id;

  // ---------- 저장 ----------
  let saveTimer = null;
  function setSave(t) { S.saveState = t; const el = $('#saveState'); if (el) el.textContent = t; }
  function touch() {
    const p = S.project;
    p.updatedAt = new Date().toISOString();
    try { localStorage.setItem('jk.current', p.id); } catch (e) { /* 무시 */ }
    setSave('저장 중…');
    clearTimeout(saveTimer);
    saveTimer = setTimeout(flush, 500);
  }
  const Store = JK.store;
  async function flush() {
    clearTimeout(saveTimer);
    const p = S.project;
    if (!p) return;
    if (!p.passage && !p.title && !p.sections.length) { setSave(''); return; }
    try { setSave(await Store.save(p)); }
    catch (e) {
      try { localStorage.setItem('jk.proj.' + p.id, JSON.stringify(p)); setSave('서버 저장 실패 · 이 브라우저에 보관'); }
      catch (e2) { setSave('저장 실패 (브라우저 저장 공간을 확인해 주세요)'); }
    }
  }
  async function loadProject(id) {
    const p = await Store.load(id);
    return p ? fixProject(p) : null;
  }

  // ---------- 공통 화면 요소 ----------
  let toastTimer = null;
  function toast(msg) {
    const el = $('#toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 3200);
  }
  function download(name, blob) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  }
  const fileBase = () => (S.project.title || '진국어연구소 문항').replace(/[\\/:*?"<>|]/g, ' ').trim() || '진국어연구소 문항';
  const CORE_NAV = [
    { id: 'studio', name: '출제실', icon: '文', group: '출제', order: 10 },
    { id: 'library', name: '보관함', icon: '庫', group: '관리', order: 90 },
    { id: 'recipes', name: '레시피', icon: '譜', group: '관리', order: 92 },
    { id: 'settings', name: '설정', icon: '設', group: '관리', order: 99 },
  ];
  const GROUPS = ['출제', '자료', '분석', '관리'];
  function renderNav() {
    const items = CORE_NAV.concat(JK.roomOrder.map((id) => JK.rooms[id]).filter(Boolean).map((r) => ({ id: r.id, name: r.name, icon: r.icon || '·', group: r.group || '자료', order: r.order || 50 })));
    const nav = $('#nav');
    nav.innerHTML = GROUPS.map((g) => {
      const list = items.filter((x) => x.group === g).sort((a, b) => a.order - b.order);
      if (!list.length) return '';
      return '<div class="nav-group"><small>' + esc(g) + '</small>' + list.map((x) => '<button type="button" data-view="' + x.id + '" class="' + (x.id === S.view ? 'on' : '') + '"><i>' + esc(x.icon) + '</i>' + esc(x.name) + '</button>').join('') + '</div>';
    }).join('');
  }
  function renderShell() {
    renderNav();
    const chip = $('#aiChip');
    const a = S.settings.ai;
    chip.className = 'ai-chip ' + (aiOn() ? 'on' : 'off');
    chip.innerHTML = aiOn()
      ? '<b>AI 연결됨</b>' + esc(providerName(a.provider)) + (a.model ? ' · ' + esc(a.model) : '')
      : '<b>연습 모드</b>AI를 연결하면 전체 슬롯을 씁니다';
    $('#verText').textContent = 'MVP v' + JK.VERSION;
  }
  function render() {
    renderShell();
    if (S.view === 'studio') renderStudio();
    else if (S.view === 'library') renderLibrary();
    else if (S.view === 'recipes') renderRecipesPage();
    else if (S.view === 'settings') renderSettings();
    else if (JK.rooms[S.view]) {
      try { JK.rooms[S.view].render(main, roomCtx()); } catch (e) { console.error(e); main.innerHTML = '<div class="empty"><b>화면을 그리지 못했습니다</b>' + esc(e.message) + '</div>'; }
    } else { S.view = 'studio'; renderStudio(); }
  }

  // 방(메뉴)에 넘겨 주는 도우미
  function roomCtx() {
    return {
      settings: S.settings, saveSettings, go(view) { S.view = view; render(); main.focus(); },
      refreshShell: renderShell,
      // 다른 방에서 만든 지문을 출제실로 보낸다
      async sendToStudio(o) {
        await flush();
        const p = newProject();
        p.title = o.title || ''; p.passage = o.passage || '';
        if (o.subject) p.subject = o.subject;
        if (o.genre) { p.genre = o.genre; p.genreAuto = false; }
        if (o.extra) p.extra = o.extra;
        if (o.twin) p.twin = o.twin;
        S.project = p; S.progress = []; S.view = 'studio'; S.pane = 'review';
        try { localStorage.setItem('jk.current', p.id); } catch (e) { /* 무시 */ }
        touch(); render();
      },
    };
  }
  JK.ctx = roomCtx;

  // ---------- 출제실 ----------
  function renderStudio() {
    const p = S.project;
    main.innerHTML =
      '<div class="page-head"><div><h1>출제실</h1><p>원문을 넣고 레시피를 고르면, 근거와 검증 결과가 붙은 문항이 만들어집니다.</p></div>' +
      '<div class="head-actions"><span class="save-state" id="saveState">' + esc(S.saveState) + '</span>' +
      '<button class="btn" data-act="newDoc">새 문서</button></div></div>' +
      '<div class="studio"><section>' +
      '<div class="card"><h2><span class="step">1</span>원문</h2>' +
      '<input type="text" id="fTitle" placeholder="제목 (예: 김소월, 「진달래꽃」)" value="' + esc(p.title) + '">' +
      '<div class="row" style="margin:8px 0"><select id="fSample" aria-label="샘플 지문"><option value="">샘플 지문 넣기</option>' +
      JK.SAMPLES.map((s) => '<option value="' + s.id + '">' + esc(s.label) + '</option>').join('') + '</select>' +
      '<button class="btn" data-act="pickFile">파일 불러오기</button></div>' +
      '<textarea id="fPassage" placeholder="문항을 만들 지문을 붙여 넣으세요.&#10;&#10;시는 연과 연 사이를 빈 줄로 띄우고, 산문은 문단 사이를 빈 줄로 띄우면 가장 정확합니다.&#10;TXT·HWPX 파일도 불러올 수 있습니다.">' + esc(p.passage) + '</textarea>' +
      '<div class="info" id="srcInfo"></div></div>' +
      '<div class="card"><h2><span class="step">2</span>조건</h2>' +
      '<label class="fld">과목</label><div class="seg" id="segSubject">' + JK.SUBJECTS.map((x) => '<button type="button" data-act="setSubject" data-val="' + x.id + '">' + esc(x.name) + '</button>').join('') + '</div>' +
      '<div class="cond-grid">' +
      (p.subject === 'KOREAN' ? '<div><label class="fld" for="fGenre">영역</label><select id="fGenre"><option value="AUTO">자동 판별</option>' +
      JK.GENRES.map((g) => '<option value="' + g.id + '">' + esc(g.name) + '</option>').join('') + '</select></div>' : '<div><label class="fld">자료</label><p class="hint" style="margin-top:8px">' + (p.subject === 'ENGLISH' ? '영어 지문을 넣어 주세요.' : '교과서·학교 프린트의 단원 내용을 넣어 주세요.') + '</p></div>') +
      '<div><label class="fld">학교급</label><div class="seg" id="segLevel">' +
      [['HIGH', '고등'], ['MIDDLE', '중등']].map((x) => '<button type="button" data-act="setLevel" data-val="' + x[0] + '">' + x[1] + '</button>').join('') + '</div></div>' +
      '<div style="grid-column:1/-1"><label class="fld">난도</label><div class="seg" id="segDiff">' +
      JK.DIFFS.map((d) => '<button type="button" data-act="setDiff" data-val="' + d.id + '" title="' + esc(d.hint) + '">' + esc(d.name) + ' <span class="hint">' + esc(d.hint) + '</span></button>').join('') + '</div></div></div>' +
      '<div id="condExtra"></div>' +
      (p.twin ? '<div class="note"><b>동형 출제 반영 중</b> · 시험지 분석의 유형 정보가 추가 요청에 들어 있습니다. <button class="btn sm" data-act="clearTwin">해제</button></div>' : '') +
      '<details class="more"' + (p.extra ? ' open' : '') + '><summary>추가 요청·학교 프린트 내용 (AI 연결 시 반영)</summary>' +
      '<textarea id="fExtra" placeholder="예) 2연의 반어적 표현을 반드시 물어 줘.&#10;예) 학교 프린트 필기 내용을 붙여 넣으면 그 내용을 우선 반영합니다.">' + esc(p.extra) + '</textarea></details></div>' +
      '<div class="card"><h2><span class="step">3</span>레시피</h2><div class="recipes" id="recipeGrid"></div></div>' +
      '<div class="card" id="genCard"></div>' +
      '</section><section id="pane"></section></div>';
    updateSrcInfo(true);
    renderSegs();
    renderCondExtra();
    renderRecipeGrid();
    renderGen();
    renderPane();
  }
  // 문법 단원·독서와 작문 구성
  function renderCondExtra() {
    const p = S.project;
    const el = $('#condExtra');
    if (!el) return;
    let h = '';
    if (p.subject === 'KOREAN' && p.genre === 'GRAMMAR') {
      h += '<label class="fld" for="fGUnit">문법 단원</label><select id="fGUnit"><option value="">단원 지정 안 함</option>' + JK.GRAMMAR_UNITS.map((u) => '<option value="' + u.id + '"' + (p.grammarUnit === u.id ? ' selected' : '') + '>' + esc(u.name) + '</option>').join('') + '</select>';
    }
    if (p.subject === 'KOREAN' && p.genre === 'READING_WRITING') {
      h += '<label class="fld" for="fRW">독서·작문 자료 구성</label><select id="fRW">' + JK.RW_COMPOSITIONS.map((c) => '<option value="' + c.id + '"' + (p.rwComposition === c.id ? ' selected' : '') + '>' + esc(c.name) + '</option>').join('') + '</select>';
      if (p.rwComposition === 'DIRECT') h += '<textarea id="fRWRoles" rows="3" style="margin-top:6px" placeholder="예) 1~2문단: 읽기 자료 (가)&#10;3문단: 학생 초고&#10;마지막 표: 글쓰기 계획">' + esc(p.rwRoles) + '</textarea>';
    }
    el.innerHTML = h;
  }
  function renderSegs() {
    const p = S.project;
    document.querySelectorAll('#segSubject button').forEach((b) => b.classList.toggle('on', b.dataset.val === (p.subject || 'KOREAN')));
    document.querySelectorAll('#segLevel button').forEach((b) => b.classList.toggle('on', b.dataset.val === p.level));
    document.querySelectorAll('#segDiff button').forEach((b) => b.classList.toggle('on', b.dataset.val === p.difficulty));
  }
  function updateSrcInfo(first) {
    const p = S.project;
    const el = $('#srcInfo');
    if (!el) return;
    let reason = '';
    const before = p.genre;
    if (p.genreAuto && (p.subject || 'KOREAN') === 'KOREAN') {
      const det = E.detectGenre(p.passage);
      if (det.confidence > 0) p.genre = det.genre;
      reason = det.reasons[0] || '';
    }
    const st = E.stats(p.passage, p.genre);
    const g = JK.genre(p.genre);
    el.innerHTML = p.passage.trim()
      ? '<span class="chip">공백 제외 ' + st.chars.toLocaleString() + '자</span>' +
        '<span class="chip">' + st.paragraphs + (st.verse ? '연' : '문단') + ' · ' + st.units + (st.verse ? '행' : '문장') + '</span>' +
        ((p.subject || 'KOREAN') === 'KOREAN' ? '<span class="chip accent" title="' + esc(reason) + '">영역: ' + esc(g.name) + (p.genreAuto ? ' (자동)' : ' (직접 지정)') + '</span>' : '<span class="chip accent">과목: ' + esc(JK.subject(p.subject).name) + '</span>') +
        (p.genreAuto && reason ? '<span class="hint">' + esc(reason) + '</span>' : '')
      : '<span class="hint">원문을 넣으면 글자 수와 영역을 바로 보여 드립니다.</span>';
    const sel = $('#fGenre');
    if (sel) sel.value = p.genreAuto ? 'AUTO' : p.genre;
    if (!first && before !== p.genre) { renderRecipeGrid(); renderCondExtra(); }
  }
  function unitLabel(slot, count) {
    if (slot.type === 'summary') return '1부';
    if (slot.type === 'dd') return count + '세트';
    return count + '문항';
  }
  function renderRecipeGrid() {
    const p = S.project;
    const el = $('#recipeGrid');
    if (!el) return;
    el.innerHTML = JK.slotsFor(p.subject).map((s) => {
      const pick = p.picks[s.id] || (p.picks[s.id] = { on: false, count: s.count });
      const locked = !s.practice && !aiOn();
      return '<div class="rc' + (pick.on ? ' on' : '') + (locked ? ' locked' : '') + '" data-act="toggleSlot" data-slot="' + s.id + '" role="checkbox" aria-checked="' + pick.on + '" tabindex="0">' +
        '<div class="rc-top"><span class="rc-no">' + s.id + '</span><span class="rc-name">' + esc(JK.slotName(s, p.genre)) + '</span>' +
        '<span class="tag ' + (s.practice ? 'pr">연습 가능' : 'ai">AI 필요') + '</span></div>' +
        '<div class="rc-desc">' + esc(s.desc) + '</div>' +
        '<div class="rc-bot"><span class="rc-code" title="기존 코드: ' + esc(JK.legacyCode(p.genre, s.id)) + '">' + JK.recipeCode(p.genre, s.id, p.difficulty, p.subject) + '</span>' +
        (s.min === s.max ? '<span class="chip">' + unitLabel(s, pick.count) + '</span>'
          : '<span class="stepper"><button type="button" data-act="dec" data-slot="' + s.id + '" aria-label="줄이기">−</button><span>' + unitLabel(s, pick.count) + '</span><button type="button" data-act="inc" data-slot="' + s.id + '" aria-label="늘리기">+</button></span>') +
        '</div></div>';
    }).join('');
  }
  function renderGen() {
    const p = S.project;
    const el = $('#genCard');
    if (!el) return;
    const picks = JK.slotsFor(p.subject).filter((s) => p.picks[s.id] && p.picks[s.id].on);
    const total = picks.reduce((n, s) => n + (s.type === 'summary' ? 0 : s.type === 'dd' ? p.picks[s.id].count : p.picks[s.id].count), 0);
    const needAi = !aiOn() ? picks.filter((s) => !s.practice) : [];
    const a = S.settings.ai;
    let h = '<div class="gen-bar"><div class="gen-sum">선택 <b>' + picks.length + '</b>개 슬롯 · 예상 <b>' + total + '</b>문항<br>' +
      (aiOn() ? '<span class="chip violet">AI · ' + esc(a.model || providerName(a.provider)) + '</span>' + (a.solver ? ' <span class="chip blue">독립 풀이 검증 켬</span>' : '')
        : '<span class="chip warn">연습 모드 · 규칙 기반 초안</span>') + '</div><div class="row">' +
      (S.busy ? '<button class="btn" data-act="cancel">중지</button>' : '') +
      '<button class="btn primary" data-act="generate"' + (S.busy ? ' disabled' : '') + '>' + (S.busy ? '만드는 중…' : '문항 만들기') + '</button></div></div>';
    if (needAi.length) h += '<div class="note">' + needAi.map((s) => s.id + ' ' + esc(s.name)).join(', ') + ' 슬롯은 AI 연결이 필요해 연습 모드에서는 건너뜁니다. <a href="#" data-view="settings">설정에서 연결하기</a></div>';
    if (S.progress.length) {
      h += '<div class="progress">' + S.progress.map((g) =>
        '<div class="pg ' + g.state + '">' + (g.state === 'run' ? '<i class="spin"></i>' : '') + '<b>' + esc(g.id + ' ' + g.name) + '</b><span>' + esc(g.msg || ({ wait: '대기', run: '만드는 중', done: '완료', fail: '실패', skip: '건너뜀' })[g.state]) + '</span></div>').join('') + '</div>';
    }
    el.innerHTML = h;
  }

  // ---------- 생성 ----------
  async function solve(p, sec) {
    const pr = JK.prompts.buildSolver(p, sec);
    const out = JK.ai.parseJson((await JK.ai.run(Object.assign({ meta: { purpose: 'solve', label: '독립 풀이 · ' + sec.title, section: sec } }, pr))).text);
    const answers = Array.isArray(out.answers) ? out.answers : [];
    sec.items.forEach((item, i) => {
      item.checks = (item.checks || []).filter((c) => c.id !== 'solver');
      const a = answers.find((x) => Number(x.n) === i + 1);
      if (!a) { item.checks.push({ id: 'solver', level: 'warn', msg: '독립 풀이 응답이 없습니다.' }); return; }
      let got;
      if (item.type === 'ox') got = String(a.answer).trim().toUpperCase().charAt(0);
      else { const s = String(a.answer).trim(); const ci = C.indexOf(s.charAt(0)); got = ci >= 0 ? ci + 1 : Number((s.match(/\d+/) || [0])[0]); }
      if (String(got) === String(item.answer)) item.checks.push({ id: 'solver', level: 'ok', msg: '독립 풀이 일치' });
      else item.checks.push({ id: 'solver', level: 'fail', msg: '독립 풀이 불일치 (풀이 ' + (got || '판단 불가') + ', 정답 ' + item.answer + ')' + (a.reason ? ' · ' + String(a.reason).slice(0, 120) : '') });
    });
  }
  async function makeSection(p, slot, count, avoid) {
    const base = {
      id: uid('s'), slot: slot.id, type: slot.type, mode: slot.mode, kind: slot.kind,
      recipe: JK.recipeCode(p.genre, slot.id, p.difficulty, p.subject), legacy: JK.legacyCode(p.genre, slot.id), subject: p.subject || 'KOREAN',
      title: JK.slotName(slot, p.genre), createdAt: new Date().toISOString(), warnings: [],
    };
    if (!aiOn()) {
      if (!slot.practice) throw new Error('AI 연결이 필요한 슬롯입니다.');
      const r = E.practice(p, slot, count);
      if (!r.items.length && !r.analysis) throw new Error('원문이 짧거나 단순해서 문항을 만들지 못했습니다.');
      const sec = Object.assign(base, { engine: 'practice', model: '', items: r.items, analysis: r.analysis, warnings: r.warnings });
      if (slot.type !== 'summary' && slot.type !== 'dd' && r.items.length < count) sec.warnings.push('요청 ' + count + '문항 중 ' + r.items.length + '문항만 만들 수 있었습니다.');
      return sec;
    }
    const prompt = JK.prompts.build({ project: p, slot, count, avoid });
    const res = await JK.ai.run(Object.assign({ meta: { purpose: 'generate', label: (p.title || '제목 없음') + ' · ' + JK.slotName(slot, p.genre), project: p, slot, count } }, prompt));
    const raw = JK.ai.parseJson(res.text);
    const norm = E.normalize(slot.type, raw);
    if (!norm.items.length && !(norm.analysis && norm.analysis.blocks.length)) throw new Error('AI 응답에 쓸 수 있는 문항이 없습니다.');
    const sec = Object.assign(base, { engine: 'ai', model: res.model || res.provider, items: norm.items, analysis: norm.analysis, warnings: res.switched ? ['주 공급자가 응답하지 않아 보조 공급자(' + res.provider + ')로 만들었습니다.'] : [] });
    if (raw && Array.isArray(raw.underlines)) sec.underlines = raw.underlines.filter((u) => u && u.text).map((u) => ({ mark: String(u.mark || '').trim(), text: String(u.text).trim() }));
    if (slot.type !== 'summary' && norm.items.length !== count) sec.warnings.push('요청 ' + count + (slot.type === 'dd' ? '세트' : '문항') + ', 응답 ' + norm.items.length + (slot.type === 'dd' ? '세트' : '문항') + '입니다.');
    if (S.settings.ai.solver && (slot.type === 'mcq' || slot.type === 'ox')) {
      try { await solve(p, sec); } catch (e) { sec.warnings.push('독립 풀이 검증을 하지 못했습니다: ' + e.message); }
    }
    return sec;
  }
  async function runGenerate() {
    const p = S.project;
    if (S.busy) return;
    if (E.clean(p.passage).length < 40) { toast('원문을 40자 이상 넣어 주세요.'); return; }
    const picks = JK.slotsFor(p.subject).filter((s) => p.picks[s.id] && p.picks[s.id].on);
    if (!picks.length) { toast('레시피를 하나 이상 골라 주세요.'); return; }
    S.busy = true; S.cancel = false;
    S.progress = picks.map((s) => ({ id: s.id, name: JK.slotName(s, p.genre), state: 'wait', msg: '' }));
    S.pane = 'review';
    renderGen();
    let made = 0;
    for (let i = 0; i < picks.length; i++) {
      const slot = picks[i];
      const g = S.progress[i];
      if (S.cancel) { g.state = 'skip'; g.msg = '중지함'; continue; }
      if (!slot.practice && !aiOn()) { g.state = 'skip'; g.msg = 'AI 연결 필요'; continue; }
      g.state = 'run'; renderGen();
      try {
        const sec = await makeSection(p, slot, p.picks[slot.id].count);
        p.sections.push(sec);
        made++;
        g.state = 'done';
        g.msg = sec.analysis && sec.items.length ? '정리 1부 + ' + sec.items.length + '문항' : sec.analysis ? '정리 1부' : sec.items.length + (slot.type === 'dd' ? '세트' : '문항');
      } catch (e) { g.state = 'fail'; g.msg = e && e.message ? e.message : '알 수 없는 오류'; }
      E.validateProject(p);
      renderGen(); renderPane();
    }
    S.busy = false;
    if (made) touch();
    renderGen(); renderPane();
    toast(made ? '문항을 만들었습니다. 검증 결과를 확인해 주세요.' : '만들어진 문항이 없습니다.');
  }
  async function regenItem(secId, idx) {
    const p = S.project;
    const sec = p.sections.find((s) => s.id === secId);
    if (!sec) return;
    if (!aiOn()) { toast('다시 만들기는 AI 연결 후 쓸 수 있습니다.'); return; }
    if (S.busy) return;
    S.busy = true; toast('문항을 다시 만드는 중입니다…');
    try {
      const ns = await makeSection(p, JK.slot(sec.slot), 1, sec.items.map(E.signature));
      if (!ns.items.length) throw new Error('새 문항을 받지 못했습니다.');
      sec.items[idx] = ns.items[0];
      E.validateProject(p); touch(); toast('문항을 바꿨습니다.');
    } catch (e) { toast('실패: ' + e.message); }
    S.busy = false;
    renderPane(); renderGen();
  }

  // ---------- 결과 영역 ----------
  function checksHtml(item) {
    return (item.checks || []).map((c) => '<span class="chip ' + c.level + '" title="' + esc(c.msg) + '">' + (c.level === 'ok' ? '✓ ' : c.level === 'warn' ? '! ' : '✕ ') + esc(c.msg.length > 44 ? c.msg.slice(0, 44) + '…' : c.msg) + '</span>').join('');
  }
  function quoteHtml(q, src, extra) {
    if (!q) return '';
    return ' <q class="' + (E.evidenceFound(q, src, extra) ? '' : 'miss') + '">' + esc(q) + '</q>';
  }
  function itemHtml(item, n, sec, idx) {
    const p = S.project;
    let b = '';
    if (item.type === 'mcq') {
      b += '<p class="item-stem">' + esc(item.stem) + '</p>';
      if (item.material) b += '<div class="boogi" style="border-style:dashed">' + JK.sheet.mdHtml(item.material) + '</div>';
      if (item.boogi) b += '<div class="boogi">' + JK.sheet.mdHtml(item.boogi) + '</div>';
      b += '<ol class="choices">' + item.choices.map((c, i) => '<li class="' + (c.isCorrect ? 'right' : '') + '"><span>' + C[i] + '</span><span>' + esc(c.text) + '</span>' +
        (c.analysis || c.quote ? '<small>' + esc(c.analysis) + quoteHtml(c.quote, p.passage, item.boogi) + '</small>' : '') + '</li>').join('') + '</ol>';
      if (item.explanation) b += '<div class="expl"><b>정답 ' + (C[item.answer - 1] || '?') + '</b> ' + esc(item.explanation) + '</div>';
    } else if (item.type === 'ox') {
      b += '<p class="item-stem">' + esc(item.statement) + ' <span class="chip ' + (item.answer === 'O' ? 'ok' : 'fail') + '">' + item.answer + '</span></p>';
      b += '<div class="expl">' + esc(item.explanation) + quoteHtml(item.quote, p.passage) + '</div>';
    } else if (item.type === 'blank') {
      b += '<p class="item-stem">' + esc(item.question) + '</p><p>▷ ' + esc(item.modelAnswer) + '</p>' + (item.hint ? '<p class="hint">힌트: ' + esc(item.hint) + '</p>' : '');
      b += '<div class="expl"><b>정답</b> ' + esc(item.blanks.join(', ')) + quoteHtml(item.quote, p.passage) + '</div>';
    } else if (item.type === 'short') {
      b += '<p class="item-stem">' + esc(item.question) + '</p>' + (item.condition ? '<p>[조건] ' + esc(item.condition) + '</p>' : '');
      b += '<div class="expl"><b>모범 답안</b> ' + esc(item.modelAnswer) + (item.rubric.length ? '<br>' + item.rubric.map((r, i) => '채점 ' + (i + 1) + ') ' + esc(r)).join('<br>') : '') + quoteHtml(item.quote, p.passage) + '</div>';
    } else if (item.type === 'dd') {
      b += '<p class="item-stem">' + esc(item.stem) + '</p><ol class="choices">' + item.statements.map((s, i) => '<li class="' + (s.isCorrect ? 'right' : '') + '"><span>' + C[i] + '</span><span>' + esc(s.text) + '</span>' +
        '<small>' + (s.isCorrect ? 'O ' : 'X ') + esc(s.analysis) + quoteHtml(s.quote, p.passage) + '</small></li>').join('') + '</ol>';
    }
    const at = ' data-sec="' + sec.id + '" data-idx="' + idx + '"';
    return '<div class="item"><div class="item-no">' + n + '</div><div class="item-body">' + b + '</div>' +
      '<div class="item-foot">' + checksHtml(item) + '<span class="sp"></span>' +
      '<button class="btn sm" data-act="editItem"' + at + '>수정</button>' +
      (aiOn() ? '<button class="btn sm" data-act="regenItem"' + at + '>다시 만들기</button>' : '') +
      '<button class="btn sm danger" data-act="delItem"' + at + '>삭제</button></div></div>';
  }
  function summaryHtml(a) {
    let h = '<div class="item"><div class="item-no">▣</div><div class="item-body">';
    if (a.kind === 'vocab') {
      h += '<table class="tbl"><tr><th>어휘</th><th>뜻</th><th>초성</th><th>예문</th></tr>' + a.entries.map((v) => '<tr><td><b>' + esc(v.word) + '</b> ' + esc(v.hanja || '') + '</td><td>' + esc(v.meaning) + '</td><td>' + esc(v.initials) + '</td><td>' + esc(v.example) + '</td></tr>').join('') + '</table>';
      return h + '</div></div>';
    }
    if (a.kind === 'keyread') {
      if (a.topic) h += '<p class="item-stem">주제: ' + esc(a.topic) + '</p>';
      if (a.flow) h += '<p>흐름: ' + esc(a.flow) + '</p>';
      a.blocks.forEach((x) => { h += '<div class="expl"><b style="color:var(--accent)">[' + esc(x.label) + '] ' + esc(x.question) + '</b><br><b style="color:var(--ink)">KEY</b> ' + esc(x.answer) + (x.logic ? '<br><b style="color:var(--ok)">관계</b> ' + esc(x.logic) : '') + '</div>'; });
      if (a.examPoints.length) h += '<div class="expl"><b>출제 포인트</b><br>' + a.examPoints.map((pt) => '· ' + esc(pt)).join('<br>') + '</div>';
      return h + '</div></div>';
    }
    if (a.topic) h += '<p class="item-stem">주제: ' + esc(a.topic) + '</p>';
    a.blocks.forEach((x) => {
      h += '<div class="expl"><b style="color:var(--accent)">[' + esc(x.label) + '] ' + esc(x.title) + '</b>' +
        (x.points.length ? '<br>' + x.points.map((pt) => '· ' + esc(pt)).join('<br>') : '') +
        (x.summary ? '<br><b style="color:var(--ink)">요약</b> ' + esc(x.summary) : '') +
        (x.easy ? '<br><b style="color:var(--ok)">쉽게</b> ' + esc(x.easy) : '') + '</div>';
    });
    if (a.examPoints.length) h += '<div class="expl"><b>출제 포인트</b><br>' + a.examPoints.map((pt) => '· ' + esc(pt)).join('<br>') + '</div>';
    return h + '</div></div>';
  }
  function reviewHtml() {
    const p = S.project;
    if (!p.sections.length) {
      return '<div class="empty"><b>아직 만든 문항이 없습니다</b>왼쪽에서 원문을 넣고 레시피를 고른 뒤 「문항 만들기」를 눌러 주세요.<br>처음이라면 「샘플 지문 넣기」로 바로 시험해 볼 수 있습니다.</div>';
    }
    const sum = E.summary(p);
    let h = '<div class="sumbar"><span class="chip">전체 ' + sum.total + '문항</span><span class="chip ok">통과 ' + sum.ok + '</span><span class="chip warn">주의 ' + sum.warn + '</span><span class="chip fail">실패 ' + sum.fail + '</span>' +
      '<span class="hint">근거 인용은 원문과 글자 단위로 대조합니다. 물결 밑줄은 원문에서 찾지 못한 인용입니다.</span></div>';
    let n = 0;
    p.sections.forEach((sec) => {
      h += '<div class="sec"><div class="sec-head"><h3>' + esc(sec.title) + '</h3><code title="기존 코드: ' + esc(sec.legacy || '') + '">' + esc(sec.recipe) + '</code>' +
        '<span class="chip ' + (sec.engine === 'ai' ? 'violet">AI · ' + esc(sec.model) : 'warn">연습 모드') + '</span>' +
        '<span class="chip">' + esc(sec.mode) + ' → ' + esc(sec.kind) + '</span>' +
        '<button class="btn sm danger" data-act="delSection" data-sec="' + sec.id + '">슬롯 삭제</button></div>';
      (sec.warnings || []).concat(sec.analysisWarnings || []).forEach((w) => { h += '<div class="sec-warn">' + esc(w) + '</div>'; });
      if (sec.underlines && sec.underlines.length) {
        const uc = E.underlineChecks(sec.underlines, p.passage);
        h += '<div class="sec-warn" style="color:var(--ink2)"><b>밑줄 표지</b> ' + uc.map((u) => '<span class="chip ' + (u.found ? 'ok' : 'fail') + '" title="' + esc(u.text) + '">' + esc(u.mark) + ' ' + esc(u.text.length > 14 ? u.text.slice(0, 14) + '…' : u.text) + (u.found ? '' : ' · 원문에 없음') + '</span>').join(' ') + '</div>';
      }
      if (sec.analysis) h += summaryHtml(sec.analysis);
      (sec.items || []).forEach((item, idx) => { n++; h += itemHtml(item, n, sec, idx); });
      h += '</div>';
    });
    return h;
  }
  function sheetHtml() {
    const blocks = JK.sheet.layout(S.project, S.sheet, S.settings.design);
    return JK.sheet.toHtml(blocks, S.settings.design);
  }
  function renderPane() {
    const el = $('#pane');
    if (!el) return;
    const p = S.project;
    let h = '<div class="pane-head"><div class="tabs">' +
      '<button type="button" data-act="pane" data-val="review" class="' + (S.pane === 'review' ? 'on' : '') + '">검토</button>' +
      '<button type="button" data-act="pane" data-val="sheet" class="' + (S.pane === 'sheet' ? 'on' : '') + '">시험지</button></div>';
    if (S.pane === 'sheet') {
      h += '<div class="toolbar"><select id="tAnswers" aria-label="정답 위치">' +
        [['below', '정답: 문항 바로 아래'], ['end', '정답: 뒤에 모아서'], ['none', '정답: 본문에 없음']].map((x) => '<option value="' + x[0] + '"' + (S.sheet.answers === x[0] ? ' selected' : '') + '>' + x[1] + '</option>').join('') + '</select>' +
        '<label title="문항 번호에 미주를 달고 정답·해설을 미주에 넣습니다. 본문 정답과 함께 쓸 수 있습니다."><input type="checkbox" id="tNote"' + (S.sheet.endnote ? ' checked' : '') + '>미주</label>' +
        '<label><input type="checkbox" id="tQuick"' + (S.sheet.quick ? ' checked' : '') + '>빠른 정답</label>' +
        '<label><input type="checkbox" id="tTitles"' + (S.sheet.titles ? ' checked' : '') + '>유형 제목</label>' +
        '<label><input type="checkbox" id="tPassage"' + (S.sheet.passage ? ' checked' : '') + '>지문 포함</label>' +
        '<button class="btn sm dark" data-act="print">인쇄·PDF</button>' +
        '<button class="btn sm" data-act="hwpx">HWPX (베타)</button>' +
        '<button class="btn sm" data-act="json">JSON</button></div>' +
        '<div class="toolbar" style="margin-top:6px">' +
        '<select id="tStyle" aria-label="시험지 스타일">' + JK.sheet.STYLES.map((x) => '<option value="' + x.id + '"' + ((S.settings.design.style || 'suneung') === x.id ? ' selected' : '') + ' title="' + esc(x.desc) + '">' + esc(x.name) + '</option>').join('') + '</select>' +
        '<select id="tCover" aria-label="표지">' + JK.sheet.COVERS.map((x) => '<option value="' + x.id + '"' + ((S.settings.design.cover || 'none') === x.id ? ' selected' : '') + '>' + esc(x.name) + '</option>').join('') + '</select>' +
        '<select id="tFont" aria-label="글자 크기">' + [['0.9', '글자 작게'], ['1', '글자 보통'], ['1.12', '글자 크게']].map((x) => '<option value="' + x[0] + '"' + (String(S.settings.design.fontScale || 1) === x[0] ? ' selected' : '') + '>' + x[1] + '</option>').join('') + '</select>' +
        ((S.settings.presets || []).length ? '<select id="tPreset" aria-label="프리셋"><option value="">프리셋 적용</option>' + S.settings.presets.map((x) => '<option value="' + esc(x.id) + '">' + esc(x.name) + '</option>').join('') + '</select>' : '') +
        '<button class="btn sm ghost" data-act="savePreset">현재 디자인을 프리셋으로</button></div>';
    }
    h += '</div>';
    if (S.pane === 'review') h += reviewHtml();
    else h += p.sections.length ? '<div class="sheet-wrap"><div style="zoom:.82">' + sheetHtml() + '</div></div>' : '<div class="empty"><b>시험지로 만들 문항이 없습니다</b>문항을 만든 뒤 이 탭에서 조판 결과를 확인하고 내려받을 수 있습니다.</div>';
    el.innerHTML = h;
  }

  // ---------- 문항 수정 창 ----------
  function openModal(html) { const m = $('#modal'); m.innerHTML = '<div class="modal-box" role="dialog" aria-modal="true">' + html + '</div>'; m.hidden = false; }
  function closeModal() { const m = $('#modal'); m.hidden = true; m.innerHTML = ''; }
  const ta = (id, label, val, rows) => '<label class="fld" for="' + id + '">' + label + '</label><textarea id="' + id + '" rows="' + (rows || 2) + '">' + esc(val) + '</textarea>';
  function openEdit(secId, idx) {
    const sec = S.project.sections.find((s) => s.id === secId);
    const item = sec && sec.items[idx];
    if (!item) return;
    let f = '<h2>문항 수정</h2><p class="hint">저장하면 구조와 근거를 다시 검사합니다. 독립 풀이 결과는 지워집니다.</p>';
    const row = (i, s, kind) => '<div class="ch-row"><input type="' + kind + '" name="mk" value="' + i + '"' + (s.isCorrect ? ' checked' : '') + ' aria-label="' + (i + 1) + '번을 정답으로">' +
      '<textarea data-f="text" rows="2">' + esc(s.text) + '</textarea><div class="sub"><input type="text" data-f="analysis" placeholder="판단 이유" value="' + esc(s.analysis) + '"><input type="text" data-f="quote" placeholder="근거(원문 그대로)" value="' + esc(s.quote) + '"></div></div>';
    if (item.type === 'mcq') {
      f += ta('eStem', '발문', item.stem) + ta('eBoogi', '<보기> (없으면 비움)', item.boogi, 3) + '<label class="fld">선지 (왼쪽 동그라미가 정답)</label><div id="eRows">' + item.choices.map((c, i) => row(i, c, 'radio')).join('') + '</div>' + ta('eExpl', '해설', item.explanation, 3);
    } else if (item.type === 'ox') {
      f += ta('eStem', '진술', item.statement) + '<label class="fld">정답</label><div class="row"><label><input type="radio" name="ox" value="O"' + (item.answer === 'O' ? ' checked' : '') + '> O</label><label><input type="radio" name="ox" value="X"' + (item.answer === 'X' ? ' checked' : '') + '> X</label></div>' + ta('eExpl', '해설', item.explanation) + ta('eQuote', '근거 (원문 그대로)', item.quote);
    } else if (item.type === 'blank') {
      f += ta('eStem', '물음', item.question) + ta('eModel', '빈칸이 있는 문장', item.modelAnswer, 3) + ta('eBlanks', '빈칸 정답 (쉼표로 구분)', item.blanks.join(', '), 1) + ta('eQuote', '근거 (원문 그대로)', item.quote);
    } else if (item.type === 'short') {
      f += ta('eStem', '물음', item.question) + ta('eCond', '조건', item.condition) + ta('eModel', '모범 답안', item.modelAnswer, 3) + ta('eRubric', '채점 기준 (한 줄에 하나)', item.rubric.join('\n'), 3) + ta('eQuote', '근거 (원문 그대로)', item.quote);
    } else if (item.type === 'dd') {
      f += ta('eStem', '발문', item.stem) + '<label class="fld">진술 (체크한 것이 옳은 진술)</label><div id="eRows">' + item.statements.map((s, i) => row(i, s, 'checkbox')).join('') + '</div>';
    }
    f += '<div class="modal-foot"><button class="btn" data-act="closeModal">취소</button><button class="btn primary" data-act="saveEdit" data-sec="' + secId + '" data-idx="' + idx + '">저장</button></div>';
    openModal(f);
  }
  function saveEdit(secId, idx) {
    const sec = S.project.sections.find((s) => s.id === secId);
    const item = sec && sec.items[idx];
    if (!item) return;
    const v = (id) => { const el = $('#' + id); return el ? el.value.trim() : ''; };
    const rows = () => Array.from(document.querySelectorAll('#eRows .ch-row')).map((r) => ({
      text: $('[data-f=text]', r).value.trim(), analysis: $('[data-f=analysis]', r).value.trim(), quote: $('[data-f=quote]', r).value.trim(), isCorrect: $('input[name=mk]', r).checked,
    }));
    if (item.type === 'mcq') { item.stem = v('eStem'); item.boogi = v('eBoogi'); item.choices = rows(); item.answer = item.choices.findIndex((c) => c.isCorrect) + 1; item.explanation = v('eExpl'); }
    else if (item.type === 'ox') { item.statement = v('eStem'); const r = $('input[name=ox]:checked'); item.answer = r ? r.value : item.answer; item.explanation = v('eExpl'); item.quote = v('eQuote'); }
    else if (item.type === 'blank') { item.question = v('eStem'); item.modelAnswer = v('eModel'); item.blanks = v('eBlanks').split(/\s*[,，]\s*/).filter(Boolean); item.quote = v('eQuote'); }
    else if (item.type === 'short') { item.question = v('eStem'); item.condition = v('eCond'); item.modelAnswer = v('eModel'); item.rubric = v('eRubric').split('\n').map((x) => x.trim()).filter(Boolean); item.quote = v('eQuote'); }
    else if (item.type === 'dd') { item.stem = v('eStem'); item.statements = rows(); }
    item.checks = (item.checks || []).filter((c) => c.id !== 'solver');
    E.validateProject(S.project); touch(); closeModal(); renderPane(); toast('문항을 수정했습니다.');
  }

  // ---------- 내보내기 ----------
  function doPrint() {
    const d = S.settings.design;
    $('#pageStyle').textContent = '@page { size: ' + (d.paper === 'B4' ? '257mm 364mm' : 'A4') + '; margin: 11mm 10mm; }';
    $('#printRoot').innerHTML = sheetHtml();
    document.title = fileBase();
    window.print();
    setTimeout(() => { document.title = JK.BRAND; }, 500);
  }
  async function doHwpx() {
    const d = S.settings.design;
    const blocks = JK.sheet.toHwp(JK.sheet.layout(S.project, S.sheet, d));
    try {
      const r = await fetch('/api/hwpx', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: S.project.title || '진국어연구소 문항', noTitle: !!(d.cover && d.cover !== 'none'), paper: d.paper, cols: d.cols, blocks }) });
      if (!r.ok) { const j = await r.json().catch(() => ({})); throw new Error(j.error || 'HWPX를 만들지 못했습니다.'); }
      download(fileBase() + '.hwpx', await r.blob());
      toast('HWPX를 내려받았습니다.' + (S.sheet.endnote ? ' 정답·해설은 문항별 미주로 들어 있습니다.' : ''));
    } catch (e) { toast('실패: ' + e.message); }
  }
  function doJson() {
    const p = S.project;
    const out = {
      schema: 'jinkuk.project/v1', brand: JK.BRAND, exportedAt: new Date().toISOString(),
      source: { title: p.title, genre: p.genre, level: p.level, difficulty: p.difficulty, passage: p.passage },
      sections: p.sections.map((s) => ({ recipe: s.recipe, legacyCode: s.legacy, slot: s.slot, mode: s.mode, kind: s.kind, engine: s.engine, model: s.model, title: s.title, warnings: s.warnings, analysis: s.analysis || null, items: s.items })),
    };
    download(fileBase() + '.json', new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' }));
  }

  // ---------- 파일 불러오기 (TXT, HWPX) ----------
  async function readHwpx(ab) {
    const dv = new DataView(ab), u8 = new Uint8Array(ab), td = new TextDecoder();
    let e = -1;
    for (let i = u8.length - 22; i >= 0; i--) if (dv.getUint32(i, true) === 0x06054b50) { e = i; break; }
    if (e < 0) throw new Error('HWPX 파일 구조를 읽지 못했습니다.');
    const n = dv.getUint16(e + 10, true);
    let p = dv.getUint32(e + 16, true);
    const secs = [];
    for (let i = 0; i < n; i++) {
      const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), el = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true);
      const name = td.decode(u8.subarray(p + 46, p + 46 + nl));
      if (/^Contents\/section\d+\.xml$/.test(name)) {
        const start = off + 30 + dv.getUint16(off + 26, true) + dv.getUint16(off + 28, true);
        const raw = u8.subarray(start, start + csize);
        const data = method === 0 ? raw : new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
        secs.push({ name, xml: td.decode(data) });
      }
      p += 46 + nl + el + cl;
    }
    secs.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    const out = [];
    for (const s of secs) {
      const doc = new DOMParser().parseFromString(s.xml, 'application/xml');
      const ps = Array.from(doc.getElementsByTagNameNS('*', 'p'));
      for (const para of ps) {
        const ts = Array.from(para.getElementsByTagNameNS('*', 't')).filter((t) => { let x = t.parentNode; while (x && x.localName !== 'p') x = x.parentNode; return x === para; });
        out.push(ts.map((t) => t.textContent).join(''));
      }
    }
    return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  }
  async function importFile(file) {
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    if (['pdf', 'png', 'jpg', 'jpeg', 'webp'].includes(ext)) toast(file.name + ' 의 글자를 AI로 읽는 중입니다…');
    try {
      const r = await JK.ui.readFileText(file, { mode: 'passage' });
      if (!r.text.trim()) { toast('파일에서 글자를 찾지 못했습니다.'); return; }
      const p = S.project;
      p.passage = r.text.trim();
      if (!p.title) p.title = file.name.replace(/\.[^.]+$/, '');
      touch(); renderStudio(); toast(file.name + ' 을(를) 불러왔습니다.' + (r.via.indexOf('ocr') === 0 ? ' (AI OCR · ' + r.via.slice(4) + ')' : ''));
    } catch (e) { toast('불러오기 실패: ' + e.message); }
  }

  // ---------- 보관함 ----------
  async function renderLibrary() {
    main.innerHTML = '<div class="page-head"><div><h1>보관함</h1><p>' + (Store.mode === 'server' ? '만든 문서는 이 컴퓨터의 진국어연구소 폴더(data/projects)에 저장됩니다.' : '만든 문서는 이 브라우저에 저장됩니다. 다른 기기에서 쓰려면 JSON으로 내려받아 두세요.') + '</p></div><div class="head-actions"><button class="btn primary" data-act="newDoc">새 문서</button></div></div><div id="libBody"><div class="empty">불러오는 중…</div></div>';
    const list = await Store.list();
    S.list = list;
    const el = $('#libBody');
    if (!el) return;
    if (!list.length) { el.innerHTML = '<div class="empty"><b>보관된 문서가 없습니다</b>출제실에서 문항을 만들면 자동으로 저장됩니다.</div>'; return; }
    el.innerHTML = '<div class="lib-grid">' + list.map((d) =>
      '<div class="card lib"><h3>' + esc(d.title) + '</h3><div class="info"><span class="chip violet">' + esc(JK.KIND_LABEL[d.kind || 'exam'] || d.kind) + '</span>' + (d.genre ? '<span class="chip accent">' + esc(JK.genre(d.genre).name) + '</span>' : '') + '<span class="chip">' + d.itemCount + '문항 · ' + d.sectionCount + '슬롯</span><span class="chip">' + (d.chars || 0).toLocaleString() + '자</span></div>' +
      '<p class="hint" style="margin-bottom:10px">' + esc(d.updatedAt ? new Date(d.updatedAt).toLocaleString('ko-KR') : '') + '</p>' +
      '<div class="row"><button class="btn sm primary" data-act="openDoc" data-id="' + esc(d.id) + '">열기</button><button class="btn sm danger" data-act="delDoc" data-id="' + esc(d.id) + '">삭제</button></div></div>').join('') + '</div>';
  }

  // ---------- 레시피 ----------
  function renderRecipesPage() {
    const g = S.recipeGenre || S.project.genre;
    const d = S.recipeDiff || S.project.difficulty;
    const sb = S.recipeSubject || 'KOREAN';
    const all = JK.ALL_SLOTS().length;
    main.innerHTML = '<div class="page-head"><div><h1>레시피</h1><p>과목 × 영역 × 슬롯 × 난도를 조립해 문항을 만듭니다. 지금 레시피 슬롯은 모두 ' + all + '종입니다. 기존 코드 체계와의 대응도 함께 보여 줍니다.</p></div></div>' +
      '<div class="card"><div class="seg" style="margin-bottom:10px">' + JK.SUBJECTS.map((x) => '<button type="button" data-act="rSubject" data-val="' + x.id + '" class="' + (x.id === sb ? 'on' : '') + '">' + esc(x.name) + ' <span class="hint">' + JK.slotsFor(x.id).length + '</span></button>').join('') + '</div>' +
      '<div class="row" style="margin-bottom:12px"><select id="rGenre" style="max-width:220px' + (sb === 'KOREAN' ? '' : ';display:none') + '" aria-label="영역">' +
      JK.GENRES.map((x) => '<option value="' + x.id + '"' + (x.id === g ? ' selected' : '') + '>' + esc(x.name) + '</option>').join('') + '</select>' +
      '<div class="seg">' + JK.DIFFS.map((x) => '<button type="button" data-act="rDiff" data-val="' + x.id + '" class="' + (x.id === d ? 'on' : '') + '">' + esc(x.name) + '</button>').join('') + '</div></div>' +
      '<table class="tbl"><thead><tr><th>슬롯</th><th>이름</th><th>진국어 코드</th><th>기존 코드 대응</th><th>출력 구조</th><th>기본</th><th>연습 모드</th><th></th></tr></thead><tbody>' +
      JK.slotsFor(S.recipeSubject || 'KOREAN').map((s) => '<tr><td><b>' + s.id + '</b></td><td>' + esc(JK.slotName(s, g)) + '<br><span class="hint">' + esc(s.desc) + '</span></td><td><code>' + JK.recipeCode(g, s.id, d, sb) + '</code></td><td>' + esc(JK.legacyCode(g, s.id)) + '</td>' +
        '<td><code>' + s.mode + '</code> → <code>' + s.kind + '</code><br><span class="hint">PDF · HWPX · JSON</span></td><td>' + unitLabel(s, s.count) + '</td><td>' + (s.practice ? '<span class="chip ok">가능</span>' : '<span class="chip violet">AI 필요</span>') + '</td>' +
        '<td><button class="btn sm" data-act="showPrompt" data-slot="' + s.id + '">프롬프트 보기</button></td></tr>').join('') + '</tbody></table>' +
      '<div class="note">프롬프트는 공통 규칙 10개 + 영역 모듈 + 난도 모듈 + 슬롯 모듈 + 출력 형식을 조립해 만듭니다. 모든 문구는 진국어연구소에서 새로 썼습니다. 「프롬프트 보기」를 누르면 지금 문서 기준으로 AI에 보내는 전문을 확인할 수 있습니다.</div></div>';
  }
  function showPrompt(slotId) {
    const g = S.recipeGenre || S.project.genre;
    const d = S.recipeDiff || S.project.difficulty;
    const slot = JK.slot(slotId);
    const sb = S.recipeSubject || 'KOREAN';
    const p = Object.assign({}, S.project, { subject: sb, genre: g, difficulty: d, passage: S.project.passage || '(여기에 원문이 들어갑니다)' });
    const pr = JK.prompts.build({ project: p, slot, count: slot.count });
    openModal('<h2>' + JK.recipeCode(g, slotId, d, sb) + ' 프롬프트</h2><p class="hint">시스템 지시문 ' + pr.system.length.toLocaleString() + '자 · 요청문 ' + pr.user.length.toLocaleString() + '자</p>' +
      '<label class="fld">시스템 지시문</label><textarea rows="12" readonly>' + esc(pr.system) + '</textarea><label class="fld">요청문</label><textarea rows="12" readonly>' + esc(pr.user) + '</textarea>' +
      '<div class="modal-foot"><button class="btn primary" data-act="closeModal">닫기</button></div>');
  }

  // ---------- 설정 ----------
  function renderSettings() {
    const a = S.settings.ai, d = S.settings.design;
    const provs = JK.ai.PROVIDERS.concat(DEV || a.provider === 'mock' ? [JK.ai.MOCK] : []);
    const prov = provs.find((x) => x.id === a.provider) || provs[0];
    const needKey = a.provider !== 'none' && a.provider !== 'mock';
    main.innerHTML = '<div class="page-head"><div><h1>설정</h1><p>AI 연결과 출력 디자인을 정합니다.</p></div></div><div class="set-grid">' +
      '<div class="card"><h2>AI 연결</h2>' +
      '<label class="fld" for="sProv">공급자</label><select id="sProv">' + provs.map((x) => '<option value="' + x.id + '"' + (x.id === a.provider ? ' selected' : '') + '>' + esc(x.name) + '</option>').join('') + '</select>' +
      (needKey ? '<label class="fld" for="sKey">API 키</label><div class="row"><input type="password" id="sKey" style="flex:1;min-width:180px" autocomplete="off" placeholder="' + esc(prov.keyHint || '') + '" value="' + esc(a.key) + '"><button class="btn" data-act="checkAi">연결 확인</button></div>' +
        '<p class="hint" style="margin-top:6px">키 발급: <a href="' + esc(prov.site) + '" target="_blank" rel="noopener">' + esc(prov.site) + '</a></p>' +
        '<label class="fld" for="sModel">모델</label><select id="sModel">' + (a.models.length ? a.models.map((m) => '<option' + (m === a.model ? ' selected' : '') + '>' + esc(m) + '</option>').join('') : '<option value="">연결 확인을 누르면 목록이 나옵니다</option>') + '</select>' : '') +
      (a.provider !== 'none' ? '<label style="display:flex;gap:8px;align-items:center;margin-top:12px"><input type="checkbox" id="sSolver"' + (a.solver ? ' checked' : '') + '>독립 풀이 검증 (5지선다·OX를 AI가 정답을 모른 채 다시 풀어 대조, 호출 1회 추가)</label>' : '') +
      '<p class="hint" id="sAiMsg" style="margin-top:10px">' + esc(S.aiMsg) + '</p>' +
      '<div class="note">' + (a.provider === 'none'
        ? '지금은 연습 모드입니다. 원문 문장을 그대로 쓰거나 낱말만 바꾸는 규칙 기반 초안이라, 01·02·03·04·07·08 슬롯만 만들 수 있습니다. 수업에 쓸 품질은 AI 연결 후에 나옵니다.'
        : 'API 키는 이 브라우저 저장소에만 보관하고 진국어연구소 서버로는 보내지 않습니다. 문항을 만들 때 원문과 함께 선택한 AI 회사로 직접 전송됩니다. AI 사용 요금은 해당 회사에서 청구합니다.') + '</div></div>' +
      '<div class="card"><h2>출력 디자인</h2>' +
      '<label class="fld" for="dAcademy">학원명</label><input type="text" id="dAcademy" data-d="academy" placeholder="비우면 진국어연구소로 표시" value="' + esc(d.academy) + '">' +
      '<label class="fld" for="dHeader">머리말</label><input type="text" id="dHeader" data-d="header" value="' + esc(d.header) + '">' +
      '<label class="fld" for="dFooter">꼬리말</label><input type="text" id="dFooter" data-d="footer" value="' + esc(d.footer) + '">' +
      '<div class="cond-grid"><div><label class="fld">용지</label><div class="seg">' + ['A4', 'B4'].map((x) => '<button type="button" data-act="dPaper" data-val="' + x + '" class="' + (d.paper === x ? 'on' : '') + '">' + x + '</button>').join('') + '</div></div>' +
      '<div><label class="fld">단</label><div class="seg">' + [1, 2].map((x) => '<button type="button" data-act="dCols" data-val="' + x + '" class="' + (d.cols === x ? 'on' : '') + '">' + x + '단</button>').join('') + '</div></div></div>' +
      '<label class="fld" for="dAccent">강조색</label><input type="color" id="dAccent" data-d="accent" value="' + esc(d.accent) + '" style="width:64px;height:38px;padding:3px">' +
      '<div class="note">시험지 탭의 미리보기, 인쇄·PDF, HWPX에 함께 적용됩니다.</div></div>' +
      '<div class="card"><h2>보조 공급자 (자동 전환)</h2><p class="hint">주 공급자가 저작권·안전 정책으로 막히거나 한도·서버 오류가 나면 아래 공급자로 자동으로 넘어갑니다. OCR 검토 단계에서도 독립 대조에 씁니다.</p>' +
      [0, 1].map((k) => { const f = (a.fallbacks || [])[k] || { provider: 'none' }; return '<div class="row" style="margin-top:8px"><select data-fb="' + k + '" data-fbf="provider" style="max-width:170px">' + JK.ai.PROVIDERS.map((x) => '<option value="' + x.id + '"' + (x.id === f.provider ? ' selected' : '') + '>' + esc(x.id === 'none' ? '사용 안 함' : x.name) + '</option>').join('') + '</select>' + (f.provider !== 'none' ? '<input type="password" data-fb="' + k + '" data-fbf="key" style="flex:1;min-width:140px" placeholder="API 키" value="' + esc(f.key || '') + '"><button class="btn sm" data-act="checkFb" data-k="' + k + '">연결 확인</button>' : '') + '</div>' + (f.provider !== 'none' ? '<p class="hint">' + (f.model ? '모델: ' + esc(f.model) : '연결 확인을 눌러 모델을 고릅니다.') + '</p>' : ''); }).join('') + '</div>' +
      '<div class="card"><h2>출력 기본값과 프리셋</h2>' +
      '<label class="fld">시험지 스타일</label><select data-d="style">' + JK.sheet.STYLES.map((x) => '<option value="' + x.id + '"' + ((d.style || 'suneung') === x.id ? ' selected' : '') + '>' + esc(x.name + ' · ' + x.desc) + '</option>').join('') + '</select>' +
      '<label class="fld">표지</label><select data-d="cover">' + JK.sheet.COVERS.map((x) => '<option value="' + x.id + '"' + ((d.cover || 'none') === x.id ? ' selected' : '') + '>' + esc(x.name) + '</option>').join('') + '</select>' +
      '<label class="fld">표지 부제</label><input type="text" data-d="coverSub" placeholder="예: 2027학년도 1학기 기말 대비" value="' + esc(d.coverSub || '') + '">' +
      '<label class="fld">기본 정답 형식</label><div class="row"><label><input type="checkbox" data-sh="endnote"' + (S.settings.sheet.endnote ? ' checked' : '') + '> 미주</label><label><input type="checkbox" data-sh="quick"' + (S.settings.sheet.quick ? ' checked' : '') + '> 빠른 정답</label><label><input type="checkbox" data-sh="titles"' + (S.settings.sheet.titles ? ' checked' : '') + '> 유형 제목</label></div>' +
      '<label class="fld">저장한 프리셋</label>' + ((S.settings.presets || []).length ? S.settings.presets.map((x) => '<div class="row" style="justify-content:space-between;border-bottom:1px solid var(--line2);padding:4px 0"><span>' + esc(x.name) + '</span><span class="row"><button class="btn sm" data-act="applyPreset" data-id="' + esc(x.id) + '">적용</button><button class="btn sm danger" data-act="delPreset" data-id="' + esc(x.id) + '">삭제</button></span></div>').join('') : '<p class="hint">출제실 시험지 탭의 「현재 디자인을 프리셋으로」로 저장합니다.</p>') + '</div>' +
      '<div class="card"><h2>이 프로그램</h2><p>진국어연구소 v' + JK.VERSION + '</p><p class="hint" id="sHealth" style="margin-top:6px">서버 상태 확인 중…</p>' +
      '<div class="row" style="margin-top:12px"><button class="btn danger" data-act="resetSettings">설정 초기화</button></div>' +
      '<div class="note">과목 5 · 레시피 슬롯 ' + JK.ALL_SLOTS().length + '종 · 메뉴 ' + (4 + JK.roomOrder.length) + '개. 근거 대조·구조·유사도·독립 풀이 검증, 미주 HWPX, 시험지 스타일 9·표지 5, 공급자 자동 전환, 사용 기록.</div></div></div>';
    fetch('/health').then((r) => r.json()).then((j) => { const el = $('#sHealth'); if (el) el.textContent = (j.host === 'vercel' ? '배포판(Vercel)' : '개발 서버') + ' 연결됨 · ' + j.name + ' v' + j.version + ' · 보관함: ' + (Store.mode === 'server' ? '서버 폴더' : '이 브라우저') + ' · ' + location.origin; })
      .catch(() => { const el = $('#sHealth'); if (el) el.textContent = '서버에 연결되지 않았습니다. HWPX 내보내기를 쓸 수 없습니다. 보관함은 이 브라우저에 저장됩니다.'; });
  }
  async function checkAi() {
    const a = S.settings.ai;
    const keyEl = $('#sKey');
    if (keyEl) a.key = keyEl.value.trim();
    S.aiMsg = '연결 확인 중…'; $('#sAiMsg').textContent = S.aiMsg;
    try {
      const models = await JK.ai.listModels(a);
      if (!models.length) throw new Error('쓸 수 있는 모델을 찾지 못했습니다.');
      a.models = models;
      if (!models.includes(a.model)) a.model = JK.ai.pickDefault(a.provider, models);
      S.aiMsg = '연결되었습니다. 모델 ' + models.length + '개를 찾았습니다.';
    } catch (e) { a.models = []; a.model = ''; S.aiMsg = '연결 실패: ' + e.message; }
    saveSettings(); render();
  }

  // ---------- 이벤트 ----------
  document.addEventListener('click', async (ev) => {
    const viewBtn = ev.target.closest('[data-view]');
    if (viewBtn) { ev.preventDefault(); S.view = viewBtn.dataset.view; render(); main.focus(); return; }
    const el = ev.target.closest('[data-act]');
    if (!el) { if (ev.target.id === 'modal') closeModal(); return; }
    const act = el.dataset.act, p = S.project;
    if (act === 'newDoc') { await flush(); S.project = newProject(); S.progress = []; S.view = 'studio'; S.pane = 'review'; try { localStorage.setItem('jk.current', S.project.id); } catch (e) { /* 무시 */ } setSave(''); render(); }
    else if (act === 'pickFile') $('#fFile').click();
    else if (act === 'toggleSlot') { const k = p.picks[el.dataset.slot]; k.on = !k.on; touch(); renderRecipeGrid(); renderGen(); }
    else if (act === 'inc' || act === 'dec') {
      ev.stopPropagation();
      const s = JK.slot(el.dataset.slot), k = p.picks[s.id];
      const step = s.max >= 20 ? 5 : 1;
      k.count = Math.max(s.min, Math.min(s.max, k.count + (act === 'inc' ? step : -step)));
      k.on = true; touch(); renderRecipeGrid(); renderGen();
    }
    else if (act === 'setSubject') {
      p.subject = el.dataset.val;
      if (p.subject !== 'KOREAN') { p.genreAuto = false; p.genre = 'READING'; } else { p.genreAuto = true; }
      touch(); renderStudio();
    }
    else if (act === 'clearTwin') { delete p.twin; touch(); renderStudio(); }
    else if (act === 'savePreset') {
      const name = prompt('프리셋 이름을 정해 주세요.', (S.settings.design.academy || '내 디자인') + ' · ' + ((JK.sheet.STYLES.find((x) => x.id === (S.settings.design.style || 'suneung')) || {}).name || ''));
      if (name) { S.settings.presets = (S.settings.presets || []).concat([{ id: uid('ps'), name: name.slice(0, 40), design: JSON.parse(JSON.stringify(S.settings.design)), sheet: JSON.parse(JSON.stringify(S.settings.sheet)) }]); saveSettings(); renderPane(); toast('프리셋을 저장했습니다.'); }
    }
    else if (act === 'setLevel') { p.level = el.dataset.val; if (p.level === 'MIDDLE') p.difficulty = 'MIDDLE'; touch(); renderSegs(); renderRecipeGrid(); }
    else if (act === 'setDiff') { p.difficulty = el.dataset.val; touch(); renderSegs(); renderRecipeGrid(); }
    else if (act === 'generate') runGenerate();
    else if (act === 'cancel') { S.cancel = true; toast('지금 만드는 슬롯까지만 하고 멈춥니다.'); }
    else if (act === 'pane') { S.pane = el.dataset.val; renderPane(); }
    else if (act === 'delSection') { if (confirm('이 슬롯의 문항을 모두 지울까요?')) { p.sections = p.sections.filter((s) => s.id !== el.dataset.sec); E.validateProject(p); touch(); renderPane(); } }
    else if (act === 'delItem') { const sec = p.sections.find((s) => s.id === el.dataset.sec); if (sec) { sec.items.splice(Number(el.dataset.idx), 1); if (!sec.items.length && !sec.analysis) p.sections = p.sections.filter((s) => s !== sec); E.validateProject(p); touch(); renderPane(); } }
    else if (act === 'editItem') openEdit(el.dataset.sec, Number(el.dataset.idx));
    else if (act === 'saveEdit') saveEdit(el.dataset.sec, Number(el.dataset.idx));
    else if (act === 'regenItem') regenItem(el.dataset.sec, Number(el.dataset.idx));
    else if (act === 'closeModal') closeModal();
    else if (act === 'print') doPrint();
    else if (act === 'hwpx') doHwpx();
    else if (act === 'json') doJson();
    else if (act === 'openDoc') { await flush(); const raw = await Store.load(el.dataset.id); if (raw && raw.kind && raw.kind !== 'exam') { const room = JK.roomForKind(raw.kind); if (!room) { toast('이 문서를 여는 메뉴가 없습니다.'); return; } S.view = room.id; render(); if (room.openDoc) room.openDoc(raw, roomCtx()); return; } const d = raw ? fixProject(raw) : null; if (d) { S.project = d; S.progress = []; S.view = 'studio'; S.pane = 'review'; E.validateProject(d); try { localStorage.setItem('jk.current', d.id); } catch (e) { /* 무시 */ } setSave('저장됨'); render(); } else toast('문서를 열지 못했습니다.'); }
    else if (act === 'delDoc') { if (confirm('이 문서를 보관함에서 지울까요?')) { await Store.remove(el.dataset.id); if (S.project.id === el.dataset.id) S.project = newProject(); renderLibrary(); } }
    else if (act === 'rSubject') { S.recipeSubject = el.dataset.val; renderRecipesPage(); }
    else if (act === 'rDiff') { S.recipeDiff = el.dataset.val; renderRecipesPage(); }
    else if (act === 'showPrompt') showPrompt(el.dataset.slot);
    else if (act === 'checkAi') checkAi();
    else if (act === 'checkFb') {
      const f = (S.settings.ai.fallbacks || [])[Number(el.dataset.k)];
      if (!f || !f.key) { toast('키를 먼저 넣어 주세요.'); return; }
      try { const models = await JK.ai.listModels(f); f.models = models; f.model = JK.ai.pickDefault(f.provider, models); saveSettings(); toast('보조 공급자 연결됨 · ' + f.model); }
      catch (e) { f.model = ''; toast('연결 실패: ' + e.message); }
      renderSettings();
    }
    else if (act === 'applyPreset') { const ps = S.settings.presets.find((x) => x.id === el.dataset.id); if (ps) { Object.assign(S.settings.design, ps.design); if (ps.sheet) Object.assign(S.settings.sheet, ps.sheet); saveSettings(); renderSettings(); toast(ps.name + ' 프리셋을 적용했습니다.'); } }
    else if (act === 'delPreset') { S.settings.presets = S.settings.presets.filter((x) => x.id !== el.dataset.id); saveSettings(); renderSettings(); }
    else if (act === 'dPaper') { S.settings.design.paper = el.dataset.val; saveSettings(); renderSettings(); }
    else if (act === 'dCols') { S.settings.design.cols = Number(el.dataset.val); saveSettings(); renderSettings(); }
    else if (act === 'resetSettings') { if (confirm('AI 연결과 디자인 설정을 처음 상태로 되돌릴까요? 보관함 문서는 지워지지 않습니다.')) { S.settings = JSON.parse(JSON.stringify(DEFAULTS)); S.aiMsg = ''; saveSettings(); render(); } }
  });
  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape' && !$('#modal').hidden) closeModal();
    if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.classList && ev.target.classList.contains('rc')) { ev.preventDefault(); ev.target.click(); }
  });
  document.addEventListener('input', (ev) => {
    const t = ev.target, p = S.project;
    if (t.id === 'fTitle') { p.title = t.value; touch(); }
    else if (t.id === 'fPassage') { p.passage = t.value; touch(); updateSrcInfo(); }
    else if (t.id === 'fExtra') { p.extra = t.value; touch(); }
    else if (t.id === 'fRWRoles') { p.rwRoles = t.value; touch(); }
    else if (t.id === 'sKey') { S.settings.ai.key = t.value.trim(); saveSettings(); }
    else if (t.dataset && t.dataset.fb != null && t.dataset.fbf === 'key') { const f = (S.settings.ai.fallbacks || [])[Number(t.dataset.fb)]; if (f) { f.key = t.value.trim(); saveSettings(); } }
    else if (t.dataset && t.dataset.d) { S.settings.design[t.dataset.d] = t.value; saveSettings(); }
  });
  document.addEventListener('change', (ev) => {
    const t = ev.target, p = S.project;
    if (t.id === 'fSample' && t.value) {
      const s = JK.SAMPLES.find((x) => x.id === t.value);
      if (p.passage.trim() && !confirm('지금 원문을 샘플로 바꿀까요?')) { t.value = ''; return; }
      p.title = s.title; p.passage = s.text; p.genreAuto = true; touch(); renderStudio();
    }
    else if (t.id === 'fGenre') { if (t.value === 'AUTO') p.genreAuto = true; else { p.genreAuto = false; p.genre = t.value; } touch(); updateSrcInfo(true); renderRecipeGrid(); }
    else if (t.id === 'fFile' && t.files && t.files[0]) { importFile(t.files[0]); t.value = ''; }
    else if (t.id === 'fGUnit') { p.grammarUnit = t.value; touch(); }
    else if (t.id === 'fRW') { p.rwComposition = t.value; touch(); renderCondExtra(); }
    else if (t.id === 'tStyle') { S.settings.design.style = t.value; saveSettings(); renderPane(); }
    else if (t.id === 'tCover') { S.settings.design.cover = t.value; saveSettings(); renderPane(); }
    else if (t.id === 'tFont') { S.settings.design.fontScale = Number(t.value); saveSettings(); renderPane(); }
    else if (t.id === 'tPreset' && t.value) { const ps = (S.settings.presets || []).find((x) => x.id === t.value); if (ps) { Object.assign(S.settings.design, ps.design); if (ps.sheet) Object.assign(S.settings.sheet, ps.sheet); saveSettings(); renderPane(); toast(ps.name + ' 프리셋을 적용했습니다.'); } }
    else if (t.id === 'tAnswers') { S.sheet.answers = t.value; saveSettings(); renderPane(); }
    else if (t.id === 'tNote') { S.sheet.endnote = t.checked; saveSettings(); renderPane(); }
    else if (t.id === 'tQuick') { S.sheet.quick = t.checked; saveSettings(); renderPane(); }
    else if (t.id === 'tTitles') { S.sheet.titles = t.checked; saveSettings(); renderPane(); }
    else if (t.id === 'tPassage') { S.sheet.passage = t.checked; saveSettings(); renderPane(); }
    else if (t.id === 'rGenre') { S.recipeGenre = t.value; renderRecipesPage(); }
    else if (t.id === 'sProv') { const a = S.settings.ai; a.provider = t.value; a.key = ''; a.model = ''; a.models = t.value === 'mock' ? ['mock-1'] : []; if (t.value === 'mock') a.model = 'mock-1'; S.aiMsg = ''; saveSettings(); render(); }
    else if (t.id === 'sModel') { S.settings.ai.model = t.value; saveSettings(); renderShell(); }
    else if (t.id === 'sSolver') { S.settings.ai.solver = t.checked; saveSettings(); }
    else if (t.dataset && t.dataset.fb != null && t.dataset.fbf === 'provider') {
      const fb = S.settings.ai.fallbacks || (S.settings.ai.fallbacks = []);
      fb[Number(t.dataset.fb)] = { provider: t.value, key: '', model: '' };
      S.settings.ai.fallbacks = fb.filter(Boolean);
      saveSettings(); renderSettings();
    }
    else if (t.dataset && t.dataset.sh) { S.settings.sheet[t.dataset.sh] = t.checked; saveSettings(); }
    else if (t.tagName === 'SELECT' && t.dataset && t.dataset.d) { S.settings.design[t.dataset.d] = t.value; saveSettings(); }
  });
  window.addEventListener('beforeunload', () => { if (S.project && (S.project.passage || S.project.sections.length)) { try { localStorage.setItem('jk.proj.' + S.project.id, JSON.stringify(S.project)); } catch (e) { /* 무시 */ } } });

  // ---------- 시작 ----------
  async function start() {
    await Store.detect();
    let id = null;
    try { id = localStorage.getItem('jk.current'); } catch (e) { id = null; }
    S.project = (id && (await loadProject(id))) || newProject();
    E.validateProject(S.project);
    render();
    if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname) && window.EventSource && !/[?&]noreload\b/.test(location.search)) {
      try { const es = new EventSource('/__reload'); es.onmessage = () => { flush().finally(() => location.reload()); }; } catch (e) { /* 새로 고침 연동 없음 */ }
    }
  }
  JK.app = { S, Store, runGenerate, makeSection, render, flush, readHwpx, roomCtx, newProject };
  start();
})();
