// 진국어연구소 · 공통 뼈대 (방 등록, 화면 도구, 저장소, 내보내기, 사용 기록)
// 각 메뉴(방)는 public/js/rooms/*.js 에서 JK.registerRoom(...) 으로 등록한다.
(function () {
  'use strict';
  const JK = (window.JK = window.JK || {});

  // ---------- 화면 도구 ----------
  const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  let toastTimer = null;
  function toast(msg) {
    const el = $('#toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 3400);
  }
  function openModal(html, opts) {
    const m = $('#modal');
    m.innerHTML = '<div class="modal-box' + (opts && opts.wide ? ' wide' : '') + '" role="dialog" aria-modal="true">' + html + '</div>';
    m.hidden = false;
    return m.firstChild;
  }
  function closeModal() { const m = $('#modal'); m.hidden = true; m.innerHTML = ''; }
  function download(name, blob) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  }
  const safeName = (s, fallback) => (String(s || '').replace(/[\\/:*?"<>|]/g, ' ').replace(/\s+/g, ' ').trim() || fallback || '진국어연구소');
  const uid = (p) => (p || 'd') + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  // 진행 표시 목록: [{id, name, state: wait|run|done|fail|skip, msg}]
  function progressHtml(list) {
    if (!list || !list.length) return '';
    const word = { wait: '대기', run: '만드는 중', done: '완료', fail: '실패', skip: '건너뜀' };
    return '<div class="progress">' + list.map((g) => '<div class="pg ' + g.state + '">' + (g.state === 'run' ? '<i class="spin"></i>' : '') +
      '<b>' + esc(g.name) + '</b><span>' + esc(g.msg || word[g.state] || '') + '</span></div>').join('') + '</div>';
  }

  // ---------- 파일 읽기 ----------
  function fileToBase64(file) {
    return new Promise((resolve, reject) => {
      const fr = new FileReader();
      fr.onload = () => resolve(String(fr.result).split(',')[1] || '');
      fr.onerror = () => reject(fr.error || new Error('파일을 읽지 못했습니다.'));
      fr.readAsDataURL(file);
    });
  }
  async function readHwpxText(ab) {
    const dv = new DataView(ab), u8 = new Uint8Array(ab), td = new TextDecoder();
    let e = -1;
    for (let i = u8.length - 22; i >= 0; i--) if (dv.getUint32(i, true) === 0x06054b50) { e = i; break; }
    if (e < 0) throw new Error('HWPX 파일 구조를 읽지 못했습니다.');
    const n = dv.getUint16(e + 10, true);
    let p = dv.getUint32(e + 16, true);
    const secs = [];
    for (let i = 0; i < n; i++) {
      const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), el = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true);
      const name = td.decode(u8.subarray(p + 46, p + 46 + nl));
      if (/^Contents\/section\d+\.xml$/.test(name)) {
        const start = off + 30 + dv.getUint16(off + 26, true) + dv.getUint16(off + 28, true);
        const raw = u8.subarray(start, start + csize);
        const data = method === 0 ? raw : new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
        secs.push({ name, xml: td.decode(data) });
      }
      p += 46 + nl + el + cl;
    }
    secs.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    const out = [];
    for (const s of secs) {
      const doc = new DOMParser().parseFromString(s.xml, 'application/xml');
      for (const para of Array.from(doc.getElementsByTagNameNS('*', 'p'))) {
        // 미주·각주 안의 문단은 본문에서 뺀다
        let anc = para.parentNode, inNote = false;
        while (anc && anc.nodeType === 1) { if (anc.localName === 'endNote' || anc.localName === 'footNote') { inNote = true; break; } anc = anc.parentNode; }
        if (inNote) continue;
        const ts = Array.from(para.getElementsByTagNameNS('*', 't')).filter((t) => { let x = t.parentNode; while (x && x.localName !== 'p') x = x.parentNode; return x === para; });
        out.push(ts.map((t) => t.textContent).join(''));
      }
    }
    return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  }
  // 파일 -> 글자. TXT/HWPX 는 바로 읽고, PDF/이미지는 AI OCR(설정에 AI 연결 필요).
  async function readFileText(file, opts) {
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    const ab = await file.arrayBuffer();
    if (ext === 'hwpx') return { text: await readHwpxText(ab), via: 'hwpx' };
    if (ext === 'txt' || ext === 'md') {
      let t;
      try { t = new TextDecoder('utf-8', { fatal: true }).decode(ab); } catch (e) { t = new TextDecoder('euc-kr').decode(ab); }
      return { text: t.replace(/^\ufeff/, '').trim(), via: 'txt' };
    }
    if (ext === 'hwp') throw new Error('HWP(옛 한글 형식)는 한글에서 HWPX나 PDF로 저장한 뒤 넣어 주세요.');
    if (['pdf', 'png', 'jpg', 'jpeg', 'webp'].includes(ext)) {
      if (!JK.ocr) throw new Error('OCR 기능을 불러오지 못했습니다.');
      const r = await JK.ocr.extract(file, opts || {});
      return { text: r.text, via: 'ocr:' + r.provider };
    }
    throw new Error('지원하지 않는 파일입니다: .' + ext);
  }

  // ---------- 저장소 (개발 서버 폴더 또는 이 브라우저) ----------
  const Store = {
    mode: 'browser',
    async detect() {
      try {
        const r = await fetch('/api/projects', { cache: 'no-store' });
        const j = r.ok ? await r.json() : null;
        this.mode = j && Array.isArray(j.projects) ? 'server' : 'browser';
      } catch (e) { this.mode = 'browser'; }
      return this.mode;
    },
    summary(p) {
      return {
        id: p.id, kind: p.kind || 'exam', title: p.title || '(제목 없음)', genre: p.genre, subject: p.subject,
        updatedAt: p.updatedAt, createdAt: p.createdAt,
        sectionCount: (p.sections || []).length,
        itemCount: typeof p.itemCount === 'number' ? p.itemCount : (p.sections || []).reduce((n, s) => n + ((s.items || []).length || (s.analysis ? 1 : 0)), 0),
        chars: (p.passage || '').length,
      };
    },
    localList() {
      const out = [];
      try {
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (!k || k.indexOf('jk.proj.') !== 0) continue;
          try { out.push(this.summary(JSON.parse(localStorage.getItem(k)))); } catch (e) { /* 손상된 항목 */ }
        }
      } catch (e) { /* 저장소 사용 불가 */ }
      return out.sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
    },
    async list() {
      if (this.mode === 'server') {
        try { const r = await fetch('/api/projects'); return ((await r.json()).projects || []).map((d) => Object.assign({ kind: 'exam' }, d)); } catch (e) { return []; }
      }
      return this.localList();
    },
    async save(p) {
      p.updatedAt = new Date().toISOString();
      if (!p.createdAt) p.createdAt = p.updatedAt;
      if (this.mode === 'server') {
        const r = await fetch('/api/projects/' + p.id, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(p) });
        if (!r.ok) throw new Error('save');
        return '저장됨';
      }
      localStorage.setItem('jk.proj.' + p.id, JSON.stringify(p));
      return '이 브라우저에 저장됨';
    },
    async load(id) {
      if (this.mode === 'server') {
        try { const r = await fetch('/api/projects/' + id); if (r.ok) return await r.json(); } catch (e) { /* 아래 보관분 확인 */ }
      }
      try { const raw = localStorage.getItem('jk.proj.' + id); if (raw) return JSON.parse(raw); } catch (e) { /* 무시 */ }
      return null;
    },
    async remove(id) {
      if (this.mode === 'server') { try { await fetch('/api/projects/' + id, { method: 'DELETE' }); } catch (e) { /* 무시 */ } }
      try { localStorage.removeItem('jk.proj.' + id); } catch (e) { /* 무시 */ }
    },
  };
  // 저장을 0.5초 모아서 한다
  function autosaver(getDoc, onState) {
    let t = null;
    const flush = async () => {
      clearTimeout(t);
      const d = getDoc();
      if (!d) return;
      try { onState && onState(await Store.save(d)); } catch (e) {
        try { localStorage.setItem('jk.proj.' + d.id, JSON.stringify(d)); onState && onState('서버 저장 실패 · 이 브라우저에 보관'); }
        catch (e2) { onState && onState('저장 실패'); }
      }
    };
    return { touch() { onState && onState('저장 중…'); clearTimeout(t); t = setTimeout(flush, 500); }, flush };
  }

  // ---------- 사용 기록 (AI 호출별 토큰) ----------
  const Usage = {
    key: 'jk.usage.v1',
    all() { try { return JSON.parse(localStorage.getItem(this.key) || '[]'); } catch (e) { return []; } },
    add(rec) {
      try {
        const a = this.all();
        a.unshift(Object.assign({ at: new Date().toISOString() }, rec));
        localStorage.setItem(this.key, JSON.stringify(a.slice(0, 500)));
      } catch (e) { /* 저장소 가득 참 */ }
    },
    clear() { try { localStorage.removeItem(this.key); } catch (e) { /* 무시 */ } },
  };

  // ---------- 내보내기 ----------
  const Exporter = {
    // html: <div class="sheet ..."> 같은 인쇄용 마크업
    print(html, opts) {
      const o = Object.assign({ paper: 'A4', landscape: false, title: '진국어연구소' }, opts || {});
      const size = o.paper === 'B4' ? '257mm 364mm' : 'A4';
      $('#pageStyle').textContent = '@page { size: ' + size + (o.landscape ? ' landscape' : '') + '; margin: ' + (o.margin || '11mm 10mm') + '; }';
      $('#printRoot').innerHTML = html;
      const prev = document.title;
      document.title = safeName(o.title);
      window.print();
      setTimeout(() => { document.title = prev; }, 600);
    },
    // doc: { title, paper, cols, blocks:[{p, runs:[{t,s}|{note:[[runs]]}], pageBreak}] }
    async hwpx(doc, filename) {
      const r = await fetch('/api/hwpx', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(doc) });
      if (!r.ok) { const j = await r.json().catch(() => ({})); throw new Error(j.error || 'HWPX를 만들지 못했습니다.'); }
      download(safeName(filename || doc.title) + '.hwpx', await r.blob());
    },
    json(obj, filename) {
      download(safeName(filename) + '.json', new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' }));
    },
    // 단순 문단 목록(제목 + 줄들) -> HWPX 블록
    linesToBlocks(lines) {
      return lines.map((l) => (typeof l === 'string' ? { p: 'n', runs: [{ t: l }] } : l));
    },
  };

  // ---------- 방(메뉴) 등록 ----------
  // room: { id, name, icon(한 글자), group('출제'|'자료'|'분석'|'관리'), order, kinds:[문서 kind], render(main, ctx), openDoc(doc) }
  JK.rooms = JK.rooms || {};
  JK.roomOrder = JK.roomOrder || [];
  JK.registerRoom = function (room) {
    if (!room || !room.id) return;
    JK.rooms[room.id] = room;
    if (!JK.roomOrder.includes(room.id)) JK.roomOrder.push(room.id);
  };
  JK.roomForKind = function (kind) {
    return Object.values(JK.rooms).find((r) => (r.kinds || []).includes(kind));
  };
  JK.KIND_LABEL = {
    exam: '문항', annotation: '주석 교재', passage: '지문 제작', review: '기출 변형', analysis: '시험지 분석',
    yaksul: '약술형', oneclick: '원클릭 교재', material: '디자인 자료', ocr: 'OCR', batch: '연속 출제', comic: '요약 그림',
  };

  // 방마다 자기 CSS 를 한 번만 넣는다
  function addStyle(id, css) {
    if (document.getElementById('st-' + id)) return;
    const s = document.createElement('style');
    s.id = 'st-' + id;
    s.textContent = css;
    document.head.appendChild(s);
  }

  JK.ui = { addStyle, esc, $, $, toast, openModal, closeModal, download, safeName, uid, sleep, progressHtml, fileToBase64, readHwpxText, readFileText };
  JK.store = Store;
  JK.autosaver = autosaver;
  JK.usage = Usage;
  JK.exporter = Exporter;
})();
