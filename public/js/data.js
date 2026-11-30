// 진국어연구소 · 기준 데이터 (영역, 슬롯, 난도, 호환 코드, 샘플)
(function () {
  'use strict';
  const JK = (window.JK = window.JK || {});
  JK.VERSION = '0.2.0';
  JK.BRAND = '진국어연구소';

  // 영역: id 는 기존 영역 enum 과 호환, code 는 진국어 레시피 코드에 쓰는 약어
  JK.GENRES = [
    { id: 'POETRY', code: 'SI', name: '시', family: 'lit' },
    { id: 'NOVEL', code: 'SO', name: '소설', family: 'lit' },
    { id: 'READING', code: 'BI', name: '비문학', family: 'read' },
    { id: 'SPEECH', code: 'HW', name: '화법', family: 'talk' },
    { id: 'WRITING', code: 'JM', name: '작문', family: 'talk' },
    { id: 'SPEECH_WRITING', code: 'HJ', name: '화법과 작문', family: 'talk' },
    { id: 'GRAMMAR', code: 'MB', name: '문법', family: 'gram' },
    { id: 'MEDIA', code: 'MC', name: '매체', family: 'talk' },
    { id: 'READING_WRITING', code: 'DJ', name: '독서와 작문', family: 'read' },
    { id: 'SPEECH_LANG', code: 'HU', name: '화법과 언어', family: 'talk' },
  ];

  // 슬롯: mode/kind 는 3단 출력 구조(mode -> kind -> format)를 그대로 따른다
  JK.SLOTS = [
    { id: '01', name: '핵심정리', mode: 'summary', kind: 'structuredAnalysis', type: 'summary', count: 1, min: 1, max: 1, practice: true,
      desc: '문단·연 단위 정리, 쉬운 요약, 출제 포인트' },
    { id: '02', name: 'OX', mode: 'ox', kind: 'ox10', type: 'ox', count: 20, min: 5, max: 30, practice: true,
      desc: '진술의 옳고 그름을 가리는 확인 문항' },
    { id: '03', name: '표현·전개 + 내용 확인', mode: 'mcq', kind: 'mcq', type: 'mcq', count: 7, min: 1, max: 10, practice: true,
      desc: '표현상 특징, 전개 방식, 세부 내용 확인' },
    { id: '04', name: '내용 불일치', mode: 'mcq', kind: 'mcq', type: 'mcq', count: 7, min: 1, max: 10, practice: true,
      desc: '일치하지 않는 선지를 고르는 5지선다' },
    { id: '05', name: '고난도 수능형', mode: 'mcq', kind: 'mcq', type: 'mcq', count: 5, min: 1, max: 8, practice: false,
      desc: '두 단계 추론과 매력적 오답' },
    { id: '06', name: '보기 연계형', mode: 'mcq', kind: 'mcq', type: 'mcq', count: 5, min: 1, max: 8, practice: false,
      desc: '<보기>를 바탕으로 감상·적용' },
    { id: '07', name: '키워드 빈칸', mode: 'keyword_blank', kind: 'structuredItems', type: 'blank', count: 20, min: 5, max: 30, practice: true,
      desc: '핵심어를 채우는 주관식' },
    { id: '07-2', name: '서술형 내신', mode: 'short_answer', kind: 'structuredItems', type: 'short', count: 7, min: 1, max: 10, practice: false,
      desc: '조건과 채점 기준이 있는 서술형' },
    { id: '08', name: '다지선다', mode: 'dd', kind: 'structuredItems', type: 'dd', count: 1, min: 1, max: 2, practice: true,
      desc: '진술 16개 중 옳은 것을 모두 고르기' },
    { id: '09', name: '자료형 5지선다', mode: 'illustrated_mcq', kind: 'illustratedMcq', type: 'mcq', count: 5, min: 1, max: 8, practice: false,
      desc: '표·도식·사례 자료를 <보기>로 주는 5지선다' },
    { id: '10', name: '빈칸 학습지', mode: 'blank_sheet', kind: 'structuredItems', type: 'blank', count: 10, min: 4, max: 30, practice: true,
      desc: '문단·연별 정리문의 핵심어 빈칸' },
    { id: '11', name: '정오답 선지 분석', mode: 'option_analysis', kind: 'structuredItems', type: 'ox', count: 20, min: 5, max: 30, practice: true,
      desc: '선지형 진술의 정오 판단과 근거' },
    { id: '12', name: '심화독해 KEY', mode: 'key_reading', kind: 'structuredAnalysis', type: 'keyread', count: 1, min: 1, max: 1, practice: false,
      desc: '문단별 핵심 질문과 논리 흐름' },
    { id: '13', name: '조건형 서술', mode: 'short_condition', kind: 'structuredItems', type: 'short', count: 5, min: 1, max: 10, practice: false,
      desc: '조건 2~3개를 지켜 쓰는 서술형' },
    { id: '14', name: '어휘 정리·문제', mode: 'vocab', kind: 'structuredConverted', type: 'vocab', count: 12, min: 5, max: 30, practice: false,
      desc: '어휘 뜻·초성 힌트·예문과 빈칸 문제' },
    { id: '99', name: '밑줄 고난도 수능형', mode: 'mcq', kind: 'mcq', type: 'mcq', count: 5, min: 1, max: 8, practice: false,
      desc: '지문에 ㉠·ⓐ 밑줄을 긋고 묻는 고난도' },
  ];

  // 과목
  JK.SUBJECTS = [
    { id: 'KOREAN', code: 'KO', name: '국어' },
    { id: 'ENGLISH', code: 'EN', name: '영어' },
    { id: 'KOREAN_HISTORY', code: 'HS', name: '한국사' },
    { id: 'SOCIAL', code: 'SO', name: '통합사회' },
    { id: 'SCIENCE', code: 'SC', name: '통합과학' },
  ];
  JK.subject = (id) => JK.SUBJECTS.find((s) => s.id === id) || JK.SUBJECTS[0];

  // 영어: 수능 18유형 + 확인용
  const EN = (id, name, desc, extra) => Object.assign({ id, name, mode: 'mcq', kind: 'mcq', type: 'mcq', count: 1, min: 1, max: 5, practice: false, desc, subject: 'ENGLISH' }, extra || {});
  JK.SLOTS_EN = [
    EN('E01', '글의 목적', '필자가 글을 쓴 목적'),
    EN('E02', '심경 변화', '등장인물의 심경 변화'),
    EN('E03', '필자의 주장', '필자가 주장하는 바'),
    EN('E04', '밑줄 함의 추론', '밑줄 친 어구가 뜻하는 바', { needsMaterial: true }),
    EN('E05', '글의 요지', '글의 요지'),
    EN('E06', '글의 주제', '영어 선택지 주제'),
    EN('E07', '글의 제목', '영어 선택지 제목'),
    EN('E08', '도표 일치', '도표 설명과 일치하지 않는 것', { needsMaterial: true }),
    EN('E09', '내용 일치', '세부 내용 일치·불일치'),
    EN('E10', '안내문 일치', '안내문 내용 일치·불일치'),
    EN('E11', '어법', '밑줄 친 부분 중 어법상 틀린 것', { needsMaterial: true }),
    EN('E12', '문맥상 낱말', '문맥상 쓰임이 적절하지 않은 낱말', { needsMaterial: true }),
    EN('E13', '빈칸 추론', '빈칸에 들어갈 말', { needsMaterial: true }),
    EN('E14', '무관한 문장', '전체 흐름과 관계없는 문장', { needsMaterial: true }),
    EN('E15', '글의 순서', '(A)(B)(C) 순서 배열', { needsMaterial: true }),
    EN('E16', '문장 삽입', '주어진 문장이 들어갈 곳', { needsMaterial: true }),
    EN('E17', '요약문 완성', '요약문 빈칸 (A)(B)', { needsMaterial: true }),
    EN('E18', '지칭 대상', '가리키는 대상이 다른 것', { needsMaterial: true }),
    { id: 'E91', name: '영어 OX', mode: 'ox', kind: 'ox10', type: 'ox', count: 15, min: 5, max: 30, practice: true, desc: '내용 일치 O/X', subject: 'ENGLISH' },
    { id: 'E92', name: '영어 핵심정리', mode: 'summary', kind: 'structuredAnalysis', type: 'summary', count: 1, min: 1, max: 1, practice: true, desc: '문단 요지·핵심 표현·구문', subject: 'ENGLISH' },
    { id: 'E93', name: '영어 서술형', mode: 'short_answer', kind: 'structuredItems', type: 'short', count: 4, min: 1, max: 8, practice: false, desc: '요약·영작·어법 고쳐 쓰기', subject: 'ENGLISH' },
  ];

  // 한국사·통합사회·통합과학: 선생님이 넣은 단원 자료 기반
  const SUBJ_SLOTS = (sub) => [
    { id: 'S01', name: '단원 핵심정리', mode: 'summary', kind: 'structuredAnalysis', type: 'summary', count: 1, min: 1, max: 1, practice: true, desc: '개념·인과·비교 정리', subject: sub },
    { id: 'S02', name: 'OX 퀴즈', mode: 'ox', kind: 'ox10', type: 'ox', count: 20, min: 5, max: 30, practice: true, desc: '개념 확인 O/X', subject: sub },
    { id: 'S03', name: '단답형 퀴즈', mode: 'short_answer', kind: 'structuredItems', type: 'short', count: 15, min: 5, max: 30, practice: false, desc: '용어·인물·개념 단답', subject: sub },
    { id: 'S04', name: '핵심 키워드 빈칸', mode: 'keyword_blank', kind: 'structuredItems', type: 'blank', count: 15, min: 5, max: 30, practice: true, desc: '핵심 용어 빈칸', subject: sub },
    { id: 'S05', name: sub === 'SCIENCE' ? '과정 순서 빈칸' : '순서 빈칸', mode: 'keyword_blank', kind: 'structuredItems', type: 'blank', count: 8, min: 3, max: 20, practice: false, desc: sub === 'SCIENCE' ? '과정·단계 순서 빈칸' : '사건·흐름 순서 빈칸', subject: sub },
    { id: 'S06', name: '5지선다', mode: 'mcq', kind: 'mcq', type: 'mcq', count: 10, min: 1, max: 20, practice: true, desc: '개념 이해 5지선다', subject: sub },
    { id: 'S07', name: '자료형 5지선다', mode: 'illustrated_mcq', kind: 'illustratedMcq', type: 'mcq', count: 5, min: 1, max: 10, practice: false, desc: sub === 'KOREAN_HISTORY' ? '사료·연표 자료 5지선다' : '표·그래프·사례 자료 5지선다', subject: sub },
  ];
  JK.SLOTS_SUBJ = { KOREAN_HISTORY: SUBJ_SLOTS('KOREAN_HISTORY'), SOCIAL: SUBJ_SLOTS('SOCIAL'), SCIENCE: SUBJ_SLOTS('SCIENCE') };
  JK.slotsFor = (subject) => (subject === 'ENGLISH' ? JK.SLOTS_EN : JK.SLOTS_SUBJ[subject] || JK.SLOTS);
  JK.ALL_SLOTS = () => JK.SLOTS.concat(JK.SLOTS_EN, JK.SLOTS_SUBJ.KOREAN_HISTORY, JK.SLOTS_SUBJ.SOCIAL, JK.SLOTS_SUBJ.SCIENCE);

  // 문법 단원 12
  JK.GRAMMAR_UNITS = [
    { id: 'phonology', name: '음운 체계와 음운 변동' },
    { id: 'morpheme', name: '형태소와 단어' },
    { id: 'pos', name: '품사' },
    { id: 'wordformation', name: '단어의 형성' },
    { id: 'components', name: '문장 성분' },
    { id: 'structure', name: '문장의 짜임(홑문장·겹문장)' },
    { id: 'elements', name: '문법 요소(높임·시간·피동·사동·부정)' },
    { id: 'meaning', name: '단어의 의미 관계' },
    { id: 'discourse', name: '담화의 구성과 맥락' },
    { id: 'norms', name: '어문 규정(맞춤법·표준어·외래어·로마자)' },
    { id: 'pronunciation', name: '표준 발음' },
    { id: 'middle', name: '국어사(중세 국어)' },
  ];
  // 독서와 작문 자료 구성
  JK.RW_COMPOSITIONS = [
    { id: 'AUTO', name: '자동 판정' },
    { id: 'READING_ONLY', name: '독서 자료만' },
    { id: 'WRITING_ONLY', name: '작문 자료만' },
    { id: 'READING_WRITING', name: '독서 + 작문' },
    { id: 'DIRECT', name: '블록별 직접 지정' },
  ];

  JK.DIFFS = [
    { id: 'MIDDLE', code: 'M', name: '중등', hint: '중학생 기준' },
    { id: 'MEDIUM', code: 'N', name: '중', hint: '고등 기본' },
    { id: 'HIGHEST', code: 'H', name: '최상', hint: '수능 고난도' },
  ];

  // 기존 코드 체계와의 대응 (분석으로 확인한 영역 코드만 적는다)
  const LEGACY = {
    '01': { POETRY: '01-02', NOVEL: '02-02', READING: '03-02' },
    '02': { POETRY: '01-03b', NOVEL: '02-03b', READING: '03-03b', SPEECH_WRITING: '09-03b' },
    '04': { NOVEL: '02-04f', READING: '03-04f' },
    '05': { POETRY: '01-04b', NOVEL: '02-04b', READING: '03-04c', SPEECH: '09-04b', WRITING: '09-06b', SPEECH_WRITING: '09-08b' },
    '06': { POETRY: '01-05b', NOVEL: '02-05b', READING: '03-05b' },
    '07': { POETRY: '01-09', NOVEL: '02-09', READING: '03-09' },
    '07-2': { POETRY: '01-08b', NOVEL: '02-08c' },
    '08': { POETRY: '01-11', NOVEL: '02-11', READING: '03-11' },
    '10': { POETRY: '01-06', NOVEL: '02-06', READING: '03-06' },
    '11': { POETRY: '01-07', NOVEL: '02-07', READING: '03-07' },
    '12': { NOVEL: '02-10', READING: '03-10' },
    '13': { POETRY: '01-08b', NOVEL: '02-08b', READING: '03-08b' },
    '14': { READING: '07-04b · 10-41' },
  };
  const LEGACY_SLOT = {
    '01': '01 핵심정리', '02': '02 OX', '03': '03 표현법+내용확인', '04': '04 내용불일치', '05': '05 고난도 수능형',
    '06': '06 보기(연계)형', '07': '07 주관식(키워드 빈칸형)', '07-2': '07-2 주관식 내신형', '08': '08 다지선다',
    '09': '09 그림자료 5지선다', '10': '전체 정리(빈칸)', '11': '문제 분석_정오답 선지', '12': '심화독해(KEY)', '13': '주관식_조건형', '14': '어휘 문제·어휘 정리', '99': '99 독립 밑줄 고난도수능형',
  };

  JK.genre = (id) => JK.GENRES.find((g) => g.id === id) || JK.GENRES[2];
  JK.slot = (id) => JK.ALL_SLOTS().find((s) => s.id === id);
  JK.diff = (id) => JK.DIFFS.find((d) => d.id === id) || JK.DIFFS[2];
  JK.recipeCode = (genreId, slotId, diffId, subjectId) => 'JK-' + (subjectId && subjectId !== 'KOREAN' ? JK.subject(subjectId).code : JK.genre(genreId).code) + '-' + slotId + '-' + JK.diff(diffId).code;
  const LEGACY_EN = { E01: '12-01', E02: '12-02', E03: '12-03', E04: '12-04', E05: '12-05', E06: '12-06', E07: '12-07', E08: '12-08', E09: '12-09', E10: '12-10', E11: '12-11', E12: '12-12', E13: '12-13', E14: '12-14', E15: '12-15', E16: '12-16', E17: '12-17', E18: '12-18', E91: '12-91 OX' };
  JK.legacyCode = (genreId, slotId) => {
    if (/^E/.test(slotId)) return LEGACY_EN[slotId] || '영어';
    if (/^S/.test(slotId)) return { S01: '15/16-01·03 핵심정리', S02: '15/16-02·04 OX', S03: '15/16-03·06 단답형', S04: '15/16-05·07 키워드 빈칸', S05: '15-04 순서 빈칸', S06: '15-06/16-05 5지선다', S07: '15-09/16-02 그림자료' }[slotId] || '';
    const specific = (LEGACY[slotId] || {})[genreId];
    return (specific ? specific + ' · ' : '') + (LEGACY_SLOT[slotId] || '');
  };
  // 영역에 따라 슬롯 이름을 자연스럽게 바꿔 보여 준다
  JK.slotName = (slot, genreId) => {
    if (slot.id !== '03') return slot.name;
    const fam = JK.genre(genreId).family;
    if (fam === 'lit') return '표현법 + 내용 확인';
    if (fam === 'read') return '전개 방식 + 내용 확인';
    if (fam === 'gram') return '개념 적용 + 내용 확인';
    return '말하기·쓰기 전략 + 내용 확인';
  };

  JK.SAMPLES = [
    {
      id: 'sleep', label: '비문학 · 수면과 기억 (자작 지문)', title: '수면과 기억 공고화',
      text: [
        '우리는 흔히 잠을 깨어 있는 시간의 낭비로 여긴다. 그러나 수면은 단순한 휴식이 아니라 낮 동안 얻은 정보를 정리하는 과정이다. 학습 직후에 잠을 잔 사람은 같은 시간 동안 깨어 있던 사람보다 학습한 내용을 더 많이 기억한다.',
        '기억은 먼저 해마에 임시로 저장된다. 해마는 새로운 정보를 빠르게 받아들이지만 저장 용량이 작다. 반면 대뇌 피질은 정보를 받아들이는 속도는 느리지만 저장 용량이 크다. 따라서 오래 보존해야 할 기억은 해마에서 대뇌 피질로 옮겨져야 하는데, 이 과정을 기억 공고화라고 한다.',
        '기억 공고화는 주로 깊은 잠인 서파 수면 단계에서 일어난다. 서파 수면 동안 해마는 낮에 겪은 경험을 빠른 속도로 다시 재생한다. 이 재생 신호가 대뇌 피질에 반복적으로 전달되면 피질의 신경 세포 사이의 연결이 강화된다. 연결이 충분히 강화된 기억은 해마의 도움 없이도 떠올릴 수 있게 된다.',
        '한편 꿈을 주로 꾸는 렘수면은 다른 역할을 한다. 렘수면 동안에는 서로 관련이 없어 보이던 기억들이 새롭게 연결된다. 이 때문에 렘수면은 사실을 그대로 기억하는 일보다 문제를 창의적으로 해결하는 일에 더 크게 기여한다. 실제로 렘수면을 충분히 취한 사람은 숨겨진 규칙을 발견하는 과제에서 더 높은 성적을 보였다.',
        '수면은 기억을 강화하는 동시에 불필요한 기억을 지우기도 한다. 깨어 있는 동안 신경 세포 사이의 연결은 전반적으로 강해지는데, 이 상태가 계속되면 새로운 정보를 받아들일 여유가 줄어든다. 잠을 자는 동안 중요하지 않은 연결은 약화되고 중요한 연결만 남는다. 결국 잘 잊는 것은 잘 기억하기 위한 조건인 셈이다.',
      ].join('\n\n'),
    },
    {
      id: 'azalea', label: '시 · 김소월 「진달래꽃」', title: '김소월, 「진달래꽃」',
      text: [
        '나 보기가 역겨워\n가실 때에는\n말없이 고이 보내 드리우리다',
        '영변에 약산\n진달래꽃\n아름 따다 가실 길에 뿌리우리다',
        '가시는 걸음 걸음\n놓인 그 꽃을\n사뿐히 즈려밟고 가시옵소서',
        '나 보기가 역겨워\n가실 때에는\n죽어도 아니 눈물 흘리우리다',
      ].join('\n\n'),
    },
  ];
})();
