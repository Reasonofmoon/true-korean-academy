// 진국어연구소 · 시험지 조판 (하나의 배치 목록 -> 화면용 HTML / HWPX용 문단)
(function () {
  'use strict';
  const JK = window.JK;
  const C = JK.engine.CIRCLED;
  const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const lines = (s) => String(s || '').split('\n').map((l) => l.trim()).filter(Boolean);

  function answerShort(item) {
    if (item.type === 'mcq') return C[item.answer - 1] || '?';
    if (item.type === 'ox') return item.answer;
    if (item.type === 'blank') return item.blanks.join(', ');
    if (item.type === 'short') return '서술형';
    if (item.type === 'dd') return item.statements.map((s, i) => (s.isCorrect ? C[i] : '')).filter(Boolean).join(' ');
    return '';
  }
  function answerLines(item) {
    const out = [];
    const ev = (q) => (q ? ' 〔근거〕 “' + q + '”' : '');
    if (item.type === 'mcq') {
      out.push('[정답] ' + answerShort(item));
      if (item.explanation) out.push('[해설] ' + item.explanation);
      item.choices.forEach((c, i) => { if (c.analysis) out.push(C[i] + ' ' + c.analysis + ev(c.quote)); });
    } else if (item.type === 'ox') {
      out.push('[정답] ' + item.answer + (item.explanation ? '  ' + item.explanation : '') + ev(item.quote));
    } else if (item.type === 'blank') {
      out.push('[정답] ' + item.blanks.join(', '));
    } else if (item.type === 'short') {
      out.push('[모범 답안] ' + item.modelAnswer);
      item.rubric.forEach((r, i) => out.push('[채점 ' + (i + 1) + '] ' + r));
    } else if (item.type === 'dd') {
      out.push('[정답] ' + answerShort(item));
      item.statements.forEach((s, i) => out.push(C[i] + ' ' + (s.isCorrect ? 'O' : 'X') + ' ' + (s.analysis || '') + ev(s.quote)));
    }
    return out;
  }

  // 배치 목록 만들기
  function layout(project, opts, design) {
    const o = Object.assign({ answers: 'below', endnote: true, quick: false, titles: true, passage: true }, opts || {});
    const useNote = !!o.endnote;
    const blocks = [];
    const verse = project.genre === 'POETRY';
    blocks.push({ k: 'head', academy: design.academy || '', header: design.header || '', title: project.title || '제목 없는 문서' });
    if (o.passage && project.passage) {
      blocks.push({ k: 'passage', verse, paras: project.passage.replace(/\r/g, '').split(/\n\s*\n+/).map((p) => p.trim()).filter(Boolean) });
    }
    let n = 0;
    const tail = [];
    const quick = [];
    (project.sections || []).forEach((sec) => {
      if (o.titles) blocks.push({ k: 'sec', t: sec.title, code: sec.recipe });
      if (sec.analysis) blocks.push({ k: 'sum', a: sec.analysis });
      (sec.items || []).forEach((item) => {
        n++;
        const q = { k: 'q', n, stem: '', boogi: [], choices: [], body: [], ans: [] };
        if (item.type === 'mcq') { q.stem = item.stem; q.boogi = lines(item.boogi); q.choices = item.choices.map((c, i) => C[i] + ' ' + c.text); }
        else if (item.type === 'ox') { q.stem = item.statement + '  ( O / X )'; }
        else if (item.type === 'blank') { q.stem = item.question; if (item.modelAnswer) q.body = ['▷ ' + item.modelAnswer]; }
        else if (item.type === 'short') { q.stem = item.question; if (item.condition) q.body = ['[조건] ' + item.condition]; q.space = 3; }
        else if (item.type === 'dd') { q.stem = item.stem; q.choices = item.statements.map((s, i) => C[i] + ' ' + s.text); }
        const ans = answerLines(item);
        if (useNote) q.note = ans;
        if (o.answers === 'below') q.ans = ans;
        else if (o.answers === 'end') tail.push({ k: 'ansitem', n, lines: ans });
        quick.push({ n, a: answerShort(item) });
        blocks.push(q);
      });
    });
    if ((o.quick && (o.answers !== 'none' || useNote)) || tail.length) {
      blocks.push({ k: 'anshead', t: '정답과 해설' });
      if (o.quick && quick.length) blocks.push({ k: 'quick', cells: quick });
      tail.forEach((t) => blocks.push(t));
    }
    blocks.push({ k: 'foot', t: design.footer || JK.BRAND });
    return blocks;
  }

  // 화면·인쇄용 HTML
  function toHtml(blocks, design) {
    const out = [];
    const paper = design.paper === 'B4' ? 'B4' : 'A4';
    const cols = design.cols === 1 ? 1 : 2;
    let head = '', foot = '';
    const body = [];
    const notes = [];
    const ansHtml = (l) => {
      const m = l.match(/^(\[[^\]]+\])\s*(.*)$/);
      return '<p class="sh-ans">' + (m ? '<b>' + esc(m[1]) + '</b> ' + esc(m[2]) : esc(l)) + '</p>';
    };
    blocks.forEach((b) => {
      if (b.k === 'head') {
        head = '<header class="sh-head"><div class="sh-meta"><span>' + esc(b.academy || JK.BRAND) + '</span><span>' + esc(b.header) + '</span></div><h1>' + esc(b.title) + '</h1></header>';
      } else if (b.k === 'foot') {
        foot = '<footer class="sh-foot">' + esc(b.t) + '</footer>';
      } else if (b.k === 'passage') {
        body.push('<div class="sh-passage' + (b.verse ? ' verse' : '') + '">' + b.paras.map((p) => '<p>' + esc(p).replace(/\n/g, '<br>') + '</p>').join('') + '</div>');
      } else if (b.k === 'sec') {
        body.push('<h2 class="sh-sec"><span>' + esc(b.t) + '</span><em>' + esc(b.code || '') + '</em></h2>');
      } else if (b.k === 'sum') {
        const a = b.a;
        let h = '<div class="sh-sum">';
        if (a.topic) h += '<p class="sh-topic"><b>주제</b> ' + esc(a.topic) + '</p>';
        a.blocks.forEach((x) => {
          h += '<div class="sh-blk"><h3>[' + esc(x.label) + '] ' + esc(x.title) + '</h3>';
          if (x.points.length) h += '<ul>' + x.points.map((p) => '<li>' + esc(p) + '</li>').join('') + '</ul>';
          if (x.summary) h += '<p><b>요약</b> ' + esc(x.summary) + '</p>';
          if (x.easy) h += '<p><b>쉽게</b> ' + esc(x.easy) + '</p>';
          h += '</div>';
        });
        if (a.examPoints.length) h += '<div class="sh-blk"><h3>출제 포인트</h3><ul>' + a.examPoints.map((p) => '<li>' + esc(p) + '</li>').join('') + '</ul></div>';
        body.push(h + '</div>');
      } else if (b.k === 'q') {
        let mark = '';
        if (b.note && b.note.length) { notes.push(b.note); mark = '<sup class="sh-mark">' + notes.length + ')</sup>'; }
        let h = '<div class="sh-q"><p class="sh-stem"><b>' + b.n + '.</b>' + mark + ' ' + esc(b.stem) + '</p>';
        if (b.boogi.length) h += '<div class="sh-boogi"><span>보 기</span>' + b.boogi.map((l) => '<p>' + esc(l) + '</p>').join('') + '</div>';
        if (b.body.length) h += b.body.map((l) => '<p class="sh-body-line">' + esc(l) + '</p>').join('');
        if (b.choices.length) h += '<ol class="sh-choices">' + b.choices.map((c) => '<li>' + esc(c) + '</li>').join('') + '</ol>';
        if (b.space && !b.ans.length) h += '<div class="sh-space" style="height:' + (b.space * 1.9) + 'em"></div>';
        if (b.ans.length) h += '<div class="sh-ansbox">' + b.ans.map(ansHtml).join('') + '</div>';
        body.push(h + '</div>');
      } else if (b.k === 'anshead') {
        body.push('<h2 class="sh-sec sh-anshead"><span>' + esc(b.t) + '</span></h2>');
      } else if (b.k === 'quick') {
        const rows = [];
        for (let i = 0; i < b.cells.length; i += 5) rows.push(b.cells.slice(i, i + 5));
        body.push('<table class="sh-quick">' + rows.map((r) => '<tr>' + r.map((c) => '<td><b>' + c.n + '</b> ' + esc(c.a) + '</td>').join('') + '</tr>').join('') + '</table>');
      } else if (b.k === 'ansitem') {
        body.push('<div class="sh-q sh-ansitem"><p class="sh-stem"><b>' + b.n + '.</b></p><div class="sh-ansbox">' + b.lines.map(ansHtml).join('') + '</div></div>');
      }
    });
    out.push('<div class="sheet paper-' + paper + ' cols-' + cols + '" style="--accent:' + esc(design.accent || '#b4532a') + '">');
    // 미주: 한글처럼 문서 끝에 번호순으로 모은다
    if (notes.length) {
      body.push('<div class="sh-endnotes"><div class="sh-noteline"></div>' + notes.map((lines, i) =>
        '<div class="sh-note">' + lines.map((l, k) => (k === 0 ? ansHtml((i + 1) + ') ' + l) : ansHtml(l))).join('') + '</div>').join('') + '</div>');
    }
    out.push(head + '<div class="sh-body">' + body.join('') + '</div>' + foot + '</div>');
    return out.join('');
  }

  // HWPX용 문단 목록 (p: n 보통, c 가운데, i 들여쓰기, a 정답)
  function toHwp(blocks) {
    const out = [];
    const P = (p, runs) => out.push({ p, runs });
    const ansRuns = (l) => {
      const m = l.match(/^(\[[^\]]+\])\s*(.*)$/);
      return m ? [{ t: m[1] + ' ', s: 'rb' }, { t: m[2], s: 'r' }] : [{ t: l, s: 'r' }];
    };
    blocks.forEach((b) => {
      if (b.k === 'head') { P('c', [{ t: [b.academy || JK.BRAND, b.header].filter(Boolean).join('  ·  '), s: 'small' }]); P('n', [{ t: '' }]); }
      else if (b.k === 'foot') { P('n', [{ t: '' }]); P('c', [{ t: b.t, s: 'small' }]); }
      else if (b.k === 'passage') {
        b.paras.forEach((para) => {
          if (b.verse) { para.split('\n').forEach((l) => P('i', [{ t: l }])); P('n', [{ t: '' }]); }
          else P('n', [{ t: '  ' + para.replace(/\n/g, ' ') }]);
        });
        P('n', [{ t: '' }]);
      } else if (b.k === 'sec') { P('n', [{ t: '■ ' + b.t, s: 'sec' }, { t: b.code ? '   ' + b.code : '', s: 'small' }]); }
      else if (b.k === 'sum') {
        const a = b.a;
        if (a.topic) P('n', [{ t: '주제  ', s: 'b' }, { t: a.topic }]);
        a.blocks.forEach((x) => {
          P('n', [{ t: '[' + x.label + '] ' + x.title, s: 'b' }]);
          x.points.forEach((p) => P('i', [{ t: '· ' + p }]));
          if (x.summary) P('i', [{ t: '요약  ', s: 'b' }, { t: x.summary }]);
          if (x.easy) P('i', [{ t: '쉽게  ', s: 'b' }, { t: x.easy }]);
        });
        if (a.examPoints.length) { P('n', [{ t: '출제 포인트', s: 'b' }]); a.examPoints.forEach((p) => P('i', [{ t: '· ' + p }])); }
        P('n', [{ t: '' }]);
      } else if (b.k === 'q') {
        const head = [{ t: b.n + '.', s: 'b' }];
        if (b.note && b.note.length) head.push({ note: b.note.map(ansRuns) });
        P('n', head.concat([{ t: ' ' + b.stem }]));
        if (b.boogi.length) { P('i', [{ t: '< 보 기 >', s: 'b' }]); b.boogi.forEach((l) => P('i', [{ t: l }])); }
        b.body.forEach((l) => P('i', [{ t: l }]));
        b.choices.forEach((c) => P('i', [{ t: c }]));
        if (b.space && !b.ans.length) for (let i = 0; i < b.space; i++) P('n', [{ t: '' }]);
        b.ans.forEach((l) => P('a', ansRuns(l)));
        P('n', [{ t: '' }]);
      } else if (b.k === 'anshead') { P('n', [{ t: '■ ' + b.t, s: 'sec' }]); }
      else if (b.k === 'quick') {
        for (let i = 0; i < b.cells.length; i += 5) P('n', [{ t: b.cells.slice(i, i + 5).map((c) => c.n + ') ' + c.a).join('     '), s: 'b' }]);
        P('n', [{ t: '' }]);
      } else if (b.k === 'ansitem') {
        P('n', [{ t: b.n + '.', s: 'b' }]);
        b.lines.forEach((l) => P('a', ansRuns(l)));
      }
    });
    return out;
  }

  JK.sheet = { layout, toHtml, toHwp, answerShort, answerLines, esc };
})();
