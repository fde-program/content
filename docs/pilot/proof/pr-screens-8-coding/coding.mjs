// Every state of Coding prep at every width, light and dark, with checks.
//   . .audit-release/screens/env.sh; ROOT=<checkout> node .audit-release/screens/r27/coding.mjs [state filter]
import {chosen} from "../serve.mjs";
import fs from "fs";import path from "path";import {open,end} from "../lib.mjs";import {probe} from "../probe.mjs";
const out=import.meta.dirname,only=process.argv[2]||"";fs.mkdirSync(out,{recursive:true});
const click=q=>async p=>{await p.locator(q).locator("visible=true").first().click();await p.waitForTimeout(400)},then=(...f)=>async p=>{for(const g of f)await g(p)};
const is=(what,want,get)=>async p=>{const x=await get(p);if(!(want instanceof RegExp?want.test(x):x===want))throw new Error(what+": "+String(x).slice(0,140)+" not "+want)};
const mod=want=>is("module",want,p=>p.evaluate(()=>[...document.querySelectorAll(".cd-mod")].filter(e=>e.checkVisibility()).map(e=>e.id).join()));
const go=want=>is("solid",want,p=>p.evaluate(()=>[...document.querySelectorAll("[data-go]")].filter(e=>e.checkVisibility()).map(e=>e.textContent.trim()).join()));
const url=re=>is("address",re,async p=>p.url()),top=is("scroll",0,p=>p.evaluate(()=>Math.round(scrollY)));
const D=o=>({"fde-d:pr-coding":JSON.stringify(Object.fromEntries(o.map(x=>[x,1])))}),pos=(tier,m={})=>({"fde-d:pr-coding-pos":JSON.stringify({tier,mod:m})});
const M0=["two-sum","contains-duplicate","valid-anagram"],ENTRY=[...M0,"valid-palindrome","two-sum-ii-input-array-is-sorted","valid-parentheses","binary-search","reverse-linked-list","merge-two-sorted-lists","linked-list-cycle","maximum-depth-of-binary-tree","invert-binary-tree","same-tree"];
const live={"fde-d:pr-coding-sid":JSON.stringify({"two-sum":{id:"s-live",at:Date.parse("2026-12-23T16:30:00Z")}}),"fde-d:pr-coding-chat":JSON.stringify({"two-sum":[{by:"partner",t:"Say the problem back to me in your own words."},{by:"me",t:"I get numbers and a target, and I return two positions."},{by:"partner",t:"Good. What would you need to remember as you walk the list once?"},{by:"me",t:"The numbers I have already seen, and where each one was."},{by:"partner",t:"So for the number in front of you, what do you look up in `seen`?"}]})};
const menu=async p=>{if(await p.evaluate(()=>innerWidth<900))await click(".cd-pick")(p)};
const say=async p=>{await p.locator("#cd-in").fill("I would keep the numbers I have seen in a map.");await p.keyboard.press("Enter");await p.waitForTimeout(500)};
const HTML=fs.readFileSync(path.join(process.env.ROOT,"next/coding-prep.html"),"utf8"),ess=t=>[...t.matchAll(/<section class="cd-ess">([\s\S]*?)<\/section>/g)].flatMap(m=>[...m[1].matchAll(/data-slug="([^"]+)"/g)].map(x=>x[1])),ESS=ess(HTML),HARD=ess(HTML.slice(HTML.indexOf('id="cd-p-2"')));
const S={
 alldone:{seed:D(ESS),act:then(mod("trees-recursion"),go(""),top)}, alldonehard:{seed:{...D(ESS),...pos(2)},act:then(mod("interview-flow"),go(""))}, lasttier:{hash:"#interview-flow",seed:D(HARD),act:then(mod("interview-flow"),go("Next tier: Entry level"))},
 first:{act:then(mod("big-o-arrays-hashing"),go(/^Open Two Sum/),url(/coding-prep\.html[^#]*$/),top)},
 approved:{seed:D(["two-sum"]),act:then(mod("big-o-arrays-hashing"),go(/^Open Contains/),top)},
 moduledone:{seed:D(M0),hash:"#big-o-arrays-hashing",act:go("Next: two pointers")},
 resume:{seed:D(M0),act:mod("two-pointers")},
 intermediate:{seed:pos(1),act:then(mod("sliding-window"),top)}, hard:{seed:pos(2),act:mod("graphs")}, flow:{hash:"#interview-flow",act:then(mod("interview-flow"),top)}, reps:{hash:"#linked-lists-2",act:mod("linked-lists-2")}, short:{hash:"#stacks-2",act:mod("stacks-2")},
 bar:{act:click(".cd-bar summary")}, reading:{act:click(".cd-read summary")}, more:{act:click(".cd-add summary")}, menu:{act:menu},
 link:{hash:"#cb-valid-parentheses",act:mod("stack")}, oldpart:{hash:"#cd-mh-1-2",act:mod("binary-search-answers")}, reppart:{hash:"#cb-majority-element",act:is("extra reps open",true,p=>p.evaluate(()=>document.querySelector("#big-o-arrays-hashing .cd-add").open))},
 partner:{act:click("[data-cc]")}, partnertalk:{act:then(click("[data-cc]"),say)}, partnerlive:{seed:live,act:click("[data-cc]")}, partnerout:{who:null,act:click("[data-cc]")}, partnerdown:{down:"/coach/start",act:click("[data-cc]")}, partnercap:{message:{ok:false,error:"cap_reached"},act:then(click("[data-cc]"),say)},
 signedout:{who:null}, reduced:{ctx:{reducedMotion:"reduce"},act:then(menu,click('.cd-mods a[href="#stack"]'),mod("stack"),url(/#stack$/),top)}, noscript:{ctx:{javaScriptEnabled:false}}
};
const V=[[1920,"light"],[1440,"light"],[1024,"light"],[768,"light"],[390,"light"],[320,"light"],[1440,"dark"],[390,"dark"]];
let bad=0,n=0;const jobs=[];for(const e of Object.entries(S))if(chosen(only,e[0]))for(const v of V)jobs.push([e,v]);
async function one([name,o],[w,theme]){const{c,p,E}=await open(o,w,theme),why=[];if(o.act)await o.act(p).catch(e=>why.push("could not act: "+e.message.split("\n")[0]));
 await p.mouse.move(0,0);await p.waitForTimeout(250);if(o.ctx?.javaScriptEnabled!==false){const r=await p.evaluate(probe);if(r.side>0)why.push("sideways "+r.side);for(const k of ["over","cut","small","low","gradient"])if(r[k].length)why.push(k+" "+r[k].slice(0,6).join("; "));if(r.solid.length>1)why.push("solid "+r.solid.join(" | "))}
 if(E.length)why.push("errors "+E);n++;await p.screenshot({path:`${out}/${name}-${w}-${theme}.png`});if(why.length){bad++;console.log("BAD "+name+" "+w+" "+theme+"\n   "+why.join("\n   "))}await c.close()}
await Promise.all([0,1,2,3].map(async()=>{for(let j;j=jobs.shift();)await one(...j)}));console.log(n+" screens, "+(bad?bad+" bad":"all clean"));await end(bad?1:0);
