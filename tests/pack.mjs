import assert from 'node:assert/strict'
import {entries,bitmap} from '../dist/resources.js'
const ogf=new Uint8Array(28)
ogf[2]=122;ogf[3]=97;ogf[5]=1;ogf[15]=3;ogf[17]=1;ogf[19]=32;ogf[20]=40
ogf.set([2,0,252,0,31,128],21)
const dir=new Uint8Array(116),dv=new DataView(dir.buffer)
dir.set(new TextEncoder().encode('HOG2'));dv.setUint32(4,1,true);dv.setUint32(8,116,true)
dir.set(new TextEncoder().encode('rock.ogf'),68)
dv.setUint32(108,ogf.length,true)
const [e]=await entries(new Blob([dir,ogf]))
assert.equal(e.name,'rock.ogf')
assert.equal(e.offset,116)
assert.deepEqual([...bitmap(await e.file.slice(e.offset).arrayBuffer()).rgba],[255,0,0,255,255,0,0,255,0,0,255,255])
assert.equal(bitmap(ogf.buffer.slice(0,23)),undefined)
await assert.rejects(entries(new Blob([dir])))
await assert.rejects(entries(new Blob(['DHF'])))
console.log('Synthetic HOG2 offsets, OGF run and single pixel, short files and invalid formats passed.')
