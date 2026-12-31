import {open,end,root} from "./lib.mjs";import fs from "fs";
const P=["w01d1","w01d2","w01d3","w01d4","w01d5","w02d1","w02d2","w02d3","w02d4","w02d5","w03d1","index","client-lead","trainer"],out={};
const seed={"fde-d:v1":JSON.stringify({days:{w01d1:"done",w01d2:"in-progress"},lesson:{w01d1:{pct:100,step:"finish",reached:["tokens","attention"],checks:{"w01d1-1":{done:true,pick:1}}},w01d2:{pct:40,step:"start",reached:["pick"]}}}),fde_progress_SYNTHETIC:JSON.stringify({w01d1:"done",w01d2:"started"}),fde_progress:JSON.stringify({w01d1:"done"})};
const cases=[];for(const g of P){if(g!=="trainer")cases.push([g,{cohort:"2480"},"2480"],[g,{who:false},"out"]);cases.push([g,{role:"trainer"},"trainer"])}
for(let i=0;i<cases.length;i+=6)await Promise.all(cases.slice(i,i+6).map(async([g,o,n])=>{const x=await open(g+".html",{...o,openAll:false,seed});await x.p.waitForTimeout(1200);
 const d=await x.p.evaluate(()=>({url:location.pathname.split("/").pop(),text:document.body.innerText.replace(/\s+/g," "),links:[...document.querySelectorAll("a[href]")].map(a=>a.getAttribute("href").replace(/127\.0\.0\.1:\d+/,"HOST")),ls:Object.fromEntries(Object.entries(localStorage))}));
 out[g+" "+n]={...d,req:x.req.map(r=>r.replace(/"at":\d+/g,"")).sort(),E:x.E};await x.c.close()}));
fs.writeFileSync(process.env.OUT,JSON.stringify(out));await end();process.exit(0);
