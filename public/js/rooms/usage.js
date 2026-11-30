// 진국어연구소 · 사용 기록 (AI 호출별 토큰 장부, 이 브라우저에 저장)
(function () {
  'use strict';
  const JK = window.JK;
  const { esc, toast } = JK.ui;
  const PURPOSE = { generate: '문항 생성', solve: '독립 풀이', ocr: 'OCR', image: '그림 생성' };

  function render(main) {
    const list = JK.usage.all();
    const ok = list.filter((r) => !r.error);
    const byProv = {};
    ok.forEach((r) => { const k = r.provider + ' · ' + (r.model || ''); const o = byProv[k] || (byProv[k] = { n: 0, input: 0, output: 0 }); o.n++; o.input += r.input || 0; o.output += r.output || 0; });
    const tot = ok.reduce((a, r) => ({ input: a.input + (r.input || 0), output: a.output + (r.output || 0) }), { input: 0, output: 0 });
    const wrap = document.createElement('div');
    main.innerHTML = '';
    main.appendChild(wrap);
    wrap.innerHTML = '<div class="page-head"><div><h1>사용 기록</h1><p>AI를 부를 때마다 공급자·모델·토큰 수를 이 브라우저에 기록합니다(최근 500건). 요금은 각 AI 회사 기준으로 청구됩니다.</p></div>' +
      '<div class="head-actions"><button class="btn" data-a="csv">CSV 내려받기</button><button class="btn danger" data-a="clear">기록 지우기</button></div></div>' +
      '<div class="card"><h2>합계</h2><div class="sumbar"><span class="chip">호출 ' + ok.length + '회</span><span class="chip blue">입력 ' + tot.input.toLocaleString() + ' 토큰</span><span class="chip violet">출력 ' + tot.output.toLocaleString() + ' 토큰</span><span class="chip fail">실패 ' + (list.length - ok.length) + '회</span><span class="chip warn">자동 전환 ' + ok.filter((r) => r.switched).length + '회</span></div>' +
      (Object.keys(byProv).length ? '<table class="tbl"><tr><th>공급자 · 모델</th><th>호출</th><th>입력 토큰</th><th>출력 토큰</th></tr>' + Object.entries(byProv).map(([k, v]) => '<tr><td>' + esc(k) + '</td><td>' + v.n + '</td><td>' + v.input.toLocaleString() + '</td><td>' + v.output.toLocaleString() + '</td></tr>').join('') + '</table>' : '<p class="hint">아직 기록이 없습니다.</p>') + '</div>' +
      '<div class="card"><h2>최근 기록</h2>' + (list.length ? '<table class="tbl"><tr><th>시각</th><th>작업</th><th>종류</th><th>공급자</th><th>입력</th><th>출력</th><th>결과</th></tr>' +
        list.slice(0, 200).map((r) => '<tr><td>' + esc(new Date(r.at).toLocaleString('ko-KR')) + '</td><td>' + esc(r.label || '') + '</td><td>' + esc(PURPOSE[r.purpose] || r.purpose || '') + '</td><td>' + esc((r.provider || '') + (r.model ? ' · ' + r.model : '')) + '</td><td>' + (r.input || 0).toLocaleString() + '</td><td>' + (r.output || 0).toLocaleString() + '</td><td>' + (r.error ? '<span class="chip fail" title="' + esc(r.error) + '">실패</span>' : r.switched ? '<span class="chip warn">보조 공급자</span>' : '<span class="chip ok">완료</span>') + '</td></tr>').join('') + '</table>' : '<p class="hint">기록이 없습니다.</p>') + '</div>';
    wrap.addEventListener('click', (ev) => {
      const el = ev.target.closest('[data-a]');
      if (!el) return;
      if (el.dataset.a === 'clear') { if (confirm('사용 기록을 모두 지울까요?')) { JK.usage.clear(); render(main); } }
      else if (el.dataset.a === 'csv') {
        const rows = [['시각', '작업', '종류', '공급자', '모델', '입력토큰', '출력토큰', '첨부', '자동전환', '오류']].concat(JK.usage.all().map((r) => [r.at, r.label, r.purpose, r.provider, r.model, r.input || 0, r.output || 0, r.attachments || 0, r.switched ? 'Y' : '', r.error || '']));
        const csv = '\ufeff' + rows.map((r) => r.map((c) => '"' + String(c == null ? '' : c).replace(/"/g, '""') + '"').join(',')).join('\r\n');
        JK.ui.download('진국어연구소_사용기록.csv', new Blob([csv], { type: 'text/csv' }));
        toast('CSV를 내려받았습니다.');
      }
    });
  }

  JK.registerRoom({ id: 'usage', name: '사용 기록', icon: '錄', group: '관리', order: 95, kinds: [], render });
})();
