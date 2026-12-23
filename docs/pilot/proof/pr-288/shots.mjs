// Serve the old pages on 8981 and the new ones on 8982 and set CHROME_PATH. The service is stubbed.
import pw from "playwright";
const sides=(process.argv[2]||"before,after").split(","),b=await pw.chromium.launch({executablePath:process.env.CHROME_PATH});
const jobs=[];for(const d of sides)for(const pg of ["ai-interview","coding-prep","survey","persona-communications","client-lead"])for(const w of [390,1440])for(const t of ["light","dark"])jobs.push([d,pg,w,t]);
await Promise.all([0,1,2,3].map(async()=>{let j;while(j=jobs.shift()){const [d,pg,w,t]=j,base=`http://127.0.0.1:${d==="before"?8981:8982}/`;const x=await b.newContext({viewport:{width:w,height:900},colorScheme:t,reducedMotion:"reduce",serviceWorkers:"block"});
await x.route(u=>!u.href.startsWith(base),r=>r.request().url().includes("workers.dev")?r.fulfill({status:200,contentType:"application/json",headers:{"access-control-allow-origin":"*"},body:'{"ok":true}'}):r.abort());
const p=await x.newPage();await p.goto(base+"assets/favicon.svg");await p.evaluate(()=>localStorage.setItem("fde_identity",JSON.stringify({code:"SYNTHETIC",name:"Synthetic learner",role:"learner",token:"t"})));
await p.goto(base+"next/"+pg+".html");await p.waitForTimeout(900);await p.keyboard.press("Escape");await p.screenshot({path:`${d}/${pg}-${w}-${t}.png`});await p.screenshot({path:`${d}/${pg}-full-${w}-${t}.png`,fullPage:true});await x.close()}}));await b.close();
