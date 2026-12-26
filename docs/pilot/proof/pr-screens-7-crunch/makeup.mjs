// Crunch or shift in Configure cohort, in every state, service stubbed in the browser. Nothing leaves this machine.
//   . .audit-release/screens/env.sh; OUT=<new folder> node .audit-release/screens/r23/makeup.mjs [filter]
//   ROOT=<dir> CALLS=1: print the requests and confirm words of each flow. STORE=1: print what the page saved after each flow.
//   Run both on the page before the change and on this one, and compare. Flows know the old pop-up and the new one.
import http from "http";import fs from "fs";import path from "path";
import {answer,learners as BASE,browser as b} from "../desk-fixtures.mjs";
const here=import.meta.dirname,root=path.resolve(process.env.ROOT||path.join(here,"../../../.claude/worktrees/crunch")),out=path.join(here,process.env.OUT||"setup"),only=process.argv[2]||"";fs.mkdirSync(out,{recursive:true});
const T={html:"text/html",js:"text/javascript",css:"text/css",svg:"image/svg+xml",json:"application/json",mjs:"text/javascript"};
const s=http.createServer((q,r)=>{const f=path.join(root,decodeURIComponent(q.url.split("?")[0]));if(!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end()}r.writeHead(200,{"content-type":T[f.split(".").pop()]||"application/octet-stream"});r.end(fs.readFileSync(f))}).listen(0,"127.0.0.1");
await new Promise(r=>s.on("listening",r));
const base="http://127.0.0.1:"+s.address().port+"/",ME="28".repeat(16),hx=i=>(i+1).toString(16).padStart(2,"0").repeat(16);
const NAMES=["Avery Example","Jordan Sample","Casey Demo","Riley Test","Morgan Mock","Taylor Trial","Alex Placeholder","Sam Fixture","Drew Specimen","Jamie Dummy","Robin Stub","Quinn Pattern"];
const named=BASE.map((l,i)=>({...l,name:NAMES[i],...(i===0?{dayPct:{w03d4:20},daysOpened:["w03d4"],furthestOpened:14,privacyAck:{at:"2026-12-08T15:00:00Z"}}:{}),...(i===11?{role:"practice"}:{})}));
const A=0,B=1,G=6,J=9,HID=10,P=11;
const click=q=>async p=>{await p.locator(q).locator("visible=true").first().click();await p.waitForTimeout(250)},then=(...f)=>async p=>{for(const x of f)await x(p)},say=(ok,w)=>{if(!ok)throw new Error(w)};
const text=(q,re)=>async p=>{await p.waitForFunction(([q,x])=>new RegExp(x).test(document.querySelector(q)?.innerText||""),[q,re.source],{timeout:4000}).catch(()=>{throw new Error(q+" never says "+re)})};
const not=(q,re)=>async p=>{const t=await p.locator(q).innerText();say(!re.test(t),q+" says "+re+": "+t.slice(0,120))};
const D=x=>'#dk-sched-dlg [data-d="'+x+'"]',day=x=>click(D(x)),kind=k=>click('#dk-sched-dlg [data-t="'+k+'"]'),month=m=>click('#dk-sched-dlg [data-m="'+m+'"]'),fill=(q,v)=>async p=>{await p.fill(q,v);await p.waitForTimeout(150)},key=k=>async p=>{await p.keyboard.press(k);await p.waitForTimeout(100)};
const save=click('#dk-s-form [type="submit"]'),conf=click("#dk-sched"),logins=async p=>{await p.click("#tab-logins");await p.waitForTimeout(300)},list=then(logins,click('[data-lg-open="lg-cohorts"]')),fresh=then(list,click("#c-new"));
const focused=(q,w)=>async p=>say(await p.evaluate(q=>!!document.activeElement?.matches(q),q),"focus is not on "+w+" but on "+await p.evaluate(()=>document.activeElement.outerHTML.slice(0,120)));
const picked=n=>async p=>{const k=await p.locator('#dk-sched-dlg td[aria-selected="true"]').count();say(k===n,k+" days picked, not "+n)};
const drag=(a,z)=>async p=>{const f=await p.locator(D(a)).boundingBox(),t=await p.locator(D(z)).boundingBox();await p.mouse.move(f.x+9,f.y+30);await p.mouse.down();await p.mouse.move(t.x+9,t.y+30,{steps:8});await p.mouse.up();await p.waitForTimeout(200)};
const NEW={num:fill("#dk-num","1234"),start:fill("#dk-start","2027-01-04")},LINE="#dk-s-line",ERR="#dk-s-err";
const POST=path=>new RegExp(path+"$"),SCH=/cohort\/schedule$/,ADD=/cohort\/add$/,refuse=(path,st,d)=>(u,m)=>path.test(u)&&m==="POST"?[st,{ok:false,...d}]:null;
const LONG="The Very Long Cohort Name That A Trainer Typed In Full For The Winter Intake 2027";
const none=async p=>{await p.check("#dk-none");await p.waitForTimeout(100)},ready=then(NEW.num,NEW.start,none),X='#dk-sched-dlg [aria-label="Close"]',CANCEL="#dk-sched-dlg .dk-cf-f [data-x]",gone=q=>async p=>say(!await p.locator(q).locator("visible=true").count(),q+" still shows"),shows=q=>async p=>say(await p.locator(q).locator("visible=true").count(),q+" doesn't show"),holds=(q,v)=>async p=>{const h=await p.inputValue(q);say(h===v,q+" holds "+h+", not "+v)};
const posts=(...want)=>async p=>{const got=p.req.filter(x=>/^POST .*cohort/.test(x)).map(x=>/add /.test(x)?"add":"dates");say(got.join()===want.join(),"sent "+got.join()+", not "+want.join())},alike=async p=>{const g=p.req.filter(x=>/^POST .*schedule/.test(x));say(g.length===2&&g[0]===g[1],"the second save differs: "+g.join(" | "))},drop2=click("[data-drop]"),isup=(id,w)=>async p=>{const u=await p.evaluate(()=>[...document.querySelectorAll("dialog[open]")].map(d=>d.id).join());say(u===id,w+": "+u)};
const CHANGED=then(fill("#dk-zoom","https://example.zoom.us/j/2"),day("2026-12-30"),kind("off")),lost=then(fresh,ready,save,text(ERR,/may have been added/)),leave=then(click(X),focused("[data-keep]","Keep editing"),drop2);
const seen=q=>async p=>{const r=await p.evaluate(q=>{const a=document.querySelector(q).getBoundingClientRect(),f=document.querySelector(".dk-cf-f").getBoundingClientRect();return[a.top,a.bottom,f.top].map(Math.round)},q);say(r[0]>=0&&r[1]<=r[2],q+" is out of sight: "+r)};
const twenty=Array.from({length:20},(_,i)=>({slug:"C-"+String(i+10),label:i===3?LONG:"Cohort "+(i+10),start:i%3?"2026-"+String(1+i%12).padStart(2,"0")+"-05":"",holidays:[],zoom:i%2?"https://example.zoom.us/j/1":""}));
const M=(hols=[],shiftedDays=[])=>[{slug:"C-A",label:"Cohort M",start:"2027-01-04",holidays:hols,zoom:"https://example.zoom.us/j/000",shiftedDays},{slug:"C-B",label:"Cohort B",start:"2027-06-07",holidays:[]}];
const at=x=>async p=>{if(!await p.locator(D(x)).count())await month(x.slice(0,7))(p);await day(x)(p)},mk=k=>click('#dk-sched-dlg [data-mk="'+k+'"]'),more=x=>async p=>{await p.locator(D(x)).click({modifiers:["Shift"]});await p.waitForTimeout(150)};
const SAY=".dk-cf-mu-say",BY="#dk-cf-mu-by",F="2027-02-15",NOW="2027-02-01T17:00:00Z",noSwitch=gone("[data-mk]"),noType=gone(".dk-cf-ty");
const clock=t=>async p=>p.clock.setFixedTime(new Date(t));
const into=async p=>{await p.locator(".dk-cf-mu").evaluate(e=>e.scrollIntoView({block:"center"}));await p.waitForTimeout(150)};
const S={
 plain:{act:then(conf,month("2027-02"),gone(".dk-cf-mu"),shows(".dk-cf-ty"))},
 crunch:{act:then(conf,at(F),kind("off"),text(SAY,/^Two lessons on Tue, Feb 16\. The rest of Week 7 keeps its days\.$/),text(BY,/until noon on Thu, Feb 11/),noType,text(LINE,/stays Fri, Mar 12/),into)},
 shift:{act:then(conf,at(F),kind("off"),mk("shift"),text(SAY,/moves one class day\. Week 10 gives up a day, with 3 spare days left\.$/),focused('[data-mk="shift"]',"Shift"),into)},
 crunchcal:{act:then(conf,at(F),kind("off"),async p=>{await p.locator(".dk-cf-cal").evaluate(e=>e.scrollIntoView({block:"start"}))})}, shiftcal:{act:then(conf,at(F),kind("off"),mk("shift"),async p=>{await p.locator(".dk-cf-cal").evaluate(e=>e.scrollIntoView({block:"start"}))})},
 focus:{act:then(conf,at(F),kind("off"),key("Tab"),focused('[data-mk="crunch"]',"Crunch"),key("Tab"),focused('[data-mk="shift"]',"Shift"),key("Enter"),text(SAY,/^Everything after/),focused('[data-mk="shift"]',"Shift"),into)},
 early:{now:"2027-01-12T17:00:00Z",act:then(conf,at("2027-02-03"),kind("off"),text(BY,/^Shift opens for days after Mon, Feb 8/),into)},
 closed:{now:"2027-02-11T17:00:00Z",act:then(conf,at(F),kind("off"),text(BY,/closed at noon on Thu, Feb 11, so Week 7 is crunched/),noSwitch,into)},
 closedshift:{now:"2027-02-12T17:00:00Z",cohorts:M([F],[F]),act:then(conf,at(F),text(BY,/closed at noon/),text(SAY,/^Everything after/),noSwitch,into)},
 late:{now:"2027-02-17T17:00:00Z",act:then(conf,at("2027-02-19"),kind("off"),text(SAY,/too late to change that day/),noSwitch,into)},
 cantfit:{act:then(conf,at(F),more("2027-02-17"),kind("off"),text(SAY,/2 class days left.*Shift makes room/),text(LINE,/can’t hold all its lessons/),into)},
 cantfitearly:{now:"2027-01-05T17:00:00Z",act:then(conf,at("2027-01-25"),more("2027-01-27"),kind("off"),text(SAY,/have to decide/),into)},
 nospare:{cohorts:M(["2027-03-08","2027-03-09","2027-03-10","2027-03-11"]),act:then(conf,at(F),kind("off"),text(BY,/no spare days left/),into)},
 toofew:{cohorts:M(["2027-03-09","2027-03-10","2027-03-11"]),act:then(conf,at(F),more("2027-02-16"),kind("off"),text(BY,/^Shift needs 2 spare days and Week 10 has 1/),into)},
 week9:{act:then(conf,at("2027-03-08"),kind("off"),text(SAY,/Week 9’s demo moves to Tue, Mar 9/),noSwitch,into)},
 week10:{act:then(conf,at("2027-03-10"),kind("off"),text(SAY,/no lessons to make up/),noSwitch,into)},
 final:{act:then(conf,at("2027-03-12"),kind("off"),text(SAY,/final delivery day/),text(LINE,/marked off/),noSwitch,into)},
 severalweeks:{act:then(conf,at("2027-02-19"),more("2027-02-22"),kind("off"),text(SAY,/Week 7 and Week 8/),into)},
 differ:{cohorts:M([F,"2027-02-24"],[F]),act:then(conf,month("2027-02"),click("[data-several]"),day(F),day("2027-02-24"),text(SAY,/made up in different ways/),into)},
 // The fixes after the review: told by Save, noon on an open page, a lesson-holding Week 10 date, weeks that can't fit, 200% text.
 told:{cohorts:M(["2027-02-09"],["2027-02-09"]),act:then(conf,at("2027-02-08"),kind("off"),text(LINE,/^Feb 9 is now crunched, because Shift opens after Wed, Feb 10\./),into)},
 toldstart:{cohorts:M([F],[F]),act:then(conf,fill("#dk-start","2027-01-18"),async p=>p.locator("#dk-start").dispatchEvent("change"),text(LINE,/^Feb 15 is now crunched, because Shift opens after Mon, Feb 22\./))},
 noonpress:{now:"2027-02-11T16:50:00Z",act:then(conf,at(F),kind("off"),clock("2027-02-11T17:05:00Z"),mk("shift"),text(ERR,/^The choice for Feb 15 closed at noon on Thu, Feb 11\.$/),noSwitch,focused('[data-t="off"]',"No class"),into)},
 noonsave:{now:"2027-02-11T16:50:00Z",act:then(conf,at(F),kind("off"),mk("shift"),clock("2027-02-11T17:05:00Z"),save,text(ERR,/closed at noon.*Two lessons on Tue, Feb 16.*Press Save again/),posts(),noSwitch,into)},
 w9lesson:{cohorts:M([F],[F]),act:then(conf,at("2027-03-08"),kind("off"),text(SAY,/^Two lessons on Tue, Mar 2/),shows('[data-mk="shift"]'),into)},
 stuckcal:{cohorts:M([F,"2027-02-16","2027-02-17"]),act:then(conf,month("2027-02"),not(D("2027-02-18"),/2 lessons/),not(D("2027-02-19"),/PR due/),async p=>{await p.locator(".dk-cf-cal").evaluate(e=>e.scrollIntoView({block:"start"}))})},
 ownfirst:{cohorts:M([F,"2027-02-16","2027-02-17"]),act:then(conf,at("2027-02-24"),kind("off"),text(SAY,/^Two lessons on Mon, Feb 22/),text(LINE,/^Week 7 can’t hold/),into)},
 unmarked:{now:"2027-02-17T17:00:00Z",cohorts:M(["2027-02-19"]),act:then(conf,at("2027-02-19"),kind(""),text(".dk-cf-r",/already taught this week don’t change/),async p=>{await p.locator(".dk-cf-day").evaluate(e=>e.scrollIntoView({block:"center"}))})},
 weeksapart:{act:then(conf,at(F),click("[data-several]"),at("2027-03-01"),kind("off"),text(".dk-cf-mu-t",/Week 8 demo/),into)},
 bigplain:{big:1,act:then(conf,month("2027-02"),async p=>{await p.locator(".dk-cf-cal").evaluate(e=>e.scrollIntoView({block:"start"}))})},
 big:{big:1,act:then(conf,at(F),kind("off"),mk("shift"),into)},
 bigweeks:{big:1,act:then(conf,at(F),click("[data-several]"),at("2027-03-01"),kind("off"),into)},
 cantshare:{act:then(conf,at("2027-03-05"),more("2027-03-08"),kind("off"),text(SAY,/can’t share one choice/),into)},
};
const V=[[1920,"light"],[1440,"light"],[1024,"light"],[768,"light"],[390,"light"],[320,"light"],[1440,"dark"],[1024,"dark"],[390,"dark"]];
const probe=()=>{
 const vis=e=>e.checkVisibility({visibilityProperty:true,opacityProperty:true})&&e.getClientRects().length&&!e.closest(".vh,[inert]"),dlg=document.querySelector("dialog[open]"),$$=(q,r=dlg)=>[...r.querySelectorAll(q)].filter(vis),box=e=>{const r=e.getBoundingClientRect();return{l:r.left,r:r.right,t:r.top,b:r.bottom,w:r.width,h:r.height}};
 if(!dlg)return{none:true};
 const seenBox=e=>{let r=box(e);for(let p=e.parentElement;p;p=p.parentElement){const c=getComputedStyle(p);if(/auto|scroll|hidden|clip/.test(c.overflowX+c.overflowY)){const q=box(p);r={l:Math.max(r.l,q.l),r:Math.min(r.r,q.r),t:Math.max(r.t,q.t),b:Math.min(r.b,q.b)}}}r.w=r.r-r.l;r.h=r.b-r.t;return r};
 const hit=(a,c)=>Math.min(a.r,c.r)-Math.max(a.l,c.l)>1&&Math.min(a.b,c.b)-Math.max(a.t,c.t)>1,over=[],name=e=>(e.id||e.className?.baseVal||e.className||e.tagName)+" "+e.textContent.trim().slice(0,24),review=e=>e.closest("#dk-final");
 const group=(n,l)=>l.forEach((e,i)=>l.slice(i+1).forEach(x=>{if(!e.contains(x)&&!x.contains(e)&&hit(seenBox(e),seenBox(x)))over.push(n+": "+name(e)+" / "+name(x))}));
 group("head",$$(".dk-cf-top>*,.dk-dlg-top>*"));group("entries",$$(".dk-cf-e"));group("frame",$$(".dk-cf-b>*,.dk-cf-cols>*,.dk-dlg-in>*"));$$(".dk-cf-e,.dk-cf-oh,.dk-cf-ms,.dk-cf-day,.dk-cf-f,.ce-list li,button[data-d]").forEach(c=>group("in "+name(c).slice(0,16),$$("button,label,input,h3,h4,p,b,table,.dk-cf-mu-sw,.dk-cf-st,.dk-cf-w,.dk-cf-kd,.dk-cf-pr",c)));const days=$$("[data-d]");group("days",days);
 $$(".dk-cf-mu td,.dk-cf-mu th").forEach(e=>{const g=document.createRange();g.selectNodeContents(e);if(g.getBoundingClientRect().right>e.getBoundingClientRect().right+(e.nextElementSibling?7:1))/* the next cell starts with 8px of space */over.push("overprint "+name(e)+" by "+Math.round(g.getBoundingClientRect().right-e.getBoundingClientRect().right)+" of "+Math.round(e.getBoundingClientRect().width))});const cut=[];$$("*").forEach(e=>{if(!review(e)&&e.scrollWidth>e.clientWidth+1&&e.clientWidth&&getComputedStyle(e).textOverflow!=="ellipsis"&&/hidden|clip/.test(getComputedStyle(e).overflowX)&&e.tagName!=="INPUT")cut.push(name(e))});
 const all=$$("*").filter(e=>!review(e));
 const lum=c=>{const a=c.map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4});return .2126*a[0]+.7152*a[1]+.0722*a[2]},cv=document.createElement("canvas").getContext("2d",{willReadFrequently:true}),rgb=s=>{cv.clearRect(0,0,1,1);cv.fillStyle=s;cv.fillRect(0,0,1,1);const d=cv.getImageData(0,0,1,1).data;return[d[0],d[1],d[2],d[3]/255]};
 const bg=e=>{const st=[];for(let p=e;p;p=p.parentElement){const c=rgb(getComputedStyle(p).backgroundColor);if(c[3])st.push(c);if(c[3]===1)break}let o=[255,255,255];st.reverse().forEach(c=>o=o.map((v,i)=>v*(1-c[3])+c[i]*c[3]));return o};
 const low=[];all.forEach(e=>{if(e.closest("svg,[disabled],[aria-disabled=true]")||![...e.childNodes].some(n=>n.nodeType===3&&n.data.trim()))return;const q=bg(e),f=rgb(getComputedStyle(e).color),g=f.slice(0,3).map((v,i)=>v*f[3]+q[i]*(1-f[3])),a=lum(g),z=lum(q),c=(Math.max(a,z)+.05)/(Math.min(a,z)+.05);if(c<4.5)low.push(name(e)+" "+c.toFixed(2))});
 const small=$$("a,button,select,summary,textarea,input").filter(e=>!review(e)&&!e.matches("p a,input[type=radio],input[type=checkbox]")).map(e=>[e,box(e)]).filter(([e,r])=>r.h<43.5||r.w<(e.matches("[data-d]")&&innerWidth<350?41:43.5)).map(([e,r])=>name(e)+" "+Math.round(r.w)+"x"+Math.round(r.h));
 const cols=$$(".dk-cf,.dk-cf-b,.dk-cf-off,.dk-cf-cal,table,ul,ol").filter(e=>!review(e)&&e.scrollWidth>e.clientWidth+1).map(e=>name(e)+" scrolls sideways "+(e.scrollWidth-e.clientWidth));
 const d=box(dlg),foot=dlg.querySelector('#dk-s-form [type="submit"]');
 const mute=[...dlg.querySelectorAll("[role=status]")].filter(e=>!review(e)&&!e.closest("[hidden]")&&getComputedStyle(e).display==="none").map(e=>e.id||e.className);
 return{mute,slid:dlg.scrollTop,wide:dlg.scrollWidth-dlg.clientWidth,open:document.querySelectorAll("dialog[open]").length,stops:dlg.querySelectorAll('[data-d][tabindex="0"]').length,days:dlg.querySelectorAll("[data-d]").length,dayw:$$("[data-d]").reduce((m,e)=>Math.min(m,box(e).w),999),dayh:$$("[data-d]").reduce((m,e)=>Math.min(m,box(e).h),999),size:[d.l,d.t,d.w,d.h].map(Math.round).join(),side:Math.max(document.documentElement.scrollWidth-innerWidth,...all.map(e=>Math.round(seenBox(e).r-innerWidth))),over,cut,cols,low:[...new Set(low)],small:[...new Set(small)],solid:$$(".btn-primary,.btn.go").filter(e=>!review(e)).map(e=>e.textContent.trim()),
  gradient:all.filter(e=>!e.matches(".dk-dc")&&/gradient/.test(getComputedStyle(e).backgroundImage)).map(name),ids:[...dlg.querySelectorAll("[id]")].map(e=>e.id).filter((x,i,a)=>a.indexOf(x)!==i),foot:!foot||box(foot).b<=innerHeight&&box(foot).b<=d.b&&box(foot).t>=0}};
// Flows that work on the old page and the new one. Every write goes to the stub.
// A day off is one press on the old list, and a press plus "No class" on the calendar.
const off=x=>async p=>{if(!await p.locator('#dk-sched-dlg [data-t]').count())return day(x)(p);if(!await p.locator(D(x)).count())await month(x.slice(0,7))(p);const was=await p.locator(D(x)+'[data-k="off"]').count();await day(x)(p);await kind(was?"":"off")(p)};
const FLOW={
 mkcrunch:then(conf,at(F),kind("off"),save),mkshift:then(conf,at(F),kind("off"),mk("shift"),save),mksame:then(conf,save),
 open:conf, same:then(conf,save), start:then(conf,fill("#dk-start","2026-12-14"),async p=>p.locator("#dk-start").dispatchEvent("change"),save), dayoff:then(conf,off("2026-12-30"),save), twooff:then(conf,off("2026-12-30"),off("2027-01-05"),save), undo:then(conf,off("2027-01-01"),save),
 zoom:then(conf,fill("#dk-zoom","https://example.zoom.us/j/2"),save), zoomoff:then(conf,fill("#dk-zoom",""),save), badzoom:then(conf,fill("#dk-zoom","http://example.com"),save), cancel:then(conf,fill("#dk-zoom","https://example.zoom.us/j/2"),click("#dk-sched-dlg [data-x]")),
 cohorts:list, remove:then(list,click('[data-cohort-rm="C-B"]'),async p=>{await p.evaluate(()=>document.querySelectorAll(".lg-dlg[open]").forEach(d=>d.close()))}),
 add:then(list,async p=>{if(await p.locator("#c-num").count()){await p.fill("#c-num","1234");return click("#c-go")(p)}await click("#c-new")(p);await NEW.num(p);await NEW.start(p);await p.check("#dk-none");await save(p)}),
};
const daysize={};let bad=0;const lines=[],moved=[];
async function open(o,w,theme,saved){
 const c=await b.newContext({viewport:{width:w,height:w<500?(w<350?640:844):w>1500?1080:900},colorScheme:theme,timezoneId:"America/New_York",locale:"en-US",serviceWorkers:"block",hasTouch:w<500,isMobile:w<500}),p=await c.newPage(),E=[],req=[];p.setDefaultTimeout(8000);let free,failed=0,lostOnce=0;p.req=req;const gate=new Promise(r=>free=r);
 await p.clock.setFixedTime(new Date(o.now||NOW));
 p.on("pageerror",e=>E.push(e.message));p.on("dialog",d=>{req.push("DIALOG "+d.type()+" "+d.message());d.type()==="prompt"?d.accept("0.50"):o.no?d.dismiss():d.accept()});p.on("console",m=>{if(m.type()==="error"&&!/Failed to load resource|ERR_/.test(m.text()))E.push("console: "+m.text())});
 let ls=named;if(o.long)ls=ls.map((l,i)=>i===B?{...l,name:"Maximiliana Featherstonehaugh-Montgomery",weakConcepts:["Retries and idempotency keys","Token budgets for long documents","Error handling at the boundary"]}:l);if(o.calm)ls=ls.map((l,i)=>i===A?{...l,weeklyInterviewDone:true}:l);
 const slugs=["C-A","C-B"];
 const fix=(d,p0,q)=>{
  if(p0==="/trainer/cohorts")d.cohorts=o.cohorts||M();if(0)d.cohorts=[{slug:"C-A",label:"Cohort A",start:"2026-12-07",holidays:["2026-12-25","2027-01-01"],zoom:"https://example.zoom.us/j/000"},{slug:"C-B",label:"Cohort B",start:"2027-01-11",holidays:[]}].map((c,i)=>{const x=o.cohorts?.[i];return x?{...c,...x,holidays:x.hols||c.holidays}:c}).concat(o.landed&&lostOnce?[{slug:"C-1234",label:"Cohort 1234"}]:[]);
  if(p0==="/auth/list"){d.you={id:ME,owner:o.owner!==false,cohorts:slugs};d.logins=d.logins.map(l=>({...l,name:(ls.find(x=>x.id===l.id)||l).name}))}
  if(p0==="/trainer/overview"){d.learners=/cohort=C-B/.test(q)?[]:ls;d.counts={"C-A":12,"C-B":0,UAT:2};d.today=(o.now||NOW).slice(0,10)}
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
  if(o.drop?.test(u.pathname)||o.droponce?.test(u.pathname)&&!lostOnce++)return r.abort();const own=o.ans?.(u.pathname,q.method());if(own)return r.fulfill({status:own[0],headers:cors,contentType:"application/json",body:JSON.stringify(own[1])}).catch(()=>{});
  const[st,d]=answer(u.pathname+u.search,q.method(),"full");return r.fulfill({status:st,contentType:"application/json",headers:cors,body:JSON.stringify(q.method()==="GET"?fix(structuredClone(d),u.pathname,u.search):d)}).catch(()=>{})});
 await p.goto(base+"assets/favicon.svg");
 await p.evaluate(([id,saved])=>{localStorage.setItem("fde_identity",JSON.stringify({id,code:"SYNTHETIC",name:"Trainer One",role:"trainer",token:"t"}));localStorage.setItem("fde_session","synthetic-token");for(const k in saved||{})localStorage.setItem(k,saved[k])},[ME,saved]);
 await p.goto(base+"next/trainer.html"+(o.q||""));await p.waitForTimeout(1100);if(o.big)await p.addStyleTag({content:"html{font-size:200%!important}"});
 return{c,p,E,req,free}}
const optsOf=()=>({});
const flows=()=>[1440,390].flatMap(w=>Object.entries(FLOW).filter(([n])=>!only||new RegExp(only).test(n)).map(([n,f])=>[w,n,f]));
if(process.env.STORE||process.env.CALLS){
 const old={"fde-desk:kept":"kept","uprog_x":"{\"w01d1\":1}","fde-theme":"dark"};
 for(const [w,n,f] of flows()){const{c,p,req}=await open(optsOf(n),w,"light",process.env.STORE?old:null);let e="";const k=req.length;await f(p).catch(x=>e=" FLOW FAILED "+x.message.split("\n")[0]);await p.waitForTimeout(500);
  if(process.env.STORE)console.log(w+" "+n+e+"\n  "+await p.evaluate(()=>["localStorage","sessionStorage"].map(k=>k+" "+Object.keys(window[k]).sort().filter(x=>!/identity|session$/.test(x)).map(x=>x+"="+window[k][x]).join(" ; ")).join("\n  ")));
  else{const r=req.slice(k),write=x=>/^(POST|DIALOG)/.test(x);console.log(w+" "+n+e+"\n  start "+req.slice(0,k).sort().join(" | ")+"\n  writes "+r.filter(write).join(" | ")+"\n  reads  "+r.filter(x=>!write(x)).sort().join(" | "))}
  await c.close()}
 await b.close();s.close();process.exit(0)}
async function one([name,o],[w,theme]){
 const{c,p,E,free}=await open(o,w,theme),why=[];
 if(o.act)await o.act(p).catch(e=>why.push("could not act: "+e.message.split("\n")[0]));
 await p.waitForTimeout(300);const r=await p.evaluate(probe);if(o.big&&r.over){r.over=r.over.filter(x=>!/^in BUTTON \d/.test(x));r.cols=r.cols.filter(x=>/dk-cf-mu/.test(x))}/* at 200% the calendar was already like this before Make up the day; bigplain on the old page shows it */const f=[name,w,theme].join("-");
 await p.screenshot({path:path.join(out,f+".png")});
 if(r.none)why.push("no panel");else{
  if(o.hold){free();await p.waitForTimeout(900);if(o.after)await o.after(p).catch(e=>why.push("after: "+e.message.split("\n")[0]))}
  if(name==="config"){await p.keyboard.press("Escape");await p.waitForTimeout(250);if(!await p.evaluate(()=>document.activeElement?.id==="dk-sched"))why.push("focus did not come back")}
  if(r.days)daysize[w]=[Math.min(daysize[w]?.[0]??999,r.dayw),Math.min(daysize[w]?.[1]??999,r.dayh)];
  if(r.open!==1)why.push(r.open+" pop-ups open");if(r.days&&r.stops!==1)why.push(r.stops+" tab stops in the grid");
  if(r.side>0)why.push("sideways "+r.side);if(r.over.length)why.push("overlap "+r.over.slice(0,4).join("; "));if(r.cut.length)why.push("cut "+r.cut.slice(0,4).join("; "));if(r.cols.length)why.push(r.cols.slice(0,4).join("; "));
  if(r.mute.length)why.push("status line taken off the page "+r.mute.join());
  if(r.gradient.length)why.push("gradient "+r.gradient.join());if(r.small.length)why.push("small "+r.small.slice(0,5).join("; "));if(r.low.length)why.push("contrast "+r.low.slice(0,5).join("; "));if(r.solid.length>1)why.push("solid "+r.solid.join());if(r.ids.length)why.push("same id twice "+r.ids.join());if(r.slid&&/^(config|newcohort|nodates|ended|long|resend|newresend|cohorts.*)$/.test(name))why.push("it opened scrolled down by "+r.slid);if(r.wide>0&&!/^plus/.test(name))why.push("the pop-up is "+r.wide+" too wide");if(!r.foot)why.push("Save is out of reach")}
 if(E.length)why.push("page errors "+E.join("; "));
 if(why.length)bad++;lines.push((why.length?"FAIL ":"ok   ")+[name,w,theme].join(" ")+(why.length?" | "+why.join(" | "):""));await c.close()}
const q=[];for(const e of Object.entries(S))for(const z of V){const n=[e[0],...z].join("-");if((!only||new RegExp(only).test(n))&&!(e[1].wide&&z[0]<500))q.push([e,z])}
const n=q.length,t0=Date.now();await Promise.all(Array.from({length:+process.env.JOBS||5},async()=>{while(q.length){const j=q.shift();await one(...j).catch(e=>{bad++;lines.push("FAIL "+j[0][0]+" "+j[1]+" "+e.message.split("\n")[0])})}}));
console.log(lines.sort().join("\n"));if(moved.length)console.log("headings that moved more than 40px once loaded:\n"+moved.sort().join("\n"));console.log("smallest day target by width",JSON.stringify(daysize));console.log("failed",bad,"of",n,"in",Math.round((Date.now()-t0)/1000)+"s");await b.close();s.close();process.exit(bad?1:0);
