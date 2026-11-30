// 진국어연구소 · 기출실 (기출·모의고사 원문 → 구조 파악 → 변형/OX/빈칸/해설/틀 바꾸기 → 문항별 검토 → 확정분 내보내기)
(function () {
  'use strict';
  const JK = window.JK;
  const { esc, toast } = JK.ui;
  const C = '①②③④⑤';

  JK.ui.addStyle('room-review', `
.rv-grid { display: grid; grid-template-columns: minmax(340px, 430px) minmax(0, 1fr); gap: 18px; align-items: start; }
.rv-queue { display: grid; gap: 5px; margin-top: 8px; }
.rv-qrow { display: flex; gap: 8px; align-items: center; font-size: 13px; background: var(--line2); border-radius: 8px; padding: 5px 9px; }
.rv-qrow span:first-child { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.rv-src { min-height: 220px; font-family: var(--serif); font-size: 14.5px; }
.rv-grp { border: 1px solid var(--line); border-radius: 12px; padding: 10px 12px; margin-bottom: 10px; background: #fffdf9; }
.rv-grp textarea { font-family: var(--serif); font-size: 13.5px; }
.rv-q { border: 1px solid var(--line); border-radius: 12px; padding: 10px 12px; margin-bottom: 10px; background: #fff; }
.rv-q .rv-qh { display: flex; gap: 8px; align-items: center; margin-bottom: 6px; flex-wrap: wrap; }
.rv-q .rv-qh b { font-family: var(--serif); color: var(--accent); font-size: 17px; }
.rv-q input[type=text] { padding: 5px 8px; font-size: 13.5px; }
.rv-q textarea { font-size: 13.5px; margin-bottom: 4px; }
.rv-chs { display: grid; gap: 4px; margin-top: 6px; }
.rv-chs label { display: grid; grid-template-columns: 22px 1fr; gap: 4px; align-items: center; font-size: 13px; }
.rv-pair { display: grid; grid-template-columns: 1fr 1fr; border: 1px solid var(--line); border-radius: 12px; overflow: hidden; margin-bottom: 12px; background: #fff; }
.rv-pair > div { padding: 12px 14px; min-width: 0; }
.rv-orig { background: #faf6ee; border-right: 1px solid var(--line); font-family: var(--serif); font-size: 14px; }
.rv-orig h4, .rv-new h4 { margin: 0 0 6px; font-family: var(--ui); font-size: 12.5px; color: var(--ink2); }
.rv-new { font-family: var(--serif); font-size: 14.5px; }
.rv-orig ol, .rv-new ol { list-style: none; margin: 6px 0 0; padding: 0; display: grid; gap: 3px; }
.rv-orig li.ans, .rv-new li.right { background: var(--ok-soft); border-radius: 6px; }
.rv-new li small { display: block; font-family: var(--ui); color: var(--ink2); font-size: 12px; }
.rv-new q { color: var(--blue); }
.rv-new q.miss { color: var(--warn); text-decoration: underline wavy; }
.rv-pair > .rv-foot { grid-column: 1 / -1; display: flex; gap: 6px; align-items: center; flex-wrap: wrap; padding: 8px 14px; border-top: 1px solid var(--line2); background: #fffdf9; font-family: var(--ui); }
.rv-foot .sp { flex: 1; }
.rv-ok { display: inline-flex; gap: 5px; align-items: center; font-weight: 700; font-size: 13px; }
.rv-pair.done { border-color: var(--ok); box-shadow: 0 0 0 1px var(--ok) inset; }
.rv-box { border: 1px solid #cfc5b3; padding: 8px 10px; margin: 6px 0; font-size: 13.5px; }
@media (max-width: 1100px) { .rv-grid, .rv-pair { grid-template-columns: 1fr; } }
`);

  // ---------- 규칙 파서 (분석실에서도 쓴다) ----------
  const circledNum = (s) => { const t = String(s == null ? '' : s).trim(); const i = C.indexOf(t.charAt(0)); if (i >= 0) return i + 1; const m = t.match(/[1-5]/); return m ? Number(m[0]) : 0; };
  const BOOGI_RE = /<\s*보\s*기\s*>|\[\s*보\s*기\s*\]|〈\s*보\s*기\s*〉/;
  function ruleParse(text) {
    const src = String(text || '').replace(/\r/g, '');
    const lines = src.split('\n');
    const ansStart = lines.findIndex((l) => /^\s*[\[【<(]?\s*(정답\s*(과|및)?\s*해설|정답표|빠른\s*정답|정답)\s*[\]】>)]?\s*:?\s*$/.test(l));
    const body = ansStart >= 0 ? lines.slice(0, ansStart) : lines;
    const answers = {};
    if (ansStart >= 0) {
      const t = lines.slice(ansStart).join('\n');
      for (const m of t.matchAll(/(\d{1,2})\s*[.)번:]\s*([①②③④⑤]|[1-5](?!\d))/g)) { const n = Number(m[1]); if (!answers[n]) answers[n] = circledNum(m[2]); }
    }
    const groups = [], questions = [];
    let g = null, q = null, lastNum = 0;
    const newGroup = (guide, from, to) => { g = { id: 'g' + (groups.length + 1), guide: guide || '', from: from || 0, to: to || 0, lines: [] }; groups.push(g); return g; };
    for (const raw of body) {
      const line = raw.trim();
      const gm = line.match(/^\[\s*(\d{1,2})\s*[~∼～\-]\s*(\d{1,2})\s*\]\s*(.*)$/);
      if (gm) { newGroup(line, Number(gm[1]), Number(gm[2])); q = null; continue; }
      const qm = line.match(/^(\d{1,2})\s*[.．]\s*(.+)$/);
      if (qm) {
        const n = Number(qm[1]);
        const inRange = g && g.from && n >= g.from && n <= g.to;
        if (n === lastNum + 1 || inRange || (!questions.length && n <= 45)) {
          if (!g) newGroup('', 0, 0);
          q = { number: n, stem: qm[2].trim(), boogi: [], choices: [], inBoogi: false, groupId: g.id };
          questions.push(q); lastNum = n; continue;
        }
      }
      if (q) {
        if (BOOGI_RE.test(line)) {
          q.inBoogi = true;
          const rest = line.replace(/.*(<\s*보\s*기\s*>|\[\s*보\s*기\s*\]|〈\s*보\s*기\s*〉)/, '').trim();
          if (rest) q.boogi.push(rest);
          continue;
        }
        if (/[①②③④⑤]/.test(line)) {
          line.split(/(?=[①②③④⑤])/).forEach((s) => {
            const t = s.trim();
            if (!t) return;
            if (C.includes(t.charAt(0))) q.choices.push(t.slice(1).trim());
            else if (q.choices.length) q.choices[q.choices.length - 1] += ' ' + t;
            else if (q.inBoogi) q.boogi.push(t);
            else q.stem += ' ' + t;
          });
          q.inBoogi = false;
          continue;
        }
        if (!line) continue;
        if (q.choices.length >= 5) { q = null; if (!g) newGroup('', 0, 0); g.lines.push(raw); continue; }
        if (q.choices.length) q.choices[q.choices.length - 1] += ' ' + line;
        else if (q.inBoogi) q.boogi.push(line);
        else q.stem += ' ' + line;
        continue;
      }
      if (!g) newGroup('', 0, 0);
      g.lines.push(raw);
    }
    const outGroups = groups.map((x) => ({ id: x.id, guide: x.guide, passage: x.lines.join('\n').replace(/\n{3,}/g, '\n\n').trim() }))
      .filter((x) => x.passage || x.guide || questions.some((qq) => qq.groupId === x.id));
    const outQs = questions.map((x) => ({
      number: x.number, stem: x.stem.trim(), boogi: x.boogi.join('\n').trim(),
      choices: [0, 1, 2, 3, 4].map((i) => (x.choices[i] || '').trim()), answer: answers[x.number] || 0, groupId: x.groupId,
    }));
    return { groups: outGroups, questions: outQs };
  }
  // 문항 형식 추정 (분석실 공용)
  function formatOf(q) {
    const s = q.stem || '';
    if (!q.choices || q.choices.filter(Boolean).length < 3) return '서술형';
    if (/모두\s*고른|있는\s*대로/.test(s) || /^[ㄱㄴㄷㄹ]\s*[,·]/.test((q.choices[0] || '').trim())) return '복합 선택';
    if (q.boogi || /보\s*기/.test(s)) return '보기 연계';
    return '5지선다';
  }
  JK.examParser = { ruleParse, formatOf, circledNum };

  // ---------- 상태 ----------
  const TYPES = [
    { id: 'variant', name: '변형', desc: '원본 문항 수를 지키며 새 문항으로 바꿉니다.', ai: true },
    { id: 'ox', name: 'OX로 바꾸기', desc: '선지마다 O/X 진술로 바꿉니다.', ai: false },
    { id: 'blank', name: '빈칸 학습지', desc: '지문·선지의 핵심어를 빈칸으로 만듭니다.', ai: false },
    { id: 'explain', name: '해설 달기', desc: '원본 문항에 정답·선지별 해설·근거를 답니다.', ai: true },
    { id: 'reformat', name: '틀 바꾸기', desc: '내용은 그대로 두고 진국어 시험지 형식으로 정리합니다.', ai: false },
  ];
  const DEGREES = [
    { id: 1, name: '선지만', desc: '발문·<보기>는 두고 선택지 5개를 새로 씁니다.' },
    { id: 2, name: '선지 + 보기 일부', desc: '<보기>의 사례·표현 일부를 바꾸고 선택지를 새로 씁니다.' },
    { id: 3, name: '보기까지 크게', desc: '<보기>를 새 사례·관점으로 바꾸고 발문 표현과 선택지를 새로 씁니다.' },
  ];
  const DIFFS = [['SOURCE', '원문 유지'], ['MEDIUM', '중'], ['HIGHEST', '최상']];
  const R = { doc: null, queue: [], busy: false, progress: [], tab: 'input', setIdx: 0, saveState: '', sheet: null };
  const saver = JK.autosaver(() => R.doc, (s) => { R.saveState = s; const el = document.querySelector('#rvSave'); if (el) el.textContent = s; });

  function newDoc() {
    return {
      id: JK.ui.uid('rv'), kind: 'review', title: '', source: '', genre: 'READING', groups: [], questions: [], confirmed: false,
      job: { type: 'variant', degree: 1, difficulty: 'SOURCE', sets: 1, fileMode: 'combined', extra: '' }, sets: [], itemCount: 0,
      createdAt: new Date().toISOString(),
    };
  }
  function countItems(d) { return (d.sets || []).reduce((n, s) => n + s.entries.length, 0) || d.questions.length; }
  function touch() { R.doc.itemCount = countItems(R.doc); saver.touch(); }
  const groupOf = (d, id) => d.groups.find((g) => g.id === id) || d.groups[0] || { id: 'g1', guide: '', passage: '' };
  const passageAll = (d) => d.groups.map((g) => ((g.guide ? g.guide + '\n' : '') + g.passage).trim()).filter(Boolean).join('\n\n');
  const genreOfGroup = (g) => (JK.examParser && JK.examParser.guessGenre ? JK.examParser.guessGenre(g) : JK.engine.detectGenre(g.passage || '').genre);
  const typeName = (id) => (TYPES.find((t) => t.id === id) || {}).name || id;

  // ---------- AI 프롬프트 (진국어연구소 작성) ----------
  const SYS_PARSE = [
    '당신은 진국어연구소의 시험지 구조 분석가입니다. 국어 시험지·모의고사 원문을 지문 묶음과 문항으로 나눕니다.',
    '규칙: 글자를 고치지 않습니다. 지문은 원문 그대로, 문항의 발문·<보기>·선택지도 원문 그대로 옮깁니다. 선택지의 ①~⑤ 기호는 뺍니다.',
    '정답이 문서에 있으면 answer 에 1~5 숫자로, 없으면 0 으로 씁니다.',
    '출력 JSON: {"groups":[{"guide":"[1~3] 다음 글을 읽고 물음에 답하시오.","passage":"지문 원문","questionNumbers":[1,2,3]}],"questions":[{"number":1,"stem":"발문","boogi":"<보기> 내용, 없으면 빈 문자열","choices":["선택지 5개"],"answer":0}]}',
  ].join('\n');
  const DIFF_RULE = {
    SOURCE: '난도는 원본 문항과 같게 유지합니다.',
    MEDIUM: '난도는 고등 기본(중)으로 맞춥니다. 재진술을 섞되 한두 곳의 근거로 판단할 수 있게 합니다.',
    HIGHEST: '난도는 최상(수능 고난도)으로 올립니다. 두 단계 추론과 매력적 오답을 쓰되 정답은 원문으로 확정되게 합니다.',
  };
  const DEG_RULE = {
    1: '변형 정도 1(선지만): 발문과 <보기>는 원본 그대로 둡니다. 같은 평가 요소를 묻는 선택지 5개를 새로 씁니다. 원본 선택지 문장을 그대로 베끼지 않습니다.',
    2: '변형 정도 2(선지 + 보기 일부): 발문은 원본과 같은 형식을 유지하고, <보기>가 있으면 사례·표현·조건 중 일부를 바꿉니다. 선택지 5개는 새로 씁니다.',
    3: '변형 정도 3(보기까지 크게): 평가 요소는 지키되 <보기>를 새 사례나 다른 관점으로 바꾸고, 발문 표현을 조정하며, 선택지 5개를 새로 씁니다.',
  };
  const SYS_COMMON = [
    '당신은 진국어연구소의 기출 변형 연구원입니다. 학교 시험과 수능 국어의 문항 형식을 정확히 압니다.',
    '공통 규칙:',
    '- 출력은 지정한 JSON 하나뿐입니다.',
    '- 원문에 없는 사실을 만들지 않습니다. 정답은 하나이며 원문만으로 확정되어야 합니다.',
    '- 모든 선택지·진술에 evidence 를 답니다. evidence 는 지문에서 글자 그대로 복사한 6~60자 구절입니다(<보기>에 근거하면 <보기> 구절).',
    '- 해설은 "~이다/~한다"로 끝냅니다.',
  ].join('\n');

  function qText(q) {
    return q.number + '. ' + q.stem + (q.boogi ? '\n<보기>\n' + q.boogi : '') + '\n' + q.choices.map((c, i) => '  ' + C[i] + ' ' + c).join('\n') + (q.answer ? '\n  (원 정답 ' + C[q.answer - 1] + ')' : '');
  }
  const groupPayload = (g, qs) => '[지문' + (g.guide ? ' ' + g.guide : '') + ']\n' + (g.passage || '(지문 없음: 문항만 있음)') + '\n\n[원본 문항]\n' + qs.map(qText).join('\n\n');

  // 모의 AI 견본 (입력 원본을 그대로 활용)
  const snippet = (g) => { const s = (g.passage || '').split('\n').map((x) => x.trim()).find((x) => x.length >= 6) || ''; return s.slice(0, Math.min(24, s.length)); };
  const negStem = (s) => /않은|아닌|틀린|어긋|잘못/.test(s || '');
  function oxTruth(q, i) {
    if (!q.answer) return '';
    const isAns = q.answer === i + 1;
    return negStem(q.stem) ? (isAns ? 'X' : 'O') : (isAns ? 'O' : 'X');
  }
  function mockVariant(g, qs, setNo) {
    return {
      items: qs.map((q) => {
        const ans = q.answer || 1;
        const order = [0, 1, 2, 3, 4].map((i) => (i + setNo) % 5);
        const choices = order.map((oi) => ({ text: (q.choices[oi] || '선택지') + ' (변형' + setNo + ')', isCorrect: oi === ans - 1, analysis: '모의 판단 이유이다.', evidence: snippet(g) }));
        return { sourceNumber: q.number, stem: q.stem, boogi: q.boogi, choices, answer: choices.findIndex((c) => c.isCorrect) + 1, explanation: '모의 변형 해설이다.', keyPoint: '모의 평가 요소' };
      }),
    };
  }
  function mockOx(g, qs) {
    const items = [];
    qs.forEach((q) => q.choices.forEach((c, i) => { if (c) items.push({ sourceNumber: q.number, choiceNumber: i + 1, statement: c, answer: oxTruth(q, i) || 'O', explanation: '모의 판단이다.', evidence: snippet(g) }); }));
    return { items };
  }
  function mockExplain(g, qs) {
    return { items: qs.map((q) => ({ sourceNumber: q.number, answer: q.answer || 1, explanation: '모의 정답 해설이다.', keyPoint: '모의 평가 요소', choices: q.choices.map(() => ({ analysis: '모의 선지 해설이다.', evidence: snippet(g) })) })) };
  }

  // ---------- 변환 실행 ----------
  const mkEntry = (src, groupId, item) => ({ id: JK.ui.uid('e'), src, groupId, item, approved: false });
  function origMcq(q) {
    return {
      type: 'mcq', stem: q.stem, boogi: q.boogi,
      choices: q.choices.map((c, i) => ({ text: c, isCorrect: q.answer === i + 1, analysis: '', quote: '' })),
      answer: q.answer || 0, explanation: q.answer ? '' : '원 정답이 없어 정답을 확인해야 한다.', keyPoint: '', checks: [],
    };
  }
  async function transformGroup(d, g, qs, setNo, avoid) {
    const job = d.job;
    const label = (d.title || '기출') + ' · ' + typeName(job.type) + (job.type === 'variant' ? ' · ' + (setNo + 1) + '세트' : '');
    const ai = JK.ai.isOn();
    if (job.type === 'reformat') return qs.map((q) => mkEntry(q.number, g.id, origMcq(q)));
    if (job.type === 'ox' && !ai) {
      const out = [];
      qs.forEach((q) => q.choices.forEach((c, i) => {
        if (!c) return;
        const a = oxTruth(q, i);
        out.push(mkEntry(q.number, g.id, { type: 'ox', statement: c, answer: a || 'O', explanation: a ? (q.number + '번 ' + C[i] + ' 선지는 원 문항에서 ' + (a === 'O' ? '옳은' : '틀린') + ' 진술이다.') : '원 정답이 없어 O/X 판단을 확인해야 한다.', quote: '', checks: [] }));
      }));
      return out;
    }
    if (job.type === 'blank' && !ai) {
      const proj = { passage: g.passage || qs.map((q) => q.choices.join(' ')).join('\n'), genre: genreOfGroup(g), sections: [] };
      return JK.engine.practice(proj, JK.slot('07'), Math.max(5, qs.length * 3)).items.map((it) => mkEntry(0, g.id, it));
    }
    if (!ai) throw new Error('이 작업은 AI 연결이 필요합니다. 설정에서 공급자와 키를 넣어 주세요.');
    const payload = groupPayload(g, qs) + (job.extra ? '\n\n[선생님 추가 요청]\n' + job.extra : '') +
      (avoid && avoid.length ? '\n\n[앞 세트와 겹치지 않게]\n' + avoid.slice(0, 15).map((s) => '- ' + String(s).slice(0, 80)).join('\n') : '');
    if (job.type === 'variant') {
      const user = [DEG_RULE[job.degree] || DEG_RULE[1], DIFF_RULE[job.difficulty] || DIFF_RULE.SOURCE,
        '원본 문항마다 변형 문항 1개를 만들어 원본과 같은 수·같은 순서로 출력합니다. sourceNumber 에 원본 번호를 적습니다. 선택지는 정확히 5개이고, 정답 번호는 원본과 달라도 됩니다.',
        '출력 JSON: {"items":[{"sourceNumber":1,"stem":"발문","boogi":"<보기>, 없으면 빈 문자열","choices":[{"text":"선택지(번호 없이)","isCorrect":false,"analysis":"맞거나 틀린 이유","evidence":"지문 구절 그대로"}],"answer":3,"explanation":"정답 해설","keyPoint":"평가 요소"}]}',
        payload].join('\n\n');
      const r = await JK.ai.generateJson({ system: SYS_COMMON, user, meta: { purpose: 'review', label, mock: () => mockVariant(g, qs, setNo + 1) } });
      const raw = r.data || {};
      const srcs = (raw.items || []).map((x) => Number(x && x.sourceNumber) || 0);
      return JK.engine.normalize('mcq', raw).items.map((it, i) => mkEntry(srcs[i] || (qs[i] && qs[i].number) || 0, g.id, it));
    }
    if (job.type === 'ox') {
      const user = ['원본 문항의 선택지를 하나씩 지문에 대한 독립 진술로 바꿔 O/X 문항을 만듭니다. 선택지가 "윗글", "㉠" 같은 말에 기대면 그 대상을 진술 안에 풀어 씁니다. 판단은 지문만으로 확정되어야 합니다.',
        '출력 JSON: {"items":[{"sourceNumber":1,"choiceNumber":1,"statement":"진술","answer":"O","explanation":"판단 이유","evidence":"지문 구절 그대로"}]}', payload].join('\n\n');
      const r = await JK.ai.generateJson({ system: SYS_COMMON, user, meta: { purpose: 'review', label, mock: () => mockOx(g, qs) } });
      const raw = r.data || {};
      return JK.engine.normalize('ox', raw).items.map((it, i) => mkEntry(Number(((raw.items || [])[i] || {}).sourceNumber) || 0, g.id, it));
    }
    if (job.type === 'blank') {
      const n = Math.max(5, Math.min(20, qs.length * 3));
      const user = ['이 지문과 문항으로 복습용 빈칸 학습지를 만듭니다. 문항이 실제로 물은 핵심 개념·근거 문장을 우선합니다. 문항 ' + n + '개.',
        'question 은 서술을 요구하는 물음, modelAnswer 는 핵심어 1~2개 자리를 (   )로 비운 한두 문장, blanks 는 지문에 나오는 정답 낱말입니다.',
        '출력 JSON: {"items":[{"sourceNumber":1,"question":"물음","modelAnswer":"(   )가 들어간 문장","blanks":["정답"],"evidence":"지문 구절 그대로"}]}', payload].join('\n\n');
      const mock = () => {
        const proj = { passage: g.passage || '', genre: genreOfGroup(g), sections: [] };
        return { items: JK.engine.practice(proj, JK.slot('07'), n).items.map((it) => ({ question: it.question, modelAnswer: it.modelAnswer, blanks: it.blanks, evidence: it.quote })) };
      };
      const r = await JK.ai.generateJson({ system: SYS_COMMON, user, meta: { purpose: 'review', label, mock } });
      const raw = r.data || {};
      return JK.engine.normalize('blank', raw).items.map((it, i) => mkEntry(Number(((raw.items || [])[i] || {}).sourceNumber) || 0, g.id, it));
    }
    if (job.type === 'explain') {
      const user = ['원본 문항을 바꾸지 말고 직접 풀어서 정답과 해설을 답니다. 원 정답이 적혀 있으면 그것과 비교하고, 다르다고 판단되면 explanation 첫머리에 "[정답 확인 필요]"를 씁니다.',
        'choices 는 원본 선택지 순서대로 5개이며 각 선택지가 맞거나 틀린 이유와 근거를 씁니다.',
        '출력 JSON: {"items":[{"sourceNumber":1,"answer":3,"explanation":"정답 해설","keyPoint":"평가 요소","choices":[{"analysis":"이유","evidence":"지문 구절 그대로"}]}]}', payload].join('\n\n');
      const r = await JK.ai.generateJson({ system: SYS_COMMON, user, meta: { purpose: 'review', label, mock: () => mockExplain(g, qs) } });
      const out = [];
      ((r.data || {}).items || []).forEach((x, k) => {
        const q = qs.find((qq) => qq.number === Number(x.sourceNumber)) || qs[k];
        if (!q) return;
        const aiAns = circledNum(x.answer);
        const ans = q.answer || aiAns;
        const raw = { items: [{ stem: q.stem, boogi: q.boogi, answer: ans, explanation: x.explanation, keyPoint: x.keyPoint,
          choices: q.choices.map((c, i) => ({ text: c, isCorrect: ans === i + 1, analysis: ((x.choices || [])[i] || {}).analysis || '', evidence: ((x.choices || [])[i] || {}).evidence || '' })) }] };
        const it = JK.engine.normalize('mcq', raw).items[0];
        if (q.answer && aiAns && aiAns !== q.answer) it.explanation = '[정답 확인 필요 · AI 풀이 ' + C[aiAns - 1] + '] ' + it.explanation;
        out.push(mkEntry(q.number, g.id, it));
      });
      return out;
    }
    return [];
  }

  function validateSet(d, set) {
    const proj = { title: d.title, passage: passageAll(d), genre: d.genre, sections: [{ id: 's', items: set.entries.map((e) => e.item) }] };
    JK.engine.validateProject(proj);
  }
  async function runJob() {
    const d = R.doc;
    if (R.busy) return;
    if (!d.questions.length) { toast('먼저 구조를 파악하고 확정해 주세요.'); return; }
    const sets = d.job.type === 'variant' ? Math.max(1, Math.min(10, d.job.sets)) : 1;
    R.busy = true; R.progress = [];
    for (let s = 0; s < sets; s++) d.groups.forEach((g, gi) => R.progress.push({ id: s + '-' + g.id, name: (sets > 1 ? (s + 1) + '세트 · ' : '') + (g.guide || '지문 ' + (gi + 1)), state: 'wait' }));
    d.sets = [];
    render();
    for (let s = 0; s < sets; s++) {
      const set = { n: s + 1, entries: [] };
      d.sets.push(set);
      const avoid = s ? d.sets.slice(0, s).flatMap((x) => x.entries.map((e) => JK.engine.signature(e.item))) : [];
      for (const g of d.groups) {
        const pg = R.progress.find((p) => p.id === s + '-' + g.id);
        const qs = d.questions.filter((q) => q.groupId === g.id);
        if (!qs.length) { pg.state = 'skip'; pg.msg = '문항 없음'; renderProgress(); continue; }
        pg.state = 'run'; renderProgress();
        try {
          const es = await transformGroup(d, g, qs, s, avoid);
          set.entries.push(...es);
          pg.state = 'done'; pg.msg = es.length + '문항' + (d.job.type === 'variant' && es.length !== qs.length ? ' (원본 ' + qs.length + ')' : '');
        } catch (e) { pg.state = 'fail'; pg.msg = e.message; }
        renderProgress();
      }
      validateSet(d, set);
    }
    R.busy = false; R.setIdx = 0;
    touch();
    R.tab = d.sets.some((s) => s.entries.length) ? 'review' : 'input';
    render();
    toast(R.tab === 'review' ? '작업을 마쳤습니다. 문항을 검토하고 확정해 주세요.' : '만들어진 문항이 없습니다. 진행 표시의 이유를 확인해 주세요.');
  }
  async function regenEntry(entryId) {
    const d = R.doc, set = d.sets[R.setIdx];
    const idx = set.entries.findIndex((e) => e.id === entryId);
    const e = set.entries[idx];
    if (!e) return;
    if (!JK.ai.isOn()) { toast('다시 만들기는 AI 연결 후 쓸 수 있습니다.'); return; }
    const q = d.questions.find((x) => x.number === e.src);
    if (!q) { toast('원본 문항을 찾지 못해 다시 만들 수 없습니다.'); return; }
    toast(q.number + '번을 다시 만드는 중입니다…');
    try {
      const avoid = set.entries.filter((x) => x.src === e.src).map((x) => JK.engine.signature(x.item));
      const es = await transformGroup(d, groupOf(d, q.groupId), [q], R.setIdx + 1, avoid);
      if (!es.length) throw new Error('새 문항을 받지 못했습니다.');
      if (d.job.type === 'ox') {
        const first = set.entries.findIndex((x) => x.src === e.src);
        set.entries = set.entries.filter((x) => x.src !== e.src);
        set.entries.splice(Math.max(0, first), 0, ...es);
      } else set.entries[idx] = es[0];
      validateSet(d, set); touch(); render(); toast(q.number + '번을 바꿨습니다.');
    } catch (err) { toast('실패: ' + err.message); }
  }

  // ---------- 화면 ----------
  let main = null, ctx = null;
  function render(force) {
    if (!main) return;
    // 다른 메뉴로 옮긴 뒤 백그라운드 작업이 화면을 덮어쓰지 않게 한다
    if (!force && !main.querySelector(':scope > .rv-root')) return;
    const d = R.doc;
    const root = document.createElement('div');
    root.className = 'rv-root';
    root.innerHTML = '<div class="page-head"><div><h1>기출실</h1><p>기출·모의고사 원문의 구조를 파악해 변형·OX·빈칸 학습지·해설 달기·틀 바꾸기를 하고, 문항별로 검토해 확정한 것만 내보냅니다.</p></div>' +
      '<div class="head-actions"><span class="save-state" id="rvSave">' + esc(R.saveState) + '</span><button class="btn" data-a="new">새 기출 문서</button></div></div>' +
      '<div class="tabs" style="margin-bottom:14px">' + [['input', '1 원문·작업'], ['structure', '2 구조 확인 (' + d.questions.length + '문항)'], ['review', '3 검토 (' + countApproved(d) + '/' + d.sets.reduce((n, s) => n + s.entries.length, 0) + ')'], ['sheet', '4 내보내기']]
        .map((t) => '<button type="button" data-a="tab" data-v="' + t[0] + '" class="' + (R.tab === t[0] ? 'on' : '') + '">' + t[1] + '</button>').join('') + '</div>' +
      '<div id="rvBody"></div>';
    main.innerHTML = '';
    main.appendChild(root);
    root.addEventListener('click', onClick);
    root.addEventListener('input', onInput);
    root.addEventListener('change', onChange);
    const body = root.querySelector('#rvBody');
    body.innerHTML = R.tab === 'input' ? inputHtml() : R.tab === 'structure' ? structureHtml() : R.tab === 'review' ? reviewHtml() : sheetHtml();
  }
  const countApproved = (d) => d.sets.reduce((n, s) => n + s.entries.filter((e) => e.approved).length, 0);
  function renderProgress() { const el = document.querySelector('#rvProg'); if (el) el.innerHTML = JK.ui.progressHtml(R.progress); }

  function inputHtml() {
    const d = R.doc;
    const ai = JK.ai.isOn();
    return '<div class="rv-grid"><section>' +
      '<div class="card"><h2><span class="step">1</span>기출 원문</h2>' +
      '<input type="text" data-f="title" placeholder="제목 (예: 2026 고2 9월 학평 독서)" value="' + esc(d.title) + '">' +
      '<div class="row" style="margin:8px 0"><button class="btn" data-a="pick">파일 불러오기</button><button class="btn" data-a="pickQueue">대기열에 여러 파일 추가</button></div>' +
      '<textarea class="rv-src" data-f="source" placeholder="지문과 문항을 함께 붙여 넣으세요.&#10;&#10;예)&#10;[1~3] 다음 글을 읽고 물음에 답하시오.&#10;(지문)&#10;1. 윗글의 내용과 일치하지 않는 것은?&#10;① …  ② …&#10;&#10;정답이 있으면 맨 끝에 [정답] 줄 다음에 1. ③ 2. ① 처럼 두면 함께 읽습니다.">' + esc(d.source) + '</textarea>' +
      '<div class="row" style="margin-top:8px"><button class="btn primary" data-a="parse">' + (ai ? 'AI로 구조 파악' : '규칙으로 구조 파악') + '</button>' +
      (ai ? '<button class="btn" data-a="parseRule">규칙으로만</button>' : '') + '</div>' +
      '<p class="hint" style="margin-top:6px">HWP는 한글에서 HWPX·PDF로 저장해 넣어 주세요. PDF·이미지는 AI가 시험지 형식으로 글자를 읽습니다.</p></div>' +
      '<div class="card"><h2>대기열 (최대 20개 · 전자동)</h2>' +
      (R.queue.length ? '<div class="rv-queue">' + R.queue.map((f, i) => '<div class="rv-qrow"><span>' + esc(f.name) + '</span><span class="chip ' + ({ done: 'ok', fail: 'fail', run: 'blue' }[f.status] || '') + '">' + esc(f.msg || ({ wait: '대기', run: '처리 중', done: '완료', fail: '실패' })[f.status]) + '</span><button class="btn sm ghost" data-a="dq" data-i="' + i + '">빼기</button></div>').join('') + '</div>' +
        '<p class="hint" style="margin-top:8px">파일마다 원문 읽기 → 구조 파악 → 오른쪽 작업 설정으로 출제 → 보관함 저장까지 자동으로 합니다. 검토·확정은 보관함에서 각 문서를 열어 합니다.</p>' +
        '<div class="row" style="margin-top:8px"><button class="btn dark" data-a="runQueue"' + (R.busy ? ' disabled' : '') + '>대기열 전자동 실행</button><button class="btn ghost" data-a="clearQueue">비우기</button></div>'
        : '<p class="hint">여러 기출 파일을 한꺼번에 처리하려면 「대기열에 여러 파일 추가」를 누르세요.</p>') + '</div>' +
      '</section><section>' + jobHtml() + '</section></div>';
  }
  function jobHtml() {
    const d = R.doc, j = d.job, ai = JK.ai.isOn();
    const t = TYPES.find((x) => x.id === j.type) || TYPES[0];
    return '<div class="card"><h2><span class="step">2</span>작업 설정</h2>' +
      '<label class="fld">작업 종류</label><div class="seg">' + TYPES.map((x) => '<button type="button" data-a="type" data-v="' + x.id + '" class="' + (j.type === x.id ? 'on' : '') + '">' + esc(x.name) + '</button>').join('') + '</div>' +
      '<p class="hint" style="margin-top:6px">' + esc(t.desc) + (t.ai && !ai ? ' <b style="color:var(--warn)">AI 연결이 필요합니다.</b>' : (!ai && (j.type === 'ox' || j.type === 'blank') ? ' 지금은 연습 모드(규칙)로 만듭니다.' : '')) + '</p>' +
      (j.type === 'variant' ? '<label class="fld">변형 정도</label><div class="seg">' + DEGREES.map((x) => '<button type="button" data-a="degree" data-v="' + x.id + '" class="' + (j.degree === x.id ? 'on' : '') + '">' + x.id + ' · ' + esc(x.name) + '</button>').join('') + '</div>' +
        '<p class="hint" style="margin-top:4px">' + esc((DEGREES.find((x) => x.id === j.degree) || DEGREES[0]).desc) + '</p>' +
        '<div class="cond-grid"><div><label class="fld">난도</label><div class="seg">' + DIFFS.map((x) => '<button type="button" data-a="diff" data-v="' + x[0] + '" class="' + (j.difficulty === x[0] ? 'on' : '') + '">' + x[1] + '</button>').join('') + '</div></div>' +
        '<div><label class="fld">세트 수 (세트마다 원본 문항 수 유지)</label><span class="stepper"><button type="button" data-a="sets" data-v="-1" aria-label="세트 줄이기">−</button><span>' + j.sets + '세트</span><button type="button" data-a="sets" data-v="1" aria-label="세트 늘리기">+</button></span></div></div>' +
        '<label class="fld">세트 저장 방식</label><div class="seg">' + [['combined', '한 파일로 합치기'], ['separate', '세트별 파일']].map((x) => '<button type="button" data-a="fileMode" data-v="' + x[0] + '" class="' + (j.fileMode === x[0] ? 'on' : '') + '">' + x[1] + '</button>').join('') + '</div>' : '') +
      '<details class="more"' + (j.extra ? ' open' : '') + '><summary>추가 요청 (AI 작업에 반영)</summary><textarea data-f="extra" placeholder="예) 3번은 ㉠의 의미를 묻는 형식을 유지해 줘.">' + esc(j.extra) + '</textarea></details>' +
      '<div class="gen-bar" style="margin-top:12px"><div class="gen-sum">' + (d.confirmed ? '<span class="chip ok">구조 확정됨 · ' + d.questions.length + '문항</span>' : '<span class="chip warn">구조 미확정 (2 구조 확인 탭)</span>') + '</div>' +
      '<button class="btn primary" data-a="run"' + (R.busy || !d.confirmed ? ' disabled' : '') + '>' + (R.busy ? '만드는 중…' : '작업 실행') + '</button></div>' +
      '<div id="rvProg">' + JK.ui.progressHtml(R.progress) + '</div></div>';
  }
  function structureHtml() {
    const d = R.doc;
    if (!d.groups.length && !d.questions.length) return '<div class="empty"><b>아직 구조를 파악하지 않았습니다</b>1단계에서 원문을 넣고 「구조 파악」을 눌러 주세요.</div>';
    const gOpts = (sel) => d.groups.map((g, gi) => '<option value="' + g.id + '"' + (g.id === sel ? ' selected' : '') + '>' + esc(g.guide || ('지문 ' + (gi + 1))) + '</option>').join('');
    let h = '<div class="sumbar"><span class="chip">지문 ' + d.groups.length + '</span><span class="chip">문항 ' + d.questions.length + '</span><span class="chip">원 정답 ' + d.questions.filter((q) => q.answer).length + '</span>' +
      (d.confirmed ? '<span class="chip ok">확정됨</span>' : '<span class="chip warn">확인 후 확정해 주세요</span>') +
      '<span style="flex:1"></span><button class="btn sm" data-a="addG">지문 추가</button><button class="btn sm" data-a="addQ">문항 추가</button><button class="btn sm primary" data-a="confirm">구조 확정</button></div>';
    h += '<div class="rv-grid"><section>';
    d.groups.forEach((g, gi) => {
      h += '<div class="rv-grp"><div class="row" style="margin-bottom:6px"><b>지문 ' + (gi + 1) + '</b><input type="text" data-g="' + g.id + '" data-gf="guide" placeholder="[1~3] 안내" value="' + esc(g.guide) + '" style="flex:1"></div>' +
        '<textarea rows="8" data-g="' + g.id + '" data-gf="passage">' + esc(g.passage) + '</textarea><p class="hint">추정 영역: ' + esc(JK.genre(genreOfGroup(g)).name) + ' · 문항 ' + d.questions.filter((q) => q.groupId === g.id).length + '개</p></div>';
    });
    h += '</section><section>';
    d.questions.forEach((q, qi) => {
      h += '<div class="rv-q"><div class="rv-qh"><b>' + q.number + '</b><input type="text" data-q="' + qi + '" data-qf="number" value="' + q.number + '" style="width:56px" aria-label="문항 번호">' +
        '<select data-q="' + qi + '" data-qf="groupId" style="width:auto" aria-label="지문">' + gOpts(q.groupId) + '</select>' +
        '<label class="hint">원 정답 <select data-q="' + qi + '" data-qf="answer" style="width:auto"><option value="0">모름</option>' + [1, 2, 3, 4, 5].map((n) => '<option value="' + n + '"' + (q.answer === n ? ' selected' : '') + '>' + C[n - 1] + '</option>').join('') + '</select></label>' +
        '<span class="chip">' + esc(formatOf(q)) + '</span><span style="flex:1"></span><button class="btn sm danger" data-a="delQ" data-i="' + qi + '">삭제</button></div>' +
        '<textarea rows="2" data-q="' + qi + '" data-qf="stem" placeholder="발문">' + esc(q.stem) + '</textarea>' +
        '<textarea rows="2" data-q="' + qi + '" data-qf="boogi" placeholder="<보기> (없으면 비움)">' + esc(q.boogi) + '</textarea>' +
        '<div class="rv-chs">' + q.choices.map((c, i) => '<label><span>' + C[i] + '</span><input type="text" data-q="' + qi + '" data-qf="c' + i + '" value="' + esc(c) + '"></label>').join('') + '</div></div>';
    });
    return h + '</section></div>';
  }
  const quoteHtml = (ev, src, extra) => (ev ? ' <q class="' + (JK.engine.evidenceFound(ev, src, extra) ? '' : 'miss') + '">' + esc(ev) + '</q>' : '');
  function newItemHtml(it, src) {
    if (it.type === 'mcq') {
      return '<p><b>' + esc(it.stem) + '</b></p>' + (it.boogi ? '<div class="rv-box">' + esc(it.boogi).replace(/\n/g, '<br>') + '</div>' : '') +
        '<ol>' + it.choices.map((c, i) => '<li class="' + (c.isCorrect ? 'right' : '') + '">' + C[i] + ' ' + esc(c.text) + (c.analysis || c.quote ? '<small>' + esc(c.analysis) + quoteHtml(c.quote, src, it.boogi) + '</small>' : '') + '</li>').join('') + '</ol>' +
        (it.explanation || it.answer ? '<div class="expl"><b>정답 ' + (C[it.answer - 1] || '?') + '</b> ' + esc(it.explanation) + '</div>' : '');
    }
    if (it.type === 'ox') return '<p>' + esc(it.statement) + ' <span class="chip ' + (it.answer === 'O' ? 'ok' : 'fail') + '">' + it.answer + '</span></p><div class="expl">' + esc(it.explanation) + quoteHtml(it.quote, src) + '</div>';
    if (it.type === 'blank') return '<p><b>' + esc(it.question) + '</b></p><p>▷ ' + esc(it.modelAnswer) + '</p><div class="expl"><b>정답</b> ' + esc(it.blanks.join(', ')) + quoteHtml(it.quote, src) + '</div>';
    return '<pre>' + esc(JSON.stringify(it)) + '</pre>';
  }
  function origHtml(q) {
    if (!q) return '<p class="hint">원본 문항 대응 없음 (지문에서 직접 만든 문항)</p>';
    return '<h4>원본 ' + q.number + '번</h4><p>' + esc(q.stem) + '</p>' + (q.boogi ? '<div class="rv-box">' + esc(q.boogi).replace(/\n/g, '<br>') + '</div>' : '') +
      '<ol>' + q.choices.map((c, i) => '<li class="' + (q.answer === i + 1 ? 'ans' : '') + '">' + C[i] + ' ' + esc(c) + '</li>').join('') + '</ol>';
  }
  function reviewHtml() {
    const d = R.doc;
    if (!d.sets.length) return '<div class="empty"><b>아직 결과가 없습니다</b>구조를 확정하고 작업을 실행해 주세요.</div>';
    const set = d.sets[R.setIdx] || d.sets[0];
    const src = passageAll(d);
    const tot = set.entries.length, ok = set.entries.filter((e) => e.approved).length;
    const lv = { ok: 0, warn: 0, fail: 0 };
    set.entries.forEach((e) => { lv[JK.engine.levelOf(e.item)]++; });
    let h = '<div class="sumbar">' + (d.sets.length > 1 ? '<div class="seg">' + d.sets.map((s, i) => '<button type="button" data-a="set" data-v="' + i + '" class="' + (i === R.setIdx ? 'on' : '') + '">' + s.n + '세트</button>').join('') + '</div>' : '') +
      '<span class="chip violet">' + esc(typeName(d.job.type)) + '</span><span class="chip">' + tot + '문항</span><span class="chip blue">확정 ' + ok + '</span><span class="chip ok">통과 ' + lv.ok + '</span><span class="chip warn">주의 ' + lv.warn + '</span><span class="chip fail">실패 ' + lv.fail + '</span>' +
      '<span style="flex:1"></span><button class="btn sm" data-a="approveAll">' + (ok === tot && tot ? '이 세트 확정 풀기' : '이 세트 모두 확정') + '</button></div>';
    set.entries.forEach((e, i) => {
      const q = d.questions.find((x) => x.number === e.src);
      const showOrig = d.job.type !== 'ox' || i === 0 || set.entries[i - 1].src !== e.src;
      h += '<div class="rv-pair' + (e.approved ? ' done' : '') + '"><div class="rv-orig">' + (showOrig ? origHtml(q) : '<p class="hint">↑ 같은 원본 문항</p>') + '</div>' +
        '<div class="rv-new"><h4>' + (i + 1) + '. ' + esc(typeName(d.job.type)) + ' 결과</h4>' + newItemHtml(e.item, src) + '</div>' +
        '<div class="rv-foot"><label class="rv-ok"><input type="checkbox" data-a="approve" data-id="' + e.id + '"' + (e.approved ? ' checked' : '') + '>확정</label>' +
        (e.item.checks || []).map((c) => '<span class="chip ' + c.level + '" title="' + esc(c.msg) + '">' + esc(c.msg.length > 36 ? c.msg.slice(0, 36) + '…' : c.msg) + '</span>').join('') +
        '<span class="sp"></span><button class="btn sm" data-a="edit" data-id="' + e.id + '">수정</button>' +
        (JK.ai.isOn() && e.src && d.job.type !== 'reformat' ? '<button class="btn sm" data-a="regen" data-id="' + e.id + '">이 문항만 다시 만들기</button>' : '') +
        '<button class="btn sm danger" data-a="delE" data-id="' + e.id + '">삭제</button></div></div>';
    });
    return h;
  }

  // ---------- 내보내기 ----------
  function sheetOpts() {
    if (!R.sheet) R.sheet = Object.assign({ answers: 'below', endnote: true, quick: false, titles: true, passage: true }, (ctx && ctx.settings.sheet) || {});
    return R.sheet;
  }
  function setProject(d, set) {
    const items = set.entries.filter((e) => e.approved).map((e) => e.item);
    return {
      title: (d.title || '기출') + (d.sets.length > 1 ? ' · ' + set.n + '세트' : '') + ' (' + typeName(d.job.type) + ')', passage: passageAll(d), genre: d.genre,
      sections: items.length ? [{ id: 'rv' + set.n, slot: 'R', type: items[0].type, title: '기출 ' + typeName(d.job.type), recipe: 'JK-REV-' + d.job.type.toUpperCase() + (d.job.type === 'variant' ? '-D' + d.job.degree : ''), items }] : [],
    };
  }
  function sheetHtml() {
    const d = R.doc, o = sheetOpts();
    if (!d.sets.length) return '<div class="empty"><b>내보낼 결과가 없습니다</b>작업을 실행한 뒤 문항을 확정해 주세요.</div>';
    const appr = countApproved(d);
    const design = ctx.settings.design;
    let h = '<div class="toolbar" style="margin-bottom:12px"><select data-o="answers" style="width:auto" aria-label="정답 위치">' +
      [['below', '정답: 문항 바로 아래'], ['end', '정답: 뒤에 모아서'], ['none', '정답: 본문에 없음']].map((x) => '<option value="' + x[0] + '"' + (o.answers === x[0] ? ' selected' : '') + '>' + x[1] + '</option>').join('') + '</select>' +
      '<label><input type="checkbox" data-o="endnote"' + (o.endnote ? ' checked' : '') + '>미주</label><label><input type="checkbox" data-o="quick"' + (o.quick ? ' checked' : '') + '>빠른 정답</label>' +
      '<label><input type="checkbox" data-o="passage"' + (o.passage ? ' checked' : '') + '>지문 포함</label>' +
      (d.sets.length > 1 ? '<span class="chip">' + (d.job.fileMode === 'separate' ? '세트별 파일' : '한 파일로 합치기') + '</span>' : '') +
      '<button class="btn sm dark" data-a="print"' + (appr ? '' : ' disabled') + '>인쇄·PDF</button><button class="btn sm" data-a="hwpx"' + (appr ? '' : ' disabled') + '>HWPX</button><button class="btn sm" data-a="json">JSON</button></div>';
    if (!appr) return h + '<div class="empty"><b>확정한 문항이 없습니다</b>검토 탭에서 확정한 문항만 내보냅니다.<br><br><button class="btn sm" data-a="approveEvery">전체 문항 확정하기</button></div>';
    h += '<p class="hint" style="margin-bottom:8px">확정한 ' + appr + '문항만 들어갑니다.</p><div class="sheet-wrap"><div style="zoom:.8">' + d.sets.map((s) => { const p = setProject(d, s); return p.sections.length ? JK.sheet.toHtml(JK.sheet.layout(p, o, design), design) : ''; }).join('<div style="height:18px"></div>') + '</div></div>';
    return h;
  }
  async function doHwpx() {
    const d = R.doc, o = sheetOpts(), design = ctx.settings.design;
    const projs = d.sets.map((s) => setProject(d, s)).filter((p) => p.sections.length);
    try {
      if (d.sets.length > 1 && d.job.fileMode === 'separate') {
        for (const p of projs) { await JK.exporter.hwpx({ title: p.title, paper: design.paper, cols: design.cols, blocks: JK.sheet.toHwp(JK.sheet.layout(p, o, design)) }, p.title); await JK.ui.sleep(400); }
        toast('세트별 HWPX ' + projs.length + '개를 내려받았습니다.');
      } else {
        let blocks = [];
        projs.forEach((p, i) => { const b = JK.sheet.toHwp(JK.sheet.layout(p, o, design)); if (i && b.length) b[0].pageBreak = true; blocks = blocks.concat(b); });
        await JK.exporter.hwpx({ title: d.title || '기출 변형', paper: design.paper, cols: design.cols, blocks }, (d.title || '기출') + ' 기출실');
        toast('HWPX를 내려받았습니다.' + (o.endnote ? ' 정답·해설은 미주에도 들어 있습니다.' : ''));
      }
    } catch (e) { toast('실패: ' + e.message); }
  }

  // ---------- 편집 창 ----------
  function openEdit(id) {
    const e = R.doc.sets[R.setIdx].entries.find((x) => x.id === id);
    if (!e) return;
    const it = e.item;
    const ta = (k, label, v, rows) => '<label class="fld">' + label + '</label><textarea data-e="' + k + '" rows="' + (rows || 2) + '">' + esc(v) + '</textarea>';
    let f = '<h2>문항 수정</h2><p class="hint">저장하면 구조와 근거를 다시 검사합니다.</p>';
    if (it.type === 'mcq') {
      f += ta('stem', '발문', it.stem) + ta('boogi', '<보기> (없으면 비움)', it.boogi, 3) + '<label class="fld">선지 (동그라미가 정답)</label>' +
        it.choices.map((c, i) => '<div class="ch-row"><input type="radio" name="rvAns" value="' + i + '"' + (c.isCorrect ? ' checked' : '') + ' aria-label="' + (i + 1) + '번 정답"><textarea data-c="' + i + '" rows="2">' + esc(c.text) + '</textarea>' +
          '<div class="sub"><input type="text" data-ca="' + i + '" placeholder="판단 이유" value="' + esc(c.analysis) + '"><input type="text" data-cq="' + i + '" placeholder="근거(원문 그대로)" value="' + esc(c.quote) + '"></div></div>').join('') + ta('explanation', '해설', it.explanation, 3);
    } else if (it.type === 'ox') {
      f += ta('statement', '진술', it.statement) + '<div class="row"><label><input type="radio" name="rvOx" value="O"' + (it.answer === 'O' ? ' checked' : '') + '> O</label><label><input type="radio" name="rvOx" value="X"' + (it.answer === 'X' ? ' checked' : '') + '> X</label></div>' + ta('explanation', '해설', it.explanation) + ta('quote', '근거(원문 그대로)', it.quote);
    } else if (it.type === 'blank') {
      f += ta('question', '물음', it.question) + ta('modelAnswer', '빈칸 문장', it.modelAnswer, 3) + ta('blanks', '정답(쉼표 구분)', it.blanks.join(', '), 1) + ta('quote', '근거(원문 그대로)', it.quote);
    }
    f += '<div class="modal-foot"><button class="btn" data-m="close">취소</button><button class="btn primary" data-m="save">저장</button></div>';
    const box = JK.ui.openModal(f);
    box.addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-m]');
      if (!b) return;
      if (b.dataset.m === 'close') { JK.ui.closeModal(); return; }
      const v = (k) => { const el = box.querySelector('[data-e="' + k + '"]'); return el ? el.value.trim() : ''; };
      if (it.type === 'mcq') {
        const sel = box.querySelector('input[name=rvAns]:checked');
        it.stem = v('stem'); it.boogi = v('boogi'); it.explanation = v('explanation');
        it.choices = it.choices.map((c, i) => ({ text: box.querySelector('[data-c="' + i + '"]').value.trim(), analysis: box.querySelector('[data-ca="' + i + '"]').value.trim(), quote: box.querySelector('[data-cq="' + i + '"]').value.trim(), isCorrect: !!sel && Number(sel.value) === i }));
        it.answer = it.choices.findIndex((c) => c.isCorrect) + 1;
      } else if (it.type === 'ox') { const r = box.querySelector('input[name=rvOx]:checked'); it.statement = v('statement'); it.answer = r ? r.value : it.answer; it.explanation = v('explanation'); it.quote = v('quote'); }
      else if (it.type === 'blank') { it.question = v('question'); it.modelAnswer = v('modelAnswer'); it.blanks = v('blanks').split(/\s*[,，]\s*/).filter(Boolean); it.quote = v('quote'); }
      it.checks = [];
      validateSet(R.doc, R.doc.sets[R.setIdx]); touch(); JK.ui.closeModal(); render(); toast('수정했습니다.');
    });
  }

  // ---------- 입력 처리 ----------
  function pickFiles(multiple) {
    return new Promise((resolve) => {
      const inp = document.createElement('input');
      inp.type = 'file'; inp.multiple = !!multiple; inp.accept = '.txt,.hwpx,.pdf,.png,.jpg,.jpeg,.webp';
      inp.onchange = () => resolve(Array.from(inp.files || []));
      inp.click();
    });
  }
  async function parseDoc(d, useAi) {
    if (!String(d.source || '').trim()) throw new Error('원문을 넣어 주세요.');
    let res = null;
    if (useAi && JK.ai.isOn()) {
      const mock = () => { const p = ruleParse(d.source); return { groups: p.groups.map((g) => ({ guide: g.guide, passage: g.passage, questionNumbers: p.questions.filter((q) => q.groupId === g.id).map((q) => q.number) })), questions: p.questions.map((q) => ({ number: q.number, stem: q.stem, boogi: q.boogi, choices: q.choices, answer: q.answer })) }; };
      const r = await JK.ai.generateJson({ system: SYS_PARSE, user: '[시험지 원문]\n' + d.source, temperature: 0, meta: { purpose: 'review', label: (d.title || '기출') + ' · 구조 파악', mock } });
      const data = r.data || {};
      const groups = (data.groups || []).map((g, i) => ({ id: 'g' + (i + 1), guide: String(g.guide || '').trim(), passage: String(g.passage || '').trim(), nums: (g.questionNumbers || []).map(Number) }));
      const questions = (data.questions || []).map((q) => {
        const n = Number(q.number) || 0;
        const g = groups.find((x) => x.nums.includes(n)) || groups[0];
        const ch = (q.choices || []).map((c) => String(typeof c === 'string' ? c : (c && c.text) || '').replace(/^\s*[①-⑤]\s*/, '').trim());
        return { number: n, stem: String(q.stem || '').trim(), boogi: String(q.boogi || '').trim(), choices: [0, 1, 2, 3, 4].map((i) => ch[i] || ''), answer: circledNum(q.answer), groupId: g ? g.id : 'g1' };
      });
      if (questions.length) res = { groups: groups.map((g) => ({ id: g.id, guide: g.guide, passage: g.passage })), questions };
    }
    if (!res) res = ruleParse(d.source);
    if (!res.groups.length) res.groups = [{ id: 'g1', guide: '', passage: '' }];
    d.groups = res.groups; d.questions = res.questions; d.confirmed = false; d.sets = [];
    d.genre = genreOfGroup(d.groups[0]);
    return d;
  }
  async function runQueue() {
    if (R.busy) return;
    const keep = R.doc;
    const job = JSON.parse(JSON.stringify(keep.job));
    for (const f of R.queue) {
      if (f.status === 'done') continue;
      f.status = 'run'; f.msg = '원문 읽는 중'; R.doc = keep; R.tab = 'input'; render();
      try {
        const r = await JK.ui.readFileText(f.file, { mode: 'exam' });
        const d = newDoc();
        d.title = f.name.replace(/\.[^.]+$/, ''); d.source = r.text; d.job = JSON.parse(JSON.stringify(job));
        f.msg = '구조 파악'; render();
        await parseDoc(d, true);
        if (!d.questions.length) throw new Error('문항을 찾지 못했습니다.');
        d.confirmed = true;
        f.msg = '출제 중'; render();
        R.doc = d;
        await runJob();
        R.doc = keep;
        d.itemCount = countItems(d);
        await JK.store.save(d);
        f.status = 'done'; f.msg = d.questions.length + '문항 → ' + d.sets.reduce((n, s) => n + s.entries.length, 0) + '개 · 보관함 저장';
      } catch (e) { R.doc = keep; R.busy = false; f.status = 'fail'; f.msg = String(e.message || e).slice(0, 60); }
    }
    R.doc = keep; R.tab = 'input'; R.progress = []; render();
    toast('대기열 처리를 마쳤습니다. 보관함에서 각 문서를 열어 검토해 주세요.');
  }

  async function onClick(ev) {
    const b = ev.target.closest('[data-a]');
    if (!b) return;
    const a = b.dataset.a, d = R.doc, j = d.job;
    if (a === 'tab') { R.tab = b.dataset.v; render(); }
    else if (a === 'new') { await saver.flush(); R.doc = newDoc(); R.tab = 'input'; R.progress = []; R.saveState = ''; render(); }
    else if (a === 'pick') {
      const fl = await pickFiles(false);
      if (!fl.length) return;
      try { toast(fl[0].name + ' 을(를) 읽는 중입니다…'); const r = await JK.ui.readFileText(fl[0], { mode: 'exam' }); d.source = r.text; if (!d.title) d.title = fl[0].name.replace(/\.[^.]+$/, ''); touch(); render(); toast('불러왔습니다.'); }
      catch (e) { toast('불러오기 실패: ' + e.message); }
    }
    else if (a === 'pickQueue') {
      const fl = await pickFiles(true);
      let skipped = 0;
      fl.forEach((f) => { if (R.queue.length < 20) R.queue.push({ name: f.name, file: f, status: 'wait' }); else skipped++; });
      if (skipped) toast('대기열은 최대 20개입니다. ' + skipped + '개는 넣지 않았습니다.');
      render();
    }
    else if (a === 'dq') { R.queue.splice(Number(b.dataset.i), 1); render(); }
    else if (a === 'clearQueue') { R.queue = []; render(); }
    else if (a === 'runQueue') runQueue();
    else if (a === 'parse' || a === 'parseRule') {
      b.disabled = true;
      try { await parseDoc(d, a === 'parse'); touch(); R.tab = 'structure'; render(); toast('지문 ' + d.groups.length + '개, 문항 ' + d.questions.length + '개를 찾았습니다. 확인 후 확정해 주세요.'); }
      catch (e) { b.disabled = false; toast('실패: ' + e.message); }
    }
    else if (a === 'confirm') {
      if (!d.questions.length) { toast('문항이 없습니다.'); return; }
      d.questions.sort((x, y) => x.number - y.number); d.confirmed = true; touch(); R.tab = 'input'; render(); toast('구조를 확정했습니다. 작업을 실행해 주세요.');
    }
    else if (a === 'addG') { d.groups.push({ id: 'g' + (d.groups.reduce((m, g) => Math.max(m, Number(g.id.slice(1)) || 0), 0) + 1), guide: '', passage: '' }); d.confirmed = false; touch(); render(); }
    else if (a === 'addQ') { d.questions.push({ number: d.questions.reduce((m, q) => Math.max(m, q.number), 0) + 1, stem: '', boogi: '', choices: ['', '', '', '', ''], answer: 0, groupId: (d.groups[0] || {}).id || 'g1' }); d.confirmed = false; touch(); render(); }
    else if (a === 'delQ') { d.questions.splice(Number(b.dataset.i), 1); d.confirmed = false; touch(); render(); }
    else if (a === 'type') { j.type = b.dataset.v; touch(); render(); }
    else if (a === 'degree') { j.degree = Number(b.dataset.v); touch(); render(); }
    else if (a === 'diff') { j.difficulty = b.dataset.v; touch(); render(); }
    else if (a === 'sets') { j.sets = Math.max(1, Math.min(10, j.sets + Number(b.dataset.v))); touch(); render(); }
    else if (a === 'fileMode') { j.fileMode = b.dataset.v; touch(); render(); }
    else if (a === 'run') runJob();
    else if (a === 'set') { R.setIdx = Number(b.dataset.v); render(); }
    else if (a === 'approve') { const e = d.sets[R.setIdx].entries.find((x) => x.id === b.dataset.id); if (e) { e.approved = b.checked; touch(); render(); } }
    else if (a === 'approveAll') { const set = d.sets[R.setIdx]; const all = set.entries.length && set.entries.every((e) => e.approved); set.entries.forEach((e) => { e.approved = !all; }); touch(); render(); }
    else if (a === 'approveEvery') { d.sets.forEach((s) => s.entries.forEach((e) => { e.approved = true; })); touch(); render(); }
    else if (a === 'delE') { const set = d.sets[R.setIdx]; set.entries = set.entries.filter((e) => e.id !== b.dataset.id); touch(); render(); }
    else if (a === 'edit') openEdit(b.dataset.id);
    else if (a === 'regen') regenEntry(b.dataset.id);
    else if (a === 'print') {
      const o = sheetOpts(), design = ctx.settings.design;
      const html = d.sets.map((s) => setProject(d, s)).filter((p) => p.sections.length).map((p) => JK.sheet.toHtml(JK.sheet.layout(p, o, design), design)).join('<div style="break-after:page"></div>');
      JK.exporter.print(html, { paper: design.paper, title: d.title || '기출실' });
    }
    else if (a === 'hwpx') doHwpx();
    else if (a === 'json') JK.exporter.json({ schema: 'jinkuk.review/v1', brand: JK.BRAND, exportedAt: new Date().toISOString(), doc: d }, (d.title || '기출') + ' 기출실');
  }
  function onInput(ev) {
    const t = ev.target, d = R.doc;
    if (t.dataset.f === 'title') { d.title = t.value; touch(); }
    else if (t.dataset.f === 'source') { d.source = t.value; touch(); }
    else if (t.dataset.f === 'extra') { d.job.extra = t.value; touch(); }
    else if (t.dataset.g) { const g = d.groups.find((x) => x.id === t.dataset.g); if (g) { g[t.dataset.gf] = t.value; d.confirmed = false; touch(); } }
    else if (t.dataset.q != null && t.tagName !== 'SELECT') {
      const q = d.questions[Number(t.dataset.q)];
      if (!q) return;
      const f = t.dataset.qf;
      if (f === 'number') q.number = Number(t.value) || 0;
      else if (/^c\d$/.test(f)) q.choices[Number(f.slice(1))] = t.value;
      else q[f] = t.value;
      d.confirmed = false; touch();
    }
  }
  function onChange(ev) {
    const t = ev.target, d = R.doc;
    if (t.tagName === 'SELECT' && t.dataset.q != null) {
      const q = d.questions[Number(t.dataset.q)];
      if (!q) return;
      if (t.dataset.qf === 'answer') q.answer = Number(t.value); else q.groupId = t.value;
      d.confirmed = false; touch(); render();
    } else if (t.dataset.o) {
      const o = sheetOpts();
      o[t.dataset.o] = t.type === 'checkbox' ? t.checked : t.value;
      render();
    }
  }

  JK.registerRoom({
    id: 'review', name: '기출실', icon: '改', group: '출제', order: 40, kinds: ['review'],
    render(m, c) { main = m; ctx = c; if (!R.doc) R.doc = newDoc(); render(true); },
    openDoc(doc, c) {
      ctx = c;
      const base = newDoc();
      R.doc = Object.assign(base, doc);
      R.doc.job = Object.assign(newDoc().job, doc.job || {});
      R.doc.groups = R.doc.groups || []; R.doc.questions = R.doc.questions || []; R.doc.sets = R.doc.sets || [];
      R.setIdx = 0; R.progress = []; R.saveState = '저장됨';
      R.tab = R.doc.sets.length ? 'review' : (R.doc.questions.length ? 'structure' : 'input');
      render(true);
    },
  });
  JK.reviewRoom = { R, ruleParse, runJob, newDoc, parseDoc, render };
})();
