// The curriculum page in every state, service stubbed in the browser.
//   . .audit-release/screens/env.sh; node .audit-release/screens/r14/home.mjs [filter]      (ROOT=<dir> CALLS=1: only print each role's requests)
import http from "http";import fs from "fs";import path from "path";
import {chromium} from "playwright";
const here=import.meta.dirname,root=path.resolve(process.env.ROOT||path.join(here,"../../..")),out=path.join(here,"p"),only=process.argv[2]||"";fs.mkdirSync(out,{recursive:true});
const T={html:"text/html",js:"text/javascript",css:"text/css",svg:"image/svg+xml",json:"application/json",mjs:"text/javascript"};
const s=http.createServer((q,r)=>{const f=path.join(root,decodeURIComponent(q.url.split("?")[0]));if(!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end()}r.writeHead(200,{"content-type":T[f.split(".").pop()]||"application/octet-stream"});r.end(fs.readFileSync(f))}).listen(0);
const base="http://127.0.0.1:"+s.address().port+"/next/",b=await chromium.launch({executablePath:process.env.CHROME_PATH});
const tok=r=>Buffer.from(JSON.stringify({sub:"lg_synthetic",role:r,exp:Date.now()+9e10})).toString("base64url")+".sig";
const days=n=>Object.fromEntries(Array.from({length:n},(_,i)=>["w"+String(Math.floor(i/5)+1).padStart(2,"0")+"d"+(i%5+1),"completed"]));
const at=(m,d,h=10,mi=0)=>new Date(2026,m-1,d,h,mi);
const work=(week,tickets,pr,read=true)=>({ok:true,week,cloud:"aws",weeks:[{week,client:{key:"sample"},pr:pr?{state:pr}:null,tickets}],forks:[{client:"sample",read}],ai:{metered:true,today:{usd:.86,n:9},limit:1}});
const MID={at:at(12,9),done:16,work:work(4,{total:4,done:2},null)};
// want: [rows in order, the first row's date line, words under the list]
const S={
 mid:{...MID,want:["tickets,pr,interview,design",/^Was due Tue 12\/8\. 2 of 4 done$/,""]},
 out:{at:at(12,7),want:["tickets,pr,interview,design",/^Due Tue 12\/8$/,""],who:null},
 loading:{...MID,hold:true,want:["tickets,pr,interview,design",/^Was due Tue 12\/8$/,""]},
 loadpr:{at:at(12,11,13),done:19,work:work(4,{total:4,done:2},"open"),hold:true,want:["tickets,pr,interview,design",/^Was due Tue 12\/8$/,""]},
 loaddone:{at:at(12,10),done:18,work:work(4,{total:4,done:4},"merged"),hold:true,want:["tickets,pr,interview,design",/^Was due Tue 12\/8$/,""]},
 first:{...MID,fresh:true,want:["tickets,pr,interview,design",/2 of 4 done$/,""]},
 weekend:{at:at(12,12),done:20,work:work(4,{total:4,done:3},"open"),want:["tickets,pr,interview,design",/^Was due Tue 12\/8\. 3 of 4 done$/,""]},
 down:{...MID,down:true,want:["tickets,pr,interview,design",/^Was due Tue 12\/8$/,""]},
 workdone:{at:at(12,10),done:18,work:work(4,{total:4,done:4},"merged"),want:["interview,design",/^Due Fri 12\/11$/,"Tickets done Pull request merged"]},
 fripm:{at:at(12,11,13),done:19,work:work(4,{total:4,done:4},"open"),want:["pr,interview,design",/^Was due Fri 12\/11, noon\. Open, not merged yet$/,"Tickets done"]},
 closed:{at:at(12,10),done:18,work:work(4,{total:4,done:1},"closed"),want:["tickets,pr,interview,design",/1 of 4 done$/,""]},
 holiday:{at:at(12,22),done:11,cohort:"2480",work:work(3,{total:3,done:1},null),want:["tickets,pr,interview,design",/^Was due Mon 12\/21\. 1 of 3 done$/,""]},
 nofork:{at:at(12,11,13),done:19,work:work(4,{total:4,done:4},null,false),want:["pr,interview,design",/^Was due Fri 12\/11, noon$/,"Tickets done"]},
 day1:{at:at(12,7,9),done:0,work:work(1,{total:0,done:0},null),want:["tickets,pr,interview,design",/^Due Tue 12\/8$/,""]},
 alldone:{at:at(12,10),done:20,work:work(4,{total:4,done:4},"merged"),want:["interview,design",/^Due Fri 12\/11$/,"Tickets done Pull request merged"]},
 other:{...MID,hash:"#week-2",want:["tickets,pr,interview,design",/2 of 4 done$/,""],week:"Week 4"},
 locked:{...MID,hash:"#week-8",want:["tickets,pr,interview,design",/2 of 4 done$/,""],week:"Week 4"},
 qc:{...MID,who:"qc",want:null},trainer:{...MID,who:"trainer",want:null},admin:{...MID,who:"admin",want:null}
};
const V=[[1920,"light"],[1440,"light"],[1024,"light"],[768,"light"],[390,"light"],[320,"light"],[1440,"dark"],[390,"dark"]];
const probe=()=>{const $$=(q,r=document)=>[...r.querySelectorAll(q)].filter(e=>e.getClientRects().length&&!e.closest(".sr-only")),box=e=>{const r=e.getBoundingClientRect();return{l:r.left,r:r.right,t:r.top,b:r.bottom,w:r.width,h:r.height}};
 const hit=(a,c)=>Math.min(a.r,c.r)-Math.max(a.l,c.l)>1&&Math.min(a.b,c.b)-Math.max(a.t,c.t)>1,over=[];
 const group=(n,l)=>l.forEach((e,i)=>l.slice(i+1).forEach(x=>{if(hit(box(e),box(x)))over.push(n+": "+e.textContent.trim().slice(0,30)+" / "+x.textContent.trim().slice(0,30))}));
 group("label",$$(".ph-lbl"));group("tab",$$(".wk-tab"));group("column",$$("#hub-due,.wk-body,.wk-title"));$$(".due-row,.day-link,.tb-half").forEach(r=>group("row",[...r.children].filter(e=>e.getClientRects().length&&!e.matches(".sr-only"))));$$(".day-main,.wk-tab,.due-t b").forEach(r=>group("inside",[...r.children].filter(e=>!e.matches(".sr-only"))));
 $$(".due-t,.day-main,.wk-tab,.due-row .btn,.day-side").forEach(e=>{if(e.scrollWidth>e.clientWidth+1&&e.clientWidth)over.push("cut: "+e.className+" "+e.textContent.trim().slice(0,30))});
 const words=e=>e?[...e.childNodes].map(n=>n.nodeType===3?n.data:n.matches?.(".sr-only")||getComputedStyle(n).display==="none"?"":words(n)).join(""):"",say=q=>words(document.querySelector(q)).replace(/\s+/g," ").trim();
 return{side:Math.max(document.documentElement.scrollWidth,...$$("main *").filter(e=>!e.closest(".wk-strip")).map(e=>box(e).r))-innerWidth,over,small:$$("main a,main button").filter(e=>box(e).h<43.5||box(e).w<43.5).map(e=>e.className+" "+e.textContent.trim().slice(0,20)+" "+Math.round(box(e).w)+"x"+Math.round(box(e).h)),
  solid:$$("main .btn-primary, main .due-next").map(e=>e.className+" "+e.textContent.trim()),rows:$$(".due-row").map(e=>e.dataset.due).join(),first:say(".due-row .due-s"),done:$$(".due-done li").map(e=>e.textContent.trim()).join(" "),week:say("#due-week"),
  boxes:["#hub-due",".wk-sec:not([hidden]) .days","#resources",...[0,1,2,3].map(i=>`.due-row:nth-child(${i+1})`)].map(q=>{const e=document.querySelector(q);return e?q+" "+["l","t","w","h"].map(k=>Math.round(box(e)[k])).join():q}),
  cols:$$("#hub-due,.wk-sec:not([hidden]) .wk-body").map(e=>[Math.round(box(e).l),Math.round(box(e).t),Math.round(box(e).w),Math.round(box(e).h)].join())}};
let bad=0;const lines=[],calls={};
async function one([name,o],[w,theme]){
 const who="who" in o?o.who:"learner",c=await b.newContext({viewport:{width:w,height:w<500?844:w>1500?1080:820},colorScheme:theme,timezoneId:"America/New_York"}),p=await c.newPage(),E=[],req=[];let free;const gate=new Promise(r=>free=r);
 p.on("pageerror",e=>E.push(e.message));
 await c.route("**/*",async r=>{const u=new URL(r.request().url());if(u.hostname==="127.0.0.1")return r.continue();if(r.request().method()!=="OPTIONS")req.push(r.request().method()+" "+u.pathname);
  if(u.pathname==="/me/progress"&&o.hold)await gate;const fail=o.down&&u.pathname!=="/uprog/get";
  const a={"/me/class-link":{ok:true,cohort:o.cohort||"2510",link:{url:"https://example.zoom.us/j/0"}},"/leads/unread":{ok:true,chat:2,email:1,lead:{name:"Dana Example"},client:{name:"Sample client"}},"/me/progress":o.work||{ok:true},"/uprog/get":{ok:true,progress:days(o.done||0)},"/notifications":{items:[],unread:0,next:null}}[u.pathname]||{ok:true};
  return r.fulfill({status:fail?500:200,contentType:"application/json",headers:{"access-control-allow-origin":"*","access-control-allow-headers":"*"},body:JSON.stringify(fail?{ok:false}:a)}).catch(()=>{})});
 if(who)await c.addInitScript(([i,t,d])=>{localStorage.setItem("fde_identity",i);localStorage.setItem("fde_session",t);localStorage.setItem("fde_progress_"+JSON.parse(i).code,d)},[JSON.stringify({code:"SYNTHETIC",name:"Avery Example",role:who}),tok(who),JSON.stringify(o.fresh?{}:days(o.done||0))]);
 await p.clock.install({time:o.at});await p.goto(base+"index.html?tour=off"+(o.hash||""));
 await p.waitForFunction(()=>document.querySelector(".ask-fab"),null,{timeout:9000}).catch(()=>E.push("no Ask"));await p.waitForTimeout(500);
 await p.evaluate(()=>{document.querySelectorAll('dialog[open], .login-overlay, #fde-login').forEach(n=>n.remove());scrollTo(0,0)});
 (calls[who||"signed out"]??=new Set()).add(req.slice().sort().join(", "));
 if(process.env.CALLS)return c.close();
 const r=await p.evaluate(probe),why=[];
 if(E.length)why.push("errors "+E);if(r.side>0)why.push("sideways "+r.side);if(r.over.length)why.push("overlap "+r.over.join("; "));if(r.small.length)why.push("small "+r.small.join("; "));if(r.solid.length!==1)why.push("solid "+r.solid);
 if(req.some(x=>!/^GET |^POST \/(uprog\/get|auth)/.test(x)))why.push("writes "+req);if(req.filter(x=>x==="GET /me/progress").length>1)why.push("asked twice");
 if(o.want){if(r.rows!==o.want[0])why.push("rows "+r.rows);if(!o.want[1].test(r.first))why.push("first: "+r.first);if(r.done!==o.want[2])why.push("done: "+r.done);if((o.week||"")!==r.week)why.push("week: "+r.week);if(!/^due-next|btn due-next/.test(r.solid[0]||""))why.push("solid is not the first row")}
 else if(r.rows||r.cols.length!==1)why.push("panel shown to "+who);
 await p.screenshot({path:`${out}/${name}-${w}-${theme}.png`,fullPage:w<500});
 if(o.hold){const was=await p.evaluate(()=>document.querySelector("#due-list").innerHTML);free();await p.waitForFunction(x=>document.querySelector("#due-list").innerHTML!==x,was,{timeout:4000}).catch(()=>why.push("status never came"));const z=await p.evaluate(probe);if(name==="loaddone"){r.boxes.length=z.boxes.length=3}if(z.boxes.join()!==r.boxes.join())why.push("moved "+r.boxes.filter((x,i)=>x!==z.boxes[i])+" -> "+z.boxes.filter((x,i)=>x!==r.boxes[i]))}
 if(why.length)bad++;lines.push((why.length?"FAIL ":"ok   ")+[name,w,theme].join(" ")+" | "+r.cols.join(" ")+(why.length?" | "+why.join(" | "):""));await c.close()}
const q=[];for(const e of Object.entries(S))for(const v of V){const n=[e[0],...v].join("-");if(n.includes(only)&&(!process.env.CALLS||v[0]===1440&&v[1]==="light"))q.push([e,v])}
const n=q.length,t0=Date.now();await Promise.all(Array.from({length:8},async()=>{while(q.length){const j=q.shift();await one(...j).catch(e=>{bad++;lines.push("FAIL "+j[0][0]+" "+j[1]+" "+e.message.split("\n")[0])})}}));
if(!process.env.CALLS)console.log(lines.sort().join("\n"));for(const k in calls)console.log("requests,",k+":",[...calls[k]].join("  OR  "));
console.log("failed",bad,"of",n,"in",Math.round((Date.now()-t0)/1000)+"s");await b.close();s.close();process.exit(bad?1:0);
