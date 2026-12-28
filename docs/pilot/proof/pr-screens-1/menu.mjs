// Join class in the real pages, service stubbed in the browser. node bar.mjs <root> <outdir>
import http from "http";import fs from "fs";import path from "path";
import {chromium} from "playwright";
const [root,out]=process.argv.slice(2);fs.mkdirSync(out,{recursive:true});
const T={html:"text/html",js:"text/javascript",css:"text/css",svg:"image/svg+xml",json:"application/json",mjs:"text/javascript"};
const s=http.createServer((q,r)=>{const f=path.join(root,decodeURIComponent(q.url.split("?")[0]));if(!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end()}r.writeHead(200,{"content-type":T[f.split(".").pop()]||"application/octet-stream"});r.end(fs.readFileSync(f))}).listen(0);
const base="http://127.0.0.1:"+s.address().port+"/next/",b=await chromium.launch({executablePath:process.env.CHROME_PATH});let bad=0;
const tok=Buffer.from(JSON.stringify({sub:"lg_synthetic",role:"learner",exp:Date.now()+864e5})).toString("base64url")+".sig";
async function one({page,w,who,link,theme="light",shot}){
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

async function menu({w,theme,which,who="learner"}){
 const c=await b.newContext({viewport:{width:w,height:760},colorScheme:theme}),p=await c.newPage(),E=[];p.on("pageerror",e=>E.push(e.message));
 await c.route("**/*",r=>{const u=new URL(r.request().url());if(u.hostname==="127.0.0.1")return r.continue();const a=u.pathname==="/me/class-link"?{ok:true,cohort:"2480",link:{url:"https://example.zoom.us/j/0",cohort:"2480"}}:u.pathname==="/leads/unread"?{ok:true,chat:2,email:1,lead:{name:"Dana Example"},client:{name:"Sample client"}}:u.pathname==="/me/progress"?{ok:true,ai:{metered:true,today:{usd:.86,n:9},limit:1},cloud:"aws"}:{ok:true};return r.fulfill({status:200,contentType:"application/json",headers:{"access-control-allow-origin":"*"},body:JSON.stringify(a)})});
 await c.addInitScript(([i,t])=>{localStorage.setItem("fde_identity",i);localStorage.setItem("fde_session",t)},[JSON.stringify({code:"SYNTHETIC",name:"Avery Example",role:who}),tok]);
 await p.clock.install({time:new Date(2026,11,22,10)});await p.goto(base+"certifications.html");await p.clock.runFor(1500);await p.waitForTimeout(900);
 const phone=w<640,btn=which==="account"?".av-btn":phone?".client-icon":'[data-menu="client"]',box=which==="account"?"#av-menu":phone?"#tn-sheet":"#tn-client";
 await p.click(btn);await p.waitForTimeout(250);
 const r=await p.evaluate(q=>{const m=document.querySelector(q),b=m.getBoundingClientRect(),k=[...m.querySelectorAll("a,button,summary")].filter(e=>e.offsetParent);return{in:b.left>=0&&b.right<=innerWidth,small:k.filter(e=>e.getBoundingClientRect().height<43.5).length,noicon:[...m.querySelectorAll(".nm-row")].filter(e=>e.offsetParent&&!e.querySelector(".nm-ic svg")).map(e=>e.innerText.trim()),rows:[...m.querySelectorAll(".nm-row")].filter(e=>e.offsetParent).map(e=>e.innerText.replace(/\s+/g," ").trim())}},box);
 await p.keyboard.press("Escape");const back=await p.evaluate(q=>document.querySelector(q).hidden,box);
 const good=r.in&&!r.small&&!E.length&&back&&r.noicon.join()===(which==="account"?"Log out":"");if(!good)bad++;console.log(good?"ok  ":"FAIL",which,w,theme,who,r.rows.join(" | "),good?"":JSON.stringify([r,E,back]));
 await p.click(btn);await p.waitForTimeout(150);await p.screenshot({path:`${out}/menu-${which}-${w}-${theme}-${who}.png`,clip:{x:w>640?w-760:0,y:0,width:Math.min(760,w),height:w>640?480:760}});await c.close()}
const jobs=[];for(const which of ["client","account"])for(const [w,theme] of [[1440,"light"],[1440,"dark"],[640,"light"],[390,"dark"],[390,"light"],[360,"light"],[320,"light"]])if(!(which==="client"&&w<390))jobs.push({w,theme,which});
jobs.push({w:1440,theme:"light",which:"client",who:"qc"},{w:1440,theme:"light",which:"account",who:"trainer"});
const q=jobs.slice();await Promise.all([0,1,2].map(async()=>{while(q.length)await menu(q.shift())}));await b.close();s.close();console.log("failed",bad,"of",jobs.length);
