// 진국어연구소 · 문서 묶기 (보관함의 시험지 여러 개를 한 권으로: 인쇄·PDF / HWPX)
(function () {
  'use strict';
  const JK = window.JK;
  const { esc, toast } = JK.ui;
  const OK_KINDS = ['exam', 'batch'];
  let picked = []; // [{id, title, kind}]

  async function loadAll(ids) {
    const out = [];
    for (const id of ids) { const d = await JK.store.load(id); if (d) out.push(d); }
    return out;
  }
  // 문서 하나 -> [{html, blocks}] (연속 출제 문서는 회차마다 한 부)
  function partsOf(doc, ctx) {
    const opts = ctx.settings.sheet, design = Object.assign({}, ctx.settings.design, { cover: 'none' });
    if ((doc.kind || 'exam') === 'batch') {
      return (doc.results || []).map((round) => {
        const blocks = JK.batchRoundBlocks(doc, round, opts, design);
        return { html: JK.sheet.toHtml(blocks, design), blocks };
      });
    }
    const blocks = JK.sheet.layout(doc, opts, design);
    return [{ html: JK.sheet.toHtml(blocks, design), blocks }];
  }

  async function render(main, ctx) {
    const wrap = document.createElement('div');
    main.innerHTML = '';
    main.appendChild(wrap);
    const list = (await JK.store.list()).filter((d) => OK_KINDS.includes(d.kind || 'exam'));
    wrap.innerHTML = '<div class="page-head"><div><h1>문서 묶기</h1><p>보관함의 시험지를 골라 순서대로 한 권으로 묶습니다. 문서마다 새 쪽에서 시작합니다. 표지는 설정의 디자인을 따릅니다.</p></div></div>' +
      '<div class="cond-grid" style="grid-template-columns:1fr 1fr;gap:14px">' +
      '<div class="card"><h2>보관함 시험지</h2>' + (list.length ? list.map((d) => '<div class="row" style="justify-content:space-between;border-bottom:1px solid var(--line2);padding:6px 0"><span>' + esc(d.title) + ' <span class="chip">' + esc(JK.KIND_LABEL[d.kind || 'exam']) + ' · ' + d.itemCount + '문항</span></span><button class="btn sm" data-a="add" data-id="' + esc(d.id) + '" data-t="' + esc(d.title) + '" data-k="' + esc(d.kind || 'exam') + '">추가 →</button></div>').join('') : '<p class="hint">묶을 시험지가 없습니다. 출제실이나 연속 출제에서 먼저 만들어 주세요.</p>') + '</div>' +
      '<div class="card"><h2>묶을 순서 <span class="chip">' + picked.length + '개</span></h2>' +
      (picked.length ? picked.map((p, i) => '<div class="row" style="justify-content:space-between;border-bottom:1px solid var(--line2);padding:6px 0"><span><b>' + (i + 1) + '</b> ' + esc(p.title) + '</span><span class="row"><button class="btn sm" data-a="up" data-i="' + i + '">↑</button><button class="btn sm danger" data-a="rm" data-i="' + i + '">빼기</button></span></div>').join('') : '<p class="hint">왼쪽에서 문서를 추가해 주세요.</p>') +
      '<label class="fld">묶음 제목</label><input type="text" id="mgTitle" value="' + esc(wrap.dataset.title || '진국어연구소 문제집') + '">' +
      '<div class="row" style="margin-top:12px"><button class="btn dark" data-a="print"' + (picked.length ? '' : ' disabled') + '>인쇄·PDF</button><button class="btn primary" data-a="hwpx"' + (picked.length ? '' : ' disabled') + '>HWPX 한 파일로</button></div></div></div>';
    wrap.addEventListener('click', async (ev) => {
      const el = ev.target.closest('[data-a]');
      if (!el) return;
      const a = el.dataset.a, i = Number(el.dataset.i);
      if (a === 'add') { picked.push({ id: el.dataset.id, title: el.dataset.t, kind: el.dataset.k }); render(main, ctx); }
      else if (a === 'rm') { picked.splice(i, 1); render(main, ctx); }
      else if (a === 'up' && i > 0) { const t = picked[i]; picked[i] = picked[i - 1]; picked[i - 1] = t; render(main, ctx); }
      else if (a === 'print' || a === 'hwpx') {
        const title = (wrap.querySelector('#mgTitle').value || '진국어연구소 문제집').trim();
        const docs = await loadAll(picked.map((p) => p.id));
        const parts = docs.flatMap((d) => partsOf(d, ctx));
        if (!parts.length) { toast('묶을 내용이 없습니다.'); return; }
        const design = ctx.settings.design;
        if (a === 'print') {
          let cover = '';
          if (design.cover && design.cover !== 'none') {
            const cb = JK.sheet.layout({ title, passage: '', sections: [] }, ctx.settings.sheet, Object.assign({}, design, { coverTitle: title }));
            cover = JK.sheet.toHtml(cb.filter((b) => b.k === 'cover'), design);
          }
          JK.exporter.print(cover + parts.map((p, k) => '<div style="' + (k ? 'break-before:page;' : '') + '">' + p.html + '</div>').join(''), { paper: design.paper, title });
        } else {
          const blocks = [];
          if (design.cover && design.cover !== 'none') {
            const cb = JK.sheet.layout({ title, passage: '', sections: [] }, ctx.settings.sheet, Object.assign({}, design, { coverTitle: title }));
            JK.sheet.toHwp(cb.filter((b) => b.k === 'cover')).forEach((b) => blocks.push(b));
          }
          parts.forEach((p, k) => {
            const hb = JK.sheet.toHwp(p.blocks);
            if (k > 0 && hb.length) hb[0] = Object.assign({}, hb[0], { pageBreak: true });
            hb.forEach((b) => blocks.push(b));
          });
          try { await JK.exporter.hwpx({ title, noTitle: true, paper: design.paper, cols: design.cols, blocks }, title); toast('HWPX를 내려받았습니다 (' + parts.length + '부).'); }
          catch (e) { toast('실패: ' + e.message); }
        }
      }
    });
  }

  JK.registerRoom({ id: 'merge', name: '문서 묶기', icon: '綴', group: '관리', order: 91, kinds: [], render });
})();
