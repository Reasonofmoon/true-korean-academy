// 진국어연구소 · HWPX 조립기 (베타)
// 방식: 빈 HWPX 뼈대(templates/Skeleton.hwpx)의 header.xml 에 글자·문단 모양을 덧붙이고
//       section0.xml 본문만 새로 써서 다시 묶는다.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { readZip, writeZip } = require('./zip');

const TEMPLATE = path.join(__dirname, '..', 'templates', 'Skeleton.hwpx');

// 글자 모양 (id 7~): 뼈대의 0번을 복제해 만든다
const CHAR_STYLES = [
  { key: 'b', height: 1000, bold: true },
  { key: 'r', height: 950, color: '#C00000' },
  { key: 'rb', height: 950, color: '#C00000', bold: true },
  { key: 'title', height: 1600, bold: true },
  { key: 'small', height: 900, color: '#555555' },
  { key: 'sec', height: 1100, bold: true, color: '#7A3A12' },
  { key: 'u', height: 1000, underline: true },
];
const CHAR_BASE_ID = 7;
// 문단 모양 (id 20~)
const PARA = { n: 0, c: 20, i: 21, a: 22 };

const PAPER = {
  A4: { w: 59528, h: 84186 },
  B4: { w: 72852, h: 103180 },
};

function esc(s) {
  return String(s == null ? '' : s)
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
    .replace(/\t/g, '    ')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function patchHeader(header) {
  const baseChar = header.match(/<hh:charPr id="0"[\s\S]*?<\/hh:charPr>/);
  const baseCount = header.match(/<hh:charProperties itemCnt="(\d+)">/);
  if (!baseChar || !baseCount || Number(baseCount[1]) !== CHAR_BASE_ID) {
    throw new Error('HWPX 뼈대의 글자 모양 구성이 예상과 다릅니다.');
  }
  const chars = CHAR_STYLES.map((st, idx) => {
    let s = baseChar[0].replace('id="0"', 'id="' + (CHAR_BASE_ID + idx) + '"');
    s = s.replace(/height="\d+"/, 'height="' + st.height + '"');
    if (st.color) s = s.replace(/textColor="#[0-9A-Fa-f]{6}"/, 'textColor="' + st.color + '"');
    if (st.bold) s = s.replace('<hh:underline', '<hh:bold/><hh:underline');
    if (st.underline) s = s.replace('<hh:underline type="NONE"', '<hh:underline type="BOTTOM"');
    return s;
  }).join('');
  header = header
    .replace(baseCount[0], '<hh:charProperties itemCnt="' + (CHAR_BASE_ID + CHAR_STYLES.length) + '">')
    .replace('</hh:charProperties>', chars + '</hh:charProperties>');

  const basePara = header.match(/<hh:paraPr id="0"[\s\S]*?<\/hh:paraPr>/);
  const paraCount = header.match(/<hh:paraProperties itemCnt="(\d+)">/);
  if (!basePara || !paraCount || Number(paraCount[1]) !== 20) {
    throw new Error('HWPX 뼈대의 문단 모양 구성이 예상과 다릅니다.');
  }
  const center = basePara[0].replace('id="0"', 'id="20"').replace('horizontal="JUSTIFY"', 'horizontal="CENTER"');
  const indent = basePara[0].replace('id="0"', 'id="21"').replace(/<hc:left value="0"/g, '<hc:left value="700"');
  const answer = basePara[0].replace('id="0"', 'id="22"')
    .replace(/<hh:lineSpacing type="PERCENT" value="160"/g, '<hh:lineSpacing type="PERCENT" value="140"')
    .replace(/<hc:left value="0"/g, '<hc:left value="400"');
  header = header
    .replace(paraCount[0], '<hh:paraProperties itemCnt="23">')
    .replace('</hh:paraProperties>', center + indent + answer + '</hh:paraProperties>');
  return header;
}

// 문단 id와 미주 번호는 문서마다 새로 셈다
let ctx = { pid: 0, note: 0, inst: 0 };
const charId = (key) => {
  const idx = CHAR_STYLES.findIndex((s) => s.key === key);
  return idx >= 0 ? CHAR_BASE_ID + idx : 0;
};

// 미주: 본문 문단 안의 run 에 <hp:ctrl><hp:endNote> 를 넣고, 미주 내용은 subList 안의 문단으로 넣는다.
// 미주 안에 다시 미주를 넣지 않는다(한글이 열지 못함).
function endNoteXml(paras) {
  ctx.note += 1;
  ctx.inst += 1;
  const num = ctx.note;
  const inner = paras.map((runs, i) => {
    let body = runs.map((r) => {
      const t = esc(r.t);
      return '<hp:run charPrIDRef="' + charId(r.s) + '">' + (t ? '<hp:t>' + t + '</hp:t>' : '<hp:t/>') + '</hp:run>';
    }).join('');
    if (i === 0) {
      body = '<hp:run charPrIDRef="' + charId('rb') + '"><hp:ctrl><hp:autoNum num="' + num + '" numType="ENDNOTE">' +
        '<hp:autoNumFormat type="DIGIT" userChar="" prefixChar="" suffixChar=")" supscript="0"/></hp:autoNum></hp:ctrl><hp:t> </hp:t></hp:run>' + body;
    }
    ctx.pid += 1;
    return '<hp:p id="' + ctx.pid + '" paraPrIDRef="10" styleIDRef="16" pageBreak="0" columnBreak="0" merged="0">' + body + '</hp:p>';
  }).join('');
  return '<hp:ctrl><hp:endNote number="' + num + '" suffixChar="41" instId="' + (1900000000 + ctx.inst) + '">' +
    '<hp:subList id="" textDirection="HORIZONTAL" lineWrap="BREAK" vertAlign="TOP" linkListIDRef="0" linkListNextIDRef="0" textWidth="0" textHeight="0" hasTextRef="0" hasNumRef="0">' +
    inner + '</hp:subList></hp:endNote></hp:ctrl>';
}

function runXml(run) {
  if (run.note) {
    const paras = run.note.filter((p) => Array.isArray(p) && p.length);
    if (!paras.length) return '';
    return '<hp:run charPrIDRef="0">' + endNoteXml(paras) + '</hp:run>';
  }
  const text = esc(run.t);
  return '<hp:run charPrIDRef="' + charId(run.s) + '">' + (text ? '<hp:t>' + text + '</hp:t>' : '<hp:t/>') + '</hp:run>';
}

function paraXml(block) {
  const para = PARA[block.p] != null ? PARA[block.p] : 0;
  const runs = (block.runs && block.runs.length ? block.runs : [{ t: '' }]).map(runXml).join('');
  ctx.pid += 1;
  return '<hp:p id="' + ctx.pid + '" paraPrIDRef="' + para + '" styleIDRef="0" pageBreak="' + (block.pageBreak ? 1 : 0) +
    '" columnBreak="0" merged="0">' + runs + '</hp:p>';
}

function patchSection(section, doc) {
  const paper = PAPER[doc.paper] || PAPER.A4;
  const cols = doc.cols === 1 ? 1 : 2;
  const firstEnd = section.indexOf('</hp:p>');
  if (firstEnd < 0) throw new Error('HWPX 뼈대의 본문 구성이 예상과 다릅니다.');
  let first = section.slice(0, firstEnd + 7);
  const tail = section.slice(firstEnd + 7); // </hs:sec>
  first = first
    .replace('<hp:p id="0" paraPrIDRef="0"', '<hp:p id="0" paraPrIDRef="' + PARA.c + '"')
    .replace(/<hp:linesegarray>[\s\S]*?<\/hp:linesegarray>/, '')
    .replace(/colCount="\d+" sameSz="1" sameGap="\d+"/, 'colCount="' + cols + '" sameSz="1" sameGap="' + (cols === 2 ? 2268 : 0) + '"')
    .replace(/<hp:pagePr landscape="WIDELY" width="\d+" height="\d+"/, '<hp:pagePr landscape="WIDELY" width="' + paper.w + '" height="' + paper.h + '"')
    .replace(/<hp:margin header="\d+" footer="\d+" gutter="0" left="\d+" right="\d+" top="\d+" bottom="\d+"\/>/,
      '<hp:margin header="2835" footer="2835" gutter="0" left="4252" right="4252" top="4252" bottom="4252"/>')
    .replace('<hp:run charPrIDRef="0"><hp:t/></hp:run>', doc.noTitle ? '<hp:run charPrIDRef="0"><hp:t/></hp:run>' : runXml({ t: doc.title || '진국어연구소 문항', s: 'title' }));
  const body = (doc.blocks || []).map(paraXml).join('');
  return first + body + tail;
}

function buildHwpx(doc) {
  if (!doc || !Array.isArray(doc.blocks)) throw new Error('문서 내용이 없습니다.');
  if (doc.blocks.length > 6000) throw new Error('문단 수가 너무 많습니다.');
  ctx = { pid: 0, note: 0, inst: 0 };
  const entries = readZip(fs.readFileSync(TEMPLATE));
  const plain = [doc.title || ''].concat(doc.blocks.map((b) => (b.runs || []).map((r) => r.t || '').join(''))).join('\r\n');
  const out = entries.map((e) => {
    if (e.name === 'Contents/header.xml') return { name: e.name, data: patchHeader(e.data.toString('utf8')) };
    if (e.name === 'Contents/section0.xml') return { name: e.name, data: patchSection(e.data.toString('utf8'), doc) };
    if (e.name === 'Preview/PrvText.txt') return { name: e.name, data: Buffer.from(plain.slice(0, 1000), 'utf8') };
    return { name: e.name, data: e.data };
  }).filter((e) => e.name !== 'Preview/PrvImage.png');
  // 미리보기 그림을 뺐으므로 목록 파일에서도 지운다
  for (const e of out) {
    if (e.name === 'Contents/content.hpf' || e.name === 'META-INF/manifest.xml') {
      const s = Buffer.isBuffer(e.data) ? e.data.toString('utf8') : e.data;
      e.data = s.replace(/<opf:item [^>]*PrvImage\.png[^>]*\/>/g, '');
    }
  }
  out.sort((a, b) => (a.name === 'mimetype' ? -1 : b.name === 'mimetype' ? 1 : 0));
  return writeZip(out);
}

module.exports = { buildHwpx };
