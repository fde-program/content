// News when a script never arrives, or JavaScript is off: the page must say so, not stay blank.
import http from "http";import fs from "fs";import path from "path";
import {chromium} from "playwright";
const root=path.resolve(process.env.ROOT||path.join(import.meta.dirname,"../../..")),out=process.env.OUT;
const T={html:"text/html",js:"text/javascript",css:"text/css",svg:"image/svg+xml",json:"application/json"};
const s=http.createServer((q,r)=>{const f=path.join(root,decodeURIComponent(q.url.split("?")[0]));if(!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end()}r.writeHead(200,{"content-type":T[f.split(".").pop()]||"application/octet-stream"});r.end(fs.readFileSync(f))});
await new Promise(k=>s.listen(0,"127.0.0.1",k));const o="http://127.0.0.1:"+s.address().port,b=await chromium.launch({executablePath:process.env.CHROME_PATH});let bad=0,n=0;
for(const page of ["news.html","news-story.html#2026-w49-dev-01"])for(const mode of ["rules","pics","reduced","nojs","fine"]){
  const c=await b.newContext({javaScriptEnabled:mode!=="nojs",reducedMotion:mode==="reduced"?"reduce":"no-preference",viewport:{width:1280,height:800}}),p=await c.newPage();
  await p.route("**/*",r=>{const u=r.request().url();if(!u.startsWith(o))return r.abort();if(u.includes({rules:"news-rules.js",pics:"news-pics.js",reduced:"news-rules.js"}[mode]||"#"))return r.abort();r.continue()});
  await p.goto(o+"/next/"+page);const late=p.locator(".nw-late"),want=["rules","pics","reduced"].includes(mode);let ok;
  if(want)ok=await late.waitFor({state:"visible",timeout:8000}).then(()=>true,()=>false);
  else{await p.waitForTimeout(3500);ok=!(await late.count())||!(await late.isVisible());if(mode==="nojs")ok=ok&&/JavaScript/.test(await p.locator("main").innerText())}
  if(want&&mode!=="pics")await p.screenshot({path:path.join(out,"late-"+page.split(".")[0]+"-"+mode+".png")});
  n++;if(!ok)bad++;console.log(ok?"ok  ":"FAIL",page,mode);await c.close()}
await b.close();s.close();console.log("failed "+bad+" of "+n);process.exitCode=bad?1:0;
