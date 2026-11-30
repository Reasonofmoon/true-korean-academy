// 진국어연구소 · OCR 핵심 (AI 비전으로 PDF·이미지의 글자를 읽는다. 공급자 자동 전환은 JK.ai.run 이 처리)
(function () {
  'use strict';
  const JK = window.JK;
  const MIME = { pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp' };
  const LIMIT = 18 * 1024 * 1024;

  const SYSTEM = [
    '당신은 한국어 교재·시험지 문서를 글자 그대로 옮기는 OCR 전문가입니다.',
    '규칙:',
    '1. 보이는 글자를 고치거나 요약하지 말고 그대로 옮깁니다. 맞춤법이 틀려 보여도 원본을 따릅니다.',
    '2. 문단과 문단 사이는 빈 줄 하나로 띄웁니다. 시는 행을 줄바꿈으로, 연을 빈 줄로 구분합니다.',
    '3. 머리말·꼬리말·쪽 번호·워터마크는 뺍니다.',
    '4. 2단 편집은 왼쪽 단을 끝까지 읽은 뒤 오른쪽 단을 읽습니다.',
    '5. 밑줄 친 부분은 <u>…</u>, 네모 기호와 ㉠·ⓐ·[A] 같은 표지는 보이는 그대로 씁니다.',
    '6. 표는 마크다운 표로 옮깁니다. 그림·그래프는 [그림: 한 줄 설명]으로 자리를 표시합니다.',
    '7. 문제 번호, 발문, <보기>, 선택지 ①~⑤는 원래 순서와 번호를 지킵니다.',
    '8. 읽을 수 없는 글자는 [?]로 표시합니다.',
  ].join('\n');

  const MODES = {
    raw: '문서 전체를 위 규칙대로 옮겨 주세요. 설명 없이 옮긴 글만 출력합니다.',
    passage: '문서에서 지문(본문)만 옮겨 주세요. 문제 번호·발문·선택지·정답·해설은 빼고, (가)(나) 같은 지문 표지는 남깁니다. 설명 없이 옮긴 글만 출력합니다.',
    exam: '시험지 형식으로 옮겨 주세요. 지문 묶음 앞에는 [지문 n~m] 같은 안내 문장을, 각 문항은 "번호. 발문" 다음 줄에 <보기>와 선택지를 둡니다. 정답·해설이 문서에 있으면 맨 끝에 [정답과 해설] 아래 옮깁니다. 설명 없이 옮긴 글만 출력합니다.',
  };

  async function extract(file, opts) {
    const o = Object.assign({ mode: 'raw' }, opts || {});
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    const mimeType = MIME[ext];
    if (!mimeType) throw new Error('OCR은 PDF, PNG, JPG, WEBP만 읽을 수 있습니다.');
    if (file.size > LIMIT) throw new Error('파일이 18MB를 넘습니다. 쪽을 나눠 넣어 주세요.');
    if (!JK.ai || !JK.ai.isOn()) throw new Error('PDF·이미지 글자 읽기는 AI 연결이 필요합니다. 설정에서 공급자와 키를 넣어 주세요.');
    const data = await JK.ui.fileToBase64(file);
    const r = await JK.ai.run({
      system: SYSTEM, user: (MODES[o.mode] || MODES.raw) + (o.extra ? '\n\n추가 요청: ' + o.extra : ''),
      attachments: [{ mimeType, data, name: file.name }], json: false, temperature: 0,
      meta: { purpose: 'ocr', label: file.name, mock: () => '[모의 OCR] ' + file.name + '\n\n모의 문단 하나입니다. 실제 글자는 AI 연결 후 읽습니다.' },
    });
    const text = String(r.text || '').replace(/^```[a-z]*\n?/i, '').replace(/```\s*$/, '').trim();
    return { text, provider: r.provider, model: r.model, switched: r.switched };
  }

  JK.ocr = { extract, MODES, SYSTEM };
})();
