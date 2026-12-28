import {chromium} from 'playwright-core';
const android=process.env.MODE==='android';
const browser=android?await chromium.connectOverCDP('http://127.0.0.1:9222'):await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
try{
const p=android?await browser.contexts()[0].newPage():await browser.newPage({viewport:{width:844,height:390},isMobile:true,hasTouch:true,deviceScaleFactor:3});
p.on('pageerror',e=>console.log(e.message));
p.on('console',m=>console.log(m.text().slice(0,240)));
await p.goto('http://127.0.0.1:5198/');
await p.waitForFunction(()=>window.result,null,{timeout:680000});
const r=await p.evaluate(()=>window.result);console.log('BENCH',JSON.stringify(r));
if(r.min!==8||r.active!==8||r.error)throw Error('invalid combat sample');
}finally{await browser.close()}