// 진국어연구소 · 엔진 (원문 분할, 영역 판별, 연습 모드 생성, 정규화, 검증)
(function () {
  'use strict';
  const JK = window.JK;

  // ---------- 공통 도구 ----------
  const squash = (s) => String(s == null ? '' : s).replace(/[\s\u200b]+/g, '').replace(/[“”"‘’'`「」『』<>〈〉()\[\]]/g, '');
  const clean = (s) => String(s == null ? '' : s).replace(/\r/g, '').trim();
  // 조사 고르기: 마지막 한글 음절의 받침으로 은/는, 으로/로를 정한다
  function finalOf(word) {
    const s = String(word || '');
    for (let i = s.length - 1; i >= 0; i--) {
      const c = s.charCodeAt(i) - 0xac00;
      if (c >= 0 && c < 11172) return c % 28;
    }
    return 0;
  }
  const eunNeun = (w) => (finalOf(w) ? '은' : '는');
  const euroRo = (w) => { const f = finalOf(w); return f && f !== 8 ? '으로' : '로'; };
  function hash(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function rngOf(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function shuffle(arr, rng) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  function bigrams(s) {
    const t = squash(s);
    const set = new Set();
    for (let i = 0; i < t.length - 1; i++) set.add(t.slice(i, i + 2));
    return set;
  }
  function similarity(a, b) {
    const A = bigrams(a), B = bigrams(b);
    if (!A.size || !B.size) return 0;
    let inter = 0;
    for (const x of A) if (B.has(x)) inter++;
    return inter / (A.size + B.size - inter);
  }
  // 근거 인용이 원문에 실제로 있는지 (공백·따옴표 차이는 무시, 중략은 조각별로 확인)
  function evidenceFound(quote, ...sources) {
    const q = clean(quote);
    if (!q) return false;
    const hay = sources.map(squash).join('\n');
    const parts = q.split(/…+|\.{3,}|\(중략\)|\/{1,2}/).map(squash).filter((p) => p.length >= 3);
    if (!parts.length) return false;
    return parts.every((p) => hay.includes(p.replace(/[.。]$/, '')));
  }

  // ---------- 원문 분할 ----------
  function splitSentences(par) {
    return clean(par).replace(/\n+/g, ' ')
      .split(/(?<=[가-힣A-Za-z0-9)\]"”’][.!?]["”’]?)\s+/)
      .map((s) => s.trim()).filter((s) => s.length >= 6);
  }
  function segment(text, genreId) {
    const src = clean(text);
    const verse = genreId === 'POETRY';
    let chunks = src.split(/\n\s*\n+/).map((c) => c.trim()).filter(Boolean);
    if (!verse && chunks.length === 1) {
      const lines = src.split('\n').map((l) => l.trim()).filter(Boolean);
      const avg = lines.reduce((n, l) => n + l.length, 0) / Math.max(1, lines.length);
      if (lines.length > 1 && avg > 45) chunks = lines;
    }
    const unit = verse ? '연' : '문단';
    const paragraphs = chunks.map((c, i) => ({
      index: i, label: (i + 1) + unit, text: c,
      sentences: verse ? c.split('\n').map((l) => l.trim()).filter(Boolean) : splitSentences(c),
    }));
    const units = [];
    paragraphs.forEach((p) => p.sentences.forEach((s, j) => units.push({ text: s, par: p.index, label: p.label, pos: j })));
    return { verse, paragraphs, units };
  }
  function stats(text, genreId) {
    const seg = segment(text, genreId);
    return {
      chars: String(text || '').replace(/\s/g, '').length,
      paragraphs: seg.paragraphs.length,
      units: seg.units.length,
      verse: seg.verse,
    };
  }

  // ---------- 영역 판별 (규칙) ----------
  function countOf(text, words) {
    let n = 0;
    for (const w of words) { let i = 0; while ((i = text.indexOf(w, i)) !== -1) { n++; i += w.length; } }
    return n;
  }
  function detectGenre(text) {
    const src = clean(text);
    if (src.length < 20) return { genre: 'READING', confidence: 0, reasons: ['원문이 짧아 판별하지 않았습니다.'], sub: '' };
    const lines = src.split('\n').map((l) => l.trim()).filter(Boolean);
    const avgLine = lines.reduce((n, l) => n + l.length, 0) / Math.max(1, lines.length);
    const periods = (src.match(/[.!?]/g) || []).length;
    const speakers = lines.filter((l) => /^[가-힣A-Za-z0-9 ]{1,10}\s?[:：]/.test(l)).length;
    const quotes = (src.match(/[“"「]/g) || []).length;
    // 과거 시제: 받침 ㅆ 음절 뒤에 '다.' (었다, 나섰다, 어두웠다 등)
    let past = 0;
    for (let i = 0; i < src.length - 2; i++) {
      const c = src.charCodeAt(i) - 0xac00;
      if (c >= 0 && c < 11172 && c % 28 === 20 && src[i + 1] === '다' && /[.!?”"]/.test(src[i + 2])) past++;
    }
    const classic = /[ᆞㆍ]|하노라|로다|이시랴|노매라|ᄒᆞ|니라\b|도다/.test(src);
    const gram = countOf(src, ['형태소', '음운', '품사', '어미', '접사', '용언', '체언', '안은문장', '중세 국어', '어간', '조사', '문장 성분', '피동', '사동']);
    const media = countOf(src, ['누리집', '블로그', '댓글', '하이퍼링크', '게시물', '카드 뉴스', '누리 소통망', '동영상', '화면 구성', '앱']);
    const writing = countOf(src, ['초고', '글쓰기 계획', '건의문', '고쳐 쓰기', '작문', '개요', '자료 활용']);
    const speech = countOf(src, ['사회자', '발표자', '진행자', '토론', '면접', '청중', '협상', '대담', '발표']);
    const scores = [];
    const add = (genre, score, why) => scores.push({ genre, score, why });

    const verseLike = lines.length >= 4 && avgLine <= 26 && periods <= lines.length * 0.35;
    if (verseLike) add('POETRY', 0.9, '행이 짧고 마침표가 적습니다(평균 ' + avgLine.toFixed(0) + '자).');
    if (classic && avgLine <= 40) add('POETRY', 0.75, '고전 시가에 쓰이는 표기가 보입니다.');
    if (speakers >= 3 && speech >= 1) add(writing >= 2 ? 'SPEECH_WRITING' : 'SPEECH', 0.85, '화자 표시가 있는 담화 ' + speakers + '줄이 있습니다.');
    else if (speakers >= 3) add('SPEECH', 0.7, '화자 표시가 있는 줄이 ' + speakers + '개 있습니다.');
    if (writing >= 3 && speakers < 3) add('WRITING', 0.7, '작문 관련 용어가 ' + writing + '회 나옵니다.');
    if (gram >= 4) add('GRAMMAR', 0.6 + Math.min(0.3, gram * 0.02), '문법 용어가 ' + gram + '회 나옵니다.');
    if (media >= 3) add('MEDIA', 0.65, '매체 관련 용어가 ' + media + '회 나옵니다.');
    if (!verseLike && quotes >= 2 && past >= 4) add('NOVEL', 0.75, '대화 인용과 과거 시제 서술이 많습니다.');
    else if (!verseLike && past >= 8 && /그는|그녀는|[가-힣]{2,3}[은는이가] .*(말했다|생각했다|바라보았다|웃었다|돌아보았다)/.test(src)) add('NOVEL', 0.6, '인물 중심의 과거 시제 서술입니다.');
    add('READING', 0.5, '설명·논증 문장 위주의 글입니다.');
    scores.sort((a, b) => b.score - a.score);
    return { genre: scores[0].genre, confidence: scores[0].score, reasons: [scores[0].why], sub: classic ? '고전' : '' };
  }

  // ---------- 핵심어 ----------
  const JOSA = /(으로써|으로서|에서는|에게서|으로는|이라는|라는|이란|에서|에게|으로|부터|까지|처럼|보다|마다|조차|이나|에는|와의|과의|들은|들이|들을|들의|은|는|이|가|을|를|의|에|로|와|과|도|만)$/;
  const VERBISH = /(다|하고|하며|하면|하여|해서|하는|되는|된다|한다|있는|없는|같은|위해|대한|통해|때문|따라|이며|이고|지만|므로|면서|도록|으며|었다|았다|였다|하게|되어|되면|한|된|할|될|인|적인|히|게|서|며|고|지|어|아|여|면)$/;
  const STOP = new Set(['것', '수', '등', '때', '그', '이', '저', '및', '또', '더', '그리고', '그러나', '하지만', '따라서', '그런데', '즉', '또한', '한편', '반면', '결국', '실제', '우리', '흔히', '주로', '서로', '다시', '먼저', '동안', '사이', '경우', '이것', '그것', '무엇', '어떤', '모든', '가장', '매우', '이러한', '그러한', '이때', '여기', '대해', '위한', '있다', '없다', '한다', '된다', '같다']);
  function keywords(text, limit) {
    const tokens = String(text || '').match(/[가-힣A-Za-z0-9]{2,}/g) || [];
    const freq = new Map();
    for (let t of tokens) {
      const stripped = t.replace(JOSA, '');
      if (stripped.length >= 2) t = stripped;
      if (t.length < 2 || STOP.has(t) || VERBISH.test(t)) continue;
      freq.set(t, (freq.get(t) || 0) + 1);
    }
    return Array.from(freq.entries())
      .map(([word, n]) => ({ word, n, score: n * Math.min(4, word.length) }))
      .sort((a, b) => b.score - a.score || b.word.length - a.word.length)
      .slice(0, limit || 30);
  }

  // ---------- 연습 모드: 문장 변형 ----------
  const ANT = [
    ['증가', '감소'], ['상승', '하락'], ['확대', '축소'], ['강화', '약화'], ['촉진', '억제'], ['긍정적', '부정적'],
    ['직접', '간접'], ['이전', '이후'], ['장점', '단점'], ['원인', '결과'], ['포함', '제외'], ['빠르게', '느리게'],
    ['빠른', '느린'], ['높은', '낮은'], ['높다', '낮다'], ['높아', '낮아'], ['많은', '적은'], ['많다', '적다'], ['많이', '적게'],
    ['크다', '작다'], ['크게', '작게'], ['강해', '약해'], ['강한', '약한'], ['늘어', '줄어'], ['넓은', '좁은'],
    ['먼저', '나중에'], ['처음', '마지막'], ['가능', '불가능'], ['필요', '불필요'], ['중요한', '중요하지 않은'],
    ['같은', '다른'], ['주로', '드물게'], ['반복적으로', '한 번만'], ['충분히', '부족하게'], ['새로운', '기존의'],
    ['깊은', '얕은'], ['임시로', '영구적으로'], ['느리지만', '빠르지만'], ['작다', '크다'], ['있게 된다', '없게 된다'],
  ];
  function mutate(sentence, rng, topWords) {
    const pairs = shuffle(ANT, rng);
    const how = (from, to) => '‘' + from + '’ 자리를 ‘' + to + '’' + euroRo(to) + ' 바꿨다.';
    for (const [a, b] of pairs) {
      if (b.includes(a) && sentence.includes(b)) return { text: sentence.replace(b, a), how: how(b, a) };
      if (sentence.includes(a)) return { text: sentence.replace(a, b), how: how(a, b) };
      if (!a.includes(b) && sentence.includes(b)) return { text: sentence.replace(b, a), how: how(b, a) };
    }
    const neg = [[/한다\.$/, '하지 않는다.'], [/된다\.$/, '되지 않는다.'], [/([가-힣])이다\.$/, '$1이 아니다.'], [/있다\.$/, '없다.']];
    for (const [re, rep] of neg) if (re.test(sentence)) return { text: sentence.replace(re, rep), how: '서술어를 부정으로 바꿨다.' };
    const inSent = (topWords || []).filter((w) => sentence.includes(w));
    const others = (topWords || []).filter((w) => !sentence.includes(w));
    if (inSent.length && others.length) {
      const a = inSent[0];
      const b = others[Math.floor(rng() * Math.min(others.length, 5))];
      return { text: sentence.replace(a, b), how: how(a, b) };
    }
    return null;
  }

  // 참/거짓 진술 묶음을 만든다 (OX, 5지선다, 다지선다가 함께 쓴다)
  function statementPool(project, rng) {
    const seg = segment(project.passage, project.genre);
    const trues = [], falses = [];
    if (seg.verse) {
      const S = seg.paragraphs.length;
      const L = seg.units.length;
      trues.push({ text: '이 작품은 모두 ' + S + '연 ' + L + '행으로 이루어져 있다.', analysis: '연과 행의 수를 세어 확인할 수 있다.', quote: '', src: -1 });
      falses.push({ text: '이 작품은 모두 ' + (S + 1) + '연 ' + L + '행으로 이루어져 있다.', analysis: '실제로는 ' + S + '연이다.', quote: '', src: -1 });
      // 같은 행이 여러 연에 반복되면(수미상관 등) 그 행이 나오는 연을 모두 모아 둔다
      const where = new Map();
      seg.units.forEach((u) => { const a = where.get(u.text) || []; if (!a.includes(u.par)) a.push(u.par); where.set(u.text, a); });
      const seen = new Set();
      shuffle(seg.units, rng).forEach((u, k) => {
        if (seen.has(u.text)) return;
        seen.add(u.text);
        const pars = where.get(u.text);
        const label = pars.map((x) => (x + 1) + '연').join('과 ');
        trues.push({ text: '‘' + u.text + '’' + eunNeun(u.text) + ' ' + label + '에 나오는 구절이다.', analysis: label + '에서 확인할 수 있다.', quote: u.text, src: k });
        const others = [];
        for (let x = 0; x < S; x++) if (!pars.includes(x)) others.push(x);
        if (others.length && pars.length === 1) {
          const wrong = others[Math.floor(rng() * others.length)] + 1;
          falses.push({ text: '‘' + u.text + '’' + eunNeun(u.text) + ' ' + wrong + '연에 나오는 구절이다.', analysis: '실제로는 ' + label + '에 나온다.', quote: u.text, src: k });
        }
      });
      for (let i = 0; i < S; i++) for (let j = i + 1; j < S; j++) {
        const same = seg.paragraphs[i].sentences[0] === seg.paragraphs[j].sentences[0];
        (same ? trues : falses).push({
          text: (i + 1) + '연과 ' + (j + 1) + '연은 첫 행이 같다.',
          analysis: same ? '두 연의 첫 행이 ‘' + seg.paragraphs[i].sentences[0] + '’' + euroRo(seg.paragraphs[i].sentences[0]) + ' 같다.' : '두 연의 첫 행은 서로 다르다.',
          quote: seg.paragraphs[i].sentences[0], src: 1000 + i * 10 + j,
        });
      }
      return { trues, falses, seg };
    }
    const top = keywords(project.passage, 12).map((k) => k.word);
    const cands = shuffle(seg.units.filter((u) => u.text.length >= 16 && u.text.length <= 130), rng);
    cands.forEach((u, k) => {
      trues.push({ text: u.text, analysis: u.label + '에서 확인할 수 있다.', quote: u.text, src: k });
      const m = mutate(u.text, rng, top);
      if (m && m.text !== u.text) falses.push({ text: m.text, analysis: '원문은 “' + u.text + '”이다. ' + m.how, quote: u.text, src: k });
    });
    return { trues, falses, seg };
  }

  function practiceMcq(pool, rng, count, negative) {
    const items = [];
    const majors = shuffle(negative ? pool.trues : pool.falses, rng);
    const minors = shuffle(negative ? pool.falses : pool.trues, rng);
    for (let i = 0; i < count; i++) {
      const one = minors[i % Math.max(1, minors.length)];
      if (!one) break;
      const four = [];
      let guard = 0;
      while (four.length < 4 && guard < majors.length * 2 + 8) {
        const cand = majors[(i * 4 + guard) % Math.max(1, majors.length)];
        guard++;
        if (!cand || cand.src === one.src || four.includes(cand)) continue;
        four.push(cand);
      }
      if (four.length < 4) break;
      const choices = shuffle(four.concat([one]), rng).map((c) => ({
        text: c.text, isCorrect: c === one, analysis: c.analysis, quote: c.quote,
      }));
      const answer = choices.findIndex((c) => c.isCorrect) + 1;
      items.push({
        type: 'mcq', stem: negative ? '윗글의 내용과 일치하지 않는 것은?' : '윗글의 내용과 일치하는 것은?',
        boogi: '', choices, answer,
        explanation: negative ? one.analysis : '정답 선지는 원문과 일치한다. ' + one.analysis,
        keyPoint: '세부 내용 확인', checks: [],
      });
    }
    return items;
  }

  function practice(project, slot, count) {
    const rng = rngOf(hash(project.passage + '|' + slot.id + '|' + (project.sections || []).length));
    const pool = statementPool(project, rng);
    const seg = pool.seg;
    const warnings = ['연습 모드(규칙 기반) 초안입니다. 원문 문장을 그대로 쓰거나 낱말만 바꾼 문항이라 수업용으로는 AI 연결을 권합니다.'];
    if (seg.verse) warnings.push('시는 연습 모드에서 형식 확인 문항만 만듭니다. 감상·표현 문항은 AI 연결이 필요합니다.');
    let items = [];
    let analysis = null;

    if (slot.type === 'ox') {
      const t = shuffle(pool.trues, rng), f = shuffle(pool.falses, rng);
      const want = Math.min(count, t.length + f.length);
      let ti = 0, fi = 0;
      const used = new Set();
      for (let i = 0; i < want * 3 && items.length < want; i++) {
        const pickFalse = (rng() < 0.5 && fi < f.length) || ti >= t.length;
        const st = pickFalse ? f[fi++] : t[ti++];
        if (!st) continue;
        const key = st.src + (pickFalse ? 'f' : 't');
        if (used.has(st.src + 't') || used.has(st.src + 'f') || used.has(key)) continue;
        used.add(key);
        items.push({ type: 'ox', statement: st.text, answer: pickFalse ? 'X' : 'O', explanation: st.analysis, quote: st.quote, checks: [] });
      }
    } else if (slot.type === 'mcq') {
      items = practiceMcq(pool, rng, count, slot.id !== '03');
    } else if (slot.type === 'dd') {
      const n = Math.min(16, pool.trues.length + pool.falses.length);
      const t = shuffle(pool.trues, rng), f = shuffle(pool.falses, rng);
      const picked = [];
      const used = new Set();
      let ti = 0, fi = 0;
      for (let i = 0; i < n * 3 && picked.length < n; i++) {
        const pickFalse = (i % 2 === 1 && fi < f.length) || ti >= t.length;
        const st = pickFalse ? f[fi++] : t[ti++];
        if (!st || used.has(st.src)) continue;
        used.add(st.src);
        picked.push({ text: st.text, isCorrect: !pickFalse, analysis: st.analysis, quote: st.quote });
      }
      if (picked.length >= 4) items = [{ type: 'dd', stem: '윗글의 내용과 일치하는 설명을 모두 고르시오.', statements: shuffle(picked, rng), explanation: '', checks: [] }];
    } else if (slot.type === 'blank') {
      const top = keywords(project.passage, 40).map((k) => k.word);
      const usedWords = new Map();
      for (const u of shuffle(seg.units, rng)) {
        if (items.length >= count) break;
        let word;
        if (seg.verse) {
          // 시는 어절 단위로 비운다. 한 행에 두 번 나오는 어절은 피한다.
          const ej = u.text.split(/\s+/).filter((w) => /[가-힣]{2,}/.test(w));
          word = ej.filter((w) => ej.indexOf(w) === ej.lastIndexOf(w) && !usedWords.has(w)).sort((a, b) => b.length - a.length)[0];
        } else {
          word = top.find((w) => u.text.includes(w) && (usedWords.get(w) || 0) < 2);
        }
        if (!word) continue;
        usedWords.set(word, (usedWords.get(word) || 0) + 1);
        items.push({
          type: 'blank', question: slot.id === '10' ? '[' + u.label + '] 정리문의 빈칸을 채우시오.' : '빈칸에 들어갈 알맞은 말을 쓰시오.',
          modelAnswer: u.text.replace(word, '(        )'), blanks: [word], quote: u.text, checks: [],
        });
      }
    } else if (slot.type === 'summary') {
      const blocks = seg.paragraphs.map((p) => {
        const kw = keywords(p.text, 3).map((k) => k.word);
        return {
          label: p.label, title: seg.verse ? '‘' + (p.sentences[0] || '') + '’로 시작하는 연' : kw.slice(0, 2).join(' · ') || p.label,
          points: p.sentences.slice(0, seg.verse ? 4 : 3),
          summary: seg.verse ? '' : (p.sentences[0] || ''), easy: '',
        };
      });
      analysis = {
        topic: seg.verse ? '' : '자주 나온 낱말: ' + keywords(project.passage, 3).map((k) => k.word).join(' · '),
        blocks, examPoints: [],
      };
      warnings.push('연습 모드의 핵심정리는 원문 문장과 자주 나온 낱말을 뽑은 뼈대입니다. 쉬운 요약과 출제 포인트는 AI 연결 시 채워집니다.');
    }
    return { items, analysis, warnings };
  }

  // ---------- AI 응답 정규화 ----------
  const CIRCLED = '①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳';
  function toNumber(v) {
    if (typeof v === 'number') return v;
    const s = String(v == null ? '' : v).trim();
    const c = CIRCLED.indexOf(s.charAt(0));
    if (c >= 0) return c + 1;
    const m = s.match(/\d+/);
    return m ? Number(m[0]) : 0;
  }
  const text = (v) => (Array.isArray(v) ? v.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join('\n') : v == null ? '' : String(v)).trim();
  const stripLead = (s) => text(s).replace(/^\s*(?:[①-⑳]|\(?\d{1,2}[.)])\s*/, '');
  function quoteOf(o) {
    if (!o) return '';
    const e = o.evidence != null ? o.evidence : o.quote != null ? o.quote : o.passageEvidence;
    if (Array.isArray(e)) return e.map((x) => (typeof x === 'string' ? x : x && (x.quote || x.text) || '')).filter(Boolean).join(' … ');
    if (e && typeof e === 'object') return text(e.quote || e.text);
    return text(e);
  }
  function truthy(v) {
    if (typeof v === 'boolean') return v;
    const s = String(v == null ? '' : v).trim().toUpperCase();
    return s === 'O' || s === 'TRUE' || s === '참' || s === '○' || s === '옳음';
  }
  function normalize(type, raw) {
    const root = raw && typeof raw === 'object' ? raw : {};
    if (type === 'keyread') {
      const a = root.analysis || root;
      return { items: [], analysis: {
        kind: 'keyread', topic: text(a.topic || a.theme), flow: text(a.flow || a.logicFlow),
        blocks: (a.blocks || a.paragraphs || []).map((b, i) => ({ label: text(b.label) || String(i + 1), question: text(b.question || b.keyQuestion), answer: text(b.answer || b.keyAnswer), logic: text(b.logic || b.connection), evidence: quoteOf(b) })),
        examPoints: (a.examPoints || []).map(text).filter(Boolean),
      } };
    }
    if (type === 'vocab') {
      const entries = (root.vocab || root.entries || (root.analysis && root.analysis.entries) || []).map((v) => ({
        word: text(v.word || v.term), meaning: text(v.meaning || v.definition), initials: text(v.initials || v.hint), example: text(v.example || v.sentence), hanja: text(v.hanja), quote: quoteOf(v),
      })).filter((v) => v.word);
      const its = (root.items || []).map((q) => {
        const blanks = Array.isArray(q.blanks) ? q.blanks : q.answer != null ? String(q.answer).split(/\s*[,，]\s*/) : [];
        return { type: 'blank', question: text(q.question || q.stem) || '빈칸에 알맞은 어휘를 쓰시오.', modelAnswer: text(q.modelAnswer || q.sentence), blanks: blanks.map(text).filter(Boolean), hint: text(q.hint || q.initials), quote: quoteOf(q), checks: [] };
      });
      return { items: its, analysis: { kind: 'vocab', entries } };
    }
    if (type === 'summary') {
      const a = root.analysis || root.summary || root;
      const blocks = (a.blocks || a.paragraphs || a.sections || []).map((b, i) => ({
        label: text(b.label || b.unit) || String(i + 1),
        title: text(b.title || b.heading),
        points: (Array.isArray(b.points) ? b.points : b.points ? [b.points] : []).map(text).filter(Boolean),
        summary: text(b.summary), easy: text(b.easy || b.easySummary),
      }));
      return { items: [], analysis: { topic: text(a.topic || a.theme), blocks, examPoints: (a.examPoints || []).map(text).filter(Boolean) } };
    }
    const list = Array.isArray(root) ? root : root.items || root.questions || root.problems || [];
    const items = (Array.isArray(list) ? list : []).map((q) => {
      if (type === 'mcq') {
        const rawChoices = q.choices || q.options || [];
        let answer = toNumber(q.answer != null ? q.answer : q.correctOption);
        const choices = rawChoices.map((c, i) => {
          const o = typeof c === 'string' ? { text: c } : c || {};
          return {
            text: stripLead(o.text || o.content), analysis: text(o.analysis || o.explanation || o.reason), quote: quoteOf(o),
            isCorrect: o.isCorrect != null ? o.isCorrect === true || o.isCorrect === 'true' : answer === i + 1,
          };
        });
        if (!answer) answer = choices.findIndex((c) => c.isCorrect) + 1;
        return {
          type: 'mcq', stem: text(q.stem || q.question), boogi: text(q.boogi || q.view || q.reference), material: text(q.material || q.modifiedPassage || q.passageVariant),
          choices, answer, explanation: text(q.explanation || q.commentary), keyPoint: text(q.keyPoint), checks: [],
        };
      }
      if (type === 'ox') {
        return {
          type: 'ox', statement: text(q.statement || q.question || q.text),
          answer: truthy(q.answer) ? 'O' : 'X', explanation: text(q.explanation), quote: quoteOf(q), checks: [],
        };
      }
      if (type === 'blank') {
        const blanks = Array.isArray(q.blanks) ? q.blanks : q.answer != null ? String(q.answer).split(/\s*[,，]\s*/) : [];
        return {
          type: 'blank', question: text(q.question || q.stem), modelAnswer: text(q.modelAnswer || q.sentence),
          blanks: blanks.map(text).filter(Boolean), hint: text(q.hint || q.initials), quote: quoteOf(q), checks: [],
        };
      }
      if (type === 'short') {
        return {
          type: 'short', question: text(q.question || q.stem), material: text(q.material), condition: text(Array.isArray(q.conditions) ? q.conditions.map((c, i) => '(' + (i + 1) + ') ' + text(c)).join(' ') : q.condition || q.conditions),
          modelAnswer: text(q.modelAnswer || q.answer),
          rubric: (Array.isArray(q.rubric) ? q.rubric : q.rubric ? [q.rubric] : []).map(text).filter(Boolean),
          quote: quoteOf(q), checks: [],
        };
      }
      if (type === 'dd') {
        return {
          type: 'dd', stem: text(q.stem || q.question) || '윗글에 대한 설명으로 적절한 것을 모두 고르시오.',
          statements: (q.statements || q.choices || []).map((s) => {
            const o = typeof s === 'string' ? { text: s } : s || {};
            return { text: stripLead(o.text), isCorrect: truthy(o.isCorrect != null ? o.isCorrect : o.answer), analysis: text(o.analysis || o.explanation), quote: quoteOf(o) };
          }),
          explanation: text(q.explanation), checks: [],
        };
      }
      return null;
    }).filter(Boolean);
    return { items, analysis: null };
  }

  // ---------- 검증 ----------
  const push = (item, id, level, msg) => item.checks.push({ id, level, msg });
  function signature(item) {
    if (item.type === 'mcq') return item.stem + ' ' + item.choices.map((c) => c.text).join(' ');
    if (item.type === 'ox') return item.statement;
    if (item.type === 'blank') return item.modelAnswer || item.question;
    if (item.type === 'short') return item.question;
    if (item.type === 'dd') return item.statements.map((s) => s.text).join(' ');
    return '';
  }
  function validateItem(item, passage) {
    const keep = (item.checks || []).filter((c) => c.id === 'solver');
    item.checks = [];
    if (item.type === 'mcq') {
      const correct = item.choices.filter((c) => c.isCorrect).length;
      if (!item.stem) push(item, 'struct', 'fail', '발문이 비어 있습니다.');
      if (item.choices.length !== 5) push(item, 'struct', 'fail', '선지가 ' + item.choices.length + '개입니다(5개 필요).');
      else if (correct !== 1) push(item, 'struct', 'fail', '정답으로 표시된 선지가 ' + correct + '개입니다.');
      else {
        item.answer = item.choices.findIndex((c) => c.isCorrect) + 1;
        push(item, 'struct', 'ok', '선지 5개, 정답 1개');
      }
      if (item.choices.some((c) => !c.text)) push(item, 'struct', 'fail', '비어 있는 선지가 있습니다.');
      for (let i = 0; i < item.choices.length; i++) for (let j = i + 1; j < item.choices.length; j++) {
        if (similarity(item.choices[i].text, item.choices[j].text) >= 0.9) push(item, 'dup', 'fail', (i + 1) + '번과 ' + (j + 1) + '번 선지가 거의 같습니다.');
      }
      const found = item.choices.filter((c) => evidenceFound(c.quote, passage, item.boogi, item.material)).length;
      if (item.choices.length) push(item, 'evidence', found === item.choices.length ? 'ok' : 'warn', '근거 ' + found + '/' + item.choices.length + ' 원문 확인');
      const right = item.choices.find((c) => c.isCorrect);
      const others = item.choices.filter((c) => !c.isCorrect);
      if (right && others.length) {
        const avg = others.reduce((n, c) => n + c.text.length, 0) / others.length;
        const max = Math.max.apply(null, others.map((c) => c.text.length));
        if (right.text.length > avg * 1.5 && right.text.length > max + 12) push(item, 'length', 'warn', '정답 선지가 눈에 띄게 깁니다.');
      }
      if (!item.explanation) push(item, 'expl', 'warn', '해설이 없습니다.');
    } else if (item.type === 'ox') {
      if (!item.statement) push(item, 'struct', 'fail', '진술이 비어 있습니다.');
      else push(item, 'struct', 'ok', 'O/X 진술');
      push(item, 'evidence', evidenceFound(item.quote, passage) ? 'ok' : 'warn', evidenceFound(item.quote, passage) ? '근거 원문 확인' : item.quote ? '근거 인용을 원문에서 찾지 못했습니다.' : '근거 인용이 없습니다.');
    } else if (item.type === 'blank') {
      const holes = (item.modelAnswer.match(/\(\s*\)/g) || []).length;
      if (!item.blanks.length) push(item, 'struct', 'fail', '빈칸 정답이 없습니다.');
      else if (holes && holes !== item.blanks.length) push(item, 'struct', 'warn', '빈칸 ' + holes + '개, 정답 ' + item.blanks.length + '개로 수가 다릅니다.');
      else push(item, 'struct', 'ok', '빈칸 ' + item.blanks.length + '개');
      const inText = item.blanks.filter((b) => squash(passage).includes(squash(b))).length;
      push(item, 'evidence', inText === item.blanks.length && item.blanks.length ? 'ok' : 'warn', '정답 낱말 ' + inText + '/' + item.blanks.length + ' 원문 확인');
    } else if (item.type === 'short') {
      if (!item.question || !item.modelAnswer) push(item, 'struct', 'fail', '문항 또는 모범 답안이 비어 있습니다.');
      else push(item, 'struct', item.rubric.length ? 'ok' : 'warn', item.rubric.length ? '채점 기준 ' + item.rubric.length + '개' : '채점 기준이 없습니다.');
      push(item, 'evidence', evidenceFound(item.quote, passage) ? 'ok' : 'warn', evidenceFound(item.quote, passage) ? '근거 원문 확인' : '근거 인용을 원문에서 찾지 못했습니다.');
    } else if (item.type === 'dd') {
      const t = item.statements.filter((s) => s.isCorrect).length;
      if (item.statements.length < 6) push(item, 'struct', 'fail', '진술이 ' + item.statements.length + '개뿐입니다.');
      else if (!t || t === item.statements.length) push(item, 'struct', 'fail', '옳은 진술과 틀린 진술이 섞여 있어야 합니다.');
      else push(item, 'struct', 'ok', '진술 ' + item.statements.length + '개 (옳음 ' + t + ')');
      const found = item.statements.filter((s) => evidenceFound(s.quote, passage)).length;
      push(item, 'evidence', found === item.statements.length ? 'ok' : 'warn', '근거 ' + found + '/' + item.statements.length + ' 원문 확인');
    }
    item.checks = item.checks.concat(keep);
    return item;
  }
  function levelOf(item) {
    const c = item.checks || [];
    if (c.some((x) => x.level === 'fail')) return 'fail';
    if (c.some((x) => x.level === 'warn')) return 'warn';
    return 'ok';
  }
  // 문서 전체 검증: 문항별 검사 + 문항 간 유사도
  // 분석형 섹션(핵심정리·심화독해·어휘)의 근거·구성 점검 -> 섹션 경고 배열
  function analysisChecks(sec, passage) {
    const a = sec.analysis;
    const out = [];
    if (!a) return out;
    if (a.kind === 'vocab') {
      const miss = a.entries.filter((v) => !squash(passage).includes(squash(v.word)));
      if (miss.length) out.push('원문에 없는 어휘 ' + miss.length + '개: ' + miss.slice(0, 5).map((v) => v.word).join(', '));
      const noMean = a.entries.filter((v) => !v.meaning).length;
      if (noMean) out.push('뜻이 비어 있는 어휘 ' + noMean + '개');
    } else if (a.kind === 'keyread') {
      const bad = a.blocks.filter((b) => b.evidence && !evidenceFound(b.evidence, passage)).length;
      if (bad) out.push('원문에서 찾지 못한 근거 인용 ' + bad + '개');
      if (!a.blocks.length) out.push('문단별 분석이 비어 있습니다.');
    } else if (a.blocks && !a.blocks.length) out.push('정리 블록이 비어 있습니다.');
    return out;
  }
  function validateProject(project) {
    const all = [];
    (project.sections || []).forEach((sec) => { sec.analysisWarnings = analysisChecks(sec, project.passage || ''); });
    (project.sections || []).forEach((sec) => (sec.items || []).forEach((item) => { validateItem(item, project.passage); all.push(item); }));
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
      if (all[i].type !== all[j].type) continue;
      const sim = similarity(signature(all[i]), signature(all[j]));
      if (sim >= 0.8) {
        push(all[j], 'similar', 'warn', (i + 1) + '번 문항과 매우 비슷합니다(유사도 ' + Math.round(sim * 100) + '%).');
      }
    }
    return summary(project);
  }
  function summary(project) {
    const out = { ok: 0, warn: 0, fail: 0, total: 0 };
    (project.sections || []).forEach((sec) => (sec.items || []).forEach((item) => { out[levelOf(item)]++; out.total++; }));
    return out;
  }

  // 밑줄 표지 [{mark,text}] 가 원문에 있는지
  function underlineChecks(underlines, passage) {
    return (underlines || []).map((u) => ({ mark: u.mark, text: u.text, found: !!u.text && squash(passage).includes(squash(u.text)) }));
  }
  JK.engine = {
    underlineChecks, analysisChecks,
    squash, clean, hash, similarity, evidenceFound, segment, stats, detectGenre, keywords,
    practice, normalize, validateItem, validateProject, levelOf, summary, signature, CIRCLED,
  };
})();
