import {Vector3 as V} from './lib/three.webgpu.min.js'

import {onSurface} from './basin.js'
export const missions=[
 {name:'Cobalt Station',type:'Transfer facility',time:80,
  rooms:[[0,0,0,9,'Launch site','start'],[0,0,-1,11,'Freight hub','hub'],[-1,0,-1,10,'Security','key'],[0,-1,-1,10,'Lower shaft','rock'],[0,-1,-2,12,'Reactor','core'],[1,0,-1,9,'Supply bay','depot']],
  links:[[0,1],[1,2],[1,3],[3,4],[1,5]],bots:[[],[0,0],[0],[1,0],[1,0],[]],items:[[0,'power',3,0,-3],[1,'shield',5,0,0],[2,'missile',-4,0,2],[3,'shield',-4,0,3],[5,'power',-1,1,0],[5,'missile',2,-1,0]]},
 {name:'Ember Fault',type:'Deep ore refinery',time:95,
  rooms:[[0,0,0,9,'Launch site','start'],[0,0,-1,11,'Ore mill','rock'],[0,1,-1,10,'Gantry','hub'],[1,1,-1,9,'Control','key'],[1,0,-1,11,'Smelter','forge'],[1,0,-2,9,'Foundry','rock'],[1,-1,-2,12,'Reactor','core'],[0,0,-2,9,'Coolant station','depot']],
  links:[[0,1],[1,2],[2,3],[3,4],[4,1],[4,5],[5,6],[1,7],[7,5]],bots:[[],[0,1],[0,0],[2],[1,0],[2,0],[0,1,1],[0]],items:[[1,'power',-4,1,-2],[2,'shield',-3,0,-2],[3,'missile',4,1,3],[4,'shield',5,0,0],[5,'power',2,0,-4],[6,'shield',-6,1,0],[7,'shield',-2,0,-2],[7,'missile',2,0,2]]},
 {name:'Helix Depths',type:'Geothermal mine',time:110,
  rooms:[[0,0,0,10,'Launch site','start'],[0,0,-1,11,'Main shaft','forge'],[0,-1,-1,9,'Intake','rock'],[-1,-1,-1,10,'Cooling array','hub'],[-1,-1,-2,10,'Operations','key'],[0,-1,-2,9,'Drilling bay','rock'],[0,0,-2,10,'Transit','hub'],[1,0,-2,10,'Turbine','forge'],[1,1,-2,12,'Reactor','core'],[-1,0,-1,9,'Depot','depot']],
  links:[[0,1],[1,2],[2,3],[3,4],[4,5],[5,6],[6,7],[7,8],[2,5],[6,1],[1,9],[9,3]],bots:[[],[2,0],[1,0],[0,1,0],[2,1],[2,0,0],[1,2],[2,2],[2,1,1],[0]],items:[[1,'missile',-3,0,4],[2,'power',2,0,-4],[3,'shield',2,1,0],[4,'power',-4,0,-2],[5,'shield',3,0,2],[6,'missile',-5,-2,4],[7,'shield',4,1,-3],[8,'shield',6,0,0],[9,'shield',-3,-1,2],[9,'power',3,0,-2]]}
]
missions.push({
 name:'Meridian Rift',type:'Orbital lift terminal',time:105,
 rooms:[
  [0,0,0,10,'Launch site','start'],[0,0,-1,12,'Lift junction','hub'],[1,0,-1,10,'Loading dock','depot'],
  [1,1,-1,11,'Upper shaft','rock'],[1,1,-2,10,'Uplink','key'],[1,0,-2,10,'Tramway','hub'],
  [0,0,-2,11,'Sorting plant','forge'],[-1,0,-2,10,'Press hall','hub'],[-1,-1,-2,10,'Brine tank','rock'],
  [-1,-1,-3,10,'Cold store','depot'],[0,-1,-3,10,'Feed pump','forge'],[0,0,-3,10,'Service lift','hub'],
  [0,1,-3,12,'Power bus','forge'],[0,1,-4,13,'Reactor','core'],[-1,0,-1,10,'Warehouse','depot']
 ],
 links:[[0,1],[1,2],[2,3],[3,4],[4,5],[5,6],[6,1],[6,7],[7,8],[8,9],[9,10],[10,11],[11,12],[12,13],[11,6],[7,14],[14,1],[2,5]],
 bots:[[0,2],[1,0],[0,0],[1,0],[2,1],[1],[2,0],[1,2],[0,1],[2,2],[0,0],[1,0],[2,0],[1,2],[0]],
 items:[[0,'power',0,0,3],[2,'shield',1,0,-2],[3,'missile',-2,0,1],[4,'power',1,1,2],[6,'shield',0,2,1],[7,'missile',0,0,2],[8,'shield',-1,-1,1],[9,'missile',2,0,0],[10,'shield',2,0,1],[11,'shield',0,1,2],[12,'missile',0,1,0],[13,'shield',-1,-2,7],[14,'power',2,1,0]]
})
// Secondary facilities and operations are defined by room id. Each leg
// stays navigable even if the player collects the access key out of order.
const operations=[
 {rescue:[5],gates:[1,3],brief:'Recover the key in Security. A stranded crew pod is in the supply bay.'},
 {relays:[7,0],rescue:[2],gates:[1,4,7],brief:'Recover the control key and activate the coolant station and surface antenna. A crew pod is on the gantry.'},
 {relays:[5,9],rescue:[3,7],gates:[2,4,6,10],boss:8,brief:'Find the key, activate both relays and defeat the reactor guardian. Two crews await rescue.'},
 {relays:[0,9,12],rescue:[2,8,14],gates:[2,4,6,8,10,12,15],boss:13,brief:'Connect the surface antenna and restart the lift at Cold Store and Power Bus. Destroy the guardian before attacking the core.'}
]
missions.forEach((m,i)=>Object.assign(m,operations[i]))
export const hall=4.6, bevel=1.7,grid=36
const axis=['x','y','z']
export function makeWorld(n){
 const spec=missions[n]
 const rooms=spec.rooms.map(([x,y,z,r,name,role],id)=>({id,p:new V(x*grid,y*grid,z*grid),r,name,role,neighbors:[],visited:!id}))
 const key=rooms.find(r=>r.role==='key'),core=rooms.find(r=>r.role==='core')
 const edges=spec.links.map(([a,b],i)=>{
  const A=rooms[a],B=rooms[b],mid=A.p.clone().lerp(B.p,.5),dir=B.p.clone().sub(A.p).normalize(),ax=axis.findIndex(x=>dir[x]!==0)
  const edge={a,b,mid,dir,i,ax,along:axis[ax],u:ax===0?'z':'x',v:ax===1?'z':'y',locked:b===core.id,open:b===core.id?0:1}
  edge.door=spec.gates.includes(i)
  if(edge.door)edge.open=0
  A.neighbors.push({id:b,dir,edge});B.neighbors.push({id:a,dir:dir.clone().negate(),edge})
  return edge
 })
 const gate=new V(0,0,32)
 return {n,spec,rooms,edges,key,core,gate}
}
// Volumes in the same space as the rendered wall surfaces. A swept ship fits
// through a portal by allowing the mouth to overlap the end of the corridor.
export function inside(world,p,r=0){
 if(onSurface(world,p,r))return true
 for(const m of world.rooms){
  const s=m.r-r
  if(Math.abs(p.x-m.p.x)<=s&&Math.abs(p.y-m.p.y)<=s&&Math.abs(p.z-m.p.z)<=s)return true
 }
 for(const e of world.edges){
  const d=p[e.along]-e.mid[e.along],x=Math.abs(p[e.u]-e.mid[e.u]),y=Math.abs(p[e.v]-e.mid[e.v])
  if(Math.abs(d)>18||Math.max(x,y)>hall-r||x+y>2*hall-bevel-1.415*r)continue
  if(e.open<1&&Math.abs(d)<.32+r&&(e.open===0||y+r>hall*e.open))continue
  return true
 }
 return false
}
export function nearRoom(w,p){
 if(onSurface(w,p))return 0
 let id=0,d=Infinity
 for(const m of w.rooms){
  const v=m.p.distanceToSquared(p)
  if(v<d){id=m.id;d=v}
 }
 return id
}
export function clear(w,a,b){
 const steps=Math.ceil(a.distanceTo(b)/1.25)
 for(let i=1;i<steps;i++)if(!inside(w,tmp.lerpVectors(a,b,i/steps)))return false
 for(const e of w.edges){
  if(e.open>=1)continue
  const d1=a[e.along]-e.mid[e.along],d2=b[e.along]-e.mid[e.along]
  if(d1*d2<=0&&d1!==d2&&!inside(w,tmp.lerpVectors(a,b,d1/(d1-d2)),.05))return false
 }
 return true
}
const tmp=new V()
export function route(w,from,to){
 const q=[[from]],seen=new Set([from])
 for(const p of q){
  const tail=p[p.length-1]
  if(tail===to)return p
  for(const {id} of w.rooms[tail].neighbors)if(!seen.has(id)){q.push([...p,id]);seen.add(id)}
 }
 return [from]
}
export function guide(w,pos,id,path,goal){
 const room=w.rooms[id],s=room.r,delta=tmp.copy(pos).sub(room.p)
 if(!id&&onSurface(w,pos)){
  if(path.length===1)return goal
  if(Math.hypot(pos.x,pos.y)>2.5)return room.p
  return w.rooms[path[1]].p
 }
 const inRoom=Math.max(Math.abs(delta.x),Math.abs(delta.y),Math.abs(delta.z))<s-1
 if(path.length===1)return inRoom?goal:room.p
 const dest=w.rooms[path[1]],next=room.neighbors.find(n=>n.id===dest.id)
 if(!inRoom&&delta.dot(next.dir)<s-1)return room.p
 if(delta.dot(next.dir)<s-1.5&&new V().subVectors(delta,next.dir.clone().multiplyScalar(delta.dot(next.dir))).length()>3)return room.p.clone().addScaledVector(next.dir,s-.75)
 return dest.p
}
