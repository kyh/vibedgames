import {chromium} from 'playwright-core';
const browser=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
try{
const p=await browser.newPage({viewport:{width:1280,height:720}});
p.on('pageerror',e=>console.log(e.message));
p.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,400))});
await p.goto('http://localhost:5198/');
await p.waitForTimeout(4500);
for(const [name,kit,slot,ticks] of [['frost',8,3,14],['salvo',5,0,8],['nova',2,2,9],['eclipse',17,0,6],['blast',11,2,12],['gale',14,0,10]]){
const data=await p.evaluate(async({kit,slot,ticks})=>{
const {draw,reset}=await import('/src/view.ts');
const {fresh,step}=await import('/src/sim.ts');
reset();
const s=fresh(8,[kit,kit===5?8:5,2,11,17,14,5,8]);
s.phase='fight';s.time=60;
const layout=[[0,3],[.35,-1.6],[-2.6,-2.3],[2.9,-3.1],[-4,-6],[0,-7],[6,-4],[-7,-1]];
s.p.forEach((a,i)=>Object.assign(a,{x:layout[i][0],z:layout[i][1]}));
for(let j=-14;j<=ticks;j++){
const inputs=s.p.map((a,i)=>({aim:i?s.p[0]:s.p[1],keys:Array.from({length:4},(_,k)=>i===0?j===0&&k===slot:i===2&&j===1&&k===0)}));
step(s,inputs);
if(j%3===0||j===ticks)draw(s,0,s.t,0.05,()=>{},{yaw:0,focus:true,range:8});
}
return document.querySelector('#world').toDataURL('image/jpeg',.93).split(',')[1];
},{kit,slot,ticks});
if(data.length<30000) throw Error('empty canvas');
for(const chunk of data.match(/.{1,6000}/g))console.log('frame-'+name+' '+chunk);
}
}finally{await browser.close()}