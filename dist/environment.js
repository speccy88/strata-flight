import * as T from './lib/three.webgpu.min.js'
import {hall as H,bevel} from './mine.js'
import {basin} from './basin.js'
import {createSurfaces} from './surfaces.js'
const V=T.Vector3,C=T.Color
const dirs=[new V(0,0,-1),new V(1,0,0),new V(0,0,1),new V(-1,0,0),new V(0,1,0),new V(0,-1,0)]
const gold=0xff9d36,ice=0x69deff,hot=0xff4e24,white=0xd6faff
const color=c=>new C(c)
const rect=(w,h)=>[[0,0],[w,0],[w,h],[0,h]]
let surfaces,defaults
export function applyTextures(pack={}){
 if(!defaults)return
 for(const key of ['wall','floor','trim','shutter','rock']){
  if(surfaces[key]!==defaults[key])surfaces[key].dispose()
  const image=pack[key]
  if(!image){surfaces[key]=defaults[key];continue}
  const t=new T.CanvasTexture(image)
  t.wrapS=t.wrapT=T.RepeatWrapping;t.colorSpace=T.SRGBColorSpace;t.anisotropy=4
  surfaces[key]=t
 }
}
export function radialTexture(){
 const c=document.createElement('canvas');c.width=c.height=128
 const g=c.getContext('2d'),gradient=g.createRadialGradient(64,64,0,64,64,64)
 for(const [r,a] of [[0,1],[.11,.65],[.29,.30],[.5,.1],[.8,.021],[1,0]])gradient.addColorStop(r,'rgba(255,255,255,'+a+')')
 g.fillStyle=gradient;g.fillRect(0,0,128,128);return new T.CanvasTexture(c)
}
function signTexture(label,id,c){
 const can=document.createElement('canvas');can.width=512;can.height=96
 const g=can.getContext('2d')
 g.fillStyle='#111d29';g.fillRect(0,0,512,96)
 g.fillStyle='#'+color(c).getHexString();g.fillRect(0,0,88,96)
 g.fillRect(88,0,424,4);g.fillRect(88,92,424,4)
 g.textAlign='center';g.textBaseline='middle';g.font='700 54px Rajdhani, sans-serif'
 g.fillStyle='#09131c';g.fillText(String(id+1).padStart(2,'0'),44,51,76)
 g.fillStyle='#f0faff';g.fillText(label.toUpperCase(),300,51,396)
 let t=new T.CanvasTexture(can);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4
 return t
}
function bayNumber(w){
 const can=document.createElement('canvas');can.width=can.height=512
 const g=can.getContext('2d')
 g.fillStyle='#202e3b';g.fillRect(0,0,512,512)
 g.fillStyle='#c85a2b';g.fillRect(0,0,512,90)
 g.font='700 51px Rajdhani';g.textAlign='center';g.fillStyle='#fff5e9'
 g.fillText('M I N E',256,63)
 g.font='700 374px Rajdhani';g.fillStyle='#cbd4d7';g.fillText('0'+(w.n+1),256,406,460)
 g.fillStyle='#0c1c29'
 for(let i=0;i<=512;i+=128)g.fillRect(0,i,512,4)
 for(let x=10;x<512;x+=49){
  g.fillStyle='#e69748';g.fillRect(x,454,28,21)
 }
 const t=new T.CanvasTexture(can);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;return t
}
const oct=(d,b=bevel)=>[[-d+b,-d],[d-b,-d],[d,-d+b],[d,d-b],[d-b,d],[-d+b,d],[-d,d-b],[-d,-d+b]]
const interp=(a,b,u)=>a.map((x,i)=>x+(b[i]-x)*u)
export function buildMine(w,images,pack){
 let updateBasin
 surfaces??={...createSurfaces(),...images,glow:radialTexture()}
 defaults??={...surfaces};applyTextures(pack)
 const group=new T.Group(),mats={},labels={},chunks=[],doors=[],rotors=[]
 function mat(k){
  if(mats[k])return mats[k]
  const t=labels[k]||surfaces[k]||null
  if(['armor','wall','floor','rock','shutter'].includes(k))return mats[k]=new T.MeshPhongMaterial({map:t,side:T.DoubleSide,vertexColors:true,shininess:k==='rock'?8:30,specular:k==='rock'?0x101015:0x25303d})
  return mats[k]=new T.MeshBasicMaterial({map:t,side:T.DoubleSide,vertexColors:true,toneMapped:false,...(k==='glow'?{blending:T.AdditiveBlending,transparent:true,depthWrite:false,forceSinglePass:true}:{})})
 }
 function chunk(mid,rad,id,kind){
  const obj=new T.Group();group.add(obj);chunks.push({obj,mid,rad,id,kind})
  return obj
 }
 // Batch each sector by surface. Panel corner colors bake light pools and edge occlusion.
 function builder(obj){
  const data={}
  let o,x,y,z
  const basis=(origin,dir)=>{
   z=dir;o=origin
   y=z.y?new V(0,0,z.y):new V(0,1,0)
   x=new V().crossVectors(z,y)
  }
  const toWorld=([u,v,d])=>o.clone().addScaledVector(x,u).addScaledVector(y,v).addScaledVector(z,d)
  function quad(k,p,col=0xffffff,uv=rect(1,1)){
   const m=data[k]??={p:[],c:[],uv:[],i:[]},offset=m.p.length/3
   for(let i=0;i<4;i++){
    const a=toWorld(p[i]),t=Array.isArray(col)?col[i]:col,h=t.isColor?t:color(t)
    m.p.push(a.x,a.y,a.z);m.c.push(h.r,h.g,h.b);m.uv.push(...uv[i])
   }
   m.i.push(offset,offset+1,offset+2,offset,offset+2,offset+3)
  }
  const panel=(k,a,b,c,d,e,col,uv)=>quad(k,[[a,b,e],[c,b,e],[c,d,e],[a,d,e]],col,uv)
  function rail(k,a,b,width,depth,tone,scale=1){
   const dx=b[0]-a[0],dy=b[1]-a[1],l=Math.hypot(dx,dy)
   const pt=(p,t,s=0)=>[p[0]-t*dy/l,p[1]+t*dx/l,p[2]+s]
   const h=width/2,uv=rect(l/(scale*2),width/scale)
   quad(k,[pt(a,-h),pt(b,-h),pt(b,h),pt(a,h)],tone,uv)
   if(depth){
    const shade=color(tone).multiplyScalar(.35)
    for(const d of [-h,h])quad('trim',[pt(a,d),pt(b,d),pt(b,d,depth),pt(a,d,depth)],shade,rect(l/2,depth))
   }
  }
  function beam(a,b,width,depth,tone,k='trim'){rail(k,a,b,width,depth,tone,1.2)}
  function light(a,b,width,c){
   const ext=(p,v,t)=>[p[0]+(v[0]-p[0])*t,p[1]+(v[1]-p[1])*t,p[2]-.015]
   rail('solid',a,b,width,0,c);rail('solid',ext(a,b,.03),ext(b,a,.03),width*.46,0,color(c).lerp(color(0xffffff),.75))
   quadLight(ext(a,b,-.7),ext(b,a,-.7),width*10,c)
  }
  function quadLight(a,b,width,c){
   const dx=b[0]-a[0],dy=b[1]-a[1],l=Math.hypot(dx,dy)
   const pt=(p,t)=>[p[0]-t*dy/l,p[1]+t*dx/l,p[2]-.04]
   quad('glow',[pt(a,-width),pt(b,-width),pt(b,width),pt(a,width)],color(c).multiplyScalar(.62))
  }
  function frame(radius,depth,width,c,offset=0){
   const ps=oct(radius,bevel+(radius-H)*.55)
   for(let i=0;i<8;i++){
    const a=[...ps[i],depth],b=[...ps[(i+1)%8],depth]
    beam(a,b,width,.53,c)
    if(offset&&i%2===1)light(interp(a,b,.13).map((v,j)=>j===2?v-.03:v),interp(a,b,.87).map((v,j)=>j===2?v-.03:v),.13,offset)
   }
  }
  function finish(){
   for(const [k,d] of Object.entries(data)){
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(d.p,3))
    geo.setAttribute('color',new T.Float32BufferAttribute(d.c,3))
    geo.setAttribute('uv',new T.Float32BufferAttribute(d.uv,2))
    geo.setIndex(d.i);geo.computeVertexNormals();geo.computeBoundingSphere()
    obj.add(new T.Mesh(geo,mat(k)))
   }
  }
  return {basis,quad,panel,beam,light,frame,finish}
 }
 function tint(room){
  return {start:ice,hub:[ice,gold,0x9d83ff,0x4cffe0][w.n],rock:gold,core:hot,depot:0x52ffc4,forge:hot,key:gold}[room.role]
 }
 for(const room of w.rooms){
  const s=room.r,p=room.p,accent=tint(room),cavern=['rock','forge'].includes(room.role)
  const obj=chunk(p,room.id?22:80,room.id,"rooms")
  if(!room.id)updateBasin=basin(obj,w,surfaces,mats)
  const {basis,quad,panel,beam,light,frame,finish}=builder(obj)
  for(const dir of dirs){
   if(!room.id&&dir.z!==-1)continue
   basis(p,dir)
   if(!room.id){
    for(const j of [-1,1])for(let i=0;i<5;i++)for(let k=0;k<3;k++){
     const x=s+i*6,y=k*6-s
     panel(i%2?'trim':'armor',j*x,y,j*(x+6),y+6,s+.02,0x969aab)
     beam([j*x,y,s-.2],[j*x,y+6,s-.2],.36,.28,0x8294a4)
    }
   }
   if(!room.id){
    labels.bay=bayNumber(w)
    panel('bay',-17.1,-4.7,-10.1,2.3,s-.28)
    panel('shutter',10,-4.7,17,2.3,s-.29,0xa99e91)
    for(let i=0;i<9;i++)beam([10.1,-4.2+i*.72,s-.48],[16.9,-4.2+i*.72,s-.48],.38,.25,0x404a52)
    for(const j of [-1,1]){
     for(let k=0;k<3;k++){
      const x=j*(s+k*10)
      beam([x,-s,s-.39],[x,s,s-.39],.92,.46,0x838887)
      beam([x,-s,s-.46],[x,s,s-.46],.4,.08,0x24272f)
      light([x,-3,s-.55],[x,2,s-.55],.12,ice)
      beam([x,3.4,s-.35],[x+j*9.85,3.4,s-.35],.73,.43,0x131b26)
      beam([x,-5.7,s-.35],[x+j*9.85,-5.7,s-.35],.65,.38,0x261e1d)
      beam([x,3.4,s-.48],[x+j*9.85,3.4,s-.48],.22,.13,0xf6884d)
      for(let z=0;z<4;z++)light([x+j*(z*2+.9),-5.58,s-.47],[x+j*(z*2+1.9),-5.58,s-.47],.14,gold)
      for(let z=0;z<2;z++){
       const a=x+j*z*5
       beam([a,s-.5,s-.52],[a+2.5*j,3.6,s-.52],.57,.69,0x878783)
       beam([a+5*j,s-.5,s-.52],[a+2.5*j,3.6,s-.52],.57,.69,0x878783)
      }
      if(k>0)for(let z=0;z<4;z++){
       const u=x+j*(1.9+z*2.08)
       beam([u,-5.4,s-.49],[u,3.2,s-.49],1.67,.58,z%2?0xa24e22:0x5a6574)
       beam([u,-5.4,s-.53],[u,3.2,s-.53],.67,.04,0x272c32)
      }
     }
     beam([j*s,s,s-.34],[j*38,s,s-.34],.84,.4,0x37414a)
     light([j*10,2.92,s-.5],[j*17,2.92,s-.5],.16,white)
    }
   }
   const link=room.neighbors.find(n=>n.dir.equals(dir)),f=dir.y<0
   const texture=f?'floor':cavern?'rock':'wall'
   const coords=[-s,-(s+H)*.5,-H,0,H,(s+H)*.5,s]
   const illumination=(x,y)=>{
    const edge=Math.min(s-Math.abs(x),s-Math.abs(y))
    const t=new C(0x8a9ab1).multiplyScalar((edge<1?.09:.48)*(f?1.3:1))
    const spill=Math.exp(-.59*(Math.abs(x)-(s-1.35))**2)
    const warm=0.45*Math.exp(-.26*(y+s*.57)**2)
    t.add(color(0xff762d).multiplyScalar(warm)).add(color(accent).multiplyScalar(spill*1.3))
    const l=Math.exp(-.22*(Math.abs(Math.abs(x)-H)**2+Math.max(0,Math.abs(y)-H)**2))
    return t.add(color(accent).multiplyScalar(.34*l)).addScalar(.02*Math.max(0,1-(x*x+y*y)/90))
   }
   for(let j=0;j<6;j++)for(let i=0;i<6;i++){
    if(link&&i>=2&&i<=3&&j>=2&&j<=3)continue
    let a=coords[i],b=coords[j],c=coords[i+1],d=coords[j+1]
    const shade=[illumination(a,b),illumination(c,b),illumination(c,d),illumination(a,d)]
    if(cavern&&!f){
     const depth=(u,v)=>s+(u*u+v*v>0?Math.abs(Math.sin(u*59.8+v*45.4+2.4))*1.05:1.24)
     const dz=(x,y)=>Math.abs(x)===s||Math.abs(y)===s||(Math.abs(x)<=H&&Math.abs(y)<=H&&link)?s:depth(x,y)
     quad(texture,[[a,b,dz(a,b)],[c,b,dz(c,b)],[c,d,dz(c,d)],[a,d,dz(a,d)]],shade)
    }else{
     const center=i>=2&&i<=3&&j>=2&&j<=3
     const tex=texture==='wall'&&!center&&((j===0||j===5)||(i+j+room.id)%4===0)?'trim':texture==='wall'&&((i+j)%3||!room.id)?'armor':texture
     panel(tex,a,b,c,d,s,shade)
    }
   }
   if(cavern&&!link&&!dir.y){
    // Mineral seams follow a fractured strip on the rock face.
    let u=-s*.86,v=s*.33
    const tint=room.role==='forge'?hot:0x59deff
    for(let i=1;i<=14;i++){
     const x=-s*.86+i*s*.123,y=Math.sin(i*.57+room.id)*s*.37+Math.sin(13.8*i)*.76
     light([u,v,s-.06],[x,y,s-.06],i%4===2?.18:.115,tint)
     if(i%3===1)light([x,y,s-.07],[x-.62,y-1.92,s-.07],.07,tint)
     u=x;v=y
    }
   }
   if(link){
    const dest=w.rooms[link.id],cc=tint(dest),key='sign'+link.id
    labels[key]??=signTexture(dest.name,dest.id,cc)
    for(const i of [-1,1])for(const j of [-1,1]){
     const a=[i*H,j*H,s],b=[i*(H-bevel),j*H,s],d=[i*H,j*(H-bevel),s]
     quad('trim',[a,b,d,d],0x8c9eab)
    }
    frame(H+.55,s-.26,1.1,0x475668);frame(H+.26,s-.5,.48,0xc7d2d8,cc)
    for(const side of [-1,1]){
     const x=side*(H+.8)
     beam([x,-2.8,s-.44],[x,2.8,s-.44],.46,.5,0xfde6c6,'hazard')
     light([x-side*.53,-1.9,s-.56],[x-side*.53,1.9,s-.56],.115,cc)
    }
    panel(key,-2.85,H+.53,2.85,H+1.60,s-.62)
    // Angled load struts, caution lamps and deck sills around the bulkhead.
    for(const i of [-1,1]){
     for(const j of [-1,1]){
      beam([i*(H+.29),j*2.95,s-.58],[i*(H+2.8),j*5.8,s-.58],.5,.63,0x455167)
      beam([i*(H+.42),j*3.04,s-.60],[i*(H+2.8),j*5.76,s-.60],.13,.02,0xee802f)
      light([i*(H+1.12),j*2.22,s-.56],[i*(H+1.12),j*2.7,s-.56],.14,gold)
     }
     beam([i*2.9,-H-.57,s-.59],[i*.05,-H-.57,s-.59],.25,.62,0xb69776,'hazard')
    }
   }else if(room.role==='core'&&!dir.y){
    panel('floor',-s*.73,-s,s*.73,s,s-.02,0x322e32,rect(3,4))
    for(let i=-3;i<=3;i++){
     const u=i*2.25
     beam([u,-s,s-.33],[u,s,s-.33],1.75,.42,0x645d65)
     beam([u,-s,s-.35],[u,s,s-.35],1.12,.08,0x181922)
     for(let j of [-1,1]){
      light([u,.72*j,s-.45],[u,6.6*j,s-.45],.26,i%2?hot:gold)
      beam([u-.85,j*7.2,s-.52],[u+.85,j*7.2,s-.52],.8,.54,0xb67450)
      beam([u-.85,j*.31,s-.45],[u+.85,j*.31,s-.45],.24,.42,0x9c6448,'hazard')
     }
    }
   }else if((dir.x&&room.role!=='start'||dir.z<0&&room.role!=='key')&&!cavern){
    // Recessed ventilation turbine. All moving blades share a single mesh.
    const circle=(i,r,d)=>[Math.cos(i)*r,Math.sin(i)*r,s-d]
    const arc=(r,R,d,k,tone)=>{
     for(let i=0;i<32;i++){
      const a=i*Math.PI/16,b=a+Math.PI/16
      quad(k,[circle(a,r,d),circle(a,R,d),circle(b,R,d),circle(b,r,d)],tone)
     }
    }
    arc(0,4.86,.08,'solid',0x050b12)
    arc(4,4.95,.17,'trim',0x808892)
    arc(4.24,4.32,.185,'solid',accent)
    arc(4.59,4.67,.185,'solid',0x142336)
    arc(0,1.24,.50,'trim',0x948b7f)
    arc(.7,.84,.52,'solid',gold)
    arc(0,.69,.525,'solid',0x162435)
    const rotor=new T.Group();obj.add(rotor)
    const fan=builder(rotor)
    fan.basis(new V(),dir)
    for(let i=0;i<12;i++){
     const a=i*Math.PI/6
     const pt=(b,r)=>[Math.cos(a+b)*r,Math.sin(a+b)*r,0]
     fan.quad('trim',[pt(0,1.08),pt(.23,3.98),pt(.55,3.82),pt(.42,1.08)],[0x293345,0x40546b,0x9cabba,0xbdc7cc])
    }
    fan.finish();rotor.position.copy(p).addScaledVector(dir,s-.31);rotors.push({rotor,dir})
    for(const i of [-1,1])beam([i*4.45,-4.35,s-.25],[i*4.45,4.35,s-.25],.24,.23,0xac692f,'hazard')
   }else if(!cavern){
    if(!dir.y){
     panel('shutter',-3.7,-3.7,3.7,3.7,s-.04,0x50586a)
     for(let i of [-1,1])beam([i*3.82,-4,s-.25],[i*3.82,4,s-.25],.55,.3,0x8494a5)
     for(let i of [-1,1])beam([-4,i*3.86,s-.26],[4,i*3.86,s-.26],.4,.3,0x69788c)
     beam([-3.5,0,s-.2],[3.5,0,s-.2],.18,.18,0xc4b4a1,'hazard')
     light([-1.25,3.84,s-.29],[1.25,3.84,s-.29],.12,accent)
    }else{
     for(let i of [-1,1]){
      beam([2.65*i,-s,s-.1],[2.65*i,s,s-.1],.27,.13,0x8296aa)
      for(let j of [-1,1])light([2.65*i,2*j,s-.14],[2.65*i,4*j,s-.14],.09,accent)
     }
    }
   }
   for(const i of [-1,1]){
    const x=i*(s-1.35)
    beam([x,-s,s-.52],[x,s,s-.52],1.08,.54,0x5e7086)
    beam([x,-s,s-.54],[x,s,s-.54],.58,.03,0x242e3f)
    for(const j of [-1,1]){
     beam([i*(s-.3),j*(s*.27),s-.55],[i*(s*.59),j*(s-.35),s-.55],.6,.56,0x8f9aa5)
     light([x,j*1.3,s-.61],[x,j*4.9,s-.61],.18,dir.y===1?white:accent)
     if(!dir.y)beam([i*(s-.35),j*(s-.55),s-.26],[i*(s*.38),j*(s-.55),s-.26],.54,.3,0x747f88)
    }
    if(!dir.y){
     const y=-s*.65
     beam([i*.3,y,s-.39],[i*(s-1.8),y,s-.39],.42,.47,0x5f5c5a)
     for(const j of [.23,.54])light([i*s*j,y,s-.45],[i*s*(j+.13),y,s-.45],.13,gold)
     const u=i*(s-.31)
     beam([u,-s,s-.3],[u,s,s-.3],.35,.32,0xcc7042)
     for(let j=-1;j<=1;j++)beam([u-.31,j*s*.57,s-.39],[u+.31,j*s*.57,s-.39],.18,.2,0x778598)
    }
   }
  }
  finish()
 }
 for(const e of w.edges){
  const a=w.rooms[e.a],b=w.rooms[e.b],min=a.r-18,max=18-b.r
  const obj=chunk(e.mid,16,e.i,"edges"),{basis,quad,light,beam,frame,finish}=builder(obj)
  basis(e.mid,e.dir)
  const pts=oct(H),n=Math.max(3,Math.round((max-min)/4.65)),accent=tint(b)
  for(let j=0;j<n;j++){
   const start=min+(max-min)*j/n,end=min+(max-min)*(j+1)/n
   for(let i=0;i<8;i++){
    const a=pts[i],b=pts[(i+1)%8],diagonal=i%2,tex=diagonal?'trim':i===0?'floor':'wall'
    for(let k=0;k<2;k++){
     const p=interp(a,b,k*.5),q=interp(a,b,(k+1)*.5)
     const c1=color(0x364152).add(color(accent).multiplyScalar(.58)),c2=color(diagonal?0x8eabc9:0x465064)
     const mid=(start+end)*.5,sh1=c1.clone().multiplyScalar(.2),sh2=c2.clone().multiplyScalar(.31)
     const u=k*.5,v=u+.5
     quad(tex,[[...p,start],[...q,start],[...q,mid],[...p,mid]],k?[sh2,sh1,c1,c2]:[sh1,sh2,c2,c1],[[u,0],[v,0],[v,.5],[u,.5]])
     quad(tex,[[...p,mid],[...q,mid],[...q,end],[...p,end]],k?[c2,c1,sh1,sh2]:[c1,c2,sh2,sh1],[[u,.5],[v,.5],[v,1],[u,1]])
    }
    if(diagonal){
     const p=interp(a,b,.5),q=interp(a,b,.36),r=interp(a,b,.64)
     const sub=(u,z,m)=>[u[0]*m,u[1]*m,z]
     quad('solid',[sub(q,start,.989),sub(r,start,.989),sub(r,end,.989),sub(q,end,.989)],0x0d1b28)
     for(const [m,c] of [[.095,accent],[.039,white]]){
      const q=interp(a,b,.5-m),r=interp(a,b,.5+m)
      quad('solid',[sub(q,start+.64,.98-m*.08),sub(r,start+.64,.98-m*.08),sub(r,end-.64,.98-m*.08),sub(q,end-.64,.98-m*.08)],c)
     }
     quad('glow',[sub(a,start,.95),sub(b,start,.95),sub(b,end,.95),sub(a,end,.95)],color(accent).multiplyScalar(.9))
    }
    if(i===2||i===6){
     const x=i===2?1:-1
     for(const h of [-1.82,1.82]){
      const strip=(s,d,k,c)=>quad(k,[[x*d,h-s,start],[x*d,h+s,start],[x*d,h+s,end],[x*d,h-s,end]],c,rect(.4,2))
      strip(.29,H-.04,'trim',0x566175);strip(.13,H-.08,'solid',0x222a32)
      strip(.025,H-.1,'solid',0xc78a4c)
     }
    }
   }
   if(j>0)frame(H-.105,start,.26,0x79848e)
  }
  finish()
  if(e.locked||e.door){
   for(const d of [-1,1]){
    const part=new T.Group();obj.add(part)
    const {basis,panel,beam,light,finish}=builder(part)
    basis(e.mid,e.dir)
    for(const side of [-1,1]){
     panel('shutter',-H,0,H,d*H,side*.18,0xbdbcc2)
     panel('hazard',-H,0,H,d*.49,side*.21,0xffffff,rect(5,.45))
     light([-1.9,d*.73,side*.24],[1.9,d*.73,side*.24],.22,e.locked?hot:ice)
    }
    finish();doors.push({part,e,d})
   }
  }
 }
 return {group,update(pos,time,visible,escape){
  const alarm=escape?.5+.5*Math.sin(time*6):0
  for(const k of ['solid','glow','wall','trim','floor','armor']){
   if(mats[k])mats[k].color.setRGB(1+alarm*.6,1-alarm*.57,1-alarm*.72)
  }
  updateBasin(pos)
  for(const {rotor,dir} of rotors)if(rotor.parent.visible)rotor.quaternion.setFromAxisAngle(dir,time*.74)
  for(const m of chunks)m.obj.visible=visible[m.kind].has(m.id)&&pos.distanceToSquared(m.mid)<(57+m.rad)**2
  for(const {part,e,d} of doors){part.visible=e.open<1;part.position[e.v]=d*H*e.open}
 },dispose(){
  group.traverse(o=>o.geometry?.dispose())
  for(const m of Object.values(mats))m.dispose()
  for(const m of Object.values(labels))m.dispose()
 }}
}
