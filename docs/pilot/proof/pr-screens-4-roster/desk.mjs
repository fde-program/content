// The trainer desk's shell and Roster in every state, service stubbed in the browser. Nothing leaves this machine.
//   . .audit-release/screens/env.sh; node .audit-release/screens/r19/desk.mjs [filter]
//   ROOT=<dir> CALLS=1: print the requests each flow makes, with bodies. STORE=1: print what the page saved after each flow.
//   Run both on the old and the new page and compare.
import http from "http";import fs from "fs";import path from "path";
import {answer,learners as BASE,browser as b} from "../desk-fixtures.mjs";
const here=import.meta.dirname,root=path.resolve(process.env.ROOT||path.join(here,"../../..")),out=path.join(here,process.env.OUT||"p"),only=process.argv[2]||"";fs.mkdirSync(out,{recursive:true});
const T={html:"text/html",js:"text/javascript",css:"text/css",svg:"image/svg+xml",json:"application/json",mjs:"text/javascript"};
const s=http.createServer((q,r)=>{const f=path.join(root,decodeURIComponent(q.url.split("?")[0]));if(!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end()}r.writeHead(200,{"content-type":T[f.split(".").pop()]||"application/octet-stream"});r.end(fs.readFileSync(f))}).listen(0,"127.0.0.1");
await new Promise(r=>s.on("listening",r));
const base="http://127.0.0.1:"+s.address().port+"/",ME="28".repeat(16),hx=i=>(i+1).toString(16).padStart(2,"0").repeat(16);
const NAMES=["Avery Example","Jordan Sample","Casey Demo","Riley Test","Morgan Mock","Taylor Trial","Alex Placeholder","Sam Fixture","Drew Specimen","Jamie Dummy","Robin Stub","Quinn Pattern"];
const named=BASE.map((l,i)=>({...l,name:NAMES[i]}));
const more=(n,from,cohort,f)=>Array.from({length:n},(_,i)=>({...named[(i*5)%9],id:hx(from+i),name:["Lee","Kai","Noa","Ren","Sky","Ash","Bo","Cam","Dee","Eli","Fay","Gus","Hal"][i%13]+" "+["Alpha","Bravo"][i%2],cohort,...f(i)}));
const fine=named.map((l,i)=>({...l,furthestDay:13,furthestOpened:13,daysOpened:[],dayPct:{},lastActive:"2026-12-23",weeklyInterviewDone:true}));
const LONG=["Maximiliana Featherstonehaugh-Montgomery","Bartholomew Wolfeschlegelsteinhausen","Christodoulopoulos-Vandenberg Anastasia"];
const until=(re,n)=>async p=>{await p.waitForFunction(([x,q])=>new RegExp(x).test(document.querySelector(q||"#tr-app")?.innerText||""),[re.source,n],{timeout:6000})};
const click=q=>async p=>{await p.locator(q).locator("visible=true").first().click();await p.waitForTimeout(250)},then=(...f)=>async p=>{for(const x of f)await x(p)};
const pick=v=>async p=>{await p.selectOption("#dk-cohort",v);await p.waitForTimeout(400)};
const say=(ok,w)=>{if(!ok)throw new Error(w)};
const A={cohorts:["C-A"]},NAMED={C:/./};
const S={
 admin:{owner:true}, trainer:A,
 multi:{owner:true,two:true,act:pick("__all")}, many:{two:true,act:pick("__all")},
 holiday:{...A,now:"2026-12-25"}, afterholiday:{...A,now:"2026-12-29"}, monday:{...A,now:"2026-12-21"},
 empty:{...A,ls:[]}, full:{...A,ls:named.concat(more(13,60,"C-A",i=>({furthestDay:i<8?12:13-i%3,furthestOpened:0,daysOpened:[],dayPct:{},lastActive:"2026-12-23"})))},
 crowd:{...A,ls:more(25,60,"C-A",()=>({furthestDay:12,furthestOpened:0,daysOpened:[],dayPct:{},lastActive:"2026-12-23"}))},
 long:{...A,ls:named.map((l,i)=>i<3?{...l,name:LONG[i]}:l),label:"Cohort Alpha for the Northern Regional Delivery Centre"},
 calm:{...A,ls:fine,quiet:true}, loading:{...A,hold:true}, slowall:{...A,holdAll:true}, error:{...A,fail:/overview/}, errorall:{...A,fail:/cohorts|overview/}, expired:{...A,fail:/overview/,code:403},
 retry:{...A,fail:/overview/,act:async p=>{p.o.fail=null;await click("[data-again]")(p);await until(/needs? you/)(p)}},
 back:{...A,act:then(click('[data-go="-1"]'),async p=>say(await p.evaluate(()=>document.activeElement.matches('[data-go="1"]')),"focus did not move to the arrow that still works"))},
 far:{...A,act:click('[data-go="far"]')},
 filteropen:{...A,act:click("#ov-flt")}, filteron:{...A,act:then(click("#ov-flt"),async p=>{await p.selectOption("#ovf-pace","behind");await p.selectOption("#ovf-work","back");await p.keyboard.press("Escape");await p.waitForTimeout(150);say(await p.evaluate(()=>document.activeElement.id==="ov-flt"),"Escape lost focus")},until(/Filter, 2 on/))},
 nomatch:{...A,act:async p=>{await click("#ov-flt")(p);await p.selectOption("#ovf-pace","on");await p.selectOption("#ovf-act","quiet");await p.keyboard.press("Escape")}},
 owes:{...A,act:click('[data-roster="due"]')},
 week1:{...A,start:"2026-12-21"}, nodates:{...A,start:""}, notstarted:{...A,start:"2027-01-11"}, nocohorts:{cohorts:[],ls:[]},
 noleads:{...A,fail:/leads\/(scope|esc)/},
 leadfail:{...A,fail:/escalations/,act:until(/Client lead flags couldn/)}, leadfailcalm:{...A,ls:fine,quiet:true,fail:/escalations/,act:until(/Not everything was checked/)},
 prfail:{...A,fail:/final-prs/,act:until(/Pull requests couldn/)}, checking:{...A,holdRe:/leads\/(scope|esc)|final-prs/,act:until(/Still checking/)}, checkingcalm:{...A,ls:fine,quiet:true,holdRe:/leads\/(scope|esc)/,act:until(/Checking who needs you/)},
 cohortsfail:{...A,fail:/cohorts/,act:until(/The cohorts couldn/)}, weekend:{...A,now:"2026-12-19",act:async p=>say(!await p.locator(".is-today").count(),"a weekend marked a class day")},
 holidaymonday:{...A,now:"2026-12-21",hols:["2026-12-21"],act:async p=>say(await p.locator(".dk-hol.is-today").count()===1,"the day off is not marked today")},
 allhidden:{...A,hide:()=>true,act:async p=>{await until(/Everyone in this cohort is hidden/)(p);say(await p.locator(".dk-nd").evaluate(n=>{const i=n.querySelector(".dk-nd-in"),b=i.querySelector("button");return i.scrollHeight<=i.clientHeight+1&&b.getBoundingClientRect().height>=44}),"the flag is cut off")}}, hiddenflag:{...A,hide:i=>i===6,act:until(/hidden from the desk/)}, rowtip:{...A,act:async p=>{await p.locator(".dk-nd [data-focus]").first().hover();await p.waitForTimeout(150);say(await p.locator("#dk-tipbox").isVisible(),"no details on hover")}},
 usage:{owner:true,act:click("#tab-ai")}, facts:{owner:true,act:click("#tab-facts")}, logins:{owner:true,act:click("#tab-logins")}, adminpage:{owner:true,act:click("#tab-admin")},
 configure:{...A,act:click("#dk-sched")}, announce:{...A,act:click("#dk-banner")}, panel:{...A,act:click(".dk-nd [data-open]")},
};
const V=[[1920,"light"],[1440,"light"],[1024,"light"],[768,"light"],[390,"light"],[320,"light"],[1440,"dark"],[390,"dark"]];
const probe=()=>{
 const vis=e=>e.checkVisibility({visibilityProperty:true,opacityProperty:true})&&e.getClientRects().length&&!e.closest(".vh,[inert]"),dlg=document.querySelector("dialog[open]"),scope=dlg||document,$$=(q,r=scope)=>[...r.querySelectorAll(q)].filter(vis),box=e=>{const r=e.getBoundingClientRect();return{l:r.left,r:r.right,t:r.top,b:r.bottom,w:r.width,h:r.height}};
 const seenBox=e=>{let r=box(e);for(let p=e.parentElement;p;p=p.parentElement){const c=getComputedStyle(p);if(/auto|scroll|hidden|clip/.test(c.overflowX+c.overflowY)){const q=box(p);r={l:Math.max(r.l,q.l),r:Math.min(r.r,q.r),t:Math.max(r.t,q.t),b:Math.min(r.b,q.b)}}}r.w=r.r-r.l;r.h=r.b-r.t;return r};
 const hit=(a,c)=>Math.min(a.r,c.r)-Math.max(a.l,c.l)>1&&Math.min(a.b,c.b)-Math.max(a.t,c.t)>1,over=[],name=e=>(e.id||e.className?.baseVal||e.className||e.tagName)+" "+e.textContent.trim().slice(0,24);
 const group=(n,l)=>l.forEach((e,i)=>l.slice(i+1).forEach(x=>{if(!e.contains(x)&&!x.contains(e)&&hit(seenBox(e),seenBox(x)))over.push(n+": "+name(e)+" / "+name(x))}));
 group("bar",$$(".dk-bar [role=tab],.dk-tools>*"));group("week",$$(".dk-week-row>*,.dk-flt>.btn"));group("top",$$(".dk-nd,.dk-boards"));group("circles",$$(".dk-bd .dk-lc"));group("days",$$(".dk-days .dk-dh"));group("board",$$(".dk-far,.dk-wl,.dk-lc"));group("needs",$$(".dk-nd-r"));group("key",$$(".dk-key>*"));group("parts",$$(".dk-head,#tr-desk,#ov-part,#du-card"));
 $$(".dk-col").forEach(c=>{const k=box(c);$$(".dk-lc,.dk-dh b,.dk-dh span",c).forEach(e=>{const r=box(e);if(r.r>k.r+8||r.l<k.l-8)over.push("out of its day: "+name(e))})});
 const cut=[];$$("main button,main h2,main h3,main b,main span,main p,main td,main th,dialog *").forEach(e=>{if(e.scrollWidth>e.clientWidth+1&&e.clientWidth&&getComputedStyle(e).textOverflow!=="ellipsis"&&/hidden|clip/.test(getComputedStyle(e).overflowX)&&e.tagName!=="INPUT")cut.push(name(e))});
 const inMain=$$(dlg?"*":"main *");
 const lum=c=>{const a=c.map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4});return .2126*a[0]+.7152*a[1]+.0722*a[2]},cv=document.createElement("canvas").getContext("2d",{willReadFrequently:true}),rgb=s=>{cv.clearRect(0,0,1,1);cv.fillStyle=s;cv.fillRect(0,0,1,1);const d=cv.getImageData(0,0,1,1).data;return[d[0],d[1],d[2],d[3]/255]};
 const bg=e=>{const st=[];for(let p=e;p;p=p.parentElement){const c=rgb(getComputedStyle(p).backgroundColor);if(c[3])st.push(c);if(c[3]===1)break}let o=[255,255,255];st.reverse().forEach(c=>o=o.map((v,i)=>v*(1-c[3])+c[i]*c[3]));return o};
 const low=[];inMain.forEach(e=>{if(e.closest("svg,[disabled],[aria-disabled=true]")||![...e.childNodes].some(n=>n.nodeType===3&&n.data.trim()))return;const q=bg(e),f=rgb(getComputedStyle(e).color),g=f.slice(0,3).map((v,i)=>v*f[3]+q[i]*(1-f[3])),a=lum(g),z=lum(q),c=(Math.max(a,z)+.05)/(Math.min(a,z)+.05);if(c<4.5)low.push(name(e)+" "+c.toFixed(2))});
 const small=$$(dlg?"a,button,input,select":"main a,main button,main summary,main select,main input,main textarea").filter(e=>!e.matches("p a,input[type=radio],input[type=checkbox]")).map(e=>{const r=box(e),q=getComputedStyle(e,"::after");if(e.matches(".rt .linkish")&&q.position==="absolute"){r.w=Math.max(r.w,parseFloat(q.width)||0);r.h=Math.max(r.h,parseFloat(q.height)||0)}return[e,r]}).filter(([e,r])=>r.h<43.5||r.w<43.5).map(([e,r])=>name(e)+" "+Math.round(r.w)+"x"+Math.round(r.h));
 const cols=$$(innerWidth<1000?".dk-nd-in,.dk-bd-scroll":".dk-nd-in,.dk-bd-scroll,.tbl-wrap").filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.className+" scrolls sideways "+(e.scrollWidth-e.clientWidth));
 return{side:Math.max(document.documentElement.scrollWidth-innerWidth,...inMain.map(e=>Math.round(seenBox(e).r-innerWidth))),over,cut,cols,low:[...new Set(low)],small:[...new Set(small)],solid:$$(dlg?".btn-primary":"main .btn-primary").map(e=>e.textContent.trim()),
  gradient:inMain.filter(e=>!e.closest(".dk-ticks,dialog")&&/gradient/.test(getComputedStyle(e).backgroundImage)).map(name),h1:document.querySelectorAll("h1").length,
  boxes:[".dk-bar",".dk-tools",".dk-wk",".dk-bd-scroll",".dk-nd",".dk-key","#ov-tbl"].map(q=>{const e=document.querySelector(q);if(!e||!e.getClientRects().length)return q;const r=box(e);return q+" "+[r.l,r.t,r.w].map(Math.round).join()})}};
// Flows that work on the old page and the new one. Every write goes to the stub.
const tab=n=>async p=>{await p.evaluate(()=>scrollTo(0,0));await p.click("#tab-"+n);await p.waitForTimeout(500)};
const show=async(p,q)=>{if(!await p.locator(q).isVisible())await click("#ov-flt")(p)};
const FLOW={
 load:async()=>{}, all:pick("__all"), other:pick("C-B"), back:async p=>{const x=p.locator('[data-go="-1"]');if(await x.count())await x.click()},
 needs:click('#tr-desk [data-open="'+hx(6)+'"]'), rowname:click("#ov-body [data-open]"), prcell:click("#ov-body .fp-cell"),
 filter:async p=>{await show(p,"#ovf-pace");for(const [k,v] of [["pace","behind"],["act","quiet"],["iv","due"],["work","back"]])await p.selectOption("#ovf-"+k,v);await p.check("#ovf-hid")},
 owes:click('[data-roster="due"]'), usage:tab("ai"), facts:tab("facts"), logins:tab("logins"), admin:tab("admin"),
 configure:click("#dk-sched"), dates:async p=>{await click("#dk-sched")(p);await p.fill("#dk-zoom","https://example.zoom.us/j/1");await click('#dk-sched-dlg [data-d="2026-12-30"]')(p);await click('#dk-s-form [type="submit"]')(p);await p.waitForTimeout(500)},
 announce:async p=>{await click("#dk-banner")(p);await p.fill("#dk-bn-title","Class starts at ten");await click('#dk-banner-dlg [type="submit"]')(p);await p.waitForTimeout(500)},
 ...Object.fromEntries(["hide","revoke"].map(k=>[k,async p=>{await click('#ov-body [data-open="'+hx(6)+'"]')(p);await click("#dk-tb-access")(p);await click('#dk-learner [data-do="'+k+'"]')(p);await p.waitForTimeout(500)}])),
 allthenone:async p=>{await pick("__all")(p);await pick("C-A")(p)},
 error:async()=>{}, trainerload:async()=>{},
};
let bad=0;const lines=[];
async function open(o,w,theme,saved){
 const c=await b.newContext({viewport:{width:w,height:w<500?(w<350?640:844):w>1500?1080:900},colorScheme:theme,timezoneId:"America/New_York",locale:"en-US",serviceWorkers:"block",hasTouch:w<500,isMobile:w<500}),p=await c.newPage(),E=[],req=[];p.o={...o};p.setDefaultTimeout(8000);let free;const gate=new Promise(r=>free=r);
 const today=o.now||"2026-12-23";await p.clock.setFixedTime(new Date(today+"T17:00:00Z"));
 p.on("pageerror",e=>E.push(e.message));p.on("dialog",d=>{req.push("DIALOG "+d.message());d.accept()});p.on("console",m=>{if(m.type()==="error"&&!/Failed to load resource|ERR_/.test(m.text()))E.push("console: "+m.text())});
 const ls=o.ls||named.concat(o.two?more(6,90,"C-B",i=>({furthestDay:[2,3,1,2,3,3][i],furthestOpened:0,daysOpened:[],dayPct:{},lastActive:i===2?"2026-12-18":"2026-12-23"})):[]),slugs=o.cohorts||["C-A","C-B"];
 const fix=(d,p0,q)=>{const only=x=>/cohort=(C-\w)/.test(q)?x.filter(l=>l.cohort===/cohort=(C-\w)/.exec(q)[1]):x.filter(l=>slugs.includes(l.cohort));
  if(p0==="/trainer/cohorts")d.cohorts=[{slug:"C-A",label:o.label||"Cohort A",start:"start" in o?o.start:"2026-12-07",holidays:o.hols||["2026-12-25"],zoom:"https://example.com/z"},{slug:"C-B",label:"Cohort B",start:o.two?"2026-12-21":"2027-01-11",holidays:["2026-12-25"]}].filter(x=>slugs.includes(x.slug));
  if(p0==="/auth/list"){d.you={id:ME,owner:!!o.owner,cohorts:slugs};d.logins=d.logins.map(l=>({...l,name:(ls.find(x=>x.id===l.id)||l).name})).filter(l=>l.role!=="learner"||ls.length)}
  if(p0==="/trainer/overview"){d.today=today;d.learners=only(ls);d.counts={};ls.forEach(l=>d.counts[l.cohort]=(d.counts[l.cohort]||0)+1)}
  if(o.hide&&p0==="/trainer/hidden")d.hidden=ls.filter((l,i)=>o.hide(i)).map(l=>l.id);
  if(o.quiet&&/scope-changes/.test(p0))d.changes=[];if(o.quiet&&/escalations/.test(p0))d.escalations=[];if(o.quiet&&/final-prs/.test(p0))d.learners.forEach(l=>{if(l.final)l.final.state="merged"});
  return d};
 await c.route("**/*",async r=>{const q=r.request(),u=new URL(q.url());if(u.href.startsWith(base))return r.continue();if(!u.host.endsWith("workers.dev"))return r.abort();
  const cors={"access-control-allow-origin":"*","access-control-allow-headers":"*","access-control-allow-methods":"*"};if(q.method()==="OPTIONS")return r.fulfill({status:204,headers:cors});
  req.push(q.method()+" "+u.pathname+u.search+(q.postData()?" "+q.postData():""));
  if((o.hold&&!/cohorts/.test(u.pathname))||o.holdAll||o.holdRe?.test(u.pathname))await gate;
  if(p.o.fail?.test(u.pathname))return r.fulfill({status:o.code||500,headers:cors,contentType:"application/json",body:'{"ok":false,"error":"stub_error"}'}).catch(()=>{});
  const[st,d]=answer(u.pathname+u.search,q.method(),"full");return r.fulfill({status:st,contentType:"application/json",headers:cors,body:JSON.stringify(q.method()==="GET"?fix(structuredClone(d),u.pathname,u.search):d)}).catch(()=>{})});
 await p.goto(base+"assets/favicon.svg");
 await p.evaluate(([id,saved])=>{localStorage.setItem("fde_identity",JSON.stringify({id,code:"SYNTHETIC",name:"Trainer One",role:"trainer",token:"t"}));localStorage.setItem("fde_session","synthetic-token");for(const k in saved||{})localStorage.setItem(k,saved[k])},[ME,saved]);
 await p.goto(base+"next/trainer.html");await p.waitForTimeout(o.hold||o.holdAll?900:1100);
 return{c,p,E,req,free}}
const flows=()=>[1440,390].flatMap(w=>Object.entries(FLOW).filter(([n])=>!only||new RegExp(only).test(n)).map(([n,f])=>[w,n,f]));
const optsOf=n=>n==="error"?{owner:true,fail:/overview/}:n==="trainerload"?A:{owner:true};
if(process.env.STORE){
 const old={"fde-desk:kept":"kept","uprog_x":"{\"w01d1\":1}","fde-theme":"dark"};
 for(const [w,n,f] of flows()){const{c,p}=await open(optsOf(n),w,"light",old);let e="";await f(p).catch(x=>e=" FLOW FAILED "+x.message.split("\n")[0]);await p.waitForTimeout(400);
  console.log(w+" "+n+e+"\n  "+await p.evaluate(()=>["localStorage","sessionStorage"].map(k=>k+" "+Object.keys(window[k]).sort().filter(x=>!/identity|session$/.test(x)).map(x=>x+"="+window[k][x]).join(" ; ")).join("\n  ")));await c.close()}
 await b.close();s.close();process.exit(0)}
if(process.env.CALLS){
 for(const [w,n,f] of flows()){const{c,p,req}=await open(optsOf(n),w,"light");let e="";const k=req.length;await f(p).catch(x=>e=" FLOW FAILED "+x.message.split("\n")[0]);await p.waitForTimeout(400);console.log(w+" "+n+e+"\n  start "+req.slice(0,k).sort().join(" | ")+"\n  then  "+req.slice(k).join(" | "));await c.close()}
 await b.close();s.close();process.exit(0)}
async function one([name,o],[w,theme]){
 const{c,p,E,free}=await open(o,w,theme),why=[];
 if(o.act)await o.act(p).catch(e=>why.push("could not act: "+e.message.split("\n")[0]));
 await p.waitForTimeout(250);const r=await p.evaluate(probe),f=[name,w,theme].join("-");
 await p.screenshot({path:path.join(out,f+".png"),fullPage:!/configure|announce|panel/.test(name)});
 if(o.hold||o.holdAll){free();await p.waitForTimeout(1200);const z=await p.evaluate(probe),n=v=>(v.match(/-?\d+(?=,|$)/g)||[]).map(Number);r.boxes.forEach((x,i)=>{const a=n(x),d=n(z.boxes[i]);if(a.length!==d.length||a.some((v,k)=>Math.abs(v-d[k])>=2))if(!(w<1200&&/dk-(bd|key)|ov-tbl/.test(x))&&x!==".dk-wk"&&!(o.holdAll&&/dk-tools/.test(x)))why.push("moved "+x+" -> "+z.boxes[i])})}
 // Another tab, the learner panel and the dialogs are later pull requests; only the shell is held to the size and contrast rules there.
 const later=/^(usage|facts|logins|adminpage|configure|announce|panel)$/.test(name);
 if(E.length)why.push("page errors "+E.join("; "));if(r.side>0)why.push("sideways "+r.side);if(r.over.length)why.push("overlap "+r.over.slice(0,4).join("; "));if(r.cut.length)why.push("cut "+r.cut.slice(0,4).join("; "));if(r.h1!==1)why.push("h1 "+r.h1);
 if(r.cols.length&&!later&&!(name==="long"&&w<1200))why.push(r.cols.join("; "));if(r.gradient.length)why.push("gradient "+r.gradient.join());
 if(!later){if(r.small.length)why.push("small "+r.small.slice(0,5).join("; "));if(r.low.length)why.push("contrast "+r.low.slice(0,5).join("; "));if(r.solid.length>1)why.push("solid "+r.solid.join())}
 if(why.length)bad++;lines.push((why.length?"FAIL ":"ok   ")+[name,w,theme].join(" ")+(why.length?" | "+why.join(" | "):""));await c.close()}
const q=[];for(const e of Object.entries(S))for(const z of V){const n=[e[0],...z].join("-");if(!only||new RegExp(only).test(n))q.push([e,z])}
const n=q.length,t0=Date.now();await Promise.all(Array.from({length:+process.env.JOBS||5},async()=>{while(q.length){const j=q.shift();await one(...j).catch(e=>{bad++;lines.push("FAIL "+j[0][0]+" "+j[1]+" "+e.message.split("\n")[0])})}}));
console.log(lines.sort().join("\n"));console.log("failed",bad,"of",n,"in",Math.round((Date.now()-t0)/1000)+"s");await b.close();s.close();process.exit(bad?1:0);
