// Both News pages in every state, service stubbed in the browser.
//   . .audit-release/screens/env.sh; node .audit-release/screens/r15/news.mjs [filter]
import http from "http";import fs from "fs";import path from "path";
import {chromium} from "playwright";
const here=import.meta.dirname,root=path.resolve(process.env.ROOT||path.join(here,"../../..")),out=path.join(here,"p"),only=process.argv[2]||"";fs.mkdirSync(out,{recursive:true});
const T={html:"text/html",js:"text/javascript",css:"text/css",svg:"image/svg+xml",json:"application/json"};
const s=http.createServer((q,r)=>{const f=path.join(root,decodeURIComponent(q.url.split("?")[0]));if(!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end()}r.writeHead(200,{"content-type":T[f.split(".").pop()]||"application/octet-stream"});r.end(fs.readFileSync(f))}).listen(0);
const origin="http://127.0.0.1:"+s.address().port,base=origin+"/next/",b=await chromium.launch({executablePath:process.env.CHROME_PATH});
const tok=r=>Buffer.from(JSON.stringify({sub:"lg_synthetic",role:r,exp:Date.now()+9e10})).toString("base64url")+".sig";
const days=n=>Object.fromEntries(Array.from({length:n},(_,i)=>["w"+String(Math.floor(i/5)+1).padStart(2,"0")+"d"+(i%5+1),"completed"]));
// The approved drafts, only inside this check: stories.js mapped to the lines shape.
const w1={};new Function("window",fs.readFileSync(path.join(here,"../r12/stories.js"),"utf8"))(w1);
const M={Nov:"2026-11",Jan:"2027-01",Feb:"2027-02",Apr:"2027-04",Mar:"2027-03",Dec:"2026-12"},iso=d=>{const[m,n]=d.split(" ");return M[m]+"-"+n.padStart(2,"0")};
const L=Object.fromEntries(Object.entries(w1.S).map(([k,v])=>{const l={head:v.h,why:v.why,act:v.act};if(v.p)l.pic={kind:v.p[0],words:v.p[1]};if(v.roads){l.road={from:v.roads.from,old:v.roads.old,now:v.roads.now,to:v.roads.to};l.steps=v.roads.steps.map(x=>({date:iso(x.d),title:x.t,say:x.say,shut:!!x.shut,tag:x.tag||""}))}return["2026-w49-"+k,l]}));
const w0={};new Function("window",fs.readFileSync(path.join(root,"next/news-data.js"),"utf8"))(w0);
const ids=w0.NEWS.flatMap(w=>w.items.map(i=>i.id));
const at=new Date(2026,11,9,10),J=[];
const add=(name,o,views)=>views.forEach(v=>{const[w,theme]=[].concat(v);const n=[name,w,theme||"light"].join("-");if(n.includes(only))J.push({name:n,w,theme:theme||"light",...o})});
const ALL=[1920,1440,1024,768,390,320,[1440,"dark"],[390,"dark"]];
const F="news.html",G="news-story.html#";
add("front",{url:F},ALL);add("front-drawn",{url:F,lines:1},ALL);add("front-out",{url:F,who:null},[1440,390]);
add("front-rules",{url:F,click:'[data-pick="compliance"]'},[1440,390,320]);add("front-own",{url:F,click:'[data-pick="3"]'},[1440,390,320]);add("front-few",{url:F,click:'[data-pick="4"]'},[1440,390]);
add("front-all",{url:F,click:"#nw-more"},[1440,390]);add("front-late",{url:F,at:new Date(2027,5,1,10)},[1440,390]);
for(const k of["dev-01","dev-02","dev-04"])add("drawn-"+k,{url:G+"2026-w49-"+k,lines:1},ALL);
for(const k of Object.keys(L))add("lines-"+k,{url:G+k,lines:1},[1440,390,320]);
add("passed",{url:G+"2026-w47-dev-02"},[1440,390]);add("old-link",{url:F+"#2026-w47-dev-03",to:"news-story.html#2026-w47-dev-03"},[1440]);add("unknown",{url:G+"2026-w01-dev-99"},[1440,390,320]);add("missing",{url:"news-story.html"},[1440]);
add("ask-front",{url:F,click:"#nw-ask",ask:"What does the top story mean for me?"},[1440,390]);add("ask-story",{url:G+ids[0],click:".ns-q",ask:"What should I check with a client?"},[1440,390]);
add("still",{url:G+"2026-w49-dev-01",lines:1,still:1},[1440]);
for(const id of ids)add("story-"+id,{url:G+id,open:1},[1440,390]);
for(const id of ids.slice(0,3))add("page-"+id,{url:G+id},ALL);
const probe=()=>{const vis=e=>e.getClientRects().length&&!e.closest(".sr-only")&&getComputedStyle(e).visibility!=="hidden",$$=(q,r=document)=>[...r.querySelectorAll(q)].filter(vis),box=e=>e.getBoundingClientRect(),over=[];
 const hit=(a,c)=>Math.min(a.right,c.right)-Math.max(a.left,c.left)>1&&Math.min(a.bottom,c.bottom)-Math.max(a.top,c.top)>1;
 const name=e=>(e.className.baseVal??e.className)+" "+e.textContent.trim().slice(0,30);
 const group=l=>l.forEach((e,i)=>l.slice(i+1).forEach(x=>{if(hit(box(e),box(x)))over.push(name(e)+" / "+name(x))}));
 const words=e=>{const r=document.createRange();r.selectNodeContents(e);return[...r.getClientRects()].filter(x=>x.width)};
 $$("main .nw-first,main .nw-list,main #nw-dates,main .nw-picks,main .nw-kinds,main .nw-weeks,main .nw-top,main .ns-grid,main .ns-side,main .ns-foot,main .ns-dates,main .ns-head,main .ns-stage").forEach(g=>group([...g.children].filter(e=>vis(e)&&!e.matches(".ns-again"))));
 $$(".ns-again").forEach(e=>$$(".ns-pic svg text,.ns-pic svg rect").forEach(x=>{if(hit(box(e),box(x)))over.push("replay over "+x.textContent)}));
 $$(".nw-wk,.nw-soon a,.ns-dates button").forEach(g=>group([...g.children].filter(vis)));
 // Words that leave their own box
 $$("main :is(a,button,h1,h2,h3,p,li,span,b,time)").forEach(e=>{const r=box(e);for(const x of words(e))if(x.right>r.right+2||x.bottom>r.bottom+4||x.left<r.left-2){over.push("cut "+name(e));break}});
 $$("main svg.np,main svg.nr").forEach(v=>{const r=box(v);$$("text",v).forEach(t=>{const x=box(t);if(x.left<r.left-1||x.right>r.right+1||x.top<r.top-1||x.bottom>r.bottom+1)over.push("svg cut "+name(t))});const t=$$("text",v);t.forEach((e,i)=>t.slice(i+1).forEach(x=>{const p=box(e),q=box(x);if(Math.min(p.right,q.right)-Math.max(p.left,q.left)>2&&Math.min(p.bottom,q.bottom)-Math.max(p.top,q.top)>p.height*.35)over.push("svg "+e.textContent+" / "+x.textContent)}));t.forEach(e=>{const px=parseFloat(e.getAttribute("font-size"))*r.width/v.viewBox.baseVal.width*(1);if(px<10)over.push("tiny "+px.toFixed(1)+" "+e.textContent)})});
 const cv=document.createElement("canvas").getContext("2d",{willReadFrequently:true}),rgb=c=>{cv.clearRect(0,0,1,1);cv.fillStyle=c;cv.fillRect(0,0,1,1);const d=cv.getImageData(0,0,1,1).data;return[d[0],d[1],d[2],d[3]/255]},lum=c=>{const f=c.slice(0,3).map(v=>(v/=255)<=.03928?v/12.92:((v+.055)/1.055)**2.4);return .2126*f[0]+.7152*f[1]+.0722*f[2]};
 const back=e=>{for(;e;e=e.parentElement){const c=rgb(getComputedStyle(e).backgroundColor);if(c[3]>.99)return c}return[255,255,255,1]},ratio=(a,c)=>{const x=lum(a),y=lum(c);return(Math.max(x,y)+.05)/(Math.min(x,y)+.05)},low=[];
 $$("main *").filter(e=>!e.closest("svg")&&!e.disabled&&!e.closest(":disabled")&&[...e.childNodes].some(n=>n.nodeType===3&&n.data.trim())).forEach(e=>{const k=ratio(rgb(getComputedStyle(e).color),back(e));if(k<4.5)low.push(k.toFixed(2)+" "+name(e))});
 // Drawn words: against the shape painted under them, else the page
 $$("main svg text").forEach(t=>{const v=t.ownerSVGElement,p=box(t),cx=(p.left+p.right)/2,cy=(p.top+p.bottom)/2;let under=back(v);for(const g of v.querySelectorAll("rect,.np-fill,circle")){if(t.compareDocumentPosition(g)&4)break;const r=box(g),c=getComputedStyle(g).fill;if(c!=="none"&&r.left<=cx&&r.right>=cx&&r.top<=cy&&r.bottom>=cy)under=rgb(c)}const k=ratio(rgb(getComputedStyle(t).fill),under);if(k<4.5)low.push(k.toFixed(2)+" svg "+t.textContent)});
 const small=$$("main a,main button,main input,main summary").filter(e=>box(e).height<43.5||box(e).width<43.5).map(e=>name(e)+" "+Math.round(box(e).width)+"x"+Math.round(box(e).height));
 return{side:Math.max(document.documentElement.scrollWidth,...$$("main *").filter(e=>!e.closest("svg")).map(e=>box(e).right))-innerWidth,over,small,low,solid:$$("main .btn").filter(e=>!e.matches(".btn-quiet")).length,h1:$$("h1").length,neg:/-\d+ days/.test(document.body.innerText),foot:document.querySelector("main").getBoundingClientRect().bottom+scrollY,undef:/undefined|null|NaN/.test(document.querySelector("main").innerText)}};
let bad=0;const lines=[],reqs=new Set();
async function one(o){
 const who="who" in o?o.who:"learner",c=await b.newContext({viewport:{width:o.w,height:o.w<500?844:o.w>1500?1080:900},colorScheme:o.theme,timezoneId:"America/New_York",reducedMotion:o.still?"reduce":"no-preference"}),p=await c.newPage(),E=[],why=[];
 p.on("pageerror",e=>E.push(e.message));
 await c.route("**/*",async r=>{const u=new URL(r.request().url());if(u.origin===origin){if(o.lines&&u.pathname.endsWith("/news-data.js"))return r.fulfill({contentType:"text/javascript",body:fs.readFileSync(path.join(root,"next/news-data.js"),"utf8")+";(function(L){NEWS.forEach(function(w){w.items.forEach(function(s){if(L[s.id])s.lines=L[s.id]})})})("+JSON.stringify(L)+")"});return r.continue()}
  if(r.request().method()!=="OPTIONS"){const k=r.request().method()+" "+u.pathname;reqs.add(k);if(!/^GET \/(leads\/unread|me\/class-link|me\/progress)$/.test(k))why.push("new request "+k)}
  const a={"/leads/unread":{ok:true,chat:0,email:0},"/uprog/get":{ok:true,progress:days(11)},"/notifications":{items:[],unread:0,next:null}}[u.pathname]||{ok:true};
  return r.fulfill({status:200,contentType:"application/json",headers:{"access-control-allow-origin":"*","access-control-allow-headers":"*"},body:JSON.stringify(a)}).catch(()=>{})});
 if(who)await c.addInitScript(([i,t,d])=>{localStorage.setItem("fde_identity",i);localStorage.setItem("fde_session",t);localStorage.setItem("fde-d:v1",JSON.stringify({days:Object.fromEntries(Object.keys(JSON.parse(d)).map(k=>[k,"done"]))}))},[JSON.stringify({code:"SYNTHETIC",name:"Avery Example",role:who}),tok(who),JSON.stringify(days(11))]);
 await p.clock.install({time:o.at||at});await p.goto(base+o.url);
 await p.waitForFunction(()=>window.FDE_ASK&&document.querySelector("main .is-ready"),null,{timeout:9000}).catch(()=>E.push("not ready"));
 await p.evaluate(()=>document.querySelectorAll('dialog[open], .login-overlay, #fde-login').forEach(n=>n.remove()));
 if(o.to&&!p.url().endsWith(o.to))why.push("went to "+p.url());
 if(o.still){const z=await p.evaluate(()=>({on:document.querySelector('[data-step][aria-pressed="true"]').dataset.step,again:document.querySelector(".ns-again").getClientRects().length,moving:document.getAnimations().length}));if(z.on!=="1"||z.again||z.moving)why.push("still "+JSON.stringify(z))}
 await p.clock.runFor(5000);
 if(o.open)await p.locator(".ns-full summary").click();
 if(o.click){await p.locator(o.click).first().click();await p.clock.runFor(1000)}
 if(o.ask){const a=await p.evaluate(()=>({v:document.querySelector("#ask-input").value,log:document.querySelector(".ask-log")?.innerText||"",on:document.activeElement.id}));if(a.v!==o.ask||a.log.includes(o.ask))why.push("ask "+JSON.stringify(a))}
 await p.waitForTimeout(o.lines?1200:80);
 const r=await p.evaluate(probe);
 if(E.length)why.push("errors "+E);if(r.side>0)why.push("sideways "+r.side);if(r.over.length)why.push("overlap "+[...new Set(r.over)].slice(0,6).join("; "));if(r.small.length)why.push("small "+r.small.slice(0,5).join("; "));if(r.low.length)why.push("contrast "+[...new Set(r.low)].slice(0,5).join("; "));if(r.solid>1)why.push("solid "+r.solid);if(r.h1!==1)why.push("h1 "+r.h1);if(r.neg)why.push("negative days");if(r.undef)why.push("undefined shown");
 await p.evaluate(()=>{document.activeElement.blur();scrollTo(0,0)});await p.waitForTimeout(o.open?200:0);
 await p.screenshot({path:`${out}/${o.name}.png`,fullPage:o.w<500||!!o.open||!!process.env.FULL});
 if(why.length)bad++;lines.push((why.length?"FAIL ":"ok   ")+o.name+" h"+Math.round(r.foot)+(why.length?" | "+why.join(" | "):""));await c.close()}
const n=J.length,t0=Date.now();await Promise.all(Array.from({length:10},async()=>{while(J.length){const j=J.shift();await one(j).catch(e=>{bad++;lines.push("FAIL "+j.name+" "+e.message.split("\n")[0])})}}));
console.log(lines.sort().filter(l=>process.env.ALL||!l.startsWith("ok")||!/^ok   (story|lines)-/.test(l)).join("\n"));console.log("requests:",[...reqs].sort().join(", "));
console.log("failed",bad,"of",n,"in",Math.round((Date.now()-t0)/1000)+"s");await b.close();s.close();process.exit(bad?1:0);
