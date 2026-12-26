// The 15 stories of 2026-W49 and the front page, in every state, service stubbed in the browser. Nothing leaves this machine.
//   . ../env.sh; ROOT=<checkout> node stories.mjs [filter]
//   FRAMES=1  five moments of the motion for one step of each kind    CALLS=1 / STORE=1  print requests / saved data per flow
import http from "http";import fs from "fs";import path from "path";
import {chromium} from "playwright";
const here=import.meta.dirname,root=path.resolve(process.env.ROOT),out=path.join(here,"p"),only=process.argv[2]||"";fs.mkdirSync(out,{recursive:true});
const T={html:"text/html",js:"text/javascript",css:"text/css",svg:"image/svg+xml",json:"application/json"};
const s=http.createServer((q,r)=>{const f=path.join(root,decodeURIComponent(q.url.split("?")[0]));if(!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end()}r.writeHead(200,{"content-type":T[f.split(".").pop()]||"application/octet-stream"});r.end(fs.readFileSync(f))});
await new Promise(k=>s.listen(0,"127.0.0.1",k));
const origin="http://127.0.0.1:"+s.address().port,base=origin+"/next/",b=await chromium.launch({executablePath:process.env.CHROME_PATH});
const tok=r=>Buffer.from(JSON.stringify({sub:"lg_synthetic",role:r,exp:Date.now()+9e10})).toString("base64url")+".sig";
const days=n=>Object.fromEntries(Array.from({length:n},(_,i)=>["w"+String(Math.floor(i/5)+1).padStart(2,"0")+"d"+(i%5+1),"completed"]));
const src15=fs.readFileSync(path.join(here,"../r15/news.mjs"),"utf8"),probe=new Function(src15.slice(src15.indexOf("const probe="),src15.indexOf("let bad=0;"))+";return probe")();
// Made-up stories for the kinds and faults no real story has.
const base0={section:"dev",badge:"fyi",published:"2026-11-24",headline:"A made-up story for this check",summary:"First sentence of the made-up story. Second one.",tags:[],dates:[],sources:[{org:"Example Lab",title:"Notes",kind:"primary"}],superseded:null,flags:[],links:[]};
const one=(title,say,o)=>({title,say,...o});
const MADE=[
 {id:"2026-w49-dev-81",lines:{head:"A plain number",why:"It says one thing.",act:"Nothing to do.",pic:{kind:"word",words:["11","sheets in the guide"]},steps:[one("The number","The guide has eleven sheets. The source gives nothing to compare that with.")]}},
 {id:"2026-w49-dev-82",lines:{head:"A number with something to compare",why:"It grew.",act:"Nothing to do.",pic:{kind:"word",words:["17.5k","stars in all","1,800","of them in one day"]},steps:[one("In all","It has 17,500 stars."),one("In one day","About 1,800 of them came in one day.")]}},
 {id:"2026-w49-dev-83",lines:{head:"Broken steps",why:"The picture stands still.",pic:{kind:"steps",words:["One","Two"],thing:"Card"},steps:[{title:"One"},7]}},
 {id:"2026-w49-dev-84",lines:{head:9,why:[],act:{},pic:{kind:"pie",words:"x"},steps:"no",road:4}},
 {id:"2026-w49-dev-85",lines:{head:"A path with four stops",why:"All fit.",act:"Look.",pic:{kind:"path",words:["Copy the traffic","Compare both versions","Group what differs","Send an agent to fix it"],thing:"Difference"},steps:["Copy","Compare","Group the differences","Fix"].map(t=>one(t,"One sentence about this stop on the path."))}},
 {id:"2026-w49-dev-86",dates:[{date:"2027-02-01",label:"A made-up date"}],lines:{head:"Lines and no picture"}},
 {id:"2026-w49-dev-87",lines:{head:"A made-up stop",why:"One way is blocked.",act:"Look.",pic:{kind:"route",words:[["Agent","Your files"],["Agent","Someone else’s files"]],thing:"Request"},steps:[one("Yours","It gets through."),one("Theirs","It is stopped.",{shut:true,tag:"Needs a yes"})]}},
 {id:"2026-w49-dev-88",dates:[{date:"2027-02-01",label:"A made-up date"}],lines:{head:"SUPERCALIFRAGILISTICEXPIALIDOCIOUSCOMMUNICATIONS",why:"Donaudampfschifffahrtsgesellschaftskapitaenswitwe.",act:"Look.",pic:{kind:"send",words:["MWMWMWMW","WWWWWW","日本語の会社"],gate:"GGGG WWWW"},steps:[one("Donaudampfschifffahrtsgesellschaft","MWMWMWMWMWMWMWMWMWMWMWMWMWMWMWMWMWMWMWMWMWMWMW goes out."),one("Comes back","日本語の会社 answers.",{what:"ЖЖЖЖШШ",back:true})]}}
].map(x=>({...base0,...x}));
const w0={};new Function("window",fs.readFileSync(path.join(root,"next/news-data.js"),"utf8"))(w0);
const W49=w0.NEWS[0].items.map(i=>i.id),at=new Date(2026,11,26,10);
const V=[[1920],[1440],[1024],[768],[390],[320],[1440,"dark"],[390,"dark"]],TWO=[[1440],[390]],G="news-story.html#";
const KIND={road:"dev-01",send:"dev-03",gate:"dev-08",route:"dev-05",fork:"dev-87",wide:"dev-88",stay:"dev-03",permit:"dev-10",join:"compliance-01",steps:"dev-04",path:"compliance-02",bars:"dev-09",open:"practice-01",number:"dev-81",compare:"dev-82"};
const J=[],add=(name,o,views)=>views.forEach(([w,theme="light"])=>{const n=[name,w,theme].join("-");if(new RegExp(only).test(n))J.push({name:n,w,theme,...o})});
async function open(o){
 const who="who" in o?o.who:"learner",c=await b.newContext({viewport:{width:o.w,height:o.w<500?844:o.w>1500?1080:900},colorScheme:o.theme||"light",timezoneId:"America/New_York",reducedMotion:o.still?"reduce":"no-preference",javaScriptEnabled:!o.nojs,hasTouch:o.w<500}),p=await c.newPage(),E=[],req=[];
 p.on("pageerror",e=>E.push(e.message));p.on("console",m=>{if(m.type()==="error"&&!/Failed to load resource|ERR_/.test(m.text()))E.push("console: "+m.text())});
 await c.route("**/*",async r=>{const u=new URL(r.request().url());if(u.origin===origin){if(o.made&&u.pathname.endsWith("/news-data.js"))return r.fulfill({contentType:"text/javascript",body:fs.readFileSync(path.join(root,"next/news-data.js"),"utf8")+";NEWS[0].items=NEWS[0].items.concat("+JSON.stringify(MADE)+")"});return r.continue()}
  if(r.request().method()!=="OPTIONS")req.push(r.request().method()+" "+u.pathname+u.search+(r.request().postData()?" "+r.request().postData():""));
  const a={"/leads/unread":{ok:true,chat:0,email:0},"/uprog/get":{ok:true,progress:days(11)},"/notifications":{items:[],unread:0,next:null}}[u.pathname]||{ok:true};
  return r.fulfill({status:200,contentType:"application/json",headers:{"access-control-allow-origin":"*","access-control-allow-headers":"*"},body:JSON.stringify(a)}).catch(()=>{})});
 if(who)await c.addInitScript(([i,t,d])=>{localStorage.setItem("fde_identity",i);localStorage.setItem("fde_session",t);if(!localStorage.getItem("fde-d:v1"))localStorage.setItem("fde-d:v1",d)},[JSON.stringify({code:"SYNTHETIC",name:"Avery Example",role:who}),tok(who),JSON.stringify({days:Object.fromEntries(Object.keys(days(11)).map(k=>[k,"done"]))})]);
 if(!o.nojs)await p.clock.install({time:at});await p.goto(base+o.url);
 if(!o.nojs){await p.waitForFunction(()=>window.FDE_ASK&&document.querySelector("main .is-ready"),null,{timeout:15000,polling:100}).catch(()=>E.push("not ready"));await p.evaluate(()=>document.querySelectorAll('dialog[open], .login-overlay, #fde-login').forEach(n=>n.remove()))}
 return{c,p,E,req}}
const settle=p=>p.evaluate(()=>document.getAnimations().forEach(a=>{try{a.finish()}catch{}}));
const state=p=>p.evaluate(()=>({n:document.querySelectorAll("[data-step]").length,on:[...document.querySelectorAll("[data-step]")].findIndex(e=>e.getAttribute("aria-pressed")==="true"),say:document.querySelector(".ns-say")?.textContent||"",label:[...document.querySelectorAll(".ns-pic svg")].find(e=>e.getClientRects().length)?.getAttribute("aria-label")||"",moving:document.getAnimations().filter(a=>a.effect?.target?.closest?.(".ns-pic")).length,name:(()=>{const v=[...document.querySelectorAll('.ns-pic svg')].find(e=>e.getClientRects().length),b=x=>x.toLowerCase().split(/\s+/).map(w=>w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}%]+$/gu,'')).filter(Boolean);if(!v)return'';const has=b(v.getAttribute('aria-label'));return[...v.querySelectorAll('text')].flatMap(e=>b(e.textContent)).filter(w=>!has.includes(w)).join(' ')})(),again:document.querySelector(".ns-again")?.checkVisibility()?document.querySelector(".ns-again").getAttribute("aria-label"):""}));

if(process.env.FRAMES){
 const dir=path.join(here,"frames");fs.mkdirSync(dir,{recursive:true});
 for(const w of[1440,390])for(const[k,id]of Object.entries(KIND)){if(k==="number")continue;
  const{c,p}=await open({w,url:G+"2026-w49-"+id,made:/8[1-8]$/.test(id)}),n=(await state(p)).n,shots=[];
  for(let i=0;i<n;i++){
   await p.locator("[data-step]").nth(i).click();
   for(const f of[0,.25,.5,.75,1]){await p.evaluate(f=>{const l=document.getAnimations().filter(a=>a.effect?.target?.closest?.(".ns-pic")),end=Math.max(1,...l.map(a=>a.effect.getComputedTiming().endTime));l.forEach(a=>{a.pause();a.currentTime=Math.min(end*f,a.effect.getComputedTiming().endTime-.01)})},f);shots.push((await p.locator(".ns-pic").screenshot()).toString("base64"))}
  }
  const m=await b.newPage({viewport:{width:w>500?1500:1000,height:600}});
  await m.setContent('<body style="margin:8px;font:600 14px system-ui"><div style="display:grid;grid-template-columns:repeat(5,1fr);gap:6px">'+shots.map((x,i)=>'<figure style="margin:0">'+(i%5?"&nbsp;":"Step "+(i/5+1))+'<img style="width:100%;display:block" src="data:image/png;base64,'+x+'"></figure>').join("")+"</div>");
  await m.screenshot({path:path.join(dir,k+"-"+w+".png"),fullPage:true});await m.close();await c.close();console.log("frames",k,w)}
 await b.close();s.close();process.exit(0)}
const FLOW={story:[G+W49[0],async p=>{}],steps:[G+W49[0],async p=>{for(const e of await p.locator("[data-step]").all())await e.click()}],keys:[G+W49[3],async p=>{const e=p.locator("[data-step]").first();if(await e.count()){await e.focus();await p.keyboard.press("ArrowRight");await p.keyboard.press("Enter")}}],
 again:[G+W49[8],async p=>{const e=p.locator(".ns-again");if(await e.count()){await e.click();await e.click()}}],detail:[G+W49[1],async p=>p.locator(".ns-full summary").click()],ask:[G+W49[2],async p=>p.locator(".ns-q").first().click()],next:[G+W49[4],async p=>{await p.locator(".ns-next").click();await p.waitForTimeout(500)}],
 front:["news.html",async p=>{}],filter:["news.html",async p=>{await p.locator('[data-pick="compliance"]').click();await p.locator('[data-pick="3"]').click()}],all:["news.html",async p=>p.locator("#nw-more").click()]};
if(process.env.CALLS||process.env.STORE){
 for(const who of["learner","trainer",null])for(const w of[1440,390])for(const[n,[url,f]]of Object.entries(FLOW)){const{c,p,req}=await open({w,url,who});await p.clock.runFor(16000);await f(p);await p.waitForTimeout(400);
  if(process.env.CALLS)console.log(who,w,n,"|",req.sort().join(" | "));else console.log(who,w,n,await p.evaluate(()=>JSON.stringify(Object.fromEntries(Object.keys(localStorage).sort().map(k=>[k,/session/.test(k)?"token":localStorage[k]])))));await c.close()}
 await b.close();s.close();process.exit(0)}

for(const id of W49)add("story-"+id.slice(9),{url:G+id,press:1},TWO);
for(const[k,id]of Object.entries(KIND))add("kind-"+k,{url:G+"2026-w49-"+id,press:1,made:/8[1-8]$/.test(id)},V);
add("kind-four",{url:G+"2026-w49-dev-85",press:1,made:1},V);
for(const k of["road","send","route","steps","path","bars","compare"])add("still-"+k,{url:G+"2026-w49-"+KIND[k],still:1,made:k==="compare"},TWO);
for(const k of["road","send","bars"])add("keys-"+k,{url:G+"2026-w49-"+KIND[k],keys:1},TWO);
add("broken-steps",{url:G+"2026-w49-dev-83",made:1,none:"np-own"},[[1440],[390],[320]]);add("broken-all",{url:G+"2026-w49-dev-84",made:1,none:"np-plain"},[[1440],[390],[320]]);add("no-picture",{url:G+"2026-w49-dev-86",made:1,none:"np-plain"},TWO);
add("older-story",{url:G+"2026-w48-dev-01",none:"np-plain"},TWO);add("noscript",{url:G+W49[0],nojs:1},TWO);add("signed-out",{url:G+W49[3],press:1,who:null},TWO);
add("front",{url:"news.html"},V);add("front-all",{url:"news.html",click:"#nw-more"},TWO);add("front-rules",{url:"news.html",click:'[data-pick="compliance"]'},TWO);
let bad=0;const lines=[];
async function run(o){
 const{c,p,E}=await open(o),why=[],look=async n=>{const r=await p.evaluate(probe);if(r.side>0)why.push(n+" sideways "+r.side);if(r.over.length)why.push(n+" overlap "+[...new Set(r.over)].slice(0,6).join("; "));if(r.small.length)why.push(n+" small "+r.small.slice(0,5).join("; "));if(r.low.length)why.push(n+" contrast "+[...new Set(r.low)].slice(0,5).join("; "));if(r.solid>1)why.push(n+" solid "+r.solid);if(r.h1!==1)why.push(n+" h1 "+r.h1);if(r.neg||r.undef)why.push(n+" bad words");
  // A thing drawn outside the picture, or over the box it goes to
  const x=await p.evaluate(()=>{const v=[...document.querySelectorAll(".ns-pic svg")].find(e=>e.getClientRects().length),out=[];if(!v||!v.matches(".nr"))return out;const R=v.getBoundingClientRect(),q=e=>e.getBoundingClientRect(),hit=(a,c)=>Math.min(a.right,c.right)-Math.max(a.left,c.left)>1&&Math.min(a.bottom,c.bottom)-Math.max(a.top,c.top)>1;
   v.querySelectorAll("rect,circle").forEach(e=>{const r=q(e);if(r.left<R.left-3||r.right>R.right+3||r.top<R.top-3||r.bottom>R.bottom+3)out.push("outside "+e.getAttribute("class"))});v.querySelectorAll(".nr-thing").forEach(t=>v.querySelectorAll(".nr-box,.nr-stop,.nr-post").forEach(e=>{if(hit(q(t),q(e)))out.push("thing over "+e.getAttribute("class"))}));v.querySelectorAll('text').forEach(e=>{const r=q(e),g=[...v.querySelectorAll('rect')].filter(k=>!k.matches('.nr-group')&&e.compareDocumentPosition(k)&2).filter(k=>{const c=q(k),m=(r.left+r.right)/2,n=(r.top+r.bottom)/2;return c.left<=m&&c.right>=m&&c.top<=n&&c.bottom>=n}).pop();if(g&&(r.left<q(g).left+1||r.right>q(g).right-1))out.push('words leave their box: '+e.textContent)});return[...new Set(out)]});if(x.length)why.push(n+" "+x.join(", "))};
 const shot=n=>p.screenshot({path:`${out}/${o.name}${n}.png`,fullPage:o.w<500});
 if(o.nojs){if(!/needs JavaScript/.test(await p.locator("main").innerText()))why.push("no line without script");await shot("")}
 else{
  let z=await state(p);
  if(o.still){if(z.moving||z.again)why.push("still but "+JSON.stringify(z));const want=/road/.test(o.name)?1:z.n-1;if(z.on!==want)why.push("rests on "+z.on);await look("still");await shot("");for(let i=0;i<z.n;i++){await p.locator("[data-step]").nth(i).click();const y=await state(p);if(y.on!==i||y.moving)why.push("still step "+i+JSON.stringify(y))}}
  else if(o.press){
   if(z.n){if(z.on!==0||!z.moving&&!/compare/.test(o.name)||z.again!=="Stop")why.push("start "+JSON.stringify(z));await p.clock.runFor(16000);await settle(p);z=await state(p);const rest=/road|dev-01|dev-02/.test(o.name)&&!/dev-0[12]\d/.test(o.name)?1:z.n-1;if(z.on!==rest||z.again!=="Play again")why.push("rest "+JSON.stringify(z))}
   await look("rest");await shot("");
   for(let i=0;i<z.n;i++){await p.locator("[data-step]").nth(i).click();const y=await state(p);if(y.on!==i||!y.moving&&!(i===0&&/compare/.test(o.name))||y.name||!y.say||y.label.includes(y.say))why.push("step "+(i+1)+" "+JSON.stringify(y));await settle(p);await look("step "+(i+1));await shot("-s"+(i+1))}
   if(z.n){await p.locator(".ns-again").click();let y=await state(p);if(y.on!==0||y.again!=="Stop")why.push("again "+JSON.stringify(y));await p.locator(".ns-again").click();await p.clock.runFor(16000);y=await state(p);if(y.on!==0||y.again!=="Play again")why.push("stop "+JSON.stringify(y))}
  }else if(o.keys){await p.clock.runFor(16000);await settle(p);await p.locator("[data-step]").first().focus();for(const[k,to]of[["ArrowRight",1],["ArrowLeft",0],["ArrowLeft",z.n-1]]){await p.keyboard.press(k);const y=await state(p),f=await p.evaluate(()=>document.activeElement.getAttribute("data-step"));if(y.on!==to||f!==String(to)||y.moving)why.push(k+" "+f+JSON.stringify(y))}await shot("");await p.locator("[data-step]").first().focus();await p.keyboard.press("Enter");const y=await state(p);if(y.on!==0||y.moving)why.push("Enter "+JSON.stringify(y))}
  else{await p.clock.runFor(16000);if(o.click)await p.locator(o.click).first().click();await settle(p);await look("page");if(o.none&&(z.n||!await p.locator(".ns-pic ."+o.none).count()))why.push("did not fall back to "+o.none);await shot("")}
 }
 if(E.length)why.push("errors "+E);if(why.length)bad++;lines.push((why.length?"FAIL ":"ok   ")+o.name+(why.length?" | "+why.join(" | "):""));await c.close()}
const n=J.length,t0=Date.now();await Promise.all(Array.from({length:4},async()=>{while(J.length){const j=J.shift();await run(j).catch(e=>{bad++;lines.push("FAIL "+j.name+" "+e.message.split("\n")[0])})}}));
console.log(lines.sort().join("\n"));console.log("failed",bad,"of",n,"in",Math.round((Date.now()-t0)/1000)+"s");await b.close();s.close();process.exit(bad?1:0);
