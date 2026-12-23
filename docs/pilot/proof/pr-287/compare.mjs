// Serve main on 8991 and this branch on 8992, then: node compare.mjs
import pw from "playwright";import fs from "node:fs";
for(const d of ["before","after"])fs.mkdirSync(d,{recursive:true});
const b=await pw.chromium.launch({executablePath:process.env.CHROME_PATH});const pages=["index","w02d2","client-lead","client-delivery","news","progress","model-key","trainer"];let short={before:[],after:[]},over={before:[],after:[]},n=0;
await Promise.all([[8991,"before"],[8992,"after"]].flatMap(([port,d])=>[320,360,390,430,479,480,768,1440].map(async w=>{for(const pg of pages){const base=`http://127.0.0.1:${port}/`,x=await b.newContext({viewport:{width:w,height:800},reducedMotion:"reduce"});
 await x.route(u=>!u.href.startsWith(base),r=>r.request().url().includes("workers.dev")?r.fulfill({status:r.request().method()==="OPTIONS"?204:200,contentType:"application/json",headers:{"access-control-allow-origin":"*","access-control-allow-headers":"*","access-control-allow-methods":"*"},body:'{"ok":true,"items":[],"notifications":[]}'}):r.abort());
 const p=await x.newPage();await p.goto(base+"assets/favicon.svg");await p.evaluate(r=>{localStorage.setItem("fde_session","tok");localStorage.setItem("fde_identity",JSON.stringify({code:"SYNTHETIC",name:"Synthetic learner",role:r,token:"t"}))},pg==="trainer"?"trainer":"learner");
 await p.goto(base+"next/"+pg+".html");await p.waitForTimeout(700);await p.keyboard.press("Escape");n++;
 const r=await p.evaluate(()=>({bell:!!document.querySelector(".nb-next:not([hidden])"),scroll:document.documentElement.scrollWidth-innerWidth,h:document.querySelector(".topbar").offsetHeight,items:[...document.querySelectorAll(".topbar-in > button,.topbar-in > .nb-next button,.topbar-in > .id-badge,.topbar-in > .brand")].filter(e=>e.checkVisibility()).map(e=>{const q=e.getBoundingClientRect();return{t:(e.getAttribute("aria-label")||e.textContent).trim().slice(0,14),w:Math.round(q.width),r:q.right,brand:e.classList.contains("brand")}})}));
 for(const i of r.items){if(!i.brand&&i.w<44)short[d].push(`${pg}@${w} ${i.t} ${i.w}`);if(i.r>w+.5)over[d].push(`${pg}@${w} ${i.t}`)}
 if(r.h>97||(w<480&&r.h>53))over[d].push(`${pg}@${w} bar ${r.h}`);if(r.scroll>0)over[d].push(`${pg}@${w} scroll`);if(pg==="index"&&w<=390)console.log(d,w,"bell",r.bell,"bar",r.h,r.items.map(i=>i.t+":"+i.w).join(" | "));
 if(pg==="index"&&(w===390||w===320))for(const t of ["light","dark"]){await p.emulateMedia({colorScheme:t});await p.screenshot({path:`${d}/bar${w}-390-${t}.png`,clip:{x:0,y:0,width:w,height:260}})}
 if(pg==="index"&&w===320&&d==="after"){await p.click('.menu-btn');console.log("menu opens at 320:",await p.locator("#tn-sheet").isVisible())}
 await x.close()}})));
console.log("loads",n);for(const d of ["before","after"])console.log(d,"buttons under 44px:",short[d].length,short[d].slice(0,6).join("; "),"| past edge or scroll:",over[d].length,over[d].slice(0,5).join("; "));await b.close();
