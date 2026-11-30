// 진국어연구소 · 개발 서버 (의존성 없음)
// 실행: node server.js  ->  http://localhost:5180
'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
// 개발 중에는 lib 파일을 고치면 서버를 다시 켜지 않아도 반영되도록 매번 새로 읽는다
function freshHwpx() {
  for (const k of Object.keys(require.cache)) if (k.includes(path.sep + 'lib' + path.sep)) delete require.cache[k];
  return require('./lib/hwpx');
}

const ROOT = __dirname;
const PUB = path.join(ROOT, 'public');
const DATA = path.join(ROOT, 'data', 'projects');
const PORT = Number(process.env.PORT) || 5180;
const VERSION = require('./package.json').version;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
};

fs.mkdirSync(DATA, { recursive: true });

function send(res, status, body, headers) {
  const buf = Buffer.isBuffer(body) ? body : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body));
  res.writeHead(status, Object.assign({
    'Content-Type': typeof body === 'string' ? 'text/plain; charset=utf-8' : 'application/json; charset=utf-8',
    'Content-Length': buf.length,
    'Cache-Control': 'no-store',
  }, headers || {}));
  res.end(buf);
}

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) { reject(new Error('요청이 너무 큽니다.')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

const okId = (id) => /^[A-Za-z0-9_-]{6,48}$/.test(id);
const fileOf = (id) => path.join(DATA, id + '.json');

function listProjects() {
  const out = [];
  for (const f of fs.readdirSync(DATA)) {
    if (!f.endsWith('.json')) continue;
    try {
      const p = JSON.parse(fs.readFileSync(path.join(DATA, f), 'utf8'));
      out.push({
        id: p.id, kind: p.kind || 'exam', subject: p.subject, title: p.title || '(제목 없음)', genre: p.genre, updatedAt: p.updatedAt, createdAt: p.createdAt,
        sectionCount: (p.sections || []).length,
        itemCount: typeof p.itemCount === 'number' ? p.itemCount : (p.sections || []).reduce((n, s) => n + ((s.items || []).length || (s.analysis ? 1 : 0)), 0),
        chars: (p.passage || '').length,
      });
    } catch (e) { /* 손상된 파일은 건너뜀 */ }
  }
  out.sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
  return out;
}

// 파일이 바뀌면 브라우저를 새로 고침 (개발 편의)
const watchers = new Set();
try {
  let timer = null;
  fs.watch(PUB, { recursive: true }, () => {
    clearTimeout(timer);
    timer = setTimeout(() => { for (const r of watchers) r.write('data: reload\n\n'); }, 150);
  });
} catch (e) { /* 감시를 못 해도 서버는 동작 */ }

async function handleApi(req, res, url) {
  const parts = url.pathname.split('/').filter(Boolean); // api, ...
  if (url.pathname === '/api/projects' && req.method === 'GET') return send(res, 200, { projects: listProjects() });
  if (parts[1] === 'projects' && parts[2]) {
    const id = parts[2];
    if (!okId(id)) return send(res, 400, { error: '잘못된 문서 번호입니다.' });
    if (req.method === 'GET') {
      if (!fs.existsSync(fileOf(id))) return send(res, 404, { error: '문서를 찾을 수 없습니다.' });
      return send(res, 200, fs.readFileSync(fileOf(id)), { 'Content-Type': MIME['.json'] });
    }
    if (req.method === 'PUT') {
      const body = await readBody(req, 8 * 1024 * 1024);
      const p = JSON.parse(body.toString('utf8'));
      p.id = id;
      fs.writeFileSync(fileOf(id), JSON.stringify(p, null, 1));
      return send(res, 200, { ok: true });
    }
    if (req.method === 'DELETE') {
      if (fs.existsSync(fileOf(id))) fs.unlinkSync(fileOf(id));
      return send(res, 200, { ok: true });
    }
  }
  if (url.pathname === '/api/hwpx' && req.method === 'POST') {
    const body = await readBody(req, 8 * 1024 * 1024);
    const doc = JSON.parse(body.toString('utf8'));
    const buf = freshHwpx().buildHwpx(doc);
    return send(res, 200, buf, { 'Content-Type': 'application/hwp+zip' });
  }
  return send(res, 404, { error: '없는 주소입니다.' });
}

const handler = async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname === '/health') return send(res, 200, { ok: true, name: '진국어연구소', version: VERSION, host: 'local', storage: 'server' });
    if (url.pathname === '/__reload') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
      res.write('retry: 2000\n\n');
      watchers.add(res);
      req.on('close', () => watchers.delete(res));
      return;
    }
    if (url.pathname.startsWith('/api/')) return await handleApi(req, res, url);

    let rel = decodeURIComponent(url.pathname);
    if (rel === '/') rel = '/index.html';
    const file = path.normalize(path.join(PUB, rel));
    if (!file.startsWith(PUB + path.sep)) return send(res, 403, '접근할 수 없습니다.');
    if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) return send(res, 404, '파일이 없습니다.');
    return send(res, 200, fs.readFileSync(file), { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream' });
  } catch (e) {
    return send(res, 500, { error: e && e.message ? e.message : '서버 오류' });
  }
};

// 이 컴퓨터 안에서만 접속할 수 있게 IPv4(127.0.0.1)와 IPv6(::1) 두 주소에만 연다
const server = http.createServer(handler);
const server6 = http.createServer(handler);
server6.on('error', () => { /* IPv6 루프백이 없으면 IPv4만 사용 */ });
server6.listen(PORT, '::1');

server.listen(PORT, '127.0.0.1', () => {
  console.log('진국어연구소 개발 서버 v' + VERSION);
  console.log('주소: http://localhost:' + PORT);
  console.log('끝내려면 이 창에서 Ctrl+C 를 누르세요.');
});
server.on('error', (e) => {
  if (e.code === 'EADDRINUSE') console.error('포트 ' + PORT + ' 가 이미 사용 중입니다. 이미 실행 중인지 확인해 주세요.');
  else console.error(e.message);
  process.exit(1);
});
