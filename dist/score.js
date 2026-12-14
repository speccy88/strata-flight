// Each cue is a byte-for-byte OSF file from the supplied game media.
export const sequence=[
 ['L1Intro','L1Bldg1wav','L1FinalB'],
 ['L2IntroArea','L2Medium','L2Final'],
 ['L03Caves','L03Inside1A','L03Inside2A'],
 ['L10Outside','L09Factory','L15BossA']
]
export class DiscScore {
 constructor(ctx,bus,onFailure){
  this.ctx=ctx;this.bus=bus;this.onFailure=onFailure
  this.mission=0;this.phase=0;this.scene='menu'
  this.name=null;this.current=null;this.serial=0
 }
 position(sim){
  const n=sim.world.n
  const phase=sim.room===sim.world.core.id?2:sim.key||sim.room?1:0
  if(n===this.mission&&phase<=this.phase)return
  this.phase=n===this.mission?Math.max(phase,this.phase):phase
  this.mission=n
  if(this.scene==='play')this.update('play')
 }
 update(scene){
  this.scene=scene
  if(scene==='menu'){this.mission=0;this.phase=0}
  if(scene==='pause'&&this.name)return
  const name=scene==='escape'?'L5Escape':scene==='win'?'MenuCredits':scene==='dead'?null:
    scene==='play'?sequence[this.mission][this.phase]:'MenuMain'
  if(name===this.name)return
  this.name=name
  this.request?.abort()
  this.worker?.terminate()
  this.worker=null
  const serial=++this.serial
  if(!name){this.fade();return}
  this.request=new AbortController()
  this.fetch(name,serial,this.request.signal).catch(err=>this.fail(err,serial))
 }
 async fetch(name,serial,signal){
  const response=await fetch('./music/'+name+'.osf',{signal})
  if(!response.ok)throw Error('Missing music file '+name)
  const bytes=await response.arrayBuffer()
  if(serial!==this.serial)return
  const worker=this.worker=new Worker(new URL('./music-worker.js',import.meta.url),{type:'module',name:'OSF'})
  worker.onmessage=({data})=>{
   worker.terminate()
   if(serial!==this.serial)return
   this.worker=null
   if(data.error){this.fail(Error(data.error),serial);return}
   try{this.play(data,name)}catch(err){this.fail(err,serial)}
  }
  worker.onerror=e=>{e.preventDefault();this.fail(Error(e.message),serial)}
  worker.postMessage(bytes,[bytes])
 }
 fail(err,serial){
  if(this.serial!==serial)return
  this.worker?.terminate();this.fade()
  console.warn('Disc music unavailable',err)
  this.onFailure()
 }
 fade(){
  if(!this.current)return
  const {src,gain}=this.current,now=this.ctx.currentTime
  gain.gain.cancelScheduledValues(now)
  gain.gain.setTargetAtTime(0,now,.12)
  src.stop(now+.75)
  this.current=null
 }
 play({pcm,channels,rate},name){
  const ctx=this.ctx,buffer=ctx.createBuffer(channels,pcm.length/channels,rate)
  for(let c=0;c<channels;c++){
   const out=buffer.getChannelData(c)
   for(let i=0;i<out.length;i++)out[i]=pcm[i*channels+c]/32768
  }
  this.fade()
  const src=ctx.createBufferSource(),gain=ctx.createGain()
  src.buffer=buffer;src.loop=true
  src.connect(gain);gain.connect(this.bus)
  gain.gain.value=0
  gain.gain.setTargetAtTime(1,ctx.currentTime,.09)
  src.onended=()=>{gain.disconnect();src.disconnect()}
  src.start()
  this.current={src,gain,name}
  window.dispatchEvent(new Event('scorechange'))
 }
}
