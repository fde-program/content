import {open,end} from "./lib.mjs";
const D=(process.env.D||"w03d1,w01d1,w01d2,w01d3,w01d4,w01d5,w02d1,w02d2,w02d3,w02d4,w02d5").split(","),W=+(process.env.W||1440),TH=process.env.TH||"light";
for(let i=0;i<D.length;i+=3)await Promise.all(D.slice(i,i+3).map(async id=>{const x=await open(id+".html",{cohort:id=="w03d1"?"2480":"2512",w:W,h:W<500?844:1000,theme:TH}),{p}=x;const out=[];
 for(let k=1;k<=6;k++){if(k>1){const t=p.locator("button,a").filter({hasText:new RegExp("^\\s*"+k+"\\s*")}).locator("visible=true").first();await t.click({timeout:5000}).catch(e=>out.push("noclick"+k));await p.waitForTimeout(k==5?3500:1800)}
  const m=await p.evaluate(()=>{const y=[...document.querySelectorAll("[class*=viz] svg, .lesson-board svg, canvas, [class*=viz]")].filter(e=>e.checkVisibility()&&e.getBoundingClientRect().width>250).map(e=>{const r=e.getBoundingClientRect();return[e.tagName,String(e.className.baseVal??e.className).slice(0,20),Math.round(r.x),Math.round(r.y+scrollY),Math.round(r.width),Math.round(r.height)].join(",")});return{viz:y.slice(0,2),side:document.documentElement.scrollWidth-innerWidth,clip:[...document.querySelectorAll("main text, main button")].filter(e=>e.checkVisibility()&&e.tagName=="BUTTON"&&e.scrollWidth>e.clientWidth+2).length}});
  out.push(k+":"+JSON.stringify(m));await p.screenshot({path:`p/${id}-${W}${TH=="dark"?"d":""}-s${k}.png`});
  if(k<5&&k>1){await p.evaluate(()=>scrollBy(0,700));await p.waitForTimeout(500);await p.screenshot({path:`p/${id}-${W}${TH=="dark"?"d":""}-s${k}b.png`})}}
 console.log(id,out.join("\n   "),"ERR",x.E.length?[...new Set(x.E)].slice(0,3).join(" | ").slice(0,300):"none");await x.c.close()}));
await end();process.exit(0);
