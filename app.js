'use strict'
const $=id=>document.getElementById(id), statusText=t=>$('status').textContent=t
let mode='focus', end=0, left=1500, last=0
const today=()=>new Date().toLocaleDateString('pt-BR')
let day=today(), saved=0
try{saved=Number(localStorage.getItem(day))||0}catch{}
function tick(){
 if(day!==today()){day=today();saved=0}
 if(end){
 const now=Date.now()
 if(mode==='focus'){saved+=Math.max(0,Math.min(end,now)-last);try{localStorage.setItem(day,saved)}catch{}}
 last=now;left=Math.max(0,Math.ceil((end-now)/1000))
 if(!left){end=0;$('start').textContent=mode==='focus'?'Fazer pausa':'Iniciar foco'}
 }
 $('clock').textContent=[Math.floor(left/60),left%60].map(x=>String(x).padStart(2,'0')).join(':')
 $('total').textContent='Hoje · '+Math.floor(saved/60000)+' min de foco'
}
function select(m){
 tick();mode=m;end=0;left=m==='focus'?1500:300
 for(const k of ['focus','rest'])$(k).setAttribute('aria-pressed',k===m)
 $('start').textContent=m==='focus'?'Iniciar foco':'Iniciar pausa';tick()
}
$('focus').onclick=()=>select('focus');$('rest').onclick=()=>select('rest');$('reset').onclick=()=>select(mode)
$('start').onclick=()=>{
 if(!left)select(mode==='focus'?'rest':'focus')
 if(end){tick();end=0;if(left)$('start').textContent='Continuar'}
 else{last=Date.now();end=last+left*1000;$('start').textContent='Pausar'}
}
tick();setInterval(tick,500)
const modal=$('modal')
function ask(title,body,ok='Entendi',url=''){
 if(modal.open)return Promise.resolve(false)
 $('title').textContent=title;$('body').textContent=body;$('ok').textContent=ok
 $('cancel').hidden=ok==='Entendi';$('url').hidden=!url;$('url').value=url
 modal.returnValue='';modal.showModal()
 return new Promise(resolve=>modal.onclose=()=>resolve(modal.returnValue==='ok'))
}
$('info').onclick=()=>ask('Como estudar em dupla','1. Convide uma pessoa de confiança e mantenha a aba aberta. O link vale enquanto a sala estiver aberta.\n\n2. Aceite a entrada após confirmar com sua dupla. Cada um escolhe se quer ligar a câmera. O microfone fica desligado.\n\n3. Inicie seu ciclo de 25 minutos e descanse por 5. Cada um controla seu próprio relógio. O total diário fica neste navegador.\n\nUse uma rede que permita conexão direta. O cronômetro também funciona sem companhia.')
const safety='Apenas para maiores de 18 anos. Use convites privados. Confirme a identidade da dupla por outro canal. A conexão direta pode revelar seu endereço IP à outra pessoa. Aponte a câmera para o caderno e esconda dados pessoais. A outra pessoa pode capturar a tela.'
$('privacy').onclick=()=>ask('Privacidade e segurança',safety+'\n\nO site não grava vídeo nem solicita áudio. GitHub Pages hospeda a página. PeerJS Cloud negocia a conexão e o STUN da Cloudflare ajuda os navegadores a se localizar. Esses serviços podem receber IP e dados técnicos. O tempo de foco é salvo apenas neste navegador.\n\nSaia imediatamente se houver abuso. Reporte o perfil no canal onde recebeu o convite. Não publique links de salas em fóruns.')
const target=/^#dupla=([0-9a-f-]{36})$/.exec(location.hash)?.[1]
let peer,conn,active=false,stream,outgoing,incoming,timeout,epoch=0
function show(id,s){$(id).srcObject=s||null;$(id).hidden=!s;$(id==='local'?'selfIcon':'inviteIcon').hidden=!!s}
function stop(){
 outgoing?.close();outgoing=null;stream?.getTracks().forEach(t=>t.stop());stream=null;show('local');$('cam').textContent='Ligar câmera'
 if(active&&conn?.open)conn.send('off')
}
function send(){
 if(!active||!stream||outgoing)return
 outgoing=peer.call(conn.peer,stream)
}
$('cam').onclick=async()=>{
 if(stream)return stop()
 const n=epoch
 if(!await ask('Ligar sua câmera?',active?'Sua dupla verá o vídeo agora. Não há áudio.':'Você verá uma prévia. Ao aceitar uma conexão, sua dupla também verá a imagem.','Ligar câmera')||n!==epoch)return
 $('cam').disabled=true
 try{
 const s=await navigator.mediaDevices.getUserMedia({audio:false,video:{width:{ideal:480},frameRate:{ideal:10,max:15}}})
 if(n!==epoch){s.getTracks().forEach(t=>t.stop());return}
 stream=s;stream.getVideoTracks()[0].onended=stop;show('local',s);$('cam').textContent='Desligar câmera';send()
 }catch{statusText('Câmera indisponível. Confira a permissão do navegador ou estude sem vídeo.')}
 finally{$('cam').disabled=false}
}
function leave(msg){
 epoch++;clearTimeout(timeout);active=false;stop()
 const p=peer;peer=conn=incoming=null;p?.destroy()
 if(modal.open)modal.close()
 $('exit').hidden=true;$('join').hidden=false;$('join').disabled=false
 $('join').textContent=target?'Pedir entrada':'Convidar alguém'
 $('other').textContent='Sua dupla';show('remote');statusText(msg)
}
function accept(){
 active=true;clearTimeout(timeout);$('join').hidden=true;$('other').textContent='Dupla conectada'
 statusText('Conexão aceita. Cada um controla sua câmera e seu tempo de foco.');if(target)send()
}
function listen(c){
 if(conn){c.close();return}
 clearTimeout(timeout);timeout=setTimeout(()=>{if(conn===c&&!active)leave('Tempo de espera esgotado. Tente novamente.')},60000)
 conn=c
 const fail=()=>{if(conn===c)leave('Conexão encerrada. A câmera foi desligada.')}
 c.on('close',fail);c.on('error',fail)
 c.on('open',async()=>{
 if(c!==conn)return
 if(!target){
 if(modal.open)modal.close()
 await new Promise(r=>setTimeout(r,100))
 if(c!==conn)return
 const yes=await ask('Alguém pediu para entrar',stream?'Sua câmera está ligada. Ao aceitar, você compartilhará seu vídeo. Confirme que é sua dupla.':'Confirme que sua dupla acabou de pedir entrada. Sua câmera está desligada.','Aceitar')
 if(c!==conn)return
 if(!yes)return leave('Entrada recusada. Crie outro convite para tentar de novo.')
 c.send('yes');accept()
 }
 })
 c.on('data',d=>{
 if(c!==conn)return
 if(d==='bye')return leave('Sua dupla saiu. A câmera foi desligada.')
 if(d==='yes'&&target&&!active){accept();c.send('ready')}
 if(d==='ready'&&active)send()
 if(d==='off'){incoming?.close();incoming=null;show('remote')}
 })
}
async function invite(){
 const link=location.origin+location.pathname+'#dupla='+peer.id
 if(await ask('Convite para sua dupla','Envie o link em particular e mantenha esta aba aberta.','Copiar link',link)){
 try{await navigator.clipboard.writeText(link);statusText('Link copiado. Aguardando sua dupla pedir entrada.')}
 catch{ask('Copie o link manualmente','Selecione o endereço e copie.','Entendi',link);$('url').select()}
 }
}
$('join').onclick=async()=>{
 if(peer)return invite()
 if(!await ask(target?'Entrar na sala':'Criar sala privada',safety+(stream?' Sua câmera está ligada e será transmitida quando a conexão for aceita.':''),'Tenho 18 anos ou mais'))return
 $('join').disabled=true;$('exit').hidden=false;statusText('Conectando à sala…')
 timeout=setTimeout(()=>leave('Não foi possível conectar. Confira o convite e tente outra rede.'),45000)
 const p=peer=new Peer(crypto.randomUUID(),{config:{iceServers:[{urls:'stun:stun.cloudflare.com:3478'}]}})
 p.on('error',e=>{if(peer===p&&!active)leave(e.type==='peer-unavailable'?'Convite indisponível. Peça um novo link.':'Falha de conexão. Tente novamente ou use outra rede.')})
 p.on('open',()=>{
 if(p!==peer)return
 if(target){statusText('Aguardando a confirmação de entrada…');listen(p.connect(target,{reliable:true}))}
 else{clearTimeout(timeout);$('join').disabled=false;$('join').textContent='Ver convite';statusText('Aguardando sua dupla…');invite()}
 })
 p.on('connection',c=>{if(peer===p&&!target&&!conn)listen(c);else c.close()})
 p.on('call',call=>{
 if(p!==peer||!active||call.peer!==conn?.peer){call.close();return}
 incoming?.close();incoming=call
 call.on('stream',s=>{if(incoming===call&&active)show('remote',s)})
 call.on('close',()=>{if(incoming===call)show('remote')})
 call.answer()
 })
}
if(target){$('join').textContent='Pedir entrada';statusText('Você recebeu um convite. Peça entrada para estudar com sua dupla.')}
$('exit').onclick=()=>{
 if(conn?.open)conn.send('bye')
 leave('Você saiu. A câmera foi desligada.')
}
window.addEventListener('pagehide',()=>leave('Sala encerrada.'))

