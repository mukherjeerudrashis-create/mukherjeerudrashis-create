const fs = require('node:fs');
const assert = require('node:assert/strict');
const path = require('node:path');
const day = 86400000;
const iso = ms => new Date(ms).toISOString().slice(0,10);
async function collect(){
 const response = await fetch('https://api.codolio.com/profile?userKey=rudra_rises', {signal:AbortSignal.timeout(20000)});
 assert(response.ok);
 const {data} = await response.json();
 assert.equal(data.profileName,'rudra_rises');
 const profiles = data.platformProfiles.platformProfiles;
 // Preserve the last complete chart when Codolio returns a partial response.
 for(const name of ['leetcode','geeksforgeeks','codeforces','codechef']){
  const profile=profiles.find(p=>p.platform===name);
  const stats=profile?.totalQuestionStats;
  const activity=profile?.dailyActivityStatsResponse;
  assert(Number.isSafeInteger(stats?.totalQuestionCounts) && !stats.error, name+' totals unavailable');
  assert(activity?.submissionCalendar && !activity.error && Object.keys(activity.submissionCalendar).length, name+' activity unavailable');
 }
 const platforms = profiles.filter(p=>['leetcode','geeksforgeeks'].includes(p.platform));
 assert.equal(platforms.length,2);
 const totals = profiles.reduce((a,p)=>a+(p.totalQuestionStats?.totalQuestionCounts??0),0);
 const levels = ['easy','medium','hard'].map(level=>platforms.reduce((a,p)=>{
  const count=p.totalQuestionStats[level+'QuestionCounts'];
  assert(Number.isSafeInteger(count)&&count>=0,'Missing '+level+' count');
  return a+count;
 },0));
 const dsa = levels.reduce((a,b)=>a+b,0);
 const today = Date.parse(iso(Date.now()+5.5*3600000));
 const monday = today-((new Date(today).getUTCDay()+6)%7)*day;
 const start = monday-15*7*day;
 const weeks = Array(16).fill(0);
 const active = new Set();
 for(const p of profiles){
  for(const [timestamp,n] of Object.entries(p.dailyActivityStatsResponse?.submissionCalendar??{})){
   const ms=Number(timestamp)*1000;
   assert(Number.isSafeInteger(ms)&&ms%day===0,'Invalid calendar date');
   if(!n||ms>today)continue;
   assert(Number.isSafeInteger(n)&&n>0);
   active.add(ms);
   if(platforms.includes(p)&&ms>=start) weeks[Math.floor((ms-start)/(day*7))]+=n;
  }
 }
 let streak=0,best=0,previous;
 for(const date of [...active].sort((a,b)=>a-b)){
  streak=date===previous+day?streak+1:1;
  best=Math.max(streak,best);
  previous=date;
 }
 if(previous<today-day)streak=0;
 assert(dsa>0&&totals>=dsa&&active.size>0);
 return {totals,dsa,levels,days:active.size,best,streak,start:iso(start),end:iso(today),weeks};
}
function chart(data, mobile, dark) {
 const {totals,dsa,days,best,streak,start,end,weeks}=data;
 const [bg,fg,muted,accent,blue,grid] = dark
  ? ['#1e1e2e','#cdd6f4','#a6adc8','#cba6f7','#89dceb','#45475a']
  : ['#eff1f5','#4c4f69','#5c5f77','#8839ef','#047b88','#c4c7d4'];
 const w=mobile?456:967,h=mobile?470:393, margin=mobile?20:30;
 const left=mobile?40:62,right=w-margin,dx=(right-left)/weeks.length;
 const base=h-50,range=mobile?155:145;
 const max=Math.max(10,Math.ceil(Math.max(...weeks)/10)*10);
 const metricNames=['Total solved','DSA solved','Active days','Best streak','Current streak'];
 const dateLabel=(date,year=false)=>new Date(date).toLocaleDateString('en-GB',{timeZone:'UTC',day:'numeric',month:'short',...(year?{year:'numeric'}:{})});
 const tag=(x,y,str,size=14,color=fg,anchor='start',weight=400)=>`<text x="${x}" y="${y}" font-size="${size}" fill="${color}" text-anchor="${anchor}" font-weight="${weight}">${str}</text>`;
 const out=[`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" font-family="Consolas, Courier New, monospace">
 <title>DSA journey · Codolio · ${dateLabel(end,true)}</title>
 <defs>
  <pattern id="dots" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="2" height="2" fill="${accent}"/></pattern>
  <pattern id="grip" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="2" height="2" fill="${fg}"/></pattern>
 </defs>
 <style>
 @media (prefers-reduced-motion: no-preference) {
   .column { transform-box:fill-box; transform-origin:center bottom; animation:rise .7s cubic-bezier(.2,.75,.3,1) backwards }
   .point { animation:fade .36s ease-out backwards }
   .trend { animation:draw 1.55s ease-in-out .15s backwards }
   @keyframes rise { from {transform:scaleY(0)} }
   @keyframes fade { from {opacity:0} }
   @keyframes draw { from {stroke-dashoffset:1} to {stroke-dashoffset:0} }
 }
 </style>
 <rect width="${w}" height="${h}" rx="15" fill="${bg}"/>`,
 tag(margin,39,'DSA journey',17,accent,'start',700),
 tag(right,39,'Codolio · '+dateLabel(end,true),13,muted,'end')];
 [totals,dsa,days,best+'d',streak+'d'].forEach((v,i)=>{
  const x=mobile ? [20,162,304,20,232][i] : margin+i*185;
  const y=mobile&&i>=3 ? 156:90;
  out.push(`<rect x="${x}" y="${y-23}" width="8" height="40" fill="url(#grip)"/>`,
   tag(x+16,y,v,26,i===4?blue:fg),tag(x+16,y+18,metricNames[i],13,muted));
 });
 const heading=mobile?217:155;
 out.push(tag(margin,heading,'Weekly submissions',14,fg,'start',700),
  tag(right,heading,'LeetCode + GeeksforGeeks',mobile?12:13,muted,'end'));
 for(const tick of [0,max/2,max]){
  const y=base-range*tick/max;
  out.push(tag(left-10,y+4,tick,12,muted,'end'),
   `<path d="M${left} ${y}H${right}" stroke="${grid}" stroke-dasharray="${tick?'3 5':'none'}"/>`);
 }
 const points=[];
 const values=[];
 weeks.forEach((n,i)=>{
  const x=+(left+dx*(i+.5)).toFixed(2),height=+(range*n/max).toFixed(2);
  const y=+(base-height).toFixed(2),bar=mobile?13:28;
  const last=i===weeks.length-1;
  const color=last?blue:accent;
  points.push(x+','+y);
  out.push(`<rect class="column" style="animation-delay:${i*65}ms" x="${x-bar/2}" y="${y}" width="${bar}" height="${height}" fill="${last?blue:'url(#dots)'}" opacity="${last?.25:.65}"/>`);
  values.push(`<g class="point" style="animation-delay:${350+i*85}ms">
   <rect x="${x-4}" y="${y-4}" width="8" height="8" fill="${bg}" stroke="${color}" stroke-width="2"/>
   ${tag(x,y-12,n,mobile?12:13,last?blue:fg,'middle')}</g>`);
  if(i%4===0||last){
   const date=new Date(Math.min(Date.parse(start)+(i*7+6)*day,Date.parse(end)));
   out.push(tag(x,base+25,dateLabel(date),12,muted,last?'end':'middle'));
  }
 });
 out.push(`<polyline class="trend" points="${points.join(' ')}" fill="none" stroke="${accent}" stroke-width="1.6" pathLength="1" stroke-dasharray="1 1"/>`,...values,'</svg>');
 return out.join('\n')+'\n';
}
async function main(){
 const data=await collect();
 console.log(data);
 for(const mobile of [false,true]) for(const dark of [false,true]){
  const name='journey'+(mobile?'-mobile':'')+'-'+(dark?'dark':'light')+'.svg';
  fs.writeFileSync(path.join(__dirname,name),chart(data,mobile,dark));
 }
}
main().catch(err=>{ console.error(err); process.exitCode=1; });
