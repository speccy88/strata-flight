import {Controls} from '../dist/input.js'
import assert from 'node:assert/strict'
const handlers={}, capture=new Set()
function listen(type,cb){handlers[type]=cb}
const stick=x=>({getBoundingClientRect:()=>({width:110,left:x-55,top:280}),firstElementChild:{style:{}}})
const elements={
  inflight:{addEventListener:listen,setPointerCapture:id=>capture.add(id)},
  move:stick(110),aim:stick(805)
}
const classList={add(){},remove(){},toggle(){}}
Object.assign(globalThis,{window:globalThis,innerWidth:932,matchMedia:()=>({matches:true}),addEventListener:listen,document:{
  addEventListener:listen,body:{classList},getElementById:id=>elements[id]}})
const ctrl=new Controls({sensitivity:100,auto:true,assist:true},()=>{},()=>true)
function pointer(type,pointerId,clientX,clientY,hold){
 handlers['pointer'+type]({pointerType:'touch',pointerId,clientX,clientY,preventDefault(){},target:{
  closest:sel=>sel==='[data-hold]'&&hold?{dataset:{hold},classList}:null}})
}
pointer('down',1,110,335);pointer('down',2,805,335)
pointer('move',1,110,281);pointer('move',2,850,335)
pointer('down',3,670,250,'missile');pointer('down',4,130,192,'rise')
let c=ctrl.read(1/60)
assert(c.z>.99&&c.lookX>0&&c.missile&&c.auto&&c.assist&&c.y===1&&capture.size===4)
for(let i=1;i<=4;i++)pointer(i%2?'up':'cancel',i)
c=ctrl.read(1/60)
assert(!c.missile&&!c.lookX&&!c.y&&!c.z)
pointer('down',5,110,320);pointer('down',6,660,325,'fire')
ctrl.reset()
c=ctrl.read(1/60)
assert(!c.fire&&!c.z)
console.log('Multi-touch movement, aim, lift, missile, release and cancellation passed')
