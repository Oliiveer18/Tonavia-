import { Miniflare, convertV4MiniflareOptions, Log, LogLevel } from 'miniflare';
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
const base=new URL('.',import.meta.url), env={OLI_KEY:'a'.repeat(64),LALI_KEY:'b'.repeat(64)};
const mf=new Miniflare(convertV4MiniflareOptions({cf:false,name:'tonavia-online',host:'127.0.0.1',log:new Log(LogLevel.INFO),logRequests:true,
  modules:['worker.mjs','protocol.mjs'].map(f=>({type:'ESModule',path:new URL(f,base).pathname})),
  modulesRoot:base.pathname,compatibilityDate:'2026-01-01',bindings:env,
  durableObjects:{ROOM:{className:'TonaviaRoom',useSQLite:true}},durableObjectsPersist:false,
  serviceBindings:{ASSETS:async()=>new Response(await readFile(new URL('../dist/online/index.html',base)),{headers:{'Content-Type':'text/html; charset=utf-8'}})}}));
try {
  const url=await mf.ready;
  const r=await mf.dispatchFetch(String(new URL('/api/ws',url)),{headers:{Upgrade:'websocket',Origin:url.origin,'Sec-WebSocket-Protocol':'tonavia-v1, key.'+env.OLI_KEY}});
  console.log('Prueba HTTP upgrade:',r.status,r.status===101?'OK':await r.text());
  if(r.webSocket){r.webSocket.accept();r.webSocket.close(1000,'Test');}
  const code=await new Promise((resolve,reject)=>{
    const p=spawn('python3',[new URL('test-browser.py',base).pathname,String(url)],{stdio:'inherit'});
    p.on('error',reject);p.on('exit',resolve);
  });
  if(code)process.exitCode=code;
}finally{await mf.dispose();}
