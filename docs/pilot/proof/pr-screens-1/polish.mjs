// Part 1 polish check: contrast, keyboard, long names and the AI limit states. node polish.mjs <root> <outdir>
import http from "http";import fs from "fs";import path from "path";import {chromium} from "playwright";
const [root,out]=process.argv.slice(2);fs.mkdirSync(out,{recursive:true});
const T={html:"text/html",js:"text/javascript",css:"text/css",svg:"image/svg+xml",json:"application/json"};
const s=http.createServer((q,r)=>{const f=path.join(root,decodeURIComponent(q.url.split("?")[0]));if(!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end()}r.writeHead(200,{"content-type":T[f.split(".").pop()]||"application/octet-stream"});r.end(fs.readFileSync(f))}).listen(0);
const base="http://127.0.0.1:"+s.address().port+"/next/",b=await chromium.launch({executablePath:process.env.CHROME_PATH});let bad=0,n=0;
const tok=Buffer.from(JSON.stringify({sub:"lg_synthetic",role:"learner",exp:Date.now()+864e5})).toString("base64url")+".sig";
const AI={ok:{metered:true,today:{usd:.2,n:2},limit:1},near:{metered:true,today:{usd:.95,n:9},limit:1},paused:{metered:true,today:{usd:1,n:12},limit:1,paused:{reason:"daily"}}};
const say=(ok,...a)=>{n++;if(!ok)bad++;console.log(ok?"ok  ":"FAIL",...a)};
async function one({w,theme,ai,long}){
 const id=[w,theme,ai,long?"long names":""].join(" ").trim();
 const c=await b.newContext({viewport:{width:w,height:760},colorScheme:theme,deviceScaleFactor:2}),p=await c.newPage(),E=[];p.on("pageerror",e=>E.push(e.message));
 const lead=long?"Maximiliana Featherstonehaugh-Montgomery":"Dana Example",co=long?"Northern Territories Agricultural Equipment Finance Group":"Sample client";
 await c.route("**/*",r=>{const u=new URL(r.request().url());if(u.hostname==="127.0.0.1")return r.continue();const a=u.pathname==="/me/class-link"?{ok:true,cohort:"2480",link:{url:"https://example.zoom.us/j/0",cohort:"2480"}}:u.pathname==="/leads/unread"?{ok:true,chat:long?128:2,email:1,lead:{name:lead},client:{name:co}}:u.pathname==="/me/progress"?{ok:true,ai:AI[ai],cloud:"gcp"}:{ok:true};return r.fulfill({status:200,contentType:"application/json",headers:{"access-control-allow-origin":"*"},body:JSON.stringify(a)})});
 await c.addInitScript(([i,t])=>{localStorage.setItem("fde_identity",i);localStorage.setItem("fde_session",t)},[JSON.stringify({code:"SYNTHETIC",name:long?"Bartholomew Wolfeschlegelsteinhausenberger":"Avery Example",role:"learner"}),tok]);
 await p.clock.install({time:new Date(2026,11,22,10)});await p.goto(base+"certifications.html");await p.clock.runFor(1500);await p.waitForTimeout(700);
 const phone=w<640,narrow=w<380;
 for(const [name,btn,box] of [["account",".av-btn","#av-menu"],phone?["client",narrow?".menu-btn":".client-icon","#tn-sheet"]:["client",'[data-menu="client"]',"#tn-client"]]){
  await p.focus(btn);await p.keyboard.press("Enter");await p.waitForTimeout(150);
  const open=await p.evaluate(q=>!document.querySelector(q).hidden,box);
  await p.keyboard.press("Tab");
  const f=await p.evaluate(q=>{const e=document.activeElement,c=getComputedStyle(e);return{inside:document.querySelector(q).contains(e),ring:c.outlineStyle!=="none"&&parseFloat(c.outlineWidth)>=2}},box);
  const m=await p.evaluate(q=>{
   const cv=document.createElement("canvas").getContext("2d",{willReadFrequently:true}),rgb=v=>{cv.clearRect(0,0,1,1);cv.fillStyle=v;cv.fillRect(0,0,1,1);return[...cv.getImageData(0,0,1,1).data]},L=c=>{const f=c.slice(0,3).map(v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4});return .2126*f[0]+.7152*f[1]+.0722*f[2]};
   const bg=e=>{for(;e;e=e.parentElement){const c=rgb(getComputedStyle(e).backgroundColor);if(c[3]>250)return c}return[255,255,255]};
   const box=document.querySelector(q),B=box.getBoundingClientRect(),low=[],cut=[],w=document.createTreeWalker(box,4);let t;
   while(t=w.nextNode()){const e=t.parentElement;if(!t.data.trim()||!e.offsetParent||e.closest(".sr-only"))continue;const a=L(rgb(getComputedStyle(e).color)),d=L(bg(e)),k=(Math.max(a,d)+.05)/(Math.min(a,d)+.05);if(k<4.5)low.push(t.data.trim().slice(0,24)+" "+k.toFixed(2));const r=document.createRange();r.selectNodeContents(t);const R=r.getBoundingClientRect(),clip=getComputedStyle(e).textOverflow==="ellipsis";if(!clip&&(R.right>B.right+1||R.left<B.left-1))cut.push(t.data.trim())}
   return{low,cut,in:B.left>=0&&B.right<=innerWidth+.5,ai:document.querySelector(".av-ai")?.innerText.replace(/\s+/g," ")}},box);
  if((ai!=="ok"&&name==="account"||long)&&(w===1440||w===390))await p.screenshot({path:`${out}/${id.replace(/ /g,"-")}-${name}.png`,clip:{x:phone?0:w-760,y:0,width:phone?w:760,height:560}});
  await p.keyboard.press("Escape");
  const back=await p.evaluate(([q,t])=>document.querySelector(q).hidden&&document.activeElement===document.querySelector(t),[box,btn]);
  const ok=open&&f.inside&&f.ring&&back&&!m.low.length&&!m.cut.length&&m.in&&!E.length;
  say(ok,name,id,ok?(name==="account"?m.ai:""):JSON.stringify({open,f,back,m,E}))}
 await c.close()}
const jobs=[];for(const w of [1440,390,320])for(const theme of ["light","dark"])for(const ai of ["ok","near","paused"])jobs.push({w,theme,ai});
for(const w of [1440,390,320])jobs.push({w,theme:"light",ai:"ok",long:true});
await Promise.all([0,1,2,3].map(async()=>{while(jobs.length)await one(jobs.shift())}));await b.close();s.close();console.log("failed",bad,"of",n);
