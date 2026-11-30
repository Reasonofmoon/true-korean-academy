# 진국어연구소 방(room) 개발 규약 v0.2

각 메뉴는 `public/js/rooms/<이름>.js` 한 파일에 들어간다. 공통 파일(app.js, core.js, ai.js, engine.js, sheet.js, prompts.js, data.js, styles.css, index.html, server.js, lib/*)은 방 작업에서 고치지 않는다. 공통 기능이 더 필요하면 방 파일 안에 만들고, 공통으로 옮길 내용은 보고서에 적는다.

## 1. 등록

```js
(function () {
  'use strict';
  const JK = window.JK;
  const { esc, $, toast } = JK.ui;
  JK.ui.addStyle('room-이름', `/* 이 방 전용 CSS. 클래스 앞에 방 접두어를 붙인다 (.an-, .ps-, .rv-, .ys-, .oc-, .mt-, .ocr-, .ea-) */`);
  JK.registerRoom({
    id: 'annotate',            // 영문 소문자
    name: '주석실',             // 메뉴 이름
    icon: '註',                // 한자 한 글자
    group: '자료',             // '출제' | '자료' | '분석' | '관리'
    order: 20,                 // 그룹 안 순서
    kinds: ['annotation'],     // 이 방이 여는 보관함 문서 종류
    render(main, ctx) { /* main.innerHTML 을 그리고 이벤트를 main 에 단다 */ },
    openDoc(doc, ctx) { /* 보관함에서 문서를 열 때. render 뒤에 호출된다 */ },
  });
})();
```

- 이벤트는 `main` 요소에 위임(addEventListener)으로 단다. render 가 다시 불리면 main.innerHTML 이 바뀌므로, 리스너를 매번 새로 달지 않도록 `main.dataset.room !== id` 일 때만 달고 표시를 남긴다. (또는 render 마다 새 하위 컨테이너를 만들어 거기에 단다 — 권장)
- 방 상태는 방 파일 안의 변수에 둔다. 화면 전환 후 돌아와도 상태가 남아 있게 한다.

## 2. ctx (render·openDoc 두 번째 인자)

- `ctx.settings` 설정 객체(ai, design, sheet). 읽기 위주. 바꾸면 `ctx.saveSettings()`.
- `ctx.go(view)` 다른 방으로 이동 (`'studio'`, `'library'`, 방 id).
- `ctx.sendToStudio({ title, passage, genre, subject, extra, twin })` 지문을 출제실 새 문서로 보낸다.

## 3. 공통 API

| 이름 | 쓰임 |
|---|---|
| `JK.ui.esc/$/$$/toast/openModal(html,{wide})/closeModal/download(name,blob)/safeName/uid(prefix)/sleep/progressHtml(list)/fileToBase64/readFileText(file,{mode})/addStyle(id,css)` | 화면 도구. `readFileText` 는 TXT·HWPX 는 바로, PDF·이미지는 AI OCR(`mode`: raw/passage/exam)로 `{text, via}` 반환 |
| `JK.store.save(doc)/load(id)/list()/remove(id)` | 보관함. 문서에는 반드시 `id, kind, title` 을 넣는다. `itemCount`(숫자)를 넣으면 보관함 카드에 표시된다 |
| `JK.autosaver(() => doc, (state) => …)` | `.touch()` 로 0.5초 뒤 저장, `.flush()` 즉시 저장 |
| `JK.ai.isOn()` | AI 사용 가능 여부(모의 AI 포함) |
| `JK.ai.generateJson({ system, user, attachments, temperature, maxTokens, meta })` | `{ data, provider, model, switched }`. JSON 읽기 실패 시 한 번 재요청, 공급자 자동 전환 |
| `JK.ai.generateText({...})` | `{ text, provider, model }` (JSON 아님) |
| `JK.ai.generateImage(prompt, meta)` | data URL (Gemini 이미지 모델 필요) |
| `JK.ocr.extract(file, { mode })` | `{ text, provider }` |
| `JK.exporter.print(html, { paper:'A4'|'B4', landscape, title })` | 인쇄·PDF 저장 |
| `JK.exporter.hwpx({ title, paper, cols:1|2, blocks }, filename)` | HWPX 내려받기 |
| `JK.exporter.json(obj, filename)` | JSON 내려받기 |
| `JK.engine.segment(text, genreId)` | `{ verse, paragraphs:[{label,text,sentences}], units:[{text,par,label,pos}] }` |
| `JK.engine.evidenceFound(quote, ...sources)` | 인용이 원문에 글자 그대로 있는지 |
| `JK.engine.similarity(a,b)` · `detectGenre(text)` · `keywords(text,n)` · `stats(text,genre)` · `CIRCLED` | |
| `JK.engine.normalize(type, raw)` · `validateProject(project)` · `levelOf(item)` · `summary(project)` | 출제실 문항 형식 정규화·검증 |
| `JK.sheet.layout(project, opts, design)` → `toHtml(blocks, design)` / `toHwp(blocks)` | 출제실 시험지 조판 재사용 (아래 4) |
| `JK.GENRES`, `JK.genre(id)`, `JK.DIFFS`, `JK.KIND_LABEL` | 기준 데이터 |

### AI 호출 규칙

- 모든 호출에 `meta: { purpose: '<방 id>', label: '<사람이 읽는 작업명>', mock: (req) => 견본JSON }` 을 넣는다. `mock` 은 개발용 모의 AI(설정 공급자 `mock`)일 때 돌려줄 견본이다. 견본은 실제 스키마를 그대로 따르고, 원문 일부를 써서 그럴듯하게 만든다.
- 프롬프트 문구는 진국어연구소에서 새로 쓴다. 국어공방 문구를 옮기지 않는다.
- 근거 인용(`evidence`)은 원문에서 글자 그대로 복사하게 하고, 받은 뒤 `JK.engine.evidenceFound` 로 대조해 표시한다.

## 4. 출제실 문항 형식 (재사용 권장)

섹션 `{ id, slot, type, title, recipe, engine:'ai'|'practice', model, warnings:[], items:[], analysis? }` 을 가진 가짜 프로젝트 `{ title, passage, genre, sections }` 를 만들면 `JK.engine.validateProject`, `JK.sheet.layout/toHtml/toHwp` 를 그대로 쓸 수 있다.

- mcq: `{ type:'mcq', stem, boogi, choices:[{text,isCorrect,analysis,quote}], answer(1~5), explanation, keyPoint, checks:[] }`
- ox: `{ type:'ox', statement, answer:'O'|'X', explanation, quote, checks:[] }`
- blank: `{ type:'blank', question, modelAnswer('(   )' 포함), blanks:[], quote, checks:[] }`
- short: `{ type:'short', question, condition, modelAnswer, rubric:[], quote, checks:[] }`
- dd: `{ type:'dd', stem, statements:[{text,isCorrect,analysis,quote}], explanation, checks:[] }`
- summary 섹션: `analysis: { topic, blocks:[{label,title,points:[],summary,easy}], examPoints:[] }`

`JK.engine.normalize(type, raw)` 에 AI 응답 원본을 넣으면 위 형식으로 바뀐다(raw 는 `{items:[...]}`).

## 5. 화면 CSS (styles.css 에 이미 있음)

`page-head`(h1+p, `.head-actions`), `card`(+h2, `.step`), `btn`(`primary`/`dark`/`ghost`/`sm`/`danger`), `chip`(`accent`/`ok`/`warn`/`fail`/`blue`/`violet`), `seg`(버튼 묶음, `.on`), `fld`(label), `hint`, `note`, `empty`, `row`, `cond-grid`(2열), `tabs`(button.on), `toolbar`, `sumbar`, `sec`/`sec-head`/`item`/`item-no`/`item-body`/`choices`/`expl`/`boogi`, `progress`(JK.ui.progressHtml), `sheet-wrap`>`sheet paper-A4 cols-2`(+`sh-head`,`sh-body`,`sh-passage`,`sh-sec`,`sh-q`,`sh-stem`,`sh-choices`,`sh-ans`,`sh-foot`), `tbl`, `lib-grid`. 색 변수: `--accent --ink --ink2 --mute --line --line2 --card --paper --ok --warn --fail --blue --violet` 와 각 `-soft`.

## 6. HWPX 블록

`blocks: [{ p:'n'|'c'|'i'|'a', runs:[{ t:'글', s:'b'|'r'|'rb'|'title'|'small'|'sec'|'u' } | { note:[[runs],[runs]] }], pageBreak?:true }]`
- p: n 보통, c 가운데, i 들여쓰기, a 정답(좁은 줄간격). s: b 굵게, r 빨강, rb 빨강 굵게, title 큰 제목, small 작은 회색, sec 갈색 소제목, u 밑줄.
- note: 그 자리에 한글 미주를 단다(미주 안에 미주 금지).

## 7. 검증 (방 작업자가 직접 한다)

1. `http://localhost:5180/` 에서 메뉴가 보이고 열리는지, 콘솔 오류 0인지 (`page.console.logs()`).
2. 설정 공급자를 모의 AI 로 바꾼 상태(`Object.assign(JK.getSettings().ai, { provider:'mock', model:'mock-1', models:['mock-1'] })`)에서 주요 흐름을 끝까지: 입력 → 생성 → 결과 화면 → 수정 → 저장 → 보관함에서 다시 열기 → 인쇄용 HTML(미리보기) → HWPX(`/api/hwpx` 200, 크기) → JSON.
3. AI 연결 안 됨 상태에서 안내 문구가 나오고 오류가 나지 않는지.
4. 시험 데이터는 끝나면 `JK.store.remove(id)` 로 지우고, 설정 공급자는 원래대로(`provider:'none'`) 되돌린다.
5. 이 컴퓨터의 한글(HWP 2020) 창은 사용자가 쓰고 있을 수 있으므로 건드리지 않는다.
