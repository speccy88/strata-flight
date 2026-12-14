import {Matrix4} from './lib/three.webgpu.min.js'
import {onSurface} from './basin.js'
import {hall} from './mine.js'

const layouts=new WeakMap(), clip=new Matrix4()
const overlap=1, radius=hall+.32
const screen=[-1.03,-1.03,1.03,1.03]

// The square enclosing each octagonal mouth guarantees a conservative
// projection. Cache both ends separately for unequal room depths.
function layout(world){
 const exits=world.rooms.map(()=>[])
 const halls=world.edges.map(e=>{
  const base=e.mid[e.along], dir=e.dir[e.along]
  const end=(id,side)=>{
   const room=world.rooms[id], d=room.p[e.along]+side*room.r
   const corners=[]
   for(const u of [-radius,radius])for(const v of [-radius,radius]){
    const p=e.mid.clone()
    p[e.along]=d; p[e.u]+=u; p[e.v]+=v
    corners.push(p)
   }
   return {id,d,corners}
  }
  const a=end(e.a,dir), b=end(e.b,-dir)
  exits[e.a].push({e,enter:a,leave:b,dir})
  exits[e.b].push({e,enter:b,leave:a,dir:-dir})
  return {a,b,e,base,dir}
 })
 const value={exits,halls}
 layouts.set(world,value)
 return value
}

// Screen axis bounds of the clipped viewing cone. Leave a straddling
// portal unrestricted when its projection crosses the eye plane.
function intersect(portal,parent,m){
 let l=Infinity,t=Infinity,r=-Infinity,b=-Infinity,front=0,outside=15
 for(const p of portal.corners){
  const x=p.x,y=p.y,z=p.z
  const w=m[3]*x+m[7]*y+m[11]*z+m[15]
  const a=m[0]*x+m[4]*y+m[8]*z+m[12], h=m[1]*x+m[5]*y+m[9]*z+m[13]
  // Homogeneous half-space rejection is valid even behind the eye.
  outside &= (a<parent[0]*w-.01?1:0)|(a>parent[2]*w+.01?2:0)|
             (h<parent[1]*w-.01?4:0)|(h>parent[3]*w+.01?8:0)
  if(w<=.005)continue
  front++
  const u=a/w,v=h/w
  l=Math.min(l,u); r=Math.max(r,u)
  t=Math.min(t,v); b=Math.max(b,v)
 }
 if(!front||outside)return null
 if(front<4)return parent
 l=Math.max(parent[0],l-.01); t=Math.max(parent[1],t-.01)
 r=Math.min(parent[2],r+.01); b=Math.min(parent[3],b+.01)
 return l<=r&&t<=b ? [l,t,r,b] : null
}

export function visibleSectors(world,pos,camera){
 const {exits,halls}=layouts.get(world)||layout(world)
 const rooms=new Set(),edges=new Set()
 const m=clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).elements
 // Revisit through another path if its window differs. A straight ray
 // can never reenter the same convex room within a single path.
 function visit(id,window,path){
  rooms.add(id)
  path|=1<<id
  for(const {e,enter,leave,dir} of exits[id]){
   if(path&(1<<leave.id))continue
   if((pos[e.along]-enter.d)*dir>overlap)continue
   const through=intersect(enter,window,m)
   if(!through)continue
   edges.add(e.i)
   if(e.open===0)continue
   const next=intersect(leave,through,m)
   if(next)visit(leave.id,next,path)
  }
 }
 for(const r of world.rooms){
  if(!r.id&&onSurface(world,pos)||Math.max(Math.abs(pos.x-r.p.x),Math.abs(pos.y-r.p.y),Math.abs(pos.z-r.p.z))<=r.r+overlap){
   visit(r.id,screen,0)
  }
 }
 // A pilot inside a corridor can see either end independently. Include
 // both sectors in the overlap so the lip stays visible during a roll.
 for(const {a,b,e,base,dir} of halls){
  const x=pos[e.along]
  if((x-a.d)*dir < -overlap || (x-b.d)*dir > overlap ||
     Math.abs(pos[e.u]-e.mid[e.u])>radius+overlap ||
     Math.abs(pos[e.v]-e.mid[e.v])>radius+overlap)continue
  edges.add(e.i)
  for(const mouth of [a,b]){
   if(e.open===0&&(x-base)*(mouth.d-base)<0)continue
   const next=intersect(mouth,screen,m)
   if(next)visit(mouth.id,next,0)
  }
 }
 if(!rooms.size&&!edges.size){
  for(const r of world.rooms)rooms.add(r.id)
  for(const e of world.edges)edges.add(e.i)
 }
 return {rooms,edges}
}
