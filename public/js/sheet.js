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

  // 시험지 스타일과 표지 (진국어연구소 고유 디자인)
  const STYLES = [
    { id: 'suneung', name: '수능 정석형', desc: '흑백 이중선과 교시·영역 머리' },
    { id: 'naesin', name: '내신 시험지형', desc: '반·번호·이름 칸과 서술형 답안 칸' },
    { id: 'note', name: '필기 학습지형', desc: '줄노트 바탕과 넓은 메모 여백' },
    { id: 'report', name: '분석 자료집형', desc: '짙은 머리띠와 분석 카드' },
    { id: 'saver', name: '잉크 절약형', desc: '면 색 없이 선만 쓰는 흑백' },
    { id: 'compact', name: '압축 문제집형', desc: '작은 글자와 좁은 여백' },
    { id: 'literary', name: '문학 감상형', desc: '부드러운 명조와 감상 여백' },
    { id: 'brand', name: '학원 브랜드형', desc: '강조색 머리띠와 학원명' },
    { id: 'answer', name: '해설 집중형', desc: '정답·해설을 카드로 강조' },
  ];
  const COVERS = [
    { id: 'none', name: '표지 없음' },
    { id: 'exam', name: '실전 모의고사 표지' },
    { id: 'brand', name: '학원 브랜드 표지' },
    { id: 'study', name: '학습 자료 표지' },
    { id: 'literary', name: '문학 감성 표지' },
  ];
  // 마크다운 표·일반 줄 섞인 글 -> [{table:[[...]]} | {line}]
  function mdParts(text) {
    const out = [];
    let tbl = null;
    String(text || '').split('\n').forEach((raw) => {
      const l = raw.trim();
      if (/^\|.*\|$/.test(l)) {
        if (/^\|[\s:|-]+\|$/.test(l)) return;
        const cells = l.slice(1, -1).split('|').map((c) => c.trim());
        if (!tbl) { tbl = { table: [] }; out.push(tbl); }
        tbl.table.push(cells);
      } else {
        tbl = null;
        if (l) out.push({ line: l });
      }
    });
    return out;
  }
  // <u>…</u> 표시가 있는 글 -> [{t, u:bool}]
  function uSegs(text) {
    const out = [];
    const re = /<u>([\s\S]*?)<\/u>/g;
    let last = 0, m;
    while ((m = re.exec(text))) {
      if (m.index > last) out.push({ t: text.slice(last, m.index) });
      out.push({ t: m[1], u: true });
      last = re.lastIndex;
    }
    if (last < text.length) out.push({ t: text.slice(last) });
    return out;
  }
  // 문단 글에 밑줄 표지를 넣어 조각으로 나눈다 -> [{t}|{t, mark, u:true}]
  function markParagraph(para, underlines) {
    let segs = [{ t: para }];
    (underlines || []).forEach((u) => {
      if (!u || !u.text) return;
      for (let i = 0; i < segs.length; i++) {
        const s = segs[i];
        if (s.u) continue;
        const at = s.t.indexOf(u.text);
        if (at < 0) continue;
        const parts = [];
        if (at > 0) parts.push({ t: s.t.slice(0, at) });
        parts.push({ t: u.text, mark: u.mark || '', u: true });
        if (at + u.text.length < s.t.length) parts.push({ t: s.t.slice(at + u.text.length) });
        segs.splice(i, 1, ...parts);
        u._placed = true;
        break;
      }
    });
    return segs;
  }
  function mdHtml(text) {
    return mdParts(text).map((p) => (p.table
      ? '<table class="sh-tbl">' + p.table.map((r, i) => '<tr>' + r.map((c) => (i === 0 ? '<th>' : '<td>') + uHtml(c) + (i === 0 ? '</th>' : '</td>')).join('') + '</tr>').join('') + '</table>'
      : '<p>' + uHtml(p.line) + '</p>')).join('');
  }
  function uHtml(text) { return uSegs(String(text || '')).map((s) => (s.u ? '<u>' + esc(s.t) + '</u>' : esc(s.t))).join(''); }
  function uRuns(text, base) { return uSegs(String(text || '')).map((s) => ({ t: s.t, s: s.u ? 'u' : base })); }

  // 배치 목록 만들기
  function layout(project, opts, design) {
    const o = Object.assign({ answers: 'below', endnote: true, quick: false, titles: true, passage: true }, opts || {});
    const useNote = !!o.endnote;
    const blocks = [];
    const verse = project.genre === 'POETRY';
    if (design.cover && design.cover !== 'none') {
      blocks.push({ k: 'cover', cover: design.cover, academy: design.academy || JK.BRAND, title: design.coverTitle || project.title || '제목 없는 문서', sub: design.coverSub || design.header || '', date: new Date().toLocaleDateString('ko-KR') });
    }
    blocks.push({ k: 'head', academy: design.academy || '', header: design.header || '', title: project.title || '제목 없는 문서', style: design.style || '' });
    if (o.passage && project.passage) {
      const underlines = [];
      (project.sections || []).forEach((s) => (s.underlines || []).forEach((u) => { if (u && u.text && !underlines.some((x) => x.text === u.text)) underlines.push({ mark: u.mark, text: u.text }); }));
      blocks.push({ k: 'passage', verse, underlines, paras: project.passage.replace(/\r/g, '').split(/\n\s*\n+/).map((p) => p.trim()).filter(Boolean) });
    }
    let n = 0;
    const tail = [];
    const quick = [];
    (project.sections || []).forEach((sec) => {
      if (o.titles) blocks.push({ k: 'sec', t: sec.title, code: sec.recipe });
      if (sec.analysis) blocks.push({ k: 'sum', a: sec.analysis });
      (sec.items || []).forEach((item) => {
        n++;
        const q = { k: 'q', n, stem: '', boogi: '', choices: [], body: [], ans: [] };
        if (item.material) q.material = item.material;
        if (item.type === 'mcq') { q.stem = item.stem; q.boogi = item.boogi || ''; q.choices = item.choices.map((c, i) => C[i] + ' ' + c.text); }
        else if (item.type === 'ox') { q.stem = item.statement + '  ( O / X )'; }
        else if (item.type === 'blank') { q.stem = item.question; if (item.modelAnswer) q.body = ['▷ ' + item.modelAnswer]; if (item.hint) q.body.push('힌트: ' + item.hint); }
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
    let head = '', foot = '', cover = '';
    const body = [];
    const notes = [];
    const ansHtml = (l) => {
      const m = l.match(/^(\[[^\]]+\])\s*(.*)$/);
      return '<p class="sh-ans">' + (m ? '<b>' + esc(m[1]) + '</b> ' + esc(m[2]) : esc(l)) + '</p>';
    };
    blocks.forEach((b) => {
      if (b.k === 'cover') {
        cover = '<section class="sh-cover cv-' + esc(b.cover) + '"><div class="cv-top">' + esc(b.academy) + '</div><div class="cv-mid"><p class="cv-sub">' + esc(b.sub) + '</p><h1>' + esc(b.title) + '</h1></div><div class="cv-bot">' + esc(b.date) + '</div></section>';
      } else if (b.k === 'head') {
        head = '<header class="sh-head"><div class="sh-meta"><span>' + esc(b.academy || JK.BRAND) + '</span><span>' + esc(b.header) + '</span></div><h1>' + esc(b.title) + '</h1>' +
          (b.style === 'naesin' ? '<div class="sh-idbox"><span>학년</span><i></i><span>반</span><i></i><span>번호</span><i></i><span>이름</span><i class="w"></i></div>' : '') + '</header>';
      } else if (b.k === 'foot') {
        foot = '<footer class="sh-foot">' + esc(b.t) + '</footer>';
      } else if (b.k === 'passage') {
        body.push('<div class="sh-passage' + (b.verse ? ' verse' : '') + '">' + b.paras.map((p) => '<p>' + markParagraph(p, b.underlines).map((s) => (s.u ? '<span class="sh-ul">' + (s.mark ? '<b>' + esc(s.mark) + '</b>' : '') + '<u>' + esc(s.t).replace(/\n/g, '<br>') + '</u></span>' : esc(s.t).replace(/\n/g, '<br>'))).join('') + '</p>').join('') + '</div>');
      } else if (b.k === 'sec') {
        body.push('<h2 class="sh-sec"><span>' + esc(b.t) + '</span><em>' + esc(b.code || '') + '</em></h2>');
      } else if (b.k === 'sum') {
        const a = b.a;
        let h = '<div class="sh-sum">';
        if (a.kind === 'vocab') {
          h += '<table class="sh-tbl sh-vocab"><tr><th>어휘</th><th>뜻</th><th>초성</th><th>예문</th></tr>' + a.entries.map((v) => '<tr><td><b>' + esc(v.word) + '</b>' + (v.hanja ? ' <small>' + esc(v.hanja) + '</small>' : '') + '</td><td>' + esc(v.meaning) + '</td><td>' + esc(v.initials) + '</td><td>' + esc(v.example) + '</td></tr>').join('') + '</table>';
          body.push(h + '</div>');
          return;
        }
        if (a.kind === 'keyread') {
          if (a.topic) h += '<p class="sh-topic"><b>주제</b> ' + esc(a.topic) + '</p>';
          if (a.flow) h += '<p class="sh-topic"><b>흐름</b> ' + esc(a.flow) + '</p>';
          a.blocks.forEach((x) => { h += '<div class="sh-blk"><h3>[' + esc(x.label) + '] ' + esc(x.question) + '</h3><p><b>KEY</b> ' + esc(x.answer) + '</p>' + (x.logic ? '<p><b>관계</b> ' + esc(x.logic) + '</p>' : '') + '</div>'; });
          if (a.examPoints.length) h += '<div class="sh-blk"><h3>출제 포인트</h3><ul>' + a.examPoints.map((p) => '<li>' + esc(p) + '</li>').join('') + '</ul></div>';
          body.push(h + '</div>');
          return;
        }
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
        if (b.material) h += '<div class="sh-material">' + mdHtml(b.material) + '</div>';
        if (b.boogi) h += '<div class="sh-boogi"><span>보 기</span>' + mdHtml(b.boogi) + '</div>';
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
    out.push('<div class="sheet paper-' + paper + ' cols-' + cols + ' st-' + esc(design.style || 'suneung') + '" style="--accent:' + esc(design.accent || '#b4532a') + ';--fs:' + (Number(design.fontScale) || 1) + '">');
    // 미주: 한글처럼 문서 끝에 번호순으로 모은다
    if (notes.length) {
      body.push('<div class="sh-endnotes"><div class="sh-noteline"></div>' + notes.map((lines, i) =>
        '<div class="sh-note">' + lines.map((l, k) => (k === 0 ? ansHtml((i + 1) + ') ' + l) : ansHtml(l))).join('') + '</div>').join('') + '</div>');
    }
    out.push(cover + head + '<div class="sh-body">' + body.join('') + '</div>' + foot + '</div>');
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
      if (b.k === 'cover') {
        for (let i = 0; i < 8; i++) P('n', [{ t: '' }]);
        P('c', [{ t: b.academy, s: 'sec' }]);
        P('c', [{ t: b.sub, s: 'small' }]);
        P('c', [{ t: '' }]);
        P('c', [{ t: b.title, s: 'title' }]);
        for (let i = 0; i < 6; i++) P('n', [{ t: '' }]);
        P('c', [{ t: b.date, s: 'small' }]);
        out.push({ p: 'n', runs: [{ t: '' }], pageBreak: true });
      } else if (b.k === 'head') {
        P('c', [{ t: [b.academy || JK.BRAND, b.header].filter(Boolean).join('  ·  '), s: 'small' }]);
        if (b.style === 'naesin') P('c', [{ t: '학년 (     )   반 (     )   번호 (     )   이름 (                )', s: 'b' }]);
        P('n', [{ t: '' }]);
      }
      else if (b.k === 'foot') { P('n', [{ t: '' }]); P('c', [{ t: b.t, s: 'small' }]); }
      else if (b.k === 'passage') {
        const segRuns = (text) => markParagraph(text, b.underlines).flatMap((s) => (s.u ? (s.mark ? [{ t: s.mark, s: 'b' }] : []).concat([{ t: s.t, s: 'u' }]) : [{ t: s.t }]));
        b.paras.forEach((para) => {
          if (b.verse) { para.split('\n').forEach((l) => P('i', segRuns(l))); P('n', [{ t: '' }]); }
          else P('n', [{ t: '  ' }].concat(segRuns(para.replace(/\n/g, ' '))));
        });
        P('n', [{ t: '' }]);
      } else if (b.k === 'sec') { P('n', [{ t: '■ ' + b.t, s: 'sec' }, { t: b.code ? '   ' + b.code : '', s: 'small' }]); }
      else if (b.k === 'sum') {
        const a = b.a;
        if (a.kind === 'vocab') {
          a.entries.forEach((v) => P('i', [{ t: v.word + (v.hanja ? '(' + v.hanja + ')' : ''), s: 'b' }, { t: '  ' + v.meaning + (v.initials ? '  [' + v.initials + ']' : '') + (v.example ? '  예) ' + v.example : '') }]));
          P('n', [{ t: '' }]);
          return;
        }
        if (a.kind === 'keyread') {
          if (a.topic) P('n', [{ t: '주제  ', s: 'b' }, { t: a.topic }]);
          if (a.flow) P('n', [{ t: '흐름  ', s: 'b' }, { t: a.flow }]);
          a.blocks.forEach((x) => { P('n', [{ t: '[' + x.label + '] ' + x.question, s: 'b' }]); P('i', [{ t: 'KEY  ', s: 'b' }, { t: x.answer }]); if (x.logic) P('i', [{ t: '관계  ', s: 'b' }, { t: x.logic }]); });
          if (a.examPoints.length) { P('n', [{ t: '출제 포인트', s: 'b' }]); a.examPoints.forEach((p) => P('i', [{ t: '· ' + p }])); }
          P('n', [{ t: '' }]);
          return;
        }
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
        const mdOut = (text) => mdParts(text).forEach((p) => { if (p.table) p.table.forEach((r, ri) => P('i', [{ t: r.join('  |  '), s: ri === 0 ? 'b' : undefined }])); else P('i', uRuns(p.line)); });
        if (b.material) { mdOut(b.material); P('n', [{ t: '' }]); }
        if (b.boogi) { P('i', [{ t: '< 보 기 >', s: 'b' }]); mdOut(b.boogi); }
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

  JK.sheet = { layout, toHtml, toHwp, answerShort, answerLines, esc, STYLES, COVERS, mdParts, mdHtml, uHtml, uRuns, markParagraph };
})();
