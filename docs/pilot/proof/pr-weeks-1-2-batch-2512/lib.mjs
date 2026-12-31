import {files} from "./serve.mjs";import http from "http";import fs from "fs";import {chromium} from "playwright";
export const root=process.env.ROOT;const T={html:"text/html",js:"text/javascript",css:"text/css",svg:"image/svg+xml",json:"application/json",mjs:"text/javascript",woff2:"font/woff2",png:"image/png",jpg:"image/jpeg",webp:"image/webp"};
const s=http.createServer(files(root,T)).listen(0,"127.0.0.1");await new Promise(r=>s.on("listening",r));
export const base="http://127.0.0.1:"+s.address().port+"/next/";
export const b=await chromium.launch({executablePath:process.env.CHROME_PATH,args:["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
export const end=async()=>{await b.close();s.close()};
const tok="h."+Buffer.from(JSON.stringify({exp:4102444800,role:"learner"})).toString("base64url")+".s";
export async function open(page,{cohort="2512",w=1440,h=1000,theme="light",openAll=true,role="learner",who=true,seed}={}){
 const c=await b.newContext({viewport:{width:w,height:h},colorScheme:theme,timezoneId:"America/New_York",hasTouch:w<500,isMobile:w<500}),p=await c.newPage(),E=[],req=[];
 p.on("pageerror",e=>E.push(e.message));p.on("console",m=>{if(m.type()==="error"&&!/Failed to load resource|ERR_|WebGL/.test(m.text()))E.push(m.text())});
 await c.route("**/*",r=>{const q=r.request(),u=new URL(q.url());if(u.protocol==="blob:"||u.protocol==="data:"||u.hostname==="videos.jestercharles.com")return r.continue();
  if(u.hostname==="127.0.0.1"){if(openAll&&u.pathname.endsWith("/next/open-weeks.js"))return r.fulfill({contentType:"text/javascript",body:fs.readFileSync(root+"/next/open-weeks.js","utf8").replace('cohort: "2512", open: [1], version','cohort: "2512", open: [1, 2], version').replace(/(window\.FDE_BATCHES = \[\{ cohort: "2512", open: )\[1\]/,"$1[1, 2]")});return r.continue()}
  const J=d=>r.fulfill({status:200,contentType:"application/json",headers:{"access-control-allow-origin":"*","access-control-allow-headers":"*"},body:JSON.stringify(d)});if(q.method()==="OPTIONS")return J({});
  req.push(q.method()+" "+u.pathname+(q.postData()?" "+q.postData():""));
  return J({"/me/class-link":{ok:true,cohort,link:null},"/leads/unread":{ok:true,chat:0,email:0},"/uprog/get":{ok:true,progress:{}},"/notifications":{items:[],unread:0,next:null}}[u.pathname]||{ok:true})});
 if(who)await c.addInitScript(([i,t,sd])=>{localStorage.setItem("fde_identity",i);localStorage.setItem("fde_session",t);for(const k in sd||{})if(localStorage.getItem(k)===null)localStorage.setItem(k,sd[k])},[JSON.stringify({code:"SYNTHETIC",name:"Avery Example",role}),tok,seed]);
 await p.clock.install({time:Date.parse("2027-01-04T15:00:00Z")});await p.goto(base+page+(page.includes("?")?"&":"?")+"tour=off");await p.waitForTimeout(2500);
 await p.evaluate(()=>document.querySelectorAll("dialog[open], .login-overlay, #fde-login").forEach(n=>n.remove()));
 return{c,p,E,req}}
