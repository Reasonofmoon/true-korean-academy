// 진국어연구소 · 주석실 (주석 교재·행간주: 원문 구간별 주석, 현대어 풀이, 형광펜, 보충, 작품 정리)
(function () {
  'use strict';
  const JK = window.JK;
  const { esc, toast } = JK.ui;

  // ---------- 기준 데이터 ----------
  const GENRES = [
    { id: 'AUTO', name: '자동 판별' },
    { id: 'CLASSIC_POETRY', name: '고전 시가', verse: true },
    { id: 'MODERN_POETRY', name: '현대시', verse: true },
    { id: 'CLASSIC_NOVEL', name: '고전 소설' },
    { id: 'MODERN_NOVEL', name: '현대 소설' },
    { id: 'READING', name: '비문학' },
    { id: 'GRAMMAR', name: '문법' },
    { id: 'TALK', name: '화법·작문' },
  ];
  const SUBS = ['선택 안 함', '고려가요', '시조', '가사', '악장', '경기체가'];
  const DENSITY = [
    { id: 'core', name: '핵심만', min: 0, max: 1 },
    { id: 'brief', name: '간결', min: 1, max: 2 },
    { id: 'normal', name: '보통', min: 2, max: 3 },
    { id: 'rich', name: '풍부', min: 3, max: 5 },
    { id: 'dense', name: '촘촘', min: 5, max: 7 },
  ];
  const STYLES = [
    { id: 'textbook', name: '교재형 아랫주', desc: '원문 아래에 짧고 정확한 개조식 주석' },
    { id: 'tutor', name: '과외식 해설형', desc: '쉬운 말 설명과 예시 한 개' },
    { id: 'blank', name: '행간주 빈칸 복습형', desc: '주석 속 핵심어를 빈칸으로, 정답은 끝에' },
    { id: 'exam', name: '필기용 출제포인트형', desc: '시험에 나오는 지점과 한 줄 핵심 중심' },
    { id: 'talk', name: '화작 지문 세부 분석형', desc: '발화·문장별 전략과 의도 분석' },
  ];
  const LAYERS = { meaning: '뜻', device: '표현', exam: '출제', vocab: '어휘', context: '배경' };
  const HL = { yellow: '노랑', green: '초록', pink: '분홍', blue: '파랑' };
  const CATS = ['개념', '어휘', '표현법', '화자', '정서', '인물', '사건', '갈등', '서술', '구성', '수업'];
  const genreOf = (id) => GENRES.find((g) => g.id === id) || GENRES[5];
  const densityOf = (id) => DENSITY.find((d) => d.id === id) || DENSITY[2];
  const styleOf = (id) => STYLES.find((s) => s.id === id) || STYLES[0];

  // ---------- 방 상태 ----------
  const st = {
    doc: null, ctx: null, pane: 'preview', busy: false, progress: [], saveState: '',
    batch: { items: [], running: false, stop: false },
  };
  let saver = null;

  function newDoc() {
    return {
      id: JK.ui.uid('an'), kind: 'annotation', title: '', author: '', genreSel: 'AUTO', subGenre: '선택 안 함',
      density: 'normal', exclude: true, style: 'textbook', extra: '', source: '', refs: [],
      autoHighlight: true, status: 'empty', data: null, engine: '', model: '', warnings: [], coverage: null,
      removedQuestions: '', passage: '', itemCount: 0,
    };
  }
  function touch() {
    const d = st.doc;
    if (!d || (!d.source.trim() && !d.data)) return;
    d.itemCount = d.data ? d.data.blocks.length : 0;
    if (!saver) saver = JK.autosaver(() => st.doc, (s) => { st.saveState = s; const el = document.getElementById('an-save'); if (el) el.textContent = s; });
    saver.touch();
  }

  // ---------- 원문 다루기 ----------
  // 원문에 섞인 문항·선택지·정답을 빼고, 뺀 내용은 참고로 돌려준다
  function stripQuestions(text) {
    const lines = String(text || '').replace(/\r/g, '').split('\n');
    const keep = [], removed = [];
    let inBoogi = false, inQuestion = false;
    for (const line of lines) {
      const t = line.trim();
      const isQ = /^\d{1,2}\s*[.)]\s*\S/.test(t) && /(\?|것은|고르시오|쓰시오|서술하시오|설명하시오|답하시오)/.test(t);
      const isChoice = /^[①②③④⑤]/.test(t);
      const isAns = /^(\[\s*(정답|해설|풀이)\s*\]|(정답|해설)\s*[:：])/.test(t);
      if (/^[<〈]\s*보\s*기\s*[>〉]/.test(t)) { inBoogi = true; removed.push(line); continue; }
      if (isQ) { inQuestion = true; inBoogi = false; removed.push(line); continue; }
      if (isChoice || isAns) { removed.push(line); inBoogi = false; continue; }
      if (inBoogi) { if (!t) inBoogi = false; else { removed.push(line); continue; } }
      if (inQuestion && !t) { inQuestion = false; keep.push(line); continue; }
      if (inQuestion && t.length < 60 && !/[.다]$/.test(t)) { removed.push(line); continue; }
      inQuestion = false;
      keep.push(line);
    }
    return { body: keep.join('\n').replace(/\n{3,}/g, '\n\n').trim(), removed: removed.join('\n').trim() };
  }
  function bodyOf(d) {
    if (!d.exclude) return { body: d.source.trim(), removed: '' };
    return stripQuestions(d.source);
  }
  function resolveGenre(d, body) {
    if (d.genreSel !== 'AUTO') return d.genreSel;
    const det = JK.engine.detectGenre(body);
    if (det.genre === 'POETRY') return det.sub === '고전' ? 'CLASSIC_POETRY' : 'MODERN_POETRY';
    if (det.genre === 'NOVEL') return /하더라|이르되|가로되|하였더라|하니라/.test(body) ? 'CLASSIC_NOVEL' : 'MODERN_NOVEL';
    if (det.genre === 'GRAMMAR') return 'GRAMMAR';
    if (['SPEECH', 'WRITING', 'SPEECH_WRITING', 'MEDIA', 'SPEECH_LANG'].includes(det.genre)) return 'TALK';
    return 'READING';
  }
  const engineGenre = (g) => (genreOf(g).verse ? 'POETRY' : 'READING');

  // 공백·따옴표를 뺀 글자와 원래 위치 대응표
  function squashMap(s) {
    const chars = [], map = [];
    for (let i = 0; i < s.length; i++) {
      if (/[\s\u200b“”"‘’'`「」『』<>〈〉()[\]]/.test(s[i])) continue;
      chars.push(s[i]); map.push(i);
    }
    return { str: chars.join(''), map };
  }
  // 블록 근거 대조, 원문 커버율, 빠진 구간, 문단 바뀜 표시
  function checkCoverage(d) {
    if (!d.data) { d.coverage = null; return; }
    const body = d.passage || '';
    const P = squashMap(body);
    const covered = new Uint8Array(P.str.length);
    let cursor = 0, prevEnd = -1;
    const mismatch = [], order = [];
    d.data.blocks.forEach((b) => {
      b.found = JK.engine.evidenceFound(b.sourceQuote, body);
      const q = squashMap(b.sourceQuote || '').str;
      b.newPara = false;
      if (q.length < 2) { mismatch.push(b.id); return; }
      let idx = P.str.indexOf(q, cursor);
      if (idx < 0) { idx = P.str.indexOf(q); if (idx >= 0) order.push(b.id); }
      if (idx < 0) { mismatch.push(b.id); return; }
      for (let k = idx; k < idx + q.length; k++) covered[k] = 1;
      const startO = P.map[idx];
      if (prevEnd >= 0 && startO > prevEnd && /\n\s*\n/.test(body.slice(prevEnd, startO))) b.newPara = true;
      if (idx >= cursor) { cursor = idx + q.length; prevEnd = P.map[idx + q.length - 1] + 1; }
    });
    let n = 0;
    const missing = [];
    for (let i = 0; i < covered.length; i++) {
      if (covered[i]) { n++; continue; }
      let j = i;
      while (j < covered.length && !covered[j]) j++;
      if (j - i >= 4 && missing.length < 10) {
        const seg = body.slice(P.map[i], P.map[j - 1] + 1).replace(/\s+/g, ' ').trim();
        missing.push(seg.length > 50 ? seg.slice(0, 50) + '…' : seg);
      }
      i = j - 1;
    }
    d.coverage = { pct: P.str.length ? Math.round((n / P.str.length) * 1000) / 10 : 0, missing, mismatch, order };
  }

  // ---------- AI 없이 만드는 뼈대 ----------
  function skeleton(d, body, genre) {
    const seg = JK.engine.segment(body, engineGenre(genre));
    const units = seg.units.length ? seg.units : [{ text: body }];
    return {
      genre: genreOf(genre).name, title: d.title, author: d.author,
      blocks: units.map((u, i) => ({ id: 'b' + (i + 1), sourceQuote: u.text, notes: [], ruby: [], highlight: null, keyPoint: '', supportIds: [] })),
      supportSections: [], contentSummary: { overview: '', structure: [], theme: '', teachingPoints: [] }, blanks: [],
    };
  }

  // ---------- 모의 AI 견본 (원문을 실제로 블록으로 나눈다) ----------
  function mockData(d, body, genre) {
    const sk = skeleton(d, body, genre);
    const kws = JK.engine.keywords(body, 14).map((k) => k.word);
    const dens = densityOf(d.density);
    const per = Math.max(1, Math.min(3, Math.round((dens.min + dens.max) / 2)));
    const verse = genreOf(genre).verse;
    const blanks = [];
    sk.blocks.forEach((b, i) => {
      const kw = kws.find((w) => b.sourceQuote.includes(w)) || '';
      const short = b.sourceQuote.length > 14 ? b.sourceQuote.slice(0, 14) + '…' : b.sourceQuote;
      const pool = [
        { layer: 'meaning', text: kw ? '이 구간은 ‘' + kw + '’을(를) 중심으로 뜻을 펼친다.' : '‘' + short + '’의 뜻을 앞뒤 흐름과 이어 읽는다.' },
        { layer: 'device', text: verse ? '행의 길이와 반복이 만드는 리듬에 주목한다.' : '앞 문장과의 관계(부연·대조·인과)를 확인한다.' },
        { layer: 'exam', text: '시험에서는 이 구간의 핵심 의미를 다른 말로 바꾼 선지로 묻기 쉽다.' },
      ];
      b.notes = pool.slice(0, per);
      if (kw && i % 2 === 0) b.ruby = [{ word: kw, modernMeaning: '(모의 풀이) ‘' + kw + '’의 뜻을 여기에 적는다' }];
      b.highlight = i % 3 === 0 ? ['yellow', 'green', 'pink', 'blue'][(i / 3) % 4] : null;
      b.keyPoint = i % 2 === 0 ? (kw ? '‘' + kw + '’이(가) 이 구간의 열쇠말' : '흐름을 잇는 구간') : '';
      b.supportIds = i % 4 === 0 ? ['s' + ((i / 4) % 3 + 1)] : [];
      if (d.style === 'blank' && kw) blanks.push({ blockId: b.id, answer: kw });
    });
    sk.supportSections = kws.slice(0, 3).map((w, k) => ({
      id: 's' + (k + 1), category: ['개념', '어휘', '표현법'][k], title: w,
      summary: '‘' + w + '’에 대한 보충 설명(모의 견본)입니다.',
      items: ['원문에서 ' + (body.split(w).length - 1) + '회 나온다.', '앞뒤 구간과 함께 읽는다.'],
    }));
    const seg = JK.engine.segment(body, engineGenre(genre));
    sk.contentSummary = {
      overview: '(모의 견본) ‘' + (seg.units[0] ? seg.units[0].text : '') + '’로 시작하는 글이다.',
      structure: seg.paragraphs.map((p) => p.label + ': ' + (p.sentences[0] || '').slice(0, 30)),
      theme: kws.slice(0, 3).join(' · '),
      teachingPoints: ['핵심어 ‘' + (kws[0] || '') + '’의 쓰임', '구간 사이의 관계', '표현상 특징'],
    };
    sk.blanks = blanks;
    return sk;
  }

  // ---------- 프롬프트 (진국어연구소 신규 작성) ----------
  const GENRE_RULE = {
    CLASSIC_POETRY: '고어·한자어는 ruby 에 빠짐없이 현대어 풀이를 단다. 화자의 처지·정서·태도, 표현(대구·반복·설의·영탄), 하위 갈래의 관습(시조 3장 구성, 가사의 4음보 연속체, 고려가요 후렴구, 악장의 송축, 경기체가의 감탄 후렴)을 짚는다. 블록은 1행(또는 시조 1장) 단위.',
    MODERN_POETRY: '시어의 함축 의미, 심상(시각·청각 등), 화자의 태도와 정서 변화, 시상 전개(시간·공간 이동, 수미상관)를 짚는다. 블록은 1~2행 단위.',
    CLASSIC_NOVEL: '고어·한자어 풀이를 ruby 에 단다. 인물의 성격과 행동, 사건 전개, 서술자 개입·요약적 제시·전기적 요소, 배경의 기능을 짚는다. 블록은 1~2문장.',
    MODERN_NOVEL: '인물의 심리와 태도, 갈등의 양상, 서술 시점과 거리, 배경·소재의 기능, 장면 전환을 짚는다. 블록은 1~2문장.',
    READING: '핵심 개념의 정의, 문장 사이 관계(부연·대조·인과·예시), 문단의 중심 내용, 시험에 나올 원리를 짚는다. 블록은 1문장(긴 문장은 절 단위).',
    GRAMMAR: '문법 개념의 정의, 예문에 대한 적용 판단, 헷갈리기 쉬운 예외를 짚는다. 블록은 1문장 또는 예문 1개.',
    TALK: '발화·문장마다 말하기·쓰기 전략(질문, 요약, 재진술, 공감, 자료 활용, 고쳐쓰기)과 의도, 참여자의 역할, 계획의 반영 여부를 짚는다. 블록은 발화 1개 또는 1~2문장.',
  };
  const STYLE_RULE = {
    textbook: '교재형 아랫주: notes 는 짧고 정확한 개조식 한 문장씩.',
    tutor: '과외식 해설형: notes 에 쉬운 말 설명을 쓰고, 블록마다 layer "context" 로 "예를 들어 …" 형식의 예시를 한 개 넣는다.',
    blank: '행간주 빈칸 복습형: 블록당 0~1개, 전체 8~20개의 핵심어를 골라 blanks 에 { blockId, answer } 로 넣는다. answer 는 그 블록 notes 문장 안에 글자 그대로 들어 있어야 한다.',
    exam: '필기용 출제포인트형: layer "exam" 을 우선하고 "시험에서는 …" 형식으로 쓴다. 모든 블록에 keyPoint 를 넣는다.',
    talk: '화작 지문 세부 분석형: 발화·문장마다 layer "device" 로 전략 이름과 효과를, layer "meaning" 으로 의도를 쓴다.',
  };
  const SCHEMA = '{"genre":"갈래","title":"제목","author":"작가","blocks":[{"id":"b1","sourceQuote":"원문에서 글자 그대로 복사한 연속 구간","notes":[{"layer":"meaning|device|exam|vocab|context","text":"주석"}],"ruby":[{"word":"원문 낱말","modernMeaning":"현대어 풀이"}],"highlight":"yellow|green|pink|blue|null","keyPoint":"한 줄 핵심(없으면 빈 문자열)","supportIds":["s1"]}],"supportSections":[{"id":"s1","category":"개념|어휘|표현법|화자|정서|인물|사건|갈등|서술|구성|수업","title":"제목","summary":"설명","items":["확인 항목"]}],"contentSummary":{"overview":"작품 개관","structure":["구성 단계"],"theme":"주제","teachingPoints":["수업·시험 포인트"]},"blanks":[{"blockId":"b1","answer":"빈칸 정답"}]}';

  function buildPrompt(d, body, genre, removed) {
    const dens = densityOf(d.density);
    const system = [
      '당신은 진국어연구소의 국어 주석 교재 집필 연구원입니다. 학생이 원문 옆에 두고 읽는 주석(행간주·아랫주)을 씁니다.',
      '',
      '[공통 규칙]',
      '1. 출력은 아래 JSON 하나뿐입니다. 설명이나 코드 블록 표시를 붙이지 않습니다.',
      '2. blocks 는 원문을 처음부터 끝까지 순서대로, 빠짐없이, 겹치지 않게 나눈 구간입니다. 모든 블록의 sourceQuote 를 이어 붙이면 원문 전체가 되어야 합니다.',
      '3. sourceQuote 는 원문에서 글자 그대로 복사합니다. 고치거나 줄이거나 맞춤법을 바꾸지 않습니다.',
      '4. 블록당 notes 는 ' + dens.min + '~' + dens.max + '개입니다(필기량 ' + dens.name + '). 원문에 없는 사실을 지어내지 않습니다.',
      '5. ruby 는 학생이 모를 만한 고어·한자어·전문어만 넣습니다. word 는 sourceQuote 안의 글자 그대로입니다.',
      '6. highlight 는 꼭 기억할 구간에만(전체의 20~30%) 색을 넣고 나머지는 null 입니다. 노랑=핵심 내용, 초록=표현, 분홍=정서·태도, 파랑=개념·용어.',
      '7. supportSections 는 3~8개, 원문 밖 배경 지식은 널리 알려진 일반 사실만 씁니다. 블록의 supportIds 로 연결합니다.',
      '8. contentSummary 에 작품 개관, 구성 단계, 주제, 수업·시험 포인트(4~6개)를 씁니다.',
      '9. 문체는 "~이다", "~한다"로 끝냅니다.',
      '',
      '[갈래: ' + genreOf(genre).name + (d.subGenre && d.subGenre !== '선택 안 함' && genre === 'CLASSIC_POETRY' ? ' · ' + d.subGenre : '') + ']',
      GENRE_RULE[genre] || GENRE_RULE.READING,
      '',
      '[스타일]',
      STYLE_RULE[d.style] || STYLE_RULE.textbook,
      '',
      '[출력 형식]',
      SCHEMA,
    ].join('\n');
    const user = [];
    if (d.title || d.author) user.push('[작품] ' + [d.title, d.author].filter(Boolean).join(' / '));
    if (removed) user.push('[원문에서 뺀 문항(참고만 하고 주석 대상에 넣지 않음)]\n' + removed.slice(0, 4000));
    (d.refs || []).forEach((r, i) => user.push('[학교 프린트·참고 자료 ' + (i + 1) + (r.name ? ': ' + r.name : '') + '] 필기 내용을 주석에 우선 반영한다.\n' + String(r.text || '').slice(0, 6000)));
    if (d.extra && d.extra.trim()) user.push('[선생님의 추가 요청]\n' + d.extra.trim());
    user.push('[원문]\n' + body);
    return { system, user: user.join('\n\n') };
  }

  function normalizeData(raw, d, genre) {
    const r = raw && typeof raw === 'object' ? (raw.annotation || raw) : {};
    const s = (v) => (v == null ? '' : String(v)).trim();
    const arr = (v) => (Array.isArray(v) ? v : v ? [v] : []);
    const blocks = arr(r.blocks).map((b, i) => ({
      id: s(b.id) || 'b' + (i + 1),
      sourceQuote: s(b.sourceQuote || b.quote || b.text),
      notes: arr(b.notes).map((n) => (typeof n === 'string' ? { layer: 'meaning', text: n } : { layer: LAYERS[n.layer] ? n.layer : 'meaning', text: s(n.text || n.note) })),
      ruby: arr(b.ruby || b.rubyAnnotations).map((x) => ({ word: s(x.word), modernMeaning: s(x.modernMeaning || x.meaning) })),
      highlight: HL[b.highlight] ? b.highlight : null,
      keyPoint: s(b.keyPoint),
      supportIds: arr(b.supportIds).map(s).filter(Boolean),
    })).filter((b) => b.sourceQuote);
    const ids = new Set();
    blocks.forEach((b, i) => { if (ids.has(b.id)) b.id = 'b' + (i + 1) + '_' + i; ids.add(b.id); });
    const cs = r.contentSummary || {};
    return {
      genre: s(r.genre) || genreOf(genre).name, title: s(r.title) || d.title, author: s(r.author) || d.author,
      blocks,
      supportSections: arr(r.supportSections).map((x, i) => ({ id: s(x.id) || 's' + (i + 1), category: s(x.category) || '개념', title: s(x.title), summary: s(x.summary), items: arr(x.items).map(s).filter(Boolean) })),
      contentSummary: { overview: s(cs.overview), structure: arr(cs.structure).map(s).filter(Boolean), theme: s(cs.theme), teachingPoints: arr(cs.teachingPoints).map(s).filter(Boolean) },
      blanks: arr(r.blanks).map((x) => ({ blockId: s(x.blockId), answer: s(x.answer) })).filter((x) => x.blockId && x.answer),
    };
  }
  // AI 응답 직후에만: 빈 주석·풀이 정리
  function dropEmpty(data) {
    data.blocks.forEach((b) => { b.notes = b.notes.filter((n) => n.text); b.ruby = b.ruby.filter((x) => x.word); });
    return data;
  }

  // 문서 하나를 만든다(AI 또는 뼈대). d 를 직접 채운다.
  async function generateDoc(d) {
    const { body, removed } = bodyOf(d);
    if (body.replace(/\s/g, '').length < 10) throw new Error('원문이 너무 짧습니다.');
    const genre = resolveGenre(d, body);
    d.passage = body; d.removedQuestions = removed; d.genre = genre; d.warnings = [];
    if (body.length > 12000) d.warnings.push('원문이 12,000자를 넘어 응답이 끊길 수 있습니다. 나눠서 만드는 것을 권합니다.');
    if (!JK.ai.isOn()) {
      d.data = skeleton(d, body, genre);
      d.engine = 'skeleton'; d.model = '';
      d.warnings.push('AI 연결이 없어 원문을 ' + (genreOf(genre).verse ? '행' : '문장') + ' 단위로 나눈 빈 뼈대를 만들었습니다. 편집 탭에서 주석을 직접 쓰거나, 설정에서 AI를 연결한 뒤 다시 만들어 주세요.');
    } else {
      const pr = buildPrompt(d, body, genre, removed);
      const res = await JK.ai.generateJson(Object.assign(pr, {
        temperature: 0.5,
        meta: { purpose: 'annotate', label: '주석 · ' + (d.title || '제목 없음'), mock: () => mockData(d, body, genre) },
      }));
      d.data = dropEmpty(normalizeData(res.data, d, genre));
      if (!d.data.blocks.length) throw new Error('AI 응답에 주석 블록이 없습니다.');
      d.engine = 'ai'; d.model = res.model || res.provider;
      if (res.switched) d.warnings.push('주 공급자가 응답하지 않아 보조 공급자(' + res.provider + ')로 만들었습니다.');
    }
    d.status = 'draft';
    checkCoverage(d);
    d.itemCount = d.data.blocks.length;
    return d;
  }

  // ---------- 미리보기 (A4 2열) ----------
  function supNumber(d) { const m = {}; (d.data.supportSections || []).forEach((s, i) => { m[s.id] = i + 1; }); return m; }
  function kwList(d) { return d.autoHighlight ? JK.engine.keywords(d.passage || '', 8).map((k) => k.word).filter((w) => w.length >= 2) : []; }
  function markKw(html, kws) {
    kws.forEach((w) => { const e = esc(w); if (e && html.includes(e)) html = html.split(e).join('<mark class="an-kw">' + e + '</mark>'); });
    return html;
  }
  function blankify(text, answers) {
    let t = esc(text);
    answers.forEach((a) => { const e = esc(a); if (e) t = t.split(e).join('<span class="an-blank">(　　　　)</span>'); });
    return t;
  }
  function design() { return (st.ctx && st.ctx.settings && st.ctx.settings.design) || {}; }
  function previewHtml(d, opt) {
    const o = opt || {};
    const data = d.data;
    const ds = design();
    const nums = supNumber(d);
    const kws = kwList(d);
    const blankMap = {};
    (data.blanks || []).forEach((b) => { (blankMap[b.blockId] = blankMap[b.blockId] || []).push(b.answer); });
    const useBlank = d.style === 'blank';
    const left = data.blocks.map((b) => {
      const quote = markKw(esc(b.sourceQuote).replace(/\n/g, '<br>'), kws);
      const ans = useBlank ? (blankMap[b.id] || []) : [];
      const notes = b.notes.filter((n) => n.text);
      const ruby = b.ruby.filter((r) => r.word);
      let h = '<div class="an-blk' + (b.newPara ? ' an-np' : '') + (!o.print && b.found === false ? ' an-miss' : '') + '">';
      h += '<div class="an-src"><span class="' + (b.highlight ? 'an-hl an-hl-' + b.highlight : '') + '">' + quote + '</span>';
      const refs = (b.supportIds || []).map((id) => (nums[id] ? '보충' + nums[id] : '')).filter(Boolean);
      if (refs.length) h += ' <sup class="an-ref">' + refs.join(',') + '</sup>';
      h += '</div>';
      if (ruby.length) h += '<div class="an-ruby">' + ruby.map((r) => '<span><b>' + esc(r.word) + '</b> ' + esc(r.modernMeaning) + '</span>').join('') + '</div>';
      if (notes.length) h += '<div class="an-notes">' + notes.map((n) => '<p><em class="an-lay an-lay-' + n.layer + '">' + LAYERS[n.layer] + '</em>' + (useBlank ? blankify(n.text, ans) : esc(n.text)) + '</p>').join('') + '</div>';
      else if (!o.print) h += '<div class="an-notes an-empty">주석 없음</div>';
      if (b.keyPoint) h += '<p class="an-key">▶ ' + (useBlank ? blankify(b.keyPoint, ans) : esc(b.keyPoint)) + '</p>';
      if (!o.print && b.found === false) h += '<p class="an-warn">원문 대조 실패: 이 구간을 원문에서 찾지 못했습니다.</p>';
      return h + '</div>';
    }).join('');
    const right = (data.supportSections || []).map((s, i) => '<div class="an-card"><div class="an-card-h"><span>보충' + (i + 1) + '</span><em>' + esc(s.category) + '</em></div><b>' + esc(s.title) + '</b>' +
      (s.summary ? '<p>' + esc(s.summary) + '</p>' : '') + (s.items.length ? '<ul>' + s.items.map((x) => '<li>' + esc(x) + '</li>').join('') + '</ul>' : '') + '</div>').join('') ||
      (o.print ? '' : '<p class="hint">보충 내용이 없습니다. 편집 탭에서 추가할 수 있습니다.</p>');
    const cs = data.contentSummary || {};
    let sum = '';
    if (cs.overview || cs.structure.length || cs.theme || cs.teachingPoints.length) {
      sum = '<div class="an-sum"><h2>작품 한눈에 정리</h2>' + (cs.overview ? '<p>' + esc(cs.overview) + '</p>' : '') +
        '<div class="an-sum-grid">' + (cs.structure.length ? '<section><h3>구성</h3><ol>' + cs.structure.map((x) => '<li>' + esc(x) + '</li>').join('') + '</ol></section>' : '') +
        (cs.theme ? '<section><h3>주제</h3><p>' + esc(cs.theme) + '</p></section>' : '') +
        (cs.teachingPoints.length ? '<section><h3>수업·시험 포인트</h3><ul>' + cs.teachingPoints.map((x) => '<li>' + esc(x) + '</li>').join('') + '</ul></section>' : '') + '</div></div>';
    }
    if (useBlank && data.blanks.length) {
      sum += '<div class="an-sum an-anskey"><h2>빈칸 정답</h2><p>' + data.blanks.map((b, i) => '<span>' + (i + 1) + ') ' + esc(b.answer) + '</span>').join('　') + '</p></div>';
    }
    return '<div class="an-sheet" style="--accent:' + esc(ds.accent || '#b4532a') + '">' +
      '<header class="an-head"><div class="an-meta"><span>' + esc(ds.academy || '진국어연구소') + ' · 주석 교재</span><span>' + esc(data.genre || '') + ' · ' + esc(styleOf(d.style).name) + '</span></div>' +
      '<h1>' + esc(data.title || d.title || '제목 없는 작품') + '</h1>' + (data.author || d.author ? '<p class="an-author">' + esc(data.author || d.author) + '</p>' : '') + '</header>' +
      '<div class="an-grid"><div class="an-left">' + left + '</div><aside class="an-right"><h2>함께 알아둘 내용</h2>' + right + '</aside></div>' + sum +
      '<footer class="an-foot">' + esc(ds.footer || '진국어연구소') + '</footer></div>';
  }

  // ---------- HWPX (1단 순서형, 현대어 풀이는 미주) ----------
  function hwpxDoc(d) {
    const data = d.data;
    const ds = design();
    const blocks = [];
    const P = (p, runs) => blocks.push({ p, runs });
    const blankMap = {};
    (data.blanks || []).forEach((b) => { (blankMap[b.blockId] = blankMap[b.blockId] || []).push(b.answer); });
    const hideAns = (t, id) => (d.style === 'blank' ? (blankMap[id] || []).reduce((acc, a) => acc.split(a).join('(　　　　)'), t) : t);
    P('c', [{ t: (ds.academy || '진국어연구소') + ' · 주석 교재 · ' + (data.genre || ''), s: 'small' }]);
    if (data.author || d.author) P('c', [{ t: data.author || d.author, s: 'small' }]);
    P('n', [{ t: '' }]);
    data.blocks.forEach((b, i) => {
      if (b.newPara && i > 0) P('n', [{ t: '' }]);
      const runs = [{ t: b.sourceQuote.replace(/\n/g, ' '), s: b.highlight ? 'u' : 'b' }];
      const ruby = b.ruby.filter((r) => r.word);
      if (ruby.length) runs.push({ note: ruby.map((r) => [{ t: r.word + ' ', s: 'b' }, { t: r.modernMeaning }]) });
      P('n', runs);
      b.notes.filter((n) => n.text).forEach((n) => P('i', [{ t: '[' + LAYERS[n.layer] + '] ', s: 'sec' }, { t: hideAns(n.text, b.id) }]));
      if (b.keyPoint) P('a', [{ t: '▶ ', s: 'rb' }, { t: hideAns(b.keyPoint, b.id), s: 'r' }]);
    });
    if ((data.supportSections || []).length) {
      P('n', [{ t: '' }]); P('n', [{ t: '■ 함께 알아둘 내용', s: 'sec' }]);
      data.supportSections.forEach((s, i) => {
        P('n', [{ t: '보충' + (i + 1) + ' [' + s.category + '] ', s: 'small' }, { t: s.title, s: 'b' }]);
        if (s.summary) P('i', [{ t: s.summary }]);
        s.items.forEach((x) => P('i', [{ t: '· ' + x }]));
      });
    }
    const cs = data.contentSummary || {};
    if (cs.overview || cs.structure.length || cs.theme || cs.teachingPoints.length) {
      P('n', [{ t: '' }]); P('n', [{ t: '■ 작품 한눈에 정리', s: 'sec' }]);
      if (cs.overview) P('i', [{ t: cs.overview }]);
      if (cs.structure.length) { P('n', [{ t: '구성', s: 'b' }]); cs.structure.forEach((x, i) => P('i', [{ t: (i + 1) + '. ' + x }])); }
      if (cs.theme) P('n', [{ t: '주제  ', s: 'b' }, { t: cs.theme }]);
      if (cs.teachingPoints.length) { P('n', [{ t: '수업·시험 포인트', s: 'b' }]); cs.teachingPoints.forEach((x) => P('i', [{ t: '· ' + x }])); }
    }
    if (d.style === 'blank' && data.blanks.length) {
      P('n', [{ t: '' }]); P('n', [{ t: '■ 빈칸 정답', s: 'sec' }]);
      P('a', [{ t: data.blanks.map((b, i) => (i + 1) + ') ' + b.answer).join('   '), s: 'r' }]);
    }
    return { title: data.title || d.title || '주석 교재', paper: 'A4', cols: 1, blocks };
  }

  // ---------- 화면 ----------
  JK.ui.addStyle('room-annotate', `
.an-wrap .studio { grid-template-columns: minmax(340px, 420px) minmax(0, 1fr); }
.an-refs { display: grid; gap: 6px; margin-top: 6px; }
.an-ref-row { display: flex; gap: 6px; align-items: center; font-size: 13px; background: var(--line2); border-radius: 8px; padding: 5px 8px; }
.an-ref-row span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.an-statbar { display: flex; gap: 6px; flex-wrap: wrap; align-items: center; margin-bottom: 10px; }
.an-missing { font-size: 12.5px; color: var(--warn); background: var(--warn-soft); border-radius: 10px; padding: 8px 10px; margin-bottom: 10px; }
.an-missing li { margin-left: 16px; }
.an-sheet { background: #fff; color: #111; width: 210mm; min-height: 297mm; margin: 0 auto; padding: 12mm 11mm; box-shadow: 0 6px 24px rgba(40,25,5,.18); font-family: var(--serif); font-size: 10pt; line-height: 1.65; }
.an-head { border-bottom: 3px double #222; padding-bottom: 6px; margin-bottom: 10px; }
.an-meta { display: flex; justify-content: space-between; font-family: var(--ui); font-size: 8.5pt; color: #555; }
.an-head h1 { text-align: center; font-size: 17pt; margin-top: 4px; }
.an-author { text-align: center; font-family: var(--ui); font-size: 9pt; color: #444; }
.an-grid { display: grid; grid-template-columns: 62fr 38fr; gap: 6mm; }
.an-right { border-left: 1px solid #bbb; padding-left: 5mm; }
.an-right h2, .an-sum h2 { font-family: var(--ui); font-size: 10pt; color: var(--accent); border-bottom: 1px solid var(--accent); padding-bottom: 2px; margin-bottom: 6px; }
.an-blk { margin-bottom: 7px; break-inside: avoid; }
.an-blk.an-np { margin-top: 12px; }
.an-blk.an-miss { outline: 2px dashed #c0392b; outline-offset: 2px; }
.an-src { font-size: 10.6pt; }
.an-hl { padding: 0 1px; }
.an-hl-yellow { background: linear-gradient(transparent 50%, #fff07a 50%); }
.an-hl-green { background: linear-gradient(transparent 50%, #bdf0c4 50%); }
.an-hl-pink { background: linear-gradient(transparent 50%, #ffc8dc 50%); }
.an-hl-blue { background: linear-gradient(transparent 50%, #c4dcff 50%); }
.an-kw { background: none; color: inherit; font-weight: 700; text-decoration: underline; text-decoration-color: var(--accent); text-underline-offset: 2px; }
.an-ref { color: var(--accent); font-family: var(--ui); font-size: 7pt; }
.an-ruby { font-family: var(--ui); font-size: 8pt; color: #1d4f91; display: flex; flex-wrap: wrap; gap: 2px 10px; }
.an-notes { font-family: var(--ui); font-size: 8.5pt; color: #333; border-left: 2px solid var(--accent); padding-left: 6px; margin-top: 2px; line-height: 1.5; }
.an-notes.an-empty { color: #aaa; border-left-style: dashed; }
.an-lay { font-style: normal; font-weight: 700; color: var(--accent); margin-right: 4px; font-size: 7.5pt; }
.an-lay-exam { color: #c00000; } .an-lay-vocab { color: #1d4f91; } .an-lay-device { color: #2f7a5b; } .an-lay-context { color: #6b4fa3; }
.an-key { font-family: var(--ui); font-size: 8.4pt; color: #c00000; font-weight: 700; margin-top: 1px; }
.an-warn { font-family: var(--ui); font-size: 8pt; color: #c0392b; }
.an-blank { color: #c00000; letter-spacing: 1px; }
.an-card { border: 1px solid #ccc; border-radius: 6px; padding: 6px 8px; margin-bottom: 7px; break-inside: avoid; font-family: var(--ui); font-size: 8.4pt; line-height: 1.5; }
.an-card-h { display: flex; justify-content: space-between; color: var(--accent); font-size: 7.5pt; font-weight: 700; }
.an-card-h em { font-style: normal; color: #777; }
.an-card ul { margin: 2px 0 0; padding-left: 14px; }
.an-sum { margin-top: 7mm; border-top: 2px solid #333; padding-top: 3mm; break-inside: avoid; font-size: 9.4pt; }
.an-sum h3 { font-family: var(--ui); font-size: 9pt; margin-bottom: 2px; }
.an-sum-grid { display: grid; grid-template-columns: 1.2fr 1fr 1.3fr; gap: 5mm; margin-top: 4px; }
.an-sum ol, .an-sum ul { margin: 0; padding-left: 16px; }
.an-anskey span { color: #c00000; font-family: var(--ui); font-size: 9pt; }
.an-foot { margin-top: 8mm; border-top: 1px solid #999; padding-top: 3px; text-align: center; font-family: var(--ui); font-size: 8pt; color: #555; }
.an-ed { border: 1px solid var(--line); border-radius: 12px; background: var(--card); padding: 10px 12px; margin-bottom: 10px; }
.an-ed-h { display: flex; gap: 8px; align-items: flex-start; margin-bottom: 6px; }
.an-ed-h b { font-family: var(--serif); font-size: 15px; flex: 1; }
.an-ed-h .an-id { font-family: Consolas, monospace; font-size: 11px; color: var(--mute); }
.an-ed-row { display: grid; grid-template-columns: 90px 1fr 30px; gap: 6px; margin-bottom: 4px; align-items: start; }
.an-ed-row textarea, .an-ed-row select { padding: 5px 8px; font-size: 13px; }
.an-ed-row textarea { min-height: 34px; }
.an-ed-ruby { display: grid; grid-template-columns: 1fr 2fr 30px; gap: 6px; margin-bottom: 4px; }
.an-ed-ruby input { padding: 5px 8px; font-size: 13px; }
.an-ed-meta { display: grid; grid-template-columns: 120px 1fr; gap: 6px; margin-top: 6px; align-items: center; font-size: 13px; }
.an-ed-meta input, .an-ed-meta select, .an-ed-meta textarea { padding: 5px 8px; font-size: 13px; }
.an-sups { display: flex; flex-wrap: wrap; gap: 4px 10px; font-size: 12.5px; }
.an-x { border: 0; background: none; color: var(--fail); font-weight: 700; cursor: pointer; }
.an-sheet-wrap { background: #e9e1d2; border-radius: var(--r); padding: 18px; overflow: auto; max-height: calc(100vh - 170px); }
.an-batch .pg .btn { margin-left: auto; }
@media print { #printRoot .an-sheet { box-shadow: none; padding: 0; width: auto; min-height: 0; margin: 0; } }
`);

  function leftHtml() {
    const d = st.doc;
    const g = d.genreSel;
    const aiOn = JK.ai.isOn();
    return '<div class="card"><h2><span class="step">1</span>원문</h2>' +
      '<div class="cond-grid"><input type="text" data-f="title" placeholder="제목" value="' + esc(d.title) + '"><input type="text" data-f="author" placeholder="작가" value="' + esc(d.author) + '"></div>' +
      '<div class="row" style="margin:8px 0"><button class="btn sm" data-act="pickSrc">파일 불러오기</button><span class="hint">TXT·HWPX는 바로, PDF·이미지는 AI OCR</span></div>' +
      '<textarea data-f="source" rows="10" style="min-height:200px;font-family:var(--serif)" placeholder="주석을 달 원문을 붙여 넣으세요. 시는 연 사이, 산문은 문단 사이를 빈 줄로 띄우면 좋습니다.">' + esc(d.source) + '</textarea>' +
      '<label style="display:flex;gap:6px;align-items:center;margin-top:6px;font-size:13px"><input type="checkbox" data-f="exclude"' + (d.exclude ? ' checked' : '') + '>원문에 섞인 문항·선택지·정답은 빼고 참고로만 쓰기</label></div>' +
      '<div class="card"><h2><span class="step">2</span>조건</h2>' +
      '<div class="cond-grid"><div><label class="fld">갈래</label><select data-f="genreSel">' + GENRES.map((x) => '<option value="' + x.id + '"' + (x.id === g ? ' selected' : '') + '>' + x.name + '</option>').join('') + '</select></div>' +
      '<div><label class="fld">고전 시가 하위</label><select data-f="subGenre"' + (g === 'CLASSIC_POETRY' || g === 'AUTO' ? '' : ' disabled') + '>' + SUBS.map((x) => '<option' + (x === d.subGenre ? ' selected' : '') + '>' + x + '</option>').join('') + '</select></div></div>' +
      '<label class="fld">필기량 (블록당 주석 수)</label><div class="seg">' + DENSITY.map((x) => '<button type="button" data-act="density" data-val="' + x.id + '" class="' + (x.id === d.density ? 'on' : '') + '" title="블록당 ' + x.min + '~' + x.max + '개">' + x.name + ' <span class="hint">' + x.min + '~' + x.max + '</span></button>').join('') + '</div>' +
      '<label class="fld">스타일</label><select data-f="style">' + STYLES.map((x) => '<option value="' + x.id + '"' + (x.id === d.style ? ' selected' : '') + '>' + x.name + ' — ' + x.desc + '</option>').join('') + '</select>' +
      '<label class="fld">학교 프린트·참고 자료 (최대 5개)</label>' +
      '<div class="row"><button class="btn sm" data-act="pickRef">파일 추가</button><button class="btn sm" data-act="pasteRef">글 붙여 넣기</button></div>' +
      '<div class="an-refs">' + (d.refs || []).map((r, i) => '<div class="an-ref-row"><span title="' + esc(r.text.slice(0, 300)) + '">' + esc(r.name || '참고 ' + (i + 1)) + ' · ' + r.text.length.toLocaleString() + '자</span><button class="an-x" data-act="delRef" data-i="' + i + '" aria-label="삭제">✕</button></div>').join('') + '</div>' +
      '<label class="fld">추가 요청</label><textarea data-f="extra" rows="2" placeholder="예) 고1 수업용, 표현법 설명을 자세히">' + esc(d.extra) + '</textarea></div>' +
      '<div class="card"><div class="gen-bar"><div class="gen-sum">' + (aiOn ? '<span class="chip violet">AI 초안</span>' : '<span class="chip warn">AI 없음 · 빈 뼈대로 시작</span>') + '</div>' +
      '<button class="btn primary" data-act="generate"' + (st.busy ? ' disabled' : '') + '>' + (st.busy ? '만드는 중…' : aiOn ? 'AI 주석 초안 만들기' : '뼈대 만들기') + '</button></div>' +
      (aiOn ? '' : '<div class="note">AI가 연결되어 있지 않습니다. 원문을 행·문장 단위 블록으로 나눈 빈 주석 칸을 만들어 직접 쓸 수 있습니다. 설정에서 AI를 연결하면 주석·현대어 풀이·보충·정리를 자동으로 채웁니다.</div>') +
      JK.ui.progressHtml(st.progress) + '</div>' +
      batchHtml();
  }
  function batchHtml() {
    const b = st.batch;
    const word = { wait: '대기', run: '만드는 중', done: '완료', fail: '실패', skip: '건너뜀' };
    const started = b.items.some((x) => x.state !== 'wait');
    return '<div class="card"><h2>여러 작품 순차 작업</h2><p class="hint">파일 여러 개(최대 20)를 넣으면 위 조건으로 차례로 만들어 보관함에 저장합니다. 실패한 파일은 건너뜁니다.</p>' +
      '<div class="row" style="margin-top:8px"><button class="btn sm" data-act="pickBatch"' + (b.running ? ' disabled' : '') + '>파일 선택</button>' +
      (b.running ? '<button class="btn sm" data-act="stopBatch">현재 작품 후 멈춤</button>' : '<button class="btn sm primary" data-act="runBatch"' + (b.items.some((x) => x.state === 'wait') ? '' : ' disabled') + '>' + (started ? '이어서 시작' : '순차 작업 시작') + '</button>') +
      (b.items.length && !b.running ? '<button class="btn sm ghost" data-act="clearBatch">목록 비우기</button>' : '') + '</div>' +
      (b.items.length ? '<div class="progress an-batch">' + b.items.map((x) => '<div class="pg ' + x.state + '">' + (x.state === 'run' ? '<i class="spin"></i>' : '') + '<b>' + esc(x.name) + '</b><span>' + esc(x.msg || word[x.state]) + '</span>' +
        (x.docId ? '<button class="btn sm" data-act="openBatchDoc" data-id="' + esc(x.docId) + '">열기</button>' : '') + '</div>').join('') + '</div>' : '') + '</div>';
  }

  function statBar(d) {
    const data = d.data;
    const notes = data.blocks.reduce((n, b) => n + b.notes.filter((x) => x.text).length, 0);
    const cov = d.coverage || { pct: 0, missing: [], mismatch: [], order: [] };
    const covCls = cov.pct >= 98 ? 'ok' : cov.pct >= 85 ? 'warn' : 'fail';
    const eng = d.engine === 'ai' ? '<span class="chip violet">AI · ' + esc(d.model) + '</span>' : '<span class="chip warn">' + (d.engine === 'skeleton' ? '뼈대' : '직접 작성') + '</span>';
    return '<div class="an-statbar">' + (d.status === 'confirmed' ? '<span class="chip ok">확정본</span>' : '<span class="chip warn">초안</span>') + eng +
      '<span class="chip accent">' + esc(data.genre) + '</span><span class="chip">블록 ' + data.blocks.length + ' · 주석 ' + notes + ' · 풀이 ' + data.blocks.reduce((n, b) => n + b.ruby.length, 0) + ' · 보충 ' + data.supportSections.length + '</span>' +
      '<span class="chip ' + covCls + '" title="블록 원문을 이어 붙였을 때 원문을 덮는 비율">원문 커버율 ' + cov.pct + '%</span>' +
      (cov.mismatch.length ? '<span class="chip fail">대조 실패 ' + cov.mismatch.length + '블록</span>' : '<span class="chip ok">대조 실패 0</span>') + '</div>' +
      (cov.missing.length || cov.mismatch.length || cov.order.length || (d.warnings || []).length || d.removedQuestions
        ? '<div class="an-missing">' + (d.warnings || []).map((w) => '<div>' + esc(w) + '</div>').join('') +
          (cov.missing.length ? '<div><b>블록이 덮지 않은 원문 구간</b><ul>' + cov.missing.map((m) => '<li>' + esc(m) + '</li>').join('') + '</ul></div>' : '') +
          (cov.mismatch.length ? '<div><b>원문에서 찾지 못한 블록</b> ' + esc(cov.mismatch.join(', ')) + '</div>' : '') +
          (cov.order.length ? '<div><b>순서가 어긋난 블록</b> ' + esc(cov.order.join(', ')) + '</div>' : '') +
          (d.removedQuestions ? '<div>원문에서 문항·선택지 ' + d.removedQuestions.split('\n').length + '줄을 빼고 참고로만 썼습니다.</div>' : '') + '</div>'
        : '');
  }

  function editorHtml(d) {
    const data = d.data;
    const sups = data.supportSections;
    const blocks = data.blocks.map((b, i) => {
      const bp = 'data.blocks.' + i;
      return '<div class="an-ed"><div class="an-ed-h"><b>' + esc(b.sourceQuote) + '</b><span class="an-id">' + esc(b.id) + '</span>' +
        (b.found === false ? '<span class="chip fail">대조 실패</span>' : '<span class="chip ok">원문 확인</span>') + '</div>' +
        b.notes.map((n, k) => '<div class="an-ed-row"><select data-bind="' + bp + '.notes.' + k + '.layer">' + Object.entries(LAYERS).map(([v, l]) => '<option value="' + v + '"' + (v === n.layer ? ' selected' : '') + '>' + l + '</option>').join('') + '</select>' +
          '<textarea rows="1" data-bind="' + bp + '.notes.' + k + '.text">' + esc(n.text) + '</textarea><button class="an-x" data-act="delNote" data-b="' + i + '" data-k="' + k + '" aria-label="주석 삭제">✕</button></div>').join('') +
        b.ruby.map((r, k) => '<div class="an-ed-ruby"><input data-bind="' + bp + '.ruby.' + k + '.word" value="' + esc(r.word) + '" placeholder="원문 낱말"><input data-bind="' + bp + '.ruby.' + k + '.modernMeaning" value="' + esc(r.modernMeaning) + '" placeholder="현대어 풀이"><button class="an-x" data-act="delRuby" data-b="' + i + '" data-k="' + k + '" aria-label="풀이 삭제">✕</button></div>').join('') +
        '<div class="row"><button class="btn sm" data-act="addNote" data-b="' + i + '">+ 주석</button><button class="btn sm" data-act="addRuby" data-b="' + i + '">+ 현대어 풀이</button></div>' +
        '<div class="an-ed-meta"><span>한 줄 핵심</span><input data-bind="' + bp + '.keyPoint" value="' + esc(b.keyPoint) + '">' +
        '<span>형광펜</span><select data-bind="' + bp + '.highlight"><option value="">없음</option>' + Object.entries(HL).map(([v, l]) => '<option value="' + v + '"' + (v === b.highlight ? ' selected' : '') + '>' + l + '</option>').join('') + '</select>' +
        '<span>보충 연결</span><div class="an-sups">' + (sups.length ? sups.map((s, k) => '<label><input type="checkbox" data-act="toggleSup" data-b="' + i + '" data-s="' + esc(s.id) + '"' + (b.supportIds.includes(s.id) ? ' checked' : '') + '> 보충' + (k + 1) + ' ' + esc(s.title.slice(0, 12)) + '</label>').join('') : '<span class="hint">보충 내용이 없습니다</span>') + '</div></div></div>';
    }).join('');
    const supEd = sups.map((s, k) => {
      const sp = 'data.supportSections.' + k;
      return '<div class="an-ed"><div class="an-ed-h"><b>보충' + (k + 1) + '</b><span class="an-id">' + esc(s.id) + '</span><button class="an-x" data-act="delSup" data-k="' + k + '">삭제</button></div>' +
        '<div class="an-ed-meta"><span>분류</span><select data-bind="' + sp + '.category">' + CATS.map((c) => '<option' + (c === s.category ? ' selected' : '') + '>' + c + '</option>').join('') + '</select>' +
        '<span>제목</span><input data-bind="' + sp + '.title" value="' + esc(s.title) + '"><span>설명</span><textarea rows="2" data-bind="' + sp + '.summary">' + esc(s.summary) + '</textarea>' +
        '<span>확인 항목<br><small class="hint">한 줄에 하나</small></span><textarea rows="2" data-lines="1" data-bind="' + sp + '.items">' + esc(s.items.join('\n')) + '</textarea></div></div>';
    }).join('');
    const cs = data.contentSummary;
    const blanks = d.style === 'blank'
      ? '<h3 style="margin:14px 0 6px">빈칸 (블록id:정답, 한 줄에 하나)</h3><textarea rows="4" data-blanks="1" style="width:100%">' + esc(data.blanks.map((b) => b.blockId + ':' + b.answer).join('\n')) + '</textarea>' : '';
    return '<div class="row" style="margin-bottom:10px"><button class="btn sm" data-act="recheck">원문 다시 대조</button><span class="hint">고친 내용은 바로 저장됩니다. 확정본을 고치면 초안으로 돌아갑니다.</span></div>' +
      '<h3 style="margin:6px 0">블록 ' + data.blocks.length + '개</h3>' + blocks +
      '<h3 style="margin:14px 0 6px">함께 알아둘 내용</h3>' + supEd + '<button class="btn sm" data-act="addSup">+ 보충 추가</button>' +
      '<h3 style="margin:14px 0 6px">작품 한눈에 정리</h3><div class="an-ed"><div class="an-ed-meta"><span>개관</span><textarea rows="2" data-bind="data.contentSummary.overview">' + esc(cs.overview) + '</textarea>' +
      '<span>구성<br><small class="hint">한 줄에 하나</small></span><textarea rows="3" data-lines="1" data-bind="data.contentSummary.structure">' + esc(cs.structure.join('\n')) + '</textarea>' +
      '<span>주제</span><input data-bind="data.contentSummary.theme" value="' + esc(cs.theme) + '">' +
      '<span>수업·시험 포인트<br><small class="hint">한 줄에 하나</small></span><textarea rows="3" data-lines="1" data-bind="data.contentSummary.teachingPoints">' + esc(cs.teachingPoints.join('\n')) + '</textarea></div></div>' + blanks;
  }

  function paneHtml() {
    const d = st.doc;
    let h = '<div class="pane-head"><div class="tabs"><button type="button" data-act="pane" data-val="preview" class="' + (st.pane === 'preview' ? 'on' : '') + '">미리보기</button>' +
      '<button type="button" data-act="pane" data-val="edit" class="' + (st.pane === 'edit' ? 'on' : '') + '">편집</button></div>';
    if (d.data) {
      h += '<div class="toolbar"><label><input type="checkbox" data-f="autoHighlight"' + (d.autoHighlight ? ' checked' : '') + '>핵심 어휘 자동 표시</label>' +
        (d.status === 'confirmed' ? '<button class="btn sm" data-act="unconfirm">초안으로</button>' : '<button class="btn sm primary" data-act="confirm">최종 확정</button>') +
        '<button class="btn sm dark" data-act="print">인쇄·PDF</button><button class="btn sm" data-act="hwpx">HWPX</button><button class="btn sm" data-act="json">JSON</button></div>';
    }
    h += '</div>';
    if (!d.data) return h + '<div class="empty"><b>아직 주석 초안이 없습니다</b>왼쪽에 원문을 넣고 「' + (JK.ai.isOn() ? 'AI 주석 초안 만들기' : '뼈대 만들기') + '」를 눌러 주세요.</div>';
    h += statBar(d);
    if (st.pane === 'preview') h += '<div class="an-sheet-wrap"><div style="zoom:.8">' + previewHtml(d) + '</div></div>';
    else h += editorHtml(d);
    return h;
  }

  let root = null;
  function paint() {
    if (!root) return;
    root.innerHTML = '<div class="page-head"><div><h1>주석실</h1><p>원문 구간마다 주석·현대어 풀이·형광펜을 달고, 보충 내용과 작품 정리를 붙인 주석 교재를 만듭니다.</p></div>' +
      '<div class="head-actions"><span class="save-state" id="an-save">' + esc(st.saveState) + '</span><button class="btn" data-act="new">새 작업</button></div></div>' +
      '<div class="studio"><section id="an-left">' + leftHtml() + '</section><section id="an-pane">' + paneHtml() + '</section></div>' +
      '<input type="file" id="an-f-src" accept=".txt,.hwpx,.pdf,.png,.jpg,.jpeg,.webp" hidden><input type="file" id="an-f-ref" accept=".txt,.hwpx,.pdf,.png,.jpg,.jpeg,.webp" multiple hidden>' +
      '<input type="file" id="an-f-batch" accept=".txt,.hwpx,.pdf,.png,.jpg,.jpeg,.webp" multiple hidden>';
  }
  const paintLeft = () => { const el = root && root.querySelector('#an-left'); if (el) el.innerHTML = leftHtml(); };
  const paintPane = () => { const el = root && root.querySelector('#an-pane'); if (el) el.innerHTML = paneHtml(); };

  function setPath(obj, p, v) {
    const ks = p.split('.');
    let o = obj;
    for (let i = 0; i < ks.length - 1; i++) { o = o[/^\d+$/.test(ks[i]) ? Number(ks[i]) : ks[i]]; if (o == null) return; }
    o[ks[ks.length - 1]] = v;
  }
  function edited() {
    const d = st.doc;
    if (d.status === 'confirmed') { d.status = 'draft'; toast('확정본을 고쳐서 초안으로 돌아갔습니다. 다시 확정해 주세요.'); }
    touch();
  }

  async function runGenerate() {
    const d = st.doc;
    if (st.busy) return;
    if (!d.source.trim()) { toast('원문을 넣어 주세요.'); return; }
    if (d.data && !confirm('지금 주석을 새 초안으로 바꿀까요? 고친 내용은 사라집니다.')) return;
    st.busy = true;
    st.progress = [{ id: 'g', name: d.title || '현재 원문', state: 'run', msg: JK.ai.isOn() ? 'AI가 주석을 쓰는 중' : '뼈대를 나누는 중' }];
    paintLeft();
    try {
      await generateDoc(d);
      st.progress[0].state = 'done';
      st.progress[0].msg = '블록 ' + d.data.blocks.length + '개 · 커버율 ' + d.coverage.pct + '%';
      st.pane = 'preview';
      touch(); if (saver) await saver.flush();
      toast('주석 초안을 만들었습니다. 미리보기와 원문 대조 결과를 확인해 주세요.');
    } catch (e) {
      st.progress[0].state = 'fail'; st.progress[0].msg = e.message;
      toast('실패: ' + e.message);
    }
    st.busy = false;
    paintLeft(); paintPane();
  }

  async function runBatch() {
    const b = st.batch;
    if (b.running) return;
    b.running = true; b.stop = false;
    paintLeft();
    const base = st.doc;
    for (const it of b.items) {
      if (it.state !== 'wait') continue;
      if (b.stop) break;
      it.state = 'run'; it.msg = '원문 읽는 중'; paintLeft();
      try {
        const r = await JK.ui.readFileText(it.file, { mode: 'passage' });
        const d = Object.assign(newDoc(), {
          title: it.name.replace(/\.[^.]+$/, ''), genreSel: base.genreSel, subGenre: base.subGenre, density: base.density,
          exclude: base.exclude, style: base.style, extra: base.extra, refs: base.refs.slice(), source: r.text,
        });
        it.msg = JK.ai.isOn() ? 'AI가 주석을 쓰는 중' : '뼈대를 나누는 중'; paintLeft();
        await generateDoc(d);
        await JK.store.save(d);
        it.state = 'done'; it.docId = d.id; it.msg = '블록 ' + d.data.blocks.length + ' · 커버율 ' + d.coverage.pct + '% · 보관함 저장';
      } catch (e) { it.state = 'fail'; it.msg = '건너뜀: ' + e.message; }
      paintLeft();
    }
    const stopped = b.stop;
    b.running = false; b.stop = false;
    paintLeft();
    toast(stopped ? '순차 작업을 멈췄습니다. 남은 파일은 「이어서 시작」으로 계속합니다.' : '순차 작업을 마쳤습니다.');
  }

  function attach(el, ctx) {
    el.addEventListener('click', async (ev) => {
      const a = ev.target.closest('[data-act]');
      if (!a || !el.contains(a)) return;
      const act = a.dataset.act, d = st.doc;
      const bi = Number(a.dataset.b);
      if (act === 'new') {
        if (saver) await saver.flush();
        st.doc = newDoc(); st.progress = []; st.saveState = ''; paint();
      } else if (act === 'pickSrc') el.querySelector('#an-f-src').click();
      else if (act === 'pickRef') el.querySelector('#an-f-ref').click();
      else if (act === 'pickBatch') el.querySelector('#an-f-batch').click();
      else if (act === 'pasteRef') {
        if ((d.refs || []).length >= 5) { toast('참고 자료는 5개까지입니다.'); return; }
        JK.ui.openModal('<h2>학교 프린트·참고 자료 붙여 넣기</h2><input type="text" id="an-ref-name" placeholder="이름 (예: 1학기 프린트)"><textarea id="an-ref-text" rows="10" style="margin-top:8px" placeholder="필기·수업 내용을 붙여 넣으세요"></textarea><div class="modal-foot"><button class="btn" data-an-modal="cancel">취소</button><button class="btn primary" data-an-modal="ok">추가</button></div>');
        const m = document.getElementById('modal');
        const h = (e2) => {
          const k = e2.target.closest('[data-an-modal]');
          if (!k) return;
          m.removeEventListener('click', h);
          if (k.dataset.anModal === 'ok') {
            const t = document.getElementById('an-ref-text').value.trim();
            if (t) { d.refs.push({ name: document.getElementById('an-ref-name').value.trim() || '붙여 넣은 자료', text: t }); touch(); }
          }
          JK.ui.closeModal(); paintLeft();
        };
        m.addEventListener('click', h);
      } else if (act === 'delRef') { d.refs.splice(Number(a.dataset.i), 1); touch(); paintLeft(); }
      else if (act === 'density') { d.density = a.dataset.val; touch(); paintLeft(); }
      else if (act === 'generate') runGenerate();
      else if (act === 'pane') { st.pane = a.dataset.val; paintPane(); }
      else if (act === 'confirm') {
        const cov = d.coverage || { pct: 0, mismatch: [] };
        if ((cov.pct < 95 || cov.mismatch.length) && !confirm('원문 커버율 ' + cov.pct + '%, 대조 실패 ' + cov.mismatch.length + '블록입니다. 그래도 확정할까요?')) return;
        d.status = 'confirmed'; d.confirmedAt = new Date().toISOString(); touch(); paintPane(); toast('최종 확정했습니다.');
      } else if (act === 'unconfirm') { d.status = 'draft'; touch(); paintPane(); }
      else if (act === 'print') JK.exporter.print(previewHtml(d, { print: true }), { paper: 'A4', title: d.data.title || d.title || '주석 교재', margin: '10mm 9mm' });
      else if (act === 'hwpx') {
        try { await JK.exporter.hwpx(hwpxDoc(d), (d.data.title || d.title || '주석 교재') + ' 주석'); toast('HWPX를 내려받았습니다. 현대어 풀이는 미주로 들어 있습니다.'); } catch (e) { toast('실패: ' + e.message); }
      } else if (act === 'json') {
        JK.exporter.json({ schema: 'jinkuk.annotation/v1', brand: '진국어연구소', exportedAt: new Date().toISOString(), status: d.status, style: d.style, density: d.density, coverage: d.coverage, source: d.passage, annotation: d.data }, (d.data.title || d.title || '주석 교재') + ' 주석');
      } else if (act === 'addNote') { d.data.blocks[bi].notes.push({ layer: 'meaning', text: '' }); edited(); paintPane(); }
      else if (act === 'delNote') { d.data.blocks[bi].notes.splice(Number(a.dataset.k), 1); edited(); paintPane(); }
      else if (act === 'addRuby') { d.data.blocks[bi].ruby.push({ word: '', modernMeaning: '' }); edited(); paintPane(); }
      else if (act === 'delRuby') { d.data.blocks[bi].ruby.splice(Number(a.dataset.k), 1); edited(); paintPane(); }
      else if (act === 'toggleSup') {
        const s = a.dataset.s;
        const ids = d.data.blocks[bi].supportIds.filter((x) => x !== s);
        if (a.checked) ids.push(s);
        d.data.blocks[bi].supportIds = ids;
        edited();
      } else if (act === 'addSup') {
        const n = d.data.supportSections.reduce((m, s) => Math.max(m, Number(String(s.id).replace(/\D/g, '')) || 0), 0) + 1;
        d.data.supportSections.push({ id: 's' + n, category: '개념', title: '새 보충', summary: '', items: [] }); edited(); paintPane();
      } else if (act === 'delSup') {
        const s = d.data.supportSections.splice(Number(a.dataset.k), 1)[0];
        d.data.blocks.forEach((b) => { b.supportIds = b.supportIds.filter((x) => x !== s.id); }); edited(); paintPane();
      } else if (act === 'recheck') { checkCoverage(d); touch(); paintPane(); toast('원문 커버율 ' + d.coverage.pct + '%'); }
      else if (act === 'runBatch') runBatch();
      else if (act === 'stopBatch') { st.batch.stop = true; toast('지금 작품을 마치면 멈춥니다.'); }
      else if (act === 'clearBatch') { st.batch.items = []; paintLeft(); }
      else if (act === 'openBatchDoc') { if (saver) await saver.flush(); const doc = await JK.store.load(a.dataset.id); if (doc) openDoc(doc, ctx); }
    });
    el.addEventListener('input', (ev) => {
      const t = ev.target, d = st.doc;
      if (t.dataset.f && t.type !== 'checkbox' && t.tagName !== 'SELECT') { d[t.dataset.f] = t.value; touch(); }
      else if (t.dataset.bind && t.tagName !== 'SELECT') {
        setPath(d, t.dataset.bind, t.dataset.lines ? t.value.split('\n').map((x) => x.trim()).filter(Boolean) : t.value);
        edited();
      } else if (t.dataset.blanks) {
        d.data.blanks = t.value.split('\n').map((l) => { const i = l.indexOf(':'); return i > 0 ? { blockId: l.slice(0, i).trim(), answer: l.slice(i + 1).trim() } : null; }).filter((x) => x && x.answer);
        edited();
      }
    });
    el.addEventListener('change', async (ev) => {
      const t = ev.target, d = st.doc;
      if (t.dataset.f && (t.type === 'checkbox' || t.tagName === 'SELECT')) {
        d[t.dataset.f] = t.type === 'checkbox' ? t.checked : t.value; touch();
        if (t.dataset.f === 'genreSel') paintLeft();
        if (t.dataset.f === 'autoHighlight' || t.dataset.f === 'style') paintPane();
      } else if (t.dataset.bind && t.tagName === 'SELECT') {
        setPath(d, t.dataset.bind, t.value || null); edited();
      } else if (t.id === 'an-f-src' && t.files[0]) {
        const f = t.files[0]; t.value = '';
        toast(f.name + ' 을(를) 읽는 중입니다…');
        try {
          const r = await JK.ui.readFileText(f, { mode: 'raw' });
          d.source = r.text; if (!d.title) d.title = f.name.replace(/\.[^.]+$/, ''); touch(); paintLeft(); toast(f.name + ' 을(를) 불러왔습니다.');
        } catch (e) { toast('불러오기 실패: ' + e.message); }
      } else if (t.id === 'an-f-ref' && t.files.length) {
        const files = Array.from(t.files); t.value = '';
        for (const f of files) {
          if (d.refs.length >= 5) { toast('참고 자료는 5개까지입니다.'); break; }
          try { const r = await JK.ui.readFileText(f, { mode: 'raw' }); d.refs.push({ name: f.name, text: r.text }); } catch (e) { toast(f.name + ': ' + e.message); }
        }
        touch(); paintLeft();
      } else if (t.id === 'an-f-batch' && t.files.length) {
        addBatchFiles(Array.from(t.files)); t.value = '';
      }
    });
  }
  function addBatchFiles(files) {
    const room = 20 - st.batch.items.length;
    if (files.length > room) toast('한 번에 20개까지 넣을 수 있습니다.');
    files.slice(0, Math.max(0, room)).forEach((f) => st.batch.items.push({ name: f.name, file: f, state: 'wait', msg: '' }));
    paintLeft();
  }

  function openDoc(doc, ctx) {
    if (ctx) st.ctx = ctx;
    const d = Object.assign(newDoc(), doc);
    if (d.data) { d.data = normalizeData(d.data, d, d.genre || 'READING'); checkCoverage(d); }
    st.doc = d; st.progress = []; st.saveState = '저장됨'; st.pane = 'preview';
    paint();
  }

  JK.registerRoom({
    id: 'annotate', name: '주석실', icon: '註', group: '자료', order: 20, kinds: ['annotation'],
    render(main, ctx) {
      st.ctx = ctx;
      if (!st.doc) st.doc = newDoc();
      main.innerHTML = '';
      root = document.createElement('div');
      root.className = 'an-wrap';
      main.appendChild(root);
      attach(root, ctx);
      paint();
    },
    openDoc,
    // 시험용 내부 도구
    _test: { st, stripQuestions, checkCoverage, generateDoc, previewHtml, hwpxDoc, addBatchFiles, runBatch, mockData, normalizeData },
  });
})();
