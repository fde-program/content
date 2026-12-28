// The client workspace in every view and state, service stubbed in the browser. Nothing leaves this machine.
//   . .audit-release/screens/env.sh; node .audit-release/screens/r16/work.mjs [filter]
//   ROOT=<dir> CALLS=1: only print the requests each flow makes, in order, with bodies (run it on the old and the new page and compare)
import http from "http";import fs from "fs";import path from "path";
import {chromium} from "playwright";
const here=import.meta.dirname,root=path.resolve(process.env.ROOT||path.join(here,"../../..")),out=path.join(here,"p"),only=process.argv[2]||"";fs.mkdirSync(out,{recursive:true});
const T={html:"text/html",js:"text/javascript",css:"text/css",svg:"image/svg+xml",json:"application/json",mjs:"text/javascript"};
const s=http.createServer((q,r)=>{const f=path.join(root,decodeURIComponent(q.url.split("?")[0]));if(!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end()}r.writeHead(200,{"content-type":T[f.split(".").pop()]||"application/octet-stream"});r.end(fs.readFileSync(f))}).listen(0,"127.0.0.1");
await new Promise(r=>s.on("listening",r));
const base="http://127.0.0.1:"+s.address().port+"/next/",b=await chromium.launch({executablePath:process.env.CHROME_PATH});
const tok=r=>Buffer.from(JSON.stringify({sub:"lg_synthetic",role:r,exp:Date.now()+9e10})).toString("base64url")+".sig";
const H=36e5,t=Date.parse("2026-12-23T17:00:00Z");
const M=(id,channel,sender,week,ago,body,o={})=>({id,channel,sender,week,at:t-ago*H,body,...(sender==="lead"?{from:"Agnes Holt"}:{}),...o});
const msgs=[M("a1","chat","lead",1,336,"Give it a claim and its policy, ask it a few questions, and let me see what it says."),M("a2","chat","learner",1,335,"Which claims do you want to see first?"),M("a3","chat","lead",1,334,"Pick one that came in overnight. Those are the ones that slow us down."),
M("b1","chat","lead",2,168,"The adjusters search the same thing three times. Show me it finds the right page."),M("b2","chat","learner",2,167,"Does a wrong page or no page hurt more?"),M("b3","chat","lead",2,166,"A wrong page. No page, they just call someone."),
M("m1","chat","lead",3,5,"Morning. The adjusters keep typing the same loss details twice. Can the intake form keep what they typed when the token check fails?"),M("m2","chat","learner",3,4,"What does done look like by Monday for the intake form?"),M("m3","chat","lead",3,3,"Done means an adjuster can submit after a timeout without losing anything, and the ticket says so."),
M("e1","email","lead",3,52,"Hello,\n\nTwo things matter this week. Keep typed details after a timeout. Show what is missing before submit.\n\nAgnes",{subject:"Intake form: what we need this week"}),M("e2","email","learner",3,50,"Thanks. I will send three tickets today.",{subject:"Re: Intake form: what we need this week"}),M("e2b","email","lead",3,49,"Today works. Put them in docs/tickets/ and send me the link.\n\nAgnes",{subject:"Re: Intake form: what we need this week"}),
M("e3","email","learner",3,48,"Hi Agnes,\n\nThree tickets are in docs/tickets/ in my fork. The second one needs your call on the empty policy number.",{subject:"Week 3 tickets for sign-off"}),M("e4","email","lead",3,3,"One is signed. I’m still reading the third. Ticket 2 needs a check for the empty policy number before I sign it.\n\nAgnes",{subject:"Re: Week 3 tickets for sign-off"}),
M("e5","email","lead",2,192,"The coverage reviewers want to see the misses, not one average score. Can you list them?\n\nAgnes",{subject:"Show me the misses"}),M("e6","email","learner",2,171,"Yes. Six of forty questions miss today. I listed each one with the page it should have found.",{subject:"Re: Show me the misses"}),
M("e7","email","lead",1,360,"Welcome aboard. The contractor left a summary field nobody uses. Tell me honestly what it does.\n\nAgnes",{subject:"Before you start"}),M("e8","email","learner",1,341,"It copies the first line of the claim note. No screen shows it.",{subject:"Re: Before you start"})];
const st=(o={})=>({ok:true,week:3,paused:false,fork:{repo:"example/learner-a"},lead:{name:"Agnes Holt",title:"Claims operations lead"},messages:msgs,tasks:[],signoffs:[{decision:"approved",message:"Keep the typed details on a timeout. That is the Monday bar.",at:t-2*H,week:3}],tickets:[{key:"T1",title:"Keep typed loss details after a token timeout",verdict:"approved"},{key:"T2",title:"Show what is missing before submit",verdict:"changes_requested",note:"Add an acceptance check for the empty policy number."},{key:"T3",title:"Draft the request to the adjuster",verdict:null}],limits:{chatCap:40,chatToday:1},...o});
const PR=(number,title,o={})=>({number,title,url:"https://github.com/fde-program/ZZ-sample/pull/"+number,base:"dev",head:"work-"+number,final:false,...o});
const P4=PR(4,"Show what is missing before submit"),P3=PR(3,"Keep typed details after a timeout"),P2=PR(2,"Draft the request to the adjuster"),P5=PR(5,"Week 3 intake form",{base:"main",head:"dev",final:true}),P6=PR(6,"Quick fix to the intake form copy, straight into the main branch",{base:"main",head:"hotfix"});
const cx=(o={})=>({ok:true,configured:true,usedToday:false,finalUsed:false,pulls:[P4,P3,P2,P5],...o});
const ROS={contact:{chat:"lead",email:"stakeholders"},ticketsBy:"Bo Ellery",stakeholders:[{key:"main",name:"Ada Marsh",title:"Head of claims",main:true},{key:"ops",name:"Bo Ellery",title:"Evidence operations lead",approver:true},{key:"adj",name:"Cy Dunn",title:"Claims adjuster"}]};
const LONG=msgs.map(m=>({...m,body:m.body+" "+m.body,subject:m.subject&&m.subject+" <b>and everything we said about it on the call</b>"}));
const v=p=>'[data-view-btn="'+p+'"]';
const seen=async(p,q)=>{const l=p.locator(q).locator("visible=true").first();await l.click();await p.waitForTimeout(350)};
const toList=async p=>{if(await p.locator("[data-back]").locator("visible=true").count())await seen(p,"[data-back]")};
const email=async p=>{await toList(p);await seen(p,v("email"))};
const notes=async p=>{if(await p.locator("[data-notes]").locator("visible=true").count())await seen(p,"[data-notes]")};
const S={
 chat:{}, first:{own:null}, ask:{act:p=>seen(p,"[data-pin]")}, mail:{act:email},
 thread:{act:async p=>{await email(p);await seen(p,"[data-t]")}},
 sent:{act:async p=>{await email(p);await seen(p,'[data-folder="sent"]')}},
 newmail:{act:async p=>{await email(p);await seen(p,"[data-new-mail]")}},
 reply:{act:async p=>{await email(p);await seen(p,"[data-t]");await seen(p,"[data-reply]")}},
 notes:{act:notes}, list:{act:toList},
 noteshid:{min:1100,act:p=>seen(p,"[data-side-hide]")}, bothhid:{min:1100,act:async p=>{await seen(p,"[data-side-hide]");await seen(p,"[data-rail-hide]")}},
 picker:{act:async p=>{await notes(p);await seen(p,"#pg-codex-ask")}},
 picked:{act:async p=>{await notes(p);await seen(p,"#pg-codex-ask");await p.locator('#cx-pick input[value="3"]').check();await p.waitForTimeout(150)}},
 final:{act:async p=>{await notes(p);await seen(p,"#pg-codex-final")}},
 asked:{act:async p=>{await notes(p);await seen(p,"#pg-codex-ask");await seen(p,"#cx-pick [data-go]")}},
 cxnone:{act:notes,cx:cx({pulls:[]})}, cxused:{act:notes,cx:cx({usedToday:true,today:{pr:4,at:t}})}, cxusedlist:{act:async p=>{await notes(p);await seen(p,"#pg-codex-ask")},cx:cx({usedToday:true,today:{pr:4,at:t}})},
 cxfinal:{act:notes,cx:cx({finalUsed:true,final:{pr:5,at:t-20*H}})}, cxother:{act:notes,cx:cx({finalUsed:true,final:{pr:1,at:t-20*H}})}, cxtrainer:{act:notes,cx:cx({usedToday:true,today:{pr:4,at:t,byTrainer:true}})}, cxfreed:{act:notes,cx:cx({finalFreed:{pr:5}})},
 cxside:{act:async p=>{await notes(p);await seen(p,"#pg-codex-ask")},cx:cx({pulls:[P6,P4,P5]})}, cxlink:{act:notes,cx:{ok:true,configured:true,reason:"not_linked",pulls:[]}}, cxoff:{act:notes,cxStatus:404}, cxdown:{act:notes,cxStatus:500},
 notix:{act:notes,state:st({tickets:[],signoffs:[]})}, nofork:{state:st({fork:null})}, roster:{state:st(ROS)}, rosternew:{state:st(ROS),act:async p=>{await email(p);await seen(p,"[data-new-mail]")}},
 past:{act:async p=>{await toList(p);await seen(p,'[data-w="1"]')}}, pastnotes:{act:async p=>{await toList(p);await seen(p,'[data-w="1"]');await notes(p)}},
 paused:{state:st({paused:true})}, capped:{state:st({limits:{chatCap:40,chatToday:40}})}, empty:{state:st({messages:[]})}, emptymail:{state:st({messages:[]}),act:email}, long:{state:st({messages:LONG})}, longmail:{state:st({messages:LONG}),act:email},
 loading:{hold:true}, loadfirst:{hold:true,own:null}, loadmail:{hold:true,hash:"#email"}, error:{fail:500}, errorfirst:{fail:500,own:null}, closed:{fail:503}, closedfirst:{fail:503,own:null},
 grow:{act:async p=>{await p.setViewportSize({width:390,height:844});await email(p);await p.setViewportSize({width:1280,height:900});await p.locator(".sim-mailmsg").first().waitFor({state:"visible",timeout:1500})}},
 shrink:{act:async p=>{await p.setViewportSize({width:1280,height:900});await seen(p,"#pg-codex-ask");await p.setViewportSize({width:390,height:844});await p.waitForTimeout(200);const b=await p.locator("#cx-pick").boundingBox();if(!b||Math.abs(b.y+b.height-844)>1||b.x!==0)throw new Error("picker is not a bottom sheet "+JSON.stringify(b))}},
 menu:{act:p=>seen(p,"#cl-switch")}, starter:{hash:"#starter"}, req:{hash:"#requirements"}, arch:{hash:"#architecture"},
 trainer:{who:"trainer"}, trainerpast:{who:"trainer",act:async p=>{await toList(p);await seen(p,'[data-w="1"]')}}, trainermail:{who:"trainer",act:email}, trainerload:{who:"trainer",hold:true,own:null,state:st({week:4})},
 qc:{who:"qc"}, qcchat:{who:"qc",hash:"#chat"}, out:{who:null}
};
const V=[[1920,"light"],[1440,"light"],[1024,"light"],[768,"light"],[390,"light"],[320,"light"],[1440,"dark"],[390,"dark"]];
const probe=()=>{
 const vis=e=>e.checkVisibility({visibilityProperty:true,opacityProperty:true})&&e.getClientRects().length&&!e.closest(".vh,[inert]"),dlg=document.querySelector("dialog[open]"),scope=dlg||document,$$=(q,r=scope)=>[...r.querySelectorAll(q)].filter(vis),box=e=>{const r=e.getBoundingClientRect();return{l:r.left,r:r.right,t:r.top,b:r.bottom,w:r.width,h:r.height}};
 // the part of an element its scrolling parents leave on screen
 const seenBox=e=>{let r=box(e);for(let p=e.parentElement;p;p=p.parentElement){const c=getComputedStyle(p);if(/auto|scroll|hidden|clip/.test(c.overflowX+c.overflowY)){const q=box(p);r={l:Math.max(r.l,q.l),r:Math.min(r.r,q.r),t:Math.max(r.t,q.t),b:Math.min(r.b,q.b)}}}r.w=r.r-r.l;r.h=r.b-r.t;return r};
 const hit=(a,c)=>Math.min(a.r,c.r)-Math.max(a.l,c.l)>1&&Math.min(a.b,c.b)-Math.max(a.t,c.t)>1,over=[],name=e=>(e.id||e.className||e.tagName)+" "+e.textContent.trim().slice(0,24);
 const group=(n,l)=>l.forEach((e,i)=>l.slice(i+1).forEach(x=>{if(!e.contains(x)&&!x.contains(e)&&hit(seenBox(e),seenBox(x)))over.push(n+": "+name(e)+" / "+name(x))}));
 group("bar",$$("#cl-switch,.cl-due,.cl-tab"));group("columns",$$(".sim-rail,.sim-main,.sim-side"));group("main",$$(".sim-th-head,.sim-pin,.sim-log,.sim-compose,.sim-ro,.sim-read"));group("compose",$$(".sim-prompt,.sim-row,.sim-kbd,.sim-limit"));
 $$(".sim-conv,.sim-mrow,.sim-tix li,.sim-dl li,.cx-c,.nc-head,.sim-th-head,.cx-o,.sim-win-acts,.cl-bar").forEach(r=>group("row",[...r.children].filter(vis)));
 const fab=document.querySelector(".ask-fab");if(fab&&vis(fab)&&!dlg){const f=box(fab);$$(".sim-compose,.sim-send,.sim-tix li,.sim-dl li,.cx-c,[data-email-tickets],#sim-mail-form .btn,.cl-gate .btn,.cl-tab").forEach(e=>{const r=seenBox(e);if(r.w>0&&r.h>0&&hit(f,r))over.push("Ask covers "+name(e))})}
 const cut=[];$$("main button,main h3,main h4,main b,main span,main p,main li,dialog *").forEach(e=>{if(e.scrollWidth>e.clientWidth+1&&e.clientWidth&&getComputedStyle(e).textOverflow!=="ellipsis"&&/hidden|clip/.test(getComputedStyle(e).overflowX)&&!e.closest("#cl-p-arch"))cut.push(name(e))});
 const inMain=$$(dlg?"*":"main *");
 const lum=c=>{const a=c.map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4});return .2126*a[0]+.7152*a[1]+.0722*a[2]},cv=document.createElement("canvas").getContext("2d",{willReadFrequently:true}),rgb=s=>{cv.clearRect(0,0,1,1);cv.fillStyle=s;cv.fillRect(0,0,1,1);const d=cv.getImageData(0,0,1,1).data;return[d[0],d[1],d[2],d[3]/255]};
 const bg=e=>{const st=[];for(let p=e;p;p=p.parentElement){const c=rgb(getComputedStyle(p).backgroundColor);if(c[3])st.push(c);if(c[3]===1)break}let o=[255,255,255];st.reverse().forEach(c=>o=o.map((v,i)=>v*(1-c[3])+c[i]*c[3]));return o};
 const low=[];inMain.forEach(e=>{if(e.closest("svg,#cl-p-arch,#cl-p-req,[disabled],[aria-disabled=true]")||![...e.childNodes].some(n=>n.nodeType===3&&n.data.trim()))return;const q=bg(e),f=rgb(getComputedStyle(e).color),g=f.slice(0,3).map((v,i)=>v*f[3]+q[i]*(1-f[3])),a=lum(g),z=lum(q),c=(Math.max(a,z)+.05)/(Math.min(a,z)+.05);if(c<4.5)low.push(name(e)+" "+c.toFixed(2))});
 const small=$$(dlg?"a,button,input,label":"main a,main button,main summary,main select,main input,main textarea").filter(e=>!e.closest("#cl-p-req,#cl-p-arch,.sim-acts")&&!e.matches("p a,input[type=radio]")).map(e=>[e,box(e)]).filter(([e,r])=>r.h<43.5||r.w<43.5).map(([e,r])=>name(e)+" "+Math.round(r.w)+"x"+Math.round(r.h));
 const pageSide=Math.max(document.documentElement.scrollWidth-innerWidth,...inMain.filter(e=>!e.closest(".sim-prompts,.sim-tbl,#cl-p-arch,#cl-p-req")).map(e=>Math.round(seenBox(e).r-innerWidth)));
 const cols=$$(".sim-side,.sim-log,.sim-list,.sim-read").filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.className+" scrolls sideways "+(e.scrollWidth-e.clientWidth));
 return{side:pageSide,over,cut:cut.concat(cols),low:[...new Set(low)],small:[...new Set(small)],solid:$$(dlg?".btn-primary,.cx-go":"main .btn-primary").filter(e=>!e.closest("#cl-p-req,#cl-p-arch")).map(e=>e.textContent.trim()),
  gradient:inMain.filter(e=>/gradient/.test(getComputedStyle(e).backgroundImage)&&!e.closest("#cl-p-req,#cl-p-arch")).map(name),
  boxes:["#cl-switch",".cl-tabs",".sim-rail",".sim-switch",".sim-main",".sim-main .sim-th-head",".sim-pin",".sim-log",".sim-compose",".sim-side",".sim-side-head","#pg-codex",'[data-card="tickets"]',".sim-dl",".sim-conv",".sim-newmail",".sim-seg"].map(q=>{const e=document.querySelector(q);if(!e||!e.getClientRects().length)return q;const r=box(e);return q+" "+[r.l,r.t,r.w,q==='[data-card="tickets"]'?0:r.h].map(Math.round).join()}),
  text:(document.querySelector("main")?.innerText||"").slice(0,4000)}};
const FLOW={
 load:async()=>{}, email:email, week1:async p=>{await toList(p);await seen(p,'[data-w="1"]')},
 codex:async p=>{if(await p.locator("#pg-codex-ask").count()){await seen(p,"#pg-codex-ask");await p.locator('#cx-pick input[value="3"]').check();await seen(p,"#cx-pick [data-go]")}else await seen(p,'[data-pr="3"]')},
 final:async p=>{if(await p.locator("#pg-codex-final").count()){await seen(p,"#pg-codex-final");await p.waitForTimeout(300);await seen(p,"#pg-codex-final")}else await seen(p,'[data-pr="5"]')},
 chatsend:async p=>{if(!await p.locator("#sim-in").isVisible())await seen(p,'[data-w="3"]');await p.fill("#sim-in","What counts as done?");await seen(p,".sim-send")},
 mailsend:async p=>{await email(p);await seen(p,"[data-new-mail]");await p.fill("#sim-subj","Hello");await p.fill("#sim-body","Body");await seen(p,'#sim-mail-form [type="submit"]')},
 flag:async p=>{await seen(p,".sim-flag summary");await seen(p,"[data-flag]")},
 refresh:async p=>{await p.clock.runFor(121000);await p.waitForTimeout(300)}, req:async p=>{await seen(p,"#cl-t-req")}
};
let bad=0;const lines=[];
async function open(o,w,theme){
 const who="who" in o?o.who:"learner",c=await b.newContext({viewport:{width:w,height:w<500?(w<350?640:844):w>1500?1080:900},colorScheme:theme,timezoneId:"America/New_York",hasTouch:w<500,isMobile:w<500}),p=await c.newPage(),E=[],req=[];p.setDefaultTimeout(6000);let free;const gate=new Promise(r=>free=r);
 p.on("pageerror",e=>E.push(e.message));p.on("console",m=>{if(m.type()==="error"&&!/Failed to load resource|ERR_/.test(m.text()))E.push("console: "+m.text())});
 await c.route("**/*",async r=>{const q=r.request(),u=new URL(q.url());if(u.hostname==="127.0.0.1")return r.continue();if(q.method()!=="OPTIONS")req.push(q.method()+" "+u.pathname+u.search+(q.postData()?" "+q.postData():""));
  if(u.pathname==="/leads/state"&&o.hold)await gate;let status=200;if(o.fail&&/^\/leads\/state/.test(u.pathname))status=o.fail;if(u.pathname==="/me/codex-review"&&o.cxStatus)status=o.cxStatus;
  const a={"/me/class-link":{ok:true,cohort:"2480",link:null},"/leads/unread":{ok:true,chat:0,email:2,lead:{name:"Agnes Holt"},client:{name:"Sample client"}},"/leads/state":o.state||st(o.who==="trainer"?{week:4,fork:null}:{}),"/me/codex-review":q.method()==="POST"?{ok:true}:o.cx||cx(),"/leads/chat":{ok:true,reply:"Yes."},"/leads/email":{ok:true,reply:{visibleAt:t+25*6e4}},"/me/progress":o.own===null?{ok:false}:{ok:true,week:3,weeks:[{week:3,tickets:{total:3,done:1},pr:{state:"open"}}]},"/uprog/get":{ok:true,progress:{}},"/notifications":{items:[],unread:0,next:null}}[u.pathname]||{ok:true};
  return r.fulfill({status,contentType:"application/json",headers:{"access-control-allow-origin":"*","access-control-allow-headers":"*"},body:JSON.stringify(status===200?a:{ok:false})}).catch(()=>{})});
 if(who)await c.addInitScript(([i,tk])=>{localStorage.setItem("fde_identity",i);localStorage.setItem("fde_session",tk);},[JSON.stringify({code:"SYNTHETIC",name:"Avery Example",role:who}),tok(who)]);
 if(o.seed)await c.addInitScript(d=>{for(const k in d)if(localStorage.getItem(k)===null)localStorage.setItem(k,JSON.stringify(d[k]))},o.seed);await p.clock.install({time:t});await p.goto(base+"client-lead.html?tour=off"+(o.hash===undefined?"#chat":o.hash));
 // polled from here: the page's own frames run on the fake clock
 {let ok=false;for(let k=0;k<90&&!ok;k++){ok=await p.evaluate(()=>!!document.querySelector(".ask-fab"));if(!ok)await new Promise(r=>setTimeout(r,100))}if(!ok&&who&&who!=="qc")E.push("no Ask")}await p.waitForTimeout(500);
 if(who)await p.evaluate(()=>{document.querySelectorAll('dialog[open], .login-overlay, #fde-login').forEach(n=>n.remove())});
 return{c,p,E,req,free}}
// STORE=1 ROOT=<dir>: start every flow from a learner's saved data and print what the page saved afterwards
if(process.env.STORE){
 const old={"fde-lead:client-tab":"workspace","fde-lead:reacts-v1":{a3:"agree"},"fde-lead:check-v1":{3:{0:"done",1:"doing"},2:{0:"done"}},"fde-lead:notes-v1":{3:["kept"]},"fde-lead:layout-v1":{rail:"open"},
  "fde-lead:client-notes-v1":{list:[{id:"old-1",kind:"mail",title:"Agnes replied by email",body:"Old",at:t-9e7,act:null,read:false}],gone:["msg-a1"]},"fde-lead:drafts-v1":{new:{to:"",subject:"Half a subject",body:"Half an email"}}};
 for(const w of [1440,390])for(const [n,f] of [...Object.entries(FLOW),["starter",null]]){
  const{c,p}=await open({who:"learner",hash:n==="starter"?"#starter":"#chat",seed:old},w,"light");let e="";if(f)await f(p).catch(x=>e=" FLOW FAILED "+x.message.split("\n")[0]);await p.waitForTimeout(300);
  const now=await p.evaluate(()=>Object.fromEntries(Object.keys(localStorage).sort().filter(k=>!/session|identity/.test(k)).map(k=>[k,localStorage[k]])));
  console.log(w+" "+n+e);for(const k in now)console.log("  "+k+" "+now[k]+(k in old&&now[k]===JSON.stringify(old[k])?"  (untouched)":""));for(const k in old)if(!(k in now))console.log("  GONE "+k);await c.close()}
 await b.close();s.close();process.exit(0)}
if(process.env.CALLS){
 for(const who of ["learner","trainer","qc"])for(const w of [1440,390])for(const [n,f] of Object.entries(FLOW)){if(w===390&&/codex|final|flag/.test(n)||who!=="learner"&&!/load|email|week1|req|refresh/.test(n)||who==="qc"&&!/load|req|refresh/.test(n))continue;const{c,p,req}=await open({who},w,"light");let e="";const k=req.length;await f(p).catch(x=>e=" FLOW FAILED "+x.message.split("\n")[0]);await p.waitForTimeout(300);console.log([who,w,n].join(" ")+e+"\n  start "+req.slice(0,k).sort().join(" | ")+"\n  then  "+req.slice(k).join(" | "));await c.close()}
 await b.close();s.close();process.exit(0)}
async function one([name,o],[w,theme]){
 const{c,p,E,free,req}=await open(o,w,theme),why=[];
 if(o.act)await o.act(p).catch(e=>why.push("could not act: "+e.message.split("\n")[0]));
 await p.waitForTimeout(150);let same=0;for(let k=0;k<40&&same<3;k++){same=await p.evaluate(()=>{const f=document.querySelector("#sim-form");return!f||!f.getClientRects().length||document.body.style.getPropertyValue("--cl-compose-h")===Math.ceil(f.getBoundingClientRect().height)+"px"})?same+1:0;await new Promise(r=>setTimeout(r,100))}if(same<3)why.push("Ask never rose above the composer");const r=await p.evaluate(probe);
 if(E.length)why.push("errors "+E);if(r.side>0)why.push("sideways "+r.side);if(r.over.length)why.push("overlap "+r.over.join("; "));if(r.cut.length)why.push("cut "+r.cut.join("; "));if(r.small.length)why.push("small "+r.small.join("; "));if(r.low.length)why.push("contrast "+r.low.join("; "));if(r.gradient.length)why.push("gradient "+r.gradient);if(r.solid.length>1)why.push("solid "+r.solid.join(", "));
 if(/week 4/i.test(r.text)&&/^(loading|loadfirst|loadmail|error|errorfirst|closedfirst|chat|first)$/.test(name))why.push("names a default week");
 if(name==="final"&&req.some(x=>/^POST \/me\/codex/.test(x)))why.push("first press sent");
 await p.screenshot({path:`${out}/${name}-${w}-${theme}.png`});
 if(o.hold){free();await p.waitForFunction(()=>!document.querySelector("#sim-ws[aria-busy=true]")&&document.querySelector(".sim-msg,.sim-mrow,.sim-prompt:not([disabled])"),null,{timeout:4000}).catch(()=>why.push("never filled in"));await p.waitForTimeout(400);const z=await p.evaluate(probe),mv=r.boxes.filter((x,i)=>x!==z.boxes[i]);if(mv.length)why.push("moved "+mv.join(" ; ")+" -> "+z.boxes.filter((x,i)=>x!==r.boxes[i]).join(" ; "))}
 if(why.length)bad++;lines.push((why.length?"FAIL ":"ok   ")+[name,w,theme].join(" ")+(why.length?" | "+why.join(" | "):""));await c.close()}
const q=[];for(const e of Object.entries(S))for(const z of V){const n=[e[0],...z].join("-");if((!only||new RegExp(only).test(n))&&!(e[1].min>z[0]))q.push([e,z])}
const n=q.length,t0=Date.now();await Promise.all(Array.from({length:8},async()=>{while(q.length){const j=q.shift();await one(...j).catch(e=>{bad++;lines.push("FAIL "+j[0][0]+" "+j[1]+" "+e.message.split("\n")[0])})}}));
console.log(lines.sort().join("\n"));console.log("failed",bad,"of",n,"in",Math.round((Date.now()-t0)/1000)+"s");await b.close();s.close();process.exit(bad?1:0);
