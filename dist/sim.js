import {Vector3 as V,Quaternion,Euler} from './lib/three.webgpu.min.js'
import {makeWorld,inside,nearRoom,route,guide,clear} from './mine.js'
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x))
const a=new V(),b=new V(),c=new V(),delta=new Quaternion(),angles=new Euler(0,0,0,'YXZ')
const rules={casual:[.58,.74,1.22],normal:[1,1,1],hard:[1.42,1.26,.86]}
export class Flight{
 constructor(n,settings,score=0){
  this.settings=settings
  this.world=makeWorld(n)
  this.pos=new V(0,.3,25);this.vel=new V();this.q=new Quaternion()
  this.forward=new V(0,0,-1);this.side=new V(1,0,0);this.up=new V(0,1,0)
  this.shield=100;this.missiles=6;this.tier=1;this.score=this.startScore=score;this.room=0
  this.key=false;this.escape=false;this.result=null
  this.kills=0;this.time=0;this.delay=0;this.reload=0;this.hurt=this.hit=this.flash=this.shake=this.messageTime=this.bank=this.thrust=0
  this.rules=rules[settings.difficulty]||rules.normal;this.remaining=this.world.spec.time*this.rules[2]
  this.events=[];this.shots=[];this.drones=[];this.items=[];this.target=null
  this.charge=100;this.drive=100;this.boosting=false;this.recovering=false
  this.weapon=0;this.findCrew=false;this.relays=0;this.rescued=0;this.checkpoint=null;this.lastHurt=new V()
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
  for(const zone of spec.relays||[])this.items.push({kind:'relay',zone,p:zone?rooms[zone].p.clone():new V(n===1?21:-21,8,9)})
  for(const zone of spec.rescue)this.items.push({kind:'pod',zone,p:rooms[zone].p.clone().add(new V(0,3.1,-2.5))})
  if(spec.boss){
   const p=rooms[spec.boss].p.clone().add(new V(6.8,0,0)),max=n===2?238:330
   this.boss={boss:true,type:1,p,home:p.clone(),zone:spec.boss,hp:max,max,r:2.56,flash:0,seed:4.9,cool:1.4}
   this.drones.push(this.boss)
  }
  if(n>0){
   const p=new V(-9,4,6)
   this.drones.push({type:0,p,home:p.clone(),zone:0,hp:32,max:32,r:1.06,flash:0,seed:4,cool:2})
  }
  this.nav()
 }
 get unlocked(){return this.key&&this.relays===(this.world.spec.relays?.length||0)}
 get vulnerable(){return this.unlocked&&!(this.boss?.hp>0)}
 swap(){
  this.weapon=1-this.weapon;this.sound('ui');this.notify(this.weapon?'Arc burst selected':'Twin laser selected',1.1)
 }
 snapshot(){
  this.checkpoint={
   n:this.world.n,score:this.score,startScore:this.startScore,room:this.room,
   state:Object.fromEntries(['shield','missiles','tier','kills','time','key','relays','rescued','weapon'].map(k=>[k,this[k]])),
   q:this.q.clone(),pos:this.pos.clone(),
   health:this.drones.map(d=>d.hp),items:this.items.map(i=>({...i,p:i.p.clone()})),visited:this.world.rooms.map(r=>r.visited)
  }
 }
 restore(point){
  this.checkpoint=point
  Object.assign(this,point.state);this.score=point.score;this.startScore=point.startScore
  this.shield=Math.max(65,this.shield);this.q.copy(point.q);this.pos.copy(point.pos)
  this.items=point.items.map(i=>({...i,p:i.p.clone()}))
  this.drones.forEach((d,i)=>{d.hp=point.health[i];d.cool=2})
  this.world.rooms.forEach((r,i)=>r.visited=point.visited[i])
  this.nav();this.notify('Checkpoint restored')
 }
 nav(){
  const w=this.world,id=nearRoom(w,this.pos)
  this.room=id;w.rooms[id].visited=true
  const relay=this.items.find(i=>i.kind==='relay'&&!i.gone)
  const pod=this.findCrew&&!this.escape&&this.items.find(i=>i.kind==='pod'&&!i.gone)
  const task=this.escape?'exit':pod?'pod':!this.key?'key':relay?'relay':this.boss?.hp>0?'boss':'core'
  this.destination=this.escape?0:pod?pod.zone:!this.key?w.key.id:relay?.zone??w.core.id
  this.path=route(w,id,this.destination)
  const goal=this.goal=this.escape?w.gate:pod?pod.p:task==='relay'?relay.p:task==='boss'?this.boss.p:w.rooms[this.destination].p
  this.waypoint=guide(w,this.pos,id,this.path,goal)
  this.distance=Math.round(this.pos.distanceTo(this.waypoint))
  this.objective={pod:'Rescue the crew',exit:'Reach the surface gate',key:'Collect the access key',relay:relay?.zone===0?'Link surface antenna':'Activate relay '+(this.relays+1)+' / '+w.spec.relays?.length,boss:'Defeat the guardian',core:'Destroy the reactor'}[task]
  const label={pod:'Crew pod',exit:'Exit',key:'Access key',relay:'Relay',boss:'Guardian',core:'Reactor'}[task]
  this.marker=this.waypoint===w.rooms[id].p&&this.path.length>1?w.rooms[id].name:this.path.length<=1?label:w.rooms[this.path[1]].name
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
  if(this.vulnerable)test(this.core)
  this.target=target;this.aimLocked=!!target
 }
 move(dt,ctrl){
  const yaw=-ctrl.lookX,pitch=-ctrl.lookY*(this.settings.invert?-1:1)
  delta.setFromEuler(angles.set(pitch,yaw,ctrl.roll*dt*2.05,'YXZ'))
  this.q.multiply(delta).normalize()
  this.forward.set(0,0,-1).applyQuaternion(this.q)
  this.side.set(1,0,0).applyQuaternion(this.q);this.up.set(0,1,0).applyQuaternion(this.q)
  const desired=a.set(ctrl.x,ctrl.y,-ctrl.z).clampLength(0,1).applyQuaternion(this.q)
  if(this.drive>28)this.recovering=false
  this.boosting=!!(ctrl.boost&&!this.recovering&&desired.lengthSq()>.04)
  this.drive=clamp(this.drive+dt*(this.boosting?-24:17),0,100)
  if(this.drive<=0)this.recovering=true
  const speed=this.boosting?25.5:13.5
  const drag=desired.lengthSq()<.001?4.5:this.boosting?5.1:6.2
  this.vel.lerp(desired.multiplyScalar(speed),1-Math.exp(-dt*drag))
  this.bank+=(ctrl.x*.64-ctrl.roll*.55-this.bank)*(1-Math.exp(-dt*6))
  this.thrust=clamp(this.vel.length()/20,0,1)
  for(const key of ['x','y','z']){
   const old=this.pos[key];this.pos[key]+=this.vel[key]*dt
   if(!inside(this.world,this.pos,.82)||this.core.hp>0&&this.pos.distanceToSquared(this.core.p)<14.4){
    if(Math.abs(this.vel[key])>11){this.sound('hit',.28);this.shake=Math.max(.14,this.shake)}
    this.pos[key]=old;this.vel[key]*=-.12
   }
  }
 }
 shoot(ctrl){
  const t=this.target,auto=ctrl.auto&&t&&t.p.distanceTo(this.pos)<30
  if((ctrl.fire||auto)&&this.delay<=0&&this.weapon&&this.charge>=22){
   this.delay=.46;this.flash=1;this.charge-=22;this.sound('arc')
   const reach=30
   const foes=[...this.drones,...this.vulnerable?[this.core]:[]].filter(d=>d.hp>0&&d.p.distanceTo(this.pos)<reach&&clear(this.world,this.pos,d.p))
   const first=t&&foes.includes(t)?t:null
   const impact=first?.p.clone()||this.pos.clone()
   if(!first)for(let i=0;i<60;i++){
    impact.addScaledVector(this.forward,.5)
    if(!inside(this.world,impact,.02)){impact.addScaledVector(this.forward,-.51);break}
   }
   this.beams.push({p:impact,arc:true,life:.17})
   this.burst(impact,0x9d7dff,.58)
   if(first){
    this.damage(first,43+8*this.tier,impact)
    for(const d of foes)if(d!==first&&d.p.distanceTo(impact)<11&&clear(this.world,impact,d.p)){
     this.beams.push({from:impact,p:d.p.clone(),arc:true,life:.17})
     this.damage(d,24+5*this.tier,d.p)
    }
   }
  }
  if((ctrl.fire||auto)&&this.delay<=0){
   if(this.weapon){this.notify('Arc recharging · Laser active',.95);this.weapon=0}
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
  if(d.hp<=0||(d===this.core&&!this.vulnerable))return
  this.hit=1;d.flash=1;d.hp-=amount
  if(d.hp>0){this.burst(p,0xffb146,.44);this.sound('hit',.44,p);return}
  this.burst(d.p,0xff7128,d===this.core?6:2.3)
  this.shake=Math.max(this.shake,d===this.core?1:.26)
  if(d===this.core){
   this.sound('heavy');this.score+=1600;this.escape=true
   this.notify('Reactor destroyed · Reach the surface gate',3)
   this.sound('alarm');this.nav()
  }else{
   if(d.boss){this.score+=1650;this.shake=.8;this.sound('heavy');this.notify('Guardian down · Reactor exposed');this.burst(d.p,0xd6aeff,4)}
   this.sound('explosion',.85,d.p);this.score+=[150,350,300][d.type];this.kills++
   if(this.kills%3===0)this.items.push({kind:this.kills%6?'shield':'missile',p:d.p.clone()})
  }
 }
 acquire(item){
  item.gone=true
  const k=item.kind
  if(k==='key'){
   this.key=true;this.score+=500;this.sound('key');this.notify(this.unlocked?'Reactor unlocked · Checkpoint saved':'Key secured · Checkpoint saved',2.4)
   this.snapshot()
  }else if(k==='relay'){
   this.relays++;this.score+=600;this.sound('key')
   this.notify(this.unlocked?'Reactor unlocked · Checkpoint saved':'Relay online · Checkpoint saved')
   this.snapshot()
  }else if(k==='pod'){
   this.findCrew=false;this.rescued++;this.shield=Math.min(100,this.shield+25);this.score+=1000;this.sound('key')
   this.notify('Crew rescued · +1,000 points')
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
   const sees=dist<34&&clear(this.world,d.p,this.pos)
   if(d.boss){
    const phase=this.time*(d.hp<d.max*.5?1.05:.62)
    dest.copy(this.core.p).add(new V(6.8*Math.cos(phase),3.7*Math.sin(phase*2),6.8*Math.sin(phase)))
   }else if(d.type!==1&&sees){
    // Scouts close the gap. Interceptors dodge sideways across the pilot's line of sight.
    const aim=a.subVectors(this.pos,d.p).normalize()
    const flank=c.crossVectors(aim,this.up).normalize()
    dest.copy(d.p).addScaledVector(aim,clamp(dist-(d.type===2?10:6),-4,6))
    dest.addScaledVector(flank,(d.type===2?4:1.8)*Math.sin(t*1.8))
    dest.y+=1.7*Math.sin(t*1.6)
   }
   const step=a.copy(d.p).lerp(dest,1-Math.exp(-dt*(d.boss?3.4:d.type===2?1.65:1.17)))
   if(inside(this.world,step,d.r)&&step.distanceToSquared(this.core.p)>(d.boss?29:21)&&step.distanceToSquared(this.pos)>(d.r+1)**2){
    d.p.copy(step);d.zone=nearRoom(this.world,d.p)
   }
   if(!sees)continue
   d.cool-=dt
   if(d.cool<=0){
    const dir=c.subVectors(this.pos,d.p).addScaledVector(this.vel,Math.min(.45,dist*.03)).normalize()
    const speed=[11,13,16][d.type]
    this.shots.push({p:d.p.clone(),v:dir.clone().multiplyScalar(speed),life:4,damage:[7,12,9][d.type]*this.rules[0]})
    if(d.boss)for(const side of [-1,1]){
     this.shots.push({p:d.p.clone(),v:dir.clone().addScaledVector(this.side,side*.18).normalize().multiplyScalar(13),life:4,damage:7*this.rules[0]})
    }
    this.sound('laser',.26,d.p);d.cool=d.boss?(d.hp<d.max*.5?1.02:1.52):([2.35,2.05,1.58][d.type]+.17*Math.sin(t))/this.rules[1]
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
    this.shield=Math.max(0,this.shield-s.damage);this.lastHurt.copy(s.v).negate().normalize();this.hurt=1;this.shake=.45;s.life=0;this.sound('hurt')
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
  this.charge=Math.min(100,this.charge+dt*(this.world.rooms[this.room].role==='depot'?54:10))
  for(const e of this.world.edges){
   if(e.locked){
    if(this.unlocked){if(!e.open)this.sound('door',.48);e.open=Math.min(1,e.open+dt*1.4)}
   }else if(e.door){
    const near=e.mid.distanceToSquared(this.pos)<13**2
    if(near||this.shots.some(s=>s.missile&&s.p.distanceToSquared(e.mid)<9**2)||this.drones.some(d=>d.hp>0&&d.p.distanceToSquared(e.mid)<5**2))e.wait=1.65
    else e.wait=Math.max(0,(e.wait||0)-dt)
    if(e.wait>0&&!e.open&&near)this.sound('door',.57,e.mid)
    e.open=clamp(e.open+dt*(e.wait>0?2.65:-1.1),0,1)
   }
  }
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
