// Tonavia Online · transporte WebSocket opcional, separado del modo local/P2P.
// La sala autentica los dos roles. El jugador conserva la autoridad sobre su propio progreso.
(function(root) {
  'use strict';
  const G=root.G, enabled=root.__TONAVIA_ONLINE===true;
  const O=G.online={enabled,visible:j=>!enabled||!j.onlineAusente};
  if(!enabled)return;
  const PROTO='tonavia-v1', KEY='tonavia_online_key_v1', OTHER={oli:'lali',lali:'oli'}, NAME={oli:'Oli',lali:'Lali'};
  let key='', socket=null, hello=null, presence=null, worlds=[], early=[], game=null, ready=false, stopped=false;
  let rev=0, pending=null, lastSave='', savedAt=0, lastSend=0, lastPong=0, nextTry=0, delay=800, saveError=false;
  let acc=0, pKey='', sKey='', nSan=0, playerKey='', hostRole=null, peerSession=null, clockAcc=0, resolveFirst, retryTimer;
  const doc=root.document;
  function access() {
    try {
      const h=root.location.hash.match(/^#acceso=([a-f0-9]{64})$/);
      if(h){key=h[1];try{root.localStorage.setItem(KEY,key);}catch{} root.history.replaceState(null,'',root.location.pathname);return;}
      key=root.localStorage.getItem(KEY)||'';
    }catch{}
  }
  function overlay(message, mode) {
    let box=doc.getElementById('online-overlay');
    if(!box){
      box=doc.createElement('section');box.id='online-overlay';box.setAttribute('role','dialog');
      box.style.cssText='position:fixed;inset:0;z-index:10000;display:flex;flex-direction:column;justify-content:center;align-items:center;gap:14px;padding:24px;background:#2a1a28;color:#fff4dc;text-align:center;overflow:auto;touch-action:pan-y';
      doc.body.appendChild(box);
    }
    box.hidden=false;box.style.display='flex';box.replaceChildren();
    const h=doc.createElement('h1');h.textContent='Tonavia Online';h.style.cssText='color:#f7d54a;margin:0;font-size:28px';box.appendChild(h);
    const p=doc.createElement('p');p.textContent=message;p.setAttribute('role','status');p.style.maxWidth='320px';box.appendChild(p);
    const button=(label,action)=>{const b=doc.createElement('button');b.type='button';b.textContent=label;b.style.cssText='min-height:44px;padding:12px 20px;border-radius:8px;border:0;background:#f7d54a;color:#2a1b30;font-weight:700;font-size:16px';b.addEventListener('click',action);box.appendChild(b);};
    if(mode==='key'){
      const input=doc.createElement('input');input.type='password';input.placeholder='Clave privada de acceso';input.autocomplete='off';input.setAttribute('aria-label','Clave privada de acceso');input.style.cssText='font-size:16px;padding:12px;width:min(100%,320px);border:1px solid #e8b83a;border-radius:8px;touch-action:auto;user-select:text;-webkit-user-select:text';box.appendChild(input);
      button('Entrar',()=>{const v=input.value.trim().split('#acceso=').pop();if(!/^[a-f0-9]{64}$/.test(v)){p.textContent='La clave no tiene el formato correcto.';return;}root.location.hash='acceso='+v;root.location.reload();});
    } else if(mode==='error')button('Reintentar',()=>root.location.reload());
    if(mode==='error'||mode==='key'){
      button('Usar otro acceso',()=>{try{root.localStorage.removeItem(KEY);}catch{} root.location.href=root.location.pathname;});
      const a=doc.createElement('a');a.textContent='Volver al juego local';a.href='https://oliiveer18.github.io/Tonavia-/';a.style.color='#f7d54a';box.appendChild(a);
    }
  }
  function clearOverlay(){const el=doc.getElementById('online-overlay');if(el)el.style.display='none';}
  function emit(m){if(!socket||socket.readyState!==1||socket.bufferedAmount>3_000_000)return false;try{socket.send(JSON.stringify(m));return true;}catch{return false;}}
  const packet=m=>emit({t:'game',data:m});
  function stop(message){stopped=true;ready=false;root.clearTimeout(retryTimer);if(socket)try{socket.close();}catch{} overlay(message,'error');if(game)game.aviso();}
  function absent(){
    if(!game)return;
    const j=game.est.jugadores[OTHER[game.me]];
    G.red.soltar(game.est,OTHER[game.me]);j.onlineAusente=true;
    if(G.santuario&&G.santuario.visita)G.santuario.visita.soltar(game.est,OTHER[game.me]);
  }
  function incoming(m){
    if(!game){if(early.length<100)early.push(m);return;}
    if(m.t!=='game'||m.from!==OTHER[game.me]||!m.data)return;
    const data=m.data,id=OTHER[game.me],j=game.est.jugadores[id];
    const applied=offline.recibir(game.est,id,data);
    if(!data.k&&applied)j.onlineAusente=false;
  }
  function sync(force){
    if(!game||!presence)return;
    const {est,me}=game, ag=G.agentes&&G.agentes.red;
    if(ag&&worlds.length){ag.conectar(est,'invitado');for(const m of worlds)ag.recibir(est,m);force=true;}
    worlds=[];
    const actual=presence.host;
    if(ag&&(force||hostRole!==actual))ag.conectar(est,actual===me?'anfitrion':'invitado');
    hostRole=actual;
    const nextPeer=presence.sessions&&presence.sessions[OTHER[me]]||null;
    if(!nextPeer||peerSession!==nextPeer)absent();peerSession=nextPeer;
    if(Number.isFinite(presence.clock))est.reloj=Math.max(est.reloj,presence.clock);
    ready=true;delay=800;lastPong=Date.now();clearOverlay();game.aviso();
    pKey=sKey=playerKey='';nSan=0;
    for(const m of early.splice(0))incoming(m);
    // Progreso primero: los portales dependen de él. Posición antes del Santuario.
    broadcast(true);
  }
  function receive(m){
    if(m.t==='hello'){
      if(m.protocol!==1||!OTHER[m.role]||!Number.isInteger(m.seed)||!Number.isInteger(m.rev)){stop('La versión del servidor no es compatible.');return;}
      if(game&&(m.role!==game.me||m.seed!==game.est.semilla)){stop('La sala ha cambiado. Vuelve a abrir la partida.');return;}
      if(game&&m.rev!==rev){
        if(pending&&m.saveId===pending.id&&m.rev===rev+1){rev=m.rev;lastSave=pending.text;pending=null;}
        else{stop('Tu personaje tiene un guardado más reciente. Recarga para proteger tu progreso.');return;}
      }else rev=m.rev;
      hello=m;worlds=[];presence=null;early=[];return;
    }
    if(m.t==='world'){if(m.data)worlds.push(m.data);return;}
    if(m.t==='presence'&&hello){
      presence=m;lastPong=Date.now();
      if(game){sync(!ready);save(true);}
      else if(resolveFirst){const f=resolveFirst;resolveFirst=null;f(hello);}
      return;
    }
    if(m.t==='game'){incoming(m);return;}
    if(m.t==='pong'){lastPong=Date.now();return;}
    if(m.t==='clock'&&game&&hostRole!==game.me&&Number.isFinite(m.value)&&m.value>=0){game.est.reloj=m.value;return;}
    if(m.t==='saved'&&pending&&m.id===pending.id&&m.rev===rev+1){
      rev=m.rev;lastSave=pending.text;pending=null;savedAt=Date.now();saveError=false;if(game)game.aviso();return;
    }
    if(m.t==='conflict'){stop('Se encontró un guardado más reciente. Recarga para no sobrescribirlo.');return;}
    if(m.t==='save-error'){pending=null;saveError=true;lastSend=Date.now();if(game)game.aviso();}
  }
  function connect(){
    if(stopped)return;
    ready=false;hello=null;presence=null;worlds=[];early=[];
    const href=(root.location.protocol==='https:'?'wss:':'ws:')+'//'+root.location.host+'/api/ws';
    const ws=new root.WebSocket(href,[PROTO,'key.'+key]);socket=ws;
    const timeout=root.setTimeout(()=>{if(socket===ws&&!ready&&!presence)ws.close();},12000);
    ws.addEventListener('message',e=>{if(socket!==ws)return;try{receive(JSON.parse(e.data));}catch{stop('El servidor envió datos no válidos.');}});
    ws.addEventListener('close',e=>{
      root.clearTimeout(timeout);if(socket!==ws||stopped)return;
      ready=false;socket=null;absent();if(game&&G.agentes&&G.agentes.red)G.agentes.red.conectar(game.est,null);
      if(e.code===4001){stop('Este personaje se abrió en otro dispositivo.');return;}
      if(!game){stop('No se pudo abrir la sala. Comprueba tu enlace privado y la conexión.');return;}
      overlay('Reconectando… El juego está en pausa para proteger tu progreso.');game.aviso();
      nextTry=Date.now()+delay;retryTimer=root.setTimeout(connect,delay);delay=Math.min(10000,delay*2);
    });
    ws.addEventListener('error',()=>{});
  }
  O.prepare=()=>{
    access();
    if(!/^[a-f0-9]{64}$/.test(key)){
      overlay('Abre tu enlace privado de Oli o Lali, o introduce tu clave.','key');
      return new Promise(()=>{});
    }
    overlay('Conectando con vuestro mundo privado…');
    return new Promise(resolve=>{resolveFirst=resolve;connect();});
  };
  O.fail=message=>stop(message);
  O.restore=(h,motor)=>{
    const est=motor.crear(h.seed);
    // El guardado del servidor contiene sólo los datos de este personaje.
    if(h.save){
      if(h.save.v!==G.guardado.VERSION||!h.save.jugadores||!h.save.jugadores[h.role]||
        !G.guardado.restaurar(est,h.save))return null;
    }
    if(Number.isFinite(h.clock))est.reloj=Math.max(est.reloj,h.clock);
    const j=est.jugadores[OTHER[h.role]];j.onlineAusente=true;
    return {est,d:h.save,estado:h.save?'cargada':'nueva'};
  };
  O.canPlay=()=>ready&&!stopped;
  O.role=()=>hello&&hello.role;
  O.visible=j=>!j.onlineAusente;
  function snapshot() {
    const d=G.guardado.serializar(game.est,{sinPoblaciones:2}), me=game.me, other=OTHER[me];
    delete d.jugadores[other];
    Object.values(d.dim||{}).forEach(s=>{if(s&&typeof s==='object'){
      if(s.jugadores)delete s.jugadores[other];if(s.marcas)delete s.marcas[other];
    }});
    return d;
  }
  function save(force){
    if(!game||!ready||stopped)return false;
    const now=Date.now();
    if(pending){
      // Si se perdió el ACK, se reenvía el mismo id (idempotente) tras reconectar.
      if(force||now-lastSend>6000){lastSend=now;return emit(pending.message);}
      return false;
    }
    if(!force&&now-lastSend<4000)return false;
    const data=snapshot(),text=JSON.stringify(data);
    if(text===lastSave)return true;
    if(text.length>1_500_000){stop('La partida supera el tamaño de guardado online permitido. No se ha sobrescrito.');return false;}
    if(now-lastSend<1100)return false;
    const id=root.crypto.randomUUID().replace(/-/g,'');
    const message={t:'save',rev,id,data};
    if(!emit(message))return false;
    pending={text,id,message};lastSend=now;return true;
  }
  O.save=save;
  function broadcast(force){
    if(!game||!ready||!presence)return;
    const {est,me}=game;
    const peer=presence.roles.includes(OTHER[me]);
    if(peer){
      const prG=G.red.progreso(est,me), pr=JSON.stringify(prG);
      if(force||pr!==pKey){if(packet(prG))pKey=pr;}
      const pos=G.red.resumen(est,me), p=JSON.stringify(pos);
      if(force||p!==playerKey){if(packet(pos))playerKey=p;}
      if(G.santuario&&G.santuario.visita&&(force||++nSan%10===0)){
        const san=G.santuario.visita.snapshot(est,me),s=JSON.stringify(san);
        if(force||s!==sKey){if(packet(san))sKey=s;}
      }
    }
    if(G.agentes&&G.agentes.red)G.agentes.red.salida(est,0.1).forEach(packet);
    clockAcc+=0.1;if(hostRole===me&&(force||clockAcc>=2)){clockAcc=0;emit({t:'clock',value:Math.round(est.reloj*10)/10});}
  }
  const offline=G.redPeer;
  G.redPeer={
    OTRO:OTHER,rolGuardado:()=>O.role(),activo:()=>!!game,codigo:()=>null,
    sufijo(){
      if(!game)return '';
      if(!ready)return ' · Reconectando';
      const other=OTHER[game.me];
      return ' · '+(presence&&presence.roles.includes(other)?'con '+NAME[other]:'Online · solo')+(saveError?' · guardado pendiente':pending?' · guardando':savedAt?' · guardado':'');
    },
    iniciar({me,est,aviso}){
      if(game||!hello||me!==hello.role)return;
      game={me,est,aviso};rev=hello.rev;
      lastSave=hello.save?JSON.stringify(hello.save):'';savedAt=hello.save?Date.now():0;
      const b=doc.getElementById('partidas');if(b)b.hidden=true;
      for(const id of ['partidas-btn','ebtn','mbtn','cbtn']){const el=doc.getElementById(id);if(el)el.hidden=true;}
      sync(true);save(true);
      root.addEventListener('visibilitychange',()=>{
        if(doc.visibilityState==='hidden')save(true);
        else if(ready){emit({t:'ping'});lastPong=Date.now();}else if(!stopped&&!socket&&Date.now()>=nextTry){root.clearTimeout(retryTimer);connect();}
      });
      // Heartbeat independiente del render: Safari puede detener requestAnimationFrame.
      root.setInterval(()=>{
        if(stopped||!ready)return;
        if(Date.now()-lastPong>25000){try{socket.close();}catch{}return;}
        emit({t:'ping'});
        if(pending&&Date.now()-lastSend>6000)save(true);
      },8000);
    },
    tick(dt){if(!ready||stopped)return;acc+=dt;if(acc<0.1)return;acc=0;broadcast(false);},
    parar(){stopped=true;ready=false;root.clearTimeout(retryTimer);if(socket)socket.close();},
    crear:offline.crear
  };
})(typeof window!=='undefined'?window:globalThis);
