// Serve the old page on 8991 and the new one on 8992, then: node compare.mjs
import pw from "playwright";import fs from "node:fs";
const b=await pw.chromium.launch({executablePath:process.env.CHROME_PATH});for(const d of ["before","after"])fs.mkdirSync(d,{recursive:true});
const far=new Date(Date.now()+36*36e5).toISOString(),made=new Date(Date.now()-36e5).toISOString();
const reply=(state,p,m)=>{const st={ok:true,lifetimeDays:2,limits:{maxTokens:1024,dayUsd:2},rotations:{used:0,limit:3}};
 if(p==="/gateway/key"&&m==="GET")return state==="none"?{...st,active:false}:{...st,active:true,expiresAt:far};
 if(p==="/gateway/key")return {...st,active:true,expiresAt:far,key:"fdeg_"+"x".repeat(40)};
 if(p==="/gateway/keys")return {ok:true,keys:state==="none"?[]:[{id:"1",hint:"fdeg_…abcd",madeAt:made,expiresAt:far,status:"active"}]};
 if(p==="/me/progress")return {ok:true,ai:{today:{byFeature:{"learner-gateway":{usd:0.42}}}}};return {ok:true}};
const out={};
await Promise.all([[8991,"before"],[8992,"after"]].flatMap(([port,d])=>["none","active"].flatMap(state=>[320,390,768,1440,1920].flatMap(w=>["light","dark"].map(async t=>{const base=`http://127.0.0.1:${port}/`,x=await b.newContext({viewport:{width:w,height:900},colorScheme:t,reducedMotion:"reduce"}),sent=[],er=[];
 await x.route(u=>!u.href.startsWith(base),r=>{const q=r.request(),u=new URL(q.url());if(!u.host.includes("workers.dev"))return r.abort();const cors={"access-control-allow-origin":"*","access-control-allow-headers":"*","access-control-allow-methods":"*"};if(q.method()==="OPTIONS")return r.fulfill({status:204,headers:cors});if(/gateway/.test(u.pathname))sent.push(q.method()+" "+u.pathname+" "+(q.postData()||""));r.fulfill({status:200,contentType:"application/json",headers:cors,body:JSON.stringify(reply(state,u.pathname,q.method()))})});
 const p=await x.newPage();p.on("pageerror",e=>er.push(e.message));await p.goto(base+"assets/favicon.svg");await p.evaluate(()=>{localStorage.setItem("fde_session","tok");localStorage.setItem("fde_identity",JSON.stringify({code:"SYNTHETIC",name:"Synthetic learner",role:"learner",token:"t"}))});
 await p.goto(base+"next/model-key.html");await p.waitForTimeout(900);await p.keyboard.press("Escape");
 if(w===390||w===1440)await p.screenshot({path:`${d}/mk${state}-${w}-${t}.png`});
 const r=await p.evaluate(()=>({card:document.querySelector("#kp-root .kp-card[data-state]")?.dataset.state,scroll:document.documentElement.scrollWidth-innerWidth,short:[...document.querySelectorAll("main button")].filter(e=>e.checkVisibility()&&e.getBoundingClientRect().height<43.5).length,pastEdge:[...document.querySelectorAll("main *")].filter(e=>e.checkVisibility()&&e.getBoundingClientRect().right>innerWidth+1).length,text:document.querySelector("main").innerText.length}));
 if(state==="none"){const m=p.locator("#kp-root button",{hasText:/make a key/i});if(await m.count()){await m.first().focus();await p.keyboard.press("Enter");await p.waitForTimeout(300);r.after=await p.locator("#kp-root .kp-card[data-state]").getAttribute("data-state")}}
 out[`${state} ${w} ${t} ${d}`]=JSON.stringify({...r,sent,er});await x.close()})))));
let diff=0;for(const k of Object.keys(out).filter(k=>k.endsWith("after"))){const a=out[k.replace("after","before")];if(a!==out[k]){diff++;console.log(k,"\n  before",a,"\n  after ",out[k])}}
console.log("compared",Object.keys(out).length/2,"different",diff);console.log(out["none 390 light after"]);console.log(out["active 390 light after"]);await b.close();
