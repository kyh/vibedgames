import {draw,reset} from "./src/view.ts";
import {fresh,step,ai} from "./src/sim.ts";
const canvas=document.querySelector('#world'),gl=canvas.getContext('webgl2');
const ext=gl.getExtension('WEBGL_debug_renderer_info');
const raf=()=>new Promise(r=>requestAnimationFrame(r));
const info={ua:navigator.userAgent,renderer:ext&&gl.getParameter(ext.UNMASKED_RENDERER_WEBGL),touch:matchMedia('(pointer: coarse)').matches,css:[innerWidth,innerHeight],dpr:devicePixelRatio};
const report=m=>fetch('http://127.0.0.1:5199/'+encodeURIComponent(m)); report('Starting '+JSON.stringify(info));
async function run(n){
 reset();
 const s=fresh(8,[2,5,14,16,10,8,2,17]);
 s.phase='fight';s.time=54;
 s.p.forEach(a=>{a.x*=.55;a.z*=.55});
 let min=8,peak=0,active=new Set(),casts=0;
 const times=[];
 await raf();
 const start=performance.now();
 let end=start;
 for(let f=0;f<n;f++){
   for(let t=f*2;t<f*2+2;t++){
     s.p.forEach(a=>a.h=100);
     const prev=s.p.map(a=>a.cd.slice());
     step(s,s.p.map((a,i)=>({...ai(s,i),keys:[t===2*i||t===75+i,false,t===28+i*3,t===68+i*2]})));
     s.p.forEach((a,i)=>{if(a.cd.some((v,j)=>v>prev[i][j])){active.add(i);casts++}});
     min=Math.min(min,s.p.filter(a=>a.h>0).length);
     peak=Math.max(peak,s.shots.length);
   }
   draw(s,0,s.t,1/30,()=>{},{yaw:.2,focus:false,range:8});
   if(f===n-1)gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4));
   await raf();
   const now=performance.now();if(f%15===0)report('progress '+f);times.push(now-end);end=now;
 }
 times.sort((a,b)=>a-b);
 return {...info,min,active:active.size,casts,peak,frames:n,buffer:[canvas.width,canvas.height],error:gl.getError(),fps:1000*n/(end-start),medianMs:times[Math.ceil(.5*n)-1],p95Ms:times[Math.ceil(.95*n)-1]};
}
setTimeout(async()=>{await run(12);report('BENCH '+JSON.stringify(await run(75)))},4500);