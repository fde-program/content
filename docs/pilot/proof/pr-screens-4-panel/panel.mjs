// The learner panel on every tab and in every state, service stubbed in the browser. Nothing leaves this machine.
//   . .audit-release/screens/env.sh; OUT=<new folder> node .audit-release/screens/r19/panel.mjs [filter]
//   ROOT=<dir> CALLS=1: print the requests and confirm words of each flow. STORE=1: print what the page saved after each flow.
//   Run both on the page before the change and on this one, and compare. Flows know both sets of tabs.
import http from "http";import fs from "fs";import path from "path";
import {answer,learners as BASE,browser as b} from "../desk-fixtures.mjs";
const here=import.meta.dirname,root=path.resolve(process.env.ROOT||path.join(here,"../../..")),out=path.join(here,process.env.OUT||"panel"),only=process.argv[2]||"";fs.mkdirSync(out,{recursive:true});
const T={html:"text/html",js:"text/javascript",css:"text/css",svg:"image/svg+xml",json:"application/json",mjs:"text/javascript"};
const s=http.createServer((q,r)=>{const f=path.join(root,decodeURIComponent(q.url.split("?")[0]));if(!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end()}r.writeHead(200,{"content-type":T[f.split(".").pop()]||"application/octet-stream"});r.end(fs.readFileSync(f))}).listen(0,"127.0.0.1");
await new Promise(r=>s.on("listening",r));
const base="http://127.0.0.1:"+s.address().port+"/",ME="28".repeat(16),hx=i=>(i+1).toString(16).padStart(2,"0").repeat(16);
const NAMES=["Avery Example","Jordan Sample","Casey Demo","Riley Test","Morgan Mock","Taylor Trial","Alex Placeholder","Sam Fixture","Drew Specimen","Jamie Dummy","Robin Stub","Quinn Pattern"];
const named=BASE.map((l,i)=>({...l,name:NAMES[i],...(i===0?{dayPct:{w03d4:20},daysOpened:["w03d4"],furthestOpened:14,privacyAck:{at:"2026-12-08T15:00:00Z"}}:{}),...(i===11?{role:"practice"}:{})}));
const A=0,B=1,G=6,J=9,HID=10,P=11;
const click=q=>async p=>{await p.locator(q).locator("visible=true").first().click();await p.waitForTimeout(250)},then=(...f)=>async p=>{for(const x of f)await x(p)},say=(ok,w)=>{if(!ok)throw new Error(w)};
const row=i=>async p=>{if(!await p.locator("#ov-body [data-open='"+hx(i)+"']").count()){await click("#ov-flt")(p);await p.check("#ovf-hid");await p.keyboard.press("Escape")}await click("#ov-body .rname[data-open='"+hx(i)+"']")(p);await p.waitForTimeout(500)};
const NEW={lead:"overview",ai:"practice"};
const tab=k=>async p=>{const q=await p.locator("#dk-tb-"+k).count()?k:NEW[k]||k;await click("#dk-tb-"+q)(p);await p.waitForTimeout(400)};
const on=k=>async p=>say(await p.locator("#dk-tb-"+k).getAttribute("aria-selected")==="true","not on "+k);
const text=(q,re)=>async p=>{await p.waitForFunction(([q,x])=>new RegExp(x).test(document.querySelector(q)?.innerText||""),[q,re.source],{timeout:4000}).catch(()=>{throw new Error(q+" never says "+re)})};
const not=(q,re)=>async p=>{const t=await p.locator(q).innerText();say(!re.test(t),q+" says "+re+": "+t.slice(0,120))},LEAD="/trainer/leads/learner",AGAIN=text("#dk-look",/Client lead, week 3[\s\S]*Try again/);
const nolead=p0=>p0===LEAD?[404,{ok:false,error:"not_found"}]:null,nolists=p0=>p0===LEAD?[200,{ok:true,learner:{cohort:"C-A"}}]:null,noweeks=p0=>p0==="/trainer/learner/progress"?[200,{ok:true,week:3,weeks:[],ai:{metered:false}}]:null;
const wrote=p0=>p0===LEAD?[200,{ok:true,learner:{cohort:"C-A"},paused:false,messageCounts:[{week:3,chat:{learner:1,lead:1},email:{learner:0,lead:0},held:0}],flags:[],signoffs:[],notes:[],items:[],escalations:[],scopeChanges:[]}]:null,STARTED=then(text("#dk-wks",/Last week/),not("#dk-tab-overview",/hasn’t started|No lesson opened/i),not(".ld-who",/Not started/));
const one1=re=>async p=>{const n=await p.locator("#dk-learner [data-lead-again]").locator("visible=true").count();say(n===re,n+" Try again buttons, not "+re)};
const login=n=>async p=>{await p.click("#tab-logins");await p.waitForTimeout(300);await p.locator("[data-panel=logins] tr",{hasText:n}).locator("[data-access]").first().click();await p.waitForTimeout(500)};
const S={
 over:{act:row(A)}, work:{act:then(row(A),tab("work"))}, practice:{act:then(row(A),tab("practice"))}, access:{act:then(row(A),tab("access"))}, report:{act:then(row(A),click("#dk-rep-b"),text("#dk-rep",/Weak points/))},
 more:{act:then(row(A),click(".more > summary"))},
 change:{act:then(row(B),text("#dk-flags",/second intake/))}, flag:{act:then(row(G),text("#dk-flags",/Needs a trainer/i))}, message:{act:then(row(G),click("#dk-flags button"),text("#dk-flags",/Can a trainer look/))},
 bell:{q:"?learner="+hx(G)+"&escalation="+hx(62),act:async p=>{await p.waitForTimeout(600);await on("overview")(p);say(await p.evaluate(()=>document.activeElement.id==="tl-focus"),"focus is not on the flag")}},
 handled:{act:then(row(G),click("#dk-flags button:text-is('Mark handled')"),async p=>{await p.waitForTimeout(500);say(await p.evaluate(()=>document.activeElement!==document.body&&!!document.activeElement.closest("#dk-learner .ld")),"focus was lost")})},
 bellsecond:{both:true,q:"?learner="+hx(G)+"&change="+hx(61),act:async p=>{await p.waitForTimeout(700);say(await p.evaluate(()=>{const e=document.activeElement,r=e.getBoundingClientRect(),t=e.closest("[role=tabpanel]")?.getBoundingClientRect();return e.id==="tl-focus"&&/second intake/.test(e.textContent)&&r.top>=t.top-1&&r.top<t.bottom-60}),"the change is not focused and in view")}},
 flagoff:{q:"?learner="+hx(A)+"&escalation="+"ee".repeat(16),act:text("#dk-flags",/already handled/)},
 // What the panel may say, by what it read.
 nolead:{ans:nolead,act:then(row(G),AGAIN,not(".look-c",/Nothing needs a look/))}, nolists:{ans:nolists,act:then(row(G),AGAIN,not(".look-c",/Nothing needs a look/))}, noleadbell:{ans:nolead,q:"?learner="+hx(G)+"&escalation="+hx(62),act:then(AGAIN,not("#dk-learner",/already handled/))},
 noleadcalm:{ans:nolead,calm:true,act:then(row(A),text("#dk-look-note",/Nothing needs a look/))}, countswait:{hold:/ticket-counts/,act:then(row(G),text("#dk-flags",/Mark handled/))},
 prswait:{hold:/final-prs/,act:then(row(A),text("#dk-look-note",/Checking pull requests/)),after:then(text("#dk-look",/waiting for your review/),not("#dk-look-note",/Checking/))},
 noweeks:{ans:noweeks,fail:/final-prs/,act:then(row(A),text("#dk-wks",/None yet/),not("#dk-tab-overview",/Couldn’t load/))}, nodatesflag:{start:"",fail:/leads\/learner/,act:then(row(G),AGAIN)},
 practiceover:{act:then(row(P),not("#dk-learner",/Not in|AI interview|class days|behind/i))}, used:{act:then(row(J),text("#dk-wks",/Last week/),not("#dk-tab-overview",/hasn’t started/i))},
 never:{idle:true,act:then(row(J),text("#dk-wks",/hasn’t started yet/))}, neverpractice:{idle:true,act:then(row(J),tab("practice"),text("#dk-tab-practice",/hasn’t practiced or used AI yet/))}, neverwork:{act:then(row(J),tab("work"))},
 idledev:{idle:true,dev:true,act:then(row(J),STARTED)}, idlewrote:{idle:true,ans:wrote,act:then(row(J),STARTED)}, idleleadfail:{idle:true,fail:/leads\/learner/,act:then(row(J),STARTED,one1(1))}, idleprsfail:{idle:true,fail:/final-prs/,act:then(row(J),STARTED)},
 flagstoday:{meter:"count",act:then(row(A),tab("practice"),text("#dk-ai",/2 injection tries today/),not("#dk-ai",/No flags/))}, flagsnorow:{meter:"norow",act:then(row(A),tab("practice"),text("#dk-ai",/None listed\. Older flags may not show here/),not("#dk-ai",/No flags/))},
 nocohorts:{fail:/trainer\/cohorts$/,act:then(row(A),text("#dk-look-note",/class dates couldn’t be loaded/),not("#dk-learner",/aren’t set/))},
 leadagain:{calm:true,failonce:/leads\/learner/,act:then(row(A),text("#dk-flags",/Client lead flags/),one1(1),click("#dk-again [data-lead-again]"),text("#dk-look-note",/Nothing needs a look/),one1(0),async p=>say(await p.evaluate(()=>document.activeElement.id==="dk-look-h"),"focus is not on the heading"))}, leadagainoff:{calm:true,fail:/leads\/learner/,act:then(row(A),text("#dk-flags",/Client lead flags/),one1(1))},
 saving:{hold:/attempts\/grant/,act:then(row(A),tab("practice"),click("[data-try-add=iv]"),click("#dk-ai [data-ai-limit]"),text("#dk-tries-msg",/Adding/),async p=>say(await p.locator("[data-try-add=iv]").isDisabled(),"the try can be sent again")),after:then(text("#dk-tries-msg",/^Added/),async p=>say(!await p.locator("[data-try-add=iv]").isDisabled(),"the try stays locked"))}, hidden:{act:then(row(HID),tab("access"))}, practicelogin:{act:then(row(P),tab("practice"))},
 all:{two:true,act:async p=>{await p.selectOption("#dk-cohort","__all");await p.waitForTimeout(500);await click("#ov-body .rname[data-open='"+hx(A)+"']")(p);await text(".ld-head",/Cohort A/)(p)}},
 week1:{start:"2026-12-21",act:row(A)}, nodates:{start:"",act:row(A)},
 long:{long:true,act:row(B)}, paused:{paused:true,act:then(row(A),tab("practice"),text("#dk-ai",/Unpause/))},
 loading:{hold:/learner|leads|burn|attempts|final-prs|report/,act:row(A)}, loadingpractice:{hold:/learner|leads|burn|attempts|report/,act:then(row(A),tab("practice"))}, loadingaccess:{hold:/snapshots/,act:then(row(A),tab("access"))},
 fail:{fail:/trainer\/(learner|report|burn|attempts)|leads\/learner|final-prs/,act:then(row(A),text("#dk-flags",/Client lead flags/),text("#dk-look-note",/couldn/),text("#dk-wks",/Couldn’t load/))},
 failpractice:{fail:/trainer\/(learner|report|burn|attempts)|leads\/learner|final-prs/,act:then(row(A),tab("practice"),text("#dk-ai",/couldn’t be loaded/))},
 failaccess:{fail:/snapshots/,act:then(row(A),tab("access"),text("#dk-sn-msg",/Could not load/))}, failreport:{fail:/report/,act:then(row(A),click("#dk-rep-b"),text("#dk-rep",/Couldn/))},
 calm:{calm:true,act:then(row(A),text("#dk-look-note",/Nothing needs a look/))},
 usagelink:{act:async p=>{await p.click("#tab-ai");await p.waitForTimeout(500);await p.locator("#ai-roster .rname, [data-panel=ai] .rname").first().click();await p.waitForTimeout(400);await on("practice")(p)}},
 trainerlogin:{act:then(login("Trainer Two"),on("access"))}, qclogin:{act:then(login("Auditor One"),on("access"))}, code:{act:then(row(A),tab("access"),click('[data-do="reissue"]'),text("#dk-code-out",/MADE-UP/))},
 plain:{owner:false,act:then(row(A),tab("access"))}, erase:{act:then(row(A),tab("access"),click("[data-erase]"))},
};
const V=[[1920,"light"],[1440,"light"],[1024,"light"],[768,"light"],[390,"light"],[320,"light"],[1440,"dark"],[390,"dark"]];
const probe=()=>{
 const vis=e=>e.checkVisibility({visibilityProperty:true,opacityProperty:true})&&e.getClientRects().length&&!e.closest(".vh,[inert]"),dlg=document.querySelector("dialog[open]"),$$=(q,r=dlg)=>[...r.querySelectorAll(q)].filter(vis),box=e=>{const r=e.getBoundingClientRect();return{l:r.left,r:r.right,t:r.top,b:r.bottom,w:r.width,h:r.height}};
 if(!dlg)return{none:true};
 const seenBox=e=>{let r=box(e);for(let p=e.parentElement;p;p=p.parentElement){const c=getComputedStyle(p);if(/auto|scroll|hidden|clip/.test(c.overflowX+c.overflowY)){const q=box(p);r={l:Math.max(r.l,q.l),r:Math.min(r.r,q.r),t:Math.max(r.t,q.t),b:Math.min(r.b,q.b)}}}r.w=r.r-r.l;r.h=r.b-r.t;return r};
 const hit=(a,c)=>Math.min(a.r,c.r)-Math.max(a.l,c.l)>1&&Math.min(a.b,c.b)-Math.max(a.t,c.t)>1,over=[],name=e=>(e.id||e.className?.baseVal||e.className||e.tagName)+" "+e.textContent.trim().slice(0,24),review=e=>e.closest("#dk-final");
 const group=(n,l)=>l.forEach((e,i)=>l.slice(i+1).forEach(x=>{if(!e.contains(x)&&!x.contains(e)&&hit(seenBox(e),seenBox(x)))over.push(n+": "+name(e)+" / "+name(x))}));
 group("head",$$(".ld-who>*,.ld-acts>*"));group("tabs",$$("[role=tab]"));group("cards",$$(".ld-blk").filter(e=>!review(e)));group("frame",$$(".ld>*"));$$(".ld-blk").filter(e=>!review(e)).forEach(c=>group("in card",$$("button,a,select,textarea,h3,h4,dt,dd,b",c)));
 const cut=[];$$("*").forEach(e=>{if(!review(e)&&e.scrollWidth>e.clientWidth+1&&e.clientWidth&&getComputedStyle(e).textOverflow!=="ellipsis"&&/hidden|clip/.test(getComputedStyle(e).overflowX)&&e.tagName!=="INPUT")cut.push(name(e))});
 const all=$$("*").filter(e=>!review(e));
 const lum=c=>{const a=c.map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4});return .2126*a[0]+.7152*a[1]+.0722*a[2]},cv=document.createElement("canvas").getContext("2d",{willReadFrequently:true}),rgb=s=>{cv.clearRect(0,0,1,1);cv.fillStyle=s;cv.fillRect(0,0,1,1);const d=cv.getImageData(0,0,1,1).data;return[d[0],d[1],d[2],d[3]/255]};
 const bg=e=>{const st=[];for(let p=e;p;p=p.parentElement){const c=rgb(getComputedStyle(p).backgroundColor);if(c[3])st.push(c);if(c[3]===1)break}let o=[255,255,255];st.reverse().forEach(c=>o=o.map((v,i)=>v*(1-c[3])+c[i]*c[3]));return o};
 const low=[];all.forEach(e=>{if(e.closest("svg,[disabled],[aria-disabled=true]")||![...e.childNodes].some(n=>n.nodeType===3&&n.data.trim()))return;const q=bg(e),f=rgb(getComputedStyle(e).color),g=f.slice(0,3).map((v,i)=>v*f[3]+q[i]*(1-f[3])),a=lum(g),z=lum(q),c=(Math.max(a,z)+.05)/(Math.min(a,z)+.05);if(c<4.5)low.push(name(e)+" "+c.toFixed(2))});
 const small=$$("a,button,select,summary,textarea,input").filter(e=>!review(e)&&!e.matches("p a,input[type=radio],input[type=checkbox]")).map(e=>[e,box(e)]).filter(([e,r])=>r.h<43.5||r.w<43.5).map(([e,r])=>name(e)+" "+Math.round(r.w)+"x"+Math.round(r.h));
 const cols=$$("[role=tabpanel],.ld-blk,.audit,.look,dl,ul,ol").filter(e=>!review(e)&&e.scrollWidth>e.clientWidth+1).map(e=>name(e)+" scrolls sideways "+(e.scrollWidth-e.clientWidth));
 const d=box(dlg),foot=$$(".privacy").find(e=>e.parentElement.matches(".ld"));
 const mute=[...dlg.querySelectorAll("[role=status]")].filter(e=>!review(e)&&!e.closest("[hidden]")&&getComputedStyle(e).display==="none").map(e=>e.id||e.className);
 return{mute,slid:dlg.scrollTop+(dlg.querySelector('.ld')?.scrollTop||0),size:[d.l,d.t,d.w,d.h].map(Math.round).join(),side:Math.max(document.documentElement.scrollWidth-innerWidth,...all.map(e=>Math.round(seenBox(e).r-innerWidth))),over,cut,cols,low:[...new Set(low)],small:[...new Set(small)],solid:$$(".btn-primary").filter(e=>!review(e)).map(e=>e.textContent.trim()),
  gradient:all.filter(e=>!e.matches(".dk-dc")&&/gradient/.test(getComputedStyle(e).backgroundImage)).map(name),ids:[...dlg.querySelectorAll("[id]")].map(e=>e.id).filter((x,i,a)=>a.indexOf(x)!==i),foot:!dlg.querySelector(".ld")||!!foot&&box(foot).b<=innerHeight&&box(foot).b<=d.b}};
// Flows that work on the old page and the new one. Every write goes to the stub.
const type=(q,v)=>async p=>{const n=p.locator(q).locator("visible=true").first();if(!await n.count())await click("#dk-learner .tl-more summary >> nth=-1")(p);await p.locator(q).locator("visible=true").first().fill(v)};
const btn=w=>click('#dk-learner button:text-is("'+w+'")'),leadTab=async p=>{const old=await p.locator("#dk-tb-lead").count();await click(old?"#dk-tb-lead":"#dk-tb-practice")(p);await p.waitForTimeout(300)};
const access=async p=>click("#dk-tb-access")(p);
const FLOW={
 open:row(A), openflag:row(G), opennever:row(J), openpractice:row(P), tabs:then(row(A),tab("work"),tab("ai"),access,tab("overview")),
 circle:click('.dk-lc[data-focus]'), review:then(row(G),async p=>{const f=p.locator(".more > summary");if(await f.count())await f.click()},click('#dk-weeks [data-go-pr="3"]')), report:async p=>{await row(A)(p);if(await p.locator("#dk-rep-b").count())await click("#dk-rep-b")(p);await click("[data-rep-gen]")(p)},
 message:then(row(G),tab("lead"),btn("Show the message")), handled:then(row(G),tab("lead"),btn("Mark handled")),
 keep:then(row(B),tab("lead"),btn("Keep the change")), overrulenonote:then(row(B),tab("lead"),btn("Overrule")), overrule:then(row(B),tab("lead"),type("textarea[id^=tl-sc-]","Stay with one channel"),btn("Overrule")),
 pause:then(row(A),leadTab,btn("Pause the lead")), note:then(row(A),leadTab,async p=>{await p.locator("#dk-learner summary",{hasText:"Notes to the lead"}).click()},type("textarea[id^=tl-note-]","Keep it short"),btn("Send to the lead")),
 decision:then(row(A),leadTab,async p=>{await p.locator("#dk-learner summary",{hasText:"Change this decision"}).click()},type("textarea[id^=tl-so-]","Look again"),btn("Save the new decision")),
 tickets:then(row(A),leadTab,btn("Review tickets again")), rest:then(row(A),leadTab,btn("Review the rest")),
 limit:then(row(A),tab("ai"),click("#dk-learner [data-ai-limit]")), unpause:then(row(A),tab("ai"),click("#dk-learner [data-ai-unpause]")), addtry:then(row(A),tab("ai"),click("#dk-learner [data-try-add]")),
 code:then(row(A),access,click('#dk-learner [data-do="reissue"]')), role:then(row(A),access,async p=>{await p.selectOption("#dk-role","qc")},click('#dk-learner [data-do="role"]')),
 hide:then(row(A),access,click('#dk-learner [data-do="hide"]')), unhide:then(row(HID),access,click('#dk-learner [data-do="hide"]')), revoke:then(row(A),access,click('#dk-learner [data-do="revoke"]')),
 rollback:then(row(A),access,click("#dk-learner [data-snap]")), erase:then(row(A),access,click("#dk-learner [data-erase]"),async p=>{await p.fill("#dk-e-type","delete learner a");await p.waitForTimeout(300);await click('#dk-e-form [type=submit]')(p)}),
 trainerlogin:login("Trainer Two"), qclogin:login("Auditor One"), bell:async()=>{},
};
let bad=0;const lines=[],moved=[];
async function open(o,w,theme,saved){
 const c=await b.newContext({viewport:{width:w,height:w<500?(w<350?640:844):w>1500?1080:900},colorScheme:theme,timezoneId:"America/New_York",locale:"en-US",serviceWorkers:"block",hasTouch:w<500,isMobile:w<500}),p=await c.newPage(),E=[],req=[];p.setDefaultTimeout(8000);let free,failed=0;const gate=new Promise(r=>free=r);
 await p.clock.setFixedTime(new Date("2026-12-23T17:00:00Z"));
 p.on("pageerror",e=>E.push(e.message));p.on("dialog",d=>{req.push("DIALOG "+d.type()+" "+d.message());d.type()==="prompt"?d.accept("0.50"):o.no?d.dismiss():d.accept()});p.on("console",m=>{if(m.type()==="error"&&!/Failed to load resource|ERR_/.test(m.text()))E.push("console: "+m.text())});
 let ls=named;if(o.long)ls=ls.map((l,i)=>i===B?{...l,name:"Maximiliana Featherstonehaugh-Montgomery",weakConcepts:["Retries and idempotency keys","Token budgets for long documents","Error handling at the boundary"]}:l);if(o.calm)ls=ls.map((l,i)=>i===A?{...l,weeklyInterviewDone:true}:l);
 const slugs=["C-A","C-B"];
 const fix=(d,p0,q)=>{
  if(p0==="/trainer/cohorts")d.cohorts=[{slug:"C-A",label:"Cohort A",start:"start" in o?o.start:"2026-12-07",holidays:["2026-12-25"]},{slug:"C-B",label:"Cohort B",start:o.two?"2026-12-21":"2027-01-11",holidays:[]}];
  if(p0==="/auth/list"){d.you={id:ME,owner:o.owner!==false,cohorts:slugs};d.logins=d.logins.map(l=>({...l,name:(ls.find(x=>x.id===l.id)||l).name}))}
  if(p0==="/trainer/overview"){d.learners=/cohort=C-B/.test(q)?[]:ls;d.counts={"C-A":12}}
  if(p0==="/trainer/hidden")d.hidden=[hx(HID)];
  if(p0==="/trainer/final-prs"){const w=+(/week=(\d)/.exec(q)||[])[1];d.learners.forEach((l,i)=>{if(l.final){l.final.number=w+3+(i===G?1:0);l.final.state=w===3&&!o.calm?"open":"merged";if(i===G&&w===2)l.final.state="open"}})}
  if(o.idle&&!o.dev&&p0==="/trainer/final-prs")d.learners[J].devPrs=0;
  if(o.meter&&p0==="/trainer/burn"){d.events=[];d.learners=o.meter==="norow"?d.learners.slice(1):d.learners.map((l,i)=>i===A?{...l,today:{...l.today,flags:{injection:2}}}:l)}
  if(o.idle&&p0==="/trainer/attempts")d.kinds=d.kinds.map(k=>({...k,used:0,left:k.allowed}));
  if(o.idle&&p0==="/trainer/burn")d.learners=d.learners.map((l,i)=>i===J?{...l,today:{usd:0,n:0,byFeature:{}},trend:[]}:l);
  if(p0==="/trainer/learner/progress"&&o.paused)d.ai.paused={reason:"limit",at:"2026-12-23T15:00:00Z"};
  if(p0==="/trainer/burn"&&o.paused)d.learners[0].paused={reason:"limit",at:"2026-12-23T15:00:00Z"};
  if(p0==="/trainer/leads/learner"){if(!q.includes(hx(G)))d.escalations=[];if(o.both)d.scopeChanges=[{change_id:hx(61),week:3,status:"open",summary:"Add a second intake channel",created_at:Date.parse("2026-12-22T15:00:00Z")}];if(o.long)d.scopeChanges.forEach(c=>c.summary="The client asked for a second intake channel by email and wants every claim number checked against the ledger before it is saved")}
  return d};
 await c.route("**/*",async r=>{const q=r.request(),u=new URL(q.url());if(u.href.startsWith(base))return r.continue();if(!u.host.endsWith("workers.dev"))return r.abort();
  const cors={"access-control-allow-origin":"*","access-control-allow-headers":"*","access-control-allow-methods":"*"};if(q.method()==="OPTIONS")return r.fulfill({status:204,headers:cors});
  req.push(q.method()+" "+u.pathname+u.search+(q.postData()?" "+q.postData():""));
  if(o.hold?.test(u.pathname)&&!/hidden|overview/.test(u.pathname))await gate;
  if(o.fail?.test(u.pathname)||o.failonce?.test(u.pathname)&&!failed++)return r.fulfill({status:500,headers:cors,contentType:"application/json",body:'{"ok":false,"error":"stub_error"}'}).catch(()=>{});
  const own=o.ans?.(u.pathname);if(own)return r.fulfill({status:own[0],headers:cors,contentType:"application/json",body:JSON.stringify(own[1])}).catch(()=>{});
  const[st,d]=answer(u.pathname+u.search,q.method(),"full");return r.fulfill({status:st,contentType:"application/json",headers:cors,body:JSON.stringify(q.method()==="GET"?fix(structuredClone(d),u.pathname,u.search):d)}).catch(()=>{})});
 await p.goto(base+"assets/favicon.svg");
 await p.evaluate(([id,saved])=>{localStorage.setItem("fde_identity",JSON.stringify({id,code:"SYNTHETIC",name:"Trainer One",role:"trainer",token:"t"}));localStorage.setItem("fde_session","synthetic-token");for(const k in saved||{})localStorage.setItem(k,saved[k])},[ME,saved]);
 await p.goto(base+"next/trainer.html"+(o.q||""));await p.waitForTimeout(1100);
 return{c,p,E,req,free}}
const optsOf=n=>n==="unpause"?{paused:true}:n==="tickets"||n==="rest"?{start:"2026-12-21"}:n==="bell"?{q:"?learner="+hx(G)+"&escalation="+hx(62)}:{};
const flows=()=>[1440,390].flatMap(w=>Object.entries(FLOW).filter(([n])=>!only||new RegExp(only).test(n)).map(([n,f])=>[w,n,f]));
if(process.env.STORE||process.env.CALLS){
 if(FLOW.tickets)globalThis.LEAD_WEEK=undefined;
 const old={"fde-desk:kept":"kept","uprog_x":"{\"w01d1\":1}","fde-theme":"dark"};
 for(const [w,n,f] of flows()){globalThis.LEAD_WEEK=/^(tickets|rest)$/.test(n)||undefined;const{c,p,req}=await open(optsOf(n),w,"light",process.env.STORE?old:null);let e="";const k=req.length;await f(p).catch(x=>e=" FLOW FAILED "+x.message.split("\n")[0]);await p.waitForTimeout(500);
  if(process.env.STORE)console.log(w+" "+n+e+"\n  "+await p.evaluate(()=>["localStorage","sessionStorage"].map(k=>k+" "+Object.keys(window[k]).sort().filter(x=>!/identity|session$/.test(x)).map(x=>x+"="+window[k][x]).join(" ; ")).join("\n  ")));
  else{const r=req.slice(k),write=x=>/^(POST|DIALOG)/.test(x);console.log(w+" "+n+e+"\n  start "+req.slice(0,k).sort().join(" | ")+"\n  writes "+r.filter(write).join(" | ")+"\n  reads  "+r.filter(x=>!write(x)).sort().join(" | "))}
  await c.close()}
 await b.close();s.close();process.exit(0)}
async function one([name,o],[w,theme]){
 const{c,p,E,free}=await open(o,w,theme),why=[];
 if(o.act)await o.act(p).catch(e=>why.push("could not act: "+e.message.split("\n")[0]));
 await p.waitForTimeout(300);const r=await p.evaluate(probe),f=[name,w,theme].join("-");
 await p.screenshot({path:path.join(out,f+".png")});
 if(r.none)why.push("no panel");else{
  if(o.hold){const at=()=>p.evaluate(()=>Object.fromEntries([...document.querySelectorAll("#dk-learner [role=tabpanel]:not([hidden]) h3")].map(h=>[h.textContent.trim(),Math.round(h.getBoundingClientRect().top)]))),a=await at();free();await p.waitForTimeout(900);const c2=await at();for(const k in a)if(k in c2&&Math.abs(c2[k]-a[k])>40)moved.push([name,w,theme,k,a[k]+" -> "+c2[k]].join(" "));const z=await p.evaluate(probe);if(z.size!==r.size)why.push("resized "+r.size+" -> "+z.size);if(o.after)await o.after(p).catch(e=>why.push("after: "+e.message.split("\n")[0]))}
  if(name==="over"){for(const k of ["work","practice","access"]){await tab(k)(p);const z=await p.evaluate(probe);if(z.size!==r.size)why.push(k+" is another size")}await p.keyboard.press("Escape");await p.waitForTimeout(200);if(!await p.evaluate(()=>document.activeElement?.matches(".rname")))why.push("focus did not come back")}
  if(r.side>0)why.push("sideways "+r.side);if(r.over.length)why.push("overlap "+r.over.slice(0,4).join("; "));if(r.cut.length)why.push("cut "+r.cut.slice(0,4).join("; "));if(r.cols.length)why.push(r.cols.slice(0,4).join("; "));
  if(r.mute.length)why.push("status line taken off the page "+r.mute.join());
  if(r.gradient.length)why.push("gradient "+r.gradient.join());if(r.small.length)why.push("small "+r.small.slice(0,5).join("; "));if(r.low.length)why.push("contrast "+r.low.slice(0,5).join("; "));if(r.solid.length>1)why.push("solid "+r.solid.join());if(r.ids.length)why.push("same id twice "+r.ids.join());if(r.slid)why.push("the whole panel scrolled "+r.slid);if(!r.foot)why.push("privacy line is off the panel")}
 if(E.length)why.push("page errors "+E.join("; "));
 if(why.length)bad++;lines.push((why.length?"FAIL ":"ok   ")+[name,w,theme].join(" ")+(why.length?" | "+why.join(" | "):""));await c.close()}
const q=[];for(const e of Object.entries(S))for(const z of V){const n=[e[0],...z].join("-");if(!only||new RegExp(only).test(n))q.push([e,z])}
const n=q.length,t0=Date.now();await Promise.all(Array.from({length:+process.env.JOBS||5},async()=>{while(q.length){const j=q.shift();await one(...j).catch(e=>{bad++;lines.push("FAIL "+j[0][0]+" "+j[1]+" "+e.message.split("\n")[0])})}}));
console.log(lines.sort().join("\n"));if(moved.length)console.log("headings that moved more than 40px once loaded:\n"+moved.sort().join("\n"));console.log("failed",bad,"of",n,"in",Math.round((Date.now()-t0)/1000)+"s");await b.close();s.close();process.exit(bad?1:0);
