import {Flight} from '../dist/sim.js'
import {clear,inside,guide,nearRoom,route,makeWorld} from '../dist/mine.js'
import {Vector3 as V} from '../dist/lib/three.webgpu.min.js'
import assert from 'node:assert/strict'

const clamp=(v,lo,hi)=>Math.max(lo,Math.min(v,hi))
const args=process.argv.slice(2)
const log=args.includes('--log')?console.log:()=>{}
function fly(n,{fps=60,difficulty='normal',mode='engage',assist=true,boost=false,invert=false,pivot=2.25}={}){
  const f=new Flight(n,{difficulty,invert})
  const dt=1/fps, stats={sec:n+1,mode,difficulty,fps,boost,invert,assist}
  const marks=[f.room]
  let lastpos=f.pos.clone(),lasttime=0
  let wasted=0
  log('Launching',f.world.spec.name,stats)
  for(let i=0;i<fps*260&&!f.result;i++){
    let next=f.waypoint
    let enemy=null
    if(mode==='engage'||mode==='strafe'){
      // A pilot may choose a visible drone ahead of reaching its room.
      const threats=f.drones.filter(d=>d.hp>0&&d.p.distanceTo(f.pos)<31&&clear(f.world,f.pos,d.p))
      threats.sort((a,b)=>a.p.distanceToSquared(f.pos)-b.p.distanceToSquared(f.pos))
      enemy=threats[0]
    }
    const aim=enemy?.p??next
    const delta=aim.clone().sub(f.pos)
    const yaw=Math.atan2(delta.dot(f.side),delta.dot(f.forward))
    const pitch=-Math.asin(clamp(delta.clone().normalize().dot(f.up),-1,1))
    const lookX=clamp(yaw,-pivot*dt,pivot*dt),lookY=clamp(pitch,-pivot*dt,pivot*dt)
    const desired=next.clone().sub(f.pos)
    const len=desired.length()
    desired.normalize()
    const go=clamp((desired.dot(f.forward)-.84)*9,0,1)
    let thrust=go
    if(enemy&&mode==='engage') thrust=0
    const strafe=mode==='strafe'
    const isBoost=boost&&len>8 && (strafe||go>.99)
    const missile=f.target&&f.target.hp>8&&f.missiles>0&&f.reload<=0&&(f.target.kind==='core'||f.target.type!==0)
    const ctrl={lookX,lookY:invert?-lookY:lookY,roll:0,x:strafe?desired.dot(f.side):0,y:strafe?desired.dot(f.up):0,z:strafe?desired.dot(f.forward):thrust,boost:isBoost,assist,auto:true,fire:false,missile}
    const before={k:f.key,e:f.escape,room:f.room,kills:f.kills,shield:f.shield}
    f.tick(dt,ctrl)
    f.events.length=0
    if(missile&&f.shots.some(s=>s.missile&&s.target?.hp<=0&&s.life>2.8-dt*1.1))wasted++
    assert(inside(f.world,f.pos,.82))
    assert([f.pos.x,f.pos.y,f.pos.z,f.q.w,f.shield,f.score].every(Number.isFinite))
    assert(Math.abs(f.q.length()-1)<1e-6)
    if(before.room!==f.room) marks.push(f.room)
    if(!before.k&&f.key)stats.key=+f.time.toFixed(1)
    if(!before.e&&f.escape)stats.core=+f.time.toFixed(1)
    if(!before.k&&f.key||!before.e&&f.escape||before.room!==f.room||before.kills!==f.kills||before.shield!==f.shield||f.result) {
      log(f.time.toFixed(2),f.objective,f.marker,'room',f.room,'pos',f.pos.toArray().map(x=>+x.toFixed(1)),'target',f.target?.type, 'shield',f.shield,'kills',f.kills,'core',f.core.hp,'missiles',f.missiles,'result',f.result)
    }
    if(lastpos.distanceTo(f.pos)>1||enemy||f.target) {
      lastpos.copy(f.pos); lasttime=f.time
    } else if(f.time-lasttime>7) {
      stats.stuck=[f.room,['at',...f.pos.toArray()],['next',...f.waypoint.toArray()],['fwd',...f.forward.toArray()]]
      break
    }
  }
  const result={...stats,result:f.result??'stalled',tm:+f.time.toFixed(2),shield:+f.shield.toFixed(2),kills:f.kills,total:f.drones.length,score:f.score,remaining:+f.remaining.toFixed(1),path:marks.join('→'),wasted}
  if(f.result==='win'){
    assert(f.key&&f.escape&&f.core.hp<=0)
    assert(f.pos.distanceTo(f.world.gate)<3.31)
    assert(stats.key<stats.core&&stats.core<result.tm)
    const t=f.time
    f.tick(dt,{})
    assert.equal(f.time,t)
  }
  return result
}
function controls(){
  const ctrl={lookX:0,lookY:0,roll:0,x:0,y:0,z:0,boost:false,assist:false,auto:false,fire:false,missile:false}
  for(const [key,axis,dir] of [['x','x',1],['y','y',1],['z','z',-1]]){
    for(const sign of [-1,1]) {
      const f=new Flight(0,{difficulty:'normal'}), old=f.pos.clone()
      for(let j=0;j<8;j++)f.tick(1/60,{...ctrl,[key]:sign})
      assert(Math.sign(f.pos[axis]-old[axis])===dir*sign)
    }
  }
  const f=new Flight(0,{difficulty:'normal'})
  f.tick(1/60,{...ctrl,lookX:Math.PI/2})
  assert(f.forward.x>.999)
  f.tick(1/60,{...ctrl,lookY:-Math.PI/2})
  assert(f.forward.y>.999)
  f.tick(1/60,{...ctrl,roll:1})
  assert(Math.abs(f.side.z)>.02)
  const f2=new Flight(0,{difficulty:'normal'})
  for(let j=0;j<5*60;j++)f2.tick(1/60,{...ctrl,x:1})
  assert(f2.pos.x>37&&f2.pos.x<37.181)
  for(const n of [0,1,2,3]){
    const w=makeWorld(n),e=w.edges.find(e=>e.locked)
    assert(e)
    assert(!inside(w,e.mid,.82))
    assert(!clear(w,w.rooms[e.a].p,w.rooms[e.b].p))
    e.open=1
    assert(inside(w,e.mid,.82))
    assert(clear(w,w.rooms[e.a].p,w.rooms[e.b].p))
    for(let i=0;i<w.rooms.length;i++)for(let j=0;j<w.rooms.length;j++){
      const r=route(w,i,j)
      assert(r[0]===i&&r.at(-1)===j)
    }
  }
  console.log('Basic controls, collisions, nav paths, and closed/open reactor access passed')
}
controls()
const runs=[]
for(const n of [0,1,2,3]){
  if(args.includes('--matrix')) {
    for(const fps of [30,60,120])
      for(const difficulty of ['casual','normal','hard'])
        for(const mode of ['engage','guide','strafe'])
          for(const boost of [false,true])runs.push(fly(n,{fps,difficulty,mode,boost,assist:fps!==120,invert:fps===120}))
  } else runs.push(fly(n))
}
if(!args.includes('--matrix'))console.table(runs)
else {
  const tally={}
  for(const r of runs){
    const key=[r.sec,r.difficulty,r.mode].join(' ')
    const t=tally[key]??={win:0,dead:0,stalled:0,minShield:100,maxTime:0,wasted:0}
    t[r.result]++
    t.minShield=Math.min(t.minShield,r.shield)
    t.maxTime=Math.max(t.maxTime,r.tm)
    t.wasted+=r.wasted
    if(r.result==='stalled')console.log('Stall',JSON.stringify(r))
  }
  console.table(tally)
  console.log({total:runs.length,passed:runs.filter(r=>r.result==='win').length,stalls:runs.filter(r=>r.result==='stalled').length})
}
if(args.includes('--locked')){
  const checks=[]
  for(const fps of [20,24,30,36,45,60]){
    const f=new Flight(0,{difficulty:'normal'})
    const edge=f.world.edges.find(e=>e.locked)
    // Place the starting craft in the chamber preceding the locked door.
    // No item, shield, drone or timer state is changed.
    f.pos.copy(f.world.rooms[edge.a].p)
    f.q.setFromUnitVectors(f.forward,edge.dir)
    const ctrl={x:0,y:0,z:0,lookX:0,lookY:0,roll:0,missile:true}
    let crossed=false
    for(let i=0;i<fps*6;i++){
      f.tick(1/fps,ctrl)
      crossed ||= f.shots.some(s=>s.missile&&s.p.clone().sub(edge.mid).dot(edge.dir)>0)
    }
    checks.push({fps,door:edge.open,key:f.key,coreHP:f.core.hp,escape:f.escape,crossed})
  }
  console.table(checks)
  assert(checks.every(c=>!c.crossed&&!c.key&&!c.door&&!c.escape&&c.coreHP===220),'Closed door must stop missile and protect reactor.')
}
assert(!runs.some(r=>r.result==='stalled'))
for(const n of [1,2,3,4]) assert(runs.some(r=>r.sec===n&&r.result==='win'))
