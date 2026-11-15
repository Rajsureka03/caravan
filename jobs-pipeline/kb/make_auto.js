// Build crawl settings for the other schools from the official pages Caravan already cites.
const fs=require('fs');global.window={};eval(fs.readFileSync(process.argv[2],'utf8'));const D=window.CARAVAN_DATA;
const SKIPHOST=/engage|campuslabs|gobblerconnect|presence|orgsync|news\.|facts\.|today\.|magazine|athletics|alumni|giving|calendar|events\./i;
const out={};
for(const k of Object.keys(D.SCHOOLS)){ if(k==='gatech'||k==='uiuc')continue;
  const urls=[...new Set(D.KB.filter(c=>c.school===k&&/^https?:/.test(c.url||'')).map(c=>c.url))];
  const seeds=new Set(),allow=new Set();
  for(const u of urls){let x;try{x=new URL(u)}catch(e){continue}
    if(SKIPHOST.test(x.host)||/collegescorecard|ed\.gov|studyinthestates|state\.gov|ice\.gov|uscis/.test(x.host))continue;
    const seg=x.pathname.split('/').filter(Boolean)[0];
    const broad=/^www\./.test(x.host)||x.host.split('.').length<=2;   // main site: stay inside that section
    allow.add(broad&&seg?x.host+'/'+seg:x.host);
    seeds.add(u); if(!broad)seeds.add(x.origin+'/');
  }
  out[k]={seeds:[...seeds],allow:[...allow]};
}
fs.writeFileSync('schools_auto.json',JSON.stringify(out,null,1));
console.log(Object.keys(out).length, Object.entries(out).slice(0,3).map(([k,v])=>k+': '+v.allow.join(' ')).join('\n'));
