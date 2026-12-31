// Both practices from start to finish on the page as served, with stand-in replies: nothing leaves this machine.
//   CHROME_PATH=<a Chromium> ROOT=<checkout> node walk.mjs   (needs playwright on the module path)
import fs from "node:fs";
import {b,end,open,see,start,upTo,design,explain,adapt,dres} from "../pr-screens-5-interview/iv-lib.mjs";
const out=new URL("./",import.meta.url).pathname,rows=[];let bad=0;
// the drawing canvas prints this line in this browser; the page before this change prints it too
const canvas=e=>!/Permissions policy violation: unload is not allowed/.test(e);
const check=(name,ok,note="")=>{if(!ok)bad++;rows.push({name,ok:!!ok,note:String(note)})};
const shown=p=>p.evaluate(()=>[...document.querySelectorAll(".iv-screen")].filter(s=>!s.hidden).map(s=>s.dataset.screen).join());
// what earlier visits left in this browser, the old chat's scores included
const seed={"fde_progress_sample":{collabBest:60,interviewBest:80},"fde-d:pr-iv-tts":false};
async function run(w,theme){
 const at=`${w} ${theme}`;
 {const x=await open({seed},w,theme),{p,E,req}=x;
  const cards=await p.locator('[data-screen="arena"] .ivp-card .iv-card-t').allInnerTexts(),box=await p.locator('[data-screen="arena"] .ivp-card').evaluateAll(l=>l.map(e=>{const r=e.getBoundingClientRect();return[r.left,r.right,r.top].map(Math.round)}));
  check(`${at}: the page offers AI interview and System design, nothing else`,cards.join()==="AI interview,System design",cards.join());
  check(`${at}: no chat words anywhere on the page or in its data`,!/collaborator|coach a teammate/i.test(await p.content()));
  const right=await p.evaluate(()=>{const r=document.querySelector("#iv").getBoundingClientRect();return Math.round(r.right)});
  check(`${at}: the two cards fill the row`,w<768?box[0][1]===right:box[0][2]===box[1][2]&&box[1][1]===right,JSON.stringify(box)+" of "+right);
  check(`${at}: nothing runs off the side`,await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await p.screenshot({path:`${out}start-${w}-${theme}.png`});
  await see(p,'[data-show="playbook"]');check(`${at}: the playbook opens`,await shown(p)==="playbook");await see(p,'[data-screen="playbook"] [data-show="arena"]');check(`${at}: Back returns`,await shown(p)==="arena");
  await start(p);check(`${at}: the interview starts`,await shown(p)==="question");await upTo(p,10);await p.waitForSelector("#iv-dl");
  check(`${at}: the interview finishes with its score`,await shown(p)==="results"&&/78/.test(await p.locator('[data-screen="results"]').innerText()));
  await p.screenshot({path:`${out}interview-done-${w}-${theme}.png`});
  check(`${at}: ten answers judged, one finish, no chat call`,req.filter(r=>/ \/judge/.test(r)).length===10&&req.filter(r=>/\/interview\/finish/.test(r)).length===1&&!req.some(r=>/collab/.test(r)));
  check(`${at}: what the browser had saved is untouched`,await p.evaluate(()=>localStorage.getItem("fde_progress_sample"))===JSON.stringify(seed.fde_progress_sample));
  check(`${at}: interview, no page errors`,!E.length,E.join());await x.c.close()}
 {const x=await open({},w,theme),{p,E,req}=x;await dres(p);
  check(`${at}: System design finishes with its score`,await shown(p)==="dresults"&&/71/.test(await p.locator('[data-screen="dresults"]').innerText()));
  for(const s of ["start","clarify","submit","followup"])check(`${at}: System design sent /design/${s}`,req.some(r=>r.includes("/design/"+s)));
  check(`${at}: System design, no chat call and no page errors`,!E.filter(canvas).length&&!req.some(r=>/collab/.test(r)),E.join());
  await p.screenshot({path:`${out}design-done-${w}-${theme}.png`});await x.c.close()}
}
await Promise.all([[1440,"light"],[1440,"dark"],[390,"light"]].map(a=>run(...a).catch(e=>check(a.join(" ")+" ran",false,e.message.split("\n").slice(0,3).join(" ")))));
fs.writeFileSync(out+"run.json",JSON.stringify({checks:rows.length,failed:bad,rows},null,1)+"\n");
for(const r of rows)console.log(r.ok?"ok  ":"FAIL",r.name,r.ok?"":r.note);console.log("failed",bad,"of",rows.length);await end(bad?1:0);
