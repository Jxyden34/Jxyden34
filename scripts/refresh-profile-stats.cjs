'use strict';
const {execFileSync}=require('node:child_process');
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const owner='Jxyden34';
const root=path.resolve(__dirname,'..');
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
const count=n=>Number.isSafeInteger(n)&&n>=0?n:0;
const publicOwned=r=>r.private===false&&r.visibility==='public'&&r.owner?.login?.toLowerCase()===owner.toLowerCase();
function select(repos){return repos.filter(publicOwned);}
function languageRepos(repos){return select(repos).filter(r=>!r.fork&&r.name.toLowerCase()!==owner.toLowerCase());}
function summarize(repos){
  const rows=select(repos);
  return [['Public repositories',rows.length],['Original repositories',rows.filter(r=>!r.fork).length],['Active original repos',rows.filter(r=>!r.fork&&!r.archived).length],['Stars received',rows.reduce((n,r)=>n+count(r.stargazers_count),0)]];
}
function breakdown(maps){
  const totals=new Map();
  for(const map of maps)for(const [k,v] of Object.entries(map))if(count(v)>0)totals.set(k,(totals.get(k)||0)+v);
  const sorted=[...totals].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]));
  const total=sorted.reduce((n,r)=>n+r[1],0);
  if(!total)return [];
  const top=sorted.slice(0,5);
  const other=sorted.slice(5).reduce((n,r)=>n+r[1],0);
  if(other)top.push(['Other',other]);
  return top.map(([lang,n])=>[lang,n/total*100]);
}
const themes={dark:{bg:'#0d1117',border:'#30363d',text:'#e6edf3',muted:'#b8c6d9',accent:'#7dd3fc'},light:{bg:'#ffffff',border:'#d0d7de',text:'#24292f',muted:'#57606a',accent:'#075985'}};
const colors=['#0284c7','#a78bfa','#16a34a','#f59e0b','#db2777','#94a3b8'];
function svg(title,desc,t,body){
  return '<svg xmlns="http://www.w3.org/2000/svg" width="420" height="224" viewBox="0 0 420 224" role="img" aria-labelledby="title desc"><title id="title">'+esc(title)+'</title><desc id="desc">'+esc(desc)+'</desc><rect x=".5" y=".5" width="419" height="223" rx="12" fill="'+t.bg+'" stroke="'+t.border+'"/><g font-family="system-ui, -apple-system, Segoe UI, sans-serif"><text x="22" y="34" font-size="19" font-weight="700" fill="'+t.accent+'">'+esc(title)+'</text>'+body+'</g></svg>\n';
}
function statsCard(rows,t){
 const body=rows.map(([label,v],i)=>'<text x="22" y="'+(70+i*33)+'" fill="'+t.muted+'" font-size="14">'+esc(label)+'</text><text x="398" y="'+(70+i*33)+'" text-anchor="end" fill="'+t.text+'" font-size="18" font-weight="700">'+v+'</text>').join('');
 return svg('GitHub activity',rows.map(r=>r.join(': ')).join('; '),t,body+'<text x="22" y="207" fill="'+t.muted+'" font-size="11">Public owned repositories · weekly refresh</text>');
}
function languageCard(rows,t){
 let x=22;
 const bar=rows.map(([l,p],i)=>{const w=376*p/100;const s='<rect x="'+x.toFixed(3)+'" y="51" width="'+w.toFixed(3)+'" height="10" fill="'+colors[i]+'"/>';x+=w;return s;}).join('');
 const legend=rows.map(([lang,p],i)=>{const y=84+i*20;return '<circle cx="28" cy="'+(y-4)+'" r="4.5" fill="'+colors[i]+'"/><text x="40" y="'+y+'" fill="'+t.text+'" font-size="13">'+esc(lang)+'</text><text x="398" y="'+y+'" fill="'+t.muted+'" font-size="13" text-anchor="end">'+p.toFixed(1)+'%</text>';}).join('');
 return svg('Top languages',rows.map(([l,p])=>l+': '+p.toFixed(1)+'%').join('; ')||'No language data',t,(rows.length?bar+legend:'<text x="22" y="84" fill="'+t.muted+'">No language data</text>')+'<text x="22" y="207" fill="'+t.muted+'" font-size="11">Code bytes · original public repos, excluding this profile</text>');
}
function api(args){return JSON.parse(execFileSync('gh',['api',...args],{encoding:'utf8',maxBuffer:16*1024*1024}));}
function main(){
 const pages=api(['users/'+owner+'/repos?type=owner&per_page=100','--paginate','--slurp']);
 if(!Array.isArray(pages)||!pages.every(Array.isArray))throw Error('Invalid repository response');
 const repos=select(pages.flat());
 if(!repos.length)throw Error('No public owned repos returned; keeping existing cards');
 const languages=languageRepos(repos).map(r=>{
   const data=api(['repos/'+owner+'/'+encodeURIComponent(r.name)+'/languages']);
   if(!data||typeof data!=='object'||Array.isArray(data))throw Error('Invalid languages response');
   return data;
 });
 const stats=summarize(repos),lang=breakdown(languages);
 if(!lang.length)throw Error('Empty language inventory; keeping existing cards');
 for(const [theme,t] of Object.entries(themes)){
   fs.writeFileSync(path.join(root,'assets','profile-stats-'+theme+'.svg'),statsCard(stats,t));
   fs.writeFileSync(path.join(root,'assets','profile-languages-'+theme+'.svg'),languageCard(lang,t));
 }
 console.log(JSON.stringify({stats,lang}));
}
function tests(){
 const base={private:false,visibility:'public',owner:{login:owner},name:'example',fork:false,archived:false,stargazers_count:2};
 const rows=[base,{...base,name:'fork',fork:true,stargazers_count:1},{...base,name:'private',private:true,visibility:'private',stargazers_count:999},{...base,name:'other',owner:{login:'Elsewhere'}},{...base,name:owner}];
 assert.deepEqual(summarize(rows).map(r=>r[1]),[3,2,2,5]);
 assert.deepEqual(languageRepos(rows).map(r=>r.name),['example']);
 const lang=breakdown([{JavaScript:20,'C++':30},{JavaScript:30,'A&B':20}]);
 assert.equal(lang[0][0],'JavaScript');assert.equal(Math.round(lang.reduce((x,r)=>x+r[1],0)),100);
 assert.deepEqual(breakdown([]),[]);
 for(const t of Object.values(themes)){assert.match(languageCard(lang,t),/A&amp;B/);assert.match(statsCard(summarize(rows),t),/Public repositories/);}
 console.log('PASS: filtering public repos, excluding forks/profile from languages, totals, rounding, empty data, XML escaping and both themes');
}
if(process.argv.includes('--self-test'))tests();else main();
