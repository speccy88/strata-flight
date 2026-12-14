import * as T from './lib/three.webgpu.min.js'
const V=T.Vector3,C=T.Color
export const bounds={x:38,top:26,end:62}
export function onSurface(w,p,r=0){
 const s=w.rooms[0].r
 return p.z>=-s+r && p.z<=bounds.end-r && Math.abs(p.x)<=bounds.x-r && p.y>=-s+r && p.y<=bounds.top-r
}
let images
export async function loadImages(){
 if(images)return images
 const loader=new T.TextureLoader()
 const [sky,armor]=await Promise.all(['sky','armor'].map(async key=>{
  const t=await loader.loadAsync(key+'.webp')
  t.colorSpace=T.SRGBColorSpace;t.wrapS=T.RepeatWrapping
  if(key==='armor'){t.wrapT=T.RepeatWrapping;t.anisotropy=4}
  return t
 }))
 return images={sky,armor}
}
// A single batch for each finish. The escarpment and infrastructure sit
// outside the flight volume so a pilot can skim the entire landing strip.
export function basin(obj,w,surfaces,mats){
 const s=w.rooms[0].r,xlim=bounds.x,far=bounds.end
 const sky=new T.Mesh(new T.SphereGeometry(215,64,32),mats.sky=new T.MeshBasicMaterial({map:surfaces.sky,side:T.DoubleSide,toneMapped:false,fog:false}))
 sky.scale.x=-1;sky.rotation.y=-1.66-w.n*.23;sky.renderOrder=4;obj.add(sky)
 const bins={}
 const primitive={box:new T.BoxGeometry(),rock:new T.DodecahedronGeometry(1,0),tube:new T.CylinderGeometry(.5,.5,1,10)}
 let seed=9864+w.n*249
 const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
 function part(k,kind,tint,x,y,z,u,v,d,rx=0,ry=0,rz=0){
  const geo=primitive[kind],{position,uv}=geo.attributes
  const layer=bins[k]??={a:[],c:[],i:[],uv:[]}
  const off=layer.a.length/3
  const m=new T.Matrix4().makeRotationFromEuler(new T.Euler(rx,ry,rz)).scale(new V(u,v,d)).setPosition(x,y,z)
  const p=new V(),rgb=new C(tint)
  for(let j=0;j<position.count;j++){
   p.fromBufferAttribute(position,j).applyMatrix4(m);layer.a.push(p.x,p.y,p.z)
   layer.c.push(rgb.r,rgb.g,rgb.b)
   layer.uv.push(uv.getX(j),uv.getY(j))
  }
  if(geo.index)for(const i of geo.index.array)layer.i.push(i+off)
  else for(let i=0;i<position.count;i++)layer.i.push(i+off)
 }
 const box=(...v)=>part('plate','box',...v),tube=(...v)=>part('metal','tube',...v),strip=(...v)=>part('bulb','box',...v)
 const grey=0x798394,dark=0x394153,ochre=0xc26d43,cyan=0x76faff
 function stacks(x,z,h,wide){
  box(dark,x,h/2-14,z,wide,h,wide)
  for(let y=0;y<h-2;y+=4){
   const width=wide*(rand()>.4?1.05:1.17)
   box(y%12?grey:ochre,x,y-12,z,width,3.75,width)
   for(let i=-1;i<=1;i++)strip(i===0?cyan:0xffad6c,x+i*width*.29,y-11.5,z+width*.505,width*.21,.17,.11)
  }
  for(const sign of [-1,1]){
   const tx=x+sign*wide*.3
   tube(grey,tx,h-12,z,.65,6,.65)
   tube(dark,tx,h-9,z,.15,8,.15)
   strip(0xff491b,tx,h-4.95,z,.33,.36,.33)
  }
 }
 // Distant industrial skyline, with a low opening towards the planet.
 for(let i=0;i<29;i++){
  const a=i*2.39996,r=84+rand()*28
  const x=Math.cos(a)*r,z=25+Math.sin(a)*r,h=rand()*23+12
  if(z<0&&Math.abs(x)<37)continue
  stacks(x,z,h,4+rand()*9)
 }
 for(let i=0;i<164;i++){
  let x=rand()*156-78,z=rand()*116-31
  if(Math.abs(x)<50&&z<far+11)z=-s-14-rand()*18
  if(Math.abs(x)<11&&z<0)continue
  const h=4+rand()*(Math.abs(x)<25?8:20)
  part('stone','rock',i%3===0?0xc0a196:0x8a8193,x,-11,z,5+rand()*7,h,6+rand()*5,.07,rand()*6,.08)
 }
 // Size and orientation of the launch apron match the simulated ground.
 for(let i=-5;i<=5;i++)for(let j=0;j<10;j++){
  const x=i*7.6,z=-s+3.8+j*7.6
  part('deck','box',Math.abs(i)>1?0x877a7e:0xa8a7ae,x,-s-.51,z,7.59,1,7.59)
  if(Math.abs(i)===1){
   strip(cyan,i*5.4,-s+.02,z,.13,.04,4.2)
   box(ochre,i*6.2,-s+.02,z,.7,.05,7.42)
  }
 }
 for(const sign of [-1,1]){
  const x=sign*17,z=-s-5
  stacks(x,z,22+sign*2,8)
  for(let j=0;j<4;j++){
   const tx=sign*(8.9+j*1.08)
   tube(j%2?grey:ochre,tx,-3,-s-1,.84,17,.84)
   for(let y=-7;y<7;y+=3)tube(dark,tx,y,-s-1,1,1.1,1)
  }
  for(let j=0;j<9;j++){
   const tz=-s+4+j*8
   box(j%3?dark:grey,sign*(xlim+2),-6,tz,4,9,7.9)
   strip(j%3?cyan:0xff7330,sign*xlim,-2,tz,.22,.22,5.6)
   if(j%3===0)stacks(sign*46,tz+3,20+rand()*16,9)
  }
  // Cantilever gantries, crossing braces, hanging service conduits.
  for(const i of [0,1]){
   const dx=sign*(i?45:28),dz=i?32:-s-6
   box(ochre,dx,3,dz,2,30,2)
   box(grey,dx,16,dz,15,1.3,2.5)
   for(let k=-5;k<=5;k+=2){
    box(ochre,dx+k,17.75,dz,.31,3.1,.54,0,0,k%4===1||k%4===-3?.69:-.69)
    strip(0xffa455,dx+k,15.25,dz,.51,.25,2.4)
   }
   box(grey,dx,19,dz,15,.47,1.05)
   box(dark,dx+sign*2,14,dz,4,2,3)
   box(ochre,dx+sign*2,9,dz,1.5,14,1.5,0,0,-sign*.5)
  }
  for(let i=0;i<4;i++)box(i%2?dark:ochre,sign*18,-s+1.5+i*2.8,-s-2,21,2.8,3.9)
 }
 for(let x=-38;x<=38;x+=4){
  box(grey,x,-6,far+2,3.97,8,4);strip(0xff8e41,x,-2,far,2.9,.2,.2)
 }
 // Draw a boundary only when the pilot is close, leaving the view open.
 const grid=document.createElement('canvas');grid.width=grid.height=128
 const g=grid.getContext('2d');g.strokeStyle='#79f3ff';g.lineWidth=3;g.strokeRect(0,0,128,128)
 g.fillStyle='#c1f7ff';g.fillRect(60,63,8,2);g.fillRect(63,60,2,8)
 const texture=surfaces.fence??=new T.CanvasTexture(grid)
 texture.wrapS=texture.wrapT=T.RepeatWrapping
 const fences=[]
 for(const [k,v,x,y,z,width,height,rx,ry] of [
  ['x',xlim,xlim,8,26,74,36,0,1.57],['x',-xlim,-xlim,8,26,74,36,0,-1.57],
  ['y',26,0,26,26,76,74,Math.PI/2,0],['z',far,0,8,far,76,36,0,0],
  ['z',-s,0,18,-s,76,16,0,0],['z',-s,-24,0,-s,29,20,0,0],['z',-s,24,0,-s,29,20,0,0]
 ]){
  const geo=new T.PlaneGeometry(width,height)
  for(let i=0;i<4;i++){
   const t=geo.attributes.uv;t.setXY(i,t.getX(i)*width/4,t.getY(i)*height/4)
  }
  const mat=mats['fence'+fences.length]=new T.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending})
  const mesh=new T.Mesh(geo,mat);mesh.position.set(x,y,z);mesh.rotation.set(rx,ry,0);obj.add(mesh);fences.push({k,v,mesh})
 }
 for(const [k,b] of Object.entries(bins)){
  const geom=new T.BufferGeometry()
  for(const [name,data,n] of [['position',b.a,3],['color',b.c,3],['uv',b.uv,2]])geom.setAttribute(name,new T.Float32BufferAttribute(data,n))
  geom.setIndex(b.i);geom.computeVertexNormals()
  const map=({stone:surfaces.rock,deck:surfaces.floor,plate:surfaces.armor,metal:surfaces.trim})[k]
  const m=mats['exterior'+k]=k==='bulb'?new T.MeshBasicMaterial({vertexColors:true,toneMapped:false}):new T.MeshPhongMaterial({map,vertexColors:true,specular:0x343239,shininess:22,flatShading:true})
  obj.add(new T.Mesh(geom,m))
 }
 for(const g of Object.values(primitive))g.dispose()
 return pos=>{
  sky.position.copy(pos)
  for(const {mesh,k,v} of fences){
   mesh.visible=Math.abs(pos[k]-v)<9
   mesh.material.opacity=Math.max(0,1-Math.abs(pos[k]-v)/9)*.55
  }
 }
}
