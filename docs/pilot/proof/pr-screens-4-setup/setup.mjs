// Configure cohort, New cohort and Edit cohorts in every state, service stubbed in the browser. Nothing leaves this machine.
//   . .audit-release/screens/env.sh; OUT=<new folder> node .audit-release/screens/r19/setup.mjs [filter]
//   ROOT=<dir> CALLS=1: print the requests and confirm words of each flow. STORE=1: print what the page saved after each flow.
//   Run both on the page before the change and on this one, and compare. Flows know the old pop-up and the new one.
import http from "http";import fs from "fs";import path from "path";
import {answer,learners as BASE,browser as b} from "../desk-fixtures.mjs";
const here=import.meta.dirname,root=path.resolve(process.env.ROOT||path.join(here,"../../..")),out=path.join(here,process.env.OUT||"setup"),only=process.argv[2]||"";fs.mkdirSync(out,{recursive:true});
const T={html:"text/html",js:"text/javascript",css:"text/css",svg:"image/svg+xml",json:"application/json",mjs:"text/javascript"};
const s=http.createServer((q,r)=>{const f=path.join(root,decodeURIComponent(q.url.split("?")[0]));if(!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end()}r.writeHead(200,{"content-type":T[f.split(".").pop()]||"application/octet-stream"});r.end(fs.readFileSync(f))}).listen(0,"127.0.0.1");
await new Promise(r=>s.on("listening",r));
const base="http://127.0.0.1:"+s.address().port+"/",ME="28".repeat(16),hx=i=>(i+1).toString(16).padStart(2,"0").repeat(16);
const NAMES=["Avery Example","Jordan Sample","Casey Demo","Riley Test","Morgan Mock","Taylor Trial","Alex Placeholder","Sam Fixture","Drew Specimen","Jamie Dummy","Robin Stub","Quinn Pattern"];
const named=BASE.map((l,i)=>({...l,name:NAMES[i],...(i===0?{dayPct:{w03d4:20},daysOpened:["w03d4"],furthestOpened:14,privacyAck:{at:"2026-12-08T15:00:00Z"}}:{}),...(i===11?{role:"practice"}:{})}));
const A=0,B=1,G=6,J=9,HID=10,P=11;
const click=q=>async p=>{await p.locator(q).locator("visible=true").first().click();await p.waitForTimeout(250)},then=(...f)=>async p=>{for(const x of f)await x(p)},say=(ok,w)=>{if(!ok)throw new Error(w)};
const text=(q,re)=>async p=>{await p.waitForFunction(([q,x])=>new RegExp(x).test(document.querySelector(q)?.innerText||""),[q,re.source],{timeout:4000}).catch(()=>{throw new Error(q+" never says "+re)})};
const not=(q,re)=>async p=>{const t=await p.locator(q).innerText();say(!re.test(t),q+" says "+re+": "+t.slice(0,120))};
const D=x=>'#dk-sched-dlg [data-d="'+x+'"]',day=x=>click(D(x)),kind=k=>click('#dk-sched-dlg [data-t="'+k+'"]'),month=m=>click('#dk-sched-dlg [data-m="'+m+'"]'),fill=(q,v)=>async p=>{await p.fill(q,v);await p.waitForTimeout(150)},key=k=>async p=>{await p.keyboard.press(k);await p.waitForTimeout(100)};
const save=click('#dk-s-form [type="submit"]'),conf=click("#dk-sched"),logins=async p=>{await p.click("#tab-logins");await p.waitForTimeout(300)},list=then(logins,click('[data-lg-open="lg-cohorts"]')),fresh=then(list,click("#c-new"));
const focused=(q,w)=>async p=>say(await p.evaluate(q=>!!document.activeElement?.matches(q),q),"focus is not on "+w+" but on "+await p.evaluate(()=>document.activeElement.outerHTML.slice(0,120)));
const picked=n=>async p=>{const k=await p.locator('#dk-sched-dlg td[aria-selected="true"]').count();say(k===n,k+" days picked, not "+n)};
const drag=(a,z)=>async p=>{const f=await p.locator(D(a)).boundingBox(),t=await p.locator(D(z)).boundingBox();await p.mouse.move(f.x+9,f.y+30);await p.mouse.down();await p.mouse.move(t.x+9,t.y+30,{steps:8});await p.mouse.up();await p.waitForTimeout(200)};
const NEW={num:fill("#dk-num","1234"),start:fill("#dk-start","2027-01-04")},LINE="#dk-s-line",ERR="#dk-s-err";
const POST=path=>new RegExp(path+"$"),SCH=/cohort\/schedule$/,ADD=/cohort\/add$/,refuse=(path,st,d)=>(u,m)=>path.test(u)&&m==="POST"?[st,{ok:false,...d}]:null;
const LONG="The Very Long Cohort Name That A Trainer Typed In Full For The Winter Intake 2027";
const none=async p=>{await p.check("#dk-none");await p.waitForTimeout(100)},ready=then(NEW.num,NEW.start,none),X='#dk-sched-dlg [aria-label="Close"]',CANCEL="#dk-sched-dlg .dk-cf-f [data-x]",gone=q=>async p=>say(!await p.locator(q).locator("visible=true").count(),q+" still shows"),shows=q=>async p=>say(await p.locator(q).locator("visible=true").count(),q+" doesn't show"),holds=(q,v)=>async p=>{const h=await p.inputValue(q);say(h===v,q+" holds "+h+", not "+v)};
const posts=(...want)=>async p=>{const got=p.req.filter(x=>/^POST .*cohort/.test(x)).map(x=>/add /.test(x)?"add":"dates");say(got.join()===want.join(),"sent "+got.join()+", not "+want.join())},alike=async p=>{const g=p.req.filter(x=>/^POST .*schedule/.test(x));say(g.length===2&&g[0]===g[1],"the second save differs: "+g.join(" | "))},drop2=click("[data-drop]"),isup=(id,w)=>async p=>{const u=await p.evaluate(()=>[...document.querySelectorAll("dialog[open]")].map(d=>d.id).join());say(u===id,w+": "+u)};
const CHANGED=then(fill("#dk-zoom","https://example.zoom.us/j/2"),day("2026-12-30"),kind("off")),lost=then(fresh,ready,save,text(ERR,/may have been added/)),leave=then(click(X),focused("[data-keep]","Keep editing"),drop2);
const seen=q=>async p=>{const r=await p.evaluate(q=>{const a=document.querySelector(q).getBoundingClientRect(),f=document.querySelector(".dk-cf-f").getBoundingClientRect();return[a.top,a.bottom,f.top].map(Math.round)},q);say(r[0]>=0&&r[1]<=r[2],q+" is out of sight: "+r)};
const twenty=Array.from({length:20},(_,i)=>({slug:"C-"+String(i+10),label:i===3?LONG:"Cohort "+(i+10),start:i%3?"2026-"+String(1+i%12).padStart(2,"0")+"-05":"",holidays:[],zoom:i%2?"https://example.zoom.us/j/1":""}));
const S={
 config:{act:then(conf,text(LINE,/last class day stays/i),focused("#dk-s-h","the title"))}, pick:{act:then(conf,month("2027-01"),day("2027-01-18"),async p=>{await p.locator(D("2027-01-20")).click({modifiers:["Shift"]});await p.waitForTimeout(200)},picked(3))},
 off:{act:then(conf,day("2026-12-30"),kind("off"),text(LINE,/moves from Tue, Feb 16 to Wed, Feb 17|moves from/),text(".dk-cf-r",/one class day later/))}, dueoff:{act:then(conf,month("2027-01"),day("2027-01-22"),kind("off"),text(".dk-cf-r",/still due that day at noon/))},
 passed:{act:then(conf,day("2026-12-09"),text(".dk-cf-r",/has passed/),async p=>say(await p.locator('[data-t="off"]').isDisabled(),"a passed day can change"))},
 typed:{act:then(conf,fill("#dk-type","Jan 18, Feb 2 to Feb 4, Jan 40"),click("[data-pick]"),text("#dk-type-x",/Couldn’t use Jan 40/),text(".dk-cf-now",/4 days picked/),seen("#dk-type-x"))},
 several:{act:then(conf,month("2027-01"),click("[data-several]"),day("2027-01-05"),day("2027-01-12"),day("2027-01-14"),picked(3))}, mixed:{act:then(conf,month("2027-01"),click("[data-several]"),day("2027-01-01"),day("2027-01-05"),text(".dk-cf-r",/Some of these are days off/))},
 drag:{wide:true,act:then(conf,month("2027-01"),drag("2027-01-11","2027-01-14"),picked(4))}, keys:{act:then(conf,month("2027-01"),day("2027-01-06"),key("ArrowRight"),key("Shift+ArrowDown"),picked(6),focused(D("2027-01-14"),"Jan 14"))},
 feb:{act:then(conf,month("2027-02"))}, leftover:{cohorts:[{hols:["2026-11-26","2026-12-25","2027-01-01","2027-05-31"]}],act:then(conf,text("#dk-left",/May 31/))},
 startmoves:{act:then(conf,fill("#dk-start","2026-12-14"),text(LINE,/moves its lessons and pull request dates/))}, badzoom:{act:then(conf,fill("#dk-zoom","example.com/x"),save,text("#dk-zoom-x",/Paste the class link/),focused("#dk-zoom","the Zoom link"))},
 nodates:{cohorts:[{start:"",hols:[]}],act:then(conf,text(".dk-cf-first",/Pick the first class day first/))}, weekend:{cohorts:[{start:"2027-01-02",hols:["2027-01-04"]}],act:then(conf,text("#dk-start-h",/class starts Tue, Jan 5/))},
 ended:{cohorts:[{start:"2026-03-02",hols:["2026-04-03"]}],act:then(conf,async p=>say(await p.locator('[data-t="off"]').isDisabled(),"an ended cohort can change"))}, long:{cohorts:[{label:LONG}],act:conf},
 failsave:{ans:refuse(SCH,409,{error:"stub_error"}),act:then(conf,save,text(ERR,/Nothing changed/))}, servererror:{ans:refuse(SCH,502,{error:"stub_error"}),act:then(conf,save,text(ERR,/couldn’t be confirmed/),not(ERR,/Nothing changed/))}, refused:{ans:refuse(SCH,403,{error:"forbidden"}),act:then(conf,save,text(ERR,/only change cohorts you train/))}, zoomrefused:{ans:refuse(SCH,400,{error:"bad_zoom"}),act:then(conf,save,text(ERR,/wasn't accepted/))},
 dropped:{drop:SCH,act:then(conf,save,text(ERR,/couldn’t be confirmed/))}, saving:{hold:SCH,act:then(conf,save,text(ERR,/Saving/),key("Escape"),key("Escape"),async p=>say(await p.locator("#dk-sched-dlg[open]").count(),"two Escapes closed it while saving")),after:async p=>say(!await p.locator("#dk-sched-dlg[open]").count(),"it did not close")},
 ask:{act:then(conf,day("2026-12-30"),kind("off"),key("Escape"),focused("[data-keep]","Keep editing"))},
 newcohort:{act:then(fresh,text(LINE,/cohort number, first class day and days off/),focused("#dk-num","the number"))}, newmiss:{act:then(fresh,NEW.num,NEW.start,save,text("#dk-off-x",/Mark at least one day/),focused("#dk-none","No days off"))}, newempty:{act:then(fresh,save,focused("#dk-num","the number"))},
 newready:{act:then(fresh,NEW.num,NEW.start,async p=>{await p.check("#dk-none")},text(LINE,/will be/))}, newtaken:{act:then(fresh,fill("#dk-num","A"),save,text("#dk-num-x",/already here/))},
 newrefused:{ans:refuse(ADD,400,{error:"bad_cohort"}),act:then(fresh,NEW.num,NEW.start,async p=>{await p.check("#dk-none")},save,text(ERR,/bad_cohort.*Nothing changed/))}, newhalf:{ans:refuse(SCH,409,{error:"stub_error"}),act:then(fresh,NEW.num,NEW.start,async p=>{await p.check("#dk-none")},save,text(ERR,/was added, but its dates were not saved/))},
 newdropped:{drop:ADD,act:then(fresh,NEW.num,NEW.start,async p=>{await p.check("#dk-none")},save,text(ERR,/may have been added/),save,text(ERR,/isn’t in the list yet/))},
 newretype:{droponce:ADD,act:then(lost,fill("#dk-num","12345"),fill("#dk-num","1234"),save,text(ERR,/isn’t in the list yet/),shows("[data-again]"),posts("add"))},
 newlost:{droponce:ADD,act:then(lost,leave,text("#c-msg",/Adding Cohort 1234 couldn’t be confirmed/),posts("add"))}, newfound:{droponce:ADD,landed:true,act:then(lost,leave,click("#c-new"),ready,save,text("#c-msg",/^Cohort 1234 saved\.$/),posts("add","dates"))},
 newagain:{droponce:ADD,act:then(lost,leave,click("#c-new"),ready,gone("[data-again]"),save,click("[data-again]"),text("#c-msg",/saved/),posts("add","add","dates"))},
 pluslost:{droponce:ADD,act:then(logins,click('[data-lg-open="lg-add"]'),fill("#f-name","Avery Example"),click('[data-newco="f"]'),ready,save,text(ERR,/may have been added/),leave,text("#f-err",/Adding Cohort 1234 couldn’t be confirmed/),focused('[data-newco="f"]',"the +"),holds("#f-name","Avery Example"))},
 resend:{droponce:SCH,act:then(conf,CHANGED,save,text(ERR,/couldn’t be confirmed/),click(X),focused("#dk-sched","Configure cohort"),conf,text(ERR,/What was sent is filled in here/),holds("#dk-zoom","https://example.zoom.us/j/2"),text('[data-st="dates"]',/3 marked/))},
 resent:{droponce:SCH,act:then(list,click('[data-cohort-cfg="C-A"]'),CHANGED,save,click(X),isup("lg-cohorts","closing asked, though nothing would be lost"),click('[data-cohort-cfg="C-A"]'),save,text("#c-msg",/Cohort A saved/),alike)},
 newresend:{droponce:SCH,act:then(fresh,ready,fill("#dk-zoom","https://example.zoom.us/j/2"),save,text(ERR,/dates couldn’t be confirmed/),click(X),text("#c-msg",/dates aren’t confirmed/),click('[data-cohort-cfg="C-C"]'),holds("#dk-start","2027-01-04"),holds("#dk-zoom","https://example.zoom.us/j/2"),text(ERR,/What was sent is filled in here/))},
 typedsave:{act:then(conf,fill("#dk-type","Jan 18, Feb 2 to Feb 4"),save,text("#dk-type-x",/^Choose Class day or No class for Jan 18, Feb 2 to Feb 4, then save/),picked(1),focused('[data-t="off"]',"No class"),seen("#dk-type-x"),seen('[data-t="off"]'),posts())}, typedbad:{act:then(conf,fill("#dk-type","Jan 18, Jan 40"),save,text("#dk-type-x",/Couldn’t use Jan 40.*Or clear the box/),focused("#dk-type","the box"),seen("#dk-type-x"),posts())},
 typeddone:{act:then(list,click('[data-cohort-cfg="C-A"]'),fill("#dk-type","Jan 18"),save,kind("off"),save,text("#c-msg",/Cohort A saved/),async p=>say(/2027-01-18/.test(p.req.filter(x=>/schedule/.test(x)).join()),"Jan 18 was not sent"))},
 savingasked:{hold:ADD,act:then(fresh,ready,key("Escape"),focused("[data-keep]","Keep editing"),async p=>{await p.focus("#dk-zoom")},key("Enter"),text(ERR,/Saving/),gone(".dk-cf-ask"),async p=>{for(const q of [X,CANCEL])await p.locator(q).click({force:true,timeout:2000}).catch(()=>{})},key("Escape"),key("Escape"),isup("dk-sched-dlg","it closed while saving"),gone(".dk-cf-ask")),after:isup("lg-cohorts","after the save")},
 askcross:{act:then(conf,fill("#dk-zoom","https://example.zoom.us/j/9"),click(X),focused("[data-keep]","Keep editing"),click("[data-keep]"),focused(X,"the cross"),fill("#dk-zoom","https://example.zoom.us/j/8"),key("Escape"),click("[data-keep]"),focused("#dk-zoom","the Zoom link"),click(CANCEL),shows(".dk-cf-ask"))},
 askdouble:{act:then(conf,fill("#dk-zoom","https://example.zoom.us/j/9"),async p=>{await p.locator(CANCEL).dblclick();await p.waitForTimeout(250)},isup("dk-sched-dlg","a double click closed it"),shows(".dk-cf-ask"))},
 askedit:{act:then(conf,fill("#dk-zoom","https://example.zoom.us/j/9"),key("Escape"),shows(".dk-cf-ask"),day("2026-12-30"),kind("off"),gone(".dk-cf-ask"),shows('#dk-s-form [type="submit"]'),key("Escape"),shows(".dk-cf-ask"),drop2,focused("#dk-sched","Configure cohort"),conf,text('[data-st="dates"]',/2 marked/))},
 severalkeys:{act:then(conf,month("2027-01"),click("[data-several]"),day("2027-01-05"),day("2027-01-07"),key("Shift+ArrowRight"),picked(3))}, newnone:{act:then(fresh,NEW.num,NEW.start,day("2027-01-18"),kind("off"),fill("#dk-start","2027-03-01"),text("#dk-left",/Jan 18/),none,gone("#dk-left"),async p=>{await p.uncheck("#dk-none")},shows("#dk-left"))},
 cohorts:{act:list}, cohortssaved:{act:then(list,click('[data-cohort-cfg="C-B"]'),text("#dk-s-sub",/Cohort B/),save,text("#c-msg",/Cohort B saved/),focused('[data-cohort-cfg="C-B"]',"Configure"))}, cohortsplain:{owner:false,act:then(list,async p=>{for(const q of ["#c-new","[data-cohort-rm]"])say(!await p.locator(q).locator("visible=true").count(),q+" shows for a trainer")},key("Escape"),click('[data-lg-open="lg-add"]'),async p=>say(!await p.locator('[data-newco="f"]').locator("visible=true").count(),"+ shows for a trainer"),key("Escape"),click('[data-lg-open="lg-cohorts"]'))}, cohortstwenty:{cohorts:twenty,act:list}, cohortsnone:{cohorts:[],act:list}, cohortsfail:{fail:/trainer\/cohorts$/,act:then(list,text("#c-list",/couldn’t be loaded/))},
 plus:{act:then(logins,click('[data-lg-open="lg-add"]'),fill("#f-name","Avery Example"),click('[data-newco="f"]'),NEW.num,NEW.start,async p=>{await p.check("#dk-none")},save,async p=>{await p.waitForTimeout(500);say(await p.inputValue("#f-cohort")==="C-C","the new cohort is not picked");say(await p.inputValue("#f-name")==="Avery Example","the name was lost")},focused("#f-cohort","the cohort select"))},
};
const V=[[1920,"light"],[1440,"light"],[1024,"light"],[768,"light"],[390,"light"],[320,"light"],[1440,"dark"],[1024,"dark"],[390,"dark"]];
const probe=()=>{
 const vis=e=>e.checkVisibility({visibilityProperty:true,opacityProperty:true})&&e.getClientRects().length&&!e.closest(".vh,[inert]"),dlg=document.querySelector("dialog[open]"),$$=(q,r=dlg)=>[...r.querySelectorAll(q)].filter(vis),box=e=>{const r=e.getBoundingClientRect();return{l:r.left,r:r.right,t:r.top,b:r.bottom,w:r.width,h:r.height}};
 if(!dlg)return{none:true};
 const seenBox=e=>{let r=box(e);for(let p=e.parentElement;p;p=p.parentElement){const c=getComputedStyle(p);if(/auto|scroll|hidden|clip/.test(c.overflowX+c.overflowY)){const q=box(p);r={l:Math.max(r.l,q.l),r:Math.min(r.r,q.r),t:Math.max(r.t,q.t),b:Math.min(r.b,q.b)}}}r.w=r.r-r.l;r.h=r.b-r.t;return r};
 const hit=(a,c)=>Math.min(a.r,c.r)-Math.max(a.l,c.l)>1&&Math.min(a.b,c.b)-Math.max(a.t,c.t)>1,over=[],name=e=>(e.id||e.className?.baseVal||e.className||e.tagName)+" "+e.textContent.trim().slice(0,24),review=e=>e.closest("#dk-final");
 const group=(n,l)=>l.forEach((e,i)=>l.slice(i+1).forEach(x=>{if(!e.contains(x)&&!x.contains(e)&&hit(seenBox(e),seenBox(x)))over.push(n+": "+name(e)+" / "+name(x))}));
 group("head",$$(".dk-cf-top>*,.dk-dlg-top>*"));group("entries",$$(".dk-cf-e"));group("frame",$$(".dk-cf-b>*,.dk-cf-cols>*,.dk-dlg-in>*"));$$(".dk-cf-e,.dk-cf-oh,.dk-cf-ms,.dk-cf-day,.dk-cf-f,.ce-list li,button[data-d]").forEach(c=>group("in "+name(c).slice(0,16),$$("button,label,input,h3,h4,p,b,.dk-cf-st,.dk-cf-w,.dk-cf-kd,.dk-cf-pr",c)));const days=$$("[data-d]");group("days",days);
 const cut=[];$$("*").forEach(e=>{if(!review(e)&&e.scrollWidth>e.clientWidth+1&&e.clientWidth&&getComputedStyle(e).textOverflow!=="ellipsis"&&/hidden|clip/.test(getComputedStyle(e).overflowX)&&e.tagName!=="INPUT")cut.push(name(e))});
 const all=$$("*").filter(e=>!review(e));
 const lum=c=>{const a=c.map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4});return .2126*a[0]+.7152*a[1]+.0722*a[2]},cv=document.createElement("canvas").getContext("2d",{willReadFrequently:true}),rgb=s=>{cv.clearRect(0,0,1,1);cv.fillStyle=s;cv.fillRect(0,0,1,1);const d=cv.getImageData(0,0,1,1).data;return[d[0],d[1],d[2],d[3]/255]};
 const bg=e=>{const st=[];for(let p=e;p;p=p.parentElement){const c=rgb(getComputedStyle(p).backgroundColor);if(c[3])st.push(c);if(c[3]===1)break}let o=[255,255,255];st.reverse().forEach(c=>o=o.map((v,i)=>v*(1-c[3])+c[i]*c[3]));return o};
 const low=[];all.forEach(e=>{if(e.closest("svg,[disabled],[aria-disabled=true]")||![...e.childNodes].some(n=>n.nodeType===3&&n.data.trim()))return;const q=bg(e),f=rgb(getComputedStyle(e).color),g=f.slice(0,3).map((v,i)=>v*f[3]+q[i]*(1-f[3])),a=lum(g),z=lum(q),c=(Math.max(a,z)+.05)/(Math.min(a,z)+.05);if(c<4.5)low.push(name(e)+" "+c.toFixed(2))});
 const small=$$("a,button,select,summary,textarea,input").filter(e=>!review(e)&&!e.matches("p a,input[type=radio],input[type=checkbox]")).map(e=>[e,box(e)]).filter(([e,r])=>r.h<43.5||r.w<(e.matches("[data-d]")&&innerWidth<350?41:43.5)).map(([e,r])=>name(e)+" "+Math.round(r.w)+"x"+Math.round(r.h));
 const cols=$$(".dk-cf,.dk-cf-b,.dk-cf-off,.dk-cf-cal,table,ul,ol").filter(e=>!review(e)&&e.scrollWidth>e.clientWidth+1).map(e=>name(e)+" scrolls sideways "+(e.scrollWidth-e.clientWidth));
 const d=box(dlg),foot=dlg.querySelector('#dk-s-form [type="submit"]');
 const mute=[...dlg.querySelectorAll("[role=status]")].filter(e=>!review(e)&&!e.closest("[hidden]")&&getComputedStyle(e).display==="none").map(e=>e.id||e.className);
 return{mute,slid:dlg.scrollTop,wide:dlg.scrollWidth-dlg.clientWidth,open:document.querySelectorAll("dialog[open]").length,stops:dlg.querySelectorAll('[data-d][tabindex="0"]').length,days:dlg.querySelectorAll("[data-d]").length,dayw:$$("[data-d]").reduce((m,e)=>Math.min(m,box(e).w),999),dayh:$$("[data-d]").reduce((m,e)=>Math.min(m,box(e).h),999),size:[d.l,d.t,d.w,d.h].map(Math.round).join(),side:Math.max(document.documentElement.scrollWidth-innerWidth,...all.map(e=>Math.round(seenBox(e).r-innerWidth))),over,cut,cols,low:[...new Set(low)],small:[...new Set(small)],solid:$$(".btn-primary,.btn.go").filter(e=>!review(e)).map(e=>e.textContent.trim()),
  gradient:all.filter(e=>!e.matches(".dk-dc")&&/gradient/.test(getComputedStyle(e).backgroundImage)).map(name),ids:[...dlg.querySelectorAll("[id]")].map(e=>e.id).filter((x,i,a)=>a.indexOf(x)!==i),foot:!foot||box(foot).b<=innerHeight&&box(foot).b<=d.b&&box(foot).t>=0}};
// Flows that work on the old page and the new one. Every write goes to the stub.
// A day off is one press on the old list, and a press plus "No class" on the calendar.
const off=x=>async p=>{if(!await p.locator('#dk-sched-dlg [data-t]').count())return day(x)(p);if(!await p.locator(D(x)).count())await month(x.slice(0,7))(p);const was=await p.locator(D(x)+'[data-k="off"]').count();await day(x)(p);await kind(was?"":"off")(p)};
const FLOW={
 open:conf, same:then(conf,save), start:then(conf,fill("#dk-start","2026-12-14"),async p=>p.locator("#dk-start").dispatchEvent("change"),save), dayoff:then(conf,off("2026-12-30"),save), twooff:then(conf,off("2026-12-30"),off("2027-01-05"),save), undo:then(conf,off("2027-01-01"),save),
 zoom:then(conf,fill("#dk-zoom","https://example.zoom.us/j/2"),save), zoomoff:then(conf,fill("#dk-zoom",""),save), badzoom:then(conf,fill("#dk-zoom","http://example.com"),save), cancel:then(conf,fill("#dk-zoom","https://example.zoom.us/j/2"),click("#dk-sched-dlg [data-x]")),
 cohorts:list, remove:then(list,click('[data-cohort-rm="C-B"]'),async p=>{await p.evaluate(()=>document.querySelectorAll(".lg-dlg[open]").forEach(d=>d.close()))}),
 add:then(list,async p=>{if(await p.locator("#c-num").count()){await p.fill("#c-num","1234");return click("#c-go")(p)}await click("#c-new")(p);await NEW.num(p);await NEW.start(p);await p.check("#dk-none");await save(p)}),
};
const daysize={};let bad=0;const lines=[],moved=[];
async function open(o,w,theme,saved){
 const c=await b.newContext({viewport:{width:w,height:w<500?(w<350?640:844):w>1500?1080:900},colorScheme:theme,timezoneId:"America/New_York",locale:"en-US",serviceWorkers:"block",hasTouch:w<500,isMobile:w<500}),p=await c.newPage(),E=[],req=[];p.setDefaultTimeout(8000);let free,failed=0,lostOnce=0;p.req=req;const gate=new Promise(r=>free=r);
 await p.clock.setFixedTime(new Date("2026-12-23T17:00:00Z"));
 p.on("pageerror",e=>E.push(e.message));p.on("dialog",d=>{req.push("DIALOG "+d.type()+" "+d.message());d.type()==="prompt"?d.accept("0.50"):o.no?d.dismiss():d.accept()});p.on("console",m=>{if(m.type()==="error"&&!/Failed to load resource|ERR_/.test(m.text()))E.push("console: "+m.text())});
 let ls=named;if(o.long)ls=ls.map((l,i)=>i===B?{...l,name:"Maximiliana Featherstonehaugh-Montgomery",weakConcepts:["Retries and idempotency keys","Token budgets for long documents","Error handling at the boundary"]}:l);if(o.calm)ls=ls.map((l,i)=>i===A?{...l,weeklyInterviewDone:true}:l);
 const slugs=["C-A","C-B"];
 const fix=(d,p0,q)=>{
  if(p0==="/trainer/cohorts")d.cohorts=o.cohorts&&(!o.cohorts.length||o.cohorts[0].slug)?o.cohorts:[{slug:"C-A",label:"Cohort A",start:"2026-12-07",holidays:["2026-12-25","2027-01-01"],zoom:"https://example.zoom.us/j/000"},{slug:"C-B",label:"Cohort B",start:"2027-01-11",holidays:[]}].map((c,i)=>{const x=o.cohorts?.[i];return x?{...c,...x,holidays:x.hols||c.holidays}:c}).concat(o.landed&&lostOnce?[{slug:"C-1234",label:"Cohort 1234"}]:[]);
  if(p0==="/auth/list"){d.you={id:ME,owner:o.owner!==false,cohorts:slugs};d.logins=d.logins.map(l=>({...l,name:(ls.find(x=>x.id===l.id)||l).name}))}
  if(p0==="/trainer/overview"){d.learners=/cohort=C-B/.test(q)?[]:ls;d.counts={"C-A":12,"C-B":0,UAT:2}}
  if(p0==="/trainer/hidden")d.hidden=[hx(HID)];
  if(p0==="/trainer/final-prs"){const w=+(/week=(\d)/.exec(q)||[])[1];d.learners.forEach((l,i)=>{if(l.final){l.final.number=w+3+(i===G?1:0);l.final.state=w===3&&!o.calm?"open":"merged";if(i===G&&w===2)l.final.state="open"}})}
  if(o.idle&&!o.dev&&p0==="/trainer/final-prs")d.learners[J].devPrs=0;
  if(o.meter&&p0==="/trainer/burn"){d.events=[];d.learners=o.meter==="norow"?d.learners.slice(1):d.learners.map((l,i)=>i===A?{...l,today:{...l.today,flags:{injection:2}}}:l)}
  if(o.idle&&p0==="/trainer/attempts")d.kinds=d.kinds.map(k=>({...k,used:0,left:k.allowed}));
  if(o.idle&&p0==="/trainer/burn")d.learners=d.learners.map((l,i)=>i===J?{...l,today:{usd:0,n:0,byFeature:{}},trend:[]}:l);
  if(p0==="/trainer/learner/progress"&&o.paused)d.ai.paused={reason:"limit",at:"2026-12-23T15:00:00Z"};
  if(p0==="/trainer/burn"&&o.paused)d.learners[0].paused={reason:"limit",at:"2026-12-23T15:00:00Z"};
  if(p0==="/trainer/leads/learner"){if(!q.includes(hx(G)))d.escalations=[];if(o.both)d.scopeChanges=[{change_id:hx(61),week:3,status:"open",summary:"Add a second intake channel",created_at:Date.parse("2026-12-22T15:00:00Z")}];if(o.long)d.scopeChanges.forEach(c=>c.summary="The client asked for a second intake channel by email and wants every claim number checked against the ledger before it is saved")}
  return d};
 await c.route("**/*",async r=>{const q=r.request(),u=new URL(q.url());if(u.href.startsWith(base))return r.continue();if(!u.host.endsWith("workers.dev"))return r.abort();
  const cors={"access-control-allow-origin":"*","access-control-allow-headers":"*","access-control-allow-methods":"*"};if(q.method()==="OPTIONS")return r.fulfill({status:204,headers:cors});
  req.push(q.method()+" "+u.pathname+u.search+(q.postData()?" "+q.postData():""));
  if(o.hold?.test(u.pathname)&&!/hidden|overview/.test(u.pathname))await gate;
  if(o.fail?.test(u.pathname)||o.failonce?.test(u.pathname)&&!failed++)return r.fulfill({status:500,headers:cors,contentType:"application/json",body:'{"ok":false,"error":"stub_error"}'}).catch(()=>{});
  if(o.drop?.test(u.pathname)||o.droponce?.test(u.pathname)&&!lostOnce++)return r.abort();const own=o.ans?.(u.pathname,q.method());if(own)return r.fulfill({status:own[0],headers:cors,contentType:"application/json",body:JSON.stringify(own[1])}).catch(()=>{});
  const[st,d]=answer(u.pathname+u.search,q.method(),"full");return r.fulfill({status:st,contentType:"application/json",headers:cors,body:JSON.stringify(q.method()==="GET"?fix(structuredClone(d),u.pathname,u.search):d)}).catch(()=>{})});
 await p.goto(base+"assets/favicon.svg");
 await p.evaluate(([id,saved])=>{localStorage.setItem("fde_identity",JSON.stringify({id,code:"SYNTHETIC",name:"Trainer One",role:"trainer",token:"t"}));localStorage.setItem("fde_session","synthetic-token");for(const k in saved||{})localStorage.setItem(k,saved[k])},[ME,saved]);
 await p.goto(base+"next/trainer.html"+(o.q||""));await p.waitForTimeout(1100);
 return{c,p,E,req,free}}
const optsOf=()=>({});
const flows=()=>[1440,390].flatMap(w=>Object.entries(FLOW).filter(([n])=>!only||new RegExp(only).test(n)).map(([n,f])=>[w,n,f]));
if(process.env.STORE||process.env.CALLS){
 const old={"fde-desk:kept":"kept","uprog_x":"{\"w01d1\":1}","fde-theme":"dark"};
 for(const [w,n,f] of flows()){const{c,p,req}=await open(optsOf(n),w,"light",process.env.STORE?old:null);let e="";const k=req.length;await f(p).catch(x=>e=" FLOW FAILED "+x.message.split("\n")[0]);await p.waitForTimeout(500);
  if(process.env.STORE)console.log(w+" "+n+e+"\n  "+await p.evaluate(()=>["localStorage","sessionStorage"].map(k=>k+" "+Object.keys(window[k]).sort().filter(x=>!/identity|session$/.test(x)).map(x=>x+"="+window[k][x]).join(" ; ")).join("\n  ")));
  else{const r=req.slice(k),write=x=>/^(POST|DIALOG)/.test(x);console.log(w+" "+n+e+"\n  start "+req.slice(0,k).sort().join(" | ")+"\n  writes "+r.filter(write).join(" | ")+"\n  reads  "+r.filter(x=>!write(x)).sort().join(" | "))}
  await c.close()}
 await b.close();s.close();process.exit(0)}
async function one([name,o],[w,theme]){
 const{c,p,E,free}=await open(o,w,theme),why=[];
 if(o.act)await o.act(p).catch(e=>why.push("could not act: "+e.message.split("\n")[0]));
 await p.waitForTimeout(300);const r=await p.evaluate(probe),f=[name,w,theme].join("-");
 await p.screenshot({path:path.join(out,f+".png")});
 if(r.none)why.push("no panel");else{
  if(o.hold){free();await p.waitForTimeout(900);if(o.after)await o.after(p).catch(e=>why.push("after: "+e.message.split("\n")[0]))}
  if(name==="config"){await p.keyboard.press("Escape");await p.waitForTimeout(250);if(!await p.evaluate(()=>document.activeElement?.id==="dk-sched"))why.push("focus did not come back")}
  if(r.days)daysize[w]=[Math.min(daysize[w]?.[0]??999,r.dayw),Math.min(daysize[w]?.[1]??999,r.dayh)];
  if(r.open!==1)why.push(r.open+" pop-ups open");if(r.days&&r.stops!==1)why.push(r.stops+" tab stops in the grid");
  if(r.side>0)why.push("sideways "+r.side);if(r.over.length)why.push("overlap "+r.over.slice(0,4).join("; "));if(r.cut.length)why.push("cut "+r.cut.slice(0,4).join("; "));if(r.cols.length)why.push(r.cols.slice(0,4).join("; "));
  if(r.mute.length)why.push("status line taken off the page "+r.mute.join());
  if(r.gradient.length)why.push("gradient "+r.gradient.join());if(r.small.length)why.push("small "+r.small.slice(0,5).join("; "));if(r.low.length)why.push("contrast "+r.low.slice(0,5).join("; "));if(r.solid.length>1)why.push("solid "+r.solid.join());if(r.ids.length)why.push("same id twice "+r.ids.join());if(r.slid&&/^(config|newcohort|nodates|ended|long|resend|newresend|cohorts.*)$/.test(name))why.push("it opened scrolled down by "+r.slid);if(r.wide>0&&!/^plus/.test(name))why.push("the pop-up is "+r.wide+" too wide");if(!r.foot)why.push("Save is out of reach")}
 if(E.length)why.push("page errors "+E.join("; "));
 if(why.length)bad++;lines.push((why.length?"FAIL ":"ok   ")+[name,w,theme].join(" ")+(why.length?" | "+why.join(" | "):""));await c.close()}
const q=[];for(const e of Object.entries(S))for(const z of V){const n=[e[0],...z].join("-");if((!only||new RegExp(only).test(n))&&!(e[1].wide&&z[0]<500))q.push([e,z])}
const n=q.length,t0=Date.now();await Promise.all(Array.from({length:+process.env.JOBS||5},async()=>{while(q.length){const j=q.shift();await one(...j).catch(e=>{bad++;lines.push("FAIL "+j[0][0]+" "+j[1]+" "+e.message.split("\n")[0])})}}));
console.log(lines.sort().join("\n"));if(moved.length)console.log("headings that moved more than 40px once loaded:\n"+moved.sort().join("\n"));console.log("smallest day target by width",JSON.stringify(daysize));console.log("failed",bad,"of",n,"in",Math.round((Date.now()-t0)/1000)+"s");await b.close();s.close();process.exit(bad?1:0);
