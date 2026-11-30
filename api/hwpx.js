// Vercel 함수: POST /api/hwpx  (문단 목록 JSON -> HWPX 파일)
'use strict';
const { buildHwpx } = require('../lib/hwpx');

function readRaw(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > 4 * 1024 * 1024) { reject(new Error('요청이 너무 큽니다.')); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') {
    res.statusCode = 405;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: 'POST 요청만 받습니다.' }));
    return;
  }
  try {
    let doc = req.body;
    if (doc == null) doc = await readRaw(req);
    if (Buffer.isBuffer(doc)) doc = doc.toString('utf8');
    if (typeof doc === 'string') doc = JSON.parse(doc);
    const buf = buildHwpx(doc);
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/hwp+zip');
    res.setHeader('Cache-Control', 'no-store');
    res.end(buf);
  } catch (e) {
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: e && e.message ? e.message : 'HWPX를 만들지 못했습니다.' }));
  }
};
