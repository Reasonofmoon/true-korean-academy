// Vercel 함수: GET /api/health (vercel.json 에서 /health 로도 연결)
'use strict';
const pkg = require('../package.json');

module.exports = (req, res) => {
  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify({ ok: true, name: '진국어연구소', version: pkg.version, host: 'vercel', storage: 'browser' }));
};
