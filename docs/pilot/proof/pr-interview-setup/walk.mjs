// Both practices from start to finish on the page as served, with stand-in replies: nothing leaves this machine.
//   . ../env.sh; ROOT=<checkout> node walk.mjs
import fs from "node:fs";
import {b,end,open,see,start,upTo,design,explain,adapt,dres} from "./lib.mjs";
const out=new URL("./",import.meta.url).pathname,rows=[];let bad=0;
// the drawing canvas prints this line in this browser; the page before this change prints it too
const canvas=e=>!/Permissions policy violation: unload is not allowed/.test(e);
const check=(name,ok,note="")=>{if(!ok)bad++;rows.push({name,ok:!!ok,note:String(note)})};
const shown=p=>p.evaluate(()=>[...document.querySelectorAll(".iv-screen")].filter(s=>!s.hidden).map(s=>s.dataset.screen).join());
// what earlier visits left in this browser, the old chat's scores included
const seed={"fde_progress_sample":{collabBest:60,interviewBest:80},"fde-d:pr-iv-tts":false};
async function run(w,theme){
 const at=`${w} ${theme}`;
 {const x=await open({seed,me:"mid"},w,theme),{p,E,req}=x,before=await p.evaluate(()=>JSON.stringify(localStorage));
  const text=q=>p.locator(q).first().innerText(),wide=()=>p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth);
  check(`${at}: the title names the week`,/^Simulated practice, Week 3$/.test(await text("h1"))&&/Single-Agent/.test(await text("#iv-week")));
  check(`${at}: this week's bests`,(await p.locator("[data-best]").allInnerTexts()).join("|")==="Not yet|68, needs 75");
  check(`${at}: Week 2 and Week 1 are listed with their bests`,/Week 2[\s\S]*81[\s\S]*77[\s\S]*Week 1[\s\S]*74[\s\S]*No score yet/.test(await text("#ivp-past")));
  check(`${at}: one solid button, on the interview still to pass`,(await p.locator('[data-screen="arena"] .ivp-solid').allInnerTexts()).join()==="Start the interview");
  check(`${at}: nothing runs off the side`,await wide());
  const small=await p.evaluate(()=>[...document.querySelectorAll('[data-screen="arena"] :is(button,a)')].filter(e=>e.offsetParent&&e.getBoundingClientRect().height<44).map(e=>e.textContent));
  check(`${at}: every button and link is 44 pixels tall`,!small.length,small.join());
  await p.screenshot({path:`${out}start-${w}-${theme}.png`,fullPage:w<768});
  await see(p,'[data-show="playbook"]');check(`${at}: the playbook opens`,await shown(p)==="playbook");await see(p,'[data-screen="playbook"] [data-show="arena"]');check(`${at}: Back returns`,await shown(p)==="arena");
  await see(p,'[data-try="interview"][data-of="1"]');check(`${at}: Try again on Week 1 opens the interview on Week 1`,await shown(p)==="lobby"&&await p.locator('[data-week="1"]').getAttribute("aria-pressed")==="true");await see(p,'[data-screen="lobby"] [data-show="arena"]');
  await see(p,"[data-pick-weeks]");check(`${at}: Pick other weeks lands on the weeks`,await p.evaluate(()=>!!document.activeElement.closest("#ivp-weeks")));
  const h=await p.evaluate(()=>{const t=document.querySelector("h1").getBoundingClientRect(),f=document.querySelector("#iv-flow").getBoundingClientRect();return{title:document.querySelector("h1").textContent,row:f.top<t.bottom&&f.left>t.right,steps:document.querySelectorAll("#iv-flow li").length,now:document.querySelector('#iv-flow [aria-current="step"]').textContent}});
  check(`${at}: the header is the interview's name and its steps`,h.title==="AI interview"&&h.steps===4&&h.now==="Customize"&&h.row===w>=768,JSON.stringify(h));
  await p.waitForFunction(()=>/left today/.test(document.querySelector("#ivp-sess").textContent));check(`${at}: attempts left sit beside Start`,await p.evaluate(()=>document.querySelector(".ivp-start").contains(document.querySelector("#ivp-sess"))&&document.querySelector(".ivp-start").contains(document.querySelector("#iv-start"))));
  await p.waitForTimeout(500);await p.evaluate(()=>scrollTo(0,0));await p.screenshot({path:`${out}interview-header-${w}-${theme}.png`});await see(p,'[data-screen="lobby"] [data-show="arena"]');
  check(`${at}: looking around changed nothing saved in the browser and started nothing`,await p.evaluate(()=>JSON.stringify(localStorage))===before&&!req.some(r=>/\/start /.test(r)));
  await start(p);check(`${at}: the interview starts`,await shown(p)==="question");await upTo(p,10);await p.waitForSelector("#iv-dl");
  check(`${at}: the interview finishes with its score`,await shown(p)==="results"&&/78/.test(await p.locator('[data-screen="results"]').innerText()));
  await p.screenshot({path:`${out}interview-done-${w}-${theme}.png`});
  check(`${at}: ten answers judged, one finish, no chat call`,req.filter(r=>/ \/judge/.test(r)).length===10&&req.filter(r=>/\/interview\/finish/.test(r)).length===1&&!req.some(r=>/collab/.test(r)));
  check(`${at}: what the browser had saved is untouched`,await p.evaluate(()=>localStorage.getItem("fde_progress_sample"))===JSON.stringify(seed.fde_progress_sample));
  check(`${at}: interview, no page errors`,!E.length,E.join());await x.c.close()}
 {const x=await open({me:"mid"},w,theme),{p,E,req}=x;
  await see(p,'[data-mode="design"]');await p.waitForSelector("[data-sc]");check(`${at}: this week's brief comes first, nothing started`,/^Rate limiter\s*This week.s brief/.test(await p.locator("#sd-list li").first().innerText())&&!req.some(r=>/design\/start/.test(r)));
  await see(p,'[data-screen="scen"] [data-show="track"]');await see(p,'[data-screen="track"] [data-show="arena"]');
  await design(p);await p.waitForTimeout(1200);check(`${at}: the header is the design's name on Scope and design`,await p.locator("h1").innerText()==="Rate limiter"&&await p.locator('#iv-flow [aria-current="step"]').innerText()==="Scope and design");
  await p.waitForTimeout(500);await p.evaluate(()=>scrollTo(0,0));await p.screenshot({path:`${out}design-header-${w}-${theme}.png`});await see(p,"#sd-leave");await p.waitForSelector('[data-screen="arena"]:not([hidden])');await dres(p);
  check(`${at}: System design finishes with its score`,await shown(p)==="dresults"&&/71/.test(await p.locator('[data-screen="dresults"]').innerText()));
  for(const s of ["start","clarify","submit","followup"])check(`${at}: System design sent /design/${s}`,req.some(r=>r.includes("/design/"+s)));
  check(`${at}: System design, no chat call and no page errors`,!E.filter(canvas).length&&!req.some(r=>/collab/.test(r)),E.join());
  await p.waitForTimeout(700);await p.clock.runFor(700);await p.screenshot({path:`${out}design-done-${w}-${theme}.png`});await x.c.close()}
 {const x=await open({me:"mid",paused:true},w,theme),{p}=x;await p.waitForSelector("[data-sd-continue]");
  check(`${at}: a paused design shows, with the one solid button`,(await p.locator('[data-screen="arena"] .ivp-solid').allInnerTexts()).join()==="Continue where you left off");await p.screenshot({path:`${out}paused-${w}-${theme}.png`});await x.c.close()}
}
await Promise.all([[1440,"light"],[1440,"dark"],[390,"light"]].map(a=>run(...a).catch(e=>check(a.join(" ")+" ran",false,e.message.split("\n").slice(0,3).join(" ")))));
fs.writeFileSync(out+"run.json",JSON.stringify({checks:rows.length,failed:bad,rows},null,1)+"\n");
for(const r of rows)console.log(r.ok?"ok  ":"FAIL",r.name,r.ok?"":r.note);console.log("failed",bad,"of",rows.length);await end(bad?1:0);
