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
const jobs=[];for(const page of ["index.html","w03d2.html","news.html","certifications.html","atlas.html"])for(const w of [320,360,390,700,800,1000,1440])jobs.push({page,w,who:"learner",link:true,shot:page==="index.html"?`join-${w}`:""});
for(const w of [320,390,800,1440]){jobs.push({page:"index.html",w,who:"learner",link:false,shot:"none-"+w},{page:"index.html",w,who:"",link:true},{page:"trainer.html",w,who:"trainer",link:true})}
jobs.push({page:"index.html",w:1440,who:"learner",link:true,theme:"dark",shot:"join-dark"},{page:"index.html",w:390,who:"learner",link:true,theme:"dark",shot:"join-390-dark"});
const q=jobs.slice();await Promise.all([0,1,2,3].map(async()=>{while(q.length)await one(q.shift())}));
await b.close();s.close();console.log("failed",bad,"of",jobs.length);
