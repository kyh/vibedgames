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
}finally{await browser.close()}