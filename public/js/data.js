// 진국어연구소 · 기준 데이터 (영역, 슬롯, 난도, 호환 코드, 샘플)
(function () {
  'use strict';
  const JK = (window.JK = window.JK || {});
  JK.VERSION = '0.1.0';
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
  };
  const LEGACY_SLOT = {
    '01': '01 핵심정리', '02': '02 OX', '03': '03 표현법+내용확인', '04': '04 내용불일치', '05': '05 고난도 수능형',
    '06': '06 보기(연계)형', '07': '07 주관식(키워드 빈칸형)', '07-2': '07-2 주관식 내신형', '08': '08 다지선다',
  };

  JK.genre = (id) => JK.GENRES.find((g) => g.id === id) || JK.GENRES[2];
  JK.slot = (id) => JK.SLOTS.find((s) => s.id === id);
  JK.diff = (id) => JK.DIFFS.find((d) => d.id === id) || JK.DIFFS[2];
  JK.recipeCode = (genreId, slotId, diffId) => 'JK-' + JK.genre(genreId).code + '-' + slotId + '-' + JK.diff(diffId).code;
  JK.legacyCode = (genreId, slotId) => {
    const specific = (LEGACY[slotId] || {})[genreId];
    return (specific ? specific + ' · ' : '') + LEGACY_SLOT[slotId];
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
