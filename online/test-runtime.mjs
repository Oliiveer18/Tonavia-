import assert from 'node:assert/strict';
import { Miniflare, convertV4MiniflareOptions } from 'miniflare';
const env={OLI_KEY:'a'.repeat(64),LALI_KEY:'b'.repeat(64)};
const mf=new Miniflare(convertV4MiniflareOptions({cf:false,modules:['worker.mjs','protocol.mjs'].map(f=>({type:'ESModule',path:new URL(f,import.meta.url).pathname})),modulesRoot:new URL('.',import.meta.url).pathname,
  compatibilityDate:'2026-01-01',bindings:env,durableObjects:{ROOM:{className:'TonaviaRoom',useSQLite:true}},
  durableObjectsPersist:false}));
function next(ws,pred,ms=8000){
  return new Promise((resolve,reject)=>{
    const t=setTimeout(()=>{ws.removeEventListener('message',on);reject(new Error('Tiempo agotado esperando mensaje'));},ms);
    function on(e){const m=JSON.parse(e.data);if(pred(m)){clearTimeout(t);ws.removeEventListener('message',on);resolve(m);}}
    ws.addEventListener('message',on);
  });
}
async function connect(token){
  const res=await mf.dispatchFetch('http://localhost/api/ws',{headers:{Upgrade:'websocket','Sec-WebSocket-Protocol':'tonavia-v1, key.'+token}});
  assert.equal(res.status,101);const ws=res.webSocket;assert(ws);
  const hello=next(ws,m=>m.t==='hello'),presence=next(ws,m=>m.t==='presence');
  ws.accept(); return {ws,hello:await hello,presence:await presence};
}
const send=(c,m)=>c.ws.send(JSON.stringify(m));
try{
  const bad=await mf.dispatchFetch('http://localhost/api/ws',{headers:{Upgrade:'websocket','Sec-WebSocket-Protocol':'tonavia-v1, key.'+'c'.repeat(64)}});
  assert.equal(bad.status,403);
  const o=await connect(env.OLI_KEY),pO=next(o.ws,m=>m.t==='presence'&&m.roles.includes('lali'));
  const l=await connect(env.LALI_KEY);await pO;
  assert.equal(o.hello.role,'oli');assert.equal(l.hello.role,'lali');assert.equal(o.hello.seed,l.hello.seed);assert.equal(l.presence.host,'oli');
  const pos={v:1,id:'oli',mapa:'albanota',x:10,y:15,dir:'down'};
  const rel=next(l.ws,m=>m.t==='game'&&m.from==='oli');send(o,{t:'game',data:pos});assert.deepEqual((await rel).data,pos);
  const own={t:'save',rev:0,id:'1'.repeat(32),data:{v:2,semilla:o.hello.seed,reloj:3,jugadores:{oli:{mapa:'albanota',x:10,y:15,brillos:123}},dim:{}}};
  const ack=next(o.ws,m=>m.t==='saved');send(o,own);assert.equal((await ack).rev,1);
  const dup=next(o.ws,m=>m.t==='saved');send(o,own);assert.equal((await dup).rev,1);
  const badSave=next(l.ws,m=>m.t==='save-error');send(l,own);await badSave;
  const stale=next(o.ws,m=>m.t==='conflict');send(o,{...own,id:'2'.repeat(32)});await stale;
  const left=next(l.ws,m=>m.t==='presence'&&m.host==='lali');o.ws.close(1000,'Test');await left;
  const o2=await connect(env.OLI_KEY);assert.equal(o2.hello.rev,1);assert.equal(o2.hello.save.jugadores.oli.brillos,123);assert.equal(o2.presence.host,'lali');
  const repl=next(o2.ws,m=>m.t==='presence'&&m.roles.includes('lali'));const l2=await connect(env.LALI_KEY);await repl;
  const ownL={t:'save',rev:0,id:'3'.repeat(32),data:{v:2,semilla:l2.hello.seed,reloj:3,jugadores:{lali:{mapa:'albanota',x:20,y:25,brillos:456}},dim:{}}};
  const ackL=next(l2.ws,m=>m.t==='saved');send(l2,ownL);assert.equal((await ackL).rev,1);
  o2.ws.close(1000,'Test');l2.ws.close(1000,'Test');
  console.log('Runtime real de Durable Objects (local): autorización, semilla, relay, guardados separados, ACK idempotente, conflicto, cambio de anfitrión y reconexión OK');
}finally{await mf.dispose();}
