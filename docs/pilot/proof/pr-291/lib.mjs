import pw from "playwright";
export const NOW=new Date("2026-12-23T17:00:00Z"), iso=(d,h=15)=>`2026-12-${String(d).padStart(2,"0")}T${h}:00:00Z`, ms=(d,h=15)=>Date.parse(iso(d,h));
const N="ABCDEFGHIJKL".split(""), hx=i=>(i+1).toString(16).padStart(2,"0").repeat(16);
const fd=[13,12,12,14,11,9,8,6,3,0,13,12],la=[23,22,23,23,22,21,17,16,9,0,23,22];
export const learners=N.map((n,i)=>({id:hx(i),name:"Learner "+n,role:"learner",cohort:"C-A",furthestDay:fd[i],furthestOpened:fd[i]+(i%4===1?2:0),daysOpened:i%4===1?["w03d3","w03d4"]:[],dayPct:i%4===1?{w03d3:55}:{},lastActive:la[i]?iso(la[i]).slice(0,10):"",weeklyInterviewDone:i%3===0,daysCompleted:fd[i],interviewBest:i%3?7:null,collabBest:6,sdBest:8,sdMastered:i===0,weakConcepts:["Retries","Token budgets","Error handling"],privacyAck:i%2?{at:iso(8)}:null,privacyCurrent:true}));
const A=learners[0].id,B=learners[1].id,G=learners[6].id;
const trainer={id:hx(40),name:"Trainer One",role:"trainer",owner:true,cohorts:["C-A","C-B"]};
const logins=()=>[trainer,{id:hx(41),name:"Trainer Two",role:"trainer",cohorts:["C-A"]},...learners.map((l,i)=>({id:l.id,name:l.name,role:"learner",cohort:"C-A",cloud:["aws","gcp",""][i%3],email:i%2?`l***@example.com`:""})),{id:hx(42),name:"Practice One",role:"practice",cohort:"C-A"},{id:hx(43),name:"Auditor One",role:"qc",cohort:"C-A"}];
const f=(p,o={})=>({path:p,status:"modified",additions:42,deletions:7,why:["Week 3: intake form"],hasPatch:true,tickets:[1,2],url:"https://github.com/example/learner-a/blob/abc1234/"+p,...o});
const review=[f("src/intake/form.py"),f("src/intake/validate.py",{tickets:[2]}),f("tests/test_form.py",{additions:88,deletions:0})];
const finalPr=w=>({ok:true,week:w,learnerId:A,client:{key:"juniper",name:"Juniper Vale"},fork:{repo:"example/learner-a",reason:null},pr:{state:"open",late:false,number:7,title:"Week "+w+" intake",url:"https://github.com/example/learner-a/pull/7",createdAt:iso(18),otherMain:0},files:{review,lookFirst:review,also:[f("README.md",{why:[]})],skipped:[f("package-lock.json",{why:["lock file"]})],total:5},hasRules:true,tickets:[{title:"Check the policy number before it is saved"},{title:"Write an audit line for each change"},{title:"Show a clear message when intake fails"}],quality:{scores:[["Matches the tickets",8],["Input and errors",6],["Tests",4],["Readability",8],["Security",7]].map(([metric,score])=>({metric,score,why:"One made-up reason."}))},questions:{items:[{text:"Why is the policy number checked on the server?",source:{kind:"file",ref:"src/intake/form.py",line:40},why:"It moved this week"}]},codex:w===1?null:{status:"reviewed",counts:{major:1,minor:1,unrated:0},url:"https://github.com/example/learner-a/pull/7#pullrequestreview-501",findings:[{severity:"major",path:"src/intake/form.py",line:40,text:"Reads the whole file into memory",changedSince:true},{severity:"minor",path:null,line:null,text:"General note",changedSince:null}]},run:{dueAt:iso(25,17),prLate:false,fixLate:false,round:1,open:true},sha:"abc1234"});
const trend=(i)=>[17,18,19,20,21,22,23].map((d,k)=>({date:iso(d).slice(0,10),usd:+(((i*3+k*2)%9)/10+.05).toFixed(2),n:10+k*i,byFeature:{"learner-gateway":{usd:.1,n:9}}}));
const burn=()=>({ok:true,metered:true,site:{date:"2026-12-23",usd:2.31,n:210,ceiling:10,byFeature:{"learner-gateway":{usd:.62,n:223},"trainer-gateway":{usd:.08,n:14}},budgets:{learnerApps:5,trainerKeys:5}},learners:learners.map((l,i)=>({id:l.id,name:l.name,cohort:"C-A",today:{usd:+(i*.09).toFixed(2),n:i*7,byFeature:{"learner-gateway":{usd:.18,n:64,req:64,peak:9}}},paused:i===7?{reason:"limit",at:iso(23)}:null,limit:1,uncapped:false,trend:trend(i)})),me:{trainerKey:{usd:.08,n:3,req:14}},events:[{at:iso(22),type:"injection",learnerId:B,id:B}]});
const T0=ms(23,14),fact=(id,label,value,o)=>({id,cohort:"C-A",label,category:"volume",kind:"text",value,status:"confirmed",origin:"stakeholder",tier:1,reason:"Matches the size of the doc store.",proposed:null,needsCall:false,hisCall:null,sources:[{url:"https://example.org/a",title:"Industry report",quote:"about 4,000 claims a day"}],askers:[{asker:"as"+id,learnerId:A,learner:"Learner A",from:"Agnes",channel:"chat",week:3,told:value,at:T0-7200e3,followedUpAt:null}],learners:1,events:[{at:T0-7200e3,who:"Agnes",action:"assumed",from:null,to:value,note:""}],createdAt:T0-7200e3,updatedAt:T0-7e6,...o});
const facts=()=>({ok:true,needsCall:1,schedule:{fromHour:8,toHour:18,nextRun:T0+4e6,on:true},facts:[fact("f1","Claims a day at peak","1,200",{status:"assumed",tier:3,reason:"Two sources disagree by a lot.",proposed:"4,000",needsCall:true,learners:2}),fact("f2","Policy document count","210"),fact("f3","Retention period","7 years",{tier:2}),fact("f4","Old response time","2 hours",{status:"removed",tier:3})]});
const lead=()=>({ok:true,learner:{id:A,name:"Learner A",cohort:"C-A"},paused:false,messageCounts:[{week:3,chat:{learner:4,lead:5},email:{learner:1,lead:2},held:0}],flags:[{at:ms(22),week:3,channel:"chat",sender:"learner",flag:"break_attempt"}],messages:[],items:[{week:3,kind:"task",source:"lead",status:"done",title:"t"},{week:3,kind:"requirement",source:"lead",status:"open",title:"t2"}],signoffs:[{signoff_id:hx(60),week:2,decision:"approved",summary:"The packet met every point.",criteria:[],created_at:ms(18)}],notes:[{kind:"comment",body:"Keep answers short this week.",created_at:ms(17)}],scopeChanges:[{change_id:hx(61),week:3,status:"open",summary:"Add a second intake channel",detail:"The client asked for email intake.",created_at:ms(22)}],escalations:[{esc_id:hx(62),week:3,status:"open",reason:"stuck",detail:"Asked for a trainer twice.",created_at:ms(22)}],forks:[{client:"juniper",repo:"example/learner-a",url:"https://github.com/example/learner-a",branch:"main",pulls:[],commits:[]}]});
const weeks=()=>({ok:true,week:3,weeks:[1,2,3].map(w=>({week:w,pr:{number:w+3,title:"Week "+w+" intake",state:w<3?"merged":"open",url:"https://github.com/example/learner-a/pull/"+(w+3)},tickets:{total:3,done:w<3?3:1,open:w<3?0:2,byKind:{task:1,requirement:1,user_story:1}},signoff:w<3?{decision:"approved",overridden:false,summary:"Looks good"}:null,ai:{n:12*w,usd:.03*w}})),ai:{metered:true,today:{usd:.42,n:31,byFeature:{ask:{usd:.2,n:11},"learner-gateway":{usd:.22,n:20}}},limit:1,paused:null,trend:trend(2)}});
export function answer(path,method,mode){
 const [p,q=""]=path.split("?");const ok=d=>[200,{ok:true,...d}];
 if(mode==="error"&&!/cohorts|status/.test(p))return [500,{ok:false,error:"stub_error"}];
 const e=mode==="empty";
 if(method==="POST"){
  if(p==="/owner/confirm")return ok({confirmId:"c1",phrase:"roll back C-A",notBefore:0});
  if(p==="/trainer/leads/facts/action")return ok({preview:true,value:"4,000",drafts:[{learner:A,channel:"chat",subject:"",body:"Quick correction: it is closer to 4,000 a day.",ok:true}]});
  if(p==="/auth/add"||p==="/auth/reset")return ok({name:"Learner Z",role:"learner",code:"MADE-UP-CODE"});
  if(p==="/trainer/cohort/add")return ok({cohort:{slug:"C-C",label:"Cohort C"}});
  if(p==="/trainer/report/generate")return ok({report:{generatedAt:iso(23),summary:"Steady week.",weakPoints:["Retries"],actionItems:["Add a test for failed intake"]}});
  if(p==="/trainer/learner/rollback")return ok({from:13,to:12});
  if(p==="/auth/email/invite")return ok({sent:1,results:[{ok:true,email:"z***@example.com"}]});
  if(p==="/gateway/key")return ok({key:"made-up-key-0000",active:true,expiresAt:iso(25)});
  if(p==="/trainer/learner/erase")return ok({confirmId:"c2",phrase:"delete learner a",notBefore:0,plan:{kv:12,sessions:1,parked:0,langfuse:4,d1:0}});
  if(p==="/trainer/banner")return ok({id:hx(70)});
  return ok({});}
 switch(p){
  case "/trainer/banner/status":return ok({banner:{expiresAt:ms(30)},closed:[1],open:[1,2]});
  case "/trainer/cohorts":return ok({cohorts:e?[]:[{slug:"C-A",label:"Cohort A",start:globalThis.LEAD_WEEK?"2026-12-21":"2026-12-07",holidays:["2026-12-25"],zoom:"https://example.com/z"},{slug:"C-B",label:"Cohort B",start:"2027-01-11",holidays:[]}]});
  case "/auth/list":return ok({you:{id:trainer.id,owner:true,cohorts:["C-A","C-B"]},logins:e?[]:logins(),revoked:e?[]:[{id:hx(50),name:"Learner Y",role:"learner",revokedAt:iso(15)}]});
  case "/trainer/overview":return ok({today:"2026-12-23",cohort:/cohort=C-A/.test(q)?"C-A":/cohort=C-B/.test(q)?"C-B":undefined,counts:e?{}:{"C-A":12},learners:e||/C-B/.test(q)?[]:learners});
  case "/trainer/hidden":return ok({hidden:e?[]:[learners[11].id]});
  case "/trainer/ticket-counts":return ok({learners:e?[]:learners.slice(0,9).map((l,i)=>({id:l.id,reviewed:3+i%3,approved:2+i%2,sentBack:i%3===0?1:0}))});
  case "/trainer/final-prs":return ok({week:+(/week=(\d+)/.exec(q)||[])[1],learners:learners.map((l,i)=>({id:l.id,final:i%3===2?null:{state:i%2?"merged":"open",number:7+i,late:false,otherMain:0},devPrs:i%4}))});
  case "/trainer/learner/final-pr":return [200,finalPr(+(/week=(\d+)/.exec(q)||[0,3])[1])];
  case "/trainer/learner/final-pr/file":return ok(/view=whole/.test(q)?{text:"def save(form):\n    policy = form['policy']\n    if not policy:\n        raise ValueError('Policy number is missing')\n    return store.put(policy)\n"}:{text:"@@ -1,3 +1,5 @@\n def save(form):\n-    policy = form.get('policy')\n+    policy = form['policy']\n+    if not policy:\n+        raise ValueError('Policy number is missing')\n     return store.put(policy)"});
  case "/trainer/day-use":return ok({day:(/day=(\w+)/.exec(q)||[])[1],learners:12,opened:10,chapters:[9,8,7,4,3].map((r,i)=>({i,reached:r})),checks:[8,5,2].map((r,i)=>({i,answered:r}))});
  case "/trainer/burn":return e?ok({metered:true,site:null,learners:[],events:[]}):[200,burn()];
  case "/trainer/gateway":return ok({active:q.includes(A),expiresAt:iso(24)});
  case "/trainer/attempts":return ok({kinds:[{kind:"iv",used:2,allowed:3,extra:0,left:1,canAdd:true},{kind:"sd",used:1,allowed:3,extra:1,left:2,canAdd:true,grants:[{by:"Trainer One",at:iso(23)}]}]});
  case "/trainer/leads/facts":return e?ok({facts:[],needsCall:0,schedule:{fromHour:8,toHour:18,nextRun:T0+4e6,on:true}}):[200,facts()];
  case "/trainer/leads/fact/conversation":return ok({reply:{id:"m2",at:T0-3500e3,from:"lead",who:"Agnes",channel:"chat",body:"Plan for about 1,200 a day."},before:[{id:"m1",at:T0-3600e3,from:"learner",channel:"chat",body:"How many claims a day at peak?"}]});
  case "/trainer/leads/learner":return [200,globalThis.LEAD_WEEK?JSON.parse(JSON.stringify(lead()).replaceAll('"week":3','"week":1')):lead()];
  case "/trainer/leads/scope-changes":return ok({changes:e?[]:[{change_id:hx(61),learner_id:B,week:3,status:"open",summary:"Add a second intake channel"}]});
  case "/trainer/leads/escalations":return ok({escalations:e?[]:[{esc_id:hx(62),learner_id:G,week:3,status:"open",reason:"stuck"}]});
  case "/trainer/leads/escalation":return ok({context:{before:[],flagged:{at:ms(22),from:"learner",channel:"chat",body:"Can a trainer look at this?"},after:[]}});
  case "/trainer/notifications/markers":return ok({markers:[]});
  case "/trainer/learner/progress":return [200,weeks()];
  case "/trainer/learner/snapshots":return ok({name:"Learner A",daysCompleted:13,snapshots:[21,22,23].map((d,i)=>({snapshot:iso(d).slice(0,10),kind:"daily",daysCompleted:11+i}))});
  case "/trainer/report":return ok({report:{generatedAt:iso(18),summary:"Steady progress and clear pull requests.",weakPoints:["Retries","Token budgets"],actionItems:["Add a test for failed intake","Read the retry chapter again"]}});
  case "/trainer/learner/codex-final":return ok({week:1,configured:true,pulls:[{number:7}]});
  case "/auth/email/status":return [200,{on:true}];
  case "/auth/email/invites":return ok({invites:[{ref:"r1",name:"Learner X",email:"x***@example.com",sentAt:iso(22),state:"sent"}]});
  case "/gateway/key":return ok({active:true,hint:"…4f2a",madeAt:iso(22),expiresAt:iso(24),rotations:null,lifetimeDays:2,limits:{dayUsd:1},usage:{usd:.08}});
  case "/gateway/keys":return ok({keys:[{hint:"…4f2a",madeAt:iso(22),status:"active",expiresAt:iso(24)},{hint:"…91bc",madeAt:iso(19),status:"ended",endedBy:"rotated",endedAt:iso(22)}]});
  case "/owner/audit":return ok({entries:[{at:iso(22),actorName:"Trainer Two",action:"moved a login",targetName:"Learner C",cohort:"C-A"},{at:iso(21),actorName:"Trainer One",action:"added a cohort",cohort:"C-B"}]});
 }
 return ok({});
}
export const browser=await pw.chromium.launch({executablePath:process.env.CHROME_PATH});
export async function open(port,w,theme,mode="full",h=900){
 const base=`http://127.0.0.1:${port}/`;
 const x=await browser.newContext({viewport:{width:w,height:h},colorScheme:theme,reducedMotion:"reduce",serviceWorkers:"block",timezoneId:"America/New_York",locale:"en-US"});
 const p=await x.newPage();p.reqs=[];p.errs=[];p.unknown=new Set();
 await p.clock.setFixedTime(NOW);
 await x.route(u=>!u.href.startsWith(base),async r=>{const q=r.request(),u=new URL(q.url());if(!u.host.endsWith("workers.dev"))return r.abort();
  const cors={"access-control-allow-origin":"*","access-control-allow-headers":"*","access-control-allow-methods":"*"};
  if(q.method()==="OPTIONS")return r.fulfill({status:204,headers:cors});
  const path=u.pathname+u.search;p.reqs.push([q.method(),path,q.headers()["authorization"]||"",q.postData()||""].join(" "));
  if(p.mode==="loading"&&!/cohorts/.test(path))return; // never answers
  const[s,b]=answer(path,q.method(),p.mode);return r.fulfill({status:s,contentType:"application/json",headers:cors,body:JSON.stringify(b)})});
 p.mode=mode;p.on("pageerror",e=>p.errs.push(e.message));p.dialogs=[];p.on("dialog",d=>{p.dialogs.push(d.message());d.type()==="prompt"?d.accept(p.say||"z@example.com"):d.accept()});
 await p.goto(base+"assets/favicon.svg");
 await p.evaluate(id=>{localStorage.setItem("fde_identity",JSON.stringify({id,code:"SYNTHETIC",name:"Trainer One",role:"trainer",token:"t"}));localStorage.setItem("fde_session","synthetic-token")},trainer.id);
 await p.goto(base+"next/trainer.html");await p.waitForTimeout(mode==="loading"?900:1300);return p}
export const tab=async(p,n)=>{await p.click("#tab-"+n);await p.waitForTimeout(350)};
export const A_ID=A;
export const learner=async(p,t="overview")=>{await p.evaluate(()=>scrollTo(0,0));await p.locator('#tr-desk [data-open="'+A+'"]').click();await p.waitForTimeout(500);await p.click("#dk-tb-"+t);await p.waitForTimeout(600)};
