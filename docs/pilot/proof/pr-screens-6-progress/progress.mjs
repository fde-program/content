// Your progress in every state, service stubbed in the browser. Nothing leaves this machine.
//   . screens/env.sh; ROOT=<dir> node screens/r22/progress.mjs [filter]
//   CALLS=1: only the requests each flow makes.  STORE=1: only what each flow leaves in the browser.
import http from "http";import fs from "fs";import path from "path";import {chromium} from "playwright";
const here=import.meta.dirname,root=path.resolve(process.env.ROOT||path.join(here,"../../../.claude/worktrees/progress")),out=path.join(here,"p"),only=process.argv[2]||"";fs.mkdirSync(out,{recursive:true});
const T={html:"text/html",js:"text/javascript",css:"text/css",svg:"image/svg+xml",json:"application/json",mjs:"text/javascript"};
const s=http.createServer((q,r)=>{const f=path.join(root,decodeURIComponent(q.url.split("?")[0]));if(!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end()}r.writeHead(200,{"content-type":T[f.split(".").pop()]||"application/octet-stream"});r.end(fs.readFileSync(f))}).listen(0,"127.0.0.1");
await new Promise(r=>s.on("listening",r));
const base="http://127.0.0.1:"+s.address().port+"/next/",b=await chromium.launch({executablePath:process.env.CHROME_PATH});
const tok=Buffer.from(JSON.stringify({sub:"lg_synthetic",role:"learner",exp:Date.parse("2027-12-01")})).toString("base64url")+".sig";
const t=Date.parse("2026-12-23T17:00:00Z"),REPO="fde-program/avery-example-fork";
const PR=(n,o={})=>({number:n,title:"Claim intake "+n,base:"dev",head:"feature-"+n,url:`https://github.com/${REPO}/pull/${n}`,final:false,...o});
const FIN=(n,o={})=>PR(n,{title:"Week 3 delivery",base:"main",head:"dev",final:true,...o}),SIDE=n=>PR(n,{title:"Show what is missing",base:"main",head:"show-missing"});
const cx=(o={})=>({ok:true,configured:true,usedToday:false,finalUsed:false,pulls:[PR(12)],...o});
const wk=(w,total,done,n,pr)=>({week:w,client:{key:"juniper",name:"Juniper Vale"},ask:{title:"Ask "+w},pr:pr?{number:w*5,title:"Week "+w,state:pr,url:`https://github.com/${REPO}/pull/${w*5}`}:null,ai:{n},tickets:{total,done}});
const ai=(usd,n,paused=null)=>({metered:true,today:{usd,n},limit:1,paused,trend:[]});
const prog=(o={})=>({ok:true,week:3,cloud:"aws",weeks:[wk(1,6,6,41,"merged"),wk(2,5,5,52,"merged"),wk(3,3,1,9)],forks:[{client:"juniper",repo:REPO,read:true,readable:true}],codex:{available:false},ai:ai(.86,96),dayPct:{},...o});
const rep=(o={})=>({ok:true,report:{week:"2026-W51",generatedAt:"2026-12-18T23:30:00Z",focus:["Retries","Writing acceptance criteria"],actionItems:["Add jitter to the retries in your API client","Rewrite one ticket so each line can be checked"],...o}});
const DAYS=n=>Object.fromEntries(Array.from({length:n},(_,i)=>["w"+String(Math.floor(i/5)+1).padStart(2,"0")+"d"+(i%5+1),"completed"]));
const press=q=>async p=>{const e=p.locator(q).first();await e.scrollIntoViewIfNeeded();await e.click();await p.waitForTimeout(250)};
const both=(...f)=>async p=>{for(const x of f)await x(p)},F=press("#pg-final"),CHECK=press("#pg-final-box [data-check]");
// the send button does nothing for its first second
const GO=async p=>{await p.waitForTimeout(1050);await press("#pg-final-box [data-go]")(p)};
const S={
 mid:{},loading:{hold:1},failed:{status:{"/me/progress":500,"/me/report":500,"/me/codex-review":500}},"failed-new":{days:0,uprog:500,wait:9000,status:{"/me/progress":500,"/me/report":500,"/me/codex-review":500}},out:{who:null},
 first:{days:0,rep:{ok:true,report:null},prog:prog({week:1,cloud:null,weeks:[wk(1,0,0,0)],ai:ai(0,0)}),cx:cx({pulls:[]})},
 "ai-low":{prog:prog({ai:ai(.24,31)})},"ai-over":{prog:prog({ai:ai(1.02,140)})},paused:{prog:prog({ai:ai(1,140,{reason:"daily_cap"})})},unmetered:{prog:prog({ai:{metered:false}})},
 noreport:{rep:{ok:true,report:null}},
 long:{rep:rep({focus:Array.from({length:6},(_,i)=>"Focus "+(i+1)+": write acceptance criteria that a reviewer can check without asking you what a word means"),actionItems:Array.from({length:12},(_,i)=>("Item "+(i+1)+". "+"Rewrite the ticket so each line can be checked, then run the check. ".repeat(7)).slice(0,400))}),cx:cx({pulls:[PR(12,{title:"Averyveryverylongunbrokenpullrequesttitlethatneverstops_and_goes_on_and_on".repeat(2)}),SIDE(14)]})},
 done:{prog:prog({weeks:[wk(1,6,6,41,"merged"),wk(2,5,5,52,"merged"),wk(3,3,3,9,"merged")]}),cx:cx({finalUsed:true,final:{pr:16,at:"2026-12-22T15:00:00Z"},pulls:[]})},
 fold:{act:press("#pg-sections summary")},
 "final-shut":{},"final-none":{act:F},"final-side":{cx:cx({pulls:[PR(12),SIDE(14)]}),act:F},"final-sides":{cx:cx({pulls:[SIDE(14),SIDE(15)]}),act:F},
 "final-ready":{cx:cx({pulls:[PR(12),FIN(16)]}),act:F},"final-both":{cx:cx({pulls:[FIN(16),SIDE(14)]}),act:F},"final-several":{cx:cx({pulls:[FIN(16),FIN(18)]}),act:F},
 "final-used":{cx:cx({finalUsed:true,final:{pr:16,at:"2026-12-22T15:00:00Z"},pulls:[FIN(16)]}),act:F},"final-trainer":{cx:cx({finalUsed:true,final:{pr:16,at:"2026-12-22T15:00:00Z",byTrainer:true},pulls:[FIN(16)]}),act:F},
 "final-freed":{cx:cx({finalFreed:{pr:11},pulls:[FIN(16)]}),act:F},"final-link":{cx:cx({reason:"not_linked",pulls:[]}),act:F},"final-unread":{status:{"/me/codex-review":500},act:F},
 "noreport-ready":{rep:{ok:true,report:null},cx:cx({pulls:[FIN(16)]}),act:F},"reportoff-ready":{status:{"/me/report":500},cx:cx({pulls:[FIN(16)]}),act:F},
 "final-sent":{cx:cx({pulls:[FIN(16)]}),sets:1,act:both(F,GO)},"final-failed":{cx:cx({pulls:[FIN(16)]}),post:[409,{ok:false,error:"pr_not_open"}],act:both(F,GO)},
 "final-noanswer":{cx:cx({pulls:[FIN(16)]}),post:"abort",act:both(F,GO)},"final-noanswer-asked":{cx:cx({pulls:[FIN(16)]}),sets:1,post:"abort",act:both(F,GO)},
 "final-again":{cx:cx({pulls:[FIN(16)]}),post:"abort",act:both(F,GO,CHECK)},"final-again-several":{cx:cx({pulls:[FIN(16),FIN(18)]}),post:"abort",act:both(F,GO,CHECK)},
 "final-again-refused":{cx:cx({pulls:[FIN(16)]}),post:[429,{ok:false,error:"rate_limited"}],lost1:1,act:both(F,GO,CHECK,GO)},
 "final-gone":{cx:cx({pulls:[PR(12),FIN(16)]}),next:cx({usedToday:true,today:{pr:12},pulls:[PR(12),FIN(18)]}),act:both(F,press('[data-pr="12"]'))},
 "final-merged":{prog:prog({weeks:[wk(1,6,6,41,"merged"),wk(2,5,5,52,"merged"),wk(3,3,3,9,"merged")]}),cx:cx({pulls:[]}),act:F},
 "final-tab":{cx:cx({pulls:[FIN(16)]}),post:[409,{ok:false,error:"final_used",final:{pr:16,at:"2026-12-23T17:00:00Z"}}],act:both(F,GO)},
 "final-lostread":{cx:cx({pulls:[FIN(16)]}),post:"abort",then:404,act:both(F,GO)},
 "final-row-refused":{cx:cx({pulls:[FIN(16)]}),post:[409,{ok:false,error:"pr_not_open"}],slow:700,act:async p=>{await F(p);await GO(p);await F(p);await p.waitForTimeout(700)}},
 "daily-lost":{post:"abort",then:500,act:press('[data-pr="12"]')},
 "fork-unread":{prog:prog({forks:[{client:"juniper",repo:REPO,read:false}],weeks:[wk(1,6,6,41),wk(2,5,5,52),{...wk(3,3,1,9),tickets:{}}]})},partial:{prog:{ok:true,week:3,cloud:"aws"}},"record-off":{status:{"/me/progress":500}},
 over:{prog:prog({week:11,weeks:[...Array(9)].map((_,i)=>wk(i+1,5,5,40+i,"merged")).concat(wk(10,3,3,9,"merged"))}),days:50},
 "daily-asked":{cx:cx({usedToday:true,today:{pr:12}})},"report-off":{status:{"/me/report":500}}
};
const V=[[1920,"light"],[1440,"light"],[1024,"light"],[768,"light"],[390,"light"],[320,"light"],[1440,"dark"],[390,"dark"]];
const probe=()=>{
 const vis=e=>e.checkVisibility({visibilityProperty:true,opacityProperty:true})&&e.getClientRects().length&&!e.closest(".sr-only")&&!(e.closest("thead")&&innerWidth<640),$$=(q,r=document)=>[...r.querySelectorAll(q)].filter(vis),box=e=>{const r=e.getBoundingClientRect();return{l:r.left,r:r.right,t:r.top,b:r.bottom,w:r.width,h:r.height}};
 const hit=(a,c)=>Math.min(a.r,c.r)-Math.max(a.l,c.l)>1&&Math.min(a.b,c.b)-Math.max(a.t,c.t)>1,over=[],name=e=>(e.id||e.className?.baseVal||e.className||e.tagName)+" "+e.textContent.trim().slice(0,24);
 const group=(n,l)=>l.forEach((e,i)=>l.slice(i+1).forEach(x=>{if(!e.contains(x)&&!x.contains(e)&&hit(box(e),box(x)))over.push(n+": "+name(e)+" / "+name(x))}));
 group("cards",$$("#pg-body>.ld-blk,.pg-side>.ld-blk"));$$("#pg-head,.pg-row,.cx-row,.pg-notice,.pg-acts,.row-acts,.wl-top,.pg-step,.pg-rep,.pg-steps li,.rt tr,.rt td,.pg-tiles,.pg-meter,#pg-note").forEach(r=>group("row",[...r.children].filter(vis)));
 const inMain=$$("main *"),cut=[];inMain.forEach(e=>{if(e.closest("svg"))return;const c=getComputedStyle(e);if(e.scrollWidth>e.clientWidth+1&&e.clientWidth&&/hidden|clip|auto|scroll/.test(c.overflowX))cut.push(name(e));const p=e.closest(".ld-blk");if(p&&!e.closest(".tbl-wrap,.pg-fold")&&box(e).r>box(p).r+1)cut.push("leaves its card "+name(e))});
 const lum=c=>{const a=c.map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4});return .2126*a[0]+.7152*a[1]+.0722*a[2]},cv=document.createElement("canvas").getContext("2d",{willReadFrequently:true}),rgb=s=>{cv.clearRect(0,0,1,1);cv.fillStyle=s;cv.fillRect(0,0,1,1);const d=cv.getImageData(0,0,1,1).data;return[d[0],d[1],d[2],d[3]/255]};
 const bg=e=>{const st=[];for(let p=e;p;p=p.parentElement){const c=rgb(getComputedStyle(p).backgroundColor);if(c[3])st.push(c);if(c[3]===1)break}let o=[255,255,255];st.reverse().forEach(c=>o=o.map((v,i)=>v*(1-c[3])+c[i]*c[3]));return o};
 const con=(f,q)=>{const a=lum(f),z=lum(q);return(Math.max(a,z)+.05)/(Math.min(a,z)+.05)},low=[];
 inMain.forEach(e=>{if(e.closest("svg,[aria-disabled=true]")||![...e.childNodes].some(n=>n.nodeType===3&&n.data.trim()))return;const c=con(rgb(getComputedStyle(e).color).slice(0,3),bg(e));if(c<4.5)low.push(name(e)+" "+c.toFixed(2))});
 $$(".pg-flow text").forEach(e=>{const c=con(rgb(getComputedStyle(e).fill).slice(0,3),rgb(getComputedStyle(e.previousElementSibling).fill).slice(0,3));if(c<4.5)low.push("svg "+c)});$$(".pg-ic svg").forEach(e=>{const c=con(rgb(getComputedStyle(e).stroke).slice(0,3),bg(e));if(c<3)low.push("icon "+c)});
 const small=$$("main a,main button,main summary,main label").filter(e=>!e.matches("p a")).map(e=>[e,box(e)]).filter(([e,r])=>r.h<43.5||r.w<43.5).map(([e,r])=>name(e)+" "+Math.round(r.w)+"x"+Math.round(r.h));
 const strong=rgb(getComputedStyle(document.documentElement).getPropertyValue("--text")).join(),light=rgb(getComputedStyle(document.documentElement).getPropertyValue("--deck-ink")).join();
 const solid=$$("main .btn").filter(e=>{const c=rgb(getComputedStyle(e).backgroundColor).join();return c===strong||c===light||e.matches(".btn-primary")}).map(e=>e.textContent.trim());
 return{side:Math.max(document.documentElement.scrollWidth-innerWidth,...inMain.filter(e=>!e.closest(".tbl-wrap")).map(e=>Math.round(box(e).r-innerWidth))),over,cut:[...new Set(cut)],low:[...new Set(low)],small:[...new Set(small)],solid,gradient:inMain.filter(e=>/gradient/.test(getComputedStyle(e).backgroundImage)).map(name),text:document.querySelector("main").innerText}};
async function open(o,w,theme,seed){
 const who="who" in o?o.who:"learner",c=await b.newContext({viewport:{width:w,height:w<500?(w<350?640:844):w>1500?1080:900},colorScheme:theme,timezoneId:"America/New_York",hasTouch:w<500,isMobile:w<500}),p=await c.newPage(),E=[],req=[];p.setDefaultTimeout(8000);let free;const gate=new Promise(r=>free=r);let sent=null,posted=0;
 p.on("pageerror",e=>E.push(e.message));p.on("console",m=>{if(m.type()==="error"&&!/Failed to load resource|ERR_/.test(m.text()))E.push("console: "+m.text())});
 await c.route("**/*",async r=>{const q=r.request(),u=new URL(q.url());if(u.hostname==="127.0.0.1")return r.continue();const post=q.method()==="POST";if(q.method()!=="OPTIONS")req.push(q.method()+" "+u.pathname+u.search+(q.postData()?" "+q.postData():""));
  let status=(!post||u.pathname!=="/me/codex-review")&&o.status?.[u.pathname]||200,a;
  if(o.late&&u.pathname==="/uprog/get")await new Promise(k=>setTimeout(k,1500));
  if(o.hold&&/^\/(me\/(progress|report|codex-review)|uprog\/get)$/.test(u.pathname))await gate;
  if(u.pathname==="/me/codex-review"){if(post){posted=1;if(o.lost1&&!o.did){o.did=1;return r.abort()}if(o.slow)await new Promise(k=>setTimeout(k,o.slow));if(o.sets)sent=JSON.parse(q.postData()).pr;if(o.post==="abort")return r.abort();if(o.post){status=o.post[0];a=o.post[1]}else a={ok:true}}else{if(posted&&o.then)status=o.then;a=posted&&o.next||o.cx||cx();if(sent){const d={pr:sent,at:new Date(t).toISOString()};a=a.pulls.some(x=>x.number===sent&&x.final)?{...a,finalUsed:true,final:d}:{...a,usedToday:true,today:d}}}}
  else a={"/me/class-link":{ok:true,cohort:"2480",link:null},"/leads/unread":{ok:true,chat:0,email:0,lead:{name:"Dana Example"},client:{name:"Juniper Vale"}},"/me/progress":o.prog||prog(),"/me/report":o.rep||rep(),"/uprog/get":{ok:true,progress:DAYS(o.days??12)},"/notifications":{items:[],unread:0,next:null}}[u.pathname]||{ok:true};
  if(u.pathname==="/uprog/get"&&o.uprog)status=o.uprog;
  return r.fulfill({status,contentType:"application/json",headers:{"access-control-allow-origin":"*","access-control-allow-headers":"*"},body:JSON.stringify(status===200||o.post&&post?a:{ok:false})}).catch(()=>{})});
 if(who)await c.addInitScript(([i,tk])=>{if(!localStorage.getItem("fde_identity")){localStorage.setItem("fde_identity",i);localStorage.setItem("fde_session",tk)}},[JSON.stringify({code:"SYNTHETIC",name:"Avery Example",role:who}),tok]);
 if(seed)await c.addInitScript(d=>{for(const k in d)if(localStorage.getItem(k)===null)localStorage.setItem(k,JSON.stringify(d[k]))},seed);
 if(o.days!==0&&who&&!seed)await c.addInitScript(d=>localStorage.setItem("fde_progress_SYNTHETIC",JSON.stringify(d)),DAYS(12));
 await p.clock.install({time:t});await p.goto(base+"progress.html"+(o.tour?"":"?tour=off"));await p.waitForTimeout(900);if(o.wait)await p.clock.runFor(o.wait);
 if(!o.tour)await p.evaluate(()=>document.querySelectorAll('dialog[open],.login-overlay,#fde-login').forEach(n=>n.remove()));
 return{c,p,E,req,free}}
const N=!!fs.readFileSync(path.join(root,"next/progress.html"),"utf8").includes("pg-final"),old=(n,q)=>N?n:press(q);
const FLOW={load:[{},async()=>{}],signedout:[{who:null},async()=>{}],failed:[{status:{"/me/progress":500}},async()=>{}],none:[{days:0,rep:{ok:true,report:null}},async()=>{}],
 daily:[{},press('[data-pr="12"]')],
 finalpress:[{cx:cx({pulls:[FIN(16)]})},async p=>{if(N)await F(p)}],final:[{cx:cx({pulls:[FIN(16)]}),sets:1},old(both(F,GO),'[data-pr="16"]')],
 finaltwice:[{cx:cx({pulls:[FIN(16)]}),sets:1},async p=>{if(!N)return press('[data-pr="16"]')(p);await F(p);await p.waitForTimeout(1050);await p.evaluate(()=>{const g=document.querySelector("[data-go]");g.click();g.click();g.click()});await p.waitForTimeout(400)}],
 late:[{late:1},async p=>{await p.waitForTimeout(1500)}],
 dailyrefused:[{post:[409,{ok:false,error:"pr_not_open"}]},press('[data-pr="12"]')],dailylost:[{post:"abort"},press('[data-pr="12"]')],
 finalrefused:[{cx:cx({pulls:[FIN(16)]}),post:[409,{ok:false,error:"pr_not_open"}]},old(both(F,GO),'[data-pr="16"]')],finallost:[{cx:cx({pulls:[FIN(16)]}),post:"abort"},old(both(F,GO),'[data-pr="16"]')],
 cloud:[{},async p=>{await press("#pg-cloud-btn")(p);await p.evaluate(()=>document.dispatchEvent(new CustomEvent("fde-cloud-saved")));await p.waitForTimeout(300)}],
 tour:[{tour:1},async p=>{await p.waitForTimeout(500)}]};
if(process.env.STORE||process.env.CALLS){const seed={"fde_progress_SYNTHETIC":DAYS(12),"fde-d:theme":"light","fde_cloud_path":"aws","fde-other":{kept:1}};
 for(const w of[1440,390])for(const[n,[o,f]]of Object.entries(FLOW)){const{c,p,req}=await open(o,w,"light",seed);let e="";const k=req.length;await f(p).catch(x=>e=" FLOW FAILED "+x.message.split("\n")[0]);await p.waitForTimeout(300);
  if(process.env.CALLS)console.log(w+" "+n+e+"\n  start "+req.slice(0,k).sort().join(" | ")+"\n  then  "+req.slice(k).join(" | "));
  else{const now=await p.evaluate(()=>Object.fromEntries(Object.keys(localStorage).sort().filter(k=>!/session|identity/.test(k)).map(k=>[k,localStorage[k]])));console.log(w+" "+n+e);for(const k in now)console.log("  "+k+" "+now[k]);for(const k in seed)if(!(k in now))console.log("  GONE "+k)}
  await c.close()}
 await b.close();s.close();process.exit(0)}
if(process.env.KEYS){for(const w of[1440,390]){
 {const{c,p}=await open({tour:1},w,"light"),seen=[];await p.waitForTimeout(400);if(!await p.locator(".wt-card").count())await p.locator("#pg-tour").click();
  for(let i=0;i<14&&await p.locator(".wt-card").isVisible().catch(()=>false);i++){seen.push(await p.locator("#wt-count").innerText()+" "+await p.locator("#wt-title").innerText());await p.locator('[data-wt="next"]').click();await p.waitForTimeout(400)}
  console.log(w,"tour",seen.join(" | "));await c.close()}
 for(const motion of["no-preference","reduce"]){const{c,p,req}=await open({cx:cx({pulls:[FIN(16),FIN(18)]})},w,"light");await p.emulateMedia({reducedMotion:motion});const at=()=>p.evaluate(()=>document.activeElement.id||document.activeElement.textContent.trim()||document.activeElement.value),box=()=>p.locator("#pg-final-box").isVisible(),L=[];
  await p.locator("#pg-final").focus();await p.keyboard.press("Enter");L.push("Enter opens "+await box(),"focus "+await at(),"animations "+await p.evaluate(()=>document.querySelector("#pg-final-box").getAnimations({subtree:true}).length));
  await p.keyboard.press("Tab");L.push("Tab "+await at());await p.keyboard.press("ArrowDown");await p.waitForTimeout(100);L.push("Down picks "+await p.locator("#pg-final-box input:checked").getAttribute("value")+", focus "+await p.evaluate(()=>document.activeElement.value));
  await p.keyboard.press("Tab");L.push("Tab "+await at());await p.keyboard.press("Escape");L.push("Escape closes "+!await box()+", focus "+await at());
  await p.keyboard.press("Space");L.push("Space opens "+await box());await p.keyboard.press("Space");L.push("Space closes "+!await box());
  L.push("sent "+req.filter(x=>x.startsWith("POST /me/codex")).length);
  await p.locator("#pg-final").click();L.push("mouse animations "+await p.evaluate(()=>document.querySelector("#pg-final-box").getAnimations({subtree:true}).length));
  console.log(w,motion,L.join("; "));await c.close()}}
 await b.close();s.close();process.exit(0)}
let bad=0;const lines=[];
async function one([name,o],[w,theme]){o={...o};
 const{c,p,E,free,req}=await open(o,w,theme),why=[];
 if(o.act)await o.act(p).catch(e=>why.push("could not act: "+e.message.split("\n")[0]));
 await p.waitForTimeout(300);const r=await p.evaluate(probe);
 if(E.length)why.push("errors "+E);if(r.side>0)why.push("sideways "+r.side);if(r.over.length)why.push("overlap "+r.over.join("; "));if(r.cut.length)why.push("cut "+r.cut.join("; "));if(r.small.length)why.push("small "+r.small.join("; "));if(r.low.length)why.push("contrast "+r.low.join("; "));if(r.gradient.length)why.push("gradient "+r.gradient);if(r.solid.length>1)why.push("solid "+r.solid.join(", "));
 if(/ready$/.test(name)&&r.solid.join()!=="Ask for the final review")why.push("probe missed the solid button: "+r.solid);
 if(who(o)&&/\bExample\b/.test(r.text))why.push("example work for a signed-in learner");
 if((o.hold||name==="failed-new")&&/Week \d|Day \d|\d+ of 50/.test(r.text))why.push("names a week or a count");
 if(/^final-(none|side|sides|ready|both|several|used|trainer|freed|link|unread)$/.test(name)&&req.some(x=>/^POST \/me\/codex/.test(x)))why.push("first press sent");
 if(/^final-(sent|failed|noanswer|again-(?!refused)|tab|lostread|row)/.test(name)&&req.filter(x=>/^POST \/me\/codex/.test(x)).length!==1)why.push("sent "+req.filter(x=>/^POST \/me\/codex/.test(x)).length+" times");
 await p.screenshot({path:`${out}/${name}-${w}-${theme}.png`,fullPage:true});
 if(o.act&&/^final/.test(name))await p.locator("#pg-week").screenshot({path:`${out}/${name}-${w}-${theme}-card.png`});
 if(o.hold){free();await p.waitForTimeout(700);if(await p.locator("#pg-body").isHidden())why.push("never filled in")}
 if(why.length)bad++;lines.push((why.length?"FAIL ":"ok   ")+[name,w,theme].join(" ")+(why.length?" | "+why.join(" | "):""));await c.close()}
const who=o=>!("who" in o)||o.who;
const q=[];for(const e of Object.entries(S))for(const z of V)if(!only||new RegExp(only).test([e[0],...z].join("-")))q.push([e,z]);
const n=q.length,t0=Date.now();await Promise.all(Array.from({length:4},async()=>{while(q.length){const j=q.shift();await one(...j).catch(e=>{bad++;lines.push("FAIL "+j[0][0]+" "+j[1]+" "+e.message.split("\n")[0])})}}));
console.log(lines.sort().join("\n"));console.log("failed",bad,"of",n,"in",Math.round((Date.now()-t0)/1000)+"s");await b.close();s.close();process.exit(bad?1:0);
