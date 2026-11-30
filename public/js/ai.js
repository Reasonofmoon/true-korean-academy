// 진국어연구소 · AI 연결 (브라우저에서 공급자 API를 직접 호출. 키는 이 브라우저에만 저장)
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

  async function readError(res) {
    let msg = res.status + ' ' + res.statusText;
    try {
      const j = await res.json();
      msg = (j.error && (j.error.message || j.error.type)) || j.message || msg;
    } catch (e) { /* 본문이 JSON이 아님 */ }
    if (res.status === 401 || res.status === 403) msg = 'API 키를 확인해 주세요. (' + msg + ')';
    if (res.status === 429) msg = '사용량 한도에 걸렸습니다. 잠시 뒤 다시 시도해 주세요. (' + msg + ')';
    return new Error(msg);
  }

  async function listModels(cfg) {
    if (cfg.provider === 'gemini') {
      const res = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200&key=' + encodeURIComponent(cfg.key));
      if (!res.ok) throw await readError(res);
      const j = await res.json();
      return (j.models || [])
        .filter((m) => (m.supportedGenerationMethods || []).includes('generateContent'))
        .map((m) => m.name.replace(/^models\//, ''))
        .filter((n) => /^gemini/.test(n) && !/(image|tts|audio|embedding|live|vision|robotics|computer-use)/.test(n))
        .sort().reverse();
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
    const prefer = {
      gemini: [/flash(?!-lite)/, /pro/],
      openai: [/^gpt-[\d.]+$/, /mini/],
      anthropic: [/sonnet/, /opus/],
    }[provider] || [];
    for (const re of prefer) { const hit = models.find((m) => re.test(m) && !/preview|exp/.test(m)); if (hit) return hit; }
    return models[0];
  }

  // 요청: { system, user, meta }  ->  응답 글자(대개 JSON 문자열)
  async function call(cfg, req) {
    if (cfg.provider === 'mock') return mockRespond(req);
    if (!cfg.key) throw new Error('API 키가 없습니다. 설정에서 입력해 주세요.');
    if (!cfg.model) throw new Error('모델을 고르지 않았습니다. 설정에서 연결 확인을 눌러 주세요.');

    if (cfg.provider === 'gemini') {
      const res = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(cfg.model) + ':generateContent?key=' + encodeURIComponent(cfg.key), {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: req.system }] },
          contents: [{ role: 'user', parts: [{ text: req.user }] }],
          generationConfig: { responseMimeType: 'application/json', temperature: 0.7 },
        }),
      });
      if (!res.ok) throw await readError(res);
      const j = await res.json();
      const cand = (j.candidates || [])[0];
      const out = cand && cand.content && cand.content.parts ? cand.content.parts.map((p) => p.text || '').join('') : '';
      if (!out) {
        const why = (cand && cand.finishReason) || (j.promptFeedback && j.promptFeedback.blockReason) || '알 수 없음';
        if (/RECITATION/.test(why)) throw new Error('원문이 저작권 보호 대상으로 판단되어 응답이 막혔습니다(RECITATION). 다른 공급자로 바꾸거나 원문 일부만 넣어 보세요.');
        if (/SAFETY|PROHIBITED|BLOCK/.test(why)) throw new Error('안전 정책으로 응답이 막혔습니다(' + why + ').');
        if (/MAX_TOKENS/.test(why)) throw new Error('응답이 길어 중간에 끊겼습니다. 문항 수를 줄여 다시 시도해 주세요.');
        throw new Error('응답이 비어 있습니다(' + why + ').');
      }
      return out;
    }
    if (cfg.provider === 'openai') {
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + cfg.key },
        body: JSON.stringify({
          model: cfg.model, response_format: { type: 'json_object' },
          messages: [{ role: 'system', content: req.system }, { role: 'user', content: req.user }],
        }),
      });
      if (!res.ok) throw await readError(res);
      const j = await res.json();
      const ch = (j.choices || [])[0];
      const out = ch && ch.message ? ch.message.content : '';
      if (!out) throw new Error('응답이 비어 있습니다' + (ch && ch.finish_reason ? '(' + ch.finish_reason + ')' : '') + '.');
      if (ch.finish_reason === 'length') throw new Error('응답이 길어 중간에 끊겼습니다. 문항 수를 줄여 다시 시도해 주세요.');
      return out;
    }
    if (cfg.provider === 'anthropic') {
      const res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json', 'x-api-key': cfg.key, 'anthropic-version': '2023-06-01',
          'anthropic-dangerous-direct-browser-access': 'true',
        },
        body: JSON.stringify({ model: cfg.model, max_tokens: 8192, system: req.system, messages: [{ role: 'user', content: req.user }] }),
      });
      if (!res.ok) throw await readError(res);
      const j = await res.json();
      const out = (j.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('');
      if (j.stop_reason === 'max_tokens') throw new Error('응답이 길어 중간에 끊겼습니다. 문항 수를 줄여 다시 시도해 주세요.');
      if (!out) throw new Error('응답이 비어 있습니다.');
      return out;
    }
    throw new Error('AI 공급자가 선택되지 않았습니다.');
  }

  function parseJson(textOut) {
    let t = String(textOut || '').trim();
    try { return JSON.parse(t); } catch (e) { /* 아래에서 다시 시도 */ }
    t = t.replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
    try { return JSON.parse(t); } catch (e) { /* 아래에서 다시 시도 */ }
    const a = t.indexOf('{'), b = t.lastIndexOf('}');
    if (a >= 0 && b > a) {
      try { return JSON.parse(t.slice(a, b + 1)); } catch (e) { /* 실패 */ }
    }
    throw new Error('AI 응답을 JSON으로 읽지 못했습니다.');
  }

  // 모의 AI: 연습 엔진의 결과를 "AI 응답 형식"의 JSON 글자로 돌려준다 (정규화·검증 경로 시험용)
  async function mockRespond(req) {
    await new Promise((r) => setTimeout(r, 250));
    const meta = req.meta || {};
    if (meta.purpose === 'solve') {
      return JSON.stringify({
        answers: meta.section.items.map((item, i) => ({
          n: i + 1,
          answer: item.type === 'ox' ? (i === 1 ? (item.answer === 'O' ? 'X' : 'O') : item.answer) : (i === 1 ? (item.answer % 5) + 1 : item.answer),
          reason: '모의 풀이',
        })),
      });
    }
    const slot = meta.slot;
    const fallback = slot.practice ? slot : JK.slot(slot.type === 'short' ? '07' : '04');
    const r = JK.engine.practice(meta.project, fallback, meta.count);
    if (slot.type === 'summary') return JSON.stringify({ analysis: r.analysis });
    const items = r.items.map((it) => {
      if (slot.type === 'short') {
        return { question: '다음 문장의 빈칸에 들어갈 말을 쓰고, 그 까닭을 설명하시오.', condition: '원문의 낱말을 써서 한 문장으로', modelAnswer: (it.blanks || []).join(', '), rubric: ['핵심어 포함 2점', '문장 완성 1점'], evidence: it.quote };
      }
      if (it.type === 'mcq') {
        return {
          stem: it.stem, boogi: slot.id === '06' ? '(모의 보기) 이 글은 대상을 단계별로 설명한다.' : '',
          choices: it.choices.map((c, k) => ({ text: JK.engine.CIRCLED[k] + ' ' + c.text, isCorrect: c.isCorrect, analysis: c.analysis, evidence: c.quote })),
          answer: JK.engine.CIRCLED[it.answer - 1], explanation: it.explanation, keyPoint: it.keyPoint,
        };
      }
      if (it.type === 'ox') return { statement: it.statement, answer: it.answer, explanation: it.explanation, evidence: { quote: it.quote } };
      if (it.type === 'blank') return { question: it.question, modelAnswer: it.modelAnswer, blanks: it.blanks, evidence: it.quote };
      if (it.type === 'dd') return { stem: it.stem, statements: it.statements.map((s) => ({ text: s.text, isCorrect: s.isCorrect, analysis: s.analysis, evidence: s.quote })) };
      return it;
    });
    return '```json\n' + JSON.stringify({ items }) + '\n```';
  }

  JK.ai = { PROVIDERS, MOCK, listModels, pickDefault, call, parseJson };
})();
