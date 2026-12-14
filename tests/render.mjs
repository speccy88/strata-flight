// Exercise the bundled Three.js renderer, material cache and bind-group lifetimes.
// The device records submissions without a GPU. No shader execution or pixel claims.
import assert from 'node:assert/strict'
const gpuTokens=new Proxy({},{get:(o,k)=>o[k]??=1<<Object.keys(o).length})
const noop=()=>{}
function gpuStub(props={}){
 return new Proxy(props,{get(o,k){if(k==='then')return undefined;if(k in o)return o[k];return (...args)=>gpuStub()}})
}
const imageData=(w,h)=>({data:new Uint8ClampedArray(w*h*4)})
let painted=0
const canvas2d={createImageData:imageData,putImageData(){painted++},fillRect:noop,fillText:noop,strokeRect:noop,createRadialGradient:()=>({addColorStop:noop}),drawImage:noop,getImageData:(x,y,w,h)=>({data:new Uint8Array(w*h*4)})}
const context=gpuStub({getCurrentTexture:()=>gpuStub({format:'bgra8unorm'})})
class Canvas{constructor(){this.style={};this.width=300;this.height=150}getContext(k){return k==='2d'?canvas2d:k==='webgpu'?context:null}addEventListener(){}removeEventListener(){}setAttribute(){}}
class Image{constructor(){this.width=this.height=64;this.complete=true}addEventListener(k,f){this[k]=f}removeEventListener(){}set src(v){queueMicrotask(()=>this.load())}}
let draw=0
const queue=gpuStub({submit(){draw++}})
const gpuDevice=gpuStub({
 features:new Set(),lost:new Promise(noop),queue,limits:{maxUniformBufferBindingSize:65536,maxStorageBufferBindingSize:134217728,maxTextureDimension2D:8192},
 createBuffer(desc){return gpuStub({size:desc.size,getMappedRange(){return new ArrayBuffer(desc.size)}})},
 createTexture(desc){return gpuStub({...desc,width:desc.size.width||desc.size[0],height:desc.size.height||desc.size[1]})},
 createShaderModule({code}){return {code,getCompilationInfo:async()=>({messages:[]})}},
 popErrorScope:async()=>null
})
const adapter={features:gpuDevice.features,limits:gpuDevice.limits,requestDevice:async()=>gpuDevice}
Object.assign(navigator,{gpu:{requestAdapter:async()=>adapter,getPreferredCanvasFormat:()=>'bgra8unorm'}})
Object.assign(globalThis,{VideoFrame:class{},HTMLVideoElement:class{},ImageBitmap:class{},OffscreenCanvas:Canvas,window:globalThis,self:globalThis,requestAnimationFrame:()=>1,cancelAnimationFrame:noop,matchMedia:()=>({matches:true}),innerWidth:440,innerHeight:855,devicePixelRatio:3,HTMLCanvasElement:Canvas,HTMLImageElement:Image,Image,GPUTextureUsage:gpuTokens,GPUBufferUsage:gpuTokens,GPUMapMode:gpuTokens,document:{createElement:()=>new Canvas(),createElementNS:(_,k)=>k==='img'?new Image():new Canvas(),getElementById:()=>({replaceChildren:noop})}})
const {initGraphics}=await import('../dist/view.js')
const {Flight}=await import('../dist/sim.js')
const view=await initGraphics()
assert.equal(view.api,'WebGPU')
let sim
const checkFrame=async()=>{
 const count=draw
 await view.draw(sim,.016)
 assert.equal(view.api,'WebGPU','renderer unexpectedly failed over')
 assert.ok(draw>count,'no GPU commands submitted')
}
for(const [index,quality] of [[0,'auto'],[1,'auto'],[2,'high'],[3,'high'],[0,'low'],[0,'auto'],[0,'auto']]){
 sim=new Flight(index,{quality,cockpit:true,lamp:true,shake:true})
 await view.load(sim)
 await checkFrame()
 for(const room of sim.world.rooms){
  sim.pos.copy(room.p)
  await checkFrame()
 }
 const w=innerWidth
 globalThis.innerWidth=innerHeight;globalThis.innerHeight=w
 view.resize(sim.settings)
 view.auto(sim.settings,30)
 await checkFrame()
}
console.log('All missions, restarts, quality changes and rotation kept the simulated WebGPU backend.')

// Simulate a device failure after the player has entered the mine.
const {scene,images}=view
const pos=sim.pos.clone()
const initialCanvas=view.renderer.domElement
sim.score=1234
const warn=console.warn
const failures=[]
console.warn=(...args)=>failures.push(args)
try{
 view.renderer.render=()=>{throw new TypeError('WeakMap keys must be objects or non-registered symbols')}
 await view.draw(sim,.016)
 assert.ok(failures.some(([text])=>text.includes('Switching Strata renderer')))
 assert.equal(view.api,'Software')
 assert.notEqual(view.renderer.canvas,initialCanvas)
 assert.equal(view.scene,scene)
 assert.equal(view.images,images)
 assert.ok(sim.pos.equals(pos))
 assert.equal(sim.score,1234)
 assert.equal(painted,1)
 await view.draw(sim,.016)
 assert.equal(painted,2)
}finally{console.warn=warn}
console.log('Rendering recovered on a fresh canvas with the same scene, position and score.')
