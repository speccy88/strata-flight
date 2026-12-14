import assert from 'node:assert/strict'
import {Flight} from '../dist/sim.js'
import {inside} from '../dist/mine.js'
const input={lookX:0,lookY:0,roll:0,x:0,y:0,z:0}
for(const n of [0,1,2,3]){
 const f=new Flight(n,{difficulty:'normal'})
 const pod=f.items.find(i=>i.kind==='pod')
 f.shield=32;f.acquire(pod);assert.equal(f.rescued,1);assert.equal(f.shield,57)
 const key=f.items.find(i=>i.kind==='key')
 f.pos.copy(key.p);f.tick(.01,input)
 assert(f.key);assert(f.checkpoint)
 if(n)assert(!f.unlocked)
 const x=new Flight(n,{difficulty:'normal'})
 x.restore(f.checkpoint)
 assert(x.key&&x.score===f.score&&x.shield===65&&x.rescued===1&&x.pos.equals(f.pos))
 for(const item of x.items.filter(i=>i.kind==='relay'))x.acquire(item)
 assert(x.unlocked)
 if(x.boss){
  const hp=x.core.hp;x.damage(x.core,100,x.core.p);assert.equal(x.core.hp,hp)
  x.damage(x.boss,5000,x.boss.p)
 }
 assert(x.vulnerable)
 x.damage(x.core,1000,x.core.p);assert(x.escape)
 x.pos.copy(x.world.gate);x.tick(.01,input);assert.equal(x.result,'win')
 const door=f.world.edges.find(e=>e.door);f.pos.copy(door.mid).addScaledVector(door.dir,6)
 for(let i=0;i<60;i++)f.tick(1/60,input)
 assert.equal(door.open,1)
 f.pos.copy(f.world.rooms[0].p)
 for(let i=0;i<180;i++)f.tick(1/60,input)
 assert.equal(door.open,0)
 assert(!inside(f.world,door.mid))
}
const f=new Flight(0,{difficulty:'normal'})
f.drones[0].p.set(0,0,19);f.drones[1].p.set(2,0,19)
f.swap();f.tick(1/60,{...input,fire:true})
assert(f.charge===78&&f.beams.length===2&&f.drones[0].hp<=0&&f.drones[1].hp<f.drones[1].max)
for(let i=0;i<260;i++)f.tick(1/60,{...input,x:1,boost:true})
assert(f.recovering&&!f.boosting)
for(let i=0;i<370;i++)f.tick(1/60,input)
assert.equal(f.drive,100)
console.log('Rescues, checkpoint, interlocks, guardians, escape, automatic doors, arc and boost passed.')
