// The practice page in a stubbed browser: no request leaves this machine. Used by interview.mjs and its pair maker.
import http from "http";import fs from "fs";import path from "path";
import {chromium} from "playwright";
const here=import.meta.dirname;
export const root=path.resolve(process.env.ROOT||path.join(here,"../../../.claude/worktrees/interview"));
const T={html:"text/html",js:"text/javascript",css:"text/css",svg:"image/svg+xml",json:"application/json",mjs:"text/javascript"};
const s=http.createServer((q,r)=>{const f=path.join(root,decodeURIComponent(q.url.split("?")[0]));if(!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end()}r.writeHead(200,{"content-type":T[f.split(".").pop()]||"application/octet-stream"});r.end(fs.readFileSync(f))}).listen(0,"127.0.0.1");
await new Promise(r=>s.on("listening",r));
export const base="http://127.0.0.1:"+s.address().port+"/next/";
export const b=await chromium.launch({executablePath:process.env.CHROME_PATH});
export const end=async c=>{await b.close();s.close();process.exit(c)};
const tok=Buffer.from(JSON.stringify({sub:"lg_synthetic",role:"learner",exp:Date.now()+9e10})).toString("base64url")+".sig";
export const t0=Date.parse("2026-12-25T17:00:00Z");
const Q=[["Who has to say yes before your agent books an inspection?","The adjuster does. The agent fills in the booking and stops, and nothing goes out until they approve it.",86,"You named who approves and where the agent stops.","Say what happens when nobody answers.","Clear, no filler words."],
["The booking system fails once. What does your agent do next?","It waits a moment and tries again, twice at most. After that it stops and tells the adjuster what happened.",84,"You set a limit and told the adjuster.","Say how long it waits between tries.","Clear and steady."],
["Your agent can book an inspection. How do you stop it booking the same one twice?","Each booking gets its own key before anyone approves it, and if the same request comes in again we look the key up and send back the first booking.",62,"You gave each booking its own key and said who approves it.","What happens when the booking system times out after it saved. That’s when double bookings happen.","A little fast at the end."],
["What should the agent remember between two claims?","Only what the next claim needs. Names and claim notes stay with their own claim and are cleared after it closes.",80,"You kept each claim’s notes apart.","Say how long you keep them.","Clear."],
["How do you keep a wrong date out of a tool call?","The tool checks the date before it runs. If it isn’t a real working day, it says so and the agent asks again.",78,"The check happens before the tool runs.","Name one more input you would check.","Clear."],
["Which tools should the agent have on day one?","The two it needs to read a claim. Everything else stays off until someone asks for it and says why.",81,"You started with the fewest tools.","Say who can turn a new one on.","Clear, well paced."],
["A claim arrives with text that tells your agent what to do. Now what?","It’s treated as part of the claim, never as an order. The agent only takes orders from our own instructions.",74,"You treated the claim’s text as data.","Say how you would test it.","Clear."],
["A claim is missing the policy number. What happens?","The agent stops and asks for it. It doesn’t guess, and it doesn’t book anything.",76,"The agent stops and asks.","Say who it asks.","Clear."],
["How do you know a change didn’t make the agent worse?","We run the same twenty claims before and after, and look at every one that changed.",79,"You compared the same claims before and after.","Give the number that would stop a release.","Clear."],
["Tell the client what your agent did this week, in a minute.","It read forty claims, booked twelve inspections, and asked a person nine times. Nobody got booked twice.",80,"You used numbers the client cares about.","Say what is next.","Confident, right length."]];
const LONG="A client’s operations lead asks why the assistant answered one policy question in four seconds and the next one in nineteen, and wants to know before Thursday’s steering meeting whether that is a fault, a cost choice or something their own network does. Walk through what you would check first, what you would tell them today, and what you would leave until you have evidence.";
export const answers=Q.map(q=>q[1]);
const ask=(n,o)=>Array.from({length:n},(_,i)=>({id:"q"+(i+1),prompt:o.long&&i===(o.long===true?2:o.long)?LONG:Q[i%10][0],week:o.weeks?o.weeks[i%o.weeks.length]:3}));
const fin=(qs,o,failed)=>{const per=qs.map((q,i)=>{const d=Q[i%10],un=failed.has(q.id);return{questionId:q.id,idx:i,prompt:q.prompt,score:un?0:o.low?[8,41,22][i%3]:d[2],strengths:un?[]:[d[3]],improvements:un?[]:[d[4]],delivery:un?"":d[5]}});
 return{ok:true,interviewScore:o.score??(failed.size?70:78),personalBestToday:!!o.best,overall:o.bare?{}:{summary:"Clear on who approves and when to stop. Timeouts are the gap: say what happens after a save you never heard back from.",topStrengths:["Approvals","Retries","Starting with few tools"],focusAreas:["Timeouts","Naming a test that would stop a release"],softSkills:"Clear and steady. You sped up when you weren’t sure."},perQuestion:per}};
const DS={"/design/scenarios":{ok:true,scenarios:[{id:"fs-limit",title:"Rate limiter",clientBrief:"One client floods the service.",liveSystem:"A public example",sourceUrl:"https://example.com/post"},{id:"fs-pay",title:"Payment flow",clientBrief:"Payments go out twice."}],completed:["fs-pay"]},
 "/design/start":{ok:true,sessionId:"sd-syn",scenario:{id:"fs-limit",title:"Rate limiter",clientBrief:"One client floods the service."},deadlineAt:t0+12e5},"/design/clarify":{ok:true,answer:"About 200 a second."},"/design/snapshot":{ok:true},
 "/design/submit":{ok:true,followups:[{question:"Traffic grows ten times. What changes?"},{question:"One region goes down. Now what?"}]},
 "/design/followup":{ok:true,finalScore:71,summary:"A sound first cut.",topStrengths:["Asked for numbers"],focusAreas:["Failure cases"],actionableItems:["Name the owner"],critics:{systems:{verdict:"Holds together.",held:["Limits"],push:["Fail open?"]},fde:{verdict:"Client would follow it.",held:["Plain words"],push:["Dates"]}},dims:{},perFollowup:[{score:74,worked:"Sharding",improve:"Cost",strongAnswer:"Shard by client."},{score:55,worked:"Failover",improve:"Data loss",strongAnswer:"Say what is lost."}],elapsedMin:12,sessionMin:30},
 "/collab/start":{ok:true,sessionId:"cb-syn",colleague:"Riley Sample",opening:"I think `retry` fixes everything.\n```js\nretry(99)\n```",messagesLeft:19},"/collab/message":{ok:true,reply:"Oh, so it can double up?",messagesLeft:18,canFinish:true},"/collab/finish":{ok:true,score:81,dims:{collaboration:80,curiosity:82,resourcefulness:79,sincerity:83},strengths:["Asked first"],improvements:["Share a link"],colleagueResolved:true}};
// o: n, weeks, left, practice, judge(n,try)=>"hold"|"fail"|"off", finish(try)=>same, start, who:null, noSpeech, seed
export async function open(o={},w=1440,theme="light"){
 const c=await b.newContext({viewport:{width:w,height:o.h||(w<500?(w<350?640:844):w>1500?1080:900)},colorScheme:theme,timezoneId:"America/New_York",locale:"en-US",hasTouch:w<500,isMobile:w<500,acceptDownloads:true,...o.ctx}),p=await c.newPage(),E=[],req=[];p.setDefaultTimeout(8000);
 p.on("pageerror",e=>E.push(e.message));p.on("console",m=>{if(m.type()==="error"&&!/Failed to load resource|ERR_|WebGL/.test(m.text()))E.push("console: "+m.text())});
 const gates={},free=k=>{(gates[k]||[]).forEach(f=>f());gates[k]=null;gates[k+"!"]=true},gate=k=>gates[k+"!"]?null:new Promise(r=>(gates[k]=gates[k]||[]).push(r)),tries={},failed=new Set();let qs=[],nf=0;
 const reply=(r,x,status=200)=>r.fulfill({status,contentType:"application/json",headers:{"access-control-allow-origin":"*","access-control-allow-headers":"*"},body:JSON.stringify(x)}).catch(()=>{});
 await c.route("**/*",async r=>{const q=r.request(),u=new URL(q.url());if(u.hostname==="127.0.0.1")return r.continue();if(u.protocol==="blob:")return r.continue();if(q.method()==="OPTIONS")return reply(r,{});
  req.push(q.method()+" "+u.pathname+u.search+(q.postData()?" "+q.postData():""));const d=q.postData()?JSON.parse(q.postData()):{},P=u.pathname;
  if(P==="/session")return o.session==="off"?r.abort():reply(r,o.session||{ok:true,practice:!!o.practice,attemptsRemaining:o.left??3});
  if(P==="/interview/start"){if(o.start==="off")return r.abort();if(o.start)return reply(r,{ok:false,error:o.start},429);qs=ask(o.n||d.count,o);return reply(r,{ok:true,interviewId:"iv-syn",questions:qs})}
  if(P==="/judge"){const i=+d.questionId.slice(1),k=d.questionId;tries[k]=(tries[k]||0)+1;const v=o.judge&&o.judge(i,tries[k]);if(v==="hold")await gate(k);if(v==="off")return r.abort();if(v==="fail"){if(tries[k]>1)failed.add(k);return reply(r,{ok:false},500)}return reply(r,{ok:true,score:97,modelAnswer:o.noModel?"":"The adjuster approves every booking. The agent prepares it, stops, and shows it for a yes. After a day with no answer it reminds them once, and nothing is booked."})}
  if(P==="/interview/finish"){const v=o.finish&&o.finish(++nf);if(v==="hold")await gate("finish");if(v==="off")return r.abort();if(v==="fail")return reply(r,{ok:false},502);return reply(r,fin(qs,o,failed))}
  if(o.hold&&o.hold===P)await gate(P);
  return reply(r,DS[P]||{"/me/class-link":{ok:true,cohort:"2480",link:null},"/leads/unread":{ok:true,chat:0,email:2,lead:{name:"Agnes Holt"},client:{name:"Sample client"}},"/uprog/get":{ok:true,progress:{}},"/notifications":{items:[],unread:0,next:null}}[P]||{ok:true})});
 if(o.who!==null)await c.addInitScript(([i,tk])=>{localStorage.setItem("fde_identity",i);localStorage.setItem("fde_session",tk)},[JSON.stringify({code:"SYNTHETIC",name:"Avery Example",role:"learner"}),tok]);
 await c.addInitScript(no=>{window.__said=[];window.__rec=null;
  if(no){delete window.SpeechRecognition;delete window.webkitSpeechRecognition;window.webkitSpeechRecognition=undefined;window.SpeechRecognition=undefined}
  else window.SpeechRecognition=class{start(){window.__rec=this;window.__recs=(window.__recs||0)+1}stop(){setTimeout(()=>this.onend&&this.onend(),0)}};
  window.__speak=(t,final)=>window.__rec.onresult({resultIndex:0,results:[Object.assign([{transcript:t}],{isFinal:!!final})]});
  window.SpeechSynthesisUtterance=class{constructor(t){this.text=t}};Object.defineProperty(window,"speechSynthesis",{configurable:true,value:{speaking:false,cancel(){this.speaking=false},speak(u){window.__said.push(u.text);this.speaking=true;window.__utt=u}}})},!!o.noSpeech);
 if(o.seed)await c.addInitScript(d=>{for(const k in d)if(localStorage.getItem(k)===null)localStorage.setItem(k,JSON.stringify(d[k]))},o.seed);
 await p.clock.install({time:t0});await p.goto(base+(o.page||"ai-interview.html")+"?tour=off");
 for(let k=0;k<90;k++){if(await p.evaluate(()=>!!document.querySelector(".ask-fab")))break;await new Promise(r=>setTimeout(r,100))}
 await p.waitForTimeout(300);await p.evaluate(()=>{document.querySelectorAll("dialog[open], .login-overlay, #fde-login").forEach(n=>n.remove())});
 return{c,p,E,req,free}}
export const see=async(p,q)=>{await p.locator(q).locator("visible=true").first().click()};
export const lobby=async(p,wk=[3])=>{await see(p,'[data-mode="interview"]');for(const n of [1,2,3,4]){const on=await p.locator(`[data-week="${n}"]`).getAttribute("aria-pressed");if((on==="true")!==wk.includes(n))await see(p,`[data-week="${n}"]`)}};
export const start=async(p,wk)=>{await lobby(p,wk);await p.locator("#ivp-count").fill("10");await see(p,"#iv-start");await p.waitForSelector("[data-type]")};
export const type=async(p,t)=>{await see(p,"[data-type]");await p.fill("#iv-ans",t)};
export const say=async(p,t,ms=30000)=>{await see(p,"[data-rec]");await p.evaluate(x=>__speak(x),t);await p.clock.runFor(ms);await see(p,"[data-stop]")};
export const send=async p=>{await see(p,"[data-submit]")};
export const upTo=async(p,n)=>{for(let i=0;i<n;i++){await type(p,answers[i%10]);await p.clock.runFor(60000);await send(p);await p.waitForTimeout(40)}};
export const design=async p=>{await see(p,'[data-mode="design"]');await see(p,'[data-track="fullstack"]');await p.waitForSelector("[data-sc]");await see(p,"[data-sc]");await p.waitForSelector("#sd-done")};
export const explain=async p=>{await design(p);await p.fill("#iv-clar-in","How many requests?");await see(p,"#sd-ask");await p.waitForTimeout(200);await see(p,"#sd-done");await p.waitForSelector("#iv-x-box")};
export const adapt=async p=>{await explain(p);await type(p,"I put a limiter at the edge.");await send(p);await p.waitForTimeout(300);await p.clock.runFor(1500);await p.waitForSelector("#iv-a-box")};
export const dres=async p=>{await adapt(p);for(let i=0;i<2;i++){await type(p,"I would shard it.");await send(p);await p.waitForTimeout(150)}await p.clock.runFor(1500);await p.waitForSelector("#sdr-dl")};
export const chat=async p=>{await see(p,'[data-mode="collab"]');await see(p,"#cb-start");await p.waitForSelector("#cb-in");await p.fill("#cb-in","What happens if it saved?");await see(p,"#cb-send");await p.waitForTimeout(200)};
