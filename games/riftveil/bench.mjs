import {createServer} from 'node:http';
import {writeFileSync} from 'node:fs';
createServer((req,res)=>{
 const msg=decodeURIComponent(req.url.slice(1));console.log(msg.slice(0,1100));
 res.setHeader('Access-Control-Allow-Origin','*');res.end("ok");
 if(msg.startsWith("Starting"))writeFileSync('/tmp/started','ok');
 if(msg.startsWith("BENCH ")){let r=JSON.parse(msg.slice(6));process.exit(r.min===8&&r.active===8&&!r.error?0:1)}
 if(msg.startsWith("ERR"))process.exit(1)
}).listen(5199,"127.0.0.1")
setTimeout(()=>process.exit(1),780000);setTimeout(()=>{import("node:fs").then(fs=>{if(!fs.existsSync('/tmp/started'))process.exit(1)})},125000)