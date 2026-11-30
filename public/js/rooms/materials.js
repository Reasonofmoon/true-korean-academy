// 진국어연구소 · 디자인 자료실 (지문 → 구조화 JSON → 인쇄용 디자인 자료 / HWPX / JSON)
// 다른 방(원클릭 교재)이 쓰도록 JK.materials = { TYPES, THEMES, generate, renderHtml, toBlocks } 를 공개한다.
(function () {
  'use strict';
  const JK = window.JK;
  const { esc, $, toast } = JK.ui;
  const E = () => JK.engine;

  // ---------- 디자인 테마 (진국어 고유) ----------
  const THEMES = [
    { id: 'meok', name: '먹선 정본', desc: '먹색 이중선과 주묵 포인트, 명조 본문', ink: '#1f1d1a', accent: '#b3261e', soft: '#f6efe6', head: 'serif' },
    { id: 'celadon', name: '청자 노트', desc: '비취색 띠와 둥근 메모 상자', ink: '#1d3b36', accent: '#2e8b7a', soft: '#e6f3ef', head: 'sans' },
    { id: 'dancheong', name: '단청 강의안', desc: '주홍·군청 대비와 굵은 제목 띠', ink: '#2a2233', accent: '#c8482c', soft: '#fdeee6', head: 'sans', second: '#2f4f8f' },
    { id: 'mosi', name: '모시 여백', desc: '베이지 바탕과 갈색 가는 선, 넓은 여백', ink: '#3b3127', accent: '#8a5a2b', soft: '#f7f1e5', head: 'serif' },
    { id: 'jjok', name: '쪽빛 문제집', desc: '남색 번호와 촘촘한 격자', ink: '#1c2340', accent: '#2f4f8f', soft: '#e8edf8', head: 'sans' },
  ];

  // ---------- 도우미 ----------
  const CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
  function chosung(word) {
    return Array.from(String(word || '')).map((ch) => {
      const c = ch.charCodeAt(0) - 0xac00;
      return c >= 0 && c < 11172 ? CHO[Math.floor(c / 588)] : ch;
    }).join('');
  }
  const BLANK = '(          )';
  const arr = (v) => (Array.isArray(v) ? v : v == null || v === '' ? [] : [v]);
  const str = (v) => (v == null ? '' : Array.isArray(v) ? v.join(' ') : String(v)).trim();
  function quoteOf(o) {
    if (!o) return '';
    const e = o.evidence != null ? o.evidence : o.quote;
    if (Array.isArray(e)) return e.map((x) => (typeof x === 'string' ? x : (x && (x.quote || x.text)) || '')).join(' … ');
    if (e && typeof e === 'object') return str(e.quote || e.text);
    return str(e);
  }
  function blankOut(sentence, answer) {
    const s = str(sentence);
    if (/\(\s*\)/.test(s)) return s.replace(/\(\s*\)/, BLANK);
    if (answer && s.includes(answer)) return s.replace(answer, BLANK);
    return s;
  }
  function seg(passage) {
    const g = E().detectGenre(passage || '').genre;
    return Object.assign(E().segment(passage || '', g), { genre: g });
  }
  const kw = (t, n) => E().keywords(t || '', n || 10).map((k) => k.word);
  const shortS = (s, n) => { s = str(s); return s.length > (n || 60) ? s.slice(0, n || 60) + '…' : s; };

  // ---------- 문법 단원 (연습 모드 기본 표) ----------
  const GRAMMAR = {
    '음운 변동': [['교체', '한 음운이 다른 음운으로 바뀌는 현상', '국물 → [궁물] (비음화)'], ['탈락', '두 음운 중 하나가 없어지는 현상', '좋은 → [조은] (ㅎ 탈락)'], ['첨가', '없던 음운이 새로 생기는 현상', '솜이불 → [솜니불] (ㄴ 첨가)'], ['축약', '두 음운이 합쳐져 하나가 되는 현상', '놓다 → [노타] (거센소리되기)']],
    '형태소와 단어': [['자립 형태소', '혼자 쓰일 수 있는 형태소', '하늘, 나무'], ['의존 형태소', '다른 말에 기대어 쓰이는 형태소', '-었-, -다, 이/가'], ['실질 형태소', '구체적인 대상이나 동작·상태를 나타내는 형태소', '먹-, 하늘'], ['형식 형태소', '문법적 관계를 나타내는 형태소', '-는, 을']],
    '품사': [['체언', '문장의 주체가 되는 명사·대명사·수사', '학교, 그것, 셋'], ['용언', '서술 기능을 하는 동사·형용사', '달리다, 푸르다'], ['수식언', '뒤의 말을 꾸미는 관형사·부사', '새 책, 매우'], ['관계언', '체언에 붙어 관계를 나타내는 조사', '이, 을, 에서']],
    '단어 형성': [['단일어', '하나의 실질 형태소로 이루어진 단어', '산, 하늘'], ['파생어', '어근에 접사가 붙어 만들어진 단어', '풋사과, 넓이'], ['합성어', '어근과 어근이 결합한 단어', '논밭, 돌다리']],
    '문장 성분': [['주성분', '문장 골격을 이루는 주어·서술어·목적어·보어', '철수가 책을 읽었다.'], ['부속 성분', '주성분을 꾸미는 관형어·부사어', '새 옷을 빨리 입었다.'], ['독립 성분', '다른 성분과 직접 관계없는 독립어', '아, 벌써 봄이구나.']],
    '문장의 짜임': [['홑문장', '주어와 서술어의 관계가 한 번 나타나는 문장', '꽃이 핀다.'], ['이어진문장', '홑문장이 연결 어미로 이어진 문장', '비가 와서 길이 젖었다.'], ['안은문장', '다른 문장을 성분으로 안은 문장', '나는 그가 왔음을 알았다.']],
    '문법 요소': [['높임 표현', '주체·객체·상대를 높이는 표현', '할머니께서 진지를 드신다.'], ['시간 표현', '사건의 시간을 나타내는 표현', '읽었다 / 읽는다 / 읽겠다'], ['피동 표현', '주어가 남의 동작을 입는 표현', '쥐가 고양이에게 잡혔다.'], ['사동 표현', '주어가 남에게 동작을 하게 하는 표현', '아이에게 밥을 먹였다.'], ['부정 표현', '\'안\'·\'못\' 등으로 부정하는 표현', '안 간다, 못 간다']],
    '의미·담화': [['유의 관계', '뜻이 비슷한 단어의 관계', '가끔 – 이따금'], ['반의 관계', '뜻이 서로 맞서는 단어의 관계', '살다 – 죽다'], ['상하 관계', '한쪽이 다른 쪽을 포함하는 관계', '꽃 – 장미'], ['담화의 맥락', '말하는 상황과 사회·문화적 배경', '"문 좀 닫아 줄래?"(요청)']],
    '어문 규정·표준 발음': [['두음 법칙', '단어 첫머리의 ㄹ·ㄴ이 바뀌는 규칙', '녀자 → 여자'], ['사이시옷', '합성어에서 뒷말이 된소리가 될 때 적는 시옷', '나뭇잎, 냇가'], ['겹받침 발음', '겹받침 뒤 자음 앞에서 하나만 발음', '닭[닥], 밟다[밥ː따]']],
    '중세 국어': [['이어 적기', '받침을 다음 음절 첫소리로 옮겨 적는 표기', '사ᄅᆞ미'], ['주격 조사 \'ㅣ\'', '자음 뒤 \'이\', 모음 뒤 \'ㅣ\' 등으로 실현', '부텨ㅣ'], ['방점', '소리의 높낮이를 표시한 점', '·말(거성)'], ['객체 높임 \'-ᅀᆞᆸ-\'', '객체를 높이는 선어말 어미', '돕ᄉᆞᆸ고']],
  };

  // ---------- 자료 종류 ----------
  const P = (t, s) => ({ p: 'n', runs: [{ t, s }] });
  const PI = (t, s) => ({ p: 'i', runs: [{ t, s }] });
  const PH = (t) => ({ p: 'n', runs: [{ t: '■ ' + t, s: 'sec' }] });
  const PA = (t) => ({ p: 'a', runs: [{ t, s: 'r' }] });

  const TYPES = [
    {
      id: 'structure', name: '본문 구조도', icon: '構', desc: '문단 사이의 관계를 상자와 화살표로 정리',
      schema: '{"topic":"글 전체 주제 한 문장","nodes":[{"id":"n1","label":"1문단","title":"짧은 소제목","summary":"한두 문장 요약","evidence":"원문 그대로 복사한 핵심 구절"}],"links":[{"from":"n1","to":"n2","relation":"전제→부연 / 원인→결과 / 대조 / 예시 / 전환 등"}],"conclusion":"글의 결론 한 문장"}',
      rules: '문단 수만큼 nodes 를 만들고, 인접하지 않은 문단 사이의 관계도 의미가 크면 links 에 넣습니다. relation 은 열두 자 이내로 씁니다.',
      mock(inp) {
        const s = seg(inp.passage);
        const nodes = s.paragraphs.map((p, i) => ({ id: 'n' + (i + 1), label: p.label, title: kw(p.text, 2).join(' · ') || p.label, summary: shortS(p.sentences[0], 70), evidence: shortS(p.sentences[0], 40).replace('…', '') }));
        return { topic: '자주 나온 말: ' + kw(inp.passage, 3).join(' · '), nodes, links: nodes.slice(1).map((n, i) => ({ from: nodes[i].id, to: n.id, relation: '이어서' })), conclusion: shortS((s.paragraphs[s.paragraphs.length - 1] || { sentences: [''] }).sentences.slice(-1)[0], 80) };
      },
      body(d, v, src) {
        const nodes = arr(d.nodes);
        const rel = (id) => arr(d.links).filter((l) => l.from === id);
        let h = '<div class="mt-topic"><b>주제</b> ' + esc(d.topic) + '</div><div class="mt-flow">';
        nodes.forEach((n, i) => {
          h += '<div class="mt-node"><div class="mt-node-l">' + esc(n.label) + '</div><div class="mt-node-b"><b>' + esc(n.title) + '</b><p>' + esc(n.summary) + '</p>' + evq(n.evidence, src) + '</div></div>';
          const ls = rel(n.id);
          if (i < nodes.length - 1 || ls.length) h += '<div class="mt-arrow">' + (ls.length ? ls.map((l) => esc(l.relation) + (l.to !== (nodes[i + 1] || {}).id ? ' (→' + esc(labelOf(nodes, l.to)) + ')' : '')).join(' · ') : '') + '</div>';
        });
        return h + '</div>' + (d.conclusion ? '<div class="mt-box"><b>결론</b> ' + esc(d.conclusion) + '</div>' : '');
      },
      blocks(d) {
        const out = [P('주제  ' + str(d.topic), 'b')];
        arr(d.nodes).forEach((n) => {
          out.push(P('[' + n.label + '] ' + str(n.title), 'b'), PI(str(n.summary)));
          arr(d.links).filter((l) => l.from === n.id).forEach((l) => out.push(PI('  ↓ ' + str(l.relation) + ' → ' + labelOf(d.nodes, l.to), 'small')));
        });
        if (d.conclusion) out.push(P('결론  ' + str(d.conclusion), 'b'));
        return out;
      },
    },
    {
      id: 'mindmap', name: '마인드맵 요약', icon: '枝', desc: '중심 화제에서 가지를 뻗어 내용을 한눈에',
      schema: '{"center":"중심 화제","branches":[{"title":"가지 제목","items":["세부 내용"]}]}',
      rules: '가지는 4~7개, 가지마다 세부 내용 2~4개를 열다섯 자 안팎의 짧은 구로 씁니다.',
      mock(inp) {
        const s = seg(inp.passage);
        return { center: kw(inp.passage, 1)[0] || inp.title || '중심 화제', branches: s.paragraphs.slice(0, 7).map((p) => ({ title: kw(p.text, 1)[0] || p.label, items: p.sentences.slice(0, 3).map((x) => shortS(x, 24)) })) };
      },
      body(d) {
        const br = arr(d.branches);
        const half = Math.ceil(br.length / 2);
        const col = (list) => '<div class="mt-mm-col">' + list.map((b) => '<div class="mt-mm-b"><b>' + esc(b.title) + '</b><ul>' + arr(b.items).map((x) => '<li>' + esc(x) + '</li>').join('') + '</ul></div>').join('') + '</div>';
        return '<div class="mt-mm">' + col(br.slice(0, half)) + '<div class="mt-mm-c"><span>' + esc(d.center) + '</span></div>' + col(br.slice(half)) + '</div>';
      },
      blocks(d) {
        const out = [{ p: 'c', runs: [{ t: '◎ ' + str(d.center), s: 'sec' }] }];
        arr(d.branches).forEach((b) => { out.push(P('▶ ' + str(b.title), 'b')); arr(b.items).forEach((x) => out.push(PI('- ' + str(x)))); });
        return out;
      },
    },
    {
      id: 'points', name: '출제포인트 독해', icon: '點', desc: '지문 위에 출제 포인트를 표시하고 핵심어 빈칸으로 확인', blank: true,
      schema: '{"paragraphs":[{"label":"1문단","points":[{"quote":"원문 그대로 복사한 구절(6~40자)","note":"왜 시험에 나오는지 한 문장","tag":"개념/인과/대조/표현/인물 등"}]}],"blanks":[{"sentence":"핵심어 자리를 (   )로 비운 확인 문장","answer":"정답 낱말","evidence":"원문 그대로 복사한 구절"}]}',
      rules: '문단(연)마다 출제 포인트 1~3개를 고릅니다. blanks 는 8~12개이며 answer 는 원문에 나오는 낱말이어야 합니다.',
      mock(inp) {
        const s = seg(inp.passage);
        const words = kw(inp.passage, 20);
        const paragraphs = s.paragraphs.map((p) => ({ label: p.label, points: p.sentences.filter((x) => words.some((w) => x.includes(w))).slice(0, 2).map((x) => ({ quote: shortS(x, 36).replace('…', ''), note: '핵심어 ‘' + (words.find((w) => x.includes(w)) || '') + '’가 쓰인 문장입니다.', tag: '개념' })) }));
        const blanks = [];
        s.units.forEach((u) => { if (blanks.length >= 10) return; const w = words.find((x) => u.text.includes(x) && !blanks.some((b) => b.answer === x)); if (w) blanks.push({ sentence: u.text.replace(w, '(   )'), answer: w, evidence: u.text }); });
        return { paragraphs, blanks };
      },
      body(d, v, src, passage) {
        const s = seg(passage || '');
        let h = '<div class="mt-pp">';
        s.paragraphs.forEach((p, i) => {
          const pd = arr(d.paragraphs).find((x) => x.label === p.label) || arr(d.paragraphs)[i] || { points: [] };
          let t = esc(p.text).replace(/\n/g, '<br>');
          arr(pd.points).forEach((pt, k) => { const q = esc(str(pt.quote)); if (q && t.includes(q)) t = t.replace(q, '<mark>' + q + '</mark><sup>' + (k + 1) + '</sup>'); });
          h += '<div class="mt-pp-row"><div class="mt-pp-text"><span class="mt-lab">' + esc(p.label) + '</span>' + t + '</div><div class="mt-pp-notes">' +
            arr(pd.points).map((pt, k) => '<p><sup>' + (k + 1) + '</sup><em>' + esc(pt.tag || '') + '</em> ' + esc(pt.note) + (E().evidenceFound(pt.quote, passage) ? '' : ' <span class="mt-miss" title="원문에서 찾지 못한 인용">인용 확인 필요</span>') + '</p>').join('') + '</div></div>';
        });
        h += '</div>' + blanksHtml(arr(d.blanks), v, passage, '핵심어 확인');
        return h;
      },
      blocks(d, v) {
        const out = [];
        arr(d.paragraphs).forEach((p) => { out.push(P('[' + p.label + '] 출제 포인트', 'b')); arr(p.points).forEach((pt, k) => out.push(PI((k + 1) + ') “' + str(pt.quote) + '” — ' + str(pt.note)))); });
        out.push(PH('핵심어 확인'));
        arr(d.blanks).forEach((b, i) => { out.push(P((i + 1) + '. ' + blankOut(b.sentence, b.answer))); if (v === 'teacher') out.push(PA('[정답] ' + str(b.answer))); });
        return out;
      },
    },
    {
      id: 'wing', name: '핵심정리 날개형', icon: '翼', desc: '본문 옆 날개 칸에 핵심 메모를 붙인 정리지',
      schema: '{"blocks":[{"label":"1문단 또는 1연","wing":["본문 옆에 붙일 짧은 메모(25자 이내)"],"key":"이 부분의 한 줄 핵심"}],"summary":{"theme":"주제","structure":["구성 단계"],"points":["시험 포인트"]}}',
      rules: '원문의 문단(연) 수와 blocks 수를 맞춥니다. 메모는 개념 풀이, 표현법, 인물 심리, 논리 관계처럼 수업 필기에 쓰는 말투로 씁니다.',
      mock(inp) {
        const s = seg(inp.passage);
        return { blocks: s.paragraphs.map((p) => ({ label: p.label, wing: kw(p.text, 3).map((w) => w + ': 핵심어'), key: shortS(p.sentences[0], 50) })), summary: { theme: kw(inp.passage, 3).join(' · '), structure: s.paragraphs.map((p) => p.label), points: ['문단별 핵심어의 관계를 정리하기'] } };
      },
      body(d, v, src, passage) {
        const s = seg(passage || '');
        let h = '<div class="mt-wing">';
        s.paragraphs.forEach((p, i) => {
          const b = arr(d.blocks).find((x) => x.label === p.label) || arr(d.blocks)[i] || {};
          h += '<div class="mt-wing-row"><div class="mt-wing-text"><span class="mt-lab">' + esc(p.label) + '</span>' + esc(p.text).replace(/\n/g, '<br>') + (b.key ? '<div class="mt-key">▶ ' + esc(b.key) + '</div>' : '') + '</div><div class="mt-wing-note">' + arr(b.wing).map((w) => '<p>' + esc(w) + '</p>').join('') + '</div></div>';
        });
        const sm = d.summary || {};
        return h + '</div><div class="mt-box"><b>주제</b> ' + esc(sm.theme) + (arr(sm.structure).length ? '<br><b>구성</b> ' + arr(sm.structure).map(esc).join(' → ') : '') + (arr(sm.points).length ? '<br><b>시험 포인트</b><ul>' + arr(sm.points).map((x) => '<li>' + esc(x) + '</li>').join('') + '</ul>' : '') + '</div>';
      },
      blocks(d) {
        const out = [];
        arr(d.blocks).forEach((b) => { out.push(P('[' + b.label + '] ' + str(b.key), 'b')); arr(b.wing).forEach((w) => out.push(PI('· ' + str(w)))); });
        const sm = d.summary || {};
        out.push(PH('정리'), P('주제  ' + str(sm.theme)));
        if (arr(sm.structure).length) out.push(P('구성  ' + arr(sm.structure).join(' → ')));
        arr(sm.points).forEach((x) => out.push(PI('· ' + str(x))));
        return out;
      },
    },
    {
      id: 'vocab', name: '어휘 정리', icon: '詞', desc: '어려운 낱말의 뜻·예문·초성 힌트 빈칸', blank: true,
      schema: '{"words":[{"word":"원문에 나온 낱말","meaning":"사전식 뜻풀이","example":"원문 또는 새 예문","evidence":"그 낱말이 들어간 원문 구절 그대로","hanja":"한자어라면 한자, 아니면 빈 문자열"}]}',
      rules: '학생이 어려워할 낱말 12~20개를 고릅니다. 뜻풀이는 표준국어대사전 수준으로 정확히 씁니다.',
      mock(inp) {
        const s = seg(inp.passage);
        return { words: kw(inp.passage, 14).map((w) => { const u = s.units.find((x) => x.text.includes(w)); return { word: w, meaning: '(AI 연결 시 뜻풀이가 채워집니다)', example: u ? u.text : '', evidence: u ? shortS(u.text, 40).replace('…', '') : '', hanja: '' }; }) };
      },
      body(d, v) {
        return '<table class="mt-tbl"><thead><tr><th>낱말</th><th>뜻</th><th>예문</th></tr></thead><tbody>' + arr(d.words).map((w) =>
          '<tr><td class="mt-w">' + (v === 'teacher' ? '<b>' + esc(w.word) + '</b>' + (w.hanja ? '<small>' + esc(w.hanja) + '</small>' : '') : '<span class="mt-hint">' + esc(chosung(w.word)) + '</span>') + '</td><td>' + esc(w.meaning) + '</td><td class="mt-ex">' + esc(v === 'teacher' ? w.example : str(w.example).split(w.word).join(BLANK)) + '</td></tr>').join('') + '</tbody></table>';
      },
      blocks(d, v) {
        return arr(d.words).map((w, i) => ({ p: 'n', runs: [{ t: (i + 1) + '. ' + (v === 'teacher' ? str(w.word) : chosung(w.word)) + '  ', s: 'b' }, { t: str(w.meaning) }, { t: '  — ' + (v === 'teacher' ? str(w.example) : str(w.example).split(w.word).join(BLANK)), s: 'small' }] }));
      },
    },
    {
      id: 'onepage', name: '1쪽 요약 정리', icon: '頁', desc: '시험 직전 한 장으로 보는 요약(흐름·핵심·주의점·확인)', blank: true,
      schema: '{"topic":"주제 한 문장","keyPoints":["반드시 알아야 할 내용"],"flow":[{"label":"단계 이름","text":"내용"}],"cautions":["헷갈리기 쉬운 점"],"check":[{"q":"짧은 확인 질문","a":"답"}]}',
      rules: 'keyPoints 4~6개, flow 3~6단계, cautions 2~4개, check 4~6개. 전체가 A4 한 쪽에 들어가도록 짧게 씁니다.',
      mock(inp) {
        const s = seg(inp.passage);
        return { topic: shortS(s.units[0] && s.units[0].text, 70), keyPoints: s.paragraphs.map((p) => shortS(p.sentences[0], 45)).slice(0, 5), flow: s.paragraphs.slice(0, 6).map((p) => ({ label: p.label, text: kw(p.text, 2).join(' · ') })), cautions: ['비슷한 개념의 차이를 구분하기'], check: kw(inp.passage, 4).map((w) => ({ q: '‘' + w + '’가 쓰인 부분은?', a: (s.paragraphs.find((p) => p.text.includes(w)) || {}).label || '' })) };
      },
      body(d, v) {
        return '<div class="mt-1p"><div class="mt-topic"><b>주제</b> ' + esc(d.topic) + '</div><div class="mt-1p-grid"><div class="mt-card"><h4>핵심</h4><ol>' + arr(d.keyPoints).map((x) => '<li>' + esc(x) + '</li>').join('') + '</ol></div>' +
          '<div class="mt-card"><h4>흐름</h4>' + arr(d.flow).map((f) => '<div class="mt-step"><b>' + esc(f.label) + '</b> ' + esc(f.text) + '</div>').join('<div class="mt-down">↓</div>') + '</div>' +
          '<div class="mt-card mt-warn"><h4>주의</h4><ul>' + arr(d.cautions).map((x) => '<li>' + esc(x) + '</li>').join('') + '</ul></div>' +
          '<div class="mt-card"><h4>확인</h4><ol>' + arr(d.check).map((c) => '<li>' + esc(c.q) + (v === 'teacher' ? ' <span class="mt-ans">' + esc(c.a) + '</span>' : ' <span class="mt-line"></span>') + '</li>').join('') + '</ol></div></div></div>';
      },
      blocks(d, v) {
        const out = [P('주제  ' + str(d.topic), 'b'), PH('핵심')];
        arr(d.keyPoints).forEach((x, i) => out.push(PI((i + 1) + ') ' + str(x))));
        out.push(PH('흐름'));
        arr(d.flow).forEach((f) => out.push(PI('▷ ' + str(f.label) + ': ' + str(f.text))));
        out.push(PH('주의'));
        arr(d.cautions).forEach((x) => out.push(PI('! ' + str(x))));
        out.push(PH('확인'));
        arr(d.check).forEach((c, i) => { out.push(PI((i + 1) + ') ' + str(c.q))); if (v === 'teacher') out.push(PA('[답] ' + str(c.a))); });
        return out;
      },
    },
    {
      id: 'oxsheet', name: 'OX 정리', icon: '是', desc: '근거와 함께 보는 OX 20문 정리', blank: true,
      schema: '{"items":[{"statement":"진술","answer":"O 또는 X","explanation":"판단 이유","evidence":"원문 그대로 복사한 구절"}]}',
      rules: '20문항. O와 X를 비슷한 수로 섞고, X 진술은 원문 내용을 바꿔 쓴 뒤 한 군데만 어긋나게 만듭니다.',
      mock(inp) {
        const r = E().practice({ passage: inp.passage, genre: seg(inp.passage).genre, sections: [] }, JK.slot('02'), 20);
        return { items: r.items.map((x) => ({ statement: x.statement, answer: x.answer, explanation: x.explanation, evidence: x.quote })) };
      },
      body(d, v, src) {
        return '<table class="mt-tbl mt-ox"><thead><tr><th>#</th><th>진술</th><th>O/X</th>' + (v === 'teacher' ? '<th>근거</th>' : '') + '</tr></thead><tbody>' + arr(d.items).map((x, i) =>
          '<tr><td>' + (i + 1) + '</td><td>' + esc(x.statement) + '</td><td class="mt-c">' + (v === 'teacher' ? '<b class="mt-ans">' + esc(str(x.answer).toUpperCase().charAt(0)) + '</b>' : '<span class="mt-sq"></span>') + '</td>' +
          (v === 'teacher' ? '<td class="mt-ex">' + esc(x.explanation) + evq(quoteOf(x), src) + '</td>' : '') + '</tr>').join('') + '</tbody></table>';
      },
      blocks(d, v) {
        const out = [];
        arr(d.items).forEach((x, i) => { out.push(P((i + 1) + '. ' + str(x.statement) + '  ( O / X )')); if (v === 'teacher') out.push(PA('[정답] ' + str(x.answer) + '  ' + str(x.explanation) + (quoteOf(x) ? ' 〔근거〕 “' + quoteOf(x) + '”' : ''))); });
        return out;
      },
    },
    {
      id: 'chosung', name: '초성 빈칸 복습지', icon: '初', desc: '핵심어 자리를 초성 힌트로 비운 복습지', blank: true,
      schema: '{"items":[{"sentence":"핵심어 자리를 (   )로 비운 문장","answer":"정답 낱말","evidence":"원문 그대로 복사한 구절"}]}',
      rules: '15~25문항. 원문 순서대로 고르게 뽑고, answer 는 원문에 나온 낱말이어야 합니다.',
      mock(inp) {
        const s = seg(inp.passage);
        const words = kw(inp.passage, 30);
        const items = [];
        s.units.forEach((u) => { if (items.length >= 20) return; const w = words.find((x) => u.text.includes(x) && !items.some((b) => b.answer === x)); if (w) items.push({ sentence: u.text.replace(w, '(   )'), answer: w, evidence: u.text }); });
        return { items };
      },
      body(d, v, src) {
        return '<ol class="mt-cs">' + arr(d.items).map((x) => '<li>' + esc(blankOut(x.sentence, x.answer)).replace(esc(BLANK), '<span class="mt-blank">' + (v === 'teacher' ? '<b class="mt-ans">' + esc(x.answer) + '</b>' : esc(chosung(x.answer))) + '</span>') + '</li>').join('') + '</ol>' + evSummary(arr(d.items), src);
      },
      blocks(d, v) {
        return arr(d.items).map((x, i) => P((i + 1) + '. ' + blankOut(x.sentence, x.answer).replace(BLANK, '( ' + (v === 'teacher' ? str(x.answer) : chosung(x.answer)) + ' )')));
      },
    },
    {
      id: 'grammar', name: '문법 체계표', icon: '法', desc: '문법 단원 개념·정의·예시를 표로, 빈칸 복습형 전환', blank: true, needUnit: true,
      schema: '{"unit":"단원명","rows":[{"group":"상위 갈래","concept":"개념","definition":"정의","example":"예시"}],"tips":["헷갈리는 점"]}',
      rules: '선택한 문법 단원을 학교 문법(2022 개정 교육과정) 기준으로 정리합니다. rows 8~16개. 예시는 분석이 갈리지 않는 확실한 것만 씁니다. 원문이 주어지면 원문 속 예시를 우선 씁니다.',
      mock(inp) {
        const unit = inp.unit || '품사';
        return { unit, rows: (GRAMMAR[unit] || GRAMMAR['품사']).map((r) => ({ group: unit, concept: r[0], definition: r[1], example: r[2] })), tips: ['정의와 예시를 짝지어 외우기'] };
      },
      body(d, v) {
        return '<div class="mt-topic"><b>단원</b> ' + esc(d.unit) + '</div><table class="mt-tbl"><thead><tr><th>갈래</th><th>개념</th><th>정의</th><th>예시</th></tr></thead><tbody>' + arr(d.rows).map((r) =>
          '<tr><td>' + esc(r.group) + '</td><td><b>' + esc(r.concept) + '</b></td><td>' + (v === 'teacher' ? esc(r.definition) : '<span class="mt-line wide"></span>') + '</td><td class="mt-ex">' + (v === 'teacher' ? esc(r.example) : '<span class="mt-line"></span>') + '</td></tr>').join('') + '</tbody></table>' +
          (arr(d.tips).length ? '<div class="mt-box"><b>헷갈리는 점</b><ul>' + arr(d.tips).map((x) => '<li>' + esc(x) + '</li>').join('') + '</ul></div>' : '');
      },
      blocks(d, v) {
        const out = [P('단원  ' + str(d.unit), 'b')];
        arr(d.rows).forEach((r) => out.push({ p: 'n', runs: [{ t: '· ' + str(r.concept) + '  ', s: 'b' }, { t: v === 'teacher' ? str(r.definition) + '  예) ' + str(r.example) : '____________________  예) __________' }] }));
        arr(d.tips).forEach((x) => out.push(PI('! ' + str(x))));
        return out;
      },
    },
    {
      id: 'print', name: '프린트 내용 정리', icon: '錄', desc: '학교 프린트·필기를 깔끔한 정리본과 빈칸본으로', blank: true,
      schema: '{"title":"정리 제목","sections":[{"title":"소제목","points":[{"text":"정리 문장","key":"이 문장의 핵심어(빈칸이 될 말)"}]}]}',
      rules: '학교 프린트 내용(없으면 원문)을 빠짐없이 소제목별로 다시 정리합니다. 프린트에 없는 내용을 덧붙이지 않습니다. key 는 text 안에 그대로 들어 있어야 합니다.',
      mock(inp) {
        const src = inp.print || inp.passage;
        const s = seg(src);
        return { title: (inp.title || '프린트') + ' 정리', sections: s.paragraphs.map((p) => ({ title: kw(p.text, 1)[0] || p.label, points: p.sentences.slice(0, 4).map((x) => ({ text: x, key: kw(x, 1)[0] || '' })) })) };
      },
      body(d, v) {
        return arr(d.sections).map((sc, i) => '<div class="mt-sec"><h4>' + (i + 1) + '. ' + esc(sc.title) + '</h4><ul>' + arr(sc.points).map((pt) => {
          const t = esc(pt.text), k = esc(pt.key);
          return '<li>' + (k && t.includes(k) ? t.replace(k, v === 'teacher' ? '<b class="mt-ans">' + k + '</b>' : '<span class="mt-blank">' + esc(chosung(pt.key)) + '</span>') : t) + '</li>';
        }).join('') + '</ul></div>').join('');
      },
      blocks(d, v) {
        const out = [];
        arr(d.sections).forEach((sc, i) => { out.push(P((i + 1) + '. ' + str(sc.title), 'b')); arr(sc.points).forEach((pt) => out.push(PI('· ' + (v === 'teacher' || !pt.key ? str(pt.text) : str(pt.text).replace(pt.key, '( ' + chosung(pt.key) + ' )'))))); });
        return out;
      },
    },
    {
      id: 'essay', name: '서술형 대비 문제', icon: '述', desc: '조건·모범 답안·채점 기준이 있는 서술형', blank: true,
      schema: '{"items":[{"question":"서술형 물음","condition":"답안 조건","modelAnswer":"모범 답안","rubric":["채점 기준(배점)"],"evidence":"원문 그대로 복사한 구절"}]}',
      rules: '6~8문항. 구절 찾아 쓰기, 이유 설명, 표현 효과, 비교·적용 문항을 섞습니다. 기출 문제가 주어지면 그 형식을 참고합니다.',
      mock(inp) {
        const s = seg(inp.passage);
        return { items: kw(inp.passage, 6).map((w) => { const u = s.units.find((x) => x.text.includes(w)) || { text: '' }; return { question: '윗글에서 ‘' + w + '’의 의미를 문맥에 맞게 서술하시오.', condition: '윗글의 낱말을 활용하여 한 문장으로 쓸 것', modelAnswer: u.text, rubric: ['핵심어 포함 3점', '문장 완결 2점'], evidence: u.text }; }) };
      },
      body(d, v, src) {
        return arr(d.items).map((x, i) => '<div class="mt-q"><p><b>' + (i + 1) + '.</b> ' + esc(x.question) + '</p>' + (x.condition ? '<p class="mt-cond">[조건] ' + esc(x.condition) + '</p>' : '') +
          (v === 'teacher' ? '<div class="mt-ansbox"><b>모범 답안</b> ' + esc(x.modelAnswer) + '<br>' + arr(x.rubric).map((r) => '· ' + esc(r)).join('<br>') + evq(quoteOf(x), src) + '</div>' : '<div class="mt-write"></div>') + '</div>').join('');
      },
      blocks(d, v) {
        const out = [];
        arr(d.items).forEach((x, i) => {
          out.push(P((i + 1) + '. ' + str(x.question), 'b'));
          if (x.condition) out.push(PI('[조건] ' + str(x.condition)));
          if (v === 'teacher') { out.push(PA('[모범 답안] ' + str(x.modelAnswer))); arr(x.rubric).forEach((r) => out.push(PA('· ' + str(r)))); } else out.push(P(''), P(''));
        });
        return out;
      },
    },
    {
      id: 'compare', name: '작품 전체 표 정리', icon: '表', desc: '여러 작품·지문을 같은 기준으로 비교한 표 (지문 사이를 === 줄로 구분)',
      schema: '{"columns":["갈래","화자·서술자","중심 소재","주제","표현·전개 특징"],"rows":[{"work":"작품(지문) 이름","cells":["열 순서대로 내용"]}],"common":"공통점","diff":"차이점"}',
      rules: '원문은 === 줄로 나뉜 여러 작품입니다. 작품마다 한 행을 만들고, 칸마다 열다섯 자 안팎으로 씁니다.',
      mock(inp) {
        const works = splitWorks(inp.passage);
        return { columns: ['갈래', '중심 소재', '첫 문장'], rows: works.map((w) => ({ work: w.title, cells: [JK.genre(E().detectGenre(w.text).genre).name, kw(w.text, 2).join(', '), shortS(w.text.split('\n')[0], 30)] })), common: '', diff: '' };
      },
      body(d) {
        return '<table class="mt-tbl mt-cmp"><thead><tr><th>작품</th>' + arr(d.columns).map((c) => '<th>' + esc(c) + '</th>').join('') + '</tr></thead><tbody>' + arr(d.rows).map((r) => '<tr><td><b>' + esc(r.work) + '</b></td>' + arr(r.cells).map((c) => '<td>' + esc(c) + '</td>').join('') + '</tr>').join('') + '</tbody></table>' +
          (d.common || d.diff ? '<div class="mt-box">' + (d.common ? '<b>공통점</b> ' + esc(d.common) + '<br>' : '') + (d.diff ? '<b>차이점</b> ' + esc(d.diff) : '') + '</div>' : '');
      },
      blocks(d) {
        const out = [];
        arr(d.rows).forEach((r) => { out.push(P('▶ ' + str(r.work), 'b')); arr(d.columns).forEach((c, i) => out.push(PI(str(c) + ': ' + str(arr(r.cells)[i])))); });
        if (d.common) out.push(P('공통점  ' + str(d.common)));
        if (d.diff) out.push(P('차이점  ' + str(d.diff)));
        return out;
      },
    },
    {
      id: 'cover', name: '표지·목차', icon: '題', desc: '작품 목록(한 줄에 하나)으로 표지와 목차 쪽 만들기',
      schema: '{"title":"교재 제목","subtitle":"부제","items":[{"no":"1","title":"작품명","author":"작가","genre":"갈래","note":"한 줄 소개"}]}',
      rules: '원문 각 줄이 작품 하나입니다. 작가와 갈래는 확실할 때만 쓰고, 모르면 빈 문자열로 둡니다. 한 줄 소개는 스무 자 이내로 씁니다.',
      mock(inp) {
        const lines = String(inp.passage || '').split('\n').map((x) => x.trim()).filter(Boolean);
        return { title: inp.title || '국어 자료집', subtitle: '진국어연구소 수업 자료', items: lines.map((l, i) => { const m = l.split(/\s*[,·\-–]\s*/); return { no: String(i + 1), title: m[0], author: m[1] || '', genre: m[2] || '', note: '' }; }) };
      },
      body(d) {
        return '<div class="mt-cover"><div class="mt-cover-seal">眞</div><h1>' + esc(d.title) + '</h1><p>' + esc(d.subtitle) + '</p><div class="mt-cover-line"></div><small>진국어연구소</small></div>' +
          '<div class="mt-pb"></div><h2 class="mt-toc-h">차례</h2><ol class="mt-toc">' + arr(d.items).map((x) => '<li><span class="mt-toc-no">' + esc(x.no) + '</span><b>' + esc(x.title) + '</b>' + (x.author ? ' <em>' + esc(x.author) + '</em>' : '') + (x.genre ? ' <span class="mt-tag">' + esc(x.genre) + '</span>' : '') + (x.note ? '<small>' + esc(x.note) + '</small>' : '') + '</li>').join('') + '</ol>';
      },
      blocks(d) {
        const out = [{ p: 'c', runs: [{ t: '' }] }, { p: 'c', runs: [{ t: str(d.title), s: 'title' }] }, { p: 'c', runs: [{ t: str(d.subtitle), s: 'small' }] }, { p: 'c', runs: [{ t: '차례', s: 'sec' }], pageBreak: true }];
        arr(d.items).forEach((x) => out.push(P(str(x.no) + '. ' + str(x.title) + (x.author ? '  ' + str(x.author) : '') + (x.genre ? '  [' + str(x.genre) + ']' : ''))));
        return out;
      },
    },
    {
      id: 'comic', name: '요약 그림', icon: '畫', kind: 'comic', desc: '1컷 요약 그림 또는 4컷 만화 (Gemini 이미지 모델 필요)', needMode: true,
      schema: '{"mode":"one 또는 four","title":"그림 제목","scenes":[{"caption":"칸 아래 설명(20자 이내)","description":"그림에 그릴 장면 묘사(인물·배경·행동·표정)"}],"style":"그림체"}',
      rules: '원문 내용을 학생이 이해하기 쉬운 장면으로 바꿉니다. one 이면 scenes 1개(핵심 구조를 담은 한 장면), four 면 scenes 4개(기승전결). 실존 인물의 얼굴 묘사, 폭력적 묘사는 피합니다. 그림 안 글자는 넣지 않게 설명합니다.',
      mock(inp) {
        const s = seg(inp.passage);
        const n = inp.mode === 'four' ? 4 : 1;
        return { mode: n === 4 ? 'four' : 'one', title: inp.title || '요약 그림', scenes: Array.from({ length: n }, (_, i) => { const p = s.paragraphs[Math.min(i, s.paragraphs.length - 1)] || { text: '' }; return { caption: shortS(kw(p.text, 2).join(' · ') || '장면 ' + (i + 1), 20), description: shortS(p.text, 80) }; }), style: '부드러운 수채화풍 교육용 삽화' };
      },
      body(d, v, src, passage, doc) {
        const sc = arr(d.scenes);
        return (doc && doc.image ? '<div class="mt-img"><img src="' + esc(doc.image) + '" alt="' + esc(d.title) + '"></div>' : '<div class="mt-noimg">그림이 아직 없습니다. 「그림 만들기」를 눌러 주세요. (Google Gemini 이미지 모델이 필요합니다)</div>') +
          '<div class="mt-scenes mt-scenes-' + sc.length + '">' + sc.map((x, i) => '<div class="mt-scene"><b>' + (sc.length > 1 ? (i + 1) + '컷 · ' : '') + esc(x.caption) + '</b><p>' + esc(x.description) + '</p></div>').join('') + '</div>';
      },
      blocks(d) {
        const out = [P(str(d.title), 'b')];
        arr(d.scenes).forEach((x, i) => { out.push(P((i + 1) + ') ' + str(x.caption), 'b')); out.push(PI(str(x.description))); });
        out.push(P('※ 그림은 인쇄·PDF로 받아 주세요. HWPX에는 장면 설명만 들어갑니다.', 'small'));
        return out;
      },
    },
  ];
  const TYPE = (id) => TYPES.find((t) => t.id === id);

  function labelOf(nodes, id) { const n = arr(nodes).find((x) => x.id === id); return n ? n.label : id; }
  function splitWorks(text) {
    return String(text || '').split(/\n\s*={3,}\s*\n/).map((t, i) => {
      const lines = t.trim().split('\n');
      const first = (lines[0] || '').trim();
      const titled = /^\[.+\]$|^「.+」|^<.+>$/.test(first) || (first.length <= 25 && lines.length > 1);
      return { title: titled ? first.replace(/^\[|\]$/g, '') : '작품 ' + (i + 1), text: (titled ? lines.slice(1).join('\n') : t).trim() };
    }).filter((w) => w.text);
  }
  function evq(q, src) {
    if (!q) return '';
    const ok = E().evidenceFound(q, src || '');
    return ' <q class="mt-q-ev' + (ok ? '' : ' mt-miss') + '" title="' + (ok ? '원문과 일치' : '원문에서 찾지 못함') + '">' + esc(q) + '</q>';
  }
  function evSummary(list, src) {
    const withQ = list.filter((x) => quoteOf(x));
    if (!withQ.length) return '';
    const ok = withQ.filter((x) => E().evidenceFound(quoteOf(x), src || '')).length;
    return '<p class="mt-evsum no-print">근거 원문 확인 ' + ok + '/' + withQ.length + '</p>';
  }
  function blanksHtml(list, v, src, title) {
    if (!list.length) return '';
    return '<div class="mt-sec"><h4>' + esc(title) + '</h4><ol class="mt-cs">' + list.map((b) => '<li>' + esc(blankOut(b.sentence, b.answer)).replace(esc(BLANK), '<span class="mt-blank">' + (v === 'teacher' ? '<b class="mt-ans">' + esc(b.answer) + '</b>' : esc(chosung(b.answer))) + '</span>') + '</li>').join('') + '</ol>' + evSummary(list, src) + '</div>';
  }

  // 근거 검사: evidence/quote 가 있는 모든 항목을 원문과 대조
  function evidenceStats(type, data, src) {
    const quotes = [];
    const walk = (o) => {
      if (!o || typeof o !== 'object') return;
      if (Array.isArray(o)) { o.forEach(walk); return; }
      if (typeof o.evidence === 'string' && o.evidence) quotes.push(o.evidence);
      if (typeof o.quote === 'string' && o.quote) quotes.push(o.quote);
      Object.keys(o).forEach((k) => { if (k !== 'evidence' && k !== 'quote') walk(o[k]); });
    };
    walk(data);
    const found = quotes.filter((q) => E().evidenceFound(q, src || '')).length;
    return { total: quotes.length, found };
  }

  // ---------- 생성 ----------
  const SYSTEM = [
    '당신은 진국어연구소의 수업 자료 편집 연구원입니다. 중·고등학교 국어 수업에서 바로 나눠 줄 정리 자료를 만듭니다.',
    '[공통 규칙]',
    '1. 출력은 지정된 JSON 하나뿐입니다. 설명이나 코드 블록 표시를 붙이지 않습니다.',
    '2. 원문에 없는 사실을 만들어 넣지 않습니다. 원문 밖 지식은 널리 확인된 일반 사실만 씁니다.',
    '3. evidence 와 quote 는 원문에서 글자 그대로 복사한 연속 구절입니다. 줄이거나 바꿔 쓰지 않습니다.',
    '4. 학생이 읽는 문장은 짧고 분명하게, "~이다/~한다" 문체로 씁니다.',
    '5. 원문의 문단(연) 이름은 "1문단", "1연"처럼 씁니다.',
  ].join('\n');

  // input: { title, passage, extra, print, exam, unit, mode }
  async function generate(typeId, input) {
    const t = TYPE(typeId);
    if (!t) throw new Error('알 수 없는 자료 종류입니다: ' + typeId);
    const inp = Object.assign({ title: '', passage: '', extra: '', print: '', exam: '' }, input || {});
    if (!t.needUnit && !str(inp.passage) && !(t.id === 'print' && str(inp.print))) throw new Error('원문을 넣어 주세요.');
    const warnings = [];
    if (!JK.ai.isOn()) {
      const data = t.mock(inp);
      warnings.push('AI가 연결되지 않아 규칙 기반 초안으로 만들었습니다. 원문 문장을 뽑아 배치한 뼈대이므로, 설정에서 AI를 연결하면 뜻풀이·해설·관계가 채워집니다.');
      return { data, engine: 'practice', provider: '', model: '', warnings };
    }
    const user = [
      '[자료 종류] ' + t.name + ' — ' + t.desc,
      '[작성 규칙]\n' + t.rules,
      t.needUnit ? '[문법 단원] ' + (inp.unit || '품사') : '',
      t.needMode ? '[형식] ' + (inp.mode === 'four' ? 'four (4컷)' : 'one (1컷)') : '',
      '[출력 JSON 형식]\n' + t.schema,
      inp.extra ? '[선생님 추가 요청]\n' + inp.extra : '',
      inp.print ? '[학교 프린트·필기 내용]\n' + inp.print : '',
      inp.exam ? '[참고할 기출 문제]\n' + inp.exam : '',
      '[원문' + (inp.title ? ': ' + inp.title : '') + ']\n' + (inp.passage || '(원문 없음)'),
    ].filter(Boolean).join('\n\n');
    const r = await JK.ai.generateJson({ system: SYSTEM, user, temperature: 0.5, meta: { purpose: 'materials', label: (inp.title || '자료') + ' · ' + t.name, mock: () => t.mock(inp) } });
    if (r.switched) warnings.push('주 공급자가 응답하지 않아 보조 공급자(' + r.provider + ')로 만들었습니다.');
    return { data: r.data || {}, engine: 'ai', provider: r.provider, model: r.model, warnings };
  }

  async function makeImage(doc) {
    const d = doc.data || {};
    const sc = arr(d.scenes);
    const prompt = [
      sc.length > 1 ? 'Create a single image laid out as a 2x2 four-panel educational comic strip (four equal panels, thin white gutters).' : 'Create a single clear educational illustration that summarizes a text for high-school students.',
      'Style: ' + (d.style || 'soft watercolor, warm and friendly classroom illustration') + '. No text, letters or speech bubbles inside the image.',
      sc.map((x, i) => (sc.length > 1 ? 'Panel ' + (i + 1) + ': ' : 'Scene: ') + str(x.description)).join('\n'),
    ].join('\n');
    return JK.ai.generateImage(prompt, { label: (doc.title || '') + ' · 요약 그림' });
  }

  // ---------- 출력 ----------
  function themeOf(id) { return THEMES.find((t) => t.id === id) || THEMES[0]; }
  function themeVars(th) { return '--mt-ink:' + th.ink + ';--mt-ac:' + th.accent + ';--mt-soft:' + th.soft + ';--mt-2:' + (th.second || th.accent) + ';--mt-head:' + (th.head === 'serif' ? 'var(--mt-serif)' : 'var(--ui)'); }
  // doc: { type, title, data, theme, paper, view, passage, print, image }, opts.bare = 머리·꼬리 없이 본문만(원클릭 교재용)
  function renderHtml(doc, opts) {
    const t = TYPE(doc.type) || TYPES[0];
    const th = themeOf(doc.theme);
    const view = doc.view === 'teacher' ? 'teacher' : 'student';
    const src = [doc.passage, doc.print].filter(Boolean).join('\n');
    const body = t.body(doc.data || {}, view, src, doc.passage, doc);
    if (opts && opts.bare) return '<div class="mt-bare mt-th-' + th.id + '" style="' + themeVars(th) + '"><div class="mt-band"><span>' + esc(t.name) + '</span></div>' + body + '</div>';
    const academy = (JK.getSettings && JK.getSettings().design && JK.getSettings().design.academy) || '진국어연구소';
    return '<div class="mt-doc mt-th-' + th.id + ' mt-paper-' + (doc.paper === 'B4' ? 'B4' : 'A4') + '" style="' + themeVars(th) + '">' +
      '<header class="mt-head"><span class="mt-brand">' + esc(academy) + '</span><span class="mt-kind">' + esc(t.name) + (t.blank ? ' · ' + (view === 'teacher' ? '교사용' : '학생용') : '') + '</span></header>' +
      '<h1 class="mt-title">' + esc(doc.title || t.name) + '</h1>' + body +
      '<footer class="mt-foot">진국어연구소 · 근거까지 진국인 국어 자료</footer></div>';
  }
  function toBlocks(doc) {
    const t = TYPE(doc.type) || TYPES[0];
    const view = doc.view === 'teacher' ? 'teacher' : 'student';
    return [{ p: 'c', runs: [{ t: t.name + (t.blank ? ' · ' + (view === 'teacher' ? '교사용' : '학생용') : ''), s: 'small' }] }].concat(t.blocks(doc.data || {}, view, doc));
  }

  JK.ui.addStyle('room-materials', `
.mt-layout { display: grid; grid-template-columns: minmax(340px, 430px) minmax(0, 1fr); gap: 18px; align-items: start; }
.mt-types { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
.mt-type { border: 1.5px solid var(--line); border-radius: 11px; padding: 8px 9px; background: #fffdf9; cursor: pointer; text-align: left; }
.mt-type:hover { border-color: #d7c7ac; }
.mt-type.on { border-color: var(--accent); background: var(--accent-soft); }
.mt-type b { font-size: 13.5px; display: flex; gap: 6px; align-items: center; }
.mt-type b i { font-style: normal; font-family: var(--serif); background: var(--ink); color: #fff; border-radius: 5px; padding: 0 5px; font-size: 12px; }
.mt-type.on b i { background: var(--accent); }
.mt-type span { display: block; font-size: 11.5px; color: var(--ink2); margin-top: 3px; line-height: 1.4; }
.mt-doc, .mt-bare { --mt-serif: "함초롬바탕", "HCR Batang", "Noto Serif KR", "바탕", serif; color: var(--mt-ink); font-family: var(--mt-serif); font-size: 10.3pt; line-height: 1.65; }
.mt-doc { background: #fff; margin: 0 auto; padding: 13mm 12mm; box-shadow: 0 6px 24px rgba(40,25,5,.18); }
.mt-paper-A4 { width: 210mm; min-height: 297mm; }
.mt-paper-B4 { width: 257mm; min-height: 364mm; }
.mt-th-mosi.mt-doc { background: #fffdf8; }
.mt-head { display: flex; justify-content: space-between; font-family: var(--ui); font-size: 8.5pt; color: var(--mt-ac); border-bottom: 2px solid var(--mt-ac); padding-bottom: 4px; }
.mt-th-meok .mt-head { border-bottom: 3px double var(--mt-ink); color: var(--mt-ink); }
.mt-title { font-family: var(--mt-head); font-size: 19pt; margin: 8px 0 12px; letter-spacing: -.02em; color: var(--mt-ink); }
.mt-th-dancheong .mt-title { background: var(--mt-ac); color: #fff; padding: 6px 12px; border-left: 10px solid var(--mt-2); }
.mt-th-celadon .mt-title { border-bottom: 6px solid var(--mt-soft); display: inline-block; }
.mt-th-jjok .mt-title { border-left: 6px solid var(--mt-ac); padding-left: 10px; }
.mt-foot { margin-top: 14px; border-top: 1px solid #bbb; padding-top: 4px; font-family: var(--ui); font-size: 8pt; color: #777; text-align: center; }
.mt-band { font-family: var(--ui); font-weight: 700; font-size: 10pt; color: var(--mt-ac); border-left: 4px solid var(--mt-ac); padding: 2px 8px; margin: 10px 0 8px; background: var(--mt-soft); }
.mt-topic { background: var(--mt-soft); border-radius: 8px; padding: 7px 11px; margin-bottom: 10px; }
.mt-topic b, .mt-box b { color: var(--mt-ac); font-family: var(--ui); }
.mt-box { border: 1.5px solid var(--mt-ac); border-radius: 8px; padding: 8px 11px; margin-top: 10px; break-inside: avoid; }
.mt-box ul, .mt-sec ul, .mt-card ul, .mt-card ol { margin: 4px 0 0; padding-left: 1.3em; }
.mt-flow { display: flex; flex-direction: column; align-items: stretch; }
.mt-node { display: grid; grid-template-columns: 62px 1fr; border: 1.5px solid var(--mt-ac); border-radius: 10px; overflow: hidden; break-inside: avoid; }
.mt-node-l { background: var(--mt-ac); color: #fff; font-family: var(--ui); font-weight: 700; display: grid; place-items: center; font-size: 9.5pt; }
.mt-node-b { padding: 6px 10px; }
.mt-node-b p { margin: 2px 0 0; }
.mt-arrow { text-align: center; color: var(--mt-ac); font-family: var(--ui); font-size: 8.5pt; padding: 2px 0; }
.mt-arrow::before { content: "▼ "; }
.mt-mm { display: grid; grid-template-columns: 1fr 150px 1fr; gap: 12px; align-items: center; }
.mt-mm-c { display: grid; place-items: center; }
.mt-mm-c span { background: var(--mt-ac); color: #fff; border-radius: 50%; width: 140px; height: 140px; display: grid; place-items: center; text-align: center; font-family: var(--mt-head); font-weight: 700; font-size: 13pt; padding: 10px; }
.mt-mm-col { display: grid; gap: 8px; }
.mt-mm-b { border: 1.5px solid var(--mt-ac); border-radius: 12px; padding: 6px 10px; background: var(--mt-soft); break-inside: avoid; }
.mt-mm-b ul { margin: 2px 0 0; padding-left: 1.1em; font-size: 9.5pt; }
.mt-pp-row, .mt-wing-row { display: grid; grid-template-columns: 1fr 34%; gap: 10px; margin-bottom: 8px; break-inside: avoid; }
.mt-pp-text, .mt-wing-text { text-align: justify; }
.mt-pp-text mark { background: color-mix(in srgb, var(--mt-ac) 22%, #fff); padding: 0 1px; }
.mt-pp-text sup, .mt-pp-notes sup { color: var(--mt-ac); font-weight: 700; font-family: var(--ui); }
.mt-pp-notes, .mt-wing-note { border-left: 2px dashed var(--mt-ac); padding-left: 8px; font-size: 9pt; font-family: var(--ui); color: #333; }
.mt-pp-notes p, .mt-wing-note p { margin: 0 0 4px; }
.mt-pp-notes em { font-style: normal; background: var(--mt-soft); color: var(--mt-ac); border-radius: 4px; padding: 0 4px; font-size: 8pt; }
.mt-wing-note p { background: var(--mt-soft); border-radius: 6px; padding: 3px 6px; }
.mt-lab { display: inline-block; font-family: var(--ui); font-size: 8pt; font-weight: 700; color: #fff; background: var(--mt-ac); border-radius: 4px; padding: 0 5px; margin-right: 5px; }
.mt-key { margin-top: 3px; font-family: var(--ui); font-size: 9pt; color: var(--mt-ac); font-weight: 700; }
.mt-tbl { width: 100%; border-collapse: collapse; font-size: 9.6pt; margin: 4px 0; }
.mt-tbl th { background: var(--mt-ac); color: #fff; font-family: var(--ui); font-size: 9pt; padding: 4px 6px; text-align: left; }
.mt-th-meok .mt-tbl th { background: var(--mt-ink); }
.mt-tbl td { border-bottom: 1px solid #ccc; padding: 4px 6px; vertical-align: top; }
.mt-tbl tr { break-inside: avoid; }
.mt-tbl .mt-w { width: 18%; }
.mt-tbl .mt-w small { display: block; color: #777; }
.mt-ex { color: #444; font-size: 9pt; }
.mt-c { text-align: center; width: 48px; }
.mt-sq { display: inline-block; width: 18px; height: 18px; border: 1.3px solid #555; border-radius: 3px; }
.mt-hint { font-family: var(--ui); font-weight: 700; letter-spacing: .15em; color: var(--mt-ac); }
.mt-ans { color: #c00000; font-family: var(--ui); }
.mt-blank { display: inline-block; min-width: 70px; border-bottom: 1.3px solid #333; text-align: center; font-family: var(--ui); color: var(--mt-ac); font-weight: 700; letter-spacing: .1em; padding: 0 4px; }
.mt-line { display: inline-block; min-width: 90px; border-bottom: 1px solid #888; height: 1em; }
.mt-line.wide { min-width: 100%; }
.mt-cs { padding-left: 1.5em; margin: 4px 0; }
.mt-cs li { margin-bottom: 5px; break-inside: avoid; }
.mt-sec { margin-bottom: 10px; }
.mt-sec h4 { font-family: var(--ui); color: var(--mt-ac); margin: 8px 0 3px; font-size: 11pt; }
.mt-1p-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.mt-card { border: 1.5px solid var(--mt-ac); border-radius: 10px; padding: 8px 11px; break-inside: avoid; }
.mt-card h4 { margin: 0 0 4px; font-family: var(--ui); color: var(--mt-ac); }
.mt-card.mt-warn { border-style: dashed; }
.mt-step { background: var(--mt-soft); border-radius: 6px; padding: 3px 8px; }
.mt-down { text-align: center; color: var(--mt-ac); line-height: 1.2; }
.mt-q { margin-bottom: 12px; break-inside: avoid; }
.mt-q p { margin: 0 0 3px; }
.mt-cond { font-size: 9.3pt; color: #444; }
.mt-write { height: 62px; border: 1px solid #aaa; border-radius: 6px; background: repeating-linear-gradient(transparent 0 19px, #ddd 19px 20px); }
.mt-ansbox { color: #c00000; font-family: var(--ui); font-size: 9pt; background: #fff6f5; border-radius: 6px; padding: 5px 8px; }
.mt-q-ev { color: #2f5fa8; font-size: 8.6pt; quotes: "“" "”"; }
.mt-miss { color: #b7791f !important; text-decoration: underline wavy; font-family: var(--ui); font-size: 8pt; }
.mt-evsum { font-family: var(--ui); font-size: 8.5pt; color: #2f7a5b; }
.mt-cover { min-height: 230mm; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; border: 2px solid var(--mt-ac); outline: 6px double var(--mt-soft); outline-offset: -14px; }
.mt-cover h1 { font-family: var(--mt-head); font-size: 30pt; margin: 18px 0 6px; }
.mt-cover-seal { width: 70px; height: 70px; border-radius: 14px; background: var(--mt-ac); color: #fff; font-size: 40px; display: grid; place-items: center; transform: rotate(-5deg); }
.mt-cover-line { width: 120px; border-top: 2px solid var(--mt-ac); margin: 20px 0 8px; }
.mt-pb { break-after: page; height: 0; }
.mt-toc-h { font-family: var(--mt-head); color: var(--mt-ac); border-bottom: 2px solid var(--mt-ac); padding-bottom: 4px; }
.mt-toc { list-style: none; padding: 0; }
.mt-toc li { display: flex; gap: 8px; align-items: baseline; flex-wrap: wrap; padding: 6px 0; border-bottom: 1px dotted #bbb; }
.mt-toc-no { font-family: var(--ui); color: #fff; background: var(--mt-ac); border-radius: 50%; width: 22px; height: 22px; display: inline-grid; place-items: center; font-size: 9pt; }
.mt-toc em { color: #666; }
.mt-toc small { width: 100%; padding-left: 30px; color: #666; }
.mt-tag { font-family: var(--ui); font-size: 8pt; background: var(--mt-soft); color: var(--mt-ac); border-radius: 4px; padding: 0 5px; }
.mt-img { text-align: center; margin-bottom: 10px; }
.mt-img img { max-width: 100%; max-height: 170mm; border-radius: 10px; border: 1.5px solid var(--mt-ac); }
.mt-noimg { border: 2px dashed var(--mt-ac); border-radius: 10px; padding: 40px 10px; text-align: center; color: #777; font-family: var(--ui); margin-bottom: 10px; }
.mt-scenes { display: grid; gap: 8px; }
.mt-scenes-4 { grid-template-columns: 1fr 1fr; }
.mt-scene { background: var(--mt-soft); border-radius: 8px; padding: 6px 10px; font-size: 9.5pt; }
.mt-scene p { margin: 2px 0 0; color: #444; }
.mt-edit textarea { width: 100%; min-height: 420px; font-family: Consolas, monospace; font-size: 12.5px; }
@media (max-width: 1100px) { .mt-layout { grid-template-columns: 1fr; } }
@media print { .no-print { display: none !important; } #printRoot .mt-doc { box-shadow: none; padding: 0; width: auto; min-height: 0; } }
`);

  // ---------- 방 화면 ----------
  const st = {
    title: '', passage: '', extra: '', print: '', exam: '', unit: '품사', mode: 'one',
    type: 'structure', theme: 'meok', paper: 'A4', doc: null, busy: false, msg: '',
  };
  let saver = null;
  let rootEl = null;
  const setSave = (s) => { const e = $('#mtSave'); if (e) e.textContent = s; };
  function newDoc(type, res) {
    const t = TYPE(type);
    return {
      id: JK.ui.uid('m'), kind: t.kind || 'material', type, title: st.title || t.name, passage: st.passage, print: st.print, extra: st.extra,
      unit: st.unit, mode: st.mode, theme: st.theme, paper: st.paper, view: 'teacher',
      data: res.data, engine: res.engine, provider: res.provider, model: res.model, warnings: res.warnings, image: '', itemCount: 1,
      genre: st.passage ? E().detectGenre(st.passage).genre : undefined,
    };
  }

  function render(main) {
    rootEl = document.createElement('div');
    main.innerHTML = '';
    main.appendChild(rootEl);
    rootEl.innerHTML = '<div class="page-head"><div><h1>디자인 자료실</h1><p>지문을 넣고 자료 종류를 고르면, 근거가 붙은 정리 자료를 인쇄용 디자인으로 만들어 드립니다.</p></div><div class="head-actions"><span class="save-state" id="mtSave"></span><button class="btn" data-mt="new">새 자료</button></div></div>' +
      '<div class="mt-layout"><section id="mtLeft"></section><section id="mtRight"></section></div>';
    drawLeft();
    drawRight();
    rootEl.addEventListener('click', onClick);
    rootEl.addEventListener('input', onInput);
    rootEl.addEventListener('change', onChange);
  }

  function drawLeft() {
    const el = rootEl && $('#mtLeft', rootEl);
    if (!el) return;
    const t = TYPE(st.type);
    el.innerHTML = '<div class="card"><h2><span class="step">1</span>원문</h2>' +
      '<input type="text" id="mtTitle" placeholder="제목 (예: 수면과 기억 공고화)" value="' + esc(st.title) + '">' +
      '<div class="row" style="margin:8px 0"><button class="btn sm" data-mt="file">파일 불러오기</button><button class="btn sm" data-mt="sample">샘플 지문</button><span class="hint">TXT·HWPX·PDF·이미지</span></div>' +
      '<textarea id="mtPassage" rows="9" style="font-family:var(--serif)" placeholder="' + esc(t.id === 'compare' ? '여러 작품을 넣고, 작품 사이를 === 한 줄로 구분하세요.' : t.id === 'cover' ? '작품 목록을 한 줄에 하나씩 넣으세요. 예) 진달래꽃, 김소월, 현대시' : t.needUnit ? '(선택) 문법 예시를 뽑을 원문' : '정리할 지문을 붙여 넣으세요.') + '">' + esc(st.passage) + '</textarea>' +
      '<details class="more"' + (st.print || st.exam || st.extra ? ' open' : '') + '><summary>학교 프린트·기출 문제·추가 요청 (선택)</summary>' +
      '<label class="fld" for="mtPrint">학교 프린트·필기</label><textarea id="mtPrint" rows="3">' + esc(st.print) + '</textarea>' +
      '<label class="fld" for="mtExam">참고 기출 문제</label><textarea id="mtExam" rows="3">' + esc(st.exam) + '</textarea>' +
      '<label class="fld" for="mtExtra">추가 요청</label><textarea id="mtExtra" rows="2">' + esc(st.extra) + '</textarea></details></div>' +
      '<div class="card"><h2><span class="step">2</span>자료 종류 <span class="hint">' + TYPES.length + '종</span></h2><div class="mt-types">' +
      TYPES.map((x) => '<button type="button" class="mt-type' + (x.id === st.type ? ' on' : '') + '" data-mt="type" data-v="' + x.id + '"><b><i>' + esc(x.icon) + '</i>' + esc(x.name) + '</b><span>' + esc(x.desc) + '</span></button>').join('') + '</div>' +
      (t.needUnit ? '<label class="fld" for="mtUnit">문법 단원</label><select id="mtUnit">' + Object.keys(GRAMMAR).map((u) => '<option' + (u === st.unit ? ' selected' : '') + '>' + esc(u) + '</option>').join('') + '</select>' : '') +
      (t.needMode ? '<label class="fld">형식</label><div class="seg">' + [['one', '1컷 요약 그림'], ['four', '4컷 만화']].map((m) => '<button type="button" data-mt="mode" data-v="' + m[0] + '" class="' + (st.mode === m[0] ? 'on' : '') + '">' + m[1] + '</button>').join('') + '</div>' : '') +
      '</div><div class="card"><h2><span class="step">3</span>디자인</h2><label class="fld" for="mtTheme">테마</label><select id="mtTheme">' + THEMES.map((x) => '<option value="' + x.id + '"' + (x.id === st.theme ? ' selected' : '') + '>' + esc(x.name) + ' — ' + esc(x.desc) + '</option>').join('') + '</select>' +
      '<label class="fld">용지</label><div class="seg">' + ['A4', 'B4'].map((p) => '<button type="button" data-mt="paper" data-v="' + p + '" class="' + (st.paper === p ? 'on' : '') + '">' + p + '</button>').join('') + '</div>' +
      '<div class="gen-bar" style="margin-top:14px"><div class="gen-sum">' + (JK.ai.isOn() ? '<span class="chip violet">AI로 만들기</span>' : '<span class="chip warn">연습 모드 · 규칙 기반 초안</span>') + '</div><button class="btn primary" data-mt="gen"' + (st.busy ? ' disabled' : '') + '>' + (st.busy ? '만드는 중…' : esc(t.name) + ' 만들기') + '</button></div>' +
      (st.msg ? '<p class="hint" style="margin-top:8px">' + esc(st.msg) + '</p>' : '') + '</div>';
  }

  function drawRight() {
    const el = rootEl && $('#mtRight', rootEl);
    if (!el) return;
    const d = st.doc;
    if (!d) { el.innerHTML = '<div class="empty"><b>아직 만든 자료가 없습니다</b>왼쪽에서 원문과 자료 종류를 고른 뒤 만들기를 눌러 주세요.</div>'; return; }
    const t = TYPE(d.type);
    const ev = evidenceStats(d.type, d.data, [d.passage, d.print].filter(Boolean).join('\n'));
    el.innerHTML = '<div class="pane-head"><div class="sumbar" style="margin:0"><span class="chip violet">' + esc(t.name) + '</span>' + (d.engine === 'ai' ? '<span class="chip blue">AI · ' + esc(d.model || d.provider) + '</span>' : '<span class="chip warn">연습 모드</span>') +
      (ev.total ? '<span class="chip ' + (ev.found === ev.total ? 'ok' : 'warn') + '">근거 원문 확인 ' + ev.found + '/' + ev.total + '</span>' : '') + '</div>' +
      '<div class="toolbar">' + (t.blank ? '<div class="seg">' + [['student', '학생용'], ['teacher', '교사용']].map((m) => '<button type="button" data-mt="view" data-v="' + m[0] + '" class="' + (d.view === m[0] ? 'on' : '') + '">' + m[1] + '</button>').join('') + '</div>' : '') +
      (d.type === 'comic' ? '<button class="btn sm primary" data-mt="img">' + (d.image ? '그림 다시 만들기' : '그림 만들기') + '</button>' : '') +
      '<button class="btn sm" data-mt="edit">내용 수정</button><button class="btn sm dark" data-mt="print">인쇄·PDF</button><button class="btn sm" data-mt="hwpx">HWPX</button><button class="btn sm" data-mt="json">JSON</button></div></div>' +
      (d.warnings || []).map((w) => '<div class="note" style="margin:0 0 8px">' + esc(w) + '</div>').join('') +
      '<div class="sheet-wrap"><div style="zoom:.8">' + renderHtml(d) + '</div></div>';
  }

  async function run() {
    if (st.busy) return;
    const t = TYPE(st.type);
    st.busy = true; st.msg = '';
    drawLeft();
    try {
      const res = await generate(st.type, { title: st.title, passage: st.passage, extra: st.extra, print: st.print, exam: st.exam, unit: st.unit, mode: st.mode });
      st.doc = newDoc(st.type, res);
      saver = JK.autosaver(() => st.doc, setSave);
      saver.touch();
      toast(t.name + '을(를) 만들었습니다.');
      if (t.id === 'comic' && JK.ai.isOn()) { st.busy = false; drawLeft(); drawRight(); await drawImage(); }
    } catch (e) { st.msg = '실패: ' + e.message; toast(st.msg); }
    st.busy = false;
    drawLeft(); drawRight();
  }
  async function drawImage() {
    const d = st.doc;
    if (!d) return;
    try { toast('그림을 만드는 중입니다…'); d.image = await makeImage(d); d.warnings = (d.warnings || []).filter((w) => w.indexOf('그림:') !== 0); saver && saver.touch(); toast('그림을 만들었습니다.'); }
    catch (e) { d.warnings = (d.warnings || []).filter((w) => w.indexOf('그림:') !== 0).concat(['그림: ' + e.message]); toast(e.message); }
    drawRight();
  }

  async function onClick(ev) {
    const b = ev.target.closest('[data-mt]');
    if (!b) return;
    const a = b.dataset.mt;
    if (a === 'type') { st.type = b.dataset.v; drawLeft(); }
    else if (a === 'mode') { st.mode = b.dataset.v; drawLeft(); }
    else if (a === 'paper') { st.paper = b.dataset.v; if (st.doc) { st.doc.paper = st.paper; saver && saver.touch(); drawRight(); } drawLeft(); }
    else if (a === 'gen') run();
    else if (a === 'new') { st.doc = null; st.msg = ''; setSave(''); drawLeft(); drawRight(); }
    else if (a === 'sample') { const s = JK.SAMPLES[0]; st.title = s.title; st.passage = s.text; drawLeft(); }
    else if (a === 'file') {
      const inp = document.createElement('input');
      inp.type = 'file'; inp.accept = '.txt,.hwpx,.pdf,.png,.jpg,.jpeg,.webp';
      inp.onchange = async () => {
        const f = inp.files[0]; if (!f) return;
        try { toast(f.name + ' 읽는 중…'); const r = await JK.ui.readFileText(f, { mode: 'passage' }); st.passage = r.text; if (!st.title) st.title = f.name.replace(/\.[^.]+$/, ''); drawLeft(); toast(f.name + ' 을(를) 불러왔습니다.'); }
        catch (e) { toast('불러오기 실패: ' + e.message); }
      };
      inp.click();
    }
    else if (a === 'view' && st.doc) { st.doc.view = b.dataset.v; saver && saver.touch(); drawRight(); }
    else if (a === 'img') drawImage();
    else if (a === 'print' && st.doc) JK.exporter.print(renderHtml(st.doc), { paper: st.doc.paper, title: st.doc.title });
    else if (a === 'hwpx' && st.doc) {
      try { await JK.exporter.hwpx({ title: st.doc.title, paper: st.doc.paper, cols: 1, blocks: toBlocks(st.doc) }, st.doc.title + ' ' + TYPE(st.doc.type).name); toast('HWPX를 내려받았습니다.'); }
      catch (e) { toast('실패: ' + e.message); }
    }
    else if (a === 'json' && st.doc) JK.exporter.json({ schema: 'jinkuk.material/v1', type: st.doc.type, typeName: TYPE(st.doc.type).name, title: st.doc.title, engine: st.doc.engine, model: st.doc.model, data: st.doc.data }, st.doc.title + ' ' + TYPE(st.doc.type).name);
    else if (a === 'edit' && st.doc) {
      JK.ui.openModal('<h2>내용 수정</h2><p class="hint">자료 내용(JSON)을 직접 고칠 수 있습니다. 저장하면 미리보기·내보내기에 바로 반영됩니다.</p><div class="mt-edit"><textarea id="mtJson">' + esc(JSON.stringify(st.doc.data, null, 2)) + '</textarea></div><div class="modal-foot"><button class="btn" data-mtm="close">취소</button><button class="btn primary" data-mtm="save">저장</button></div>', { wide: true });
      const box = $('#modal');
      box.onclick = (e2) => {
        const m = e2.target.closest('[data-mtm]');
        if (!m) return;
        if (m.dataset.mtm === 'close') { box.onclick = null; JK.ui.closeModal(); return; }
        try { st.doc.data = JSON.parse($('#mtJson').value); box.onclick = null; JK.ui.closeModal(); saver && saver.touch(); drawRight(); toast('수정했습니다.'); }
        catch (err) { toast('JSON 형식이 올바르지 않습니다: ' + err.message); }
      };
    }
  }
  function onInput(ev) {
    const t = ev.target;
    if (t.id === 'mtTitle') { st.title = t.value; if (st.doc) { st.doc.title = t.value; saver && saver.touch(); } }
    else if (t.id === 'mtPassage') st.passage = t.value;
    else if (t.id === 'mtPrint') st.print = t.value;
    else if (t.id === 'mtExam') st.exam = t.value;
    else if (t.id === 'mtExtra') st.extra = t.value;
  }
  function onChange(ev) {
    const t = ev.target;
    if (t.id === 'mtUnit') st.unit = t.value;
    else if (t.id === 'mtTheme') { st.theme = t.value; if (st.doc) { st.doc.theme = t.value; saver && saver.touch(); drawRight(); } }
  }

  JK.registerRoom({
    id: 'materials', name: '디자인 자료실', icon: '圖', group: '자료', order: 30, kinds: ['material', 'comic'],
    render,
    openDoc(doc) {
      st.doc = doc; st.type = doc.type || 'structure'; st.title = doc.title || ''; st.passage = doc.passage || ''; st.print = doc.print || ''; st.extra = doc.extra || '';
      st.theme = doc.theme || st.theme; st.paper = doc.paper || st.paper; st.unit = doc.unit || st.unit; st.mode = doc.mode || st.mode;
      saver = JK.autosaver(() => st.doc, setSave);
      setSave('저장됨');
      drawLeft(); drawRight();
    },
  });

  JK.materials = { TYPES, THEMES, GRAMMAR, TYPE, generate, makeImage, renderHtml, toBlocks, evidenceStats, chosung };
})();
