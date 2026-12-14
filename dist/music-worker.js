import {decodeOSF} from './acm.js'
self.onmessage=({data})=>{
 try{
  const result=decodeOSF(new Uint8Array(data))
  self.postMessage(result,[result.pcm.buffer])
 }catch(e){self.postMessage({error:e.message})}
}
