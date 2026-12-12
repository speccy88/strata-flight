import {Vector3 as V,Quaternion,Euler} from './lib/three.webgpu.min.js'
import {makeWorld,inside,nearRoom,route,guide,clear} from './mine.js'
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x))
const a=new V(),b=new V(),c=new V(),delta=new Quaternion(),angles=new Euler(0,0,0,'YXZ')
const rules={casual:[.58,.74,1.22],normal:[1,1,1],hard:[1.42,1.26,.86]}
export class Flight{
 constructor(n,settings,score=0){
  this.settings=settings
  this.world=makeWorld(n)
  this.pos=new V(0,.3,5.8);this.vel=new V();this.q=new Quaternion()
  this.forward=new V(0,0,-1);this.side=new V(1,0,0);this.up=new V(0,1,0)
  this.shield=100;this.missiles=6;this.tier=1;this.score=this.startScore=score;this.room=0
  this.key=false;this.escape=false;this.result=null
  this.kills=0;this.time=0;this.delay=0;this.reload=0;this.hurt=this.hit=this.flash=this.shake=this.messageTime=this.bank=this.thrust=0
  this.rules=rules[settings.difficulty]||rules.normal;this.remaining=this.world.spec.time*this.rules[2]
  this.events=[];this.shots=[];this.drones=[];this.items=[];this.target=null
  this.beams=[];this.aimLocked=false
  this.core={kind:'core',p:this.world.core.p.clone(),r:3.3,hp:220+n*75,max:220+n*75,flash:0}
  const {spec,rooms,key}=this.world
  spec.bots.forEach((types,i)=>types.forEach((type,j)=>{
   const p=rooms[i].p.clone().add(new V(j===0?-3.6:j===1?3.7:0,j===0?.7:j===1?-1.6:3,i===this.world.core.id?4.5:2-j*2))
   const max=[32,70,54][type]
   this.drones.push({type,p,home:p.clone(),zone:i,hp:max,max,r:[1.06,1.42,1.2][type],flash:0,seed:(i*7.41+j*3.1),cool:1.2+j*.72})
  }))
  for(const [i,kind,x,y,z] of spec.items)this.items.push({kind,p:rooms[i].p.clone().add(new V(x,y,z))})
  this.items.push({kind:'key',p:key.p.clone()})
  this.nav()
 }
 nav(){
  const w=this.world,id=nearRoom(w,this.pos)
  this.room=id;w.rooms[id].visited=true
  this.destination=this.escape?0:this.key?w.core.id:w.key.id
  this.path=route(w,id,this.destination)
  const goal=this.escape?w.gate:w.rooms[this.destination].p
  this.waypoint=guide(w,this.pos,id,this.path,goal)
  this.distance=Math.round(this.pos.distanceTo(this.waypoint))
  this.objective=this.escape?'Return to the hangar':this.key?'Destroy the reactor':'Collect the access key'
  this.marker=this.waypoint===w.rooms[id].p&&this.path.length>1?w.rooms[id].name:(this.path.length<=1)?(this.escape?'Exit':this.key?'Reactor':'Access key'):w.rooms[this.path[1]].name
 }
 notify(s,t=2){this.message=s;this.messageTime=t}
 sound(name,vol=1,p=null){this.events.push({sound:name,vol,pan:p?clamp(a.subVectors(p,this.pos).dot(this.side)/12,-1,1):0})}
 burst(p,tint,size){this.events.push({p:p.clone(),tint,size})}
 aim(ctrl){
  let target=null,best=0
  const slack=ctrl.assist?.155:.061
  const test=t=>{
   if(t.hp<=0)return
   const v=b.subVectors(t.p,this.pos),len=v.length()
   if(len>53)return
   const dot=v.normalize().dot(this.forward)
   if(dot<Math.cos(Math.min(.78,slack+Math.atan(t.r/len))))return
   const rank=dot-len*.00032
   if(rank>best&&clear(this.world,this.pos,t.p)){target=t;best=rank}
  }
  for(const d of this.drones)test(d)
  if(this.key)test(this.core)
  this.target=target;this.aimLocked=!!target
 }
 move(dt,ctrl){
  const yaw=-ctrl.lookX,pitch=-ctrl.lookY*(this.settings.invert?-1:1)
  delta.setFromEuler(angles.set(pitch,yaw,ctrl.roll*dt*2.05,'YXZ'))
  this.q.multiply(delta).normalize()
  this.forward.set(0,0,-1).applyQuaternion(this.q)
  this.side.set(1,0,0).applyQuaternion(this.q);this.up.set(0,1,0).applyQuaternion(this.q)
  const desired=a.set(ctrl.x,ctrl.y,-ctrl.z).clampLength(0,1).applyQuaternion(this.q)
  const speed=ctrl.boost?23:12.8
  this.vel.lerp(desired.multiplyScalar(speed),1-Math.exp(-dt*6.7))
  this.bank+=(ctrl.x*.64-ctrl.roll*.55-this.bank)*(1-Math.exp(-dt*6))
  this.thrust=clamp(this.vel.length()/20,0,1)
  for(const key of ['x','y','z']){
   const old=this.pos[key];this.pos[key]+=this.vel[key]*dt
   if(!inside(this.world,this.pos,.82)||this.core.hp>0&&this.pos.distanceToSquared(this.core.p)<14.4){
    this.pos[key]=old;this.vel[key]=0
   }
  }
 }
 shoot(ctrl){
  const t=this.target,auto=ctrl.auto&&t&&t.p.distanceTo(this.pos)<30
  if((ctrl.fire||auto)&&this.delay<=0){
   this.delay=.157-this.tier*.015;this.flash=1;this.sound('laser',.81)
   let impact=t?.p.clone()
   if(t){
    const dist=t.p.distanceTo(this.pos)
    impact.lerp(this.pos,Math.min(1,t.r*.79/Math.max(dist,.01)))
    this.damage(t,8+(this.tier-1)*4,impact)
   }else{
    impact=this.pos.clone()
    for(let i=0;i<102;i++){impact.addScaledVector(this.forward,.55);if(!inside(this.world,impact,.03))break}
    impact.addScaledVector(this.forward,-.57);this.burst(impact,0x64eaff,.23)
   }
   this.beams.push({p:impact,life:.092})
  }
  if(ctrl.missile&&this.reload<=0){
   this.reload=.65
   if(!this.missiles){this.notify('No missiles remaining',1);return}
   this.sound('missile');this.missiles--
   this.shots.push({p:this.pos.clone(),v:this.forward.clone().multiplyScalar(35),life:2.8,target:t,missile:true})
  }
 }
 damage(d,amount,p){
  if(d.hp<=0||(d===this.core&&!this.key))return
  this.hit=1;d.flash=1;d.hp-=amount
  if(d.hp>0){this.burst(p,0xffb146,.44);this.sound('hit',.44,p);return}
  this.burst(d.p,0xff7128,d===this.core?6:2.3)
  this.shake=Math.max(this.shake,d===this.core?1:.26)
  if(d===this.core){
   this.sound('heavy');this.score+=1600;this.escape=true
   this.notify('Reactor destroyed · Return to the hangar',3)
   this.sound('alarm');this.nav()
  }else{
   this.sound('explosion',.85,d.p);this.score+=[150,350,300][d.type];this.kills++
   if(this.kills%3===0)this.items.push({kind:this.kills%6?'shield':'missile',p:d.p.clone()})
  }
 }
 acquire(item){
  item.gone=true
  const k=item.kind
  if(k==='key'){
   this.key=true;this.score+=500;this.sound('key');this.sound('door');this.notify('Access granted · Reactor unlocked',2.4)
  }else{
   this.sound('pickup');this.score+=50
   if(k==='shield'){this.shield=Math.min(100,this.shield+40);this.notify('Shields restored')}
   if(k==='missile'){this.missiles+=4;this.notify('4 missiles collected')}
   if(k==='power'){this.tier=Math.min(3,this.tier+1);this.notify('Laser upgraded to level '+this.tier)}
  }
 }
 enemies(dt){
  for(const d of this.drones){
   if(d.hp<=0)continue
   d.flash=Math.max(0,d.flash-dt*6)
   const dist=d.p.distanceTo(this.pos)
   if(dist>53)continue
   const t=this.time*(d.type===2?1.5:.82)+d.seed
   const dest=b.copy(d.home)
   dest.x+=Math.sin(t)*1.83;dest.y+=Math.cos(t*.81)*1.58;dest.z+=Math.sin(t*.93)*1.9
   if(inside(this.world,dest,d.r)&&dest.distanceToSquared(this.core.p)>19)d.p.lerp(dest,1-Math.exp(-dt*3.1))
   if(dist>32||!clear(this.world,d.p,this.pos))continue
   d.cool-=dt
   if(d.cool<=0){
    const dir=c.subVectors(this.pos,d.p).addScaledVector(this.vel,Math.min(.45,dist*.03)).normalize()
    const speed=[11,13,16][d.type]
    this.shots.push({p:d.p.clone(),v:dir.clone().multiplyScalar(speed),life:4,damage:[7,12,9][d.type]*this.rules[0]})
    this.sound('laser',.26,d.p);d.cool=([2.35,2.05,1.58][d.type]+.17*Math.sin(t))/this.rules[1]
   }
  }
 }
 projectiles(dt){
  for(const s of this.shots){
   s.life-=dt
   if(s.target?.hp>0)s.v.lerp(b.subVectors(s.target.p,s.p).normalize().multiplyScalar(36),1-Math.exp(-dt*13))
   const prev=b.copy(s.p)
   s.p.addScaledVector(s.v,dt)
   const wall=!inside(this.world,s.p,.12)||!clear(this.world,prev,s.p)
   if(s.missile){
    const foes=[...this.drones,this.core].filter(d=>d.hp>0)
    if(wall||foes.some(d=>s.p.distanceTo(d.p)<d.r+.48)){
     s.life=0;this.sound('explosion',.76,s.p);this.burst(s.p,0xffbe65,2)
     for(const d of foes){
      const dist=s.p.distanceTo(d.p)-d.r
      if(dist<4.4&&clear(this.world,d.p,s.p))this.damage(d,64*clamp(1-dist/5,.12,1),s.p)
     }
    }
   }else if(wall){s.life=0;this.burst(s.p,0xff6b3d,.29)}
   else if(s.p.distanceToSquared(this.pos)<1.15){
    this.shield=Math.max(0,this.shield-s.damage);this.hurt=1;this.shake=.45;s.life=0;this.sound('hurt')
    if(!this.shield)this.result='dead'
   }
  }
  this.shots=this.shots.filter(s=>s.life>0)
 }
 tick(dt,ctrl){
  if(this.result)return
  this.time+=dt;this.delay-=dt;this.reload-=dt;this.messageTime-=dt
  for(const [k,r] of [['flash',12],['hit',7],['hurt',2],['shake',2.3]])this[k]=Math.max(0,this[k]-dt*r)
  for(const b of this.beams)b.life-=dt
  this.beams=this.beams.filter(b=>b.life>0)
  for(const e of this.world.edges)if(e.locked&&this.key)e.open=Math.min(1,e.open+dt*1.4)
  this.move(dt,ctrl)
  this.enemies(dt)
  for(const i of this.items)if(!i.gone&&i.p.distanceToSquared(this.pos)<5.76&&(i.kind!=='shield'||this.shield<100))this.acquire(i)
  this.nav();this.aim(ctrl);this.shoot(ctrl);this.projectiles(dt)
  if(this.escape&&!this.result){
   const old=Math.ceil(this.remaining)
   this.remaining-=dt
   if(Math.ceil(this.remaining)!==old&&old<=12)this.sound('alarm',.68)
   if(this.remaining<=0){this.remaining=0;this.result='dead'}
   else if(Math.abs(this.pos.z-this.world.gate.z)<.8&&this.pos.distanceToSquared(this.world.gate)<8.7){
    this.result='win';this.score+=1000+10*Math.floor(this.remaining)+5*Math.round(this.shield)
   }
  }
 }
}
