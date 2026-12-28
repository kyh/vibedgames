import * as T from "three";
import {fighter} from "./src/regalia.ts";
import {fresh} from "./src/sim.ts";
import {movement,gaitProfile} from "./src/motion.ts";
export const proof=(i)=>{
const hero=[0,1,4,5,3,2][i], scene=new T.Scene(),camera=new T.OrthographicCamera(-1.1,1.1,2.04,-.16,.1,40);
const renderer=new T.WebGLRenderer({antialias:true});
renderer.setSize(216,216);
scene.background=new T.Color(0x77758a);
scene.add(new T.HemisphereLight(0xffffff,0xaaccff,2.1));
let light=new T.DirectionalLight(0xfff7dd,2.75);light.position.set(-2,4,4);scene.add(light);
const model=fighter(scene,0,(c,s,p)=>new T.Sprite(),hero);
const a={...fresh().p[0],x:0,z:0,dx:0,dz:5.6,fx:0,fz:1};
const out=document.createElement('canvas');out.width=216*5;out.height=216*8;
let ctx=out.getContext("2d"),corr=0,ch=0,hp=0,head=0,knee=0,thigh=0;
const phase=movement(hero);let kneeAt=0,thighAt=0;
for(let j=0;j<240;j++){
const {cycle,duty}=phase(a,1/60,j/60,0);
const swing=(((cycle+.5+duty*.5)%1)-duty)/(1-duty);
a.z+=5.6/60; model.draw(a,1/60,j/60);model.root.updateMatrixWorld(true);
if(j<120)continue;
const angle=n=>model.bones[n].getWorldQuaternion(new T.Quaternion());
let hip=model.bones[0].rotation.y,body=new T.Euler().setFromQuaternion(angle(1),'YXZ').y;
corr+=hip*body;ch+=body**2;hp+=hip**2;
head=Math.max(head,angle(2).angleTo(new T.Quaternion())*57.3);
let upper=new T.Vector3(0,-1,0).applyQuaternion(angle(5)),lower=new T.Vector3(0,-1,0).applyQuaternion(angle(6));
const sag=v=>Math.atan2(v.z,-v.y)*180/Math.PI;
const bend=sag(upper)-sag(lower);
if(bend>knee){knee=bend;kneeAt=swing}
if(sag(upper)>thigh){thigh=sag(upper);thighAt=swing}
if(j<160&&j%2===0)for(let k=0;k<2;k++){
camera.position.set(-5,0,a.z+k*3.6);camera.lookAt(0,0,a.z);renderer.render(scene,camera);
let f=(j-120)/2+20*k;ctx.drawImage(renderer.domElement,f%5*216,Math.floor(f/5)*216);
}}
return [out.toDataURL('image/jpeg',.93).split(',')[1],{hero,period:gaitProfile(hero,1,1,0).period,corr:corr/Math.sqrt(ch*hp),head,knee,thigh,kneeAt,thighAt}]
}