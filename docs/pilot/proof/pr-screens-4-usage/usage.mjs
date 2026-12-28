// The Usage tab and the AI actions in the learner panel, in every state, service stubbed in the browser.
// Nothing leaves this machine. The stub keeps its own meter, so a write shows up in the next read, as on the service.
//   . .audit-release/screens/env.sh; OUT=<new folder> node .audit-release/screens/r19/usage.mjs [filter]
//   ROOT=<dir> CALLS=1: print the requests and browser boxes of each flow. STORE=1: print what the page saved after each flow.
//   Run both on the page before the change and on this one, and compare. Flows know the old page and the new one.
import {files,chosen} from "../serve.mjs";
import http from "http";import fs from "fs";import path from "path";
import {answer,learners as BASE,browser as b} from "../desk-fixtures.mjs";
const here=import.meta.dirname,root=path.resolve(process.env.ROOT||path.join(here,"../../..")),out=path.join(here,process.env.OUT||"usage"),only=process.argv[2]||"";fs.mkdirSync(out,{recursive:true});
const T={html:"text/html",js:"text/javascript",css:"text/css",svg:"image/svg+xml",json:"application/json",mjs:"text/javascript"};
const s=http.createServer(files(root,T)).listen(0,"127.0.0.1");
await new Promise(r=>s.on("listening",r));
const base="http://127.0.0.1:"+s.address().port+"/",ME="29".repeat(16),TWO="2a".repeat(16),hx=i=>(i+1).toString(16).padStart(2,"0").repeat(16);
const NOW=new Date("2026-12-23T17:00:00Z"),at=(d,h=15)=>`2026-12-${String(d).padStart(2,"0")}T${h}:00:00Z`,DAYS=[17,18,19,20,21,22,23];
const NAMES=["Avery Example","Jordan Sample","Casey Demo","Riley Test","Morgan Mock","Taylor Trial","Alex Placeholder","Sam Fixture","Drew Specimen","Jamie Dummy","Robin Stub","Quinn Pattern"];
const LONG="Maximiliana Featherstonehaugh-Montgomery de la Fuente",MID="Bartholomew Wolfeschlegelsteinhausen";
// spend: seven days of lessons. app: today's own apps. A person is on the meter, near, paused, off or without a limit.
const one=(i,name,spend,o={})=>{const app=o.app??0,n=u=>Math.round(u*60),trend=DAYS.map((d,k)=>({date:at(d).slice(0,10),usd:spend[k],n:n(spend[k]),byFeature:app&&k===6?{"learner-gateway":{usd:app,n:o.req||24}}:{}}));
 return{id:hx(i),name,cohort:"C-A",today:{usd:spend[6],n:n(spend[6]),byFeature:app?{"learner-gateway":{usd:app,n:o.ans??o.req??24,req:o.req||24,peak:o.peak||4}}:{},flags:{injection:o.tries||0}},paused:null,limit:1,uncapped:false,trend,...o.more}};
const class12=()=>[
 one(0,NAMES[0],[.1,.3,.2,0,.4,.5,.62],{app:.31,req:42,peak:6}),one(1,NAMES[1],[.2,.2,.6,.1,.3,.7,.88],{app:.12,req:18,ans:15}),one(2,NAMES[2],[.3,.4,.4,0,.9,.8,1],{more:{paused:{reason:"daily_cap",at:at(23)}}}),
 one(3,NAMES[3],[0,.1,0,0,.1,.2,.05]),one(4,NAMES[4],[.1,.1,.1,0,.2,.1,.81],{tries:2}),one(5,NAMES[5],[0,0,0,0,0,0,0],{more:{limit:0}}),one(6,NAMES[6],[.2,.1,.2,.1,.1,.3,.2],{more:{uncapped:true,limit:null}}),
 one(7,NAMES[7],[0,0,.1,0,0,.1,.12],{app:.0004,req:5}),one(8,NAMES[8],[.1,.2,.1,0,.1,.1,.03]),one(9,NAMES[9],[0,0,0,0,0,0,0]),one(10,NAMES[10],[0,.1,.1,0,.2,.1,.09]),one(11,NAMES[11],[.1,0,.1,0,.1,0,.17],{app:.0042,req:300,ans:12,peak:20})];
const some=n=>()=>class12().slice(0,n),many=()=>[...class12(),...Array.from({length:13},(_,i)=>one(60+i,"Learner "+(i+13),DAYS.map((_,k)=>((i+k)%5)/10)))];
const longs=()=>class12().map((l,i)=>i===0?{...l,name:LONG}:i===2?{...l,name:MID}:l),same=()=>some(4)().map(l=>({...l,today:{...l.today,usd:.5},trend:l.trend.map((t,k)=>k===6?{...t,usd:.5,n:30,byFeature:{}}:t)}));
const zero=()=>some(4)().map((l,i)=>one(i,l.name,[0,0,0,0,0,0,0])),tiny=()=>some(4)().map((l,i)=>one(i,l.name,[0,0,0,0,0,0,0],{app:.0003*(i+1),req:3+i})),both2=()=>[...some(5)(),{...one(44,"Parker Later",[0,.2,.4,.1,.2,.3,.5]),cohort:"C-B"}];
const click=(q,more)=>async p=>{await p.locator(q).locator("visible=true").first().click(more);await p.waitForTimeout(200)},then=(...f)=>async p=>{for(const x of f)await x(p)},say=(ok,w)=>{if(!ok)throw new Error(w)};
const btn=(box,t)=>async p=>{await p.locator(box).getByRole("button",{name:t}).locator("visible=true").first().click();await p.waitForTimeout(250)};
const text=(q,re)=>async p=>{await p.waitForFunction(([q,x])=>new RegExp(x,"s").test(document.querySelector(q)?.innerText||""),[q,re.source],{timeout:4000}).catch(async()=>{throw new Error(q+" never says "+re+", but "+(await p.locator(q).innerText().catch(()=>"nothing")).slice(0,200))})};
const not=(q,re)=>async p=>{const t=await p.locator(q).innerText();say(!re.test(t),q+" says "+re+": "+t.slice(0,160))},fill=(q,v)=>async p=>{await p.locator(q).first().fill(v);await p.waitForTimeout(120)},key=k=>async p=>{await p.keyboard.press(k);await p.waitForTimeout(150)};
const focused=(q,w)=>async p=>say(await p.evaluate(q=>!!document.activeElement?.matches(q),q),"focus is not on "+(w||q)+" but on "+await p.evaluate(()=>document.activeElement.outerHTML.slice(0,120)));
const shows=q=>async p=>say(await p.locator(q).locator("visible=true").count(),q+" doesn't show"),gone=q=>async p=>say(!await p.locator(q).locator("visible=true").count(),q+" still shows");
const posts=(...want)=>async p=>{const got=p.req.filter(x=>/^POST \/trainer/.test(x)).map(x=>x.split(" ")[1]);say(got.join()===want.join(),"sent "+got.join()+", not "+want.join())};
const LIMIT="/trainer/burn/limit",UN="/trainer/burn/unpause",END="/trainer/gateway/revoke",TRY="/trainer/attempts/grant",BURN=/\/trainer\/burn$/,TOP="#ai-top",CARD="#ai-card",CHART="#ai-chart";
const tab=async p=>{await p.click("#tab-ai");await p.waitForTimeout(300)},act=(what,i)=>`${CARD} [data-ai-${what}="${hx(i)}"]`,row=i=>`[data-us-row="${hx(i)}"]`,go='[data-us="go"]',keysIn=text(CARD,/Works until/);
const ask=(what,i)=>then(tab,keysIn,click(act(what,i))),set=(i,v)=>then(ask("limit",i),fill("#us-lim",v),click(go)),un=then(ask("unpause",2),click(go)),end=then(ask("endkey",0),click(go));
const cohort=v=>async p=>{await p.selectOption("#dk-tools select",v);await p.waitForTimeout(600)},all=cohort("__all"),refuse=(at,st,error)=>(u,m)=>u===at&&m==="POST"?[st,{ok:false,error}]:null;
const panel=i=>then(tab,click(`${CARD} [data-open="${hx(i)}"]`),async p=>{await p.waitForTimeout(500)},click("#dk-tb-practice"),text("#dk-ai",/AI interview/)),sum=async p=>{
 // The line on top always adds up to the table: spend per row, and people by the words in the Status column.
 const r=await p.evaluate(()=>({top:[...document.querySelectorAll("#ai-top dd")].map(e=>e.innerText),rows:[...document.querySelectorAll("#ai-card [data-us-row]")].map(e=>({l:e.querySelector(".num").innerText,s:e.querySelector(".wst").innerText}))}));
 say(+r.top[2]===r.rows.filter(x=>/^Paused|^Cooling/.test(x.s)).length&&+r.top[3]===r.rows.filter(x=>x.s==="Near limit").length,"counts "+r.top.join()+" against "+r.rows.map(x=>x.s).join());
 const t=r.rows.reduce((a,x)=>a+Number(x.l.replace(/ of.*/,"").replace("under ","").slice(1)),0);say(Math.abs(t-Number(r.top[0].replace("under ","").slice(1)))<.011,"lessons add up to "+t+", not "+r.top[0])};
// The panel's scroll stays where it is while f redraws it around an open question.
const scrollAt=(p,to)=>p.evaluate(to=>{let s=document.querySelector(".us-ask");while(s&&!(s.scrollHeight>s.clientHeight+2&&/auto|scroll/.test(getComputedStyle(s).overflowY)))s=s.parentElement;if(s&&to!=null)s.scrollTop=to;return s?Math.round(s.scrollTop):0},to);
const held=f=>async p=>{const a=await scrollAt(p);await f(p);const z=await scrollAt(p);say(a===z,"the panel's scroll moved from "+a+" to "+z)};
const S={
 tab:{act:then(tab,keysIn,text(TOP,/Wednesday, Dec 23.*Lessons today\s+\$3\.97.*Their apps today\s+\$0\.43.*Paused\s+1.*Near their limit\s+2/),sum,text(CHART,/three highest, and everyone else/))}, trainer:{owner:false,mine:["C-A"],act:then(tab,keysIn,text(TOP,/Wednesday, Dec 23/),gone("#aic-site"),sum)}, all:{people:both2,act:then(all,tab,keysIn,text(CARD,/Parker Later/),text(CARD,/C-B/),sum)},
 n1:{people:some(1),act:then(tab,keysIn,not(CHART,/three highest/),sum)}, n4:{people:some(4),act:then(tab,keysIn,sum)}, n5:{people:some(5),act:then(tab,keysIn,text(CHART,/everyone else/),sum)}, n25:{people:many,act:then(tab,keysIn,sum)}, long:{people:longs,act:then(tab,keysIn)},
 same:{people:same,act:then(tab,keysIn)}, zero:{people:zero,act:then(tab,keysIn,text(TOP,/\$0\.00.*\$0\.00.*0.*0/),sum)}, tiny:{people:tiny,act:then(tab,keysIn,text(TOP,/Their apps today\s+\$0\.003/),text(CHART,/\$0\.001/),text(CARD,/under \$0\.001/))},
 requests:{act:then(tab,keysIn,click(CHART+' [data-m="n"]'))}, days:{act:then(tab,click("#aic-tbl-btn"),text("#aic-tbl",/Taylor Trial/))}, tip:{act:then(tab,async p=>{await p.focus("#aic-box");await p.keyboard.press("ArrowLeft");await p.waitForTimeout(200)},text("#aic-tip",/Tue, Dec 22.*Lessons/),async p=>say(/^Tue, Dec 22\. /.test(await p.textContent("#aic-say")),"the day is not said"))},
 loading:{hold:BURN,act:then(tab,shows(TOP+" .bone"),shows(CARD+" .bone"),shows("#aic-wait"),not("#panel-ai",/\$0\.00(?! of)|Couldn/))}, keyswait:{hold:/\/trainer\/gateway$/,act:then(tab,text(CARD,/Avery/),shows(row(0)+" .bone"),click(act("limit",0)),fill("#us-lim","0.7")),after:then(keysIn,async p=>say(await p.inputValue("#us-lim")==="0.7","the amount was lost"),focused("#us-lim"))}, keyfail:{fail:/\/trainer\/gateway$/,act:then(tab,text(CARD,/Not read/),gone("[data-ai-endkey]"))},
 fail:{failonce:BURN,act:then(tab,text(CHART,/AI use can’t be read right now/),gone(CARD),gone(TOP+" dd"),not(CHART,/\$\d/)),after:then(btn(CHART,"Try again"),text(CARD,/Avery/),gone(CHART+" [data-us-again]"))}, expired:{ans:(u,m)=>BURN.test(u)?[403,{ok:false}]:null,act:then(tab,text(CHART,/session has expired\. Sign in again/))}, rosterfail:{fail:/trainer\/overview$/,act:then(tab,text(CARD,/Avery/))},
 stale:{stale:true,act:then(set(3,"0.5"),text(TOP,/can’t be read right now\. These numbers were read/),text(CARD,/Avery/)),after:then(btn(TOP,"Try again"),gone(TOP+" .us-fail:not(:empty)"))}, off:{off:true,act:then(tab,text(CHART,/isn’t switched on/),gone(CARD),gone(TOP+" dd"))}, empty:{people:()=>[],act:then(tab,text(CHART,/No learners to show/),gone(CARD))},
 pick:{hold:/never/,people:both2,slowb:true,act:then(tab,keysIn,cohort("C-B"),not(TOP,/\$/),not(CHART,/Avery|\$/),not(CARD,/Avery|\$/),shows(CARD+" .bone")),after:then(async p=>{p.free();await p.waitForTimeout(600)},text(CARD,/Parker/),not(CARD,/Avery/))},
 asklimit:{act:then(ask("limit",3),text(row(3),/Daily AI limit for Riley Test, in dollars\. 0 turns their AI off/),focused("#us-lim"),async p=>say(await p.inputValue("#us-lim")==="1.00","it starts at "+await p.inputValue("#us-lim")),posts())}, asklong:{people:longs,act:then(ask("limit",0))}, badlimit:{act:then(ask("limit",3),fill("#us-lim","ten"),click(go),text(row(3),/Enter a dollar amount/),focused("#us-lim"),posts())},
 saved:{act:then(set(3,"0.5"),text(row(3),/Saved\. Riley Test’s limit is \$0\.50 a day/),text(row(3),/of \$0\.50/),focused(act("limit",3)),posts(LIMIT))}, zeroed:{act:then(set(4,"0"),text(row(4),/AI off/),text(TOP,/Near their limit\s+1/),posts(LIMIT))}, default:{act:then(ask("limit",3),click('[data-us="default"]'),text(row(3),/back on the default limit/),posts(LIMIT))},
 enter:{act:then(ask("limit",3),fill("#us-lim","0.5"),key("Enter"),text(row(3),/Saved/),posts(LIMIT))}, escape:{act:then(ask("limit",3),key("Escape"),gone(".us-ask"),focused(act("limit",3)),click(act("limit",3)),click('[data-us="no"]'),focused(act("limit",3)),posts())}, oneask:{act:then(ask("limit",3),click(act("endkey",0)),async p=>say(await p.locator(".us-ask").count()===1,"two questions at once"))},
 saving:{hold:new RegExp(LIMIT+"$"),act:then(set(3,"0.5"),text(row(3),/Saving/),async p=>{await p.locator(go).dblclick({force:true});await p.keyboard.press("Enter")},posts(LIMIT)),after:then(text(row(3),/Saved/),posts(LIMIT))}, refused:{ans:refuse(LIMIT,403,""),act:then(set(3,"0.5"),text(row(3),/only change learners in cohorts you train\. Nothing changed/),shows(".us-ask"))},
 askunpause:{act:then(ask("unpause",2),text(row(2),/one more day’s allowance today/),focused('[data-us="no"]'),posts())}, unpaused:{act:then(un,text(row(2),/Unpaused\. Their AI tools work again/),text(TOP,/Paused\s+0/),posts(UN))}, unowner:{ans:refuse(UN,403,"owner_only_over_limit"),owner:false,mine:["C-A"],act:then(un,text(row(2),/only the program owner can unpause them\. Nothing changed/))},
 unlost:{drop:UN,act:then(un,text(row(2),/couldn’t be confirmed\. Casey Demo still shows as paused\. Check it before/),text(row(2),/second extra day’s allowance/),text(row(2),/Unpause again anyway/),posts(UN))}, unfound:{lost:UN,act:then(un,text(row(2),/couldn’t be confirmed at first\. Casey Demo isn’t paused now/),gone(".us-ask"),posts(UN))}, un500:{ans:refuse(UN,500,""),act:then(un,text(row(2),/couldn’t be confirmed/),not(row(2),/Nothing changed/),posts(UN))},
 askend:{act:then(ask("endkey",0),text(row(0),/Their apps stop working until they make a new key/),posts())}, ended:{act:then(end,text(row(0),/Ended\. Avery Example can make a new key/),text(row(0),/Ended by a trainer/),posts(END))}, endlost:{drop:END,act:then(end,text(row(0),/couldn’t be confirmed\. Their key still works/),text(row(0),/ends any new key/),posts(END))}, limitlost:{drop:LIMIT,act:then(set(3,"0.5"),text(row(3),/couldn’t be confirmed\. Their limit reads \$1\.00.*twice does no harm/),posts(LIMIT))},
 panel:{act:then(panel(2),click('#dk-ai [data-ai-unpause]'),text("#dk-ai",/one more day’s allowance/))}, panellimit:{act:then(panel(0),click('#dk-ai [data-ai-limit]'),focused("#us-lim"),key("Escape"),focused('#dk-ai [data-ai-limit]'),async p=>say(await p.locator("#dk-learner[open]").count(),"Escape closed the panel"),click('#dk-ai [data-ai-limit]'),fill("#us-lim","0.5"),click(go),text("#dk-ai-msg",/Saved/),posts(LIMIT))},
 trydone:{act:then(panel(0),click('[data-try-add="iv"]'),text("#dk-tries-msg",/^Added\./),posts(TRY))}, trylost:{drop:TRY,act:then(panel(0),click('[data-try-add="iv"]'),text("#dk-tries-msg",/couldn’t be confirmed\. AI interview reads/),click('[data-try-add="iv"]'),text("#dk-tries",/this adds a second/),posts(TRY)),after:then(click(go),posts(TRY,TRY))},
 // What the page knows after a write, when the read after it fails, comes late or says otherwise. cut: reads that fail once a write was sent. bare: a yes with nothing in it.
 defaultunread:{cut:BURN,act:then(ask("limit",3),click('[data-us="default"]'),text(row(3),/Limit not read/),text(row(3),/back on the default limit/),not(row(3),/ of \$/),text(TOP,/These numbers were read/))}, sent:{bare:LIMIT,act:then(set(3,"0.5"),text(row(3),/Saved\. The limit sent for Riley Test was \$0\.50 a day/),text(row(3),/of \$0\.50/),posts(LIMIT))},
 endunread:{cut:/\/trainer\/gateway$/,act:then(end,text(row(0),/Ended by a trainer.*Ended\. Avery/),gone(act("endkey",0)))}, unstill:{bare:UN,act:then(un,text(row(2),/Unpaused\. Their AI tools work again\. But the read after it disagrees\. Casey Demo still shows as paused/),click(act("unpause",2)),text(row(2),/second extra day’s allowance/),posts(UN))},
 stalepick:{people:both2,act:then(tab,all,keysIn,async p=>{p.down=BURN;await p.evaluate(()=>FDETrainerAI.load(true))},cohort("C-B"),text(TOP,/These numbers were read/),text(CARD,/Parker/),not(CARD,/Avery/))},
 closedtry:{hold:new RegExp(TRY+"$"),drop:TRY,act:then(panel(0),click('[data-try-add="iv"]'),click("#dk-learner [data-x]"),async p=>{p.free();await p.waitForTimeout(500)},text(row(0),/couldn’t be confirmed\. AI interview reads 2 of 3 used/))},
 notpaused:{lost:UN,cutonce:BURN,act:then(panel(2),click("#dk-ai [data-ai-unpause]"),click(go),text("#dk-ai-msg",/couldn’t be read/),click('[data-us="no"]'),click("#dk-ai [data-ai-unpause]"),text("#dk-ai-msg",/^Casey Demo isn’t paused now\.$/),gone(".us-ask"),focused("#dk-ai [data-ai-limit]"),posts(UN))}, paneldefault:{cut:BURN,act:then(panel(0),click("#dk-ai [data-ai-limit]"),click('[data-us="default"]'),text("#dk-ai",/Limit not read/),not("#dk-ai .meter",/daily limit/))},
 small:{people:()=>[one(0,NAMES[0],[0,.002,0,0,.0004,0,.004],{app:.0031})],act:then(panel(0),text("#dk-ai .meter",/\$0\.004 of their/),text("#dk-ai .d7",/\$0\.007/),async p=>p.locator("#dk-ai .d7-card").evaluate(e=>e.scrollIntoView({block:"end"})))},
 late:{drop:TRY,hold:/learner\/progress$/,act:then(panel(0),click('[data-try-add="iv"]'),text("#dk-tries-msg",/couldn’t be confirmed/),click('[data-try-add="iv"]'),focused('[data-us="no"]'),held(async p=>{p.free();await p.waitForTimeout(500);await text("#dk-ai",/AI today.*\$0\.62/)(p)}),focused('[data-us="no"]')),after:then(key("Escape"),gone(".us-ask"),shows("#dk-learner[open]"),focused('[data-try-add="iv"]'))},
 redraw:{act:then(panel(0),click("#dk-ai [data-ai-limit]"),fill("#us-lim","12.50"),key("ArrowLeft"),key("ArrowLeft"),async p=>{const was=await scrollAt(p);await scrollAt(p,1e5);await held(async p=>{await p.evaluate(async()=>{await FDETrainerAI.load(true);FDETrainerAI._test.state.open.refresh()});await p.waitForTimeout(200)})(p);await scrollAt(p,was)},focused("#us-lim"),async p=>say(await p.evaluate(()=>{const e=document.querySelector("#us-lim");return e.value+" "+e.selectionStart+"-"+e.selectionEnd})==="12.50 3-3","the typing place moved"),key("Escape"),focused("#dk-ai [data-ai-limit]"),posts())},
};
const V=[[1920,"light"],[1440,"light"],[1024,"light"],[768,"light"],[390,"light"],[320,"light"],[1440,"dark"],[390,"dark"]];
const probe=()=>{
 const vis=e=>e.checkVisibility({visibilityProperty:true,opacityProperty:true})&&e.getClientRects().length&&!e.closest(".vh,[inert]"),dlg=document.querySelector("dialog[open]"),top=dlg||document.querySelector("#panel-ai"),$$=(q,r=top)=>[...r.querySelectorAll(q)].filter(vis),box=e=>{const r=e.getBoundingClientRect();return{l:r.left,r:r.right,t:r.top,b:r.bottom,w:r.width,h:r.height}};
 const seenBox=e=>{let r=box(e);for(let p=e.parentElement;p;p=p.parentElement){const c=getComputedStyle(p);if(/auto|scroll|hidden|clip/.test(c.overflowX+c.overflowY)){const q=box(p);r={l:Math.max(r.l,q.l),r:Math.min(r.r,q.r),t:Math.max(r.t,q.t),b:Math.min(r.b,q.b)}}}r.w=r.r-r.l;r.h=r.b-r.t;return r};
 const hit=(a,c)=>Math.min(a.r,c.r)-Math.max(a.l,c.l)>1&&Math.min(a.b,c.b)-Math.max(a.t,c.t)>1,over=[],name=e=>(e.id||e.className?.baseVal||e.className||e.tagName)+" "+e.textContent.trim().slice(0,24);
 const group=(n,l)=>l.forEach((e,i)=>l.slice(i+1).forEach(x=>{if(!e.contains(x)&&!x.contains(e)&&hit(seenBox(e),seenBox(x)))over.push(n+": "+name(e)+" / "+name(x))}));
 group("frame",$$("#ai-top>*,#panel-ai>*"));group("line",$$(".us-line h2,.us-line dl>div"));group("chart",$$(".ai-head>*,#aic-draw>*:not(.ai-chart),#aic-svg"));$$("tr,.us-ask,.us-btns,.us-acts,.ai-site,.ai-ends,.us-fail,.row-acts,.tries li").forEach(c=>group("in "+name(c).slice(0,16),$$("button,label,input,p,th,td,span:not(.sp-bar):not(.vh),div",c).filter(e=>!e.closest(".sp-bar")&&e.textContent.trim()||e.matches("input"))));
 // An open question, and what was said under it, is on screen: inside the window and inside the panel's scroller.
 const q0=$$(".us-ask")[0];if(q0){[q0,q0.parentElement.nextElementSibling].filter(e=>e&&vis(e)&&e.textContent.trim()).forEach(e=>{const r=box(e),z=seenBox(e);if(r.h-z.h>2||r.b>innerHeight+1||r.t<0)over.push("out of sight: "+name(e)+" "+[r.t,r.b,z.t,z.b,innerHeight].map(Math.round))})}
 // Each name in the chart is whole and clear of every other word in it.
 const svg=$$("#aic-svg")[0],ends=[];if(svg){const w=box(svg),t=$$("text",svg).map(e=>[e,box(e)]);t.forEach(([e,r],i)=>{if(r.l<w.l-1||r.r>w.r+1||r.t<w.t-1||r.b>w.b+1)ends.push("outside the chart: "+e.textContent);t.slice(i+1).forEach(([f,q])=>{if(hit(r,q))ends.push(e.textContent+" over "+f.textContent)})});
  const named=$$(".lbl",svg).length+"/"+$$(".ln",svg).length;if(named.split("/")[0]!==named.split("/")[1])ends.push("names and lines "+named);if($$(".ln",svg).some((l,i,a)=>a.some((m,j)=>j<i&&m.getAttribute("stroke")===l.getAttribute("stroke"))))ends.push("two lines share a color")}
 const cut=[];$$("*").forEach(e=>{if(e.scrollWidth>e.clientWidth+1&&e.clientWidth&&getComputedStyle(e).textOverflow!=="ellipsis"&&/hidden|clip/.test(getComputedStyle(e).overflowX)&&!e.matches("input,thead"))cut.push(name(e))});
 const all=$$("*");
 const lum=c=>{const a=c.map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4});return .2126*a[0]+.7152*a[1]+.0722*a[2]},cv=document.createElement("canvas").getContext("2d",{willReadFrequently:true}),rgb=s=>{cv.clearRect(0,0,1,1);cv.fillStyle=s;cv.fillRect(0,0,1,1);const d=cv.getImageData(0,0,1,1).data;return[d[0],d[1],d[2],d[3]/255]};
 const bg=e=>{const st=[];for(let p=e;p;p=p.parentElement){const c=rgb(getComputedStyle(p).backgroundColor);if(c[3])st.push(c);if(c[3]===1)break}let o=[255,255,255];st.reverse().forEach(c=>o=o.map((v,i)=>v*(1-c[3])+c[i]*c[3]));return o};
 const low=[];all.forEach(e=>{if(e.closest("[disabled],[aria-disabled=true]")||![...e.childNodes].some(n=>n.nodeType===3&&n.data.trim()))return;const q=bg(e),cs=getComputedStyle(e),f=rgb(e.closest("svg")?cs.fill:cs.color),g=f.slice(0,3).map((v,i)=>v*f[3]+q[i]*(1-f[3])),a=lum(g),z=lum(q),c=(Math.max(a,z)+.05)/(Math.min(a,z)+.05);if(c<4.5)low.push(name(e)+" "+c.toFixed(2))});
 // A link in a table row has a taller press area than its words (.rt .linkish::after).
 const reach=e=>{const r=box(e),a=getComputedStyle(e,"::after");return a.position==="absolute"&&parseFloat(a.height)>r.h?{w:r.w+16,h:parseFloat(a.height)}:r};
 const small=$$("a,button,select,summary,textarea,input").map(e=>[e,reach(e)]).filter(([e,r])=>r.h<43.5||r.w<43.5).map(([e,r])=>name(e)+" "+Math.round(r.w)+"x"+Math.round(r.h));
 const cols=$$("div,table,tbody,ul,ol,dl,form,section").filter(e=>e.scrollWidth>e.clientWidth+1&&e.clientWidth).map(e=>name(e)+" scrolls sideways "+(e.scrollWidth-e.clientWidth));
 const mute=[...top.querySelectorAll("[role=status]")].filter(e=>!e.closest("[hidden],[role=tabpanel][hidden]")&&getComputedStyle(e).display==="none").map(e=>e.id||e.className);
 const blank=$$("button,a").filter(e=>!(e.textContent.trim()||e.getAttribute("aria-label"))).map(name),nolabel=$$("input,select,textarea").filter(e=>!e.labels?.length&&!e.getAttribute("aria-label")&&!e.getAttribute("aria-labelledby")).map(name);
 return{ends,mute,blank,nolabel,wide:dlg?dlg.scrollWidth-dlg.clientWidth:0,side:Math.max(document.documentElement.scrollWidth-innerWidth,...all.map(e=>Math.round(seenBox(e).r-innerWidth))),over,cut,cols,low:[...new Set(low)],small:[...new Set(small)],solid:$$(".btn-primary,.btn.go").map(e=>e.textContent.trim()),
  gradient:all.filter(e=>/gradient/.test(getComputedStyle(e).backgroundImage)).map(name),ids:[...document.querySelectorAll("[id]")].map(e=>e.id).filter((x,i,a)=>a.indexOf(x)!==i)}};
// Flows that work on the old page and the new one. Every write goes to the stub. The old page asked in browser boxes.
const press=(q,v)=>async p=>{await p.locator(q).locator("visible=true").first().click();await p.waitForTimeout(250);if(await p.locator(".us-ask").count()){if(v!=null)await p.locator("#us-lim").fill(v);await p.locator(v===""?'[data-us="default"]':go).click()}await p.waitForTimeout(500)};
const with1=(v,f)=>Object.assign(f,{typed:v});
const FLOW={
 open:tab, limit:with1("0.5",then(tab,keysIn,press(act("limit",3),"0.5"))), limitzero:with1("0",then(tab,keysIn,press(act("limit",3),"0"))), limitdefault:with1("",then(tab,keysIn,press(act("limit",3),""))), unpause:then(tab,keysIn,press(act("unpause",2))), endkey:then(tab,keysIn,press(act("endkey",0))),
 cohort:then(tab,cohort("C-B")), everyone:then(tab,all), requests:then(tab,click(CHART+' [data-m="n"]')), days:then(tab,click("#aic-tbl-btn")), panel:panel(0), panellimit:with1("0.5",then(panel(0),press("#dk-ai [data-ai-limit]","0.5"))), panelunpause:then(panel(2),press("#dk-ai [data-ai-unpause]")), try:then(panel(0),press('[data-try-add="iv"]')), rosterfail:Object.assign(then(tab),{o:{fail:/trainer\/overview$/}}),
};
let bad=0;const lines=[];
async function open(o,w,theme,saved,typed){
 const c=await b.newContext({viewport:{width:w,height:w<500?(w<350?640:844):w>1500?1080:900},colorScheme:theme,timezoneId:"Pacific/Auckland",locale:"en-US",serviceWorkers:"block",reducedMotion:"reduce",hasTouch:w<500,isMobile:w<500});
 const p=await c.newPage(),E=[],req=[];p.setDefaultTimeout(8000);let free,failed=0,wrote=false;p.req=req;const gate=new Promise(r=>free=r);p.free=free;
 await p.clock.setFixedTime(NOW);
 p.on("pageerror",e=>E.push(e.message));p.on("dialog",d=>{req.push("DIALOG "+d.type()+" "+d.message().replace(/\n/g," / "));d.type()==="prompt"?d.accept(typed):d.accept()});p.on("console",m=>{if(m.type()==="error"&&!/Failed to load resource|ERR_/.test(m.text()))E.push("console: "+m.text())});
 const live={people:(o.people||class12)(),keys:{[hx(0)]:"on",[hx(1)]:"on",[hx(4)]:"ended"},extra:0},owner=o.owner!==false,mine=o.mine||["C-A","C-B"],who=id=>live.people.find(l=>l.id===id);
 const kinds=()=>[{kind:"iv",used:2,allowed:3+live.extra,extra:live.extra,left:1+live.extra,canAdd:true},{kind:"sd",used:1,allowed:3,extra:0,left:2,canAdd:true}];
 const does={[LIMIT]:d=>{who(d.id).limit=d.usd??1;return d.usd==null?{}:{limit:d.usd}},[UN]:d=>{who(d.id).paused=null;return{}},[END]:d=>{live.keys[d.id]="ended";return{active:false}},[TRY]:()=>{live.extra++;return{kinds:kinds()}}};
 const fix=(d,p0,q)=>{const co=(/cohort=([^&]+)/.exec(q)||[])[1],id=(/id=([^&]+)/.exec(q)||[])[1];
  if(p0==="/trainer/cohorts")d.cohorts=[{slug:"C-A",label:"Cohort A",start:"2026-12-07",holidays:["2026-12-25"]},{slug:"C-B",label:"Cohort B",start:"2027-01-04",holidays:[]}].filter(c=>mine.includes(c.slug));
  if(p0==="/auth/list")d.you={id:owner?ME:TWO,owner,cohorts:mine};
  if(p0==="/trainer/overview"){const ls=live.people.map((l,i)=>({...BASE[i%12],id:l.id,name:l.name,cohort:l.cohort}));d.learners=ls.filter(l=>!co||l.cohort===co);d.counts={"C-A":ls.length,"C-B":1}}
  if(p0==="/trainer/burn")return{ok:true,metered:!o.off,cohort:co||"__all",site:owner&&!o.off?d.site:null,learners:o.off?[]:live.people.filter(l=>!co||l.cohort===co),me:d.me,events:[]};
  if(p0==="/trainer/gateway"){const k=live.keys[id];return{ok:true,active:k==="on",expiresAt:k==="on"?at(24):"",endedByTrainer:k==="ended"}}
  if(p0==="/trainer/attempts")return{ok:true,date:"2026-12-23",kinds:kinds()};
  if(p0==="/trainer/learner/progress"){const l=who(id);if(l)d.ai={metered:true,today:l.today,limit:l.limit,paused:l.paused,trend:l.trend}}
  return d};
 await c.route("**/*",async r=>{const q=r.request(),u=new URL(q.url()),at0=u.pathname;if(u.href.startsWith(base))return r.continue();if(!u.host.endsWith("workers.dev"))return r.abort();
  const cors={"access-control-allow-origin":"*","access-control-allow-headers":"*","access-control-allow-methods":"*"};if(q.method()==="OPTIONS")return r.fulfill({status:204,headers:cors});
  req.push(q.method()+" "+at0+u.search+(q.postData()?" "+q.postData():""));const reply=(st,d)=>r.fulfill({status:st,headers:cors,contentType:"application/json",body:JSON.stringify(d)}).catch(()=>{}),body=q.method()==="POST"&&does[at0]?JSON.parse(q.postData()):null;
  if(body)wrote=true;
  if(o.hold?.test(at0)||o.slowb&&/burn$/.test(at0)&&/C-B/.test(u.search))await gate;
  if(o.fail?.test(at0)||o.failonce?.test(at0)&&!failed++||o.stale&&wrote&&BURN.test(at0)&&!failed++||wrote&&!body&&(o.cut?.test(at0)||o.cutonce?.test(at0)&&!failed++)||p.down?.test(at0))return reply(500,{ok:false,error:"stub_error"});
  if(o.lost===at0&&body){does[at0](body);return r.abort()}if(body&&o.drop===at0)return r.abort();const own=o.ans?.(at0,q.method());if(own)return reply(...own);
  if(body&&o.bare===at0){if(at0===LIMIT)does[at0](body);return reply(200,{ok:true})}if(body)return reply(200,{ok:true,...does[at0](body)});
  const[st,d]=answer(at0+u.search,q.method(),"full");return reply(st,q.method()==="GET"?fix(structuredClone(d),at0,u.search):d)});
 await p.goto(base+"assets/favicon.svg");
 await p.evaluate(([id,saved])=>{localStorage.setItem("fde_identity",JSON.stringify({id,code:"SYNTHETIC",name:"Trainer One",role:"trainer",token:"t"}));localStorage.setItem("fde_session","synthetic-token");for(const k in saved||{})localStorage.setItem(k,saved[k])},[owner?ME:TWO,saved]);
 await p.goto(base+"next/trainer.html");await p.waitForTimeout(1100);
 return{c,p,E,req,free}}
if(process.env.STORE||process.env.CALLS){
 const old={"fde-desk:kept":"kept","uprog_x":"{\"w01d1\":1}","fde-theme":"dark"};
 for(const w of [1440,390])for(const [n,f] of Object.entries(FLOW)){if(!chosen(only,n))continue;const{c,p,req}=await open(f.o||{},w,"light",process.env.STORE?old:null,f.typed);let e="";const k=req.length;await f(p).catch(x=>e=" FLOW FAILED "+x.message.split("\n")[0]);await p.waitForTimeout(500);
  if(process.env.STORE)console.log(w+" "+n+e+"\n  "+await p.evaluate(()=>["localStorage","sessionStorage"].map(k=>k+" "+Object.keys(window[k]).sort().filter(x=>!/identity|session$/.test(x)).map(x=>x+"="+window[k][x]).join(" ; ")).join("\n  ")));
  else{const r=req.slice(k),write=x=>/^(POST|DIALOG)/.test(x);console.log(w+" "+n+e+"\n  start "+req.slice(0,k).sort().join(" | ")+"\n  writes "+r.filter(x=>/^POST/.test(x)).join(" | ")+"\n  boxes "+r.filter(x=>/^DIALOG/.test(x)).join(" | ")+"\n  reads  "+r.filter(x=>!write(x)).sort().join(" | "))}
  await c.close()}
 await b.close();s.close();process.exit(0)}
async function one1([name,o],[w,theme]){
 const{c,p,E,req,free}=await open(o,w,theme),why=[];
 await o.act(p).catch(e=>why.push("could not act: "+e.message.split("\n")[0]));
 await p.waitForTimeout(250);if(name!=="tip")await p.mouse.move(0,0);
 const r=await p.evaluate(probe);await p.screenshot({path:path.join(out,[name,w,theme].join("-")+".png"),fullPage:!await p.locator("dialog[open],.us-ask").count()});
 if(o.hold||o.after){if(!o.slowb)free();await p.waitForTimeout(600);if(o.after)await o.after(p).catch(e=>why.push("after: "+e.message.split("\n")[0]))}
 if(r.ends.length)why.push("chart "+r.ends.slice(0,5).join("; "));if(r.side>0)why.push("sideways "+r.side);if(r.wide>0)why.push("the pop-up is "+r.wide+" too wide");if(r.over.length)why.push("overlap "+r.over.slice(0,4).join("; "));if(r.cut.length)why.push("cut "+r.cut.slice(0,4).join("; "));if(r.cols.length)why.push(r.cols.slice(0,4).join("; "));
 if(r.mute.length)why.push("status line taken off the page "+r.mute.join());if(r.blank.length)why.push("no name "+r.blank.join());if(r.nolabel.length)why.push("no label "+r.nolabel.join());
 if(r.gradient.length)why.push("gradient "+r.gradient.join());if(r.small.length)why.push("small "+r.small.slice(0,5).join("; "));if(r.low.length)why.push("contrast "+r.low.slice(0,5).join("; "));if(r.solid.length>1)why.push("solid "+r.solid.join());if(r.ids.length)why.push("same id twice "+r.ids.join());
 const boxes=req.filter(x=>/^DIALOG/.test(x));if(boxes.length)why.push("browser box "+boxes.join());
 if(E.length)why.push("page errors "+E.join("; "));
 if(why.length)bad++;lines.push((why.length?"FAIL ":"ok   ")+[name,w,theme].join(" ")+(why.length?" | "+why.join(" | "):""));await c.close()}
const q=[];for(const e of Object.entries(S))for(const z of V){const n=[e[0],...z].join("-");if(chosen(only,n))q.push([e,z])}
const n=q.length,t0=Date.now();await Promise.all(Array.from({length:+process.env.JOBS||5},async()=>{while(q.length){const j=q.shift();await one1(...j).catch(e=>{bad++;lines.push("FAIL "+j[0][0]+" "+j[1]+" "+e.message.split("\n")[0])})}}));
console.log(lines.sort().join("\n"));console.log("failed",bad,"of",n,"in",Math.round((Date.now()-t0)/1000)+"s");await b.close();s.close();process.exit(bad?1:0);
