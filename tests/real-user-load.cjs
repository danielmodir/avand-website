/* Loopback-only, bounded GET benchmark. 10,000 requests != 10,000 simultaneous users. */
const http=require('node:http'),https=require('node:https'),fs=require('node:fs');
const base=new URL(process.env.LOAD_TEST_URL||'http://127.0.0.1:8750');
if(!['127.0.0.1','localhost','[::1]'].includes(base.hostname))throw Error('Load test must target loopback');
const total=Number(process.env.LOAD_REQUESTS||10000),concurrency=Number(process.env.LOAD_CONCURRENCY||32);
if(!Number.isInteger(total)||total<1||total>10000||!Number.isInteger(concurrency)||concurrency<1||concurrency>64)throw Error('Bounded test: <=10000 GETs and <=64 concurrent requests');
const transport=base.protocol==='https:'?https:http,agent=base.protocol==='https:'?new https.Agent({keepAlive:true,maxSockets:concurrency}):new http.Agent({keepAlive:true,maxSockets:concurrency});
const latencies=[],statuses={},errors={};let cursor=0,bytes=0;
function get(path){return new Promise(resolve=>{const start=performance.now();const request=transport.get(new URL(path,base),{agent,timeout:5000},response=>{let size=0;response.on('data',chunk=>size+=chunk.length);response.on('end',()=>resolve({ms:performance.now()-start,status:response.statusCode,bytes:size}));response.on('error',error=>resolve({ms:performance.now()-start,error:error.code||error.message}))});request.on('timeout',()=>request.destroy(Error('timeout')));request.on('error',error=>resolve({ms:performance.now()-start,error:error.code||error.message}))})}
(async()=>{
const warm=await get('/api/v1/calendar/occasions?year=1405');if(warm.status!==200)throw Error('Calendar warmup failed: '+JSON.stringify(warm));
const started=performance.now();await Promise.all(Array.from({length:concurrency},async()=>{while(cursor<total){const id=cursor++;const result=await get(id%10===0?'/api/v1/calendar/occasions?year=1405':'/health');latencies.push(result.ms);bytes+=result.bytes||0;if(result.error)errors[result.error]=(errors[result.error]||0)+1;else statuses[result.status]=(statuses[result.status]||0)+1;}}));
agent.destroy();latencies.sort((a,b)=>a-b);const durationMs=performance.now()-started;
const report={date:'2026-12-14',profile:'isolated Django SQLite/locmem; throttling disabled only in load_test profile',server:process.env.LOAD_SERVER_LABEL||'Django runserver default backlog',requests:latencies.length,concurrency,mix:'90% health, 10% cached calendar year',statuses,errors,bytes,durationMs:Math.round(durationMs),requestsPerSecond:+(latencies.length/(durationMs/1000)).toFixed(1),p50Ms:+latencies[Math.floor(latencies.length*.5)].toFixed(1),p95Ms:+latencies[Math.floor(latencies.length*.95)].toFixed(1),p99Ms:+latencies[Math.floor(latencies.length*.99)].toFixed(1),limitation:'Does not establish 10,000 simultaneous-user, SMTP, private API or production MySQL capacity'};
fs.mkdirSync('docs/qa',{recursive:true});fs.writeFileSync('docs/qa/real-user-load-2026-12-14.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));if(Object.keys(errors).length||Object.keys(statuses).some(status=>status!=='200'))process.exitCode=1;
})().catch(error=>{agent.destroy();console.error(error);process.exit(1)});
