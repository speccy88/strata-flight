import {icon} from './icons.js'
import {Flight} from './sim.js'
import {missions} from './mine.js'
import {Controls,connectedPad} from './input.js'
import {drawMap} from './map.js'
import {drawHUD} from './hud.js'
import {Sound} from './sound.js'
import {initGraphics} from './view.js'

const $=s=>document.getElementById(s),panel=$('panel'),nav=$('mainNav'),sound=new Sound()
const fmt=n=>String(n).padStart(2,'0')
let prefs={lamp:true,difficulty:'normal',quality:'auto',music:45,effects:80,muted:false,sensitivity:100,invert:false,auto:true,assist:true,cockpit:true,stats:false,shake:true}
let progress={unlocked:0,best:[0,0,0,0]}
try{
 const data=JSON.parse(localStorage.getItem('strata-profile-v1'))
 if(data?.prefs)Object.assign(prefs,data.prefs)
 if(data?.progress)progress=data.progress
 if(progress.best[2])progress.unlocked=Math.max(3,progress.unlocked)
}catch{}
function save(){try{localStorage.setItem('strata-profile-v1',JSON.stringify({prefs,progress}))}catch{}}
let mode='home',sim,view,graphics,index=0,last=0,fps=0,sec=0,frames=0,scoreCarry=0
const controls=new Controls(prefs,action,()=>mode==='play')
document.querySelectorAll('[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon))
function audio(){
 sound.setVolume(prefs.muted?0:prefs.music/100,prefs.muted?0:prefs.effects/100)
 const el=document.querySelector('[data-action=sound]')
 el.innerHTML=icon(prefs.muted?'mute':'speaker');el.setAttribute('aria-label',prefs.muted?'Unmute sound':'Mute sound')
}
audio()
function full(){
 const btn=document.querySelector('[data-action=fullscreen]')
 btn.hidden=!document.fullscreenEnabled&&!document.webkitFullscreenEnabled
 const on=document.fullscreenElement||document.webkitFullscreenElement
 btn.innerHTML=icon(on?'shrink':'expand');btn.setAttribute('aria-label',on?'Exit fullscreen':'Enter fullscreen')
}
full();document.addEventListener('fullscreenchange',full);document.addEventListener('webkitfullscreenchange',full)
function volumeGesture(e){
 if(e.type==='pointerdown'&&mode!=='play')controls.mode(e.pointerType!=='mouse')
 sound.unlock()
}
addEventListener('pointerdown',volumeGesture,{passive:true})
addEventListener('keydown',volumeGesture)
function state(name){
 mode=name;document.body.dataset.state=name
 const menu=name==='home',playing=name==='play',loading=name==='loading'
 $('backdrop').hidden=!!sim
 $('screen').hidden=playing||loading
 $('screen').classList.toggle('sub',!menu)
 panel.hidden=menu||playing||loading
 panel.className=''
 $('loading').hidden=!loading
 $('inflight').hidden=!playing
 $('space').hidden=!sim
 if(!playing){
  controls.reset()
  if(document.pointerLockElement)document.exitPointerLock?.()
 }
 if(name==='home')sound.setScene('menu')
 else if(playing)sound.setScene(sim.escape?'escape':'play')
 else sound.setScene(['win','dead'].includes(name)?name:'pause')
 panel.scrollTop=0
}
function home(){
 sim=null;state('home')
 const items=[['new','play','New game'],['missions','missions','Missions'],['controls','gamepad','Controls'],['settings','settings','Settings']]
 nav.innerHTML=items.map(([id,i,label])=>'<button class="menuButton" data-action="'+id+'">'+icon(i)+label+'</button>').join('')
 select(0)
 for(const [i,node] of [...nav.children].entries()){
  node.onpointerenter=e=>{if(e.pointerType!=='touch')select(i)}
  node.onfocus=()=>select(i)
 }
}
function select(i){
 index=(i+nav.children.length)%nav.children.length
 for(const [j,n] of [...nav.children].entries())n.classList.toggle('active',j===index)
}
function top(title,sub='',back='back'){
 return '<div class="titlebar"><div>'+(sub?'<div class="eyebrow">'+sub+'</div>':'')+'<h2>'+title+'</h2></div><button class="tiny" aria-label="Back" data-action="'+back+'">'+icon('close')+'</button></div>'
}
function btn(action,label,primary=false,i=''){
 return '<button class="'+(primary?'primary':'secondary')+'" data-action="'+action+'">'+(i?icon(i):'')+label+'</button>'
}
function listing(){
 state('missions')
 panel.innerHTML=top('Missions')+missions.map((m,i)=>{
  const locked=i>progress.unlocked,score=progress.best[i]
  return '<button class="mission" data-action="start'+i+'" '+(locked?'disabled':'')+'><strong>'+fmt(i+1)+'</strong><span>'+m.name+'<small>'+(locked?'Complete mission '+fmt(i)+' to unlock':score?'Best score '+score.toLocaleString():m.type)+'</small></span>'+icon(locked?'lock':score?'check':'play')+'</button>'
 }).join('')+btn('back','Back')
}
let imported=null
function resources(){
 state('resources')
 panel.innerHTML=top('Local assets','Settings','settings')+
 '<p>Choose your own d3.hog or MN3 files. Strata matches compatible OGF textures and WAV effects to its own missions. Files stay on this device for this session.</p>'+
 '<input hidden id="assetFiles" type="file" multiple><button class="primary" id="loadAssets">Choose files</button><p id="report" role="status"></p><div id="inventory"></div>'+
 (imported?btn('resetPack','Restore Strata assets'):'')+btn('settings','Done')
 const picker=$('assetFiles'),label=$('report'),choose=$('loadAssets')
 if(imported){
  for(const [key,file] of imported.accepted){
   const row=document.createElement('div');row.className='row'
   const value=document.createElement('b');value.textContent=file
   row.append(key,value);$('inventory').append(row)
  }
 }
 choose.onclick=()=>{sound.unlock();picker.click()}
 picker.onchange=async()=>{
  if(!picker.files.length)return
  label.textContent='Reading local files…';choose.disabled=true
  try{
   const {importPack}=await import('./resources.js')
   const pack=await importPack([...picker.files],sound.ctx)
   if(!picker.isConnected)return
   imported=pack;sound.pack=pack.sounds;resources()
   $('report').textContent=pack.accepted.length+' matches applied.'
  }catch(error){label.textContent=error.message;choose.disabled=false;picker.value=''}
 }
}
function settings(){
 state('settings')
 const field=(key,label,choices=null,min=0,max=100)=>{
  const val=prefs[key],ctl=choices?'<select '+(sim&&key==='difficulty'?'disabled':'')+' data-key="'+key+'">'+Object.entries(choices).map(([v,l])=>'<option value="'+v+'" '+(v===val?'selected':'')+'>'+l+'</option>').join('')+'</select>':typeof val==='boolean'?'<input type="checkbox" data-key="'+key+'" '+(val?'checked':'')+'>':'<input type="range" data-key="'+key+'" min="'+min+'" max="'+max+'" value="'+val+'">'
  return '<label class="row">'+label+ctl+'</label>'
 }
 panel.innerHTML=top('Settings')+(!sim?btn('assets',imported?'Local assets · '+imported.accepted.length:'Local assets'):'')+'<div>'+
 field('difficulty','Difficulty',{casual:'Casual',normal:'Normal',hard:'Expert'})+
 field('quality','Resolution',{auto:'Adaptive',high:'High',low:'Performance'})+
 field('sensitivity','Look sensitivity',null,35,185)+field('effects','Sound effects')+field('music','Music')+
 field('auto','Touch autofire')+field('assist','Touch and gamepad aim assist')+field('invert','Invert vertical look')+field('cockpit','Show cockpit')+field('lamp','Headlight')+field('shake','Camera shake')+field('stats','Show frame rate')+'</div>'+
 '<div class="row">Soundtrack <span id="track"></span></div>'+
 (!sim?'<a class="compare" href="materials.html">Compare textures</a>':'')+
 (view?'<div class="row">Renderer <span>'+view.api+'</span></div>':'')+btn('back','Done',true)
 updateTrack()
}
function updateTrack(){
 const track=$('track')
 if(track)track.textContent=sound.disc?.current?.name||(!sound.ctx||sound.disc?'Descent 3':'Strata')
}
addEventListener('scorechange',updateTrack)
panel.addEventListener('input',e=>{
 const el=e.target,k=el.dataset.key
 if(!k)return
 prefs[k]=el.type==='checkbox'?el.checked:el.type==='range'?+el.value:el.value
 if(k==='effects'||k==='music'){prefs.muted=false;audio()}
 if(k==='quality')view?.resize(prefs)
 save()
})
function help(tab=controls.touch?'Touch':'Desktop'){
 state('controls')
 const table={
  Desktop:[['Move forward / back','W','S'],['Strafe left / right','A','D'],['Rise / descend','R','F'],['Roll left / right','Q','E'],['Look around','Mouse','Arrows'],['Boost','Shift'],['Primary fire','LMB','Z'],['Select laser / arc','1','2'],['Switch primary','V'],['Headlight','L'],['Missile','RMB','X'],['Map / pause','M','Esc']],
  Touch:[['Move and strafe','Left stick'],['Look around','Right stick'],['Rise and descend','up','down'],['Roll','ccw','cw'],['Boost','boost'],['Primary / missile','target','rocket'],['Switch primary','Swap'],['Map / pause','map','pause']],
  Gamepad:[['Move and strafe','Left stick'],['Look around','Right stick'],['Rise and descend','A','B'],['Roll left and right','LB','RB'],['Primary / missile','RT','LT'],['Switch primary','Y'],['Headlight','X'],['Boost','L3'],['Map / pause','View','Menu']]
 }
 panel.innerHTML=top('Controls')+'<p>Follow gold markers to keys and relays. Fly into them to unlock the reactor. After destroying it, fly through the green ring on the surface.</p><div class="tabs">'+
 Object.keys(table).map(s=>'<button class="'+(s===tab?'active':'')+'" data-action="help'+s+'">'+s+'</button>').join('')+'</div><div>'+
 table[tab].map(([label,...keys])=>'<div class="row">'+label+'<span>'+keys.map(k=>/^[a-z]+$/.test(k)?icon(k):'<kbd>'+k+'</kbd>').join('')+'</span></div>').join('')+'</div>'+
 '<p>Arc bursts jump to nearby drones. They use charge and switch back to lasers when depleted. Fly into green crew pods for shields and bonus points.</p>'+
 (tab==='Touch'?'<p>Autofire engages nearby targets in your sights. You can disable it in Settings.</p>':tab==='Desktop'?'<p>If mouse capture is unavailable, hold and drag to look around.</p>':'')+btn('back','Back')
}
function pause(){
 state('pause')
 panel.innerHTML=top('Paused',fmt(sim.world.n+1)+' / '+sim.world.spec.name,'resume')+'<p>'+sim.world.spec.brief+'</p><div class="row">'+sim.objective+'<b>Crew '+sim.rescued+' / '+sim.world.spec.rescue.length+'</b></div>'+btn('resume','Resume',true,'play')+btn('map','Mine map')+btn('switchPause','Primary · '+(sim.weapon?'Arc burst':'Twin laser'))+btn('controls','Controls')+btn('settings','Settings')+btn('restart','Restart mission')+btn('quit','Main menu')
}
function resume(){
 state('play');last=performance.now();controls.lock()
}
let yaw=-.48,pitch=.5,zoom=1,fromPause=false
function redraw(){
 if(mode!=='map')return
 drawMap($('map'),sim.world,sim.pos,sim.forward,sim.destination,sim.path,yaw,pitch,zoom,sim.items,sim.goal)
}
function map(){
 if(mode!=='map')fromPause=mode==='pause'
 state('map');panel.classList.add('mapPanel')
 panel.innerHTML=top('Mine map',sim.world.spec.name)+'<p class="routeText">'+sim.objective+' · '+sim.path.map(i=>sim.world.rooms[i].name).join(' / ')+'</p>'+(!sim.escape&&sim.rescued<sim.world.spec.rescue.length?'<button class="crewRoute" data-action="rescue">'+(sim.findCrew?'Track main objective':'Locate crew pod')+'</button>':'')+'<canvas id="map"></canvas><div class="mapbar"><span>Drag to rotate</span><button aria-label="Zoom out" class="tiny" data-action="minus">−</button><button aria-label="Zoom in" class="tiny" data-action="plus">+</button><button aria-label="Reset map" class="tiny" data-action="reset">'+icon('ccw')+'</button></div>'
 let drag=null
 const m=$('map')
 m.onpointerdown=e=>{drag=e;m.setPointerCapture(e.pointerId)}
 m.onpointermove=e=>{if(!drag)return;yaw+=(e.clientX-drag.clientX)*.01;pitch=Math.max(-1.53,Math.min(1.53,pitch+(e.clientY-drag.clientY)*.009));drag=e;redraw()}
 m.onpointerup=m.onpointercancel=()=>drag=null
 m.onwheel=e=>{e.preventDefault();action(e.deltaY>0?'minus':'plus')}
 redraw()
}
function finish(){
 const win=sim.result==='win',n=sim.world.n,last=n===missions.length-1
 if(win){
  progress.unlocked=Math.max(progress.unlocked,Math.min(missions.length-1,n+1))
  progress.best[n]=Math.max(progress.best[n]||0,sim.score-sim.startScore);save()
 }
 state(sim.result);sound.play(sim.result)
 panel.innerHTML='<div class="eyebrow">'+fmt(n+1)+' / '+sim.world.spec.name+'</div><h2>'+(win?last?'Campaign complete':'Mission complete':sim.remaining<=0?'Time expired':'Ship destroyed')+'</h2><br><div class="row">Drones destroyed <b>'+sim.kills+' / '+sim.drones.length+'</b></div><div class="row">Crews rescued <b>'+sim.rescued+' / '+sim.world.spec.rescue.length+'</b></div><div class="row">Flight time <b>'+Math.floor(sim.time/60)+':'+fmt(Math.floor(sim.time)%60)+'</b></div><div class="row">Score <b>'+sim.score.toLocaleString()+'</b></div>'+(!win&&sim.checkpoint?btn('checkpoint','Resume checkpoint',true,'play'):'')+btn(win&&!last?'next':'retry',win?(last?'Replay mission':'Next mission'):'Retry mission',win||!sim.checkpoint,'play')+btn('home','Main menu')
}
async function launch(n,score=0,point=null){
 state('loading');$('loadtext').textContent='Loading '+missions[n].name
 scoreCarry=score
 try{
  graphics??=initGraphics()
  view=await graphics
  await document.fonts.load('700 24px Rajdhani')
  sim=new Flight(n,prefs,score)
  if(point)sim.restore(point)
  view.pack=imported?.textures;await view.load(sim);await view.draw(sim,0)
  if(sound.disc){sound.disc.phase=0;sound.disc.position(sim)}
  yaw=-.48;pitch=.5;zoom=1
  sound.play('start')
  if(!point&&n===0)sim.notify(controls.touch?'Left stick to fly · Right stick to aim':'WASD to fly · Mouse to aim · M for map',4.2)
  if(n&&!point)sim.notify(missions[n].name+' · '+sim.objective,3)
  sec=frames=0;resume()
 }catch(e){console.error(e);graphics=null;fail(e?.message||'Graphics initialization failed.')}
}
function fail(detail){
 sim=null;state('error')
 panel.innerHTML=top('Graphics unavailable')+'<p id="error"></p>'+btn('reload','Reload',true)+btn('home','Main menu')
 $('error').textContent=detail
}
function action(k){
 if(!k||mode==='loading')return
 if(k.startsWith('help'))return help(k.slice(4))
 if(k.startsWith('start'))return launch(+k.slice(5))
 switch(k){
  case 'sound':prefs.muted=!prefs.muted;audio();save();break
  case 'fullscreen':try{
    if(document.fullscreenElement)document.exitFullscreen()
    else if(document.webkitFullscreenElement)document.webkitExitFullscreen()
    else if(document.documentElement.requestFullscreen)document.documentElement.requestFullscreen().catch(()=>{})
    else document.documentElement.webkitRequestFullscreen?.()
   }catch{}break
  case 'switchPause':sim.swap();pause();break
  case 'swap':case 'twin':case 'arc':
   if(mode==='play'&&(k==='swap'||sim.weapon!==Number(k==='arc')))sim.swap()
   break
  case 'lamp':prefs.lamp=!prefs.lamp;sim.notify(prefs.lamp?'Headlight on':'Headlight off',1);save();break
  case 'checkpoint':launch(sim.world.n,scoreCarry,sim.checkpoint);break
  case 'new':launch(0);break
  case 'reload':location.reload();break
  case 'assets':resources();break
  case 'resetPack':imported=null;sound.pack=null;resources();break
  case 'settings':settings();break
  case 'controls':help();break
  case 'missions':listing();break
  case 'rescue':sim.findCrew=!sim.findCrew;sim.nav();map();break
  case 'map':if(mode==='play'||mode==='pause')map();else if(mode==='map')action('back');break
  case 'minus':case 'plus':zoom=Math.min(2.8,Math.max(.6,zoom*(k==='plus'?1.2:1/1.2)));redraw();break
  case 'reset':yaw=-.48;pitch=.5;zoom=1;redraw();break
  case 'pause':if(mode==='play')pause();break
  case 'resume':resume();break
  case 'restart':case 'quit':state('confirm');panel.innerHTML=top(k==='quit'?'Leave mission?':'Restart mission?')+'<p>Progress in this mission will be lost.</p>'+btn(k==='quit'?'home':'retry',k==='quit'?'Leave mission':'Restart',true)+btn('back','Cancel');break
  case 'next':launch(sim.world.n+1,sim.score);break
  case 'retry':launch(sim.world.n,scoreCarry);break
  case 'home':home();break
  case 'back':if(mode==='resources')settings();else if(mode==='pause'||mode==='map'&&!fromPause)resume();else if(sim)pause();else home();break
 }
}
document.addEventListener('click',e=>{
 const btn=e.target.closest('button[data-action]')
 if(btn){sound.play('ui',0,.48);action(btn.dataset.action)}
})
addEventListener('keydown',e=>{
 if(e.defaultPrevented||mode==='play'||mode==='loading'||e.repeat)return
 const k=e.code
 if(mode==='home'&&['ArrowUp','ArrowDown','Enter','Space'].includes(k)){
  if(e.target.closest('.tools')&&k!=='ArrowUp'&&k!=='ArrowDown')return
  e.preventDefault()
  if(k==='ArrowUp'||k==='ArrowDown'){select(index+(k==='ArrowDown'?1:-1));sound.play('ui',0,.25)}
  else nav.children[index].click()
 }else if(mode==='map'&&['KeyM','Tab'].includes(k)||mode==='pause'&&k==='KeyP'||k==='Escape'&&['controls','settings','map','pause','confirm','missions','resources','error'].includes(mode)){
  e.preventDefault();action('back')
 }else if(k==='Enter'&&!e.target.closest('button,input,select'))panel.querySelector('.primary')?.click()
})
addEventListener('resize',()=>{if(view&&sim&&mode!=='loading')view.resize(prefs);redraw()})
function backgroundPause(){if(mode==='play')pause()}
addEventListener('blur',backgroundPause);document.addEventListener('visibilitychange',()=>{if(document.hidden)backgroundPause()})
let prevPad=[]
function menuPad(){
 const b=connectedPad()?.buttons.map(v=>v.pressed)??[]
 if(mode==='home'){
  if(b[12]&&!prevPad[12])select(index-1)
  if(b[13]&&!prevPad[13])select(index+1)
  if(b[0]&&!prevPad[0])nav.children[index].click()
 }else if(mode!=='loading'){
  const nodes=[...panel.querySelectorAll('button:not(:disabled),input,select')]
  if(nodes.length){
   if(b[12]&&!prevPad[12]||b[13]&&!prevPad[13]){
    const i=nodes.indexOf(document.activeElement)
    nodes[(i+nodes.length+(b[12]?-1:1))%nodes.length].focus()
   }
   if(b[0]&&!prevPad[0])(nodes.includes(document.activeElement)?document.activeElement:panel.querySelector('.primary')||nodes[0]).click()
   if((b[1]&&!prevPad[1]||b[9]&&!prevPad[9])&&!['win','dead'].includes(mode))action('back')
  }
 }
 prevPad=b
}
const ash=$('embers'),ac=ash.getContext('2d')
let lastAsh=0
const motes=Array.from({length:52},()=>[Math.random(),Math.random(),Math.random()])
function embers(t){
 if(t-lastAsh<45||matchMedia('(prefers-reduced-motion:reduce)').matches)return
 lastAsh=t
 if(ash.width!==innerWidth||ash.height!==innerHeight){ash.width=innerWidth;ash.height=innerHeight}
 ac.clearRect(0,0,ash.width,ash.height)
 const h=innerHeight,w=innerWidth
 for(const [i,j,k] of motes){
  let x=w*(.32+.74*i)+Math.sin(t*.001*k+j*99)*16,y=((1+j-t*.000028*(1+k))%1+1)%1*h
  if(h>w)y*=.55
  ac.fillStyle='rgba(255,143,76,'+(k*(.42+.38*Math.sin(i*13+t*.002)))+')'
  ac.fillRect(x,y,k*2.3,k*1.7)
 }
}
async function restoreDisplay(pending){
 state('loading');$('loadtext').textContent='Restoring graphics'
 try{
  await pending
  fps=sec=frames=0
  if(sim.result)finish()
  else if(document.hidden)pause()
  else resume()
 }catch(e){console.error(e);graphics=null;fail(e.message)}
}
function loop(now){
 requestAnimationFrame(loop)
 if(mode!=='play'){menuPad();if(mode==='home')embers(now);return}
 const real=(now-last)*.001
 if(!(real>0))return
 const dt=Math.min(view.renderer.backend.cpu?.135:.075,real);last=now
 try{
  const input=controls.read(dt)
  if(mode!=='play'){prevPad=controls.prev;return}
  const count=Math.ceil(dt*90)
  input.lookX/=count;input.lookY/=count
  for(let i=0;i<count;i++)sim.tick(dt/count,input)
  if($('laser').classList.contains('arc')!==!!sim.weapon){
   $('laser').classList.toggle('arc',!!sim.weapon)
   $('laser').setAttribute('aria-label',sim.weapon?'Fire arc burst':'Fire laser')
  }
  if(sim.escape&&sound.scene!=='escape')sound.setScene('escape')
  sound.disc?.position(sim)
  sound.setEngine(sim.thrust)
  for(const e of sim.events)if(e.sound)sound.play(e.sound,e.pan,e.vol);else view.event(e)
  sim.events.length=0
  const pending=view.draw(sim,dt)
  if(pending){restoreDisplay(pending);return}
  drawHUD($('hud'),sim,view.camera,controls.touch,prefs,fps)
  frames++;sec+=real
  if(sec>1.28){fps=Math.round(frames/sec);if(sim.time>2)view.auto(prefs,fps);sec=frames=0}
  if(sim.result)finish()
 }catch(e){console.error(e);fail(e.message)}
}
home()
requestAnimationFrame(loop)

