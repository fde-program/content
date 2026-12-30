// Every state of Cloud and certifications and the Resources menu at every size.   . ../env.sh; node cloud.mjs [filter]
import {chosen} from "../serve.mjs";
import {here,ctx,open,done} from "./lib.mjs";
const N="/next/certifications.html",only=process.argv[2]||"";
const pick=(id,l)=>async p=>{await p.locator(`${id} input[value=${l}]`).check({force:true});await p.waitForTimeout(80)};
const check=(id,l)=>async p=>{await pick(id,l)(p);await p.locator(`${id} button[type=submit]`).click();await p.waitForTimeout(150)};
const menu=async p=>{const phone=await p.evaluate(()=>innerWidth<640);if(phone){await p.click(".menu-btn");await p.click('.nm-sheet details[data-sec="res"] summary')}else await p.click('.nav-trigger[data-menu="res"]');await p.waitForTimeout(250)};
const aws={fde_cloud_path:"aws"},gcp={fde_cloud_path:"gcp"},both={fde_cloud_path:"both"};
const S={week:{saved:aws},weekgoogle:{saved:gcp},weekboth:{saved:both},unknown:{who:null},week7:{o:{week:7}},week5closed:{o:{week:5}},fresh:{o:{progress:{}}},trainer:{who:"trainer",o:{week:0}},
 questions:{hash:"#step-practice"},q9:{hash:"#q9"},review:{hash:"#review-w1"},map:{hash:"#step-certs"},map4:{hash:"#aws-4"},mapgoogle:{saved:gcp,hash:"#gcp-4"},mapboth:{saved:both,hash:"#gcp-3"},mapout:{who:null,hash:"#aws-3"},lessons:{hash:"#step-lessons"},how:{hash:"#step-how"},handover:{hash:"#step-handover"},
 closed:{hash:"#practice-w5"},closedtrainer:{who:"trainer",hash:"#practice-w5"},
 answerwrong:{hash:"#practice-w1",act:check("#practice-w1-ask","A")},answer3:{hash:"#practice-w3",act:check("#practice-w3-ask","C")},picked:{hash:"#practice-w3",act:pick("#practice-w3-ask","C")},
 examanswer:{hash:"#practice-w3-aws",act:check("#practice-w3-aws","B")},exam4google:{saved:gcp,hash:"#practice-w4-google",act:check("#practice-w4-google","D")},exam1wrong:{hash:"#practice-w1-aws",act:check("#practice-w1-aws","C")},
 reply:{hash:"#practice-w2-tell",act:async p=>{await p.fill("#tell-w2","A made-up reply");await p.click("#practice-w2-tell [data-compare]");await p.waitForTimeout(150)}},both3:{saved:both,hash:"#practice-w3"},
 menu:{saved:aws,act:menu},menuout:{who:null,act:menu},menuhub:{saved:aws,page:"/next/index.html?tour=off",act:menu},menugoogle:{saved:gcp,page:"/next/news.html",act:menu},
 noscript:{who:null,o:{javaScriptEnabled:false},full:1},print:{hash:"#step-how",print:1,full:1},text200:{hash:"#practice-w3",init:big,full:1},text200week:{init:big,full:1}};
for(const w of[1,2,3,4,5])for(const s of["ask","cloud","aws","google","tell"])S[`p${w}${s}`]={who:w===5?"trainer":"learner",saved:s==="google"?gcp:aws,hash:`#practice-w${w}-${s}`};
function big(){new MutationObserver((m,o)=>{if(document.head){o.disconnect();const s=document.createElement("style");s.textContent="html{font-size:200%}";document.head.prepend(s)}}).observe(document,{childList:true,subtree:true})}
const V=[[1920,"light"],[1440,"light"],[1024,"light"],[768,"light"],[390,"light"],[320,"light"],[1440,"dark"],[390,"dark"]];
const probe=isMenu=>{
 const scope=isMenu?[...document.querySelectorAll(".nav-menu.mega,.nm-sheet")].find(n=>n.getClientRects().length)||document.body:document.querySelector("main"),vis=e=>e.checkVisibility({visibilityProperty:true,opacityProperty:true})&&e.getClientRects().length&&!e.closest(".vh,.sr-only"),clipped=e=>{for(let p=e;p;p=p.parentElement)if(/inset\(50%/.test(getComputedStyle(p).clipPath))return true;return false},A=[...scope.querySelectorAll("*")].filter(e=>vis(e)&&!clipped(e)),box=e=>e.getBoundingClientRect(),name=e=>(e.id||e.className?.baseVal||e.className||e.tagName)+" "+(e.textContent||e.getAttribute("aria-label")||"").trim().slice(0,30);
 const side=Math.max(document.documentElement.scrollWidth-innerWidth,...A.filter(e=>!e.closest(".rd-table-wrap,.rx-table-wrap,.cc-tabs")).map(e=>Math.round(box(e).right-innerWidth)));
 const cut=A.filter(e=>e.scrollWidth>e.clientWidth+1&&e.clientWidth&&/hidden|clip/.test(getComputedStyle(e).overflowX)).map(name).concat(A.filter(e=>e.matches('.rd-table-wrap')&&e.querySelector('.cc-table')&&e.scrollWidth>e.clientWidth+1).map(e=>'table '+name(e)));
 const lone=e=>{const p=e.parentElement;return getComputedStyle(e).display!=="inline"};
 const small=A.filter(e=>e.matches("a[href],button,summary,.cc-opt,.rd-seg label,textarea")&&lone(e)).filter(e=>box(e).height<43.5||box(e).width<43.5).map(e=>name(e)+" "+Math.round(box(e).width)+"x"+Math.round(box(e).height));
 const cv=document.createElement("canvas").getContext("2d",{willReadFrequently:true}),rgb=s=>{cv.clearRect(0,0,1,1);cv.fillStyle=s;cv.fillRect(0,0,1,1);const d=cv.getImageData(0,0,1,1).data;return[d[0],d[1],d[2],d[3]/255]},lum=c=>{const a=c.map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4});return .2126*a[0]+.7152*a[1]+.0722*a[2]};
 const bg=e=>{const st=[];for(let p=e;p;p=p.parentElement){const c=rgb(getComputedStyle(p).backgroundColor);if(c[3])st.push(c);if(c[3]===1)break}let o=[255,255,255];st.reverse().forEach(c=>o=o.map((v,i)=>v*(1-c[3])+c[i]*c[3]));return o};
 const low=[];A.forEach(e=>{if(![...e.childNodes].some(n=>n.nodeType===3&&n.data.trim())||e.closest("svg"))return;const q=bg(e),f=rgb(getComputedStyle(e).color),g=f.slice(0,3).map((v,i)=>v*f[3]+q[i]*(1-f[3])),a=lum(g),c=lum(q),r=(Math.max(a,c)+.05)/(Math.min(a,c)+.05);if(r<4.5)low.push(r.toFixed(2)+" "+name(e))});
 const over=[];const hit=l=>l.forEach((e,i)=>l.slice(i+1).forEach(x=>{const a=box(e),c=box(x);if(Math.min(a.right,c.right)-Math.max(a.left,c.left)>1&&Math.min(a.bottom,c.bottom)-Math.max(a.top,c.top)>1)over.push(name(e)+" / "+name(x))}));
 A.filter(e=>!e.matches(".cc-opt,.rd-seg label,svg,svg *,p,td,th,li,label")&&e.children.length>1).forEach(k=>hit([...k.children].filter(x=>vis(x)&&!clipped(x)&&getComputedStyle(x).display!=="inline")));
 const out=[];A.filter(e=>e.children.length===0&&e.textContent.trim()).forEach(e=>{const c=e.closest(".card,.cc-opt,.nm-item,.nm-cloud");if(c){const a=box(e),k=box(c);if(a.right>k.right+1||a.bottom>k.bottom+1)out.push(name(e))}});
 const solid=A.filter(e=>e.matches(".btn-primary,.cc-go:not(:disabled),.nm-go")&&box(e).top<1e5);
 return{side,cut,small,low:[...new Set(low)],over,out,solid:solid.map(name),grad:A.filter(e=>/gradient/.test(getComputedStyle(e).backgroundImage)).length,h1:document.querySelectorAll("h1").length,views:[...document.querySelectorAll(".cc-view")].filter(vis).length}};
let bad=0;const L=[];
async function one([n,o],[w,t]){const c=await ctx({who:"who"in o?o.who:"learner",w,theme:t,saved:o.saved||{},...o.o});if(o.init)await c.addInitScript(o.init);const p=await open(c,(o.page||N)+(o.hash||"")),why=[];if(o.act)await o.act(p).catch(e=>why.push("act "+e.message.split("\n")[0]));if(o.print)await p.emulateMedia({media:"print"});await p.waitForTimeout(250);const m=/^menu/.test(n),r=await p.evaluate(probe,m);
 for(const k of["cut","small","low","over","out"])if(r[k].length&&!(o.print&&/small|low/.test(k)))why.push(k+" "+r[k].slice(0,6).join("; "));if(r.side>0)why.push("sideways "+r.side);if(r.solid.length>1&&!/noscript|print/.test(n))why.push("solid "+r.solid.join("; "));if(r.grad)why.push("gradient");if(r.h1!==1)why.push("h1 "+r.h1);if(c.err.length)why.push("errors "+c.err);
 if(!o.page&&r.views!==(/noscript/.test(n)?6:1))why.push("views "+r.views);
 await p.screenshot({path:`${here}/p/${n}-${w}-${t}.png`,fullPage:!m});if(why.length)bad++;L.push((why.length?"FAIL ":"ok   ")+[n,w,t].join(" ")+(why.length?" | "+why.join(" | "):""));await c.close()}
const q=[];for(const e of Object.entries(S))for(const z of V)if(chosen(only,[e[0],...z].join("-")))q.push([e,z]);const n=q.length;
await Promise.all(Array.from({length:4},async()=>{while(q.length){const j=q.shift();await one(...j).catch(e=>{bad++;L.push("FAIL "+j[0][0]+" "+j[1]+" "+e.message.split("\n")[0])})}}));
console.log(L.sort().join("\n"));console.log("failed",bad,"of",n);await done();process.exit(bad?1:0);
