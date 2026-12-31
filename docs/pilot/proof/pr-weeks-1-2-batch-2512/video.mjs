// Every day of batch 2512's Weeks 1 and 2, on a desktop and a phone: its own video opens and starts, with its transcript under it.
import {open,end} from "./lib.mjs";const dir=import.meta.dirname;let bad=0;const ok=(n,v,x="")=>{if(!v)bad++;console.log(v?"ok  ":"FAIL",n,x)};
const jobs=[];for(const w of [1440,390])for(const k of [1,2])for(const d of [1,2,3,4,5])jobs.push([w,`w0${k}d${d}`]);
for(let i=0;i<jobs.length;i+=5)await Promise.all(jobs.slice(i,i+5).map(async([w,id])=>{const x=await open(id+"v2.html",{w,h:w<500?844:1000}),p=x.p,n=`${id} ${w<500?"phone  ":"desktop"}`;await p.clock.resume();
 const wait=await p.getByText("is on its way").count(),wide=await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
 await p.screenshot({path:`${dir}/p/${id}-${w}-s1.jpg`,type:"jpeg",quality:72});
 await p.locator("[data-dv-open]:visible").first().click();
 await p.evaluate(()=>{const v=document.getElementById("dv-video");v.muted=true;v.play().catch(()=>{})});
 await p.waitForFunction(()=>document.getElementById("dv-video").currentTime>2,null,{timeout:20000}).catch(()=>{});
 const r=await p.evaluate(()=>{const v=document.getElementById("dv-video");return{src:v.currentSrc,t:v.currentTime,d:v.duration,shown:v.getBoundingClientRect().width}});
 await p.screenshot({path:`${dir}/p/${id}-${w}-video.jpg`,type:"jpeg",quality:72});
 ok(`${n} its own video starts`,r.src.endsWith(`fde-next-${id}-lesson-dec31.mp4`)&&r.t>2&&r.shown>200,`${Math.floor(r.d/60)}:${String(Math.round(r.d%60)).padStart(2,"0")}`);
 ok(`${n} transcript under it, nothing "on its way", no sideways scroll, no page errors`,await p.getByText("Read the transcript").count()>0&&!wait&&wide<=0&&!x.E.length,x.E.join("|").slice(0,200));await x.c.close()}));
console.log("\n"+(bad?bad+" failed":jobs.length*2+" checks, 0 failed"));await end();process.exit(bad?1:0);
