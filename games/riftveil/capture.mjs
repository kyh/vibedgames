import {chromium} from 'playwright-core';
const browser=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
try{
const p=await browser.newPage({viewport:{width:1280,height:720}});
p.on('pageerror',e=>console.log(e.message));
p.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,400))});
await p.goto('http://localhost:5198/');
await p.waitForTimeout(4500);
for(const [name,kit,slot,ticks,yaw] of [['ridge',8,3,17,2.35],['frost',8,3,15,0.14],['embers',5,0,10,-1.06],['surge',2,2,11,-2.78],['dusk',17,0,4,1.12],['solar',11,2,10,2.7],['wind',14,0,8,-1.65]]){
const data=await p.evaluate(async({kit,slot,ticks,yaw})=>{
const {draw,reset}=await import('/src/view.ts');
const {fresh,step}=await import('/src/sim.ts');
reset();
const s=fresh(8,[kit,kit===5?8:5,2,11,17,14,5,8]);
s.phase='fight';s.time=60;
const layout=[[0,0],[.35,-4.6],[-3,2.8],[2.5,3.3],[-4,-5],[1,-7],[5.7,5],[-7,-1]];
s.p.forEach((a,i)=>Object.assign(a,{x:layout[i][0],z:layout[i][1]}));
for(let j=-14;j<=ticks;j++){
const inputs=s.p.map((a,i)=>({aim:i?s.p[0]:s.p[1],keys:Array.from({length:4},(_,k)=>i===0?j===0&&k===slot:i===3&&j===3&&k===1)}));
step(s,inputs);
if(j%3===0||j===ticks)draw(s,0,s.t,0.05,()=>{},{yaw,focus:false,range:7.5});
}
return document.querySelector('#world').toDataURL('image/jpeg',.93).split(',')[1];
},{kit,slot,ticks,yaw});
if(data.length<30000) throw Error('empty canvas');
for(const chunk of data.match(/.{1,6000}/g))console.log('frame-'+name+' '+chunk);
}
await p.goto("http://localhost:5198/?test=1");
p.setDefaultTimeout(90000);
await p.click('#solo');await p.click('#next');await p.click('#confirm');
await p.waitForFunction(()=>window.__GAME_DIAGNOSTICS__?.state?.phase==='fight');
await p.keyboard.press('q');
await p.waitForTimeout(600);
const shot=await p.screenshot({type:'jpeg',quality:93});
for(const chunk of shot.toString('base64').match(/.{1,6000}/g))console.log('frame-match '+chunk);
}finally{await browser.close()}