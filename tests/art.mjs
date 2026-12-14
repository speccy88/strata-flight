import assert from 'node:assert/strict'
import fs from 'node:fs'
import {createHash} from 'node:crypto'
import * as T from '../dist/lib/three.webgpu.min.js'
import {buildMine} from '../dist/environment.js'
import {makeCockpit} from '../dist/cockpit.js'
import {robotFinish,makeDrone} from '../dist/models.js'
import {tilePaths} from '../dist/surfaces.js'
import {Flight} from '../dist/sim.js'
import {decodeOSF} from '../dist/acm.js'
import {sequence} from '../dist/score.js'

const hashes=JSON.parse(fs.readFileSync(new URL('score-hashes.json',import.meta.url)))
const read=path=>fs.readFileSync(new URL('../dist/'+path,import.meta.url))
const hash=buffer=>createHash('sha256').update(buffer).digest('hex')
const cues=['MenuMain','MenuCredits','L5Escape',...sequence.flat()]
let samples=0
for(const cue of cues){
 const bytes=read('music/'+cue+'.osf')
 assert.equal(hash(bytes),hashes[cue].osf)
 const {pcm,rate,channels}=decodeOSF(bytes)
 assert.equal(channels,2);assert.equal(rate,22050)
 assert.equal(hash(Buffer.from(pcm.buffer)),hashes[cue].pcm)
 samples+=pcm.length
}
console.log(cues.length,'unaltered tracks, verified',samples,'samples')
const references=JSON.parse(read('reference/index.json'))
const tiles=new Set()
global.document={createElement:()=>({getContext:()=>({
 fillRect(){},fillText(){},strokeRect(){},createRadialGradient:()=>({addColorStop(){}})
})})}
for(let n=0;n<4;n++){
 const maps={},normals={}
 for(const [k,path] of Object.entries(tilePaths(n))){
  assert.equal(read(path).toString('ascii',8,12),'WEBP')
  const stem=path.slice(6,-5)
  assert(references[stem])
  assert.equal(read('reference/'+stem+'.png').toString('ascii',1,4),'PNG')
  maps[k]=new T.Texture();maps[k].name=k
  normals[k]=new T.Texture()
  tiles.add(stem)
 }
 const level=new Flight(n,{}),mine=buildMine(level.world,{maps,normals})
 const cockpit=makeCockpit(new T.PerspectiveCamera())
 cockpit.finish({maps,normals});robotFinish({maps,normals})
 const used=new Set()
 for(const group of [mine.group,cockpit.group,makeDrone(0)])group.traverse(o=>{
  const key=o.material?.map?.name
  if(!key)return
  used.add(key)
  const {position,uv}=o.geometry.attributes
  assert.equal(position.count,uv.count)
  assert(uv.array.every(Number.isFinite))
 })
 assert.deepEqual(used,new Set(Object.keys(maps)))
 console.log(level.world.spec.name,used.size,'materials mapped')
 mine.dispose()
}
assert.equal(tiles.size,64)
assert.equal(Object.keys(references).length,tiles.size)
assert.equal(read('texture-inventory.csv').toString().trim().split('\n').length,2455)

