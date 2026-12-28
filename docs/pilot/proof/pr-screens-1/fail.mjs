// Join class in the real pages, service stubbed in the browser. node bar.mjs <root> <outdir>
import http from "http";import fs from "fs";import path from "path";
import {chromium} from "playwright";
const [root,out]=process.argv.slice(2);fs.mkdirSync(out,{recursive:true});
const T={html:"text/html",js:"text/javascript",css:"text/css",svg:"image/svg+xml",json:"application/json",mjs:"text/javascript"};
const s=http.createServer((q,r)=>{const f=path.join(root,decodeURIComponent(q.url.split("?")[0]));if(!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end()}r.writeHead(200,{"content-type":T[f.split(".").pop()]||"application/octet-stream"});r.end(fs.readFileSync(f))}).listen(0);
const base="http://127.0.0.1:"+s.address().port+"/next/",b=await chromium.launch({executablePath:process.env.CHROME_PATH});let bad=0;
const tok=Buffer.from(JSON.stringify({sub:"lg_synthetic",role:"learner",exp:Date.now()+864e5})).toString("base64url")+".sig";
async function oneF({page,w,who,link,theme="light",shot}){
 const c=await b.newContext({viewport:{width:w,height:800},colorScheme:theme}),p=await c.newPage(),E=[],calls=[];p.on("pageerror",e=>E.push(e.message));
 await c.route("**/*",r=>{const u=new URL(r.request().url());if(u.hostname==="127.0.0.1")return r.continue();calls.push(r.request().method()+" "+u.pathname);
  const a=u.pathname==="/me/class-link"?{ok:true,cohort:"2480",link:link?{url:"https://example.zoom.us/j/0",cohort:"2480"}:null}:u.pathname==="/leads/unread"?{ok:true,chat:2,email:1,lead:{name:"Dana Example"},client:{name:"Sample client"}}:u.pathname==="/me/progress"?{ok:true,ai:{metered:true,today:{usd:.86,n:9},limit:1}}:u.pathname==="/auth/profile"?{ok:true,profile:{cloud:"aws"}}:u.pathname==="/notifications"?{items:[],unread:0,next:null}:{ok:true};
  return r.fulfill({status:200,contentType:"application/json",headers:{"access-control-allow-origin":"*"},body:JSON.stringify(a)})});
 if(who)await c.addInitScript(([i,t])=>{localStorage.setItem("fde_identity",i);localStorage.setItem("fde_session",t);localStorage.setItem("fde-d:hub-tour","1")},[JSON.stringify({code:"SYNTHETIC",name:"Avery Example",role:who}),tok]);
 await p.goto(base+page);await p.waitForTimeout(900);
 const r=await p.evaluate(()=>{const v=e=>{const b=e.getBoundingClientRect();return b.width?{n:e.className.toString().split(" ").slice(0,2).join("."),l:Math.round(b.left),r:Math.round(b.right),w:Math.round(b.width),h:Math.round(b.height),t:Math.round(b.top)}:null};const bar=document.querySelector(".topbar-in"),k=[...bar.children].map(v).filter(Boolean),row=k.filter(x=>x.t<50&&x.n!=="topnav");let over=0;row.sort((a,b)=>a.l-b.l).forEach((x,i)=>{if(i&&x.l<row[i-1].r-1)over++});return{k,over,right:Math.max(...k.map(x=>x.r)),left:Math.min(...k.filter(x=>x.t<50).map(x=>x.l)),n:document.querySelectorAll(".class-link").length,small:k.filter(x=>x.t<50&&!/topnav|brand/.test(x.n)&&(x.w<43.5||x.h<39.5)).map(x=>x.n+x.w)}});
 const want=who==="learner"&&link&&page!=="trainer.html"?1:0,fetches=calls.filter(x=>x==="GET /me/class-link").length;
 const ok=r.n===want&&!r.over&&r.right<=w&&r.left>=0&&!r.small.length&&!E.length;if(!ok)bad++;
 console.log(ok?"ok  ":"FAIL",page,w,who||"signed out",link?"link":"no link","buttons",r.n,"right",r.right,ok?"":JSON.stringify([r,E]),page==="index.html"&&who?"class-link calls "+fetches:"");
 if(shot)await p.screenshot({path:`${out}/${shot}.png`,clip:{x:0,y:0,width:w,height:Math.min(260,800)}});await c.close()}


async function chk({mode,page,who="learner",click}){
 const c=await b.newContext({viewport:{width:1440,height:900}}),p=await c.newPage(),E=[];p.on("pageerror",e=>E.push(e.message));
 await c.route("**/*",r=>{const u=new URL(r.request().url());if(u.hostname==="127.0.0.1")return r.continue();
  if(mode==="abort")return r.abort();if(mode==="401")return r.fulfill({status:401,contentType:"application/json",headers:{"access-control-allow-origin":"*"},body:'{"ok":false}'});
  return r.fulfill({status:200,contentType:"application/json",headers:{"access-control-allow-origin":"*"},body:'{"ok":true}'})});
 await c.addInitScript(([i,t])=>{localStorage.setItem("fde_identity",i);localStorage.setItem("fde_session",t)},[JSON.stringify({code:"SYNTHETIC",name:"Avery Example",role:who}),tok]);
 await p.goto(base+page);await p.waitForTimeout(900);if(page==="index.html"){await p.keyboard.press("Escape");await p.waitForTimeout(300)}await p.click('[data-menu="client"]',{timeout:5000});
 let r=await p.evaluate(()=>({join:document.querySelectorAll(".class-link").length,over:document.documentElement.scrollWidth-innerWidth,rows:[...document.querySelectorAll("#tn-client .nm-row")].map(e=>e.innerText.trim())}));let good=!r.join&&r.over<=0&&!E.length&&r.rows.length>=2;
 if(click){await p.click('#tn-client a[href$="#architecture"]');await p.waitForTimeout(900);r=await p.evaluate(()=>({sel:document.querySelector("#cl-t-arch").getAttribute("aria-selected"),shown:!!document.querySelector("#cl-p-arch").offsetParent,menu:document.querySelector("#tn-client").hidden}));good=r.sel==="true"&&r.shown&&r.menu&&!E.length;if(who!=="qc"&&good){await p.click('[data-menu="client"]');await p.click('#tn-client a[href$="#email"]');await p.waitForTimeout(500);r.after=await p.evaluate(()=>document.body.getAttribute("data-cl-view"));good=r.after==="workspace"}}
 if(!good)bad++;console.log(good?"ok  ":"FAIL",mode,page,who,JSON.stringify(r),E.join());await c.close()}
await Promise.all([chk({mode:"401",page:"news.html"}),chk({mode:"abort",page:"news.html"}),chk({mode:"abort",page:"index.html"}),chk({mode:"ok",page:"news.html",click:1}),chk({mode:"ok",page:"client-lead.html#requirements",click:1}),chk({mode:"ok",page:"client-lead.html#requirements",who:"qc",click:1}),chk({mode:"ok",page:"news.html",who:"qc",click:1})]);await b.close();s.close();console.log("failed",bad);
