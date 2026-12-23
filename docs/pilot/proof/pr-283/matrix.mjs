// node matrix.mjs <base> <root> <outdir> [shots]   measure every next/ page at 5 widths in both themes
import fs from "node:fs"; import pw from "playwright";
const [base,root,out]=process.argv.slice(2); fs.mkdirSync(out,{recursive:true});
const b=await pw.chromium.launch({executablePath:process.env.CHROME_PATH});
const pages=fs.readdirSync(root+"/next").filter(f=>f.endsWith(".html"));
const SHOT=new Set(["w02d2.html","index.html","client-delivery.html","trainer.html","news.html","reading","progress.html","model-key.html","survey.html","persona-communications.html","client-lead.html","shell.html","delivery-track.html","certifications.html","w01d1.html"]);
const jobs=pages.flatMap(p=>[320,390,768,1440,1920].flatMap(w=>["light","dark"].map(t=>[p,w,t]))), rows=[];
const measure=()=>{
  const W=document.documentElement.clientWidth, c=e=>getComputedStyle(e);
  const n=e=>e.tagName.toLowerCase()+(typeof e.className==="string"&&e.className?"."+e.className.trim().split(/\s+/).slice(0,2).join("."):"");
  const vis=e=>{const r=e.getBoundingClientRect(),s=c(e);return r.width>1&&r.height>1&&s.visibility!=="hidden"&&!e.closest("[inert]")&&e.checkVisibility({opacityProperty:true,visibilityProperty:true})};
  const all=[...document.querySelectorAll("body *")].filter(e=>!e.closest("svg")||e.tagName==="svg").filter(vis);
  const scroller=e=>{for(let p=e.parentElement;p&&p!==document.body;p=p.parentElement){if(/auto|scroll|hidden|clip/.test(c(p).overflowX))return true}return false};
  const uniq=a=>[...new Set(a)].slice(0,25);
  const cv=document.createElement("canvas").getContext("2d",{willReadFrequently:true}); cv.canvas.width=cv.canvas.height=1;
  const memo={}, rgba=s=>memo[s]??=(()=>{cv.clearRect(0,0,1,1);cv.fillStyle=s;cv.fillRect(0,0,1,1);const d=cv.getImageData(0,0,1,1).data;return [d[0],d[1],d[2],d[3]/255]})();
  const over=(f,g)=>f[3]>=1?f:[0,1,2].map(i=>f[i]*f[3]+g[i]*(1-f[3])).concat(1);
  const lum=k=>{const f=k.slice(0,3).map(v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4});return .2126*f[0]+.7152*f[1]+.0722*f[2]};
  const bg=e=>{const st=[];for(let p=e;p;p=p.parentElement){const s=c(p);if(s.backgroundImage!=="none")return null;const k=rgba(s.backgroundColor);if(k[3]>0)st.push(k);if(k[3]>=1)break}let g=rgba(c(document.body).backgroundColor);for(const k of st.reverse())g=over(k,g);return g};
  const low=[]; for(const e of all){ if(![...e.childNodes].some(t=>t.nodeType===3&&t.data.trim())||e.disabled||e.closest("[disabled],[aria-disabled=true],[aria-hidden=true]"))continue; const s=c(e);let g=bg(e);if(!g)continue;const f=over(rgba(s.color),g);const a=lum(f),d=lum(g),r=(Math.max(a,d)+.05)/(Math.min(a,d)+.05);const z=parseFloat(s.fontSize),big=z>=24||(z>=18.66&&s.fontWeight>=700);if(r<(big?3:4.5)-.005)low.push(n(e)+" "+r.toFixed(2)) }
  const R=e=>{const v=c(e).borderTopLeftRadius;return v.includes("%")?0:parseFloat(v)};
  const btn=e=>e.matches("button,a,input,summary")||e.closest("button,a,summary");
  const h1=document.querySelector("h1");
  return {scrollW:document.documentElement.scrollWidth-W,
    past:uniq(all.filter(e=>{const r=e.getBoundingClientRect();return r.right>W+1&&r.left<W&&!scroller(e)}).map(n)),
    clip:uniq(all.filter(e=>/hidden|clip/.test(c(e).overflowX)&&e.scrollWidth>e.clientWidth+1&&e.clientWidth>8&&e.innerText?.trim()).map(n)),
    tight:uniq(all.filter(e=>parseFloat(c(e).letterSpacing)<0).map(n)).length,
    round:uniq(all.filter(e=>R(e)>12&&R(e)<900).map(e=>n(e)+" "+R(e))),
    pill:uniq(all.filter(e=>R(e)>=900).map(e=>(btn(e)?"":"NOT-A-BUTTON ")+n(e))),
    low:uniq(low), h1:h1?[h1.innerText.slice(0,40),Math.round(h1.getBoundingClientRect().height/parseFloat(c(h1).lineHeight||1))]:null, text:document.body.innerText.length};
};
const run=async()=>{let j;while(j=jobs.shift()){const [pg,w,t]=j;const x=await b.newContext({viewport:{width:w,height:900},colorScheme:t,reducedMotion:"reduce",serviceWorkers:"block"});
  await x.route(u=>!u.href.startsWith(base),r=>r.request().url().includes("workers.dev")?r.fulfill({status:200,contentType:"application/json",headers:{"access-control-allow-origin":"*"},body:'{"ok":true}'}):r.abort());
  const role=pg==="trainer.html"?"trainer":"learner",p=await x.newPage(),err=[];p.on("pageerror",e=>err.push(e.message.slice(0,120)));
  await p.goto(base+"assets/favicon.svg");await p.evaluate(r=>{localStorage.setItem("fde_identity",JSON.stringify({code:"SYNTHETIC",name:"Synthetic "+r,role:r,token:"t"}));localStorage.setItem("fde_results",'{"w01d1":{"score":5}}');localStorage.setItem("fde_progress",'{"w01d1":true}')},role);
  let m;try{await p.goto(base+"next/"+pg,{waitUntil:"load",timeout:30000});await p.waitForTimeout(700);
  for(let i=0;i<2;i++)await p.keyboard.press("Escape");
  m=await p.evaluate(measure);
  m.saved=await p.evaluate(()=>[localStorage.getItem("fde_results"),localStorage.getItem("fde_progress"),Object.keys(localStorage).sort().join()]);
  if(SHOT.has(pg)&&[390,1440].includes(w))await p.screenshot({path:`${out}/${pg.replace(".html","")}-${w}-${t}.png`,fullPage:false})}catch(e){m={fail:e.message.slice(0,150)}}
  rows.push({pg,w,t,err,...m});await x.close()}};
await Promise.all(Array.from({length:10},run));await b.close();
rows.sort((a,z)=>a.pg.localeCompare(z.pg)||a.w-z.w||a.t.localeCompare(z.t));fs.writeFileSync(out+"/rows.json",JSON.stringify(rows,null,1));
const agg=k=>{const m={};for(const r of rows)for(const v of r[k]||[])(m[v]??=new Set).add(r.pg.replace(".html",""));return Object.entries(m).map(([v,s])=>`  ${v}  <- ${[...s].slice(0,4).join(" ")}${s.size>4?" +"+(s.size-4):""}`).join("\n")};
console.log("loads",rows.length,"failed",rows.filter(r=>r.fail).length,"page errors",rows.filter(r=>r.err.length).length,"sideways scroll",rows.filter(r=>r.scrollW>0).length,"tight",rows.filter(r=>r.tight).length);
for(const k of ["past","clip","round","pill","low"])console.log(k+"\n"+agg(k));
