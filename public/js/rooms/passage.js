// 진국어연구소 · 지문 제작실 (새 지문 집필 또는 기존 지문 변형 → 문항 → 해설 → 검수 → 2단 시험지)
(function () {
  'use strict';
  const JK = window.JK;
  const { esc, $, toast } = JK.ui;
  const C = JK.engine.CIRCLED;

  JK.ui.addStyle('room-passage', [
    '.ps-steps { display:flex; gap:6px; flex-wrap:wrap; margin-bottom:14px; }',
    '.ps-steps span { font-size:12.5px; font-weight:700; padding:5px 11px; border-radius:999px; background:var(--line2); color:var(--ink2); }',
    '.ps-steps span.on { background:var(--accent); color:#fff; }',
    '.ps-steps span.done { background:var(--ok-soft); color:var(--ok); }',
    '.ps-table { width:100%; border-collapse:collapse; font-size:12px; margin-top:8px; }',
    '.ps-table th, .ps-table td { border:1px solid var(--line); padding:4px 6px; text-align:left; vertical-align:top; }',
    '.ps-table th { background:#fbf5ea; }',
    '.ps-table tr.on td { background:var(--accent-soft); }',
    '.ps-ptext { min-height:220px; font-family:var(--serif); font-size:15px; }',
    '.ps-struct { font-size:13px; margin:6px 0 0; padding-left:1.2em; }',
    '.ps-lead { font-weight:700; margin:0 0 6px; }',
    '.ps-plabel { font-weight:700; margin:6px 0 2px; }',
    '.ps-sheet u { text-underline-offset:2px; }',
    '.ps-mark { font-weight:700; }',
    '.ps-explain p { margin-bottom:4px; }',
    '.ps-queue { margin-top:8px; display:grid; gap:4px; font-size:13px; }',
    '.ps-queue div { display:flex; gap:8px; align-items:center; padding:5px 8px; background:var(--line2); border-radius:8px; }',
    '.ps-queue div span { flex:1; min-width:0; }',
    '.ps-uline { background:var(--warn-soft); }'
  ].join('\n'));

  // ---------- 기준 ----------
  const GENRES = [
    { id: 'CLASSIC_POEM', name: '고전시가', base: 'POETRY', verse: true, pair: true },
    { id: 'MODERN_POEM', name: '현대시', base: 'POETRY', verse: true, pair: true },
    { id: 'CLASSIC_NOVEL', name: '고전소설', base: 'NOVEL', verse: false, pair: false },
    { id: 'MODERN_NOVEL', name: '현대소설', base: 'NOVEL', verse: false, pair: false },
    { id: 'NONFICTION', name: '비문학', base: 'READING', verse: false, pair: true },
  ];
  const LEVELS = [
    { id: 'MID_BASIC', name: '중등 기본', school: '중등', desc: '한 문장 안의 분명한 근거로 판단합니다.' },
    { id: 'MID_ADV', name: '중등 심화', school: '중등', desc: '두 문장을 이어 보아야 판단할 수 있습니다.' },
    { id: 'HIGH_STD', name: '고등 표준', school: '고등', desc: '서로 떨어진 두 근거를 맞대어 두 단계로 판단합니다.' },
    { id: 'HIGH_HARD', name: '고등 고난도', school: '고등', desc: '흩어진 근거와 조건·예외를 함께 따져야 합니다.' },
    { id: 'TOP', name: '최고난도', school: '고등', desc: '세 곳 이상의 근거, 경계 사례, 자료 바꿔 읽기를 요구합니다.' },
  ];
  const DEGREES = [
    { id: 'KEEP', name: '원문 그대로', desc: '글은 한 글자도 바꾸지 않고, 문항에 필요한 밑줄 표지만 답니다.' },
    { id: 'LIGHT', name: '가볍게', desc: '전개 순서와 핵심 내용은 두고 낱말·문장 표현 일부만 바꿉니다.' },
    { id: 'BALANCED', name: '균형', desc: '핵심 제재와 논리는 두고 표현·사례·문장 순서를 고르게 다시 씁니다.' },
    { id: 'BIG', name: '크게', desc: '핵심 제재와 꼭 필요한 관계만 남기고 사례·구성을 크게 바꿉니다.' },
    { id: 'FULL', name: '전면', desc: '사실 조건만 지키고 새로운 글에 가깝게 다시 씁니다.' },
    { id: 'CORE', name: '핵심 제재로 재작성', desc: '원문에서 제재와 사실만 가져와 구조·사례·문장을 새로 설계합니다.' },
  ];
  const LENGTHS = { short: '짧게', normal: '보통', long: '길게' };
  // 장르별 목표 분량 (진국어연구소 기준)
  const TARGET = {
    CLASSIC_POEM: { short: '시조 1~2수 또는 짧은 노래 한 편', normal: '시상 전환이 있는 작품 한 편(10~20행)', long: '가사·연시조의 넉넉한 발췌(20~36행)' },
    MODERN_POEM: { short: '10~16행, 시상 하나', normal: '16~28행, 시상 전환 하나', long: '26~40행, 이미지·정서 전개가 충분함' },
    CLASSIC_NOVEL: { short: '1,200~1,800자, 핵심 사건 한 장면', normal: '1,800~2,800자, 갈등·인물 관계가 보이는 두 장면', long: '2,800~4,000자, 사건 전환과 서술 장치가 있는 연속 장면' },
    MODERN_NOVEL: { short: '1,200~1,800자, 심리가 모인 한 장면', normal: '1,800~2,800자, 관계·심리 변화가 있는 발췌', long: '2,800~4,000자, 장면 전환이 여럿인 발췌' },
    NONFICTION: { short: '공백 제외 700~1,000자, 3~4문단', normal: '공백 제외 1,000~1,400자, 4~6문단', long: '공백 제외 1,500~2,200자, 6~8문단' },
  };
  const PAIR_TARGET = {
    CLASSIC_POEM: '(가)·(나) 두 작품, 정서·태도·표현을 견줄 수 있게',
    MODERN_POEM: '(가)·(나) 두 작품, 공통 소재와 다른 시상 전개',
    NONFICTION: '(가)·(나) 두 글, 한 쟁점을 다른 관점·방법으로 다룸',
  };
  // 문항 유형 자동 배치
  const PLAN = {
    POEM: ['표현상 특징', '화자의 정서·태도', '시어·시구의 의미(밑줄)', '<보기>를 바탕으로 한 감상', '시상 전개', '구절의 기능 비교'],
    NOVEL: ['서술상 특징', '인물의 심리·태도', '사건의 전개와 인과', '<보기>를 바탕으로 한 감상', '소재·배경의 기능(밑줄)', '구절의 의미'],
    NONFICTION: ['세부 내용 일치', '핵심 개념의 관계', '추론(밑줄 구절)', '구체적 사례에 적용(<보기>)', '전개 방식', '어휘·문맥 의미'],
    PAIR: ['(가)의 내용 이해', '(나)의 내용 이해', '(가)와 (나)의 공통점·차이점', '<보기>를 바탕으로 (가)·(나) 감상·적용', '밑줄 구절의 의미', '두 글의 관점 비교'],
  };
  const gOf = (id) => GENRES.find((g) => g.id === id) || GENRES[4];
  const lvOf = (id) => LEVELS.find((l) => l.id === id) || LEVELS[2];
  const dgOf = (id) => DEGREES.find((d) => d.id === id) || DEGREES[0];
  function plan(d) {
    const g = gOf(d.genre);
    const list = d.structure === 'pair' && g.pair ? PLAN.PAIR : g.base === 'POETRY' ? PLAN.POEM : g.base === 'NOVEL' ? PLAN.NOVEL : PLAN.NONFICTION;
    return list.slice(0, d.count);
  }

  // ---------- 상태 ----------
  let doc = null;
  let mainEl = null, ctxRef = null;
  let busy = false, stopReq = false, progress = [];
  let queue = []; // 파일별 순차 작업 [{name, text, state, msg, docId}]
  const saver = JK.autosaver(() => doc, (st) => { const el = document.getElementById('psSave'); if (el) el.textContent = st; });

  function newDoc() {
    return {
      id: JK.ui.uid('ps'), kind: 'passage', title: '', mode: 'new', genre: 'NONFICTION', structure: 'single',
      level: 'HIGH_STD', length: 'normal', count: 4, topic: '', source: '', degree: 'KEEP', extra: '', audit: true,
      stage: 'setup', passage: null, questions: [], underlines: [], passageExplanation: [], auditDone: false,
      fontSize: 9.5, itemCount: 0, createdAt: new Date().toISOString(),
    };
  }
  function touch() { if (doc) { doc.itemCount = (doc.questions || []).length; saver.touch(); } }

  // ---------- 도우미 ----------
  function allText(d) { return ((d.passage && d.passage.texts) || []).map((t) => t.text).join('\n\n'); }
  function splitPair(text) {
    const src = String(text || '').replace(/\r/g, '');
    const re = /^\s*\(([가-하])\)\s*/gm;
    const marks = [];
    let m;
    while ((m = re.exec(src))) marks.push({ label: '(' + m[1] + ')', at: m.index, end: re.lastIndex });
    if (marks.length < 2) return [{ label: '', text: src.trim() }];
    return marks.map((k, i) => ({ label: k.label, text: src.slice(k.end, i + 1 < marks.length ? marks[i + 1].at : src.length).trim() }));
  }
  // 문장 한 줄을 밑줄 조각으로 나눈다 -> [{t, u?, mark?}]
  function pieces(line, unders, used) {
    let parts = [{ t: line }];
    (unders || []).forEach((u, ui) => {
      if (!u.text || used[ui]) return;
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i];
        if (p.u) continue;
        const at = p.t.indexOf(u.text);
        if (at < 0) continue;
        const rep = [];
        if (at > 0) rep.push({ t: p.t.slice(0, at) });
        if (u.mark) rep.push({ t: u.mark, mark: true });
        rep.push({ t: u.text, u: true });
        if (at + u.text.length < p.t.length) rep.push({ t: p.t.slice(at + u.text.length) });
        parts.splice(i, 1, ...rep);
        used[ui] = true;
        break;
      }
    });
    return parts;
  }
  function piecesHtml(ps) { return ps.map((p) => (p.u ? '<u>' + esc(p.t) + '</u>' : p.mark ? '<span class="ps-mark">' + esc(p.t) + '</span>' : esc(p.t))).join(''); }
  function piecesRuns(ps) { return ps.map((p) => (p.u ? { t: p.t, s: 'u' } : p.mark ? { t: p.t, s: 'b' } : { t: p.t })); }

  function fakeProject(d) {
    return {
      title: d.title, passage: allText(d), genre: gOf(d.genre).base,
      sections: [{ id: 'ps-q', slot: '05', type: 'mcq', title: '문항', items: d.questions || [] }],
    };
  }
  function validate(d) {
    if (!d.questions || !d.questions.length) return { ok: 0, warn: 0, fail: 0, total: 0 };
    JK.engine.validateProject(fakeProject(d));
    const src = allText(d);
    const missing = (d.underlines || []).filter((u) => !src.includes(u.text));
    d.questions.forEach((q) => {
      const marks = (d.underlines || []).filter((u) => u.mark && (q.stem + ' ' + q.boogi + ' ' + q.choices.map((c) => c.text).join(' ')).includes(u.mark));
      marks.forEach((u) => {
        if (!src.includes(u.text)) q.checks.push({ id: 'underline', level: 'fail', msg: u.mark + ' 밑줄 구절이 지문에 없습니다.' });
      });
    });
    d.underlineMissing = missing.map((u) => u.mark + ' ' + u.text);
    return JK.engine.summary(fakeProject(d));
  }

  // ---------- 프롬프트 (진국어연구소 작성) ----------
  const SYS_WRITER = [
    '당신은 진국어연구소의 지문 집필 연구원입니다. 고등학교 국어 교과서와 수능·학력평가 지문의 문체, 정보 밀도, 문단 짜임을 잘 압니다.',
    '[공통 규칙]',
    '1. 출력은 지정한 JSON 하나뿐입니다.',
    '2. 비문학은 널리 받아들여진 사실과 원리만 씁니다. 확인되지 않은 수치·연도·인명·연구 결과를 사실처럼 지어내지 않습니다.',
    '3. 고전시가·고전소설을 새로 쓸 때는 실제 작품을 옮기지 말고 그 갈래의 어휘·율격·서술 관습을 살린 새 작품을 짓습니다.',
    '4. 시는 행을 줄바꿈으로, 연을 빈 줄로 나눕니다. 산문은 문단을 빈 줄로 나눕니다.',
    '5. 문항을 낼 수 있도록 개념 관계, 인물의 태도 변화, 표현상 특징이 분명히 드러나게 씁니다.',
  ].join('\n');
  const SCHEMA_PASSAGE = '{"title":"지문 제목","passages":[{"label":"단일 지문이면 빈 문자열, 세트면 (가) 또는 (나)","text":"지문 전체"}],"passageStructure":[{"unit":"1문단 또는 1연 또는 장면 1","role":"도입·전개·전환·심화·마무리 등","summary":"이 부분의 핵심 한 문장"}],"intent":["이 지문으로 물을 수 있는 출제 포인트"]}';

  function buildPassagePrompt(d) {
    const g = gOf(d.genre), lv = lvOf(d.level);
    const pair = d.structure === 'pair' && g.pair;
    const u = [];
    if (d.mode === 'new') {
      u.push('[과제] 아래 키워드·주제로 ' + g.name + ' 지문을 새로 씁니다.');
      u.push('키워드·주제: ' + (d.topic || '(자유)'));
    } else {
      const dg = dgOf(d.degree);
      u.push('[과제] 아래 원문을 바탕으로 ' + g.name + ' 지문을 준비합니다. 변형 정도: ' + dg.name + ' — ' + dg.desc);
      if (d.degree === 'KEEP') u.push('원문은 글자 하나도 바꾸지 말고 passages 에 그대로 넣습니다. 구조 분석과 출제 포인트만 작성합니다.');
    }
    u.push('구성: ' + (pair ? '(가)·(나) 세트 — ' + (PAIR_TARGET[g.id] || '서로 견줄 수 있는 두 글') : '단일 지문'));
    u.push('분량: ' + LENGTHS[d.length] + ' — ' + (pair ? '각 글이 아래 분량의 70% 안팎 · ' : '') + TARGET[g.id][d.length]);
    u.push('대상 난도: ' + lv.name + ' (' + lv.school + ') — ' + lv.desc);
    if (d.extra && d.extra.trim()) u.push('[선생님 추가 요청]\n' + d.extra.trim());
    u.push('[출력 형식]\n' + SCHEMA_PASSAGE);
    if (d.mode !== 'new') u.push('[원문]\n' + d.source.trim());
    return { system: SYS_WRITER, user: u.join('\n\n') };
  }

  const SYS_ITEM = [
    '당신은 진국어연구소의 문항 출제 연구원입니다. 수능·학력평가의 5지선다 문항 형식을 정확히 따릅니다.',
    '[공통 규칙]',
    '1. 출력은 지정한 JSON 하나뿐입니다.',
    '2. 모든 선지에 evidence 를 답니다. evidence 는 지문에서 글자 그대로 복사한 6~60자 구절입니다.',
    '3. 정답은 하나이며 지문만으로 확정됩니다. 오답은 지문의 특정 구절과 맞대어 분명히 틀립니다.',
    '4. 특정 구절을 물을 때는 underlines 에 {"mark":"㉠","text":"지문에서 글자 그대로 복사한 3~30자"}를 넣고 발문·선지에서 ㉠으로 가리킵니다. 표지는 ㉠㉡㉢… 순서로, 같은 구절이 지문에 한 번만 나오는 곳을 고릅니다.',
    '5. 선지 길이와 문체를 고르게 맞추고 정답 번호를 문항마다 흩어 놓습니다.',
    '6. 발문은 평가원 문체를 따릅니다.',
  ].join('\n');
  const SCHEMA_ITEMS = '{"underlines":[{"mark":"㉠","text":"지문의 구절 그대로"}],"items":[{"stem":"발문","boogi":"<보기> 내용, 없으면 빈 문자열","choices":[{"text":"선지(번호 없이)","isCorrect":false,"analysis":"맞거나 틀린 이유","evidence":"지문 구절 그대로"}],"answer":3,"keyPoint":"평가 요소"}]}';
  function buildItemPrompt(d) {
    const lv = lvOf(d.level);
    const u = [];
    u.push('[과제] 아래 지문으로 5지선다 ' + d.count + '문항을 만듭니다. 문항 순서대로 다음 유형을 배치합니다: ' + plan(d).map((x, i) => (i + 1) + ') ' + x).join(', '));
    u.push('[난도] ' + lv.name + ' — ' + lv.desc);
    if (d.structure === 'pair') u.push('(가)와 (나) 각각을 묻는 문항과 둘을 견주는 문항을 함께 냅니다. 선지에서 어느 글인지 (가)·(나)로 밝힙니다.');
    if (d.extra && d.extra.trim()) u.push('[선생님 추가 요청]\n' + d.extra.trim());
    u.push('[출력 형식]\n' + SCHEMA_ITEMS);
    u.push('[지문]\n' + passageForPrompt(d));
    return { system: SYS_ITEM, user: u.join('\n\n') };
  }
  function passageForPrompt(d) { return d.passage.texts.map((t) => (t.label ? t.label + '\n' : '') + t.text).join('\n\n'); }
  function itemsForPrompt(d, withAnswer) {
    return d.questions.map((q, i) => (i + 1) + '. ' + q.stem + (q.boogi ? '\n<보기>\n' + q.boogi : '') + '\n' + q.choices.map((c, k) => '  ' + C[k] + ' ' + c.text).join('\n') + (withAnswer ? '\n  [정답] ' + C[q.answer - 1] : '')).join('\n');
  }
  function buildExplainPrompt(d) {
    const system = [
      '당신은 진국어연구소의 해설 집필 연구원입니다. 학생이 혼자 읽고 이해할 수 있게 씁니다. 출력은 JSON 하나뿐입니다.',
      '지문 해설은 문단(연·장면)마다 핵심 내용과 앞뒤 연결을 두세 문장으로 씁니다.',
      '정답 해설은 정답의 근거 구절을 먼저 밝히고, 이어 각 선지가 맞거나 틀린 이유를 한 문장씩 적습니다. "~이다", "~한다"로 끝냅니다.',
    ].join('\n');
    const user = '[출력 형식]\n{"passageExplanation":[{"label":"1문단 또는 (가) 1연","text":"해설"}],"answers":[{"n":1,"explanation":"정답 해설"}]}\n\n[지문]\n' + passageForPrompt(d) + (d.underlines.length ? '\n\n[밑줄 표지] ' + d.underlines.map((x) => x.mark + ' ' + x.text).join(' / ') : '') + '\n\n[문항]\n' + itemsForPrompt(d, true);
    return { system, user };
  }
  function buildAuditPrompt(d) {
    const system = '당신은 국어 문항 검수 위원입니다. 정답을 모르는 상태에서 지문만 근거로 각 문항을 직접 풉니다. 정답이 둘 이상이거나 없으면 answer 를 0으로 하고 reason 에 이유를 씁니다. 출력은 JSON 하나뿐입니다: {"answers":[{"n":1,"answer":3,"reason":"한 문장"}]}';
    const user = '[지문]\n' + passageForPrompt(d) + (d.underlines.length ? '\n\n[밑줄 표지] ' + d.underlines.map((x) => x.mark + ' ' + x.text).join(' / ') : '') + '\n\n[문항]\n' + itemsForPrompt(d, false);
    return { system, user };
  }

  // ---------- 모의 견본 (원문 활용) ----------
  function mockPassage(d) {
    const g = gOf(d.genre);
    const pair = d.structure === 'pair' && g.pair;
    let texts;
    if (d.mode !== 'new' && d.source.trim()) {
      texts = pair ? splitPair(d.source) : [{ label: '', text: d.source.trim() }];
      if (d.degree !== 'KEEP') texts = texts.map((t) => ({ label: t.label, text: t.text.replace(/있다\./, '있는 것이다.').replace(/그러나/, '하지만') }));
    } else {
      const k = (d.topic || '기억과 장소').split(/[,·]/)[0].trim();
      if (g.verse) {
        const one = (n) => '오래된 ' + k + ' 앞에 서면\n발끝부터 저녁이 차오른다\n\n' + (n ? '다시 ' : '') + '이름을 부르지 않아도\n돌아보는 것들이 있어\n나는 조용히 ' + k + '을(를) 건넌다\n\n그리하여 남은 것은\n손바닥만 한 빛';
        texts = pair ? [{ label: '(가)', text: one(0) }, { label: '(나)', text: '바람은 ' + k + '의 등을 밀고\n나는 그 뒤를 따른다\n\n멀어질수록 또렷해지는\n그날의 목소리' }] : [{ label: '', text: one(0) }];
      } else if (g.base === 'NOVEL') {
        texts = [{ label: '', text: '“' + k + ' 이야기는 그만하거라.” 아버지가 말했다.\n\n나는 대답하지 않고 마루 끝에 앉아 있었다. 마당에는 늦은 해가 비스듬히 걸려 있었다. 아버지는 한참 동안 담배만 피우다가 자리에서 일어섰다.\n\n그날 밤 나는 오래 잠들지 못했다. 아버지가 끝내 하지 않은 말이 무엇이었는지, ' + k + '에 얽힌 일이 무엇이었는지 나는 그때 알지 못했다.' }];
      } else {
        const a = '우리는 흔히 ' + k + '을(를) 하나의 단순한 현상으로 여긴다. 그러나 ' + k + '은(는) 여러 요소가 맞물려 일어나는 과정이다. 이 과정을 이해하려면 먼저 그 구성 요소를 나누어 살펴야 한다.\n\n' + k + '의 첫째 요소는 입력이다. 입력은 바깥에서 들어오는 자극이며, 그 세기에 따라 이후 단계의 반응이 달라진다. 입력이 약하면 다음 단계로 전달되지 않고 사라진다.\n\n둘째 요소는 처리이다. 처리는 입력된 자극을 비교하고 분류하는 단계이다. 이때 이전에 저장된 정보가 기준으로 쓰이므로, 같은 자극이라도 사람마다 다르게 처리될 수 있다.\n\n셋째 요소는 저장이다. 처리된 정보 가운데 반복된 것만 오래 남는다. 따라서 ' + k + '의 결과는 한 번의 입력보다 반복된 처리에 더 크게 좌우된다.';
        texts = pair ? [{ label: '(가)', text: a }, { label: '(나)', text: k + '을(를) 다르게 보는 관점도 있다. 이 관점은 ' + k + '이(가) 개인 안에서만 일어나지 않고 사회적 관계 속에서 만들어진다고 본다. 같은 입력이라도 공동체가 그것을 어떻게 부르는지에 따라 처리 방식이 달라진다는 것이다.\n\n이 관점에 따르면 ' + k + '을(를) 이해하는 일은 개인의 능력을 재는 일이 아니라 관계의 규칙을 읽는 일이다.' }] : [{ label: '', text: a }];
      }
    }
    const seg = JK.engine.segment(texts.map((t) => t.text).join('\n\n'), g.base);
    return {
      title: d.title || (d.topic ? d.topic.split(/[,·]/)[0].trim() : '모의 지문'),
      passages: texts,
      passageStructure: seg.paragraphs.map((p, i) => ({ unit: p.label, role: ['도입', '전개', '심화', '마무리'][Math.min(3, i)], summary: (p.sentences[0] || '').slice(0, 60) })),
      intent: ['핵심 개념의 관계 파악', '세부 내용 확인', '구절의 의미 추론'],
    };
  }
  function mockItems(d) {
    const g = gOf(d.genre);
    const proj = { passage: allText(d), genre: g.base, sections: [] };
    const r = JK.engine.practice(proj, JK.slot('04'), d.count);
    const seg = JK.engine.segment(allText(d), g.base);
    const unders = [];
    const u0 = seg.units.find((x) => x.text.length >= 8);
    if (u0) {
      const cut = u0.text.replace(/[.!?]$/, '').slice(0, 14).trim();
      if (allText(d).split(cut).length === 2) unders.push({ mark: '㉠', text: cut });
    }
    const items = r.items.map((it, i) => ({
      stem: i === 0 && unders.length ? '㉠에 대한 이해로 적절하지 않은 것은?' : it.stem,
      boogi: i === 2 ? '이 글은 대상을 단계별로 나누어 설명하는 방식을 취한다.' : '',
      choices: it.choices.map((c) => ({ text: c.text, isCorrect: c.isCorrect, analysis: c.analysis, evidence: c.quote })),
      answer: it.answer, keyPoint: plan(d)[i] || '내용 이해',
    }));
    return { underlines: unders, items };
  }
  function mockExplain(d) {
    const seg = JK.engine.segment(allText(d), gOf(d.genre).base);
    return {
      passageExplanation: seg.paragraphs.map((p) => ({ label: p.label, text: p.label + '은(는) ' + (p.sentences[0] || '') + ' 이 내용이 다음 부분의 바탕이 된다.' })),
      answers: d.questions.map((q, i) => ({ n: i + 1, explanation: '정답은 ' + C[q.answer - 1] + '이다. ' + ((q.choices[q.answer - 1] || {}).analysis || '') })),
    };
  }
  function mockAudit(d) { return { answers: d.questions.map((q, i) => ({ n: i + 1, answer: q.answer, reason: '모의 검수' })) }; }

  // ---------- 단계 실행 ----------
  async function stepPassage(d) {
    const pr = buildPassagePrompt(d);
    const r = await JK.ai.generateJson(Object.assign(pr, { meta: { purpose: 'passage', label: '지문 설계 · ' + (d.title || d.topic || '새 지문'), mock: () => mockPassage(d) } }));
    const data = r.data || {};
    let texts = (Array.isArray(data.passages) ? data.passages : []).map((t) => ({ label: String(t.label || '').trim(), text: String(t.text || '').trim() })).filter((t) => t.text);
    if (d.mode !== 'new' && d.degree === 'KEEP') texts = d.structure === 'pair' ? splitPair(d.source) : [{ label: '', text: d.source.trim() }];
    if (!texts.length) throw new Error('지문을 받지 못했습니다.');
    d.passage = {
      title: String(data.title || d.title || '').trim(), texts,
      structure: (data.passageStructure || []).map((s) => ({ unit: String(s.unit || ''), role: String(s.role || ''), summary: String(s.summary || '') })),
      intent: (data.intent || []).map(String), model: r.model, provider: r.provider,
    };
    if (!d.title) d.title = d.passage.title;
    d.stage = 'passage';
    d.questions = []; d.underlines = []; d.passageExplanation = []; d.auditDone = false;
  }
  async function stepItems(d) {
    const pr = buildItemPrompt(d);
    const r = await JK.ai.generateJson(Object.assign(pr, { meta: { purpose: 'passage', label: '문항 출제 · ' + d.title, mock: () => mockItems(d) } }));
    const raw = r.data || {};
    const norm = JK.engine.normalize('mcq', raw);
    if (!norm.items.length) throw new Error('문항을 받지 못했습니다.');
    d.questions = norm.items;
    d.underlines = (raw.underlines || []).filter((u) => u && u.text).map((u) => ({ mark: String(u.mark || '').trim(), text: String(u.text).trim() }));
    d.itemModel = r.model;
    d.stage = 'items';
  }
  async function stepExplain(d) {
    const pr = buildExplainPrompt(d);
    const r = await JK.ai.generateJson(Object.assign(pr, { meta: { purpose: 'passage', label: '해설 결합 · ' + d.title, mock: () => mockExplain(d) } }));
    const data = r.data || {};
    d.passageExplanation = (data.passageExplanation || []).map((x) => ({ label: String(x.label || ''), text: String(x.text || '') })).filter((x) => x.text);
    (data.answers || []).forEach((a) => { const q = d.questions[Number(a.n) - 1]; if (q && a.explanation) q.explanation = String(a.explanation); });
    d.stage = 'explained';
  }
  async function stepAudit(d) {
    const pr = buildAuditPrompt(d);
    const r = await JK.ai.generateJson(Object.assign(pr, { meta: { purpose: 'passage', label: '최종 검수 · ' + d.title, mock: () => mockAudit(d) } }));
    const ans = (r.data && r.data.answers) || [];
    d.questions.forEach((q, i) => {
      q.checks = (q.checks || []).filter((c) => c.id !== 'solver');
      const a = ans.find((x) => Number(x.n) === i + 1);
      if (!a) { q.checks.push({ id: 'solver', level: 'warn', msg: '검수 응답 없음' }); return; }
      const s = String(a.answer).trim();
      const ci = C.indexOf(s.charAt(0));
      const got = ci >= 0 ? ci + 1 : Number((s.match(/\d+/) || [0])[0]);
      q.checks.push(got === q.answer ? { id: 'solver', level: 'ok', msg: '독립 검수 정답 일치' } : { id: 'solver', level: 'fail', msg: '독립 검수 불일치(검수 ' + (got || '판단 불가') + ', 정답 ' + q.answer + ')' + (a.reason ? ' · ' + String(a.reason).slice(0, 100) : '') });
    });
    d.auditDone = true;
  }
  async function finishAll(d, list) {
    const steps = [
      ['문항 출제', () => stepItems(d)],
      ['해설 결합', () => stepExplain(d)],
    ];
    if (d.audit) steps.push(['최종 검수', () => stepAudit(d)]);
    for (const [name, fn] of steps) {
      if (stopReq) throw new Error('중지했습니다.');
      const g = { name, state: 'run' };
      list.push(g); draw();
      try { await fn(); g.state = 'done'; } catch (e) { g.state = 'fail'; g.msg = e.message; throw e; }
      validate(d); draw();
    }
    d.stage = 'done';
  }

  async function runPassage() {
    if (busy) return;
    if (!JK.ai.isOn()) { toast('지문 제작은 AI 연결이 필요합니다.'); return; }
    if (doc.mode === 'new' && !doc.topic.trim()) { toast('키워드나 주제를 입력해 주세요.'); return; }
    if (doc.mode !== 'new' && doc.source.trim().length < 40) { toast('원문을 40자 이상 넣어 주세요.'); return; }
    busy = true; stopReq = false; progress = [{ name: '지문 설계', state: 'run' }]; draw();
    try { await stepPassage(doc); progress[0].state = 'done'; touch(); toast('지문을 만들었습니다. 읽어 보고 고친 뒤 승인해 주세요.'); }
    catch (e) { progress[0].state = 'fail'; progress[0].msg = e.message; toast('실패: ' + e.message); }
    busy = false; draw();
  }
  async function runRest() {
    if (busy) return;
    busy = true; stopReq = false; progress = [];
    readPassageEdits();
    draw();
    try { await finishAll(doc, progress); touch(); toast('문항·해설' + (doc.audit ? '·검수' : '') + '까지 마쳤습니다.'); }
    catch (e) { toast('멈춤: ' + e.message); touch(); }
    busy = false; draw();
  }
  async function runQueue() {
    if (busy || !queue.length) return;
    if (!JK.ai.isOn()) { toast('순차 작업은 AI 연결이 필요합니다.'); return; }
    busy = true; stopReq = false; draw();
    const tpl = doc;
    for (const q of queue) {
      if (q.state === 'done' || !q.text || q.text.trim().length < 40) continue;
      if (stopReq) { q.state = 'skip'; q.msg = '중지함'; continue; }
      q.state = 'run'; draw();
      const d = Object.assign(newDoc(), { mode: 'existing', genre: tpl.genre, structure: tpl.structure, level: tpl.level, length: tpl.length, count: tpl.count, degree: tpl.degree, extra: tpl.extra, audit: tpl.audit, fontSize: tpl.fontSize, title: q.name.replace(/\.[^.]+$/, ''), source: q.text });
      try {
        await stepPassage(d);
        await finishAll(d, []);
        d.itemCount = d.questions.length;
        await JK.store.save(d);
        q.state = 'done'; q.msg = d.questions.length + '문항 저장'; q.docId = d.id;
      } catch (e) { q.state = 'fail'; q.msg = e.message; }
      draw();
    }
    busy = false; draw();
    toast('파일별 순차 작업을 마쳤습니다.');
  }

  // ---------- 화면 ----------
  function stageIndex(d) { return { setup: 0, passage: 1, items: 2, explained: 3, done: 4 }[d.stage] || 0; }
  function draw() {
    if (!mainEl || !doc) return;
    if (!mainEl.isConnected || JK.app && JK.app.S && JK.app.S.view !== 'passage') return;
    const keepScroll = window.scrollY;
    const box = document.createElement('div');
    box.className = 'ps-room';
    box.innerHTML = viewHtml();
    mainEl.innerHTML = '';
    mainEl.appendChild(box);
    bind(box);
    window.scrollTo(0, keepScroll);
  }
  function seg(name, list, cur) {
    return '<div class="seg">' + list.map((x) => '<button type="button" data-ps="set" data-key="' + name + '" data-val="' + x[0] + '" class="' + (String(cur) === String(x[0]) ? 'on' : '') + '">' + esc(x[1]) + '</button>').join('') + '</div>';
  }
  function viewHtml() {
    const d = doc, g = gOf(d.genre), si = stageIndex(d);
    const ai = JK.ai.isOn();
    const steps = ['출제 조건', '지문 설계·승인', '문항 출제', '해설 결합', '최종 검수·저장'];
    let h = '<div class="page-head"><div><h1>지문 제작실</h1><p>새 지문을 쓰거나 기존 지문을 바꿔, 문항·지문 해설·정답 해설까지 한 흐름으로 만들고 2단 시험지로 확인합니다.</p></div>' +
      '<div class="head-actions"><span class="save-state" id="psSave"></span><button class="btn" data-ps="new">새 작업</button></div></div>';
    h += '<div class="ps-steps">' + steps.map((s, i) => '<span class="' + (i === si ? 'on' : i < si ? 'done' : '') + '">' + (i + 1) + ' ' + s + '</span>').join('') + '</div>';
    if (!ai) h += '<div class="note" style="margin-bottom:12px">지문 제작은 AI가 지문·문항·해설을 쓰는 기능이라 AI 연결이 필요합니다. 조건은 미리 정해 둘 수 있습니다. <a href="#" data-view="settings">설정에서 연결하기</a></div>';
    h += '<div class="studio"><section>';
    // 조건 카드
    h += '<div class="card"><h2><span class="step">1</span>출제 조건</h2>';
    h += '<label class="fld">작업 방식</label>' + seg('mode', [['new', '새 지문 (주제로 처음부터)'], ['existing', '기존 지문으로 출제']], d.mode);
    h += '<label class="fld">장르</label>' + seg('genre', GENRES.map((x) => [x.id, x.name]), d.genre);
    h += '<label class="fld">지문 구성</label>' + (g.pair ? seg('structure', [['single', '단일 지문'], ['pair', '(가)·(나) 세트']], d.structure) : '<span class="hint">소설은 단일 지문만 씁니다.</span>');
    h += '<label class="fld">난도</label>' + seg('level', LEVELS.map((x) => [x.id, x.name]), d.level) + '<p class="hint" style="margin-top:4px">' + esc(lvOf(d.level).school + ' · ' + lvOf(d.level).desc) + '</p>';
    h += '<div class="cond-grid"><div><label class="fld">분량</label>' + seg('length', Object.entries(LENGTHS), d.length) + '</div>' +
      '<div><label class="fld">문항 수 (유형 자동 배치)</label>' + seg('count', [[3, '3'], [4, '4'], [5, '5'], [6, '6']], d.count) + '</div></div>';
    h += '<table class="ps-table"><tr><th>분량</th><th>' + esc(g.name) + ' 목표</th></tr>' + Object.keys(LENGTHS).map((k) => '<tr class="' + (k === d.length ? 'on' : '') + '"><td>' + LENGTHS[k] + '</td><td>' + esc(TARGET[g.id][k]) + '</td></tr>').join('') + '</table>';
    h += '<p class="hint" style="margin-top:6px">유형 배치: ' + plan(d).map((x, i) => (i + 1) + ') ' + esc(x)).join(' · ') + '</p>';
    if (d.mode === 'new') {
      h += '<label class="fld" for="psTopic">키워드 또는 만들 내용</label><input type="text" id="psTopic" data-ps-in="topic" placeholder="예: 기억과 장소, 양자 측정과 고전 역학 비교" value="' + esc(d.topic) + '">';
    } else {
      h += '<label class="fld">변형 정도</label><table class="ps-table">' + DEGREES.map((x) => '<tr class="' + (x.id === d.degree ? 'on' : '') + '" data-ps="set" data-key="degree" data-val="' + x.id + '" style="cursor:pointer"><td><b>' + esc(x.name) + '</b></td><td>' + esc(x.desc) + '</td></tr>').join('') + '</table>';
      h += '<label class="fld" for="psSource">원문' + (d.structure === 'pair' ? ' — (가), (나) 표지로 두 글을 나눠 주세요' : '') + '</label><textarea id="psSource" data-ps-in="source" class="ps-ptext" placeholder="문제를 낼 원문을 붙여 넣으세요.">' + esc(d.source) + '</textarea>';
      h += '<div class="row" style="margin-top:6px"><label class="btn sm">파일 불러오기<input type="file" id="psFile" accept=".txt,.hwpx,.pdf,.png,.jpg,.jpeg,.webp" hidden></label>' +
        '<label class="btn sm">여러 파일 순차 작업<input type="file" id="psFiles" multiple accept=".txt,.hwpx,.pdf,.png,.jpg,.jpeg,.webp" hidden></label></div>';
      if (queue.length) {
        h += '<div class="ps-queue">' + queue.map((q, i) => '<div><b>' + (i + 1) + '</b><span>' + esc(q.name) + ' · ' + q.text.replace(/\s/g, '').length.toLocaleString() + '자</span><span class="chip ' + ({ done: 'ok', fail: 'fail', run: 'blue' }[q.state] || '') + '">' + esc(q.msg || ({ wait: '대기', run: '진행 중', done: '완료', fail: '실패', skip: '건너뜀' })[q.state]) + '</span>' + (q.docId ? '<button class="btn sm" data-ps="openq" data-id="' + q.docId + '">열기</button>' : '') + '</div>').join('') + '</div>' +
          '<div class="row" style="margin-top:6px"><button class="btn sm dark" data-ps="runq"' + (busy || !ai ? ' disabled' : '') + '>파일별 순차 작업 시작 (위 조건 그대로)</button><button class="btn sm" data-ps="clearq">목록 비우기</button></div>';
      }
    }
    h += '<details class="more"' + (d.extra ? ' open' : '') + '><summary>추가 요청 (선택)</summary><textarea id="psExtra" data-ps-in="extra" placeholder="예: 2문단에 반론을 넣어 줘. 밑줄 문항을 꼭 하나 넣어 줘.">' + esc(d.extra) + '</textarea></details>';
    h += '<label style="display:flex;gap:8px;align-items:center;margin-top:10px"><input type="checkbox" data-ps-chk="audit"' + (d.audit ? ' checked' : '') + '>최종 AI 검수 (정답을 가린 채 다시 풀어 대조, 호출 1회 추가)</label>';
    h += '<div class="gen-bar" style="margin-top:12px"><span class="hint">' + (d.stage === 'setup' ? '먼저 지문을 설계합니다.' : '조건을 바꾸면 지문부터 다시 만들 수 있습니다.') + '</span><div class="row">' +
      (busy ? '<button class="btn" data-ps="stop">중지</button>' : '') +
      '<button class="btn primary" data-ps="gen"' + (busy || !ai ? ' disabled' : '') + '>' + (d.stage === 'setup' ? '지문 설계하기' : '지문 다시 설계') + '</button></div></div>';
    h += JK.ui.progressHtml(progress) + '</div>';
    // 지문 승인 카드
    if (d.passage) {
      h += '<div class="card"><h2><span class="step">2</span>지문 확인·수정·승인</h2>';
      h += '<input type="text" id="psTitle" data-ps-in="title" value="' + esc(d.title) + '" placeholder="지문 제목">';
      d.passage.texts.forEach((t, i) => {
        h += (t.label ? '<p class="ps-plabel">' + esc(t.label) + '</p>' : '') + '<textarea class="ps-ptext" data-ps-ptext="' + i + '"' + (d.stage !== 'passage' ? ' readonly' : '') + '>' + esc(t.text) + '</textarea>';
      });
      const st = JK.engine.stats(allText(d), g.base);
      h += '<div class="info"><span class="chip">공백 제외 ' + st.chars.toLocaleString() + '자</span><span class="chip">' + st.paragraphs + (st.verse ? '연' : '문단') + '</span>' + (d.passage.model ? '<span class="chip violet">' + esc(d.passage.model) + '</span>' : '') + '</div>';
      if (d.passage.structure.length) h += '<p class="fld">문단 구조</p><ol class="ps-struct">' + d.passage.structure.map((s) => '<li><b>' + esc(s.unit) + '</b> ' + esc(s.role) + ' — ' + esc(s.summary) + '</li>').join('') + '</ol>';
      if (d.passage.intent.length) h += '<p class="fld">출제 의도</p><ul class="ps-struct">' + d.passage.intent.map((s) => '<li>' + esc(s) + '</li>').join('') + '</ul>';
      h += '<div class="gen-bar" style="margin-top:10px"><span class="hint">' + (d.stage === 'passage' ? '고칠 곳을 고친 뒤 승인하면 문항·해설' + (d.audit ? '·검수' : '') + '를 이어서 만듭니다.' : '승인한 지문입니다.') + '</span><div class="row">' +
        (d.stage !== 'passage' ? '<button class="btn" data-ps="reopen"' + (busy ? ' disabled' : '') + '>지문 단계로 돌아가기</button>' : '') +
        '<button class="btn primary" data-ps="approve"' + (busy || !ai ? ' disabled' : '') + '>' + (d.stage === 'passage' ? '승인하고 문항 만들기' : '문항·해설 다시 만들기') + '</button></div></div></div>';
    }
    h += '</section><section>' + resultHtml() + '</section></div>';
    return h;
  }
  function resultHtml() {
    const d = doc;
    if (!d.questions.length) return '<div class="empty"><b>완성된 시험지가 여기에 나타납니다</b>왼쪽에서 조건을 정하고 지문을 설계·승인하면 지문, 문항, 지문 해설, 정답 해설을 2단 시험지로 보여 드립니다.</div>';
    const sum = validate(d);
    let h = '<div class="pane-head"><div class="sumbar" style="margin:0"><span class="chip">전체 ' + sum.total + '문항</span><span class="chip ok">통과 ' + sum.ok + '</span><span class="chip warn">주의 ' + sum.warn + '</span><span class="chip fail">실패 ' + sum.fail + '</span>' + (d.auditDone ? '<span class="chip blue">독립 검수 완료</span>' : '') + '</div>' +
      '<div class="toolbar"><span>본문</span><button class="btn sm" data-ps="font" data-val="-0.5">−</button><b>' + d.fontSize + 'pt</b><button class="btn sm" data-ps="font" data-val="0.5">+</button>' +
      '<button class="btn sm dark" data-ps="print">인쇄·PDF</button><button class="btn sm" data-ps="hwpx">HWPX</button><button class="btn sm" data-ps="json">JSON</button><button class="btn sm" data-ps="studio">출제실로 보내기</button></div></div>';
    if (d.underlineMissing && d.underlineMissing.length) h += '<div class="note" style="margin-bottom:8px">지문에서 찾지 못한 밑줄 구절: ' + esc(d.underlineMissing.join(', ')) + ' — 문항 수정에서 고쳐 주세요.</div>';
    // 문항별 검증·수정
    h += '<div class="sec"><div class="sec-head"><h3>문항 검증</h3><span class="hint">근거 인용·밑줄 위치·정답 수를 검사합니다</span></div>' + d.questions.map((q, i) => '<div class="item"><div class="item-no">' + (i + 1) + '</div><div class="item-body"><p class="item-stem">' + esc(q.stem) + '</p></div><div class="item-foot">' +
      (q.checks || []).map((c) => '<span class="chip ' + c.level + '" title="' + esc(c.msg) + '">' + esc(c.msg.length > 40 ? c.msg.slice(0, 40) + '…' : c.msg) + '</span>').join('') +
      '<span class="sp"></span><button class="btn sm" data-ps="edit" data-idx="' + i + '">수정</button><button class="btn sm danger" data-ps="del" data-idx="' + i + '">삭제</button></div></div>').join('') + '</div>';
    h += '<div class="sheet-wrap"><div style="zoom:.8">' + sheetHtml(d) + '</div></div>';
    return h;
  }
  function sheetHtml(d) {
    const ds = (ctxRef && ctxRef.settings && ctxRef.settings.design) || {};
    const g = gOf(d.genre);
    const pair = d.passage.texts.length > 1;
    const used = {};
    let body = '<p class="ps-lead">[1~' + d.questions.length + '] ' + (pair ? '(가), (나)를 읽고 물음에 답하시오.' : '다음 글을 읽고 물음에 답하시오.') + '</p>';
    d.passage.texts.forEach((t) => {
      body += (t.label ? '<p class="ps-plabel">' + esc(t.label) + '</p>' : '');
      const paras = t.text.split(/\n\s*\n+/).map((p) => p.trim()).filter(Boolean);
      body += '<div class="sh-passage' + (g.verse ? ' verse' : '') + '">' + paras.map((p) => '<p>' + p.split('\n').map((line) => piecesHtml(pieces(line, d.underlines, used))).join(g.verse ? '<br>' : ' ') + '</p>').join('') + '</div>';
    });
    d.questions.forEach((q, i) => {
      body += '<div class="sh-q"><p class="sh-stem"><b>' + (i + 1) + '.</b> ' + esc(q.stem) + '</p>' +
        (q.boogi ? '<div class="sh-boogi"><span>보 기</span>' + q.boogi.split('\n').map((l) => '<p>' + esc(l) + '</p>').join('') + '</div>' : '') +
        '<ol class="sh-choices">' + q.choices.map((c, k) => '<li>' + C[k] + ' ' + esc(c.text) + '</li>').join('') + '</ol></div>';
    });
    if (d.passageExplanation.length) body += '<h2 class="sh-sec sh-anshead"><span>지문 해설</span></h2><div class="ps-explain">' + d.passageExplanation.map((x) => '<p><b>[' + esc(x.label) + ']</b> ' + esc(x.text) + '</p>').join('') + '</div>';
    body += '<h2 class="sh-sec sh-anshead"><span>정답과 해설</span></h2>' + d.questions.map((q, i) => '<div class="sh-q"><p class="sh-ans"><b>' + (i + 1) + '. [정답] ' + (C[q.answer - 1] || '?') + '</b> ' + esc(q.explanation || '') + '</p>' +
      q.choices.map((c, k) => (c.analysis ? '<p class="sh-ans">' + C[k] + ' ' + esc(c.analysis) + (c.quote ? ' 〔근거〕 “' + esc(c.quote) + '”' : '') + '</p>' : '')).join('') + '</div>').join('');
    return '<div class="sheet paper-' + (ds.paper === 'B4' ? 'B4' : 'A4') + ' cols-2 ps-sheet" style="--accent:' + esc(ds.accent || '#b4532a') + ';font-size:' + d.fontSize + 'pt">' +
      '<header class="sh-head"><div class="sh-meta"><span>' + esc(ds.academy || JK.BRAND) + '</span><span>' + esc(ds.header || '국어 영역') + '</span></div><h1>' + esc(d.title || '지문 제작') + '</h1></header>' +
      '<div class="sh-body">' + body + '</div><footer class="sh-foot">' + esc(ds.footer || JK.BRAND) + '</footer></div>';
  }
  function hwpBlocks(d) {
    const ds = (ctxRef && ctxRef.settings && ctxRef.settings.design) || {};
    const g = gOf(d.genre);
    const B = [];
    const P = (p, runs, extra) => B.push(Object.assign({ p, runs }, extra || {}));
    const used = {};
    P('c', [{ t: [ds.academy || JK.BRAND, ds.header || '국어 영역'].join('  ·  '), s: 'small' }]);
    P('n', [{ t: '[1~' + d.questions.length + '] ' + (d.passage.texts.length > 1 ? '(가), (나)를 읽고 물음에 답하시오.' : '다음 글을 읽고 물음에 답하시오.'), s: 'b' }]);
    d.passage.texts.forEach((t) => {
      if (t.label) P('n', [{ t: t.label, s: 'b' }]);
      t.text.split(/\n\s*\n+/).map((p) => p.trim()).filter(Boolean).forEach((para) => {
        if (g.verse) { para.split('\n').forEach((line) => P('i', piecesRuns(pieces(line, d.underlines, used)))); P('n', [{ t: '' }]); }
        else P('n', [{ t: '  ' }].concat(piecesRuns(pieces(para.replace(/\n/g, ' '), d.underlines, used))));
      });
    });
    P('n', [{ t: '' }]);
    d.questions.forEach((q, i) => {
      P('n', [{ t: (i + 1) + '. ', s: 'b' }, { t: q.stem }]);
      if (q.boogi) { P('i', [{ t: '< 보 기 >', s: 'b' }]); q.boogi.split('\n').forEach((l) => P('i', [{ t: l }])); }
      q.choices.forEach((c, k) => P('i', [{ t: C[k] + ' ' + c.text }]));
      P('n', [{ t: '' }]);
    });
    if (d.passageExplanation.length) { P('n', [{ t: '■ 지문 해설', s: 'sec' }], { pageBreak: true }); d.passageExplanation.forEach((x) => P('n', [{ t: '[' + x.label + '] ', s: 'b' }, { t: x.text }])); }
    P('n', [{ t: '■ 정답과 해설', s: 'sec' }], d.passageExplanation.length ? {} : { pageBreak: true });
    d.questions.forEach((q, i) => {
      P('a', [{ t: (i + 1) + '. [정답] ' + (C[q.answer - 1] || '?') + ' ', s: 'rb' }, { t: q.explanation || '', s: 'r' }]);
      q.choices.forEach((c, k) => { if (c.analysis) P('a', [{ t: C[k] + ' ' + c.analysis + (c.quote ? ' 〔근거〕 “' + c.quote + '”' : ''), s: 'r' }]); });
    });
    P('n', [{ t: '' }]); P('c', [{ t: ds.footer || JK.BRAND, s: 'small' }]);
    return B;
  }

  // ---------- 수정 창 ----------
  function openEdit(i) {
    const q = doc.questions[i];
    if (!q) return;
    let f = '<h2>' + (i + 1) + '번 문항 수정</h2><p class="hint">저장하면 근거·밑줄·정답 수를 다시 검사합니다. 밑줄 표지는 아래 칸에서 고칩니다.</p>';
    f += '<label class="fld">발문</label><textarea id="psEStem" rows="2">' + esc(q.stem) + '</textarea>';
    f += '<label class="fld">&lt;보기&gt; (없으면 비움)</label><textarea id="psEBoogi" rows="3">' + esc(q.boogi) + '</textarea>';
    f += '<label class="fld">선지 (왼쪽 동그라미가 정답)</label><div id="psERows">' + q.choices.map((c, k) => '<div class="ch-row"><input type="radio" name="psMk" value="' + k + '"' + (c.isCorrect ? ' checked' : '') + ' aria-label="' + (k + 1) + '번 정답"><textarea data-f="text" rows="2">' + esc(c.text) + '</textarea><div class="sub"><input type="text" data-f="analysis" placeholder="판단 이유" value="' + esc(c.analysis) + '"><input type="text" data-f="quote" placeholder="근거(지문 그대로)" value="' + esc(c.quote) + '"></div></div>').join('') + '</div>';
    f += '<label class="fld">정답 해설</label><textarea id="psEExpl" rows="3">' + esc(q.explanation) + '</textarea>';
    f += '<label class="fld">밑줄 표지 (한 줄에 하나: ㉠ | 지문 구절 그대로)</label><textarea id="psEUnder" rows="3">' + esc(doc.underlines.map((u) => u.mark + ' | ' + u.text).join('\n')) + '</textarea>';
    f += '<div class="modal-foot"><button class="btn" data-psm="close">취소</button><button class="btn primary" data-psm="save" data-idx="' + i + '">저장</button></div>';
    const box = JK.ui.openModal(f, { wide: true });
    box.addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-psm]');
      if (!b) return;
      if (b.dataset.psm === 'close') { JK.ui.closeModal(); return; }
      q.stem = $('#psEStem').value.trim(); q.boogi = $('#psEBoogi').value.trim(); q.explanation = $('#psEExpl').value.trim();
      q.choices = Array.from(document.querySelectorAll('#psERows .ch-row')).map((r) => ({ text: $('[data-f=text]', r).value.trim(), analysis: $('[data-f=analysis]', r).value.trim(), quote: $('[data-f=quote]', r).value.trim(), isCorrect: $('input[name=psMk]', r).checked }));
      q.answer = q.choices.findIndex((c) => c.isCorrect) + 1;
      q.checks = (q.checks || []).filter((c) => c.id !== 'solver');
      doc.underlines = $('#psEUnder').value.split('\n').map((l) => l.split('|')).filter((p) => p.length >= 2 && p[1].trim()).map((p) => ({ mark: p[0].trim(), text: p.slice(1).join('|').trim() }));
      JK.ui.closeModal(); touch(); draw(); toast('문항을 고쳤습니다.');
    });
  }

  // ---------- 이벤트 ----------
  function readPassageEdits() {
    if (!doc.passage) return;
    document.querySelectorAll('[data-ps-ptext]').forEach((ta) => { const t = doc.passage.texts[Number(ta.dataset.psPtext)]; if (t && !ta.readOnly) t.text = ta.value; });
  }
  function bind(box) {
    box.addEventListener('click', async (ev) => {
      const el = ev.target.closest('[data-ps]');
      if (!el) return;
      const a = el.dataset.ps;
      if (a === 'set') {
        const k = el.dataset.key; let v = el.dataset.val;
        if (k === 'count') v = Number(v);
        doc[k] = v;
        if (k === 'genre' && !gOf(v).pair) doc.structure = 'single';
        touch(); draw();
      } else if (a === 'new') { if (doc.questions.length || doc.passage) await saver.flush(); doc = newDoc(); progress = []; draw(); }
      else if (a === 'gen') { readPassageEdits(); if (doc.passage && !confirm('지금 지문과 문항을 버리고 지문을 다시 설계할까요?')) return; runPassage(); }
      else if (a === 'approve') { if (doc.stage !== 'passage' && !confirm('문항·해설을 다시 만들까요? 지금 문항은 바뀝니다.')) return; runRest(); }
      else if (a === 'reopen') { if (!confirm('지문 단계로 돌아가면 문항과 해설을 지웁니다. 계속할까요?')) return; doc.stage = 'passage'; doc.questions = []; doc.underlines = []; doc.passageExplanation = []; doc.auditDone = false; touch(); draw(); }
      else if (a === 'stop') { stopReq = true; toast('지금 단계까지만 하고 멈춥니다.'); }
      else if (a === 'font') { doc.fontSize = Math.max(8, Math.min(11, doc.fontSize + Number(el.dataset.val))); touch(); draw(); }
      else if (a === 'edit') openEdit(Number(el.dataset.idx));
      else if (a === 'del') { if (confirm('이 문항을 지울까요?')) { doc.questions.splice(Number(el.dataset.idx), 1); touch(); draw(); } }
      else if (a === 'print') JK.exporter.print(sheetHtml(doc), { paper: (ctxRef.settings.design || {}).paper, title: doc.title || '지문 제작' });
      else if (a === 'hwpx') {
        try { await JK.exporter.hwpx({ title: doc.title || '지문 제작', paper: (ctxRef.settings.design || {}).paper || 'A4', cols: 2, blocks: hwpBlocks(doc) }, doc.title || '지문 제작'); toast('HWPX를 내려받았습니다. 밑줄 구절은 밑줄 글자로 들어갑니다.'); }
        catch (e) { toast('실패: ' + e.message); }
      } else if (a === 'json') {
        JK.exporter.json({ schema: 'jinkuk.passage/v1', brand: JK.BRAND, exportedAt: new Date().toISOString(), conditions: { mode: doc.mode, genre: gOf(doc.genre).name, structure: doc.structure, level: lvOf(doc.level).name, length: LENGTHS[doc.length], count: doc.count, degree: doc.mode === 'new' ? null : dgOf(doc.degree).name, topic: doc.topic }, passage: doc.passage, underlines: doc.underlines, questions: doc.questions, passageExplanation: doc.passageExplanation, audit: doc.auditDone }, doc.title || '지문 제작');
      } else if (a === 'studio') {
        ctxRef.sendToStudio({ title: doc.title, passage: doc.passage.texts.map((t) => (t.label ? t.label + '\n' : '') + t.text).join('\n\n'), genre: gOf(doc.genre).base });
      } else if (a === 'runq') runQueue();
      else if (a === 'clearq') { queue = []; draw(); }
      else if (a === 'openq') { const d2 = await JK.store.load(el.dataset.id); if (d2) { doc = d2; progress = []; draw(); } }
    });
    box.addEventListener('input', (ev) => {
      const t = ev.target;
      if (t.dataset && t.dataset.psIn) { doc[t.dataset.psIn] = t.value; touch(); }
      else if (t.dataset && t.dataset.psPtext != null) { const p = doc.passage.texts[Number(t.dataset.psPtext)]; if (p) { p.text = t.value; touch(); } }
    });
    box.addEventListener('change', async (ev) => {
      const t = ev.target;
      if (t.dataset && t.dataset.psChk) { doc[t.dataset.psChk] = t.checked; touch(); return; }
      if (t.id === 'psFile' && t.files && t.files[0]) {
        const f = t.files[0];
        try { toast(f.name + ' 읽는 중…'); const r = await JK.ui.readFileText(f, { mode: 'passage' }); doc.source = r.text; if (!doc.title) doc.title = f.name.replace(/\.[^.]+$/, ''); touch(); draw(); toast(f.name + ' 을(를) 불러왔습니다.'); }
        catch (e) { toast('불러오기 실패: ' + e.message); }
      }
      if (t.id === 'psFiles' && t.files && t.files.length) {
        const files = Array.from(t.files).slice(0, 20);
        for (const f of files) {
          try { const r = await JK.ui.readFileText(f, { mode: 'passage' }); queue.push({ name: f.name, text: r.text, state: r.text.trim().length >= 40 ? 'wait' : 'fail', msg: r.text.trim().length >= 40 ? '' : '글자가 너무 적음' }); }
          catch (e) { queue.push({ name: f.name, text: '', state: 'fail', msg: e.message }); }
        }
        draw(); toast(files.length + '개 파일을 목록에 넣었습니다.');
      }
    });
  }

  JK.registerRoom({
    id: 'passage', name: '지문 제작실', icon: '筆', group: '출제', order: 20, kinds: ['passage'],
    render(main, ctx) { mainEl = main; ctxRef = ctx; if (!doc) doc = newDoc(); draw(); },
    openDoc(d, ctx) { ctxRef = ctx; doc = Object.assign(newDoc(), d); progress = []; validate(doc); draw(); },
  });
  JK.passageRoom = { get doc() { return doc; }, sheetHtml: () => sheetHtml(doc), hwpBlocks: () => hwpBlocks(doc), runPassage, runRest, validate: () => validate(doc), save: () => saver.flush() };
})();
