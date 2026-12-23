// Old page on 8951, new page on 8952. Compares what each shows and stores for four learners, then measures the new one.
import pw from "playwright";
const b=await pw.chromium.launch({executablePath:process.env.CHROME_PATH});
const done=Object.fromEntries(["w01d1","w01d2","w01d3","w01d4","w01d5","w02d1","w02d2"].map(d=>[d,"completed"]));
const wk=(week,o={})=>({week,client:{key:"juniper",name:"Juniper Vale"},ask:null,pr:null,ai:{n:0,usd:0},tickets:{total:0,done:0},signoff:null,...o});
const route={ok:true,week:3,cloud:"aws",leads:true,weeks:[wk(1,{pr:{state:"merged"},ai:{n:41},tickets:{total:6,done:4}}),wk(2,{pr:{state:"closed"},ai:{n:52},tickets:{total:5,done:1}}),wk(3,{pr:{state:"open"},ai:{n:9}})],codex:{available:false},dayPct:{w02d3:60},ai:{metered:true,today:{usd:.86,n:96},limit:1,paused:null}};
const report={ok:true,report:{week:"2026-W50",generatedAt:"2026-12-11T23:30:00Z",focus:["Retries and backoff","Writing acceptance criteria"],actionItems:["Add jitter to the retries in your API client.","Rewrite one ticket's acceptance criteria so each line can be checked."]}};
const pull=(number,o={})=>({number,title:"Week 3 retries and a longer title that has to wrap on a phone",url:"https://github.com/fde-program/AQ-fde-example/pull/"+number,base:"dev",head:"x",final:false,...o});
const codex={ok:true,configured:true,usedToday:false,finalUsed:false,pulls:[pull(3),pull(5,{base:"main",head:"dev",final:true})]};
const STATES={midway:{done,api:{"/me/progress":route,"/me/report":report,"/me/codex-review":codex}},"no data":{done:{},api:{"/me/progress":{...route,cloud:null,week:1,weeks:[wk(1)],dayPct:{},ai:{metered:false}},"/me/report":{ok:true,report:null}}},"signed out":{out:true,api:{}},"load failed":{done,fail:true,api:{}}};
const open=async(port,w,t,st)=>{const base=`http://127.0.0.1:${port}/`,x=await b.newContext({viewport:{width:w,height:900},colorScheme:t,reducedMotion:"reduce",serviceWorkers:"block"});
 await x.route(u=>!u.href.startsWith(base),r=>{const u=new URL(r.request().url());if(!u.host.endsWith("workers.dev"))return r.abort();const h={"access-control-allow-origin":"*","access-control-allow-headers":"*"};
  if(r.request().method()==="OPTIONS")return r.fulfill({status:204,headers:h});
  const body=st.api[u.pathname]??(u.pathname==="/uprog/get"?{ok:true,progress:st.done||{}}:{ok:true});
  return r.fulfill({status:st.fail&&u.pathname.startsWith("/me/")?500:200,contentType:"application/json",headers:h,body:JSON.stringify(body)})});
 const p=await x.newPage();p.errs=[];p.on("pageerror",e=>p.errs.push(e.message));
 await p.goto(base+"assets/favicon.svg");await p.evaluate(s=>{if(s.out)return;localStorage.setItem("fde_identity",JSON.stringify({code:"SYNTHETIC",name:"Synthetic learner",role:"learner",token:"t"}));localStorage.setItem("fde_session","SYNTHETIC-SESSION");localStorage.setItem("fde_results",'{"w01d1":{"score":5}}');localStorage.setItem("fde_progress_SYNTHETIC",JSON.stringify(s.done));localStorage.setItem("fde-d:v1",'{"lesson":{"w02d3":{"reached":[0,1],"notes":"my notes"}}}');localStorage.setItem("fde_cloud_path","aws")},{out:st.out,done:st.done});
 await p.goto(base+"next/progress.html");await p.waitForTimeout(1200);if(!st.out){await p.keyboard.press("Escape");await p.waitForTimeout(150)}
 return p};
const saved=p=>p.evaluate(()=>JSON.stringify(Object.keys(localStorage).filter(k=>!/tour|wt/i.test(k)).sort().map(k=>[k,localStorage[k]])));
const words=s=>s.replace(/[·,.:]/g," ").split(/\s+/).filter(Boolean).sort();
const minus=(a,c)=>{c=[...c];return a.filter(z=>{const i=c.indexOf(z);if(i<0)return true;c.splice(i,1);return false})};
for(const [n,st] of Object.entries(STATES)){const[o,c]=await Promise.all([open(8951,1440,"light",st),open(8952,1440,"light",st)]);const[a,d]=[words(await o.innerText("main")),words(await c.innerText("main"))];
 console.log(n+": gone:",minus(a,d).join(" ")||"none","| added:",minus(d,a).join(" ")||"none","| saved data same:",await saved(o)===await saved(c),"| tour keys same:",await o.evaluate(()=>Object.keys(localStorage).sort().join())===await c.evaluate(()=>Object.keys(localStorage).sort().join()),"| errors:",c.errs.length)}
const ids=p=>p.evaluate(()=>[...document.querySelectorAll("main [id]")].map(e=>e.id).sort());
{const[o,c]=[await open(8951,1440,"light",STATES.midway),await open(8952,1440,"light",STATES.midway)];console.log("section ids gone:",minus(await ids(o),await ids(c)).join(" ")||"none")}
for(const w of [320,390,768,1440,1920])for(const t of ["light","dark"]){const p=await open(8952,w,t,STATES.midway);
 const m=await p.evaluate(()=>({scroll:document.documentElement.scrollWidth-innerWidth,table:(e=>e.scrollWidth-e.clientWidth)(document.querySelector(".tbl-wrap")),short:[...document.querySelectorAll("main a,main button")].filter(e=>e.checkVisibility()&&e.getBoundingClientRect().height<44).map(e=>e.textContent.slice(0,20)),tiny:[...document.querySelectorAll("main *")].filter(e=>e.checkVisibility()&&[...e.childNodes].some(t=>t.nodeType===3&&t.data.trim())&&parseFloat(getComputedStyle(e).fontSize)<13).map(e=>e.className)}));
 let ring="";await p.focus("#pg-tour");await p.keyboard.press("Tab");ring=await p.evaluate(()=>document.activeElement.textContent.slice(0,14)+" "+getComputedStyle(document.activeElement).outlineStyle);
 console.log(w,t,JSON.stringify(m),ring)}
{const p=await open(8952,390,"dark",STATES.midway);await p.focus("#pg-cloud-btn");await p.keyboard.press("Enter");await p.waitForTimeout(300);console.log("Change cloud by keyboard opens:",await p.evaluate(()=>[...document.querySelectorAll("dialog[open],[role=dialog]")].filter(e=>e.checkVisibility()).map(e=>e.innerText.slice(0,50).replace(/\n/g," ")).join(" | ")))}
await Promise.all([[8951,"before"],[8952,"after"]].flatMap(([port,d])=>[390,1440].flatMap(w=>["light","dark"].map(async t=>{const p=await open(port,w,t,STATES.midway);await p.screenshot({path:`${d}/pg-${w}-${t}.png`});await p.screenshot({path:`${d}/pgfull-${w}-${t}.png`,fullPage:true})}))));
for(const [f,s] of [["signed-out","signed out"],["no-data","no data"]]){const p=await open(8952,1440,"light",STATES[s]);await p.screenshot({path:`after/${f}.png`})}
await b.close();
