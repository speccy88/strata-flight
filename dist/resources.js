// Read just the directory and selected entries from user-provided files.
// File format references: DescentDevelopers/Descent3 cfile/hogfile.h,
// lib/bitmap.h and bitmap/tga.cpp. Never execute embedded scripts.
const decoder=new TextDecoder('latin1')
const fail=msg=>{throw new Error(msg)}
export async function entries(file){
 const hdr=new DataView(await file.slice(0,68).arrayBuffer())
 if(hdr.byteLength<68||hdr.getUint32(0)!==0x484f4732)fail('Select a HOG2 archive or an MN3 package.')
 const count=hdr.getUint32(4,true),end=68+48*count
 let offset=hdr.getUint32(8,true)
 if(!count||count>100000||offset<end||offset>file.size)fail('Invalid HOG2 directory.')
 const dir=new DataView(await file.slice(68,end).arrayBuffer())
 const results=[]
 for(let i=0;i<count;i++){
  const row=i*48,size=dir.getUint32(row+40,true)
  const name=decoder.decode(new Uint8Array(dir.buffer,row,36)).split('\0')[0].trim()
  if(size>file.size-offset)fail('Incomplete HOG2 data. Please check the file size.')
  if(size&&size<=4000000&&/\.(ogf|wav)$/i.test(name))results.push({name,file,offset,size})
  offset+=size
 }
 return results
}
export function bitmap(buffer){
 const a=new Uint8Array(buffer),d=new DataView(buffer),type=a[2]
 if(a[1]||![121,122,123,124,127].includes(type))return
 let base=type>=124?38:a.indexOf(0,3)+1
 if(base<4||base>40)return
 if(type!==127)base++
 const w=d.getUint16(base+9,true),h=d.getUint16(base+11,true)
 if(!w||!h||w>1024||h>1024||![24,32].includes(a[base+13]))return
 let p=base+15+a[0],i=0
 const rgba=new Uint8ClampedArray(w*h*4)
 while(i<rgba.length){
  if(p+3>a.length)return
  const n=a[p++]||1,v=d.getUint16(p,true)
  p+=2
  if(n>250||i+4*n>rgba.length)return
  const red=type===121?(v>>8&15)*17:(v>>(type===122?10:11)&31)*255/31
  const green=type===121?(v>>4&15)*17:type===122?(v>>5&31)*255/31:(v>>5&63)*255/63
  const blue=type===121?(v&15)*17:(v&31)*255/31
  const alpha=type===121?(v>>12)*17:type===122?(v&32768?255:0):v===2016?0:255
  for(let j=0;j<n;j++){rgba[i++]=red;rgba[i++]=green;rgba[i++]=blue;rgba[i++]=alpha}
 }
 return {rgba,w,h}
}
const patterns={
 wall:/wall|bulk|hull|metal|panel|steel|plate|mine/i,
 floor:/floor|deck|grate|grill|walk|tile/i,
 trim:/trim|beam|truss|pipe|girder/i,
 shutter:/door|shut|hatch|gate/i,
 rock:/rock|stone|lava|cave|crag|basalt|ore|dirt/i,
 laser:/laser|lazr|lzr/i,arc:/plasma|electric|arcbolt|zap/i,
 missile:/missile|rocket|concuss/i,explosion:/explo|blast|explode/i,
 hit:/impact|ricoc|hitwall/i,door:/door|hatch/i,pickup:/pickup|powerup|pwrup/i,
 alarm:/alarm|siren|warning/i,hurt:/shieldhit|damage/i
}
const read=e=>e.file.slice(e.offset,e.offset+e.size).arrayBuffer()
export async function importPack(files,ctx){
 const library=[]
 for(const file of files){
  if(/\.(wav|ogf)$/i.test(file.name)){
   if(file.size<=4000000)library.push({name:file.name,file,size:file.size,offset:0})
  }else library.push(...await entries(file))
 }
 const available=new Set(library),textures={},sounds={},accepted=[]
 for(const [key,pattern] of Object.entries(patterns)){
  const image=['wall','floor','trim','shutter','rock'].includes(key)
  const candidates=[...available].filter(e=>(image?/\.ogf$/i:/\.wav$/i).test(e.name)&&pattern.test(e.name))
  candidates.sort((a,b)=>a.name.length-b.name.length)
  for(const e of candidates.slice(0,16)){
   try{
    if(image){
     const t=bitmap(await read(e))
     if(!t||t.w<32||t.h<32)continue
     let shade=0,alpha=0
     for(let p=0;p<t.rgba.length;p+=4){shade+=t.rgba[p]+t.rgba[p+1]+t.rgba[p+2];alpha+=t.rgba[p+3]}
     if(alpha<240*t.w*t.h||shade<65*t.w*t.h)continue
     const canvas=document.createElement('canvas');canvas.width=t.w;canvas.height=t.h
     canvas.getContext('2d').putImageData(new ImageData(t.rgba,t.w,t.h),0,0)
     textures[key]=canvas
    }else{
     if(!ctx||e.size>1200000)continue
     const bytes=await read(e)
     if(decoder.decode(bytes.slice(0,4))!=='RIFF')continue
     const sound=await ctx.decodeAudioData(bytes)
     if(sound.duration<.025||sound.duration>(key==='laser'?1.1:3.5))continue
     sounds[key]=sound
    }
    accepted.push([key,e.name]);available.delete(e);break
   }catch{/* Unsupported compression or corrupt entry. Try the next match. */}
  }
 }
 if(!accepted.length)fail('No matching textures or effects were readable. Try the main d3.hog archive.')
 return {textures,sounds,accepted}
}
