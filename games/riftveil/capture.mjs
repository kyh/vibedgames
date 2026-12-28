import {chromium} from 'playwright-core';
const browser=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
try{
const p=await browser.newPage({viewport:{width:1280,height:720}});
p.on('pageerror',e=>console.log(e.message));
p.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,400))});
await p.goto('http://localhost:5198/');
await p.waitForTimeout(4500);
for(let h=0;h<6;h++){
const data=await p.evaluate(async(h)=>{
const {fighter}=await import('/src/regalia.ts'),{fresh}=await import('/src/sim.ts'),T=await import('/review.mjs');
const s=new T.Scene(),c=new T.OrthographicCamera(-.33,.33,.33,-.33,.1,25),r=new T.WebGLRenderer({antialias:true});
r.setSize(520,520);s.background=new T.Color(0x475472);s.add(new T.HemisphereLight(0xffffff,0x838495,2));
let a=fighter(s,0xffffff,()=>new T.Sprite(),h);const canvas=document.createElement('canvas');canvas.width=1560;canvas.height=520;
for(let i=0;i<3;i++){const yaw=[0,.61,1.57][i];c.position.set(5*Math.sin(yaw),1.72,5*Math.cos(yaw));c.lookAt(0,1.72,0);r.render(s,c);canvas.getContext('2d').drawImage(r.domElement,i*520,0)}
r.dispose();return canvas.toDataURL('image/jpeg',.94).split(',')[1]},h);
for(const chunk of data.match(/.{1,6000}/g))console.log('frame-face'+h+' '+chunk);
}
for(let h=0;h<6;h++){
const data=await p.evaluate(async(h)=>{
const {fighter}=await import('/src/regalia.ts'),{fresh}=await import('/src/sim.ts'),T=await import('/review.mjs');
const s=new T.Scene(),c=new T.OrthographicCamera(-.62,.62,1.05,-1.05,.1,25),r=new T.WebGLRenderer({antialias:true});
r.setSize(520,880);s.background=new T.Color(0x475472);s.add(new T.HemisphereLight(0xffffff,0x838495,2));
let a=fighter(s,0xffffff,()=>new T.Sprite(),h);const canvas=document.createElement('canvas');canvas.width=1560;canvas.height=880;
for(let i=0;i<3;i++){const yaw=[0,.82,2.97][i];c.position.set(5*Math.sin(yaw),0.97,5*Math.cos(yaw));c.lookAt(0,0.97,0);r.render(s,c);canvas.getContext('2d').drawImage(r.domElement,i*520,0)}
r.dispose();return canvas.toDataURL('image/jpeg',.94).split(',')[1]},h);
for(const chunk of data.match(/.{1,6000}/g))console.log('frame-body'+h+' '+chunk);
}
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