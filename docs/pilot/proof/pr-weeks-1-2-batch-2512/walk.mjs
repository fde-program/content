import {open,end} from "./lib.mjs";let n=0,bad=0;const ok=(t,c,x="")=>{n++;if(!c)bad++;console.log((c?"ok   ":"FAIL ")+t+(c?"":" "+JSON.stringify(x)))};
const file=p=>p.evaluate(()=>location.pathname.split("/").pop()),ls=(p,k)=>p.evaluate(k=>localStorage.getItem(k),k),T=(p,q)=>p.evaluate(q=>document.querySelector(q)?.innerText||"",q);
const TAG={openAll:false};
{const x=await open("index.html",TAG),{p}=x;const t=await T(p,"body");
 ok("2512 curriculum names its own Week 1",/What the model can see, and who’s asking/.test(t));
 const L=await p.evaluate(()=>[...document.querySelectorAll("a[href]")].map(a=>a.getAttribute("href")).filter(h=>/w0\dd\d/.test(h)));ok("every open lesson link goes to its own pages",L.length>=5&&L.every(h=>/w01d\dv2/.test(h)),L);ok("Week 2 is still locked for them",!L.some(h=>/w02/.test(h)));ok("no page errors",!x.E.length,x.E);await x.c.close()}
{const x=await open("w01d1.html",TAG),{p}=x;ok("an old link to Day 1 goes to the 2512 page",await file(p)==="w01d1v2.html",await file(p));
 const post=x.req.filter(r=>r.includes("/me/day-part"));ok("reading is sent under the day's own id with this page's own counts",post.length&&/"day":"w01d1","chapters":\{"total":5,.*"checks":\{"total":5,/.test(post.at(-1)),post);
 await p.reload();await p.waitForTimeout(1500);ok("it stays there after a reload",await file(p)==="w01d1v2.html");await x.c.close()}
{const x=await open("w02d1.html",TAG);ok("Week 2 says it isn't open yet",/opens soon|isn.t open|not open/i.test(await T(x.p,"body")),(await T(x.p,"main")).slice(0,200));await x.c.close()}
const old={"fde-d:v1":JSON.stringify({days:{w01d1:"done"},lesson:{w01d1:{pct:100,step:"finish",reached:["a","b"],checks:{c1:{done:true}}}}}),fde_progress_SYNTHETIC:JSON.stringify({w01d1:"done"})};
{const x=await open("w01d1v2.html",{cohort:"2480",openAll:false,seed:old}),{p}=x;ok("a 2480 learner who opens a 2512 page is sent back to their own",await file(p)==="w01d1.html",await file(p));
 const s=JSON.parse(await ls(p,"fde-d:v1")).lesson.w01d1;ok("their saved Day 1 is untouched",s.checks.c1.done===true&&s.reached.length>=2,s);{const y=await open("w01d1.html",{cohort:"2480",openAll:false,seed:old});ok("what is saved is exactly what today's page alone would save",await ls(p,"fde_progress_SYNTHETIC")===await ls(y.p,"fde_progress_SYNTHETIC")&&await ls(p,"fde-d:v1")===await ls(y.p,"fde-d:v1"));await y.c.close()}ok("nothing is sent with the other page's checks",!x.req.some(r=>r.includes("/me/day-part")&&/"checks":\{"total":5/.test(r)),x.req.filter(r=>r.includes("day-part")));await x.c.close()}
{const x=await open("w01d1v2.html",{who:false,openAll:false});ok("a signed-out visitor is sent to today's page",await file(x.p)==="w01d1.html",await file(x.p));await x.c.close()}
{const x=await open("w01d1v2.html",{role:"trainer",openAll:false});ok("a trainer can read the 2512 page",await file(x.p)==="w01d1v2.html");ok("and sees a link to each version",/For batch 2512/.test(await T(x.p,"#batch-versions")));await x.c.close()}
{const x=await open("client-lead.html",TAG);const t=await T(x.p,"body");ok("the client page opens for 2512 with no error",t.length>500&&!x.E.length,x.E);await x.c.close()}
console.log(`\n${n} checks, ${bad} failed`);await end();process.exit(bad?1:0);
