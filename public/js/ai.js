// 진국어연구소 · AI 연결 (브라우저에서 공급자 API를 직접 호출. 키는 이 브라우저에만 저장)
// 지원: 글 생성(JSON/일반 글), 파일 첨부(이미지·PDF, OCR용), 이미지 생성(Gemini), 사용량 기록, 공급자 자동 전환
(function () {
  'use strict';
  const JK = window.JK;

  const PROVIDERS = [
    { id: 'none', name: '연결 안 함 (연습 모드)' },
    { id: 'gemini', name: 'Google Gemini', keyHint: 'AIza… 로 시작하는 키', site: 'https://aistudio.google.com/apikey' },
    { id: 'openai', name: 'OpenAI', keyHint: 'sk-… 로 시작하는 키', site: 'https://platform.openai.com/api-keys' },
    { id: 'anthropic', name: 'Anthropic Claude', keyHint: 'sk-ant-… 로 시작하는 키', site: 'https://console.anthropic.com/settings/keys' },
  ];
  const MOCK = { id: 'mock', name: '모의 AI (개발 시험용)' };

  const settings = () => (JK.getSettings ? JK.getSettings() : { ai: { provider: 'none' } });
  const primary = () => settings().ai || { provider: 'none' };
  const isOn = (cfg) => !!cfg && (cfg.provider === 'mock' || (cfg.provider !== 'none' && !!cfg.key && !!cfg.model));
  // 주 공급자 + 보조 공급자(설정의 fallbacks) 순서
  function chain() {
    const a = primary();
    const list = [];
    if (isOn(a)) list.push({ provider: a.provider, key: a.key, model: a.model, imageModel: a.imageModel });
    (a.fallbacks || []).forEach((f) => { if (isOn(f) && !list.some((x) => x.provider === f.provider)) list.push(f); });
    return list;
  }

  async function readError(res) {
    let msg = res.status + ' ' + res.statusText;
    try {
      const j = await res.json();
      msg = (j.error && (j.error.message || j.error.type)) || j.message || msg;
    } catch (e) { /* 본문이 JSON이 아님 */ }
    if (res.status === 401 || res.status === 403) msg = 'API 키를 확인해 주세요. (' + msg + ')';
    if (res.status === 429) msg = '사용량 한도에 걸렸습니다. 잠시 뒤 다시 시도해 주세요. (' + msg + ')';
    const err = new Error(msg);
    err.status = res.status;
    return err;
  }

  async function listModels(cfg) {
    if (cfg.provider === 'gemini') {
      const res = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200&key=' + encodeURIComponent(cfg.key));
      if (!res.ok) throw await readError(res);
      const j = await res.json();
      const all = (j.models || []).filter((m) => (m.supportedGenerationMethods || []).includes('generateContent')).map((m) => m.name.replace(/^models\//, ''));
      cfg.imageModels = all.filter((n) => /^gemini.*image/.test(n)).sort().reverse();
      return all.filter((n) => /^gemini/.test(n) && !/(image|tts|audio|embedding|live|vision|robotics|computer-use)/.test(n)).sort().reverse();
    }
    if (cfg.provider === 'openai') {
      const res = await fetch('https://api.openai.com/v1/models', { headers: { Authorization: 'Bearer ' + cfg.key } });
      if (!res.ok) throw await readError(res);
      const j = await res.json();
      return (j.data || []).map((m) => m.id)
        .filter((n) => /^(gpt-|o\d|chatgpt)/.test(n) && !/(audio|realtime|image|tts|transcribe|embedding|search|instruct|codex)/.test(n))
        .sort().reverse();
    }
    if (cfg.provider === 'anthropic') {
      const res = await fetch('https://api.anthropic.com/v1/models?limit=100', {
        headers: { 'x-api-key': cfg.key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
      });
      if (!res.ok) throw await readError(res);
      const j = await res.json();
      return (j.data || []).map((m) => m.id);
    }
    if (cfg.provider === 'mock') return ['mock-1'];
    return [];
  }

  function pickDefault(provider, models) {
    if (!models.length) return '';
    const prefer = { gemini: [/flash(?!-lite)/, /pro/], openai: [/^gpt-[\d.]+$/, /mini/], anthropic: [/sonnet/, /opus/] }[provider] || [];
    for (const re of prefer) { const hit = models.find((m) => re.test(m) && !/preview|exp/.test(m)); if (hit) return hit; }
    return models[0];
  }

  // 요청: { system, user, attachments:[{mimeType, data(base64), name}], json(기본 true), maxTokens, meta }
  // 응답: { text, usage:{input, output}, provider, model }
  async function callOne(cfg, req) {
    const json = req.json !== false;
    const att = req.attachments || [];
    if (cfg.provider === 'mock') {
      const out = await mockRespond(req);
      return { text: out, usage: { input: 0, output: 0 }, provider: 'mock', model: 'mock-1' };
    }
    if (!cfg.key) throw new Error('API 키가 없습니다. 설정에서 입력해 주세요.');
    if (!cfg.model) throw new Error('모델을 고르지 않았습니다. 설정에서 연결 확인을 눌러 주세요.');

    if (cfg.provider === 'gemini') {
      const parts = att.map((a) => ({ inlineData: { mimeType: a.mimeType, data: a.data } })).concat([{ text: req.user }]);
      const gen = { temperature: req.temperature != null ? req.temperature : 0.7 };
      if (json) gen.responseMimeType = 'application/json';
      if (req.maxTokens) gen.maxOutputTokens = req.maxTokens;
      const res = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(cfg.model) + ':generateContent?key=' + encodeURIComponent(cfg.key), {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ systemInstruction: { parts: [{ text: req.system }] }, contents: [{ role: 'user', parts }], generationConfig: gen }),
      });
      if (!res.ok) throw await readError(res);
      const j = await res.json();
      const cand = (j.candidates || [])[0];
      const out = cand && cand.content && cand.content.parts ? cand.content.parts.map((p) => p.text || '').join('') : '';
      const usage = { input: (j.usageMetadata || {}).promptTokenCount || 0, output: (j.usageMetadata || {}).candidatesTokenCount || 0 };
      if (!out) {
        const why = (cand && cand.finishReason) || (j.promptFeedback && j.promptFeedback.blockReason) || '알 수 없음';
        const err = new Error(/RECITATION/.test(why) ? '원문이 저작권 보호 대상으로 판단되어 응답이 막혔습니다(RECITATION).'
          : /SAFETY|PROHIBITED|BLOCK/.test(why) ? '안전 정책으로 응답이 막혔습니다(' + why + ').'
            : /MAX_TOKENS/.test(why) ? '응답이 길어 중간에 끊겼습니다. 분량을 줄여 다시 시도해 주세요.' : '응답이 비어 있습니다(' + why + ').');
        err.blocked = /RECITATION|SAFETY|PROHIBITED|BLOCK/.test(why);
        throw err;
      }
      return { text: out, usage, provider: 'gemini', model: cfg.model };
    }
    if (cfg.provider === 'openai') {
      const content = att.length
        ? att.map((a) => (a.mimeType === 'application/pdf'
          ? { type: 'file', file: { filename: a.name || 'source.pdf', file_data: 'data:application/pdf;base64,' + a.data } }
          : { type: 'image_url', image_url: { url: 'data:' + a.mimeType + ';base64,' + a.data } })).concat([{ type: 'text', text: req.user }])
        : req.user;
      const body = { model: cfg.model, messages: [{ role: 'system', content: req.system }, { role: 'user', content }] };
      if (json) body.response_format = { type: 'json_object' };
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + cfg.key }, body: JSON.stringify(body),
      });
      if (!res.ok) throw await readError(res);
      const j = await res.json();
      const ch = (j.choices || [])[0];
      const out = ch && ch.message ? ch.message.content : '';
      if (ch && ch.finish_reason === 'length') throw new Error('응답이 길어 중간에 끊겼습니다. 분량을 줄여 다시 시도해 주세요.');
      if (!out) { const err = new Error('응답이 비어 있습니다' + (ch && ch.finish_reason ? '(' + ch.finish_reason + ')' : '') + '.'); err.blocked = ch && ch.finish_reason === 'content_filter'; throw err; }
      return { text: out, usage: { input: (j.usage || {}).prompt_tokens || 0, output: (j.usage || {}).completion_tokens || 0 }, provider: 'openai', model: cfg.model };
    }
    if (cfg.provider === 'anthropic') {
      const content = att.map((a) => (a.mimeType === 'application/pdf'
        ? { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: a.data } }
        : { type: 'image', source: { type: 'base64', media_type: a.mimeType, data: a.data } })).concat([{ type: 'text', text: req.user + (json ? '\n\n출력은 JSON 하나뿐입니다.' : '') }]);
      const res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-api-key': cfg.key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
        body: JSON.stringify({ model: cfg.model, max_tokens: req.maxTokens || 8192, system: req.system, messages: [{ role: 'user', content }] }),
      });
      if (!res.ok) throw await readError(res);
      const j = await res.json();
      const out = (j.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('');
      if (j.stop_reason === 'max_tokens') throw new Error('응답이 길어 중간에 끊겼습니다. 분량을 줄여 다시 시도해 주세요.');
      if (!out) throw new Error('응답이 비어 있습니다.');
      return { text: out, usage: { input: (j.usage || {}).input_tokens || 0, output: (j.usage || {}).output_tokens || 0 }, provider: 'anthropic', model: cfg.model };
    }
    throw new Error('AI 공급자가 선택되지 않았습니다.');
  }

  // 공급자 자동 전환: 막힘(저작권·안전)·한도·서버 오류면 다음 공급자로 넘어간다
  async function run(req) {
    const list = req.cfg ? [req.cfg] : chain();
    if (!list.length) throw new Error('AI가 연결되어 있지 않습니다. 설정에서 공급자와 키를 넣어 주세요.');
    let lastErr = null;
    for (let i = 0; i < list.length; i++) {
      try {
        const r = await callOne(list[i], req);
        JK.usage && JK.usage.add({ purpose: (req.meta && req.meta.purpose) || 'generate', label: (req.meta && req.meta.label) || '', provider: r.provider, model: r.model, input: r.usage.input, output: r.usage.output, attachments: (req.attachments || []).length, switched: i > 0 });
        r.switched = i > 0;
        return r;
      } catch (e) {
        lastErr = e;
        const canSwitch = e.blocked || e.status === 429 || (e.status >= 500) || /끊겼|비어 있/.test(e.message);
        JK.usage && JK.usage.add({ purpose: (req.meta && req.meta.purpose) || 'generate', label: (req.meta && req.meta.label) || '', provider: list[i].provider, model: list[i].model, error: e.message.slice(0, 160) });
        if (!canSwitch || i === list.length - 1) break;
      }
    }
    throw lastErr;
  }

  // 옛 호출 방식 호환: call(cfg, req) -> 글자
  async function call(cfg, req) { return (await run(Object.assign({}, req, { cfg }))).text; }

  function parseJson(textOut) {
    let t = String(textOut || '').trim();
    try { return JSON.parse(t); } catch (e) { /* 아래에서 다시 시도 */ }
    t = t.replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
    try { return JSON.parse(t); } catch (e) { /* 아래에서 다시 시도 */ }
    const a = t.indexOf('{'), b = t.lastIndexOf('}');
    if (a >= 0 && b > a) { try { return JSON.parse(t.slice(a, b + 1)); } catch (e) { /* 실패 */ } }
    throw new Error('AI 응답을 JSON으로 읽지 못했습니다.');
  }

  // JSON 생성: 읽기 실패 시 한 번 더 요청한다. 반환 { data, provider, model, switched }
  async function generateJson(req) {
    const r = await run(req);
    try { return { data: parseJson(r.text), provider: r.provider, model: r.model, switched: r.switched }; } catch (e) {
      const r2 = await run(Object.assign({}, req, { user: req.user + '\n\n[주의] 앞선 응답이 올바른 JSON이 아니었습니다. 설명 없이 JSON 하나만 출력하세요.' }));
      return { data: parseJson(r2.text), provider: r2.provider, model: r2.model, switched: r2.switched };
    }
  }
  async function generateText(req) { const r = await run(Object.assign({}, req, { json: false })); return r; }

  // 이미지 생성(Gemini 이미지 모델) -> data URL
  async function generateImage(prompt, meta) {
    const a = primary();
    const cands = [a].concat(a.fallbacks || []).filter((c) => c && c.provider === 'gemini' && c.key);
    if (a.provider === 'mock') return mockImage(prompt);
    if (!cands.length) throw new Error('그림 만들기는 Google Gemini 키가 있어야 합니다. 설정에서 Gemini를 주 공급자나 보조 공급자로 넣어 주세요.');
    const cfg = cands[0];
    let model = cfg.imageModel || (cfg.imageModels || [])[0];
    if (!model) { await listModels(cfg); model = (cfg.imageModels || [])[0]; }
    if (!model) throw new Error('이 키로 쓸 수 있는 Gemini 이미지 모델을 찾지 못했습니다.');
    const res = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent?key=' + encodeURIComponent(cfg.key), {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: { responseModalities: ['TEXT', 'IMAGE'] } }),
    });
    if (!res.ok) throw await readError(res);
    const j = await res.json();
    const parts = (((j.candidates || [])[0] || {}).content || {}).parts || [];
    const img = parts.find((p) => p.inlineData && /^image\//.test(p.inlineData.mimeType));
    JK.usage && JK.usage.add({ purpose: 'image', label: (meta && meta.label) || '', provider: 'gemini', model, input: (j.usageMetadata || {}).promptTokenCount || 0, output: (j.usageMetadata || {}).candidatesTokenCount || 0 });
    if (!img) throw new Error('그림이 만들어지지 않았습니다.');
    return 'data:' + img.inlineData.mimeType + ';base64,' + img.inlineData.data;
  }
  function mockImage(prompt) {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="560"><rect width="800" height="560" fill="#fbe9df"/><rect x="20" y="20" width="760" height="520" rx="24" fill="#fff" stroke="#b4532a" stroke-width="4"/><text x="400" y="270" font-size="34" text-anchor="middle" fill="#b4532a" font-family="sans-serif">모의 그림</text><text x="400" y="320" font-size="18" text-anchor="middle" fill="#5d554a" font-family="sans-serif">' + String(prompt).slice(0, 40).replace(/[<&>]/g, '') + '</text></svg>';
    return Promise.resolve('data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svg))));
  }

  // 모의 AI: 각 방이 meta.mock(req) 로 견본 응답을 줄 수 있다. 출제실 슬롯은 연습 엔진 결과를 AI 응답 형식으로 돌려준다.
  async function mockRespond(req) {
    await new Promise((r) => setTimeout(r, 200));
    const meta = req.meta || {};
    if (typeof meta.mock === 'function') {
      const m = await meta.mock(req);
      return typeof m === 'string' ? m : JSON.stringify(m);
    }
    if (meta.purpose === 'solve') {
      return JSON.stringify({
        answers: meta.section.items.map((item, i) => ({
          n: i + 1,
          answer: item.type === 'ox' ? (i === 1 ? (item.answer === 'O' ? 'X' : 'O') : item.answer) : (i === 1 ? (item.answer % 5) + 1 : item.answer),
          reason: '모의 풀이',
        })),
      });
    }
    if (meta.purpose === 'generate' && meta.slot) {
      const slot = meta.slot;
      const fallback = slot.practice ? slot : JK.slot(slot.type === 'short' || slot.type === 'vocab' ? '07' : slot.type === 'ox' ? '02' : slot.type === 'dd' ? '08' : slot.type === 'summary' || slot.type === 'keyread' ? '01' : '04');
      const r = JK.engine.practice(meta.project, fallback || JK.slot('04'), meta.count);
      if (slot.type === 'summary') return JSON.stringify({ analysis: r.analysis || { topic: '', blocks: [], examPoints: [] } });
      if (slot.type === 'keyread') {
        const a = r.analysis || { blocks: [] };
        return JSON.stringify({ analysis: { topic: a.topic, flow: '모의 흐름: 문제 제기 → 설명 → 정리', blocks: a.blocks.map((b) => ({ label: b.label, question: '이 부분의 중심 내용은 무엇인가?', answer: b.summary || (b.points || [])[0] || '', logic: '앞 부분을 이어받아 설명한다.', evidence: (b.points || [])[0] || '' })), examPoints: ['모의 출제 포인트'] } });
      }
      if (slot.type === 'vocab') {
        const kw = JK.engine.keywords(meta.project.passage, meta.count || 8);
        return JSON.stringify({ vocab: kw.map((k) => ({ word: k.word, meaning: '(모의) ' + k.word + '의 문맥상 뜻', initials: k.word.split('').map((ch) => { const c = ch.charCodeAt(0) - 0xac00; return c >= 0 && c < 11172 ? 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ'[Math.floor(c / 588)] : ch; }).join(''), example: k.word + '이(가) 들어간 모의 예문', evidence: k.word })), items: r.items.slice(0, 5).map((it) => ({ question: it.question, modelAnswer: it.modelAnswer, blanks: it.blanks, hint: '' })) });
      }
      const items = r.items.map((it) => {
        if (slot.type === 'short') return { question: '다음 물음에 답하시오.', condition: '원문의 낱말을 써서 한 문장으로', modelAnswer: (it.blanks || []).join(', ') || '모의 답안', rubric: ['핵심어 포함 2점', '문장 완성 1점'], evidence: it.quote };
        if (it.type === 'mcq') {
          return {
            stem: it.stem, boogi: slot.id === '06' || slot.id === '09' ? '(모의 보기) 이 글은 대상을 단계별로 설명한다.' : '',
            choices: it.choices.map((c, k) => ({ text: JK.engine.CIRCLED[k] + ' ' + c.text, isCorrect: c.isCorrect, analysis: c.analysis, evidence: c.quote })),
            answer: JK.engine.CIRCLED[it.answer - 1], explanation: it.explanation, keyPoint: it.keyPoint,
          };
        }
        if (it.type === 'ox') return { statement: it.statement, answer: it.answer, explanation: it.explanation, evidence: { quote: it.quote } };
        if (it.type === 'blank') return { question: it.question, modelAnswer: it.modelAnswer, blanks: it.blanks, evidence: it.quote };
        if (it.type === 'dd') return { stem: it.stem, statements: it.statements.map((s) => ({ text: s.text, isCorrect: s.isCorrect, analysis: s.analysis, evidence: s.quote })) };
        return it;
      });
      const extra = {};
      if (slot.id === '99') {
        const seg = JK.engine.segment(meta.project.passage, meta.project.genre);
        const u = seg.units.slice(0, 2).map((x, i) => ({ mark: ['㉠', '㉡'][i], text: x.text.slice(0, Math.min(18, x.text.length)) }));
        extra.underlines = u;
      }
      return '```json\n' + JSON.stringify(Object.assign({ items }, extra)) + '\n```';
    }
    return JSON.stringify({ note: '모의 응답', items: [] });
  }

  JK.ai = { PROVIDERS, MOCK, listModels, pickDefault, call, run, parseJson, generateJson, generateText, generateImage, isOn: () => chain().length > 0, chain };
})();
