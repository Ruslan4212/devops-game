import { readFile, writeFile } from "node:fs/promises";

const file = new URL("../next/index.html", import.meta.url);
let html = await readFile(file, "utf8");
const replacements = [
  [
    "const cp={today:Zu,daily:Wu,map:Qu,lessons:ep,terminal:tp,review:np,errors:sp,interview:ip,career:rp,progress:ap,settings:op};function lp(e,t,n){cp[e](t,n)}",
    'const cp={today:Zu,daily:Wu,map:Qu,lessons:ep,terminal:tp,review:np,errors:sp,interview:ip,career:rp,progress:ap,settings:op,projects:e=>window.TOAProjects?.mount(e)};function lp(e,t,n){cp[e](t,n)}',
  ],
  [
    'const Ju=["today","daily","map","lessons","terminal","review","errors","interview","career","progress","settings","lesson"],zc=',
    'const Ju=["today","daily","map","lessons","terminal","review","errors","interview","career","progress","settings","lesson","projects"],zc=',
  ],
  [
    'const Zp={today:"calendar",daily:"bolt",map:"map",lessons:"book",terminal:"terminal",review:"repeat",errors:"bug",interview:"chat",career:"briefcase",progress:"progress",settings:"settings",glossary:"keyboard",rating:"trophy"};function Qp()',
    'const Zp={today:"calendar",daily:"bolt",map:"map",lessons:"book",terminal:"terminal",review:"repeat",errors:"bug",interview:"chat",career:"briefcase",progress:"progress",settings:"settings",glossary:"keyboard",rating:"trophy",projects:"briefcase"};function Qp()',
  ],
  [
    'function tp(e,t){e.innerHTML=St("Терминал-тренажёр","Свободная песочница: пробуй любые команды, ничего не сломаешь. Задания урока здесь не проверяются.")',
    'function tp(e,t){const p=localStorage.getItem("toa_active_project_v1");e.innerHTML=St(p?"Рабочая среда проекта":"Терминал-тренажёр",p?"Команды выполняются в отдельном рабочем каталоге проекта. Результат каждого шага проверяется автоматически.":"Свободная песочница: пробуй любые команды, ничего не сломаешь. Задания урока здесь не проверяются.")',
  ],
  [
    'Xc(t,i.edit,(r,o)=>{ri(t,r,o),Pe("файл сохранён: "+r,"dim")});return',
    'Xc(t,i.edit,(r,o)=>{ri(t,r,o),Pe("файл сохранён: "+r,"dim"),window.TOAProjectApp?.persistAfterCommand?.(t,"edit "+r)});return',
  ],
  [
    'return["Курс «Terminal Ops Academy» пройден полностью.",',
    'return["Сводка учебного прогресса в симуляторе.","Не является профессиональной квалификацией или подтверждением опыта в production.",',
  ],
  ['i.fillText("СЕРТИФИКАТ О ПРОХОЖДЕНИИ КУРСА",1110,96)', 'i.fillText("СВОДКА УЧЕБНОГО ПРОГРЕССА",1110,96)'],
  ['i.fillText("MIDDLE DEVOPS",90,232)', 'i.fillText("DEVOPS PRACTICE",90,232)'],
  ['o.download="terminal-ops-academy-middle-devops.png"', 'o.download="terminal-ops-academy-devops-practice.png"'],
];

for (const [before, after] of replacements) {
  const count = html.split(before).length - 1;
  if (count === 0 && html.includes(after)) continue;
  if (count !== 1) throw new Error(`Expected one bundle anchor; found ${count}: ${before.slice(0, 80)}`);
  html = html.replace(before, after);
}

const simulatedCapstoneLabel = "Капстоун на реальном сервере";
if (!html.includes("Итоговый проект в симуляторе")) {
  const count = html.split(simulatedCapstoneLabel).length - 1;
  if (count < 1) throw new Error("Expected at least one capstone label to clarify the simulator environment");
  html = html.replaceAll(simulatedCapstoneLabel, "Итоговый проект в симуляторе");
}

const hookVariants = [
  's.out&&Pe(s.out,s.err?"err":null),$s(t)}function cf(e)',
  's.out&&Pe(s.out,s.err?"err":null),$s(t),window.TOAProjectApp?.persistAfterCommand?.(t,e)}function cf(e)',
  's.out&&Pe(s.out,s.err?"err":null),$s(t),window.TOAProjectApp?.persistAfterCommand?.(t,e,s)}function cf(e)',
];
const finalHook = hookVariants[2];
if (!html.includes(finalHook)) {
  const matches = hookVariants.slice(0, 2).filter((variant) => html.includes(variant));
  if (matches.length !== 1) throw new Error(`Expected one terminal persistence hook; found ${matches.length}`);
  html = html.replace(matches[0], finalHook);
}

const apiStart = 'function cf(e){_s===null&&(_s=B("#out").innerHTML,$i(),Pe("Песочница: пробуй что угодно. help в уроке подскажет служебные команды; clear — очистить экран.","dim")),$s(In.world??(In.world=Zr())),Gc(e),Ue(!1),B("#cmd").focus()}';
const apiEnd = 'function lf(e)';
const apiVariants = [
  `${apiStart}${apiEnd}`,
  `${apiStart}window.TOAProjectApp={newWorld:Zr,mkdir:he,write:W,getWorld:()=>In.world??(In.world=Zr()),setWorld:e=>{In.world=e;if(document.body.dataset.route==="terminal"&&document.querySelector("#out")){$i();$s(e)}},refresh:e=>$s(e)};${apiEnd}`,
  `${apiStart}window.TOAProjectApp={newWorld:Zr,mkdir:he,write:W,getWorld:()=>In.world??(In.world=Zr()),setWorld:e=>{In.world=e;if(document.body.dataset.route==="terminal"&&document.querySelector("#out")){$i();$s(e)}},refresh:e=>$s(e),persistAfterCommand:(e,t)=>window.TOAProjects?.persistAfterCommand(e,t)};${apiEnd}`,
];
const finalApi = `${apiStart}window.TOAProjectApp={newWorld:Zr,mkdir:he,write:W,getWorld:()=>In.world??(In.world=Zr()),setWorld:e=>{In.world=e;if(document.body.dataset.route==="terminal"&&document.querySelector("#out")){$i();$s(e)}},refresh:e=>$s(e),persistAfterCommand:(e,t,r)=>window.TOAProjects?.persistAfterCommand(e,t,r)};${apiEnd}`;
if (!html.includes(finalApi)) {
  const matches = apiVariants.filter((variant) => html.includes(variant));
  if (matches.length !== 1) throw new Error(`Expected one terminal API anchor; found ${matches.length}`);
  html = html.replace(matches[0], finalApi);
}

// Ошибки уроков ведутся отдельным модулем, но состояние повторения остаётся
// источником истины движка. Хук стоит в единственной retry-ветке applyResult:
// служебные команды сюда не попадают, а async-проверка наставника не удваивает
// попытку — она вызывает applyResult только после фактического отказа.
const retryHook = 'function Rs(e){e.status==="advance"?(e.printOut&&Pe(e.printOut,e.printTone??null),wa()):(Pe(e.feedback,"warn"),Q&&Jc(Q,{kind:"failed",reason:e.feedback}),pn(),B("#cmd").focus())}';
const finalRetryHook = 'function Rs(e){e.status==="advance"?(e.printOut&&Pe(e.printOut,e.printTone??null),wa()):(Pe(e.feedback,"warn"),Q&&Jc(Q,{kind:"failed",reason:e.feedback}),Q&&!String(e.feedback).includes("Засчитано ")&&(()=>{try{window.TOAMistakes?.recordLesson(Q.lesson.id,Q.stepIx)}catch{}})(),pn(),B("#cmd").focus())}';
if (!html.includes(finalRetryHook)) {
  const count = html.split(retryHook).length - 1;
  if (count !== 1) throw new Error(`Expected one lesson retry hook; found ${count}`);
  html = html.replace(retryHook, finalRetryHook);
}

const replayStateAnchor = 'let G=Mh(),Q=null,Zc=null;';
const replayStateFinal = 'let G=Mh(),Q=null,Zc=null,toaLessonReplay=null;';
if (!html.includes(replayStateFinal)) {
  const count = html.split(replayStateAnchor).length - 1;
  if (count !== 1) throw new Error(`Expected one lesson state anchor; found ${count}`);
  html = html.replace(replayStateAnchor, replayStateFinal);
}

const lessonStartAnchor = 'const s=G.lessonState?.id===e?G.lessonState:void 0,i=!!s&&(s.stepIx>0||s.actions.length>0);G.cur=e,Q=i?di.fromState(n,s,{strict:!!G.strict}):new di(n,{strict:!!G.strict}),G.lessonState=Q.snapshot(),Fe(),$i(),';
const lessonStartFinal = 'const s=!toaLessonReplay&&G.lessonState?.id===e?G.lessonState:void 0,i=!!s&&(s.stepIx>0||s.actions.length>0);toaLessonReplay||(G.cur=e),Q=i?di.fromState(n,s,{strict:!!G.strict}):new di(n,{strict:!!G.strict}),toaLessonReplay||(G.lessonState=Q.snapshot(),Fe()),$i(),';
if (!html.includes(lessonStartFinal)) {
  const count = html.split(lessonStartAnchor).length - 1;
  if (count !== 1) throw new Error(`Expected one lesson start persistence anchor; found ${count}`);
  html = html.replace(lessonStartAnchor, lessonStartFinal);
}

const lessonPersistAnchor = 'function tf(){!Q||Q.finished||(G.lessonState=Q.snapshot(),Fe())}';
const lessonPersistFinal = 'function tf(){!Q||Q.finished||toaLessonReplay||(G.lessonState=Q.snapshot(),Fe())}';
if (!html.includes(lessonPersistFinal)) {
  const count = html.split(lessonPersistAnchor).length - 1;
  if (count !== 1) throw new Error(`Expected one lesson snapshot anchor; found ${count}`);
  html = html.replace(lessonPersistAnchor, lessonPersistFinal);
}

const finishLessonAnchor = 'function af(){if(!Q)return;G.lessonState?.id===Q.lesson.id&&(G.lessonState=void 0);';
const finishLessonFinal = 'function af(){if(!Q)return;if(toaLessonReplay){He("Урок повторён"),returnReplay();return}G.lessonState?.id===Q.lesson.id&&(G.lessonState=void 0);';
if (!html.includes(finishLessonFinal)) {
  const count = html.split(finishLessonAnchor).length - 1;
  if (count !== 1) throw new Error(`Expected one lesson completion anchor; found ${count}`);
  html = html.replace(finishLessonAnchor, finishLessonFinal);
}

const routeAnchor = 'function ba(){const e=Jp();e!=="terminal"&&Xp(),';
const routeFinal = 'function ba(){const e=Jp();toaLessonReplay&&e!=="lesson"&&returnReplay(!1),e!=="terminal"&&Xp(),';
if (!html.includes(routeFinal)) {
  const count = html.split(routeAnchor).length - 1;
  if (count !== 1) throw new Error(`Expected one route transition anchor; found ${count}`);
  html = html.replace(routeAnchor, routeFinal);
}

const resetHook = '$h(),G={xp:0,done:{},cur:null,hints:{}}';
const finalResetHook = '$h(),window.TOAMistakes?.clear(),G={xp:0,done:{},cur:null,hints:{}}';
if (!html.includes(finalResetHook)) {
  const count = html.split(resetHook).length - 1;
  if (count !== 1) throw new Error(`Expected one progress reset hook; found ${count}`);
  html = html.replace(resetHook, finalResetHook);
}

// Экспорт для раздела «Мои ошибки». Эти имена — локальные имена того же
// module-бандла: Cu — штатный recordAnswer движка, Fe — штатный persist,
// sl — текущий buildReviewPool, jn — DRILL_UNITS.
const mistakesApi = 'window.TOAMistakesAPI={progress:()=>G,reviewPool:()=>sl(),lessons:()=>_e,drillUnits:()=>jn,recordAnswer:(e,t)=>(G.reviewStats=Cu(G.reviewStats??{},e,!!t,Date.now()),Fe(),G.reviewStats),openLesson:openReplayLesson,returnToCourse:returnReplay,replaying:()=>!!toaLessonReplay};';
const replayApi = 'function cloneReplayState(e){try{return e==null?e:JSON.parse(JSON.stringify(e))}catch{return e}}function returnReplay(e=!0){if(!toaLessonReplay)return!1;const t=toaLessonReplay;toaLessonReplay=null,Q=t.run,G.cur=t.cur,G.lessonState=cloneReplayState(t.lessonState),B("#out").innerHTML=t.out,$s(Q?.world??null);if(e){Ie="lesson";location.hash==="#/lesson"?ba():_a("lesson")}return!0}function openReplayLesson(e){if(toaLessonReplay)return!1;const t=Kr(e);if(!t||!da(t,G))return!1;if(Q?.lesson.id===e){_a("lesson");return!0}if(!G.done?.[e])return!1;toaLessonReplay={run:Q,cur:G.cur,lessonState:cloneReplayState(G.lessonState),out:B("#out").innerHTML};try{ft(e);return!0}catch{const n=toaLessonReplay;toaLessonReplay=null;Q=n.run;G.cur=n.cur;G.lessonState=n.lessonState;return!1}}'+mistakesApi;
const bundleEnd = 'const l1=Object.freeze(Object.defineProperty({__proto__:null,renderIconsSheet:c1},Symbol.toStringTag,{value:"Module"}));</script>';
if (!html.includes(mistakesApi)) {
  const count = html.split(bundleEnd).length - 1;
  if (count !== 1) throw new Error(`Expected one inline bundle end; found ${count}`);
  html = html.replace(bundleEnd, `const l1=Object.freeze(Object.defineProperty({__proto__:null,renderIconsSheet:c1},Symbol.toStringTag,{value:"Module"}));${replayApi}</script>`);
}

const script = '<script type="module" src="./projects.js"></script>';
if (!html.includes(script)) {
  const count = html.split("</body>").length - 1;
  if (count !== 1) throw new Error(`Expected one closing body tag; found ${count}`);
  html = html.replace("</body>", `${script}\n  </body>`);
}

const polishLink = '<link rel="stylesheet" href="./polish.css" />';
if (!html.includes(polishLink)) {
  const count = html.split("</head>").length - 1;
  if (count !== 1) throw new Error(`Expected one closing head tag; found ${count}`);
  html = html.replace("</head>", `    ${polishLink}\n  </head>`);
}

const learningScript = '<script type="module" defer src="./learning.js"></script>';
if (!html.includes(learningScript)) {
  const count = html.split("</body>").length - 1;
  if (count !== 1) throw new Error(`Expected one closing body tag; found ${count}`);
  html = html.replace("</body>", `${learningScript}\n  </body>`);
}

const mistakesScript = '<script type="module" src="./mistakes.js"></script>';
if (!html.includes(mistakesScript)) {
  const count = html.split(learningScript).length - 1;
  if (count !== 1) throw new Error(`Expected one learning script; found ${count}`);
  html = html.replace(learningScript, `${learningScript}\n  ${mistakesScript}`);
}

const mobileNavScript = `<script>
    document.addEventListener("click", (event) => {
      const link = event.target.closest(".side a");
      if (!link || window.matchMedia("(min-width: 821px)").matches) return;
      document.body.classList.remove("rail-open");
      document.getElementById("railToggle")?.setAttribute("aria-expanded", "false");
    });
  </script>`;
if (!html.includes('document.body.classList.remove("rail-open")')) {
  const count = html.split("</body>").length - 1;
  if (count !== 1) throw new Error(`Expected one closing body tag; found ${count}`);
  html = html.replace("</body>", `${mobileNavScript}\n  </body>`);
}

await writeFile(file, html);
console.log("Patched /next route and loaded project workspaces.");
