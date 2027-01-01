// Both batches on Monday, January 4, with next/open-weeks.js exactly as it ships. Made-up learners, a stand-in service.
// ROOT=<checkout> SHOTS=<folder> node walk.mjs
import {open as raw,end} from "../pr-weeks-1-2-batch-2512/lib.mjs";
let n=0,bad=0;const ok=(t,c,x="")=>{n++;if(!c)bad++;console.log((c?"ok   ":"FAIL ")+t+(c?"":" "+JSON.stringify(x)))};
const SIZES=[[1440,1000,"light"],[1440,1000,"dark"],[390,844,"light"],[390,844,"dark"]],SHOTS=process.env.SHOTS;
const file=p=>p.evaluate(()=>location.pathname.split("/").pop()),over=p=>p.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
const links=p=>p.evaluate(()=>[...document.querySelectorAll("a[href]")].map(a=>a.getAttribute("href")).filter(h=>/w\d\dd\d/.test(h)).map(h=>h.split("/").pop()));
const gate=p=>p.evaluate(()=>document.querySelector(".lock-gate h1")?.textContent||"");
await Promise.all(SIZES.map(async([w,h,theme])=>{
  const at=` (${w} ${theme})`,go=(page,cohort)=>raw(page,{cohort,w,h,theme,openAll:false});
  for(const cohort of ["2512","2480"]){
    const own=cohort==="2512",x=await go("index.html",cohort),{p}=x,L=await links(p),weeks=[...new Set(L.map(l=>+l.slice(1,3)))].sort();
    if(own){ok(cohort+" curriculum links only its own Week 1"+at,L.length>=5&&L.every(l=>/^w01d\dv2/.test(l)),L);}
    else{ok(cohort+" curriculum still links Weeks 1 to 4, none of them 2512's"+at,weeks.join()==="1,2,3,4"&&!L.some(l=>/v2/.test(l)),L);
      const r=await p.evaluate(()=>[...document.querySelectorAll("#due-list .due-row")].map(li=>[li.dataset.due,li.children[0].tagName,Math.round(li.querySelector("b").getBoundingClientRect().width)]));
      const e=r.find(q=>q[0]==="early");ok(cohort+" Week 4 pull request row has its icon and a full-width title"+at,e&&e[1].toLowerCase()==="svg"&&e[2]>150,r);}
    ok(cohort+" curriculum: no page error, nothing wider than the screen"+at,!x.E.length&&await over(p)<=0,[x.E,await over(p)]);
    if(SHOTS){if(!own)await p.evaluate(()=>document.getElementById("due-list")?.scrollIntoView({block:"center"}));await p.screenshot({path:`${SHOTS}/${cohort}-home-${w}-${theme}.png`});}
    await x.c.close();
    const to=own?[["w01d1.html","w01d1v2.html",""],["w01d5v2.html","w01d5v2.html",""],["w02d1v2.html","w02d1v2.html","Week 2 opens soon"],["w03d1.html","w03d1.html","Week 3 opens soon"]]
      :[["w01d1.html","w01d1.html",""],["w02d1v2.html","w02d1.html",""],["w04d1.html","w04d1.html",""],["w05d1.html","w05d1.html","Week 5 opens soon"]];
    for(const [from,lands,says] of to){const y=await go(from,cohort),f=await file(y.p),g=await gate(y.p);
      ok(`${cohort} opens ${from}: ${says||"the lesson on "+lands}`+at,f===lands&&g===says&&!y.E.length&&await over(y.p)<=0,[f,g,y.E]);
      if(SHOTS&&own&&from!=="w03d1.html"&&from!=="w01d5v2.html")await y.p.screenshot({path:`${SHOTS}/${cohort}-${lands.slice(0,5)}-${w}-${theme}.png`});
      await y.c.close();}
  }
}));
console.log(`\n${n} checks, ${bad} failed`);await end();process.exit(bad?1:0);
