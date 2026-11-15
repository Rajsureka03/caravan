// Crawl settings + school records for the picker schools that had no official page set yet (from index.html's directory).
const fs=require('fs'),path=require('path');const app=process.argv[2];
const h=fs.readFileSync(path.join(app,'index.html'),'utf8');
const dirs=JSON.parse(h.match(/this\.schoolDirs = (\{.*?\});\n/s)[1]);const OLD=JSON.parse(h.match(/this\.kb = (\{.*?\});\n/s)[1]);
const am=h.match(/'Georgia Institute of Technology': \['Georgia Tech'.*?\n/);
global.window={document:{}};for(const f of ['caravan-data.js','caravan-kb-extra.js','caravan-engine.js'])eval(fs.readFileSync(path.join(app,f),'utf8'));
const E=window.CaravanEngine;
const names=[...new Set(Object.keys(dirs).concat(['Georgia State University','University of Georgia']).concat(E.extraNames(Object.keys(dirs))))].filter(n=>!E.has(n));
const SKIPHOST=/engage|campuslabs|campusgroups|presence|orgsync|news\.|magazine|athletics|alumni|giving|calendar|events\.|hub\.|today\.|library|libguides/i;
const used=new Set(Object.keys(JSON.parse(fs.readFileSync('schools_auto.json','utf8'))).concat(['gatech','uiuc','mit','upenn','cmu']));
const cfg={},meta={};
for(const n of names){
  const d=dirs[n]||{}, o=OLD[n]||{};
  const urls=[];if(d.help&&d.help.url)urls.push(d.help.url);if(o.url)urls.push(o.url);(o.more||[]).forEach(m=>m.url&&urls.push(m.url));
  Object.values(d.directory||{}).forEach(arr=>arr.forEach(x=>x[1]&&urls.push(x[1])));
  const doms=(d.domains||[]).slice(0,1);
  const seeds=new Set(),allow=new Set();
  for(const u of urls){let x;try{x=new URL(u)}catch(e){continue}
    if(!/^https?:$/.test(x.protocol)||SKIPHOST.test(x.host))continue;
    if(doms.length&&!doms.some(dm=>x.host===dm||x.host.endsWith('.'+dm)))continue;   // the school's own domain only
    const seg=x.pathname.split('/').filter(Boolean)[0];const broad=/^www\./.test(x.host)||x.host.split('.').length<=2;
    allow.add(broad&&seg?x.host+'/'+seg:x.host);seeds.add(u);if(!broad)seeds.add(x.origin+'/');}
  let key=(doms[0]||n).split('.')[0].toLowerCase().replace(/[^a-z]/g,'');if(used.has(key))key=key+'2';used.add(key);
  cfg[key]={seeds:[...seeds],allow:[...allow]};
  meta[key]={full:n,name:n,office:(d.help&&d.help.name)||'',officeUrl:(d.help&&d.help.url)||'',alias:[n.toLowerCase()]};
}
fs.writeFileSync('schools_auto2.json',JSON.stringify(cfg,null,1));fs.writeFileSync('schools_meta2.json',JSON.stringify(meta,null,1));
console.log(Object.keys(cfg).length);for(const k in cfg)console.log(k.padEnd(12),meta[k].full,'|',cfg[k].allow.length,'hosts,',cfg[k].seeds.length,'seeds');
