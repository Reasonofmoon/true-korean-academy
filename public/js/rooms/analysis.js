// 진국어연구소 · 시험지 분석 (내신 시험지 → 학부모용 A4 리포트 + 동형 출제 지시 → 출제실 연동)
(function () {
  'use strict';
  const JK = window.JK;
  const { esc, toast } = JK.ui;

  JK.ui.addStyle('room-analysis', `
.ea-grid { display: grid; grid-template-columns: minmax(340px, 430px) minmax(0, 1fr); gap: 18px; align-items: start; }
.ea-src { min-height: 240px; font-family: var(--serif); font-size: 14px; }
.ea-saved { display: grid; gap: 6px; }
.ea-srow { display: flex; gap: 8px; align-items: center; border: 1px solid var(--line); border-radius: 10px; padding: 7px 10px; background: #fffdf9; font-size: 13.5px; }
.ea-srow b { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ea-report { background: #fff; color: #1b1b1b; width: 210mm; margin: 0 auto; padding: 14mm 13mm; box-shadow: 0 6px 24px rgba(40,25,5,.18); font-family: var(--ui); font-size: 9.6pt; line-height: 1.6; }
.ea-cover { border-bottom: 3px solid var(--accent, #b4532a); padding-bottom: 10px; margin-bottom: 14px; }
.ea-cover small { color: #777; letter-spacing: .12em; font-size: 8pt; }
.ea-cover h1 { font-family: var(--serif); font-size: 19pt; margin: 4px 0 6px; letter-spacing: -.02em; }
.ea-meta { display: flex; flex-wrap: wrap; gap: 6px; }
.ea-meta span { background: #f4efe6; border-radius: 999px; padding: 2px 10px; font-size: 8.6pt; }
.ea-sec { margin: 16px 0 8px; font-size: 11.5pt; font-weight: 800; border-left: 5px solid var(--accent, #b4532a); padding-left: 8px; break-after: avoid; }
.ea-kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; }
.ea-kpi { border: 1px solid #e3dccf; border-radius: 10px; padding: 8px 10px; }
.ea-kpi small { display: block; color: #777; font-size: 8pt; }
.ea-kpi b { font-size: 12.5pt; }
.ea-bars { display: grid; gap: 5px; }
.ea-bar { display: grid; grid-template-columns: 92px 1fr 64px; gap: 8px; align-items: center; font-size: 9pt; }
.ea-bar i { display: block; height: 12px; border-radius: 6px; background: var(--accent, #b4532a); opacity: .85; }
.ea-bar span.track { background: #f1ece3; border-radius: 6px; overflow: hidden; }
.ea-two { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
.ea-tbl { width: 100%; border-collapse: collapse; font-size: 8.6pt; break-inside: auto; }
.ea-tbl th { background: #f4efe6; text-align: left; padding: 4px 6px; border-bottom: 1px solid #cfc5b3; white-space: nowrap; }
.ea-tbl td { padding: 4px 6px; border-bottom: 1px solid #eee5d6; vertical-align: top; }
.ea-tbl tr { break-inside: avoid; }
.ea-diff { display: inline-block; border-radius: 999px; padding: 0 7px; font-size: 7.8pt; font-weight: 700; white-space: nowrap; }
.ea-diff.d0 { background: #e3f3ea; color: #2f7a5b; } .ea-diff.d1 { background: #fdf1d6; color: #9a6514; } .ea-diff.d2 { background: #fde4e0; color: #b0352a; }
.ea-hl { border: 1px solid #e3dccf; border-radius: 10px; padding: 8px 11px; margin-bottom: 7px; break-inside: avoid; }
.ea-hl h4 { margin: 0 0 3px; font-size: 10pt; }
.ea-hl p { margin: 2px 0; }
.ea-hl q { color: #2f5fa8; }
.ea-list { margin: 4px 0; padding-left: 1.2em; }
.ea-foot { margin-top: 16px; border-top: 1px solid #ccc; padding-top: 5px; text-align: center; color: #888; font-size: 8pt; }
.ea-twin { background: #fbf5ea; border-radius: 10px; padding: 8px 11px; font-size: 9pt; }
@media (max-width: 1100px) { .ea-grid { grid-template-columns: 1fr; } .ea-report { width: auto; } }
@media print { .ea-report { box-shadow: none; width: auto; padding: 0; } }
`);

  const DIFF_CLASS = { '기본': 'd0', '중간': 'd1', '상위권 변별': 'd2' };
  const SLOT_NAMES = { '03': '표현·내용 확인', '04': '내용 불일치', '05': '고난도 수능형', '06': '보기 연계형', '07': '키워드 빈칸', '08': '다지선다', '99': '밑줄 고난도' };
  const A = { doc: null, busy: false, tab: 'input', saved: [], saveState: '' };
  const saver = JK.autosaver(() => A.doc, (s) => { A.saveState = s; const el = document.querySelector('#eaSave'); if (el) el.textContent = s; });

  function newDoc() {
    return { id: JK.ui.uid('ea'), kind: 'analysis', title: '', school: '', grade: '', examName: '', source: '', cutline: '', hardNums: '', trend: '', report: null, engine: '', model: '', itemCount: 0, createdAt: new Date().toISOString() };
  }
  const parser = () => JK.examParser || { ruleParse: () => ({ groups: [], questions: [] }), formatOf: () => '5지선다' };
  // 안내문([4~5] 다음 시를…)의 말로 영역을 먼저 짐작하고, 없으면 본문으로 판별한다 (기출실과 공용)
  function guessGenre(g) {
    const s = String((g && g.guide) || '');
    if (/시조|가사|고전\s*시가|시를|시와|(?:^|\s)시\s/.test(s)) return 'POETRY';
    if (/소설|이야기|희곡|시나리오/.test(s)) return 'NOVEL';
    if (/토론|발표|강연|대화|협상|면접|방송/.test(s) && /초고|글/.test(s)) return 'SPEECH_WRITING';
    if (/토론|발표|강연|대화|협상|면접/.test(s)) return 'SPEECH';
    if (/초고|글쓰기|작문/.test(s)) return 'WRITING';
    if (/매체|누리집|블로그|화면/.test(s)) return 'MEDIA';
    if (/문법|탐구\s*자료|국어의/.test(s)) return 'GRAMMAR';
    return JK.engine.detectGenre((g && g.passage) || '').genre;
  }
  JK.examParser && (JK.examParser.guessGenre = guessGenre);
  const hardSet = (d) => new Set(String(d.hardNums || '').split(/[^\d]+/).filter(Boolean).map(Number));

  // ---------- 규칙 리포트 (AI 없을 때 · 모의 AI 견본) ----------
  const GENRE_TIP = {
    '시': { focus: '화자의 정서·태도와 표현 효과', risk: '표현 기법 이름만 외우고 효과를 연결하지 못함', study: '시구마다 정서·태도를 한 줄로 적고 표현 효과와 짝지어 보기' },
    '소설': { focus: '인물의 심리·관계와 서술 방식', risk: '인물의 말과 서술자의 판단을 섞어 읽음', study: '장면별로 인물의 말·행동·심리를 나눠 표로 정리하기' },
    '비문학': { focus: '핵심 개념의 관계와 세부 정보', risk: '선지의 범위·조건 표현을 지문과 대조하지 않음', study: '문단별 핵심어와 연결어를 표시하고 선지 근거 문장 찾기' },
    '화법': { focus: '말하기 전략과 참여자의 역할', risk: '발화 의도와 표면 내용을 혼동함', study: '발화마다 목적·전략을 한 단어로 적어 보기' },
    '작문': { focus: '글쓰기 계획의 반영과 고쳐 쓰기', risk: '조건 중 하나를 빠뜨린 선지를 고름', study: '조건을 번호로 나눠 선지마다 체크하기' },
    '화법과 작문': { focus: '담화 내용의 글 반영과 자료 활용', risk: '담화와 글의 대응 관계를 놓침', study: '담화의 정보가 글 어디에 쓰였는지 화살표로 잇기' },
    '문법': { focus: '개념의 예문 적용', risk: '정의는 알지만 예문 분석 순서가 흔들림', study: '개념별 판단 순서를 3단계로 적고 예문에 반복 적용하기' },
    '매체': { focus: '매체 특성과 정보 구성 방식', risk: '화면 요소의 기능을 내용과 혼동함', study: '화면 구성 요소별 기능을 표로 정리하기' },
    '독서와 작문': { focus: '읽기 자료의 이해와 글쓰기 반영', risk: '자료의 관점 차이를 놓침', study: '자료별 관점을 한 줄로 요약하고 글쓰기 계획과 대조하기' },
    '화법과 언어': { focus: '담화 전략과 언어 표현의 문법적 특징', risk: '문법 판단 근거를 담화 맥락으로만 판단함', study: '문법 개념 판단을 먼저 하고 담화 기능을 덧붙여 보기' },
  };
  function intentOf(q, genre) {
    const s = q.stem || '';
    if (/보\s*기/.test(s) || q.boogi) return genre + ' <보기> 연계 감상·적용';
    if (/표현|서술상|서술 방식|전개 방식/.test(s)) return genre + ' 표현·서술 방식 파악';
    if (/의미|기능|역할/.test(s)) return genre + ' 구절의 의미·기능 파악';
    if (/추론|이유|까닭/.test(s)) return genre + ' 추론 근거 확인';
    if (/일치|이해|설명/.test(s)) return genre + ' 내용 이해 확인';
    return genre + ' 핵심 근거 확인';
  }
  function ruleReport(d) {
    const p = parser().ruleParse(d.source);
    const hard = hardSet(d);
    const gName = {};
    p.groups.forEach((g) => { gName[g.id] = JK.genre(guessGenre(g)).name; });
    const items = p.questions.map((q) => {
      const genre = gName[q.groupId] || '비문학';
      const format = parser().formatOf(q);
      const difficulty = hard.has(q.number) ? '상위권 변별' : (format === '보기 연계' || format === '복합 선택' ? '중간' : '기본');
      const tip = GENRE_TIP[genre] || GENRE_TIP['비문학'];
      return {
        number: q.number, genre, format, intent: intentOf(q, genre), keyPoint: tip.focus,
        confusionPoint: format === '보기 연계' ? '<보기>의 관점과 지문 근거를 섞어 판단하기 쉬움' : (/않은|아닌/.test(q.stem) ? '"적절하지 않은 것"을 고르는 발문을 놓치기 쉬움' : tip.risk),
        difficulty, reviewTip: tip.study,
      };
    });
    const by = (key) => { const m = {}; items.forEach((it) => { m[it[key]] = (m[it[key]] || 0) + 1; }); return Object.entries(m).map(([k, v]) => ({ k, v })); };
    const genreTable = p.groups.map((g) => {
      const qs = p.questions.filter((q) => q.groupId === g.id);
      const genre = gName[g.id];
      const tip = GENRE_TIP[genre] || GENRE_TIP['비문학'];
      const firstLine = (g.passage || '').split('\n').map((x) => x.trim()).find(Boolean) || '';
      return { genre, works: g.guide ? g.guide.replace(/^\[[^\]]*\]\s*/, '').slice(0, 40) || firstLine.slice(0, 30) : firstLine.slice(0, 30), questionNumbers: qs.map((q) => q.number), focus: tip.focus, wrongRisk: tip.risk, studyPoint: tip.study };
    }).filter((x) => x.questionNumbers.length);
    const mix = { '기본': 0, '중간': 0, '상위권 변별': 0 };
    items.forEach((it) => { mix[it.difficulty]++; });
    const hlNums = items.filter((it) => it.difficulty === '상위권 변별').concat(items.filter((it) => it.format === '보기 연계')).map((it) => it.number);
    const highlights = [...new Set(hlNums)].slice(0, 3).map((n) => {
      const q = p.questions.find((x) => x.number === n);
      const g = p.groups.find((x) => x.id === q.groupId) || {};
      const ev = ((g.passage || '').split('\n').map((x) => x.trim()).find((x) => x.length > 10) || '').slice(0, 40);
      return { number: n, why: hard.has(n) ? '선생님이 고난도로 지정한 문항입니다.' : '<보기>의 관점을 지문에 적용해야 하는 문항입니다.', approach: '발문의 요구를 먼저 표시하고, 선지마다 지문 근거 문장을 찾아 대조합니다.', evidence: ev };
    });
    const genres = [...new Set(items.map((it) => it.genre))];
    const slotFor = (fmt, hardOne) => (hardOne ? '05' : fmt === '보기 연계' ? '06' : fmt === '복합 선택' ? '08' : fmt === '서술형' ? '07' : '04');
    const recMap = {};
    items.forEach((it) => { const key = it.genre + '|' + slotFor(it.format, it.difficulty === '상위권 변별'); recMap[key] = (recMap[key] || 0) + 1; });
    return {
      meta: { title: d.title || '내신 시험 분석', school: d.school, grade: d.grade, examName: d.examName, totalQuestions: items.length, perceivedDifficulty: mix['상위권 변별'] >= 3 ? '상위권 변별형' : mix['중간'] > items.length / 2 ? '중간 난도 중심' : '기본 확인형', cutline: d.cutline || '' },
      structure: { genreShare: by('genre').map((x) => ({ genre: x.k, count: x.v })), formatShare: by('format').map((x) => ({ format: x.k, count: x.v })), difficultyMix: mix },
      genreTable, items, highlights,
      strategy: {
        student: genres.map((g) => (GENRE_TIP[g] || GENRE_TIP['비문학']).study).concat(['틀린 문항은 정답 근거 문장을 지문에서 찾아 밑줄 긋고 이유를 한 문장으로 쓰기']),
        parent: ['"몇 문제를 풀었나"보다 "왜 틀렸는지 설명할 수 있나"를 확인해 주세요.', '오답 노트에 틀린 이유가 문장으로 적혀 있는지 함께 봐 주세요.'],
        nextDirection: (d.trend ? d.trend + ' — ' : '') + '다음 시험은 ' + genres.join('·') + ' 영역의 근거 대조 훈련을 이어 가는 것이 좋습니다.',
      },
      twinSpec: {
        recipes: Object.entries(recMap).map(([k, v]) => { const [genre, slotHint] = k.split('|'); return { genre, slotHint, count: v, style: SLOT_NAMES[slotHint] }; }),
        styleNotes: ['발문은 원 시험과 같은 문체("가장 적절한 것은?", "적절하지 않은 것은?")를 씁니다.', '<보기> 연계 비중을 원 시험과 비슷하게 맞춥니다.'],
      },
    };
  }

  // ---------- AI ----------
  const SYS = [
    '당신은 진국어연구소의 내신 국어 시험 분석가입니다. 학교 시험지 원문을 읽고 학부모 상담용 분석 리포트와 동형 출제 지시를 만듭니다.',
    '규칙:',
    '- 출력은 지정한 JSON 하나뿐입니다. 시험지에 없는 사실(점수 분포, 학생 성적 등)을 지어내지 않습니다. 모르면 빈 문자열로 둡니다.',
    '- 문항 번호는 시험지에 적힌 번호를 씁니다. genre 는 시, 소설, 비문학, 화법, 작문, 화법과 작문, 문법, 매체, 독서와 작문, 화법과 언어, 기타 중 하나입니다.',
    '- format 은 "5지선다", "보기 연계", "복합 선택", "서술형" 중 하나, difficulty 는 "기본", "중간", "상위권 변별" 중 하나입니다.',
    '- highlights.evidence 는 시험지에서 글자 그대로 복사한 구절입니다.',
    '- 학부모가 읽을 문장은 쉬운 말로, "~합니다" 체로 씁니다.',
    '- twinSpec.recipes 의 slotHint 는 진국어 출제실 슬롯 번호입니다: 03 표현·내용 확인, 04 내용 불일치, 05 고난도 수능형, 06 보기 연계형, 07 키워드 빈칸(주관식), 08 다지선다, 99 밑줄 고난도.',
  ].join('\n');
  const SCHEMA = '{"meta":{"title":"","school":"","grade":"","examName":"","totalQuestions":0,"perceivedDifficulty":"","cutline":""},"structure":{"genreShare":[{"genre":"","count":0,"points":0}],"formatShare":[{"format":"5지선다","count":0}],"difficultyMix":{"기본":0,"중간":0,"상위권 변별":0}},"genreTable":[{"genre":"","works":"작품·지문 이름","questionNumbers":[1,2],"focus":"출제 초점","wrongRisk":"오답 위험","studyPoint":"학습 보강 포인트"}],"items":[{"number":1,"genre":"","format":"","intent":"문항 성격","keyPoint":"학습 포인트","confusionPoint":"혼동 포인트","difficulty":"기본","reviewTip":"복습 방법"}],"highlights":[{"number":0,"why":"대표 문항으로 고른 이유","approach":"정답 접근 순서","evidence":"시험지 구절"}],"strategy":{"student":[""],"parent":[""],"nextDirection":""},"twinSpec":{"recipes":[{"genre":"","slotHint":"05","count":0,"style":"문항 스타일 설명"}],"styleNotes":[""]}}';

  async function analyze() {
    const d = A.doc;
    if (A.busy) return;
    if (String(d.source || '').trim().length < 40) { toast('시험지 원문을 넣어 주세요.'); return; }
    A.busy = true; render();
    try {
      if (JK.ai.isOn()) {
        const user = ['[분석 정보]', '제목: ' + (d.title || ''), '학교: ' + (d.school || ''), '학년: ' + (d.grade || ''), '시험: ' + (d.examName || ''),
          '예상 1등급컷: ' + (d.cutline || '모름'), '선생님이 본 고난도 문항: ' + (d.hardNums || '없음'), '시험 경향 메모: ' + (d.trend || '없음'),
          '위 정보가 있으면 우선 반영합니다.', '', '[출력 JSON 구조]', SCHEMA, '', '[시험지 원문]', d.source].join('\n');
        const r = await JK.ai.generateJson({ system: SYS, user, maxTokens: 12000, meta: { purpose: 'analysis', label: (d.title || '시험지') + ' · 분석', mock: () => { const rep = ruleReport(d); rep.meta.title = '[모의] ' + rep.meta.title; return rep; } } });
        d.report = fixReport(r.data, d); d.engine = 'ai'; d.model = r.model || r.provider;
      } else {
        d.report = fixReport(ruleReport(d), d); d.engine = 'rule'; d.model = '';
      }
      d.itemCount = (d.report.items || []).length;
      saver.touch(); A.tab = 'report';
      toast(d.engine === 'ai' ? '분석 리포트를 만들었습니다.' : '규칙 기반 리포트를 만들었습니다. AI를 연결하면 문항별 해석이 더 정밀해집니다.');
    } catch (e) { toast('분석 실패: ' + e.message); }
    A.busy = false; render();
  }
  // 받은 리포트의 빈 칸을 채워 화면이 깨지지 않게 한다
  function fixReport(r, d) {
    r = r && typeof r === 'object' ? r : {};
    const arr = (v) => (Array.isArray(v) ? v : []);
    r.meta = Object.assign({ title: d.title, school: d.school, grade: d.grade, examName: d.examName, totalQuestions: 0, perceivedDifficulty: '', cutline: d.cutline }, r.meta || {});
    r.structure = Object.assign({ genreShare: [], formatShare: [], difficultyMix: {} }, r.structure || {});
    r.structure.genreShare = arr(r.structure.genreShare); r.structure.formatShare = arr(r.structure.formatShare);
    r.genreTable = arr(r.genreTable); r.items = arr(r.items); r.highlights = arr(r.highlights);
    r.strategy = Object.assign({ student: [], parent: [], nextDirection: '' }, r.strategy || {});
    r.strategy.student = arr(r.strategy.student); r.strategy.parent = arr(r.strategy.parent);
    r.twinSpec = Object.assign({ recipes: [], styleNotes: [] }, r.twinSpec || {});
    r.twinSpec.recipes = arr(r.twinSpec.recipes); r.twinSpec.styleNotes = arr(r.twinSpec.styleNotes);
    if (!r.meta.totalQuestions) r.meta.totalQuestions = r.items.length;
    return r;
  }

  // ---------- 동형 출제 연동 ----------
  function twinText(rep, d) {
    const t = rep.twinSpec || {};
    const lines = ['[동형 출제 지시 · 시험지 분석: ' + (rep.meta.title || d.title || '') + ']',
      '원 시험 구성: 총 ' + rep.meta.totalQuestions + '문항' + (rep.meta.perceivedDifficulty ? ', 체감 난도 ' + rep.meta.perceivedDifficulty : '') + '.'];
    if (t.recipes.length) {
      lines.push('아래 구성과 비슷하게 출제합니다.');
      t.recipes.forEach((x) => lines.push('- ' + x.genre + ' · 슬롯 ' + x.slotHint + '(' + (SLOT_NAMES[x.slotHint] || '') + ') ' + (x.count || 1) + '문항' + (x.style ? ' — ' + x.style : '')));
    }
    if (rep.genreTable.length) {
      lines.push('영역별 출제 초점:');
      rep.genreTable.forEach((g) => lines.push('- ' + g.genre + ': ' + (g.focus || '') + (g.wrongRisk ? ' (매력적 오답 방향: ' + g.wrongRisk + ')' : '')));
    }
    t.styleNotes.filter(Boolean).forEach((s) => lines.push('- ' + s));
    return lines.join('\n');
  }
  async function sendTwin(doc) {
    const rep = doc.report;
    if (!rep) { toast('먼저 분석을 실행해 주세요.'); return; }
    await saver.flush();
    toast('출제실로 동형 출제 지시를 보냈습니다. 지문을 넣고 레시피를 고르면 됩니다.');
    ctx.sendToStudio({ title: (rep.meta.title || doc.title || '시험지') + ' 동형', passage: '', extra: twinText(rep, doc), twin: Object.assign({ analysisId: doc.id }, rep.twinSpec) });
  }

  // ---------- 리포트 조판 ----------
  function reportHtml(d) {
    const r = d.report, m = r.meta, st = r.structure;
    const total = Math.max(1, m.totalQuestions || r.items.length || 1);
    const bars = (rows, key) => '<div class="ea-bars">' + rows.map((x) => '<div class="ea-bar"><span>' + esc(x[key]) + '</span><span class="track"><i style="width:' + Math.round((x.count / total) * 100) + '%"></i></span><span>' + x.count + '문항 · ' + Math.round((x.count / total) * 100) + '%</span></div>').join('') + '</div>';
    const mix = st.difficultyMix || {};
    const li = (a) => '<ul class="ea-list">' + a.filter(Boolean).map((x) => '<li>' + esc(x) + '</li>').join('') + '</ul>';
    const accent = (ctx && ctx.settings.design.accent) || '#b4532a';
    return '<div class="ea-report" style="--accent:' + esc(accent) + '">' +
      '<div class="ea-cover"><small>' + esc((ctx && ctx.settings.design.academy) || JK.BRAND) + ' · 내신 국어 시험 분석 리포트</small><h1>' + esc(m.title || d.title || '내신 시험 분석') + '</h1>' +
      '<div class="ea-meta">' + [m.school, m.grade, m.examName].filter(Boolean).map((x) => '<span>' + esc(x) + '</span>').join('') + '<span>' + esc(new Date(d.updatedAt || Date.now()).toLocaleDateString('ko-KR')) + '</span>' + (d.engine === 'rule' ? '<span>규칙 기반 분석</span>' : '') + '</div></div>' +
      '<h2 class="ea-sec">1. 시험 구조와 난이도</h2><div class="ea-kpis">' +
      '<div class="ea-kpi"><small>전체 문항</small><b>' + (m.totalQuestions || r.items.length) + '문항</b></div>' +
      '<div class="ea-kpi"><small>체감 난도</small><b>' + esc(m.perceivedDifficulty || '-') + '</b></div>' +
      '<div class="ea-kpi"><small>예상 1등급컷</small><b>' + esc(m.cutline || '-') + '</b></div>' +
      '<div class="ea-kpi"><small>난도 구성 (기본/중간/변별)</small><b>' + (mix['기본'] || 0) + ' / ' + (mix['중간'] || 0) + ' / ' + (mix['상위권 변별'] || 0) + '</b></div></div>' +
      '<div class="ea-two" style="margin-top:10px"><div><b>영역별 비중</b>' + bars(st.genreShare, 'genre') + '</div><div><b>문항 형식</b>' + bars(st.formatShare, 'format') + '</div></div>' +
      '<h2 class="ea-sec">2. 영역별 분석</h2><table class="ea-tbl"><thead><tr><th>영역</th><th>작품·지문</th><th>문항</th><th>출제 초점</th><th>오답 위험</th><th>학습 보강</th></tr></thead><tbody>' +
      r.genreTable.map((g) => '<tr><td><b>' + esc(g.genre) + '</b></td><td>' + esc(g.works) + '</td><td>' + esc((g.questionNumbers || []).join(', ')) + '</td><td>' + esc(g.focus) + '</td><td>' + esc(g.wrongRisk) + '</td><td>' + esc(g.studyPoint) + '</td></tr>').join('') + '</tbody></table>' +
      '<h2 class="ea-sec">3. 문항별 세부 분석</h2><table class="ea-tbl"><thead><tr><th>번호</th><th>영역·형식</th><th>문항 성격</th><th>학습 포인트</th><th>혼동 포인트</th><th>난도</th><th>복습</th></tr></thead><tbody>' +
      r.items.map((it) => '<tr><td><b>' + esc(it.number) + '</b></td><td>' + esc(it.genre) + '<br><span style="color:#888">' + esc(it.format) + '</span></td><td>' + esc(it.intent) + '</td><td>' + esc(it.keyPoint) + '</td><td>' + esc(it.confusionPoint) + '</td><td><span class="ea-diff ' + (DIFF_CLASS[it.difficulty] || 'd0') + '">' + esc(it.difficulty) + '</span></td><td>' + esc(it.reviewTip) + '</td></tr>').join('') + '</tbody></table>' +
      (r.highlights.length ? '<h2 class="ea-sec">4. 대표 문항</h2>' + r.highlights.map((h) => '<div class="ea-hl"><h4>' + esc(h.number) + '번</h4><p><b>고른 이유</b> ' + esc(h.why) + '</p><p><b>접근 순서</b> ' + esc(h.approach) + '</p>' + (h.evidence ? '<p><b>근거</b> <q>' + esc(h.evidence) + '</q></p>' : '') + '</div>').join('') : '') +
      '<h2 class="ea-sec">' + (r.highlights.length ? 5 : 4) + '. 가정 학습 전략과 상담 포인트</h2><div class="ea-two"><div><b>학생 학습</b>' + li(r.strategy.student) + '</div><div><b>학부모 상담</b>' + li(r.strategy.parent) + '</div></div>' +
      (r.strategy.nextDirection ? '<p><b>다음 시험 방향</b> ' + esc(r.strategy.nextDirection) + '</p>' : '') +
      '<div class="ea-foot">' + esc((ctx && ctx.settings.design.footer) || JK.BRAND) + '</div></div>';
  }
  function reportBlocks(d) {
    const r = d.report, m = r.meta, out = [];
    const P = (p, runs) => out.push({ p, runs });
    const H = (t) => P('n', [{ t: '■ ' + t, s: 'sec' }]);
    P('c', [{ t: [(ctx && ctx.settings.design.academy) || JK.BRAND, m.school, m.grade, m.examName].filter(Boolean).join('  ·  '), s: 'small' }]);
    H('1. 시험 구조와 난이도');
    P('i', [{ t: '전체 ' + (m.totalQuestions || r.items.length) + '문항 · 체감 난도 ' + (m.perceivedDifficulty || '-') + ' · 예상 1등급컷 ' + (m.cutline || '-') }]);
    P('i', [{ t: '영역별: ' + r.structure.genreShare.map((x) => x.genre + ' ' + x.count).join(', ') }]);
    P('i', [{ t: '형식별: ' + r.structure.formatShare.map((x) => x.format + ' ' + x.count).join(', ') }]);
    H('2. 영역별 분석');
    r.genreTable.forEach((g) => { P('n', [{ t: g.genre + ' — ' + (g.works || '') + ' (' + (g.questionNumbers || []).join(', ') + '번)', s: 'b' }]); P('i', [{ t: '출제 초점: ' + g.focus }]); P('i', [{ t: '오답 위험: ' + g.wrongRisk }]); P('i', [{ t: '학습 보강: ' + g.studyPoint }]); });
    H('3. 문항별 세부 분석');
    r.items.forEach((it) => { P('n', [{ t: it.number + '번 ', s: 'b' }, { t: it.genre + ' · ' + it.format + ' · ' + it.difficulty }]); P('i', [{ t: '성격: ' + it.intent + ' / 학습 포인트: ' + it.keyPoint }]); P('i', [{ t: '혼동: ' + it.confusionPoint + ' / 복습: ' + it.reviewTip }]); });
    if (r.highlights.length) { H('4. 대표 문항'); r.highlights.forEach((h) => { P('n', [{ t: h.number + '번', s: 'b' }]); P('i', [{ t: '고른 이유: ' + h.why }]); P('i', [{ t: '접근 순서: ' + h.approach }]); if (h.evidence) P('i', [{ t: '근거: “' + h.evidence + '”' }]); }); }
    H('가정 학습 전략과 상담 포인트');
    r.strategy.student.forEach((s) => P('i', [{ t: '· (학생) ' + s }]));
    r.strategy.parent.forEach((s) => P('i', [{ t: '· (학부모) ' + s }]));
    if (r.strategy.nextDirection) P('i', [{ t: '다음 시험 방향: ' + r.strategy.nextDirection }]);
    H('동형 출제 지시');
    twinText(r, d).split('\n').forEach((l) => P('i', [{ t: l, s: 'small' }]));
    return out;
  }

  // ---------- 화면 ----------
  let main = null, ctx = null;
  async function loadSaved() {
    // 개발 서버 목록에는 kind 가 빠져 있어 문서 번호 접두어(ea)로도 고른다
    try { A.saved = (await JK.store.list()).filter((x) => x.kind === 'analysis' || /^ea/.test(x.id)); } catch (e) { A.saved = []; }
    const el = document.querySelector('#eaSaved');
    if (el) el.innerHTML = savedHtml();
  }
  function savedHtml() {
    if (!A.saved.length) return '<p class="hint">저장된 분석이 없습니다.</p>';
    return '<div class="ea-saved">' + A.saved.map((s) => '<div class="ea-srow"><b title="' + esc(s.title) + '">' + esc(s.title) + '</b><span class="chip">' + (s.itemCount || 0) + '문항</span>' +
      '<button class="btn sm" data-a="open" data-id="' + esc(s.id) + '">열기</button><button class="btn sm" data-a="twinOf" data-id="' + esc(s.id) + '">동형 만들기</button><button class="btn sm danger" data-a="del" data-id="' + esc(s.id) + '">삭제</button></div>').join('') + '</div>';
  }
  function render(force) {
    if (!main) return;
    if (!force && !main.querySelector(':scope > .ea-root')) return;
    const d = A.doc;
    const root = document.createElement('div');
    root.className = 'ea-root';
    root.innerHTML = '<div class="page-head"><div><h1>시험지 분석</h1><p>학교 시험지를 분석해 학부모용 A4 리포트를 만들고, 같은 구성의 동형 문제를 출제실로 넘깁니다.</p></div>' +
      '<div class="head-actions"><span class="save-state" id="eaSave">' + esc(A.saveState) + '</span><button class="btn" data-a="new">새 분석</button></div></div>' +
      '<div class="tabs" style="margin-bottom:14px">' + [['input', '1 시험지 입력'], ['report', '2 리포트']].map((t) => '<button type="button" data-a="tab" data-v="' + t[0] + '" class="' + (A.tab === t[0] ? 'on' : '') + '">' + t[1] + '</button>').join('') + '</div>' +
      '<div id="eaBody">' + (A.tab === 'input' ? inputHtml(d) : reportPane(d)) + '</div>';
    main.innerHTML = '';
    main.appendChild(root);
    root.addEventListener('click', onClick);
    root.addEventListener('input', onInput);
    if (A.tab === 'input') loadSaved();
  }
  function inputHtml(d) {
    const f = (k, label, ph) => '<div><label class="fld">' + label + '</label><input type="text" data-f="' + k + '" placeholder="' + esc(ph || '') + '" value="' + esc(d[k]) + '"></div>';
    return '<div class="ea-grid"><section><div class="card"><h2><span class="step">1</span>분석 정보</h2>' +
      '<label class="fld">분석 제목</label><input type="text" data-f="title" placeholder="예: 2026 ○○고 2학년 1학기 기말 국어" value="' + esc(d.title) + '">' +
      '<div class="cond-grid">' + f('school', '학교', '○○고등학교') + f('grade', '학년', '고2') + f('examName', '시험', '1학기 기말고사') + f('cutline', '예상 1등급컷 (선택)', '예: 92점') + '</div>' +
      '<label class="fld">고난도 문항 번호 (선택)</label><input type="text" data-f="hardNums" placeholder="예: 7, 12, 18" value="' + esc(d.hardNums) + '">' +
      '<label class="fld">시험 경향 메모 (선택)</label><textarea data-f="trend" rows="3" placeholder="예: 교과서 외 지문 2개, 서술형 비중 증가">' + esc(d.trend) + '</textarea></div>' +
      '<div class="card"><h2>저장된 분석</h2><div id="eaSaved"><p class="hint">불러오는 중…</p></div></div></section>' +
      '<section><div class="card"><h2><span class="step">2</span>시험지 원문</h2>' +
      '<div class="row" style="margin-bottom:8px"><button class="btn" data-a="pick">파일 불러오기 (TXT·HWPX·PDF·이미지)</button></div>' +
      '<textarea class="ea-src" data-f="source" placeholder="시험지 전체(지문과 문항)를 붙여 넣으세요. 맨 끝에 [정답] 줄과 정답이 있으면 함께 읽습니다.">' + esc(d.source) + '</textarea>' +
      '<div class="gen-bar" style="margin-top:10px"><div class="gen-sum">' + (JK.ai.isOn() ? '<span class="chip violet">AI 정밀 분석</span>' : '<span class="chip warn">연습 모드 · 규칙 기반 분석</span>') +
      (d.source ? ' <span class="chip">' + (parser().ruleParse(d.source).questions.length) + '문항 인식</span>' : '') + '</div>' +
      '<button class="btn primary" data-a="analyze"' + (A.busy ? ' disabled' : '') + '>' + (A.busy ? '분석 중…' : '시험지 분석') + '</button></div></div></section></div>';
  }
  function reportPane(d) {
    if (!d.report) return '<div class="empty"><b>아직 리포트가 없습니다</b>1단계에서 시험지를 넣고 「시험지 분석」을 눌러 주세요.</div>';
    const t = d.report.twinSpec;
    return '<div class="toolbar" style="margin-bottom:12px"><span class="chip ' + (d.engine === 'ai' ? 'violet">AI · ' + esc(d.model) : 'warn">규칙 기반') + '</span>' +
      '<button class="btn sm primary" data-a="twin">이 분석으로 동형 문제 만들기</button><button class="btn sm dark" data-a="print">인쇄·PDF</button><button class="btn sm" data-a="hwpx">HWPX</button><button class="btn sm" data-a="json">JSON</button><button class="btn sm" data-a="editJson">리포트 직접 수정</button></div>' +
      '<div class="ea-twin" style="margin-bottom:12px"><b>동형 출제 지시</b> — ' + (t.recipes.length ? t.recipes.map((x) => esc(x.genre + ' ' + x.slotHint + ' ×' + (x.count || 1))).join(' · ') : '레시피 없음') + '</div>' +
      '<div class="sheet-wrap"><div style="zoom:.85">' + reportHtml(d) + '</div></div>';
  }

  function pickFile() {
    return new Promise((resolve) => {
      const inp = document.createElement('input');
      inp.type = 'file'; inp.accept = '.txt,.hwpx,.pdf,.png,.jpg,.jpeg,.webp';
      inp.onchange = () => resolve((inp.files || [])[0] || null);
      inp.click();
    });
  }
  function editJson() {
    const d = A.doc;
    const box = JK.ui.openModal('<h2>리포트 직접 수정</h2><p class="hint">리포트 내용을 JSON으로 고칩니다. 저장하면 미리보기에 바로 반영됩니다.</p><textarea id="eaJson" rows="22" style="font-family:Consolas,monospace;font-size:12.5px">' + esc(JSON.stringify(d.report, null, 2)) + '</textarea>' +
      '<div class="modal-foot"><button class="btn" data-m="close">취소</button><button class="btn primary" data-m="save">저장</button></div>', { wide: true });
    box.addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-m]');
      if (!b) return;
      if (b.dataset.m === 'close') { JK.ui.closeModal(); return; }
      try { d.report = fixReport(JSON.parse(box.querySelector('#eaJson').value), d); d.itemCount = d.report.items.length; saver.touch(); JK.ui.closeModal(); render(true); toast('리포트를 수정했습니다.'); }
      catch (e) { toast('JSON 형식이 올바르지 않습니다: ' + e.message); }
    });
  }
  async function onClick(ev) {
    const b = ev.target.closest('[data-a]');
    if (!b) return;
    const a = b.dataset.a, d = A.doc;
    if (a === 'tab') { A.tab = b.dataset.v; render(true); }
    else if (a === 'new') { await saver.flush(); A.doc = newDoc(); A.tab = 'input'; A.saveState = ''; render(true); }
    else if (a === 'pick') {
      const f = await pickFile();
      if (!f) return;
      try { toast(f.name + ' 을(를) 읽는 중입니다…'); const r = await JK.ui.readFileText(f, { mode: 'exam' }); d.source = r.text; if (!d.title) d.title = f.name.replace(/\.[^.]+$/, ''); saver.touch(); render(true); toast('불러왔습니다.'); }
      catch (e) { toast('불러오기 실패: ' + e.message); }
    }
    else if (a === 'analyze') analyze();
    else if (a === 'twin') sendTwin(d);
    else if (a === 'open' || a === 'twinOf') {
      const doc = await JK.store.load(b.dataset.id);
      if (!doc) { toast('분석을 열지 못했습니다.'); return; }
      await saver.flush();
      A.doc = Object.assign(newDoc(), doc);
      if (a === 'twinOf') { sendTwin(A.doc); return; }
      A.tab = A.doc.report ? 'report' : 'input'; A.saveState = '저장됨'; render(true);
    }
    else if (a === 'del') { if (confirm('이 분석을 지울까요?')) { await JK.store.remove(b.dataset.id); if (d.id === b.dataset.id) A.doc = newDoc(); loadSaved(); } }
    else if (a === 'print') JK.exporter.print(reportHtml(d), { paper: 'A4', title: d.title || '시험지 분석' });
    else if (a === 'hwpx') {
      try { await JK.exporter.hwpx({ title: d.report.meta.title || d.title || '시험지 분석', paper: 'A4', cols: 1, blocks: reportBlocks(d) }, (d.title || '시험지') + ' 분석'); toast('HWPX를 내려받았습니다.'); }
      catch (e) { toast('실패: ' + e.message); }
    }
    else if (a === 'json') JK.exporter.json({ schema: 'jinkuk.analysis/v1', brand: JK.BRAND, exportedAt: new Date().toISOString(), info: { title: d.title, school: d.school, grade: d.grade, examName: d.examName, cutline: d.cutline, hardNums: d.hardNums, trend: d.trend }, engine: d.engine, model: d.model, report: d.report }, (d.title || '시험지') + ' 분석');
    else if (a === 'editJson') editJson();
  }
  function onInput(ev) {
    const t = ev.target;
    if (t.dataset.f) { A.doc[t.dataset.f] = t.value; if (A.doc.title || A.doc.source) saver.touch(); }
  }

  JK.registerRoom({
    id: 'analysis', name: '시험지 분석', icon: '析', group: '분석', order: 10, kinds: ['analysis'],
    render(m, c) { main = m; ctx = c; if (!A.doc) A.doc = newDoc(); render(true); },
    openDoc(doc, c) { ctx = c; A.doc = Object.assign(newDoc(), doc); A.tab = A.doc.report ? 'report' : 'input'; A.saveState = '저장됨'; render(true); },
  });
  JK.analysisRoom = { A, ruleReport, twinText, reportBlocks, fixReport, analyze, newDoc };
})();
