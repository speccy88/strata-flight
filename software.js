// Compatibility renderer. Rasterize the existing Three scene on machines
// without a graphics context. The simulation and asset data are shared.
import * as T from './lib/three.webgpu.min.js'
const m=new T.Matrix4(),vp=new T.Matrix4(),frustum=new T.Frustum()
const pt=new T.Vector3(),scale=new T.Vector3(),color=new T.Color(),normal=new T.Vector3(),world=new T.Matrix4()
const srgb=v=>Math.min(255,Math.sqrt(Math.max(0,v))*260)
const pixels=new WeakMap()
function texture(t){
 if(!t)return null
 if(pixels.has(t))return pixels.get(t)
 let img=t.image,w=img.width,h=img.height
 const c=document.createElement('canvas');c.width=w;c.height=h
 const ctx=c.getContext('2d',{willReadFrequently:true})
 ctx.drawImage(img,0,0);ctx.globalCompositeOperation='copy';const maps=[]
 while(w>0&&h>0){
  maps.push({w,h,buf:ctx.getImageData(0,0,w,h).data})
  w>>=1;h>>=1;if(w&&h)ctx.drawImage(c,0,0,w*2,h*2,0,0,w,h)
 }
 pixels.set(t,maps)
 return maps
}
const cut=.045
function slice(a,b){
 const t=(cut-a[2])/(b[2]-a[2])
 const p=new Float32Array(8)
 for(let j=0;j<8;j++)p[j]=a[j]+t*(b[j]-a[j])
 p[2]=cut;return p
}
export class Raster{
 constructor(canvas){
  this.backend={cpu:true};this.canvas=canvas
  this.ctx=canvas.getContext('2d',{alpha:false})
  this.scratch=[];this.sprites=[];this.alpha=[]
 }
 setSize(width,height){
  const f=Math.min(1,Math.sqrt(550000/(width*height)))
  const w=this.w=this.canvas.width=Math.floor(width*f),h=this.h=this.canvas.height=Math.floor(height*f)
  this.picture=this.ctx.createImageData(w,h);this.rgb=this.picture.data
  this.z=new Float32Array(w*h)
  this.fill=new Uint32Array(this.rgb.buffer)
 }
 render(scene,camera){
  this.fill.fill(0xff1d1007);this.z.fill(0)
  scene.updateMatrixWorld();camera.updateMatrixWorld()
  this.camera=camera;this.view=camera.matrixWorldInverse
  vp.multiplyMatrices(camera.projectionMatrix,this.view);frustum.setFromProjectionMatrix(vp)
  this.f=this.h*.5*camera.projectionMatrix.elements[5]
  const fog=scene.fog
  this.fogr=srgb(fog.color.r);this.fogg=srgb(fog.color.g);this.fogb=srgb(fog.color.b)
  this.fogk=fog.density**2
  this.sprites.length=this.alpha.length=0
  scene.traverseVisible(o=>{
   if(o.isSprite){this.sprites.push(o);return}
   if(!o.isMesh)return
   if(o.frustumCulled&&!frustum.intersectsObject(o))return
   if(o.material.transparent){this.alpha.push(o);return}
   this.draw(o)
  })
  for(const mesh of this.alpha)this.draw(mesh)
  this.ctx.putImageData(this.picture,0,0)
  const ctx=this.ctx;ctx.globalCompositeOperation='lighter'
  for(const sprite of this.sprites){
   pt.setFromMatrixPosition(sprite.matrixWorld).applyMatrix4(this.view)
   const d=-pt.z;if(d<.08||d>55)continue
   const x=Math.round(this.w*.5+pt.x*this.f/d),y=Math.round(this.h*.5-pt.y*this.f/d)
   if(x<0||x>=this.w||y<0||y>=this.h||this.z[x+this.w*y]>1/(d*.91))continue
   const k=sprite.material.color,r=Math.min(this.w,scale.setFromMatrixScale(sprite.matrixWorld).x*this.f*.5/d)
   if(r<1)continue
   const g=ctx.createRadialGradient(x,y,0,x,y,r)
   const base='rgba('+[srgb(k.r)|0,srgb(k.g)|0,srgb(k.b)|0].join(',')+','
   g.addColorStop(0,base+sprite.material.opacity+')');g.addColorStop(.35,base+(.27*sprite.material.opacity)+')');g.addColorStop(1,base+'0)')
   ctx.fillStyle=g;ctx.fillRect(x-r,y-r,2*r,2*r)
  }
  ctx.globalCompositeOperation='source-over'
 }
 draw(o){
  if(o.isInstancedMesh){
   for(let j=0;j<o.count;j++){
    o.getMatrixAt(j,world);o.getColorAt(j,color);world.premultiply(o.matrixWorld)
    if(!frustum.containsPoint(pt.setFromMatrixPosition(world))&&world.elements[5]<.1&&o.geometry.attributes.position.count>12)continue
    this.geom(o,world,color)
   }
  }else this.geom(o,o.matrixWorld,o.material.color)
 }
 geom(o,transform,tint){
  this.noFog=o.material.fog===false;this.opacity=o.material.opacity
  const geo=o.geometry,at=geo.attributes,index=geo.index?.array
  if(!at.position)return
  const p=at.position.array,uv=at.uv?.array,c=at.color?.array,lit=!o.material.isMeshBasicMaterial,n=lit&&at.normal?.array
  const u=m.multiplyMatrices(this.view,transform).elements,add=o.material.transparent,map=texture(o.material.map)
  const vs=this.scratch,nv=p.length/3,em=o.material.emissive
  const hw=this.w*.5/this.f,hh=this.h*.5/this.f
  for(let i=0,j=0;i<nv;i++,j+=3){
   const t=vs[i]??=new Float32Array(9)
   const x=p[j],y=p[j+1],z=p[j+2]
   const X=t[0]=u[0]*x+u[4]*y+u[8]*z+u[12],Y=t[1]=u[1]*x+u[5]*y+u[9]*z+u[13],Z=t[2]=-(u[2]*x+u[6]*y+u[10]*z+u[14])
   t[8]=(Z<cut?1:0)|(X>hw*Z?2:0)|(X< -hw*Z?4:0)|(Y>hh*Z?8:0)|(Y< -hh*Z?16:0)|(Z>260?32:0)
   let brightness=1
   if(n){
    normal.fromArray(n,j).transformDirection(transform)
    brightness=.41+.69*Math.max(0,normal.x*.398+normal.y*.81+normal.z*.42)+normal.y*.16
   }
   t[3]=srgb((c?c[j]:1)*tint.r*brightness+(em?.r||0))
   t[4]=srgb((c?c[j+1]:1)*tint.g*brightness+(em?.g||0))
   t[5]=srgb((c?c[j+2]:1)*tint.b*brightness+(em?.b||0))
   if(uv){t[6]=uv[i*2];t[7]=uv[i*2+1]}
  }
  const len=index?index.length:nv
  for(let i=0;i<len;i+=3){
   const a=vs[index?index[i]:i],b=vs[index?index[i+1]:i+1],c=vs[index?index[i+2]:i+2]
   if(a[8]&b[8]&c[8])continue
   if((a[8]|b[8]|c[8])&1){
    const out=[]
    let prev=c
    for(const next of [a,b,c]){
     if((next[2]<cut)!==(prev[2]<cut))out.push(slice(prev,next))
     if(next[2]>=cut)out.push(next)
     prev=next
    }
    for(let j=2;j<out.length;j++)this.tri(out[0],out[j-1],out[j],map,add)
   }else this.tri(a,b,c,map,add)
  }
 }
 tri(a,b,c,tex,add){
  const W=this.w,H=this.h,F=this.f,za=1/a[2],zb=1/b[2],zc=1/c[2]
  const xa=W*.5+a[0]*F*za,xb=W*.5+b[0]*F*zb,xc=W*.5+c[0]*F*zc
  const ya=H*.5-a[1]*F*za,yb=H*.5-b[1]*F*zb,yc=H*.5-c[1]*F*zc
  const minX=Math.max(0,Math.ceil(Math.min(xa,xb,xc))),maxX=Math.min(W-1,Math.floor(Math.max(xa,xb,xc)))
  const minY=Math.max(0,Math.ceil(Math.min(ya,yb,yc))),maxY=Math.min(H-1,Math.floor(Math.max(ya,yb,yc)))
  if(maxX<minX||maxY<minY)return
  const det=(yb-yc)*(xa-xc)+(xc-xb)*(ya-yc)
  if(Math.abs(det)<.025)return
  const ax=(yb-yc)/det,ay=(xc-xb)/det,bx=(yc-ya)/det,by=(xa-xc)/det
  const aU=a[6]*za,bU=b[6]*zb,cU=c[6]*zc,aV=a[7]*za,bV=b[7]*zb,cV=c[7]*zc
  const fog=this.noFog?0:Math.min(.97,1-Math.exp(-this.fogk*((a[2]+b[2]+c[2])/3)**2))
  const fr=this.fogr*fog,fg=this.fogg*fog,fb=this.fogb*fog
  let tw=0,th=0,buf=null
  if(tex){
   const uvArea=Math.abs((a[6]-c[6])*(b[7]-c[7])-(a[7]-c[7])*(b[6]-c[6]))
   const lod=Math.max(0,Math.min(tex.length-1,Math.floor(Math.log2(tex[0].w*tex[0].h*uvArea/Math.abs(det))*.5+.25)))
   const t=tex[lod];tw=t.w;th=t.h;buf=t.buf
  }
  const depth=this.z,rgb=this.rgb,k=(1-fog)/(tex?255:1)
  for(let y=minY;y<=maxY;y++){
   let u=ax*(minX-xc)+ay*(y-yc),v=bx*(minX-xc)+by*(y-yc)
   for(let x=minX,idx=y*W+minX;x<=maxX;x++,idx++,u+=ax,v+=bx){
    const w=1-u-v
    if(u<-.000001||v<-.000001||w<-.000001)continue
    const z=za*u+zb*v+zc*w
    if(z<depth[idx])continue
    let R=k*(a[3]*u+b[3]*v+c[3]*w),G=k*(a[4]*u+b[4]*v+c[4]*w),B=k*(a[5]*u+b[5]*v+c[5]*w)
    if(buf){
     const tx=(aU*u+bU*v+cU*w)/z,ty=(aV*u+bV*v+cV*w)/z
     const px=Math.floor((tx-Math.floor(tx))*tw),py=th-1-Math.floor((ty-Math.floor(ty))*th)
     const j=(py*tw+px)*4
     if(add){const alpha=buf[j+3]/255*this.opacity;R*=alpha;G*=alpha;B*=alpha}
     R*=buf[j];G*=buf[j+1];B*=buf[j+2]
    }
    const j=idx*4
    if(add){rgb[j]+=R;rgb[j+1]+=G;rgb[j+2]+=B}
    else{depth[idx]=z;rgb[j]=R+fr;rgb[j+1]=G+fg;rgb[j+2]=B+fb}
   }
  }
 }
}
