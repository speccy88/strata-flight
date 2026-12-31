import * as T from './lib/three.webgpu.min.js'

// One set resident per flight. The four quadrants of each painted sheet
// are assigned independently so the lighting and materials suit each mine.
const tiles={
 sky:[0,1,2,3],wall:[0,2,1,3],armor:[2,0,1,3],floor:[0,1,3,2],
 trim:[3,0,2,1],rock:[0,1,2,3],shutter:[0,3,1,2],hazard:[2,1,0,3],
 tech:[0,2,3,1],hull:[2,1,3,0],pilot:[0,1,3,2],machine:[3,2,0,1],
 apron:[0,1,2,3],tower:[0,1,2,3],crate:[1,2,0,3],beam:[0,3,2,1]
}
export const tilePaths=n=>Object.fromEntries(Object.entries(tiles).map(([k,v])=>
 [k,'tiles/'+({rock:'stone',shutter:'door'}[k]||k)+'-'+v[n]+'.webp']))

// Orthographic mapping per face preserves the original vertex paint and draw batches.
export function projectUV(geometry,scale){
 const {normal:n,position:p}=geometry.attributes
 const uv=new Float32Array(p.count*2)
 for(let i=0;i<p.count;i++){
  const x=Math.abs(n.getX(i)),y=Math.abs(n.getY(i)),z=Math.abs(n.getZ(i))
  uv[2*i]=.5+scale*(x>z&&x>y?p.getZ(i):p.getX(i))
  uv[2*i+1]=.5+scale*(y>z&&y>=x?p.getZ(i):p.getY(i))
 }
 geometry.setAttribute('uv',new T.BufferAttribute(uv,2))
}

// Derive a subtle, periodic tangent-space lighting response in texture space.
// No extra network requests and only one additional lookup per shaded pixel.
function surfaceNormals(map){
 const image=map.image,w=image.width,h=image.height
 const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h
 const ctx=canvas.getContext('2d',{willReadFrequently:true})
 ctx.drawImage(image,0,0)
 const pixels=ctx.getImageData(0,0,w,h).data
 const lum=new Float32Array(w*h),out=new Uint8Array(w*h*4)
 for(let i=0;i<w*h;i++){
  const j=i*4
  lum[i]=(pixels[j]*.25+pixels[j+1]*.65+pixels[j+2]*.10)/255
 }
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const row=y*w,i=row+x
  const dx=lum[row+(x+w-1)%w]-lum[row+(x+1)%w]
  const dy=lum[(i+w)%lum.length]-lum[(i+lum.length-w)%lum.length]
  const s=127/Math.sqrt(1+dx*dx+dy*dy),j=4*((h-y-1)*w+x)
  out[j]=128+dx*s;out[j+1]=128+dy*s;out[j+2]=128+s;out[j+3]=255
 }
 const t=new T.DataTexture(out,w,h)
 t.wrapS=t.wrapT=T.RepeatWrapping
 t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter
 t.generateMipmaps=true;t.needsUpdate=true
 return t
}

export async function loadSurfaces(n,pack={},detail=true){
 const loader=new T.TextureLoader(),maps={},normals={}
 const paths=tilePaths(n)
 await Promise.all(Object.entries(paths).map(async ([k,path])=>{
  const t=pack[k]?new T.CanvasTexture(pack[k]):await loader.loadAsync(path)
  t.colorSpace=T.SRGBColorSpace;t.wrapS=T.RepeatWrapping
  if(k!=='sky')t.wrapT=T.RepeatWrapping
  t.anisotropy=detail?8:2
  maps[k]=t
  if(detail&&!['sky','hazard','trim','tower','beam'].includes(k)&&!pack[k])normals[k]=surfaceNormals(t)
 }))
 return {maps,normals,dispose(){
  for(const map of [...Object.values(maps),...Object.values(normals)])map.dispose()
 }}
}
