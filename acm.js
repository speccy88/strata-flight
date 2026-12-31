/*
 * Interplay ACM decoder
 *
 * Copyright (c) 2004-2008 Marko Kreen
 * Copyright (c) 2008 Adam Gashlin
 * Copyright (c) 2015 Paul B Mahol
 *
 * Permission to use, copy, modify, and distribute this software for any
 * purpose with or without fee is hereby granted, provided that the above
 * copyright notice and this permission notice appear in all copies.
 *
 * THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
 * WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
 * MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
 * ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
 * WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
 * ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
 * OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.
 */

// Interplay ACM, adapted from FFmpeg libavcodec/interplayacm.c.
// OSF stores interleaved PCM in a little-endian subband stream and a 128-byte footer.
export function decodeOSF(bytes) {
 const a=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
 const end=bytes.length-128
 if(end<14 || a.getUint32(end)!==0x4f534631 || a.getUint32(0)!==0x97280301)throw Error('Unknown OSF stream')
 const samples=a.getUint32(4,true),channels=a.getUint16(8,true),rate=a.getUint16(10,true)
 const shape=a.getUint16(12,true),level=shape&15,cols=1<<level,rows=shape>>4
 if(!rows||level>10||cols*rows>65536||samples>18000000||!samples||channels!==2||rate!==22050)throw Error('Invalid music header')
 const pcm=new Int16Array(samples),band=new Int32Array(cols*rows),memory=new Int32Array(2*cols)
 // The last packet can end with implicit zeros. Never read OSF metadata as samples.
 bytes=bytes.subarray(0,end)
 let bit=112
 const read=n=>{
  const p=bit>>>3,shift=bit&7
  bit+=n
  return ((bytes[p]|(bytes[p+1]<<8)|(bytes[p+2]<<16))>>>shift)&((1<<n)-1)
 }
 for(let offset=0;offset<samples;offset+=band.length){
  read(4)
  const scale=read(16)
  band.fill(0)
  for(let col=0;col<cols;col++){
   const code=read(5)
   if(!code)continue
   if(code>=3&&code<=16){
    const half=1<<(code-1)
    for(let i=col;i<band.length;i+=cols)band[i]=(read(code)-half)*scale
   }else if(code===19||code===22||code===29){
    const radix=code===19?3:code===22?5:11
    for(let i=col;i<band.length;){
     let v=read(code===19?5:7)
     for(let j=0;j<(code===29?2:3)&&i<band.length;j++,i+=cols){
      band[i]=((v%radix)-(radix>>1))*scale
      v=(v/radix)|0
     }
    }
   }else{
    const group=code-17,width=1+Math.floor(group/3)
    if(group<0||group%3===2||width>4)throw Error('Unknown ACM code')
    for(let i=col;i<band.length;i+=cols){
     if(group%3===0&&!read(1)){i+=cols;continue}
     if(!read(1))continue
     if(width===3&&read(1)){const v=read(2);band[i]=(v<2?v-3:v)*scale;continue}
     const half=width===4?4:width===2?2:1,v=read(width===4?3:width===2?2:1)
     band[i]=(v-half+(v>=half?1:0))*scale
    }
   }
  }
  if(bit>end*8+64)throw Error('Incomplete ACM packet')
  // Cascade two-channel synthesis filters. Carry each pair between blocks.
  let cursor=0
  for(let stride=cols>>1;stride;stride>>=1){
   for(let i=0;i<stride;i++){
    let a=memory[cursor],b=memory[cursor+1]
    const bias=(stride===cols/2&&i===0)?1:0
    for(let j=i;j<band.length;j+=2*stride){
     const c=band[j],d=band[j+stride]
     band[j]=a+2*b+c+bias
     band[j+stride]=2*c-b-d+bias
     a=c;b=d
    }
    memory[cursor++]=a;memory[cursor++]=b
   }
  }
  const limit=Math.min(band.length,samples-offset)
  for(let i=0;i<limit;i++)pcm[offset+i]=band[i]>>level
 }
 return {pcm,channels,rate}
}

