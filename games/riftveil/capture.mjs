import {chromium} from 'playwright-core';
const browser=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
import {execFileSync} from 'node:child_process';
import {writeFileSync} from 'node:fs';
try{
const p=await browser.newPage({viewport:{width:1280,height:720}});
p.on('pageerror',e=>console.log(e.message));
p.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,400))});
await p.goto('http://localhost:5198/');
await p.waitForTimeout(4500);
const index=Number(process.env.SHOT);
await p.evaluate(async index=>{
const {draw,reset}=await import('/src/view.ts');
const {fresh,step,ai}=await import('/src/sim.ts');
const {spellsFor}=await import('/src/heroes.ts');
const kit=[2,5,14,16,10,8][index];
const s=fresh(8,[kit,[5,8,17,2,14,5][index],index===4?16:11,8,14,2,17,5]);
reset();s.phase='fight';s.time=60;
const points=[[0,4],[.4,-3],[-2.9,-1.6],[3.7,-2.8],[-6,5],[1,-8],[-6,-4],[6,6]];
if(index===4){points[3]=[3.1,1];points[1]=[-.6,-3];points[2]=[-1.9,-1.4]}
if(index===3){points[1]=[1,-2.4];points[3]=[3,-1]}
s.p.forEach((a,i)=>Object.assign(a,{x:points[i][0],z:points[i][1]}));
const cues=[];
const canvas=document.querySelector('#world');
const plans=[
 [[11,0],[54,2],[93,3],[119,0]],
 [[12,3],[35,0],[96,0],[126,2]],
 [[44,0],[82,2],[119,0]],
 [[13,0],[45,2],[100,0],[124,3]],
 [[10,0],[112,3],[94,0],[76,2]],
 [[10,0],[50,2],[89,0],[124,3]]
];
const hero=s.p[0], rival=s.p[1];
let last=0;
window.frame=f=>{
for(let j=f*2;j<f*2+2;j++){
const u=s.p.map((a,i)=>{
const keys=[false,false,false,false];
if(i===0){
const cmd=plans[index].find(([t])=>t===j);
if(cmd)keys[cmd[1]]=true;
let target=rival;
if(index===0&&j>72)target=s.p[3];
if(index===2&&j>55)target=s.p[2];
if(index>=3&&j>55)target=s.p[2];
const toward=j<[41,26,47,39,44,39][index];
let x=toward?0:j<88?(index%2?-.59:.59):j<120?(index%2?.38:-.38):0;
let z=toward?-1:j<87?-.08:j<123?-.48:.22;
if(j===62&&index===1){keys[1]=true;x=.9;z=-.35}
if(j===75&&index===2){keys[1]=true;x=-.75;z=-.65}
if(index===3&&j>40){x=.29;z=.02}
if(index===4&&j>40){x=j<80?.12:.02;z=j<86?-.1:.11}
return {x,z,keys,aim:{x:target.x,z:target.z},jump:j===52&&index===4};
}
if(i===1||i===2||i===3){
const d=Math.hypot(hero.x-a.x,hero.z-a.z)||1;
const advance=index===4&&i===3?(d>1.3?.28:0):d>(i===1?3:3.5)?.34:-.09;
keys[0]=j===(index===4?[0,100,104,146]:[0,30,index===0?103:72,117])[i];
if(i===1&&j===105&&index===0)keys[0]=true;
return {x:(hero.x-a.x)*advance/d,z:(hero.z-a.z)*advance/d,aim:hero,keys,jump:index!==4&&i===3&&j===(index===1?80:56)};
}
const b=s.p[i===7?4:i+1];
keys[0]=j===18+i*12;
return {x:.41*Math.cos(j*.025+i),z:.51*Math.sin(j*.025+i),aim:b,keys};
});
step(s,u);
for(const e of s.events)if(e.id>last){last=e.id;if(e.i===0)console.info('beat',f,e.k,e.radius)}
}
const u=Math.max(0,f/80), ease=u*u*(3-2*u);
const angles=[[-.33,.77],[-.87,.35],[-1.36,-.12],[.71,-.32],[-.34,.26],[-.38,.46]][index];
const yaw=angles[0]+(angles[1]-angles[0])*ease;
draw(s,0,s.t,1/30,(k,v)=>{if(f>=0)cues.push([f,k,v])},{yaw,focus:false,range:8});
return f<0?'':canvas.toDataURL('image/jpeg',.965).split(',')[1]
};
window.cues=cues;
},index);
for(let f=-4;f<81;f++){
const b=await p.evaluate(f=>window.frame(f),f);
if(f>=0){if(b.length<25000)throw Error('missing frame');writeFileSync('/tmp/'+String(f).padStart(3,'0')+'.jpg',Buffer.from(b,'base64'))}
}
writeFileSync('/tmp/cues.json',JSON.stringify(await p.evaluate(()=>window.cues)));
const signals=await p.evaluate(()=>window.cues);
const args=['-loglevel','error','-framerate','30','-i','/tmp/%03d.jpg','-stream_loop','-1','-i','public/wind.mp3'];
const filter=['[1:a]atrim=duration=2.7,volume=0.1[wind]'];
let tracks='[wind]',n=0;
for(const [frame,name,vol] of signals){
const id=({jump:'dash',escape:'return',block:'hit',shatter:'ko'})[name]??name;
const gain=vol*(({jump:.28,flare:.34,block:.4,return:1})[name]??.64);
if(!['burn','dash','flare','hit','ko','nova','return','storm','strike'].includes(id)||gain<.08)continue;
args.push('-i','public/'+id+'.mp3');
n++;
filter.push('['+(n+1)+':a]volume='+gain+',adelay='+Math.round(frame*1000/30)+':all=1[c'+n+']');tracks+='[c'+n+']'
}
if(n<3)throw Error('missing audio');
filter.push(tracks+'amix=inputs='+(n+1)+':duration=first:normalize=0,acompressor=threshold=0.12:ratio=3,afade=t=in:d=0.018,afade=t=out:st=2.59:d=0.11[a]');
args.push('-filter_complex',filter.join(';'),'-map','0:v','-map','[a]','-c:v','libx264','-preset','fast','-crf','15','-pix_fmt','yuv420p','-ar','48000','-ac','2','-c:a','pcm_s16le','/tmp/part'+index+'.mkv');
execFileSync('ffmpeg',args);
for(const [tag,cmd] of [['timeline',"select='not(mod(n,4))',scale=384:216,tile=3x7"],...Array.from({length:3},(_,i)=>['seq'+i,"select='between(n,"+(27*i)+","+(27*i+26)+")',scale=320:180,tile=3x9"]),['stride',"select='lt(n,20)',crop=580:560:230:160,scale=232:224,tile=5x4"]]){
let b=execFileSync('ffmpeg',['-loglevel','error','-i','/tmp/part'+index+'.mkv','-vf',cmd,'-frames:v','1','-q:v','2','-f','mjpeg','-'],{maxBuffer:4000000});
for(const chunk of b.toString('base64').match(/.{1,6000}/g))console.log('frame-'+tag+' '+chunk)
}

for(const frame of [[26,32,37],[30,46,53],[23,26,61],[47,51,56],[40,43,48],[46,66,73]][index]){
let b=execFileSync('ffmpeg',['-loglevel','error','-i','/tmp/part'+index+'.mkv','-vf','select=eq(n\\,'+frame+')','-frames:v','1','-q:v','2','-f','mjpeg','-'],{maxBuffer:4000000});
for(const chunk of b.toString('base64').match(/.{1,6000}/g))console.log('frame-close'+frame+' '+chunk)
}
}finally{await browser.close()}