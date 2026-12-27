// The Alternatives page in every state, service stubbed in the browser. Nothing leaves this machine.
//   . .audit-release/screens/env.sh; ROOT=<checkout> node .audit-release/screens/r26/alt.mjs [filter]
//   CALLS=1 or STORE=1 PAGE=<file>: print the requests a flow makes, or the saved data it leaves
import http from "http";import fs from "fs";import path from "path";import {createRequire} from "module";
const {chromium}=await import(createRequire(path.join(import.meta.dirname,"../../r18/arch.mjs")).resolve("playwright")).then(m=>m.default||m);
const here=import.meta.dirname,root=path.resolve(process.env.ROOT),out=path.join(here,"p"),only=process.argv[2]||"";fs.mkdirSync(out,{recursive:true});
const T={html:"text/html",js:"text/javascript",css:"text/css",svg:"image/svg+xml",json:"application/json",mjs:"text/javascript"};
const s=http.createServer((q,r)=>{const f=path.join(root,decodeURIComponent(q.url.split("?")[0]));if(!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end()}r.writeHead(200,{"content-type":T[f.split(".").pop()]||"application/octet-stream"});r.end(fs.readFileSync(f))}).listen(0,"127.0.0.1");
await new Promise(r=>s.on("listening",r));
const origin="http://127.0.0.1:"+s.address().port+"/",b=await chromium.launch({executablePath:process.env.CHROME_PATH});
const t=Date.parse("2026-12-23T17:00:00Z"),tok=r=>Buffer.from(JSON.stringify({sub:"lg_synthetic",role:r,exp:t+9e10})).toString("base64url")+".sig";
const need=(...ids)=>async p=>{for(const id of ids){await p.locator('.al-need input[value="'+id+'"]').click();await p.waitForTimeout(80)}await p.waitForTimeout(450)};
const click=q=>async p=>{await p.locator(q).locator("visible=true").first().click();await p.waitForTimeout(450)},then=(...f)=>async p=>{for(const g of f)await g(p)};
const is=(what,want,get)=>async p=>{const x=await get(p);if(!(want instanceof RegExp?want.test(x):x===want))throw new Error(what+": "+String(x).slice(0,140)+" not "+want)};
const url=re=>is("address",re,async p=>p.url().replace(origin,""));
const order=want=>is("order",want,p=>p.evaluate(()=>[...document.querySelectorAll(".al-slot:not([hidden]) ol>li")].map(l=>l.querySelector(".al-n").textContent+l.querySelector(".al-name").textContent).join(",")));
const tech=want=>is("tech",want,p=>p.evaluate(()=>[...document.querySelectorAll(".al-slot")].filter(e=>e.querySelector("ol").checkVisibility()).map(e=>e.id).join()));
const week=want=>is("week",want,p=>p.evaluate(()=>[...document.querySelectorAll("#weeks[open] section")].filter(e=>e.checkVisibility()).map(e=>e.id).join()));
const panel=want=>is("panel",want,p=>p.evaluate(()=>[...document.querySelectorAll("dialog[open]")].map(e=>e.id).join()));
const back=async p=>{await p.goBack();await p.waitForTimeout(400)};
const FOUR=["own_account","aws_run","gcp_run","no_servers"],TR="?tech=tracing-evaluation",ALL=[...FOUR,"open_licence","offline","can_switch"];
const S={
 open:{q:TR,act:tech("tracing-evaluation")}, four:{q:TR,act:then(need(...FOUR),order("1LangSmith,2MLflow,3Langfuse,4Arize Phoenix"),url(/needs=own_account\.aws_run\.gcp_run\.no_servers$/))},
 week3:{own:3,act:then(tech("agent-framework"),click("#al-week"),week("w3"),panel("weeks"))}, week8:{own:8,act:then(tech("tracing-evaluation"),url(/alternatives\.html$/))}, week10:{own:10,act:tech("agent-framework")}, signedout:{who:null,act:then(tech("agent-framework"),click("#al-week"),week("how"))},
 shared:{q:"?tech=vector-store&needs=offline.open_licence",act:then(tech("vector-store"),order(/^1/))}, junk:{q:"?tech=nope&needs=x.offline",act:tech("agent-framework")},
 all:{q:TR,act:need(...ALL)}, tie:{q:"?tech=vector-store",act:need("open_licence")}, clear:{q:TR,act:then(need(...FOUR),click(".al-clear"),order(/^1LangSmith,2Langfuse/))},
 row:{q:TR+"&needs=own_account.gcp_run",act:click("#p-mlflow summary")}, rowplain:{q:"?tech=vector-store",act:click("#p-pinecone summary")}, product:{hash:"#p-chroma",act:then(tech("vector-store"),is("open row","p-chroma",p=>p.evaluate(()=>document.querySelector("details[open]").parentNode.id)))},
 techs:{q:"?tech=guardrails",act:tech("guardrails")}, graph:{hash:"#graph-database",act:tech("graph-database")},
 weekpick:{own:3,act:then(click("#al-week"),click('.al-weeks a[href="#w9"]'),week("w9"),url(/#w9$/))}, weekgroup:{hash:"#w4",act:week("w4")}, weekend:{hash:"#w9",act:async p=>p.evaluate(()=>{document.querySelector("#weeks").scrollTop=1e6})},
 weekproduct:{own:2,act:then(click("#al-week"),week("w2"),click('#w2 a[href="#p-qdrant"]'),panel(""),tech("vector-store"),back,panel("weeks"),week("w2"),back,panel(""))},
 oldweek:{page:"../alt-research.html",q:"?w=6",act:then(url(/^next\/alternatives\.html\?tech=event-streaming#w6$/),week("w6"),tech("event-streaming"))}, oldstep:{page:"alt-research.html",hash:"#step-w5",act:then(url(/#step-w5$/),week("w5"),tech("graph-database"))}, oldtab:{page:"alt-research.html",hash:"#ar8-3",act:week("w8")},
 weekchoice:{hash:"#ar3-3",act:week("w3")}, example:{act:then(click('a[href="#example"]'),panel("example"),back,panel(""),click('a[href="#example"]'))}, oldexample:{page:"../alt-research-example.html",act:panel("example")}, oldexstep:{page:"alt-research-example.html",hash:"#step-3",act:panel("example")},
 reduced:{q:TR,ctx:{reducedMotion:"reduce"},act:need(...FOUR)}, noscript:{who:null,ctx:{javaScriptEnabled:false},act:async p=>{const n=await p.locator(".al-slot").count(),m=await p.locator("dialog section").count();for(const l of [...await p.locator(".al-slot").all(),...await p.locator("dialog section").all()])if(!await l.isVisible())throw new Error("hidden without scripts");if(n!==8||m!==17)throw new Error(n+" "+m)}}
};
S.oldstep.act=then(url(/#step-w5$/),week("w5"));S.oldtab.act=week("w8");
const V=[[1920,"light"],[1440,"light"],[1024,"light"],[768,"light"],[390,"light"],[320,"light"],[1440,"dark"],[390,"dark"]];
const probe=()=>{
 const vis=e=>e.checkVisibility({visibilityProperty:true,opacityProperty:true})&&e.getClientRects().length&&!e.closest(".vh,[inert]"),dlg=document.querySelector("dialog[open]"),scope=dlg||document,$$=(q,r=scope)=>[...r.querySelectorAll(q)].filter(vis),box=e=>{const r=e.getBoundingClientRect();return{l:r.left,r:r.right,t:r.top,b:r.bottom,w:r.width,h:r.height}};
 const seenBox=e=>{let r=box(e);for(let p=e.parentElement;p;p=p.parentElement){const c=getComputedStyle(p);if(/auto|scroll|hidden|clip/.test(c.overflowX+c.overflowY)){const q=box(p);r={l:Math.max(r.l,q.l),r:Math.min(r.r,q.r),t:Math.max(r.t,q.t),b:Math.min(r.b,q.b)}}}r.w=r.r-r.l;r.h=r.b-r.t;return r};
 const hit=(a,c)=>Math.min(a.r,c.r)-Math.max(a.l,c.l)>1&&Math.min(a.b,c.b)-Math.max(a.t,c.t)>1,over=[],name=e=>(e.id||e.className||e.tagName)+" "+e.textContent.trim().slice(0,28);
 const group=(n,l)=>l.forEach((e,i)=>l.slice(i+1).forEach(x=>{if(!e.contains(x)&&!x.contains(e)&&hit(seenBox(e),seenBox(x)))over.push(n+": "+name(e)+" / "+name(x))}));
 group("head",$$(".al-head>*,.al-acts>*"));group("tabs",$$(".al-tabs a"));group("needs",$$(".al-need"));$$(".al-need").forEach(n=>group("need",[...n.children].filter(e=>vis(e)&&e.tagName!=="INPUT")));$$(".al-rank summary,.al-top").forEach(n=>group("row",[...n.children].filter(e=>vis(e)&&e.textContent.trim())));group("rows",$$(".al-rank ol>li"));group("weeks",$$(".al-weeks a"));$$(".al-why li,.bf-head").forEach(n=>group("line",[...n.children].filter(vis)));
 const fab=document.querySelector(".ask-fab");if(fab&&vis(fab)&&!dlg&&document.documentElement.scrollHeight<=innerHeight){const f=box(fab);$$(".al-need,.al-rank li,.al-acts a").forEach(e=>{if(hit(f,seenBox(e)))over.push("Ask covers "+name(e))})}
 const cut=[];$$("main a,main button,main h2,main h3,main h4,main b,main span,main p,main li,dialog *").forEach(e=>{const c=getComputedStyle(e);if(e.scrollWidth>e.clientWidth+1&&e.clientWidth&&c.overflowX!=="visible"&&!e.matches(".rd-table-wrap,input"))cut.push(name(e));for(let p=e.parentElement;p&&p!==document.body;p=p.parentElement)if(p.matches(".al-need,.al-rank ol>li,.al-tabs a,.btn")){const a=box(e),q=box(p);if(a.r>q.r+1||a.l<q.l-1||a.b>q.b+1)cut.push("spills "+name(e));break}});
 const inMain=$$(dlg?"*":"main *"),lum=c=>{const a=c.map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4});return .2126*a[0]+.7152*a[1]+.0722*a[2]},cv=document.createElement("canvas").getContext("2d",{willReadFrequently:true}),rgb=s=>{cv.clearRect(0,0,1,1);cv.fillStyle=s;cv.fillRect(0,0,1,1);const d=cv.getImageData(0,0,1,1).data;return[d[0],d[1],d[2],d[3]/255]};
 const bg=e=>{const st=[];for(let p=e;p;p=p.parentElement){const c=rgb(getComputedStyle(p).backgroundColor);if(c[3])st.push(c);if(c[3]===1)break}let o=[255,255,255];st.reverse().forEach(c=>o=o.map((v,i)=>v*(1-c[3])+c[i]*c[3]));return o};
 const ratio=(e,f)=>{const q=bg(e),g=f.slice(0,3).map((v,i)=>v*f[3]+q[i]*(1-f[3])),a=lum(g),z=lum(q);return(Math.max(a,z)+.05)/(Math.min(a,z)+.05)},low=[];
 inMain.forEach(e=>{if(e.closest("svg")||![...e.childNodes].some(n=>n.nodeType===3&&n.data.trim()))return;const c=ratio(e,rgb(getComputedStyle(e).color));if(c<4.5)low.push(name(e)+" "+c.toFixed(2))});$$(".al-mark").forEach(e=>{const c=ratio(e,rgb(getComputedStyle(e).color));if(c<3)low.push("mark "+e.dataset.k+" "+c.toFixed(2))});
 const small=$$(dlg?"a,button,input,summary":"main a,main button,main summary,main input").filter(e=>!e.matches("p a,li a")).map(e=>[e,box(e)]).filter(([e,r])=>r.h<43.5||r.w<43.5).map(([e,r])=>name(e)+" "+Math.round(r.w)+"x"+Math.round(r.h));
 return{side:Math.max(document.documentElement.scrollWidth-innerWidth,...inMain.map(e=>Math.round(seenBox(e).r-innerWidth))),over,cut:[...new Set(cut)],low:[...new Set(low)],small:[...new Set(small)],solid:$$(dlg?".btn-primary":"main .btn-primary").map(e=>e.textContent.trim()),gradient:inMain.filter(e=>/gradient/.test(getComputedStyle(e).backgroundImage)).map(name)}};
async function open(o,w,theme){
 const who="who" in o?o.who:"learner",c=await b.newContext({viewport:{width:w,height:w<500?(w<350?640:844):w>1500?1080:900},colorScheme:theme,timezoneId:"America/New_York",hasTouch:w<500,isMobile:w<500,...o.ctx}),p=await c.newPage(),E=[],req=[];p.setDefaultTimeout(20000);
 p.on("pageerror",e=>E.push(e.message));p.on("console",m=>{if(m.type()==="error"&&!/Failed to load resource|ERR_/.test(m.text()))E.push("console: "+m.text())});
 await c.route("**/*",r=>{const q=r.request(),u=new URL(q.url());if(u.hostname==="127.0.0.1")return r.continue();if(q.method()!=="OPTIONS")req.push(q.method()+" "+u.pathname+u.search+(q.postData()?" "+q.postData():""));
  const a={"/me/class-link":{ok:true,cohort:"2480",link:null},"/leads/unread":{ok:true,chat:0,email:0,lead:{name:"Agnes Holt"},client:{name:"Sample client"}},"/me/progress":{ok:true,week:o.own||3,weeks:[{week:o.own||3}]},"/uprog/get":{ok:true,progress:{}},"/notifications":{items:[],unread:0,next:null}}[u.pathname]||{ok:true};
  return r.fulfill({status:200,contentType:"application/json",headers:{"access-control-allow-origin":"*","access-control-allow-headers":"*"},body:JSON.stringify(a)}).catch(()=>{})});
 if(who)await c.addInitScript(([i,tk])=>{localStorage.setItem("fde_identity",i);localStorage.setItem("fde_session",tk)},[JSON.stringify({code:"SYNTHETIC",name:"Avery Example",role:who}),tok(who)]);
 if(o.seed)await c.addInitScript(d=>{for(const k in d)if(localStorage.getItem(k)===null)localStorage.setItem(k,d[k])},o.seed);
 if(o.ctx?.javaScriptEnabled!==false)await p.clock.install({time:t});
 const at=new URL("next/"+(o.page||"alternatives.html"),origin);await p.goto(at.href+(o.q||"")+(o.hash||""));
 for(let k=0;k<60&&o.ctx?.javaScriptEnabled!==false;k++){if(await p.evaluate(()=>!!document.querySelector(".ask-fab")).catch(()=>false))break;await p.waitForTimeout(100)}
 await p.waitForTimeout(500);if(o.ctx?.javaScriptEnabled!==false)await p.evaluate(()=>document.querySelectorAll('.login-overlay,#fde-login,dialog[open]:not(.dv-panel)').forEach(n=>n.remove()));
 return{c,p,E,req}}
if(process.env.CALLS||process.env.STORE){
 const old=/alt-research/.test(process.env.PAGE||""),page=process.env.PAGE||"alternatives.html",seed={"fde-d:v1":'{"rd:mine":{"2":3},"other":"kept"}',"fde-d:rd:mine":'{"2":3}',"fde-d:rd:seen":'["how"]',"fde-d:theme":"light"};
 const F={load:async()=>{},week2:old?click('a[data-step-link="step-w2"]'):then(click("#al-week"),click('.al-weeks a[href="#w2"]')),mine:null,example:old?click('a[href="alt-research-example.html"]'):click('a[href="#example"]'),...(old?{}:{picks:need(...FOUR),tech:click('.al-tabs a[href="#guardrails"]'),row:click("#p-langgraph summary")})};
 F.mine=async p=>{await F.week2(p);if(old)await click('a[data-tab-link="ar2-1"],[data-tab="ar2-1"],.tabrow button:nth-child(2)')(p);await click('[data-mine="2:1"]')(p)};
 for(const w of [1440,390])for(const [n,f] of Object.entries(F)){if(old&&w===390&&n!=="load")continue;const{c,p,req}=await open({page,seed},w,"light");let e="";const k=req.length;await f(p).catch(x=>e=" FLOW FAILED "+x.message.split("\n")[0]);await p.waitForTimeout(400);
  console.log(w+" "+n+e);if(process.env.CALLS)console.log("  start "+req.slice(0,k).sort().join(" | ")+"\n  then  "+req.slice(k).join(" | "));else console.log(Object.entries(await p.evaluate(()=>({...localStorage}))).filter(([k])=>!/session|identity/.test(k)).sort().map(([k,v])=>"  "+k+" "+v+(seed[k]===v?"  (untouched)":"")).join("\n"));await c.close()}
 await b.close();s.close();process.exit(0)}
let bad=0;const jobs=[];for(const e of Object.entries(S))if(!only||new RegExp(only).test(e[0]))for(const v of V)jobs.push([e,v]);
async function one([name,o],[w,theme]){const{c,p,E}=await open(o,w,theme),why=[];if(o.act)await o.act(p).catch(e=>why.push("could not act: "+e.message.split("\n")[0]));
 await p.mouse.move(0,0);const js=o.ctx?.javaScriptEnabled!==false;if(js){const r=await p.evaluate(probe);if(r.side>0)why.push("sideways "+r.side);for(const k of ["over","cut","small","low","gradient"])if(r[k].length)why.push(k+" "+r[k].slice(0,6).join("; "));if(r.solid.length>1)why.push("solid "+r.solid)}
 if(E.length)why.push("errors "+E);await p.screenshot({path:`${out}/${name}-${w}-${theme}.png`,fullPage:name==="noscript"&&w<500?false:false});if(why.length){bad++;console.log("BAD "+name+" "+w+" "+theme+"\n   "+why.join("\n   "))}await c.close()}
await Promise.all([0,1,2,3].map(async()=>{for(let j;j=jobs.shift();)await one(...j)}));console.log(bad?bad+" bad":"all clean");await b.close();s.close();
