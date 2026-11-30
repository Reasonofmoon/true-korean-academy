// 진국어연구소 · 약술형 출제실 (답안 칸·허용 답안·부분 점수까지 갖춘 약술형 문항)
(function () {
  'use strict';
  const JK = window.JK;
  const { esc, $, toast } = JK.ui;

  JK.ui.addStyle('room-yaksul', [
    '.ys-q { border:1px solid var(--line); border-radius:12px; background:var(--card); padding:14px; margin-bottom:12px; }',
    '.ys-qhead { display:flex; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:6px; }',
    '.ys-qhead b.no { font-family:var(--serif); font-size:18px; color:var(--accent); }',
    '.ys-qhead .sp { flex:1; }',
    '.ys-prompt { font-family:var(--serif); font-size:15px; font-weight:600; }',
    '.ys-cond { font-size:13px; color:var(--ink2); margin-top:4px; }',
    '.ys-slots { width:100%; border-collapse:collapse; margin-top:8px; font-size:13.5px; }',
    '.ys-slots th, .ys-slots td { border:1px solid var(--line); padding:6px 8px; text-align:left; vertical-align:top; }',
    '.ys-slots th { background:#fbf5ea; font-size:12.5px; }',
    '.ys-slots td.blank { height:2.4em; }',
    '.ys-rubric { margin-top:6px; font-size:12.5px; color:var(--ink2); }',
    '.ys-ev { font-size:12.5px; margin-top:6px; color:var(--blue); }',
    '.ys-ev.miss { color:var(--warn); text-decoration:underline wavy; }',
    '.ys-passage { font-family:var(--serif); white-space:pre-wrap; font-size:14.5px; line-height:1.75; background:#fffdf9; border:1px solid var(--line); border-radius:10px; padding:10px 12px; margin-bottom:8px; }',
    '.ys-gen { font-size:11.5px; }',
    '.ys-sheet .ys-slots th, .ys-sheet .ys-slots td { border-color:#777; font-size:9pt; padding:3px 6px; }',
    '.ys-sheet .ys-q { border:0; border-bottom:1px solid #bbb; border-radius:0; padding:6px 0; break-inside:avoid; }',
  ].join('\n'));

  const PROFILES = [
    { id: 'common', name: '진국어 공통형', desc: '독립 약술 5문항(각 2점) + <보기>형 2문항(각 3점), 총 16점', plan: [['독립', 5, 2], ['보기형', 2, 3]] },
    { id: 'random', name: '진국어 연습 랜덤형', desc: '후보 9문항을 만든 뒤 5문항을 무작위로 뽑아 총 10점(각 2점)', pool: 9, pick: 5, each: 2 },
    { id: 'exam', name: '진국어 실전형', desc: '1세트 정확히 5문항, 문항마다 답안 칸 2~3개와 칸별 배점·부분점수(각 10점, 총 50점)', count: 5, each: 10 },
  ];
  const DOMAINS = [
    { id: 'READING', name: '독서', focus: '정보 사이의 관계와 핵심어', base: 'READING' },
    { id: 'POETRY', name: '시', focus: '시어·표현·정서', base: 'POETRY' },
    { id: 'NOVEL', name: '소설', focus: '인물·사건·서술', base: 'NOVEL' },
    { id: 'SPEECH_WRITING', name: '화법과 작문', focus: '담화·작문 전략', base: 'SPEECH_WRITING' },
    { id: 'GRAMMAR', name: '문법', focus: '규칙·적용·근거', base: 'GRAMMAR' },
  ];
  const prOf = (id) => PROFILES.find((p) => p.id === id) || PROFILES[0];
  const dmOf = (id) => DOMAINS.find((x) => x.id === id) || DOMAINS[0];

  let doc = null, mainEl = null, ctxRef = null, busy = false, progress = [];
  const saver = JK.autosaver(() => doc, (st) => { const el = document.getElementById('ysSave'); if (el) el.textContent = st; });
  function newDoc() {
    return { id: JK.ui.uid('ys'), kind: 'yaksul', title: '', profile: 'common', domain: 'READING', passageMode: 'input', source: '', extra: '', passages: [], questions: [], pool: [], totalPoints: 0, view: 'teacher', seed: 0, itemCount: 0, createdAt: new Date().toISOString() };
  }
  function touch() { if (doc) { doc.itemCount = doc.questions.length; saver.touch(); } }

  function targetTotal(d) {
    const p = prOf(d.profile);
    if (p.id === 'common') return p.plan.reduce((n, x) => n + x[1] * x[2], 0);
    if (p.id === 'random') return p.pick * p.each;
    return p.count * p.each;
  }

  // ---------- 프롬프트 (진국어연구소 작성) ----------
  const SYSTEM = [
    '당신은 진국어연구소의 약술형 평가 출제 연구원입니다. 대학 약술형 논술과 고등학교 서술형 평가의 채점 방식을 잘 압니다.',
    '[공통 규칙]',
    '1. 출력은 지정한 JSON 하나뿐입니다.',
    '2. 모든 문항은 지문만으로 답할 수 있어야 하며, 모범 답안은 지문의 표현을 활용합니다.',
    '3. 답안 칸(answerSlots)은 채점 단위입니다. 칸마다 모범 답안, 맞게 볼 다른 표현(allowed), 배점을 적습니다. 칸 배점의 합은 문항 배점과 같아야 합니다.',
    '4. partialCredit 에는 부분 점수 기준을 적습니다. 각 기준의 점수는 문항 배점보다 클 수 없습니다.',
    '5. condition 에는 글자 수, 문장 수, 반드시 쓸 말, 답안 형식(예: "~때문이다"로 끝맺기)을 분명히 적습니다.',
    '6. evidence 는 지문에서 글자 그대로 복사한 6~80자 구절입니다.',
    '7. 문항끼리 같은 내용을 묻지 않습니다. 발문은 "~을 서술하시오", "~을 쓰시오"처럼 끝맺습니다.',
  ].join('\n');
  const SCHEMA = '{"passages":[{"label":"(가)","text":"생성한 관련 이론 글","generated":true}],"questions":[{"number":1,"type":"독립 또는 보기형","prompt":"발문","boogi":"<보기> 내용, 독립이면 빈 문자열","condition":"답안 조건","answerSlots":[{"label":"칸 이름(예: ⓐ, 원인, 결과)","modelAnswer":"모범 답안","allowed":["맞게 볼 다른 표현"],"points":2}],"partialCredit":[{"criterion":"부분 점수 기준","points":1}],"totalPoints":2,"evidence":"지문 구절 그대로"}]}';
  function buildPrompt(d) {
    const p = prOf(d.profile), dm = dmOf(d.domain);
    const u = [];
    if (p.id === 'common') u.push('[과제] 독립 약술형 5문항(각 2점, 답안 칸 1개)과 <보기>형 2문항(각 3점, 답안 칸 1~2개)을 만듭니다. 문항 번호 1~5는 독립, 6~7은 보기형입니다.');
    else if (p.id === 'random') u.push('[과제] 서로 다른 약술형 후보 ' + p.pool + '문항을 만듭니다. 모두 2점, 답안 칸 1~2개입니다. 이 가운데 일부를 무작위로 뽑아 쓰므로 각 문항은 혼자서 완결되어야 합니다. 독립형과 보기형을 섞습니다.');
    else u.push('[과제] 실전형 약술 1세트, 정확히 5문항을 만듭니다. 문항마다 10점이며 답안 칸을 2~3개 두어 칸별로 배점합니다(예: 4+3+3). 문항마다 부분 점수 기준을 2개 이상 둡니다.');
    u.push('[영역] ' + dm.name + ' — 묻는 초점: ' + dm.focus);
    if (d.passageMode === 'compound') u.push('[지문 구성] 입력 원문을 (나)로 씁니다. (가)는 (나)를 이해하는 데 필요한 관련 이론·개념 글을 새로 써서 passages 에 {"label":"(가)","generated":true}로 넣습니다(공백 제외 500~800자, 확인되지 않은 수치·인명은 쓰지 않음). 문항의 절반 이상은 (가)의 개념을 (나)에 적용하게 합니다.');
    else u.push('[지문 구성] 입력 원문만 씁니다. passages 는 빈 배열로 둡니다.');
    if (d.extra && d.extra.trim()) u.push('[선생님 추가 요청]\n' + d.extra.trim());
    u.push('[출력 형식]\n' + SCHEMA);
    u.push('[원문' + (d.passageMode === 'compound' ? ' = (나)' : '') + ']\n' + d.source.trim());
    return { system: SYSTEM, user: u.join('\n\n') };
  }

  // ---------- 모의 견본 ----------
  function mockData(d) {
    const p = prOf(d.profile), dm = dmOf(d.domain);
    const segm = JK.engine.segment(d.source, dm.base);
    const units = segm.units.filter((x) => x.text.length >= 10);
    const kws = JK.engine.keywords(d.source, 12).map((k) => k.word);
    const n = p.id === 'common' ? 7 : p.id === 'random' ? p.pool : p.count;
    const qs = [];
    for (let i = 0; i < n; i++) {
      const u = units[i % Math.max(1, units.length)] || { text: d.source.slice(0, 40), label: '1문단' };
      const kw = kws.find((k) => u.text.includes(k)) || kws[i % Math.max(1, kws.length)] || '핵심어';
      const boogiType = (p.id === 'common' && i >= 5) || (p.id === 'random' && i % 3 === 2);
      if (p.id === 'exam') {
        qs.push({
          number: i + 1, type: i % 2 ? '보기형' : '독립', prompt: u.label + '을 바탕으로 \'' + kw + '\'의 뜻과 그 역할을 서술하시오.', boogi: i % 2 ? '<보기>의 사례에서 ' + kw + '이(가) 어떻게 작동하는지 함께 쓰시오.' : '',
          condition: '두 문장, 공백 포함 120자 이내. 첫 문장은 뜻, 둘째 문장은 역할을 쓸 것.',
          answerSlots: [{ label: 'ⓐ 뜻', modelAnswer: kw + '은(는) ' + u.text.slice(0, 30), allowed: [kw], points: 4 }, { label: 'ⓑ 역할', modelAnswer: u.text, allowed: [], points: 3 }, { label: 'ⓒ 근거', modelAnswer: u.label + '의 설명', allowed: [u.label], points: 3 }],
          partialCredit: [{ criterion: '뜻만 맞게 쓴 경우', points: 4 }, { criterion: '역할을 쓰되 근거가 없는 경우', points: 3 }],
          totalPoints: 10, evidence: u.text,
        });
      } else {
        const pts = p.id === 'common' ? (i >= 5 ? 3 : 2) : 2;
        qs.push({
          number: i + 1, type: boogiType ? '보기형' : '독립', prompt: boogiType ? '<보기>를 참고하여 윗글의 \'' + kw + '\'을(를) 설명하시오.' : '윗글에서 \'' + kw + '\'이(가) 무엇인지 서술하시오.',
          boogi: boogiType ? '어떤 개념을 설명할 때는 그 개념이 무엇과 구별되는지를 함께 밝히는 것이 좋다.' : '',
          condition: '한 문장, 공백 포함 60자 이내. \'' + kw + '\'이라는 말을 쓸 것.',
          answerSlots: pts === 3 ? [{ label: 'ⓐ', modelAnswer: u.text.slice(0, 40), allowed: [kw], points: 2 }, { label: 'ⓑ', modelAnswer: '다른 개념과의 차이', allowed: [], points: 1 }] : [{ label: '답', modelAnswer: u.text, allowed: [kw], points: 2 }],
          partialCredit: [{ criterion: '핵심어는 맞으나 설명이 불완전한 경우', points: 1 }], totalPoints: pts, evidence: u.text,
        });
      }
    }
    const out = { questions: qs, passages: [] };
    if (d.passageMode === 'compound') out.passages = [{ label: '(가)', text: kws.slice(0, 3).join(', ') + '을(를) 이해하려면 먼저 개념의 범위를 정해야 한다. 어떤 개념은 다른 개념과의 관계 속에서만 뜻이 분명해진다. 따라서 한 개념을 설명할 때에는 그것이 무엇을 원인으로 삼고 어떤 결과를 낳는지까지 함께 살펴야 한다.', generated: true }];
    return out;
  }

  // ---------- 정규화·검증 ----------
  const num = (v) => { const n = Number(String(v == null ? '' : v).replace(/[^0-9.]/g, '')); return isFinite(n) ? n : 0; };
  function normQ(q, i) {
    const slots = (Array.isArray(q.answerSlots) ? q.answerSlots : []).map((s) => ({ label: String(s.label || '').trim(), modelAnswer: String(s.modelAnswer || s.answer || '').trim(), allowed: (Array.isArray(s.allowed) ? s.allowed : s.allowed ? String(s.allowed).split(/[,/]/) : []).map((x) => String(x).trim()).filter(Boolean), points: num(s.points) }));
    return {
      number: i + 1, type: /보기/.test(q.type || '') ? '보기형' : '독립', prompt: String(q.prompt || q.question || '').trim(), boogi: String(q.boogi || '').trim(), condition: String(q.condition || '').trim(),
      answerSlots: slots, partialCredit: (Array.isArray(q.partialCredit) ? q.partialCredit : []).map((c) => ({ criterion: String(c.criterion || '').trim(), points: num(c.points) })).filter((c) => c.criterion),
      totalPoints: num(q.totalPoints) || slots.reduce((n, s) => n + s.points, 0), evidence: String(Array.isArray(q.evidence) ? q.evidence.join(' … ') : q.evidence || '').trim(),
    };
  }
  function passagesText(d) { return d.passages.map((p) => p.text).join('\n\n'); }
  function checkQ(d, q) {
    const c = [];
    const slotSum = q.answerSlots.reduce((n, s) => n + s.points, 0);
    if (!q.prompt) c.push({ level: 'fail', msg: '발문이 비어 있습니다.' });
    if (!q.answerSlots.length) c.push({ level: 'fail', msg: '답안 칸이 없습니다.' });
    else if (q.answerSlots.some((s) => !s.modelAnswer)) c.push({ level: 'fail', msg: '모범 답안이 빈 칸이 있습니다.' });
    if (q.answerSlots.length) c.push(slotSum === q.totalPoints ? { level: 'ok', msg: '칸 배점 합 ' + slotSum + '점 = 문항 배점' } : { level: 'fail', msg: '칸 배점 합 ' + slotSum + '점 ≠ 문항 배점 ' + q.totalPoints + '점' });
    if (q.partialCredit.some((p) => p.points > q.totalPoints)) c.push({ level: 'fail', msg: '부분 점수가 문항 배점보다 큽니다.' });
    if (d.profile === 'exam' && q.answerSlots.length < 2) c.push({ level: 'warn', msg: '실전형은 답안 칸이 2개 이상이어야 합니다.' });
    if (d.profile === 'exam' && q.partialCredit.length < 1) c.push({ level: 'warn', msg: '부분 점수 기준이 없습니다.' });
    if (q.type === '보기형' && !q.boogi) c.push({ level: 'warn', msg: '보기형인데 <보기>가 없습니다.' });
    if (!q.condition) c.push({ level: 'warn', msg: '답안 조건이 없습니다.' });
    const found = JK.engine.evidenceFound(q.evidence, passagesText(d), q.boogi);
    c.push(found ? { level: 'ok', msg: '근거 원문 확인' } : { level: 'warn', msg: q.evidence ? '근거를 지문에서 찾지 못했습니다.' : '근거 인용이 없습니다.' });
    return c;
  }
  function checkAll(d) {
    const sum = d.questions.reduce((n, q) => n + q.totalPoints, 0);
    const out = [];
    out.push(sum === d.totalPoints ? { level: 'ok', msg: '문항 배점 합 ' + sum + '점 = 총점' } : { level: 'fail', msg: '문항 배점 합 ' + sum + '점 ≠ 총점 ' + d.totalPoints + '점' });
    const p = prOf(d.profile);
    if (p.id === 'common') {
      const a = d.questions.filter((q) => q.type === '독립').length, b = d.questions.filter((q) => q.type === '보기형').length;
      out.push(a === 5 && b === 2 ? { level: 'ok', msg: '독립 5 + 보기형 2' } : { level: 'warn', msg: '구성 독립 ' + a + ' + 보기형 ' + b + ' (기준 5+2)' });
    } else {
      const want = p.id === 'random' ? p.pick : p.count;
      out.push(d.questions.length === want ? { level: 'ok', msg: want + '문항' } : { level: 'warn', msg: d.questions.length + '문항 (기준 ' + want + ')' });
    }
    return out;
  }
  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function pickRandom(d) {
    const p = prOf('random');
    const r = rng(d.seed || 1);
    const idx = d.pool.map((_, i) => i);
    for (let i = idx.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); const t = idx[i]; idx[i] = idx[j]; idx[j] = t; }
    d.questions = idx.slice(0, p.pick).sort((a, b) => a - b).map((k, i) => Object.assign({}, JSON.parse(JSON.stringify(d.pool[k])), { number: i + 1 }));
  }

  async function generate() {
    if (busy) return;
    if (!JK.ai.isOn()) { toast('약술형 출제는 AI 연결이 필요합니다.'); return; }
    if (doc.source.trim().length < 20) { toast('지문을 20자 이상 넣어 주세요.'); return; }
    busy = true; progress = [{ name: '약술형 출제 · ' + prOf(doc.profile).name, state: 'run' }]; draw();
    try {
      const pr = buildPrompt(doc);
      const r = await JK.ai.generateJson(Object.assign(pr, { meta: { purpose: 'yaksul', label: '약술형 · ' + (doc.title || '제목 없음'), mock: () => mockData(doc) } }));
      const data = r.data || {};
      const qs = (data.questions || []).map(normQ);
      if (!qs.length) throw new Error('문항을 받지 못했습니다.');
      const gen = (data.passages || []).filter((p) => p && p.text && (p.generated || p.label === '(가)')).map((p) => ({ label: '(가)', text: String(p.text).trim(), generated: true }));
      doc.passages = doc.passageMode === 'compound' ? gen.slice(0, 1).concat([{ label: '(나)', text: doc.source.trim(), generated: false }]) : [{ label: '', text: doc.source.trim(), generated: false }];
      if (doc.passageMode === 'compound' && !gen.length) progress.push({ name: '복합 지문', state: 'fail', msg: '(가) 글을 받지 못해 입력 지문만 씁니다.' });
      doc.model = r.model;
      doc.totalPoints = targetTotal(doc);
      if (doc.profile === 'random') { doc.pool = qs; doc.seed = Date.now() % 100000; pickRandom(doc); } else { doc.pool = []; doc.questions = qs; }
      progress[0].state = 'done'; progress[0].msg = doc.questions.length + '문항' + (doc.profile === 'random' ? ' (후보 ' + qs.length + ')' : '');
      touch(); toast('약술형 문항을 만들었습니다. 배점 검증을 확인해 주세요.');
    } catch (e) { progress[0].state = 'fail'; progress[0].msg = e.message; toast('실패: ' + e.message); }
    busy = false; draw();
  }

  // ---------- 화면 ----------
  function draw() {
    if (!mainEl || !doc || !mainEl.isConnected) return;
    if (JK.app && JK.app.S && JK.app.S.view !== 'yaksul') return;
    const y = window.scrollY;
    const box = document.createElement('div');
    box.innerHTML = viewHtml();
    mainEl.innerHTML = '';
    mainEl.appendChild(box);
    bind(box);
    window.scrollTo(0, y);
  }
  function seg(key, list, cur) { return '<div class="seg">' + list.map((x) => '<button type="button" data-ys="set" data-key="' + key + '" data-val="' + x[0] + '" class="' + (cur === x[0] ? 'on' : '') + '">' + esc(x[1]) + '</button>').join('') + '</div>'; }
  function chips(list) { return list.map((c) => '<span class="chip ' + c.level + '" title="' + esc(c.msg) + '">' + (c.level === 'ok' ? '✓ ' : c.level === 'warn' ? '! ' : '✕ ') + esc(c.msg) + '</span>').join(''); }
  function viewHtml() {
    const d = doc, ai = JK.ai.isOn();
    let h = '<div class="page-head"><div><h1>약술형 출제실</h1><p>답안 칸, 맞게 볼 표현, 칸별 배점과 부분 점수까지 갖춘 약술형 문항을 만듭니다.</p></div><div class="head-actions"><span class="save-state" id="ysSave"></span><button class="btn" data-ys="new">새 작업</button></div></div>';
    if (!ai) h += '<div class="note" style="margin-bottom:12px">약술형 출제는 AI 연결이 필요합니다. <a href="#" data-view="settings">설정에서 연결하기</a></div>';
    h += '<div class="studio"><section><div class="card"><h2><span class="step">1</span>출제 설정</h2>';
    h += '<label class="fld">출제 유형</label>' + PROFILES.map((p) => '<div class="rc' + (d.profile === p.id ? ' on' : '') + '" data-ys="set" data-key="profile" data-val="' + p.id + '" style="margin-bottom:6px"><div class="rc-top"><span class="rc-name">' + esc(p.name) + '</span></div><div class="rc-desc" style="min-height:0;margin-bottom:0">' + esc(p.desc) + '</div></div>').join('');
    h += '<label class="fld">영역</label>' + seg('domain', DOMAINS.map((x) => [x.id, x.name]), d.domain) + '<p class="hint" style="margin-top:4px">묻는 초점: ' + esc(dmOf(d.domain).focus) + '</p>';
    h += '<label class="fld">지문 구성</label>' + seg('passageMode', [['input', '입력 지문만'], ['compound', '복합 지문 자동 구성']], d.passageMode) + '<p class="hint" style="margin-top:4px">' + (d.passageMode === 'compound' ? '(가) 관련 이론·개념 글은 AI가 새로 쓰고, (나)에 입력 원문을 둡니다.' : '첨부하거나 붙여 넣은 지문만 그대로 씁니다.') + '</p></div>';
    h += '<div class="card"><h2><span class="step">2</span>지문과 조건</h2><input type="text" data-ys-in="title" placeholder="시험지 제목" value="' + esc(d.title) + '">';
    h += '<textarea data-ys-in="source" style="min-height:200px;margin-top:8px;font-family:var(--serif)" placeholder="약술형 문항을 낼 지문을 붙여 넣으세요. (20자 이상)">' + esc(d.source) + '</textarea>';
    h += '<div class="row" style="margin-top:6px"><label class="btn sm">파일 불러오기<input type="file" id="ysFile" accept=".txt,.hwpx,.pdf,.png,.jpg,.jpeg,.webp" hidden></label><span class="hint">공백 제외 ' + d.source.replace(/\s/g, '').length.toLocaleString() + '자</span></div>';
    h += '<details class="more"' + (d.extra ? ' open' : '') + '><summary>추가 조건 (선택)</summary><textarea data-ys-in="extra" placeholder="예: 3번은 인과 관계를 묻게 해 줘. 답안은 모두 명사형으로 끝나게.">' + esc(d.extra) + '</textarea></details>';
    h += '<div class="gen-bar" style="margin-top:12px"><span class="hint">총점 ' + targetTotal(d) + '점 기준</span><button class="btn primary" data-ys="gen"' + (busy || !ai ? ' disabled' : '') + '>' + (busy ? '만드는 중…' : '약술형 문항 만들기') + '</button></div>' + JK.ui.progressHtml(progress) + '</div>';
    h += '</section><section>' + resultHtml() + '</section></div>';
    return h;
  }
  function slotTable(q, teacher) {
    if (!teacher) return '<table class="ys-slots"><tr><th style="width:18%">칸</th><th>답안</th><th style="width:12%">배점</th></tr>' + q.answerSlots.map((s) => '<tr><td>' + esc(s.label) + '</td><td class="blank"></td><td>' + s.points + '점</td></tr>').join('') + '</table>';
    return '<table class="ys-slots"><tr><th style="width:16%">칸</th><th>모범 답안</th><th style="width:24%">맞게 볼 표현</th><th style="width:10%">배점</th></tr>' + q.answerSlots.map((s) => '<tr><td>' + esc(s.label) + '</td><td>' + esc(s.modelAnswer) + '</td><td>' + esc(s.allowed.join(', ')) + '</td><td>' + s.points + '점</td></tr>').join('') + '</table>';
  }
  function qHtml(q, i, teacher, forSheet) {
    let h = '<div class="ys-q"><div class="ys-qhead"><b class="no">' + q.number + '.</b><span class="chip ' + (q.type === '보기형' ? 'violet' : '') + '">' + esc(q.type) + '</span><span class="chip">' + q.totalPoints + '점</span><span class="sp"></span>' +
      (forSheet ? '' : chips(checkQ(doc, q)) + '<button class="btn sm" data-ys="edit" data-idx="' + i + '">수정</button><button class="btn sm danger" data-ys="del" data-idx="' + i + '">삭제</button>') + '</div>';
    h += '<p class="ys-prompt">' + esc(q.prompt) + '</p>';
    if (q.boogi) h += '<div class="boogi">' + esc(q.boogi).replace(/\n/g, '<br>') + '</div>';
    if (q.condition) h += '<p class="ys-cond">[조건] ' + esc(q.condition) + '</p>';
    h += slotTable(q, teacher);
    if (teacher && q.partialCredit.length) h += '<div class="ys-rubric"><b>부분 점수</b> ' + q.partialCredit.map((c) => esc(c.criterion) + ' → ' + c.points + '점').join(' · ') + '</div>';
    if (teacher && q.evidence && !forSheet) h += '<div class="ys-ev' + (JK.engine.evidenceFound(q.evidence, passagesText(doc), q.boogi) ? '' : ' miss') + '">근거 “' + esc(q.evidence) + '”</div>';
    else if (teacher && q.evidence) h += '<div class="ys-rubric">근거 “' + esc(q.evidence) + '”</div>';
    return h + '</div>';
  }
  function rubricTable(d) {
    return '<table class="ys-slots"><tr><th style="width:8%">문항</th><th>칸·모범 답안</th><th style="width:30%">부분 점수</th><th style="width:9%">배점</th></tr>' + d.questions.map((q) => '<tr><td>' + q.number + '</td><td>' + q.answerSlots.map((s) => '<b>' + esc(s.label) + '</b> ' + esc(s.modelAnswer) + ' (' + s.points + '점)').join('<br>') + '</td><td>' + q.partialCredit.map((c) => esc(c.criterion) + ' ' + c.points + '점').join('<br>') + '</td><td>' + q.totalPoints + '</td></tr>').join('') + '<tr><td colspan="3"><b>총점</b></td><td><b>' + d.totalPoints + '</b></td></tr></table>';
  }
  function resultHtml() {
    const d = doc;
    if (!d.questions.length) return '<div class="empty"><b>아직 만든 문항이 없습니다</b>왼쪽에서 유형·영역·지문을 정하고 「약술형 문항 만들기」를 눌러 주세요.</div>';
    const teacher = d.view !== 'student';
    let h = '<div class="pane-head"><div class="tabs"><button type="button" data-ys="view" data-val="teacher" class="' + (teacher ? 'on' : '') + '">교사용</button><button type="button" data-ys="view" data-val="student" class="' + (!teacher ? 'on' : '') + '">학생용</button></div>' +
      '<div class="toolbar">' + (d.profile === 'random' && d.pool.length ? '<button class="btn sm" data-ys="reroll">다시 뽑기 (후보 ' + d.pool.length + ')</button>' : '') + '<button class="btn sm dark" data-ys="print">인쇄·PDF</button><button class="btn sm" data-ys="hwpx">HWPX</button><button class="btn sm" data-ys="json">JSON</button></div></div>';
    h += '<div class="sumbar">' + chips(checkAll(d)) + (d.model ? '<span class="chip violet">' + esc(d.model) + '</span>' : '') + '</div>';
    d.passages.forEach((p) => { h += (p.label ? '<p class="fld">' + esc(p.label) + (p.generated ? ' <span class="chip violet ys-gen">AI 생성</span>' : '') + '</p>' : '') + '<div class="ys-passage">' + esc(p.text) + '</div>'; });
    h += d.questions.map((q, i) => qHtml(q, i, teacher, false)).join('');
    if (teacher) h += '<div class="card"><h2>채점 기준표</h2>' + rubricTable(d) + '</div>';
    return h;
  }
  function sheetHtml(d, teacher) {
    const ds = (ctxRef && ctxRef.settings.design) || {};
    let body = '';
    d.passages.forEach((p) => { body += (p.label ? '<p><b>' + esc(p.label) + '</b></p>' : '') + '<div class="sh-passage"><p>' + esc(p.text).replace(/\n\s*\n/g, '</p><p>').replace(/\n/g, '<br>') + '</p></div>'; });
    body += d.questions.map((q, i) => qHtml(q, i, teacher, true)).join('');
    if (teacher) body += '<h2 class="sh-sec"><span>채점 기준표</span></h2>' + rubricTable(d);
    return '<div class="sheet paper-' + (ds.paper === 'B4' ? 'B4' : 'A4') + ' cols-1 ys-sheet" style="--accent:' + esc(ds.accent || '#b4532a') + '"><header class="sh-head"><div class="sh-meta"><span>' + esc(ds.academy || JK.BRAND) + '</span><span>약술형 · ' + esc(dmOf(d.domain).name) + ' · ' + (teacher ? '교사용' : '학생용') + ' · 총 ' + d.totalPoints + '점</span></div><h1>' + esc(d.title || '약술형 평가') + '</h1></header><div class="sh-body">' + body + '</div><footer class="sh-foot">' + esc(ds.footer || JK.BRAND) + '</footer></div>';
  }
  function hwpBlocks(d, teacher) {
    const ds = (ctxRef && ctxRef.settings.design) || {};
    const B = [], P = (p, runs, x) => B.push(Object.assign({ p, runs }, x || {}));
    P('c', [{ t: (ds.academy || JK.BRAND) + '  ·  약술형 ' + dmOf(d.domain).name + '  ·  ' + (teacher ? '교사용' : '학생용') + '  ·  총 ' + d.totalPoints + '점', s: 'small' }]);
    d.passages.forEach((p) => { if (p.label) P('n', [{ t: p.label, s: 'b' }]); p.text.split(/\n\s*\n+/).forEach((para) => P('n', [{ t: '  ' + para.replace(/\n/g, ' ') }])); });
    P('n', [{ t: '' }]);
    d.questions.forEach((q) => {
      P('n', [{ t: q.number + '. ', s: 'b' }, { t: q.prompt }, { t: '  [' + q.totalPoints + '점]', s: 'small' }]);
      if (q.boogi) { P('i', [{ t: '< 보 기 >', s: 'b' }]); q.boogi.split('\n').forEach((l) => P('i', [{ t: l }])); }
      if (q.condition) P('i', [{ t: '[조건] ' + q.condition }]);
      q.answerSlots.forEach((s) => {
        if (teacher) P('a', [{ t: s.label + ' (' + s.points + '점) ', s: 'rb' }, { t: s.modelAnswer + (s.allowed.length ? '  / 허용: ' + s.allowed.join(', ') : ''), s: 'r' }]);
        else { P('i', [{ t: s.label + ' (' + s.points + '점)', s: 'b' }]); P('i', [{ t: '______________________________________________' }]); }
      });
      if (teacher && q.partialCredit.length) P('a', [{ t: '[부분 점수] ', s: 'rb' }, { t: q.partialCredit.map((c) => c.criterion + ' ' + c.points + '점').join(' / '), s: 'r' }]);
      if (teacher && q.evidence) P('a', [{ t: '〔근거〕 “' + q.evidence + '”', s: 'r' }]);
      P('n', [{ t: '' }]);
    });
    P('c', [{ t: ds.footer || JK.BRAND, s: 'small' }]);
    return B;
  }

  function openEdit(i) {
    const q = doc.questions[i];
    if (!q) return;
    const f = '<h2>' + q.number + '번 문항 수정</h2><p class="hint">답안 칸은 한 줄에 하나: 칸 이름 | 모범 답안 | 허용 표현(/로 구분) | 배점. 부분 점수는 한 줄에 하나: 기준 | 점수.</p>' +
      '<div class="cond-grid"><div><label class="fld">유형</label><select id="ysEType"><option' + (q.type === '독립' ? ' selected' : '') + '>독립</option><option' + (q.type === '보기형' ? ' selected' : '') + '>보기형</option></select></div><div><label class="fld">문항 배점</label><input type="text" id="ysEPts" value="' + q.totalPoints + '"></div></div>' +
      '<label class="fld">발문</label><textarea id="ysEPrompt" rows="2">' + esc(q.prompt) + '</textarea>' +
      '<label class="fld">&lt;보기&gt;</label><textarea id="ysEBoogi" rows="2">' + esc(q.boogi) + '</textarea>' +
      '<label class="fld">답안 조건</label><textarea id="ysECond" rows="2">' + esc(q.condition) + '</textarea>' +
      '<label class="fld">답안 칸</label><textarea id="ysESlots" rows="4">' + esc(q.answerSlots.map((s) => [s.label, s.modelAnswer, s.allowed.join('/'), s.points].join(' | ')).join('\n')) + '</textarea>' +
      '<label class="fld">부분 점수</label><textarea id="ysEPart" rows="3">' + esc(q.partialCredit.map((c) => c.criterion + ' | ' + c.points).join('\n')) + '</textarea>' +
      '<label class="fld">근거 (지문 그대로)</label><textarea id="ysEEv" rows="2">' + esc(q.evidence) + '</textarea>' +
      '<div class="modal-foot"><button class="btn" data-ysm="close">취소</button><button class="btn primary" data-ysm="save">저장</button></div>';
    const box = JK.ui.openModal(f, { wide: true });
    box.addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-ysm]');
      if (!b) return;
      if (b.dataset.ysm === 'close') { JK.ui.closeModal(); return; }
      q.type = $('#ysEType').value; q.totalPoints = num($('#ysEPts').value);
      q.prompt = $('#ysEPrompt').value.trim(); q.boogi = $('#ysEBoogi').value.trim(); q.condition = $('#ysECond').value.trim(); q.evidence = $('#ysEEv').value.trim();
      q.answerSlots = $('#ysESlots').value.split('\n').map((l) => l.split('|').map((x) => x.trim())).filter((p) => p[0] || p[1]).map((p) => ({ label: p[0] || '', modelAnswer: p[1] || '', allowed: (p[2] || '').split('/').map((x) => x.trim()).filter(Boolean), points: num(p[3]) }));
      q.partialCredit = $('#ysEPart').value.split('\n').map((l) => l.split('|').map((x) => x.trim())).filter((p) => p[0]).map((p) => ({ criterion: p[0], points: num(p[1]) }));
      JK.ui.closeModal(); touch(); draw(); toast('문항을 고쳤습니다.');
    });
  }

  function bind(box) {
    box.addEventListener('click', async (ev) => {
      const el = ev.target.closest('[data-ys]');
      if (!el) return;
      const a = el.dataset.ys;
      if (a === 'set') { doc[el.dataset.key] = el.dataset.val; touch(); draw(); }
      else if (a === 'new') { await saver.flush(); doc = newDoc(); progress = []; draw(); }
      else if (a === 'gen') { if (doc.questions.length && !confirm('지금 문항을 새로 만든 문항으로 바꿀까요?')) return; generate(); }
      else if (a === 'view') { doc.view = el.dataset.val; touch(); draw(); }
      else if (a === 'reroll') { doc.seed = (doc.seed || 1) + 7919; pickRandom(doc); touch(); draw(); toast('후보에서 다시 뽑았습니다.'); }
      else if (a === 'edit') openEdit(Number(el.dataset.idx));
      else if (a === 'del') { if (confirm('이 문항을 지울까요?')) { doc.questions.splice(Number(el.dataset.idx), 1); doc.questions.forEach((q, i) => { q.number = i + 1; }); touch(); draw(); } }
      else if (a === 'print') JK.exporter.print(sheetHtml(doc, doc.view !== 'student'), { paper: (ctxRef.settings.design || {}).paper, title: (doc.title || '약술형') + (doc.view === 'student' ? ' 학생용' : ' 교사용') });
      else if (a === 'hwpx') {
        const teacher = doc.view !== 'student';
        try { await JK.exporter.hwpx({ title: doc.title || '약술형 평가', paper: (ctxRef.settings.design || {}).paper || 'A4', cols: 1, blocks: hwpBlocks(doc, teacher) }, (doc.title || '약술형') + (teacher ? ' 교사용' : ' 학생용')); toast('HWPX를 내려받았습니다.'); }
        catch (e) { toast('실패: ' + e.message); }
      } else if (a === 'json') {
        JK.exporter.json({ schema: 'jinkuk.yaksul/v1', brand: JK.BRAND, exportedAt: new Date().toISOString(), title: doc.title, profile: doc.profile, domain: doc.domain, passageMode: doc.passageMode, passages: doc.passages, questions: doc.questions, totalPoints: doc.totalPoints, pool: doc.profile === 'random' ? doc.pool : undefined }, doc.title || '약술형');
      }
    });
    box.addEventListener('input', (ev) => { const t = ev.target; if (t.dataset && t.dataset.ysIn) { doc[t.dataset.ysIn] = t.value; touch(); } });
    box.addEventListener('change', async (ev) => {
      const t = ev.target;
      if (t.id === 'ysFile' && t.files && t.files[0]) {
        const f = t.files[0];
        try { toast(f.name + ' 읽는 중…'); const r = await JK.ui.readFileText(f, { mode: 'passage' }); doc.source = r.text; if (!doc.title) doc.title = f.name.replace(/\.[^.]+$/, ''); touch(); draw(); }
        catch (e) { toast('불러오기 실패: ' + e.message); }
      }
    });
  }

  JK.registerRoom({
    id: 'yaksul', name: '약술형', icon: '述', group: '출제', order: 30, kinds: ['yaksul'],
    render(main, ctx) { mainEl = main; ctxRef = ctx; if (!doc) doc = newDoc(); draw(); },
    openDoc(d, ctx) { ctxRef = ctx; doc = Object.assign(newDoc(), d); progress = []; draw(); },
  });
  JK.yaksulRoom = { get doc() { return doc; }, generate, sheetHtml: (t) => sheetHtml(doc, t), hwpBlocks: (t) => hwpBlocks(doc, t), checkAll: () => checkAll(doc), checkQ: (q) => checkQ(doc, q), save: () => saver.flush() };
})();
