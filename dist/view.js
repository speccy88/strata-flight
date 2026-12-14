import * as T from './lib/three.webgpu.min.js'
import {loadSurfaces} from './surfaces.js'
import {visibleSectors} from './visibility.js'
import {nearRoom} from './mine.js'
import {buildMine,radialTexture} from './environment.js'
import {makeCockpit} from './cockpit.js'
import {releaseRobotFinish,robotFinish,guardian,makeCore,makeDrone,makeGate,makePickup,animateModel} from './models.js'
const V=T.Vector3,tmp=new V(),aux=new V(),q=new T.Quaternion(),axis=new V(0,1,0)
const clip=(v,a,b)=>Math.max(a,Math.min(b,v))
// Create a fresh canvas for each backend. WebKit locks it to its first context.
async function openRenderer(mobile,first=0){
 for(let pass=first;pass<=2;pass++){
  const canvas=document.createElement('canvas')
  let renderer
  if(pass===2){
   const {Raster}=await import('./software.js')
   renderer=new Raster(canvas)
  }else{
   try{
    renderer=new T.WebGPURenderer({
     canvas,forceWebGL:pass===1,alpha:false,antialias:!mobile,
     powerPreference:'high-performance',colorBufferType:T.UnsignedByteType
    })
    await renderer.init()
   }catch(e){
    // Three may have already attempted WebGL on the original canvas.
    if(renderer?.backend?.isWebGLBackend)pass=1
    // Disposing a renderer whose init rejected would restart its animation loop.
    continue
   }
  }
  renderer.toneMapping=T.ACESFilmicToneMapping
  renderer.toneMappingExposure=1.15
  document.getElementById('space').replaceChildren(canvas)
  return renderer
 }
}
function retire(renderer){
 if(!renderer)return
 renderer.onDeviceLost=()=>{}
 try{renderer.dispose?.()}catch{ /* An interrupted first draw may leave a partial context. */ }
}
export async function initGraphics(){
 const mobile=matchMedia('(pointer:coarse)').matches
 return new View(await openRenderer(mobile),mobile)
}
class View{
 constructor(renderer,mobile){
  this.mobile=mobile;this.attach(renderer)
  const scene=this.scene=new T.Scene()
  scene.background=new T.Color(0x08111f)
  scene.fog=new T.FogExp2(0x12243a,.026)
  const camera=this.camera=new T.PerspectiveCamera(76,1,.035,260);scene.add(camera)
  this.cockpit=makeCockpit(camera)
  const key=new T.DirectionalLight(0xfff2db,2.1)
  key.position.set(1,2,1)
  const fill=new T.HemisphereLight(0xe4f6ff,0x8098b1,1.6)
  this.flash=new T.PointLight(0x56eaff,0,12,1.5)
  this.flare=new T.PointLight(0xff591c,0,15,1.4)
  this.coreLight=new T.PointLight(0xff5721,0,15,1.7)
  scene.add(key,fill,this.flash,this.flare,this.coreLight)
  this.sun=new T.DirectionalLight(0xffa467,2.8);this.sun.position.set(.72,.31,-.6)
  this.headlamp=new T.SpotLight(0xb4e8ff,120,32,.61,.83,1.42)
  scene.add(this.sun,this.headlamp,this.headlamp.target)
  this.fx=[];this.flareTime=0;this.scale=1;this.lastResize=0
  this.geos={
   beam:new T.CylinderGeometry(1,1,1,6),
   orb:new T.IcosahedronGeometry(1,1),
   dust:new T.IcosahedronGeometry(1,0)
  }
  const inst=(name,geo,count,trans)=>{
   const m=new T.InstancedMesh(this.geos[geo],new T.MeshBasicMaterial({toneMapped:false,transparent:trans,blending:trans?T.AdditiveBlending:T.NormalBlending,depthWrite:!trans}),count)
   m.frustumCulled=false;m.count=0;m.instanceMatrix.setUsage(T.DynamicDrawUsage);m.setColorAt(0,new T.Color())
   scene.add(m);this[name]=m
  }
  inst('bolts','beam',64,true);inst('cores','orb',64,false);inst('sparks','dust',460,true)
  const tex=radialTexture()
  this.spriteMat=new T.SpriteMaterial({map:tex,transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false})
  this.halos=Array.from({length:22},()=>{const s=new T.Sprite(this.spriteMat.clone());scene.add(s);s.visible=false;return s})
  this.identity=new T.Quaternion();this.matrix=new T.Matrix4();this.size=new V();this.color=new T.Color()
  this.dust=Array.from({length:175},()=>new V(Math.random()*34-17,Math.random()*34-17,Math.random()*34-17))
  this.dynamic=new T.Group();scene.add(this.dynamic)
  this.dims=''
 }
 attach(renderer){
  this.renderer=renderer
  this.api=renderer.backend.cpu?'Software':renderer.backend.isWebGPUBackend?'WebGPU':'WebGL 2'
  this.dims=''
  this.deviceError=null
  renderer.onDeviceLost=info=>{
   if(this.renderer===renderer)this.deviceError=new Error(info?.message||'Graphics device disconnected')
  }
 }
 async recover(s,error){
  // Keep the scene, flight state and checkpoints. Only retry the render pass.
  while(!this.renderer.backend.cpu){
   console.warn('Switching Strata renderer after a '+this.api+' error',error)
   const next=this.renderer.backend.isWebGPUBackend?1:2
   retire(this.renderer)
   this.attach(await openRenderer(this.mobile,next))
   try{
    this.resize(s.settings)
    if(this.deviceError)throw this.deviceError
    this.renderer.render(this.scene,this.camera)
    return
   }catch(e){error=e}
  }
  throw error
 }
 async load(s){
  const index=s.world.n,detail=!this.renderer.backend.cpu&&s.settings.quality!=='low'
  const changed=this.index!==index||this.detail!==detail||this.local!==this.pack
  const images=changed?await loadSurfaces(index,this.pack,detail):this.images
  if(this.mine){this.mine.dispose();this.scene.remove(this.mine.group)}
  this.dynamic.clear();this.fx.length=0;this.flareTime=0
  if(changed){
   if(this.images){
    // The cockpit and cloned robots retain their materials across missions.
    // Retire their cached bind groups before disposing the sampled textures.
    this.cockpit.release()
    releaseRobotFinish()
    this.images.dispose()
   }
   this.index=index;this.detail=detail;this.local=this.pack
   this.images=images
   this.cockpit.finish(images)
   robotFinish(images)
   this.sun.color.set([0xffbb87,0xff9762,0x94baff,0xffb474][index])
  }
  this.mine=buildMine(s.world,images);this.scene.add(this.mine.group)
  this.core=makeCore();this.core.position.copy(s.core.p)
  this.gate=makeGate();this.gate.position.copy(s.world.gate)
  this.dynamic.add(this.core,this.gate)
  this.coreLight.position.copy(this.core.position)
  this.models=new Map()
  this.scene.fog.color.set([0x142a40,0x2e1d1d,0x211831,0x142e3c][s.world.n])
  this.scene.fog.density=.024
  this.resize(s.settings)
 }
 resize(settings){
  const w=innerWidth,h=innerHeight,aspect=w/h
  const maxArea=this.renderer.backend.cpu?420000:this.mobile?1540000:2900000
  const ratio=Math.min(devicePixelRatio||1,this.mobile?2:1.75,Math.sqrt(maxArea/(w*h)))
  const scale=({high:1.16,low:.68,auto:this.scale})[settings.quality]||1
  const width=Math.round(w*ratio*scale),height=Math.round(h*ratio*scale)
  if(this.dims!==width+'x'+height){
   if(this.deviceError)return
   try{this.renderer.setSize(width,height,false)}
   catch(e){this.deviceError=e;return}
   this.dims=width+'x'+height
   this.camera.aspect=aspect;this.camera.fov=aspect<1?Math.min(103,79+(1-aspect)*45):Math.max(65,79-(aspect-1.65)*15)
   this.camera.updateProjectionMatrix()
  }
 }
 auto(settings,fps){
  if(settings.quality!=='auto')return
  const old=this.scale
  if(fps<(this.renderer.backend.cpu?26:45))this.scale=Math.max(.58,this.scale-(this.renderer.backend.cpu?.15:.1))
  else if(fps>(this.renderer.backend.cpu?39:56)&&this.scale<1)this.scale=Math.min(1,this.scale+.055)
  if(old!==this.scale)this.resize(settings)
 }
 event(e){
  if(!e.p)return
  const size=e.size
  if(size>=1){
   this.flare.position.copy(e.p);this.flareTime=Math.min(1,size*.27)
  }
  const n=size>=1?Math.min(92,Math.round(24*size)):7
  for(let i=0;i<n&&this.fx.length<250;i++){
   const v=new V().randomDirection().multiplyScalar((1.3+Math.random()*5)*Math.sqrt(size))
   const life=(.12+Math.random()*.34)*Math.sqrt(size)
   this.fx.push({p:e.p.clone(),v,life,max:life,r:(.05+Math.random()*.13)*Math.sqrt(size),c:i%4?e.tint:0xffeca1})
  }
 }
 add(pool,p,q,x,y,z,col,alpha=1){
  const i=pool.count
  if(i>=pool.instanceMatrix.count)return
  pool.setMatrixAt(i,this.matrix.compose(p,q,this.size.set(x,y,z)))
  pool.setColorAt(i,this.color.set(col).multiplyScalar(alpha));pool.count++
 }
 line(from,to,radius,color,brightness){
  const dir=aux.subVectors(to,from),len=dir.length()
  if(len<.001)return
  q.setFromUnitVectors(axis,dir.normalize())
  tmp.lerpVectors(from,to,.5)
  this.add(this.bolts,tmp,q,radius,len,radius,color,brightness)
 }
 halo(p,scale,col,opacity){
  const s=this.halos[this.haloCount++];if(!s)return
  s.visible=true;s.position.copy(p);s.scale.setScalar(scale);s.material.color.set(col);s.material.opacity=opacity
 }
 draw(s,dt){
  const {camera,scene}=this
  camera.position.copy(s.pos);camera.quaternion.copy(s.q)
  if(s.escape&&s.settings.shake){
   const rumble=(1+Math.cos(s.time*2.5))*.0024*(1+Math.max(0,1-s.remaining/30))
   camera.rotateX(rumble*Math.sin(s.time*40));camera.rotateZ(rumble*Math.cos(s.time*39))
  }
  if(s.settings.shake&&s.shake>0){camera.rotateZ(s.shake*Math.sin(s.time*72)*.03);camera.rotateX(s.shake*Math.cos(s.time*94)*.02)}
  const zoom=s.boosting?.929:1
  if(Math.abs(camera.zoom-zoom)>.0001){
   camera.zoom+=(zoom-camera.zoom)*(1-Math.exp(-dt*6))
   camera.updateProjectionMatrix()
  }
  this.cockpit.group.visible=s.settings.cockpit
  this.cockpit.update(s.time,dt,s.thrust,s.bank,s.flash)
  camera.updateMatrixWorld()
  const visible=visibleSectors(s.world,s.pos,camera)
  const surface=clip((s.pos.z+20)/15,0,1)
  this.sun.intensity=2.8*surface
  this.headlamp.position.copy(s.pos)
  this.headlamp.target.position.copy(s.pos).add(s.forward)
  this.headlamp.intensity=s.settings.lamp===false?0:120*(1-.88*surface)
  this.mine.update(s.pos,s.time,visible,s.escape)
  this.haloCount=this.bolts.count=this.cores.count=this.sparks.count=0
  this.core.visible=!s.escape&&visible.rooms.has(s.world.core.id)&&s.pos.distanceToSquared(s.core.p)<3600
  if(this.core.visible)animateModel(this.core,s.time)
  this.gate.visible=s.escape&&visible.rooms.has(0)&&s.pos.distanceToSquared(this.gate.position)<3200
  if(this.gate.visible)animateModel(this.gate,s.time)
  this.coreLight.intensity=this.core.visible?75+24*Math.sin(s.time*4):0
  scene.fog.color.set(s.escape?0x511b16:[0x142a40,0x2e1d1d,0x211831,0x142e3c][s.world.n])
  scene.fog.density=s.escape?.027+.005*Math.sin(s.time*5):.024
  scene.fog.density+=(.0105-scene.fog.density)*surface
  scene.fog.color.lerp(this.color.set([0x535671,0x985336,0x393967,0x485550][s.world.n]),surface)
  for(const list of [s.drones,s.items])for(const d of list){
   let model=this.models.get(d)
   const show=!d.gone&&(d.hp===undefined||d.hp>0)&&visible.rooms.has(d.zone??nearRoom(s.world,d.p))&&d.p.distanceToSquared(s.pos)<53*53
   if(!show){if(model)model.visible=false;continue}
   if(!model){
    model=d.boss?guardian():d.kind?makePickup(d.kind):makeDrone(d.type)
    this.models.set(d,model);this.dynamic.add(model)
   }
   model.visible=true;model.position.copy(d.p)
   if(!d.kind){
    model.lookAt(s.pos)
    if(d.boss)this.halo(d.p,8,0xff370c,.42)
    if(d.cool<.32&&d.p.distanceToSquared(s.pos)<1100)this.halo(tmp.copy(d.p).lerp(s.pos,.09),2.4,0xff431b,1-d.cool*2)
    if(d.flash>0)this.halo(tmp.copy(d.p).lerp(s.pos,.1),3.6,0xff9d66,d.flash*.8)
   }else model.position.y+=.12*Math.sin(s.time*2.6+d.p.x)
   animateModel(model,s.time+(d.seed||0))
  }
  if(s.boosting){
   for(let i=0;i<18;i++){
    const dot=this.dust[i]
    end.copy(dot).addScaledVector(s.forward,-1.6)
    this.line(dot,end,.011,0x8deaff,.61)
   }
  }
  this.flash.position.copy(s.pos).addScaledVector(s.forward,.84)
  this.flash.color.set(s.weapon?0xb36cff:0x56eaff)
  this.flash.intensity=s.flash*(s.weapon?24:10)
  this.flareTime=Math.max(0,this.flareTime-dt*2.1)
  this.flare.intensity=150*this.flareTime
  if(this.flareTime>.01)this.halo(this.flare.position,10*this.flareTime,0xff9141,1)
  const start=new V(),end=new V(),t=Math.tan(camera.fov*Math.PI/360)
  for(const l of s.beams){
   if(l.arc){
    const power=l.life/.17
    const source=l.from||new V(.36*t*camera.aspect,-.5*t,-1).multiplyScalar(.37).applyQuaternion(s.q).add(s.pos)
    start.copy(source)
    for(let i=1;i<=9;i++){
     end.lerpVectors(source,l.p,i/9)
     if(i<9)end.addScaledVector(s.up,Math.sin(i*39+s.time*80)*.19).addScaledVector(s.side,Math.cos(i*71-s.time*66)*.14)
     this.line(start,end,.031,0xf3e7ff,power*2.6)
     this.line(start,end,.11,0x9b40ff,power*.74)
     start.copy(end)
    }
    this.halo(l.p,4,0xba89ff,power)
    continue
   }
   for(const side of [-1,1]){
    start.set(t*camera.aspect*.53*side,-.6*t,-1).multiplyScalar(.37).applyQuaternion(s.q).add(s.pos)
    const dist=start.distanceTo(l.p)
    start.lerp(l.p,Math.min(.94,(1-l.life/.092)**2))
    end.lerpVectors(start,l.p,1)
    const fade=l.life/.092
    this.line(start,end,.006+dist*.00019,0xcffeff,fade*2.5)
    this.line(start,end,.016+dist*.00054,0x19c9ff,fade*.5)
   }
  }
  for(const f of s.shots){
   const r=f.missile?.145:.19,clr=f.missile?0x6dfaff:0xff3a14
   this.add(this.cores,f.p,this.identity,r,r,r,0xffe4ac)
   this.halo(f.p,f.missile?2:2.85,clr,1)
   end.copy(f.p).addScaledVector(f.v,-.098)
   this.line(f.p,end,r*.56,clr,.95)
  }
  for(let i=this.haloCount;i<this.halos.length;i++)this.halos[i].visible=false
  for(let i=this.fx.length-1;i>=0;i--){
   const x=this.fx[i];x.life-=dt
   if(x.life<=0){this.fx[i]=this.fx[this.fx.length-1];this.fx.pop();continue}
   x.p.addScaledVector(x.v,dt);const r=x.r*x.life/x.max
   this.add(this.sparks,x.p,this.identity,r,r,r,x.c,1.8)
  }
  for(const v of this.dust){
   v.y+=dt*.14
   for(const ax of ['x','y','z']){if(v[ax]-s.pos[ax]>17)v[ax]-=34;else if(v[ax]-s.pos[ax]<-17)v[ax]+=34}
   this.add(this.sparks,v,this.identity,.012,.014,.012,0x84bedc,.45)
  }
  for(const m of [this.bolts,this.cores,this.sparks]){
   m.visible=!!m.count
   if(m.visible){m.instanceMatrix.needsUpdate=true;m.instanceColor.needsUpdate=true}
  }
  if(this.deviceError)return this.recover(s,this.deviceError)
  try{this.renderer.render(scene,camera)}
  catch(e){return this.recover(s,e)}
 }
}
