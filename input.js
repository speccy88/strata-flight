const clamp=(x,a=-1,b=1)=>Math.max(a,Math.min(b,x))
const dead=v=>Math.abs(v||0)<.15?0:(Math.abs(v)-.15)/.85*Math.sign(v)
const $=id=>document.getElementById(id)
export function connectedPad(){
 try{return navigator.getGamepads?.()?.[0]}catch{return null}
}
export class Controls{
 constructor(settings,action,active){
  this.settings=settings;this.action=action;this.active=active
  this.area=$('inflight');this.touch=matchMedia('(pointer:coarse)').matches
  this.pt={};this.holds=new Map();this.keys={};this.prev=[];this.mode(this.touch)
  this.reset()
  window.addEventListener('contextmenu',e=>e.preventDefault())
  addEventListener('keydown',e=>{
   if(!active())return
   const k=e.code
   if(k==='Tab'||k==='KeyM'||k==='Escape'||k==='KeyP'){
    e.preventDefault();if(!e.repeat)action(k==='KeyM'||k==='Tab'?'map':'pause');return
   }
   if(k==='KeyV'||k==='Digit1'||k==='Digit2'||k==='KeyL'){
    e.preventDefault();if(!e.repeat)action(({KeyV:'swap',Digit1:'twin',Digit2:'arc',KeyL:'lamp'})[k]);return
   }
   if(k.startsWith('Arrow')||k==='Space'||k==='ControlLeft')e.preventDefault()
   this.keys[k]=true
  })
  addEventListener('keyup',e=>this.keys[e.code]=false)
  this.area.addEventListener('pointerdown',e=>{
   if(!active()||e.target.closest('[data-action]'))return
   e.preventDefault()
   const id=e.pointerId
   if(e.pointerType==='mouse'){
    this.mode(false);this.mouse=e.buttons;this.mx=e.clientX;this.my=e.clientY
    if(e.button===0)this.tap=true
    if(e.button===2)this.bomb=true
    this.lock();return
   }
   this.mode(true)
   const button=e.target.closest('[data-hold]')
   if(button){
    this.holds.set(id,button);button.classList.add('held')
    if(button.dataset.hold==='fire')this.tap=true
    if(button.dataset.hold==='missile')this.bomb=true
   }else{
    const type=e.clientX<innerWidth*.46?'move':'aim'
    if(this.pt[type])return
    const pad=$(type),rect=pad.getBoundingClientRect(),r=rect.width/2,centerX=rect.left+r,centerY=rect.top+r
    const fixed=Math.hypot(e.clientX-centerX,e.clientY-centerY)<r*1.4
    this.pt[type]={id,el:pad.firstElementChild,x:fixed?centerX:e.clientX,y:fixed?centerY:e.clientY,r:r*.68,dx:0,dy:0}
    this.stick(e)
   }
   this.area.setPointerCapture(id)
  })
  addEventListener('pointermove',e=>{
   if(!active())return
   if(e.pointerType==='mouse'){
    if(document.pointerLockElement){this.dx+=e.movementX;this.dy+=e.movementY}
    else if(e.buttons){this.dx+=e.clientX-this.mx;this.dy+=e.clientY-this.my}
    this.mx=e.clientX;this.my=e.clientY;this.mouse=e.buttons
   }else this.stick(e)
  })
  const up=e=>{
   if(e.pointerType==='mouse'){this.mouse=e.buttons;return}
   const id=e.pointerId
   if(this.holds.has(id)){this.holds.get(id).classList.remove('held');this.holds.delete(id)}
   for(const k in this.pt)if(this.pt[k]?.id===id){this.pt[k].el.style.transform='';delete this.pt[k]}
  }
  this.area.addEventListener('lostpointercapture',up)
  window.addEventListener('pointerup',up);window.addEventListener('pointercancel',up)
  document.addEventListener('pointerlockchange',()=>{
   if(!document.pointerLockElement&&this.locked&&active())action('pause')
   this.locked=!!document.pointerLockElement
  })
 }
 lock(){
  if(this.touch||document.pointerLockElement)return
  try{this.area.requestPointerLock?.()?.catch?.(()=>{})}catch{}
 }
 mode(t){this.touch=t;document.body.classList.toggle('touch',t)}
 reset(){
  for(const p of Object.values(this.pt))p.el.style.transform=''
  for(const b of this.holds.values())b.classList.remove('held')
  this.pt={};this.keys={};this.holds.clear();this.mx=this.my=0;this.mouse=this.dx=this.dy=0;this.tap=this.bomb=false
 }
 stick(e){
  for(const p of Object.values(this.pt))if(p.id===e.pointerId){
   let dx=(e.clientX-p.x)/p.r,dy=(e.clientY-p.y)/p.r
   const length=Math.max(1,Math.hypot(dx,dy))
   p.dx=dx/length;p.dy=dy/length
   p.el.style.transform='translate('+p.dx*p.r+'px,'+p.dy*p.r+'px)'
  }
 }
 gamepad(){
  const pad=connectedPad()
  if(!pad)return null
  const b=pad.buttons.map(b=>b.pressed)
  for(const [key,act] of [[9,'pause'],[8,'map'],[3,'swap'],[2,'lamp']])if(this.active()&&b[key]&&!this.prev[key])this.action(act)
  this.prev=b;return {b,a:pad.axes.map(dead)}
 }
 read(dt){
  const k=this.keys,move=this.pt.move,aim=this.pt.aim,f={}
  for(const b of this.holds.values())f[b.dataset.hold]=true
  const {a=[],b=[]}=this.gamepad()||{},sens=this.settings.sensitivity/100
  const lookX=clamp(this.dx,-220,220)*.00275+dt*2.18*((k.ArrowRight?1:0)-(k.ArrowLeft?1:0)+(a[2]||0)+dead(aim?.dx))
  const lookY=clamp(this.dy,-220,220)*.00275+dt*1.98*((k.ArrowDown?1:0)-(k.ArrowUp?1:0)+(a[3]||0)+dead(aim?.dy))
  const ctrl={
   x:clamp((k.KeyD?1:0)-(k.KeyA?1:0)+dead(move?.dx)+(a[0]||0)),
   z:clamp((k.KeyW?1:0)-(k.KeyS?1:0)-dead(move?.dy)-(a[1]||0)),
   y:(k.Space||k.KeyR||f.rise||b[0]?1:0)-(k.ControlLeft||k.KeyF||k.KeyC||f.sink||b[1]?1:0),
   lookX:lookX*sens,lookY:lookY*sens,
   roll:(k.KeyQ||f.left||b[4]?1:0)-(k.KeyE||f.right||b[5]?1:0),
   boost:k.ShiftLeft||k.ShiftRight||f.boost||b[10],
   fire:(this.mouse&1)||this.tap||k.KeyZ||k.KeyJ||f.fire||b[7],
   missile:(this.mouse&2)||this.bomb||k.KeyX||k.KeyK||f.missile||b[6],
   auto:this.touch&&this.settings.auto,assist:this.settings.assist&&(this.touch||b.length>0)
  }
  this.dx=this.dy=0;this.tap=this.bomb=false
  return ctrl
 }
}
