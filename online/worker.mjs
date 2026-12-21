import { DurableObject } from 'cloudflare:workers';
import { PROTOCOL, ROLES, parse, roleFor, validSave, packetKind } from './protocol.mjs';
const json=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
const id=()=>crypto.randomUUID().replace(/-/g,'');
const send=(ws, data)=>{ try { if(ws.readyState===1) ws.send(JSON.stringify(data)); } catch {} };
const authError=()=>json({error:'Acceso privado no válido'},403);
export default {
  async fetch(request,env) {
    const url=new URL(request.url);
    if(url.pathname==='/api/health') return json({service:'tonavia-online',protocol:1});
    if(url.pathname==='/api/ws') {
      if(request.method!=='GET'||request.headers.get('Upgrade')?.toLowerCase()!=='websocket') return json({error:'WebSocket requerido'},426);
      const origin=request.headers.get('Origin');
      if(origin && origin!==url.origin) return authError();
      const role=roleFor(request.headers.get('Sec-WebSocket-Protocol'),env);
      if(!role) return authError();
      const headers=new Headers(request.headers);
      headers.set('x-tonavia-role',role);
      headers.set('Sec-WebSocket-Protocol',PROTOCOL); // no enviar ni persistir la clave
      return env.ROOM.get(env.ROOM.idFromName('tonavia-private-v1')).fetch(new Request(request,{headers}));
    }
    if(url.pathname.startsWith('/api/')) return json({error:'No encontrado'},404);
    return env.ASSETS.fetch(request);
  }
};
export class TonaviaRoom extends DurableObject {
  constructor(ctx,env) {
    super(ctx,env); this.sql=ctx.storage.sql;
    this.sql.exec('CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS chunks (k TEXT NOT NULL, n INTEGER NOT NULL, v TEXT NOT NULL, PRIMARY KEY(k,n))');
    let seed=this.meta('seed');
    if(seed===null) {seed=String(crypto.getRandomValues(new Uint32Array(1))[0]);this.setMeta('seed',seed);}
    this.seed=Number(seed);
    this.clock=Number(this.meta("clock")||0);this.clockWrite=0;
    this.rate=new WeakMap();
  }
  meta(k) {return this.sql.exec('SELECT v FROM meta WHERE k=?',k).toArray()[0]?.v??null;}
  setMeta(k,v) {this.sql.exec('INSERT INTO meta(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v',k,String(v));}
  read(k) {
    const chunks=this.sql.exec('SELECT v FROM chunks WHERE k=? ORDER BY n',k).toArray();
    if(!chunks.length)return null;
    return JSON.parse(chunks.map(x=>x.v).join(''));
  }
  write(k,value) {
    const text=JSON.stringify(value);
    this.ctx.storage.transactionSync(()=>{
      this.sql.exec('DELETE FROM chunks WHERE k=?',k);
      for(let i=0,n=0;i<text.length;i+=100000,n++)this.sql.exec('INSERT INTO chunks(k,n,v) VALUES(?,?,?)',k,n,text.slice(i,i+100000));
    });
  }
  clients() {
    return this.ctx.getWebSockets().filter(ws=>ws.readyState===1&&ws.deserializeAttachment()?.active);
  }
  role(ws) {return ws.deserializeAttachment()?.role;}
  host() {
    return this.clients().sort((a,b)=>a.deserializeAttachment().since-b.deserializeAttachment().since||
      this.role(a).localeCompare(this.role(b)))[0]||null;
  }
  presence() {
    const host=this.host(), clients=this.clients(), roles=clients.map(ws=>this.role(ws));
    const sessions=Object.fromEntries(clients.map(ws=>[this.role(ws),ws.deserializeAttachment().session]));
    for(const ws of clients)send(ws,{t:'presence',host:host?this.role(host):null,roles,sessions,clock:this.clock});
  }
  broadcast(ws, data) {
    for(const other of this.clients())if(other!==ws)send(other,data);
  }
  async fetch(request) {
    const role=request.headers.get('x-tonavia-role');
    if(!ROLES.includes(role))return authError();
    const [client,server]=Object.values(new WebSocketPair());
    for(const old of this.clients())if(this.role(old)===role) {
      const data=old.deserializeAttachment();old.serializeAttachment({...data,active:false});
      try{old.close(4001,'Sesión abierta en otro dispositivo');}catch{}
    }
    this.ctx.acceptWebSocket(server,[role]);
    server.serializeAttachment({active:true,role,since:Date.now(),session:id()});
    const save=this.read('save:'+role);
    send(server,{t:'hello',protocol:1,role,seed:this.seed,save:save?.data??null,rev:save?.rev??0,saveId:save?.id??null,clock:this.clock});
    // El último estado común de cada dimensión sobrevive al reinicio o hibernación del objeto.
    for(const row of this.sql.exec("SELECT DISTINCT k FROM chunks WHERE k LIKE 'world:%' ORDER BY k").toArray()) {
      const packet=this.read(row.k);if(packet)send(server,{t:'world',data:packet});
    }
    this.presence();
    return new Response(null,{status:101,webSocket:client,headers:{'Sec-WebSocket-Protocol':PROTOCOL}});
  }
  webSocketMessage(ws,text) {
    if(!this.clients().includes(ws))return;
    const now=Date.now(),r=this.rate.get(ws)||{at:now,n:0,save:0,world:0};
    if(now-r.at>=1000){r.at=now;r.n=0;} r.n++;this.rate.set(ws,r);
    if(r.n>50){try{ws.close(4008,'Demasiados mensajes');}catch{}return;}
    const m=parse(text);if(!m)return;
    const role=this.role(ws);
    if(m.t==='ping'){send(ws,{t:'pong'});return;}
    if(m.t==='clock'){
      if(this.host()!==ws||!Number.isFinite(m.value)||m.value<0||m.value>=1e9)return;
      this.clock=Math.max(this.clock,m.value);
      if(now-this.clockWrite>=15000){this.setMeta('clock',this.clock);this.clockWrite=now;}
      this.broadcast(ws,{t:'clock',value:this.clock});
      return;
    }
    if(m.t==='save') {
      if(!validSave(m,role,this.seed)){send(ws,{t:'save-error',error:'Guardado no válido'});return;}
      const old=this.read('save:'+role);
      if(old?.id===m.id){send(ws,{t:'saved',id:m.id,rev:old.rev});return;}
      if(m.rev!==(old?.rev??0)){send(ws,{t:'conflict'});return;}
      if(now-r.save<1000){send(ws,{t:'save-error',error:'Guardado demasiado frecuente'});return;}
      r.save=now;
      try {
        this.write('save:'+role,{rev:m.rev+1,id:m.id,data:m.data});
        if(this.host()===ws){this.clock=Math.max(this.clock,m.data.reloj);this.setMeta('clock',this.clock);this.clockWrite=now;}
        send(ws,{t:'saved',id:m.id,rev:m.rev+1});
      } catch {send(ws,{t:'save-error',error:'No se pudo guardar; se reintentará'});}
      return;
    }
    if(m.t!=='game')return;
    const kind=packetKind(m.data,role,this.host()===ws);
    if(!kind)return;
    if(kind==='world'){
      const key='world:'+(m.data.k==='ag'?'tonavia':m.data.d);
      // Limita el número de mundos y persiste a un máximo de un envío por segundo.
      if(now-r.world<750)return;
      r.world=now;
      const keys=this.sql.exec("SELECT DISTINCT k FROM chunks WHERE k LIKE 'world:%'").toArray().map(x=>x.k);
      if(keys.length>=32&&!keys.includes(key))return;
      try{this.write(key,m.data);}catch{/* Se mantiene la sesión, el siguiente envío podrá actualizar el checkpoint */}
    }
    this.broadcast(ws,{t:'game',from:role,data:m.data});
  }
  webSocketClose(ws,code,reason) {
    const a=ws.deserializeAttachment();if(a)ws.serializeAttachment({...a,active:false});
    try{ws.close(code===1006?1000:code,code===1006?'':reason);}catch{}
    this.presence();
  }
  webSocketError(ws){this.webSocketClose(ws,1011,'Conexión interrumpida');}
}
