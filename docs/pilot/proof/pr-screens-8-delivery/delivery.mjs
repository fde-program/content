// Every state of the Delivery page at every size.   . ../env.sh; node delivery.mjs [filter]
import {chosen} from "../serve.mjs";
import path from "path";import {here,ctx,open,done} from "./lib.mjs";
const N="/next/delivery.html",only=process.argv[2]||"";
const fill=async(p,rows,g)=>{await p.click("#calc-clear");for(let i=0;i<rows.length;i++){if(i>3)await p.click("#calc-add");const c=p.locator("#calc-rows tr").nth(i).locator("input");for(let k=0;k<3;k++)await c.nth(k).fill(String(rows[i][k]))}await p.fill("#calc-new",String(g));await p.locator("#calc").scrollIntoViewIfNeeded()};
const calc=(rows,g)=>p=>fill(p,rows,g);
const eg=async p=>{await p.evaluate(()=>document.querySelectorAll("dialog[open] details").forEach(d=>d.open=true))};
const S={page:{},trainer:{who:"trainer"},qc:{who:"qc"},out:{who:null},noscript:{who:null,o:{javaScriptEnabled:false},full:1},reduced:{o:{reducedMotion:"reduce"},hash:"#premortem"},
 own:{act:calc([["AB-1",4,2],["AB-2",3,2],["AB-3",5,3]],10)},low:{act:calc([["AB-1",2,5],["AB-2",3,4]],6)},one:{act:calc([["AB-1",4,2]],12)},half:{act:calc([["AB-1","1.5",".5"],["AB-2",1,1]],"half")},empty:{act:p=>p.click("#calc-clear")},
 mixed:{act:async p=>{const i=p.locator("#calc-rows tr").first().locator("input");await i.nth(0).fill("Rebuild the export job that sends nightly files");await i.nth(1).fill("two");await i.nth(2).fill("0")}},six:{act:calc([1,2,3,4,5,6].map(i=>["AB-"+i,i+2,i+1]),20)}};
const row=(p,i,v)=>v.reduce((q,x,k)=>q.then(()=>x===null?0:p.locator("#calc-rows tr").nth(i).locator("input").nth(k).fill(x)),Promise.resolve());
Object.assign(S,{halfrow:{act:async p=>{await row(p,0,["AB-1","8",null]);await p.locator("#calc").scrollIntoViewIfNeeded()}},mix:{act:async p=>{await row(p,0,["AB-1","8","8"]);await p.locator("#calc").scrollIntoViewIfNeeded()}},
 guesseg:{act:async p=>{for(let i=0;i<4;i++)await row(p,i,["AB-"+i,"4",String(2+i%2)]);await p.locator("#calc").scrollIntoViewIfNeeded()}},same:{act:calc([["AB-1",4,2],["AB-2",6,3]],12)},tight:{act:calc([["AB-1",10,5],["AB-2",10,6]],"0.5")},refused:{act:calc([["AB-1",4,2],["AB-2",3,"1.125"]],10000)},
 timetable:{hash:"#habits"},steering:{hash:"#monday"},search:{hash:"#rubric",act:async p=>{await p.keyboard.press("Meta+k");await p.fill("#pal-input","estimating delivery");await p.waitForTimeout(200)}},searchclosed:{hash:"#rubric",act:async p=>{await p.keyboard.press("Meta+k");await p.waitForTimeout(150);await p.keyboard.press("Escape")}},text200:{act:p=>p.addStyleTag({content:"html{font-size:200%}"}),full:1}});
for(const id of["premortem","blocker","rubric","weeks-9-10","claude","estimate","saying","crunch","contract","sources"]){S[id]={hash:"#"+id};S[id+"-all"]={hash:"#"+id,act:eg,scan:1}}
S.copied={hash:"#premortem",act:async p=>{await p.click('#premortem [data-act="copy"]');await p.waitForTimeout(200)}};
S.stacked={act:async p=>{await p.click('a[href="#estimate"]');await p.locator('#estimate a[href="#s-ebs"]').click();await p.waitForTimeout(350)}};
const V=[[1920,"light"],[1440,"light"],[1024,"light"],[768,"light"],[390,"light"],[320,"light"],[1440,"dark"],[390,"dark"]];
const probe=()=>{
 const open=[...document.querySelectorAll("dialog[open]")],scope=open.find(d=>d.contains(document.elementFromPoint(innerWidth/2,innerHeight/2)))||open[0]||document.querySelector("main");
 const vis=e=>e.checkVisibility({visibilityProperty:true,opacityProperty:true})&&e.getClientRects().length&&!e.closest(".vh,[inert]"),A=[...scope.querySelectorAll("*")].filter(vis),box=e=>e.getBoundingClientRect(),name=e=>(e.id||e.className?.baseVal||e.className||e.tagName)+" "+(e.textContent||e.getAttribute("aria-label")||"").trim().slice(0,30);
 const framed=e=>e.closest(".rd-table-wrap"),W=scope.tagName==="DIALOG"?box(scope).right:innerWidth;
 const side=Math.max(document.documentElement.scrollWidth-innerWidth,scope.scrollWidth-scope.clientWidth,...A.filter(e=>!framed(e)).map(e=>Math.round(box(e).right-W)));
 const cut=A.filter(e=>!e.matches("input,.sr-only,.pal-s")&&!e.querySelector(":scope>input")&&e.scrollWidth>e.clientWidth+1&&e.clientWidth&&/hidden|clip/.test(getComputedStyle(e).overflowX)).map(name).concat(A.filter(e=>e.matches("input:not([aria-invalid])")&&e.scrollWidth>e.clientWidth+1&&e.value.length<10).map(e=>"input "+e.value));
 const long=0;const small=A.filter(e=>e.matches("a,button,input,select,textarea,summary")&&!e.matches("p a:not(.dv-links a),li>a,td a,.rx-cite,.rx-nm a,.rx-dw a,.rx-pb a,.rx-ds a,b a,.callout a,li a:not(.dv-links a)")).filter(e=>{if(e.type==="checkbox")return box(e.closest("td")||e).width<40;return box(e).height<43.5||box(e).width<43.5}).map(e=>name(e)+" "+Math.round(box(e).width)+"x"+Math.round(box(e).height));
 const cv=document.createElement("canvas").getContext("2d",{willReadFrequently:true}),rgb=s=>{cv.clearRect(0,0,1,1);cv.fillStyle=s;cv.fillRect(0,0,1,1);const d=cv.getImageData(0,0,1,1).data;return[d[0],d[1],d[2],d[3]/255]},lum=c=>{const a=c.map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4});return .2126*a[0]+.7152*a[1]+.0722*a[2]};
 const bg=e=>{const st=[];for(let p=e;p;p=p.parentElement){const c=rgb(getComputedStyle(p).backgroundColor);if(c[3])st.push(c);if(c[3]===1)break}let o=[255,255,255];st.reverse().forEach(c=>o=o.map((v,i)=>v*(1-c[3])+c[i]*c[3]));return o};
 const low=[];A.forEach(e=>{const txt=e.matches("input,select,textarea")||[...e.childNodes].some(n=>n.nodeType===3&&n.data.trim());if(!txt||e.closest("svg"))return;const q=bg(e),f=rgb(getComputedStyle(e).color),g=f.slice(0,3).map((v,i)=>v*f[3]+q[i]*(1-f[3])),a=lum(g),c=lum(q),r=(Math.max(a,c)+.05)/(Math.min(a,c)+.05);if(r<4.5)low.push(r.toFixed(2)+" "+name(e))});
 const over=[];const kids=scope.querySelectorAll(".dv-steps li,.dv-new,.dv-days,.dv-btns,.dv-acts,.dv-links,.dv-calc,.dv-grid,.bf-head,.rd-formbar,.rx-two,.rx-paths,.rd-form,.rd-frow,tr");kids.forEach(k=>{const l=[...k.children].filter(vis);l.forEach((e,i)=>l.slice(i+1).forEach(x=>{const a=box(e),c=box(x);if(Math.min(a.right,c.right)-Math.max(a.left,c.left)>1&&Math.min(a.bottom,c.bottom)-Math.max(a.top,c.top)>1)over.push(name(e)+" / "+name(x))}))});
 const fab=document.querySelector(".ask-fab");
 return{side,cut,small,low:[...new Set(low)],over,solid:A.filter(e=>e.matches(".btn-primary")).length,grad:A.filter(e=>/gradient/.test(getComputedStyle(e).backgroundImage)).length,nan:/NaN|undefined|Infinity/.test(scope.innerText),h1:document.querySelectorAll("h1").length,fab:!!fab}};
let bad=0;const L=[];
async function one([n,o],[w,t]){const c=await ctx({who:"who"in o?o.who:"learner",w,theme:t,...o.o}),p=await open(c,N+(o.hash||"")),why=[];if(o.act)await o.act(p).catch(e=>why.push("act "+e.message.split("\n")[0]));await p.waitForTimeout(300);const r=await p.evaluate(probe);
 for(const k of["cut","small","low","over"])if(r[k].length)why.push(k+" "+r[k].slice(0,6).join("; "));if(r.side>0)why.push("sideways "+r.side);if(r.solid>1)why.push("solid "+r.solid);if(r.grad)why.push("gradient");if(r.nan)why.push("NaN");if(r.h1!==1)why.push("h1 "+r.h1);if(c.err.length)why.push("errors "+c.err);
 const f=`${here}/p/${n}-${w}-${t}`;if(!o.scan)await p.screenshot({path:f+".png",fullPage:!!o.full||(!o.hash&&w<800)});
 if(why.length)bad++;L.push((why.length?"FAIL ":"ok   ")+[n,w,t].join(" ")+(why.length?" | "+why.join(" | "):""));await c.close()}
const q=[];for(const e of Object.entries(S))for(const z of V)if(chosen(only,[e[0],...z].join("-")))q.push([e,z]);const n=q.length;
await Promise.all(Array.from({length:4},async()=>{while(q.length){const j=q.shift();await one(...j).catch(e=>{bad++;L.push("FAIL "+j[0][0]+" "+j[1]+" "+e.message.split("\n")[0])})}}));
console.log(L.sort().join("\n"));console.log("failed",bad,"of",n);await done();process.exit(bad?1:0);
