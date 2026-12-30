// node margins.mjs <before root> <after root> <outdir>: every next/ page, both builds; lists elements newly past the right edge, newly clipped text, and page errors.
import {files} from "../serve.mjs";
import http from "http";import fs from "fs";import path from "path";import {chromium} from "playwright";
const [,,B,F,out]=process.argv;fs.mkdirSync(out,{recursive:true});
const T={html:"text/html",js:"text/javascript",css:"text/css",svg:"image/svg+xml",json:"application/json",mjs:"text/javascript"};
const serve=root=>new Promise(k=>{const s=http.createServer(files(root,T)).listen(0,"127.0.0.1",()=>k("http://127.0.0.1:"+s.address().port+"/next/"))});
const b0=await serve(B),b1=await serve(F),br=await chromium.launch({executablePath:process.env.CHROME_PATH});
const lessons=/^w\d\dd\d\.html$/,pages=fs.readdirSync(path.join(F,"next")).filter(f=>f.endsWith(".html")&&(!lessons.test(f)||/^w0[1-4]d1/.test(f)));
const probe=()=>{const W=document.documentElement.clientWidth,o=new Set();for(const e of document.querySelectorAll("body *")){const r=e.getBoundingClientRect();if(!r.width||!r.height||e.closest(".sr-only,[hidden]"))continue;let p=e.parentElement,sc=false;for(;p&&p!==document.body;p=p.parentElement){const s=getComputedStyle(p).overflowX;if(s!=="visible"){sc=true;break}}
if(!sc&&r.right>W+1&&getComputedStyle(e).position!=="fixed")o.add("edge "+e.tagName+"."+String(e.className.baseVal??e.className).split(" ")[0]);
if(e.children.length===0&&e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).overflowX!=="visible"&&e.clientWidth)o.add("cut "+e.tagName+"."+String(e.className.baseVal??e.className).split(" ")[0])}return[...o]};
const jobs=[];for(const p of pages)for(const w of [320,390,768,1024,1440,1920])jobs.push([p,w]);let bad=0,n=jobs.length;
await Promise.all(Array.from({length:10},async()=>{while(jobs.length){const [p,w]=jobs.shift(),got=[];for(const [i,b] of [b0,b1].entries()){const c=await br.newContext({viewport:{width:w,height:900},reducedMotion:"reduce"}),g=await c.newPage(),er=[];g.on("pageerror",e=>er.push("error "+e.message.slice(0,80)));await g.route(u=>!String(u).startsWith("http://127.0.0.1"),r=>r.abort());await g.goto(b+p,{waitUntil:"load"}).catch(()=>{});await g.waitForTimeout(250);got.push([...await g.evaluate(probe),...er]);if(i&&[390,1440].includes(w))await g.screenshot({path:path.join(out,p.replace(".html","")+"-"+w+".png")});await c.close()}
const add=got[1].filter(x=>!got[0].includes(x));if(add.length){bad++;console.log("NEW",p,w,add.slice(0,6).join(" | "))}}}));
console.log("pages",pages.length,"cases",n,"with something new",bad);await br.close();process.exit(0);
