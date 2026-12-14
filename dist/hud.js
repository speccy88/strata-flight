import {clear} from './mine.js'
import * as T from './lib/three.webgpu.min.js'

const cyan='#66efff', ice='#ecf7ff', gray='#b5c9da', gold='#ffca66'
const orange='#ff6929', danger='#ff775c'
const vector = new T.Vector3()
const clamp=(v,a,b)=>Math.max(a,Math.min(v,b))
const tau=Math.PI*2
const heading=s=>`700 ${s}px Rajdhani, sans-serif`
const body=s=>`600 ${s}px Rajdhani, sans-serif`
const mono=s=>`500 ${s}px Mono, monospace`

// Readouts retain CSS-pixel dimensions as the renderer varies 3D resolution.
function poly(g,coords,fill,stroke=null,weight=1) {
  g.beginPath()
  for(let i=0;i<coords.length;i+=2)
    i ? g.lineTo(coords[i],coords[i+1]) : g.moveTo(coords[i],coords[i+1])
  if (fill) {g.closePath(); g.fillStyle=fill; g.fill()}
  if (stroke) {g.lineWidth=weight; g.strokeStyle=stroke; g.stroke()}
}
function text(g,value,x,y,font,color,align='left',max=Infinity,outline=false) {
  g.font=font
  g.textAlign=align
  g.fillStyle=color
  const w=Number.isFinite(max) ? Math.max(1,max) : 2048
  if(outline) {
    g.strokeStyle='#000915ef'; g.lineWidth=3
    g.strokeText(value,x,y,w)
  }
  g.fillText(value,x,y,w)
}
function plate(g,x,y,w,h,cut=9) {
  poly(g,[x,y,x+w,y,x+w,y+h-cut,x+w-cut,y+h,x,y+h],
    '#03101ec7','#a7dfff31')
}
function diamond(g,x,y,r,color) {
  const pts=[x,y-r,x+r,y,x,y+r,x-r,y,x,y-r]
  poly(g,pts,'#24180470','#171b1b',3.8)
  poly(g,pts,null,color,1.7)
}
function shieldIcon(g,x,y,r,color) {
  g.save()
  g.translate(x,y)
  g.scale(r/10,r/10)
  poly(g,[0,-10,9,-7,8,2,5,7,0,11,-5,7,-8,2,-9,-7,0,-10],color+'25',color,1.9)
  poly(g,[-5,-4,0,-6,0,6,-4,2],color)
  g.restore()
}
function missileIcon(g,x,y,r,color) {
  g.save()
  g.translate(x,y);g.rotate(.63);g.scale(r/10,r/10)
  poly(g,[0,-12,3,-6,3,2,7,6,7,10,3,8,-3,8,-7,10,-7,6,-3,2,-3,-6],color)
  g.fillStyle=color;g.fillRect(-2,10,4,2)
  g.restore()
}
function meter(g,x,y,w,h,value,color) {
  const d=w/10,gap=w>100?3:2
  g.save()
  g.translate(x+2,y)
  g.transform(1,0,-.28,1,0,0)
  for(let i=0;i<10;i++) {
    const left=d*i,fill=clamp(value*.1-i,0,1)
    g.fillStyle='#55728b66';g.fillRect(left,0,d-gap,h)
    if(fill){g.fillStyle=color;g.fillRect(left,0,(d-gap)*fill,h)}
  }
  g.restore()
}
function gauges(g,s,w,h,compact,portrait) {
  const shield=clamp(Math.ceil(s.shield),0,100), warning=shield<=25
  const shieldColor=warning ? danger : cyan
  const rounds=String(s.missiles).padStart(2,'0')
  const ammo=s.missiles ? ice : danger
  if(compact) {
    const y=h-(portrait?70:55), x=w/2-103
    plate(g,x,y,206,40)
    shieldIcon(g,x+15,y+15,8,shieldColor)
    text(g,shield,x+63,y+16,heading(22),ice,'right')
    meter(g,x+8,y+29,60,4,shield,shieldColor)
    g.fillStyle='#91c9e345'
    g.fillRect(x+76,y+7,1,26); g.fillRect(x+140,y+7,1,26)
    missileIcon(g,x+93,y+19,8,orange)
    text(g,rounds,x+130,y+21,heading(22),ammo,'right')
    text(g,s.weapon?'ARC':'LASER',x+150,y+20,heading(12),s.weapon?'#d9aaff':gray)
    text(g,s.tier,x+197,y+21,heading(22),s.weapon?'#e9baff':cyan,'right')
    meter(g,x+148,y+31,51,3,s.charge,'#cd92ff')
    meter(g,x+8,y+35,60,3,s.drive,gold)
    return
  }
  const x=26,y=h-88
  plate(g,x,y,194,64,13)
  shieldIcon(g,x+24,y+24,11,shieldColor)
  text(g,'SHIELD',x+44,y+26,heading(16),gray)
  text(g,shield,x+178,y+25,heading(33),ice,'right')
  meter(g,x+13,y+46,168,7,shield,shieldColor)
  const rx=w-246
  plate(g,rx,y,220,64,13)
  missileIcon(g,rx+25,y+31,11,orange)
  text(g,'MISSILES',rx+46,y+20,heading(14),gray)
  text(g,rounds,rx+46,y+44,heading(28),ammo)
  g.fillStyle='#91c9e345';g.fillRect(rx+118,y+12,1,40)
  text(g,s.weapon?'ARC':'LASER',rx+138,y+20,heading(14),gray)
  text(g,'LV '+s.tier,rx+138,y+42,heading(24),s.weapon?'#dfbbff':cyan)
  meter(g,rx+138,y+54,71,4,s.charge,'#cd92ff')
  const mx=w/2
  plate(g,mx-83,h-55,166,32,5)
  text(g,'BOOST',mx-74,h-39,heading(14),s.recovering?danger:gold)
  meter(g,mx-23,h-42,92,6,s.drive,s.recovering?danger:gold)
}

function top(g,s,w,h,touch,compact,portrait,stats,fps) {
  const x=touch&&!portrait ? 48 : compact ? 13 : 26
  const y=touch&&portrait ? 52 : compact ? 9 : 22
  const scoreX=w-(touch&&!portrait ? 156 : compact ? 115 : 138)
  const name=s.world.rooms[s.room].name.toUpperCase()
  const tall=compact?48:64, scoreW=compact?72:100
  const maxW=Math.min(compact?264:345, scoreX-scoreW-x-6)
  const fullW=Math.min(compact?264:345, w-2*x)
  const font=heading(compact?18:24), small=body(compact?15:18)
  g.font=font
  const nameW=g.measureText(name).width+29
  g.font=small
  const objectiveW=g.measureText(s.objective).width+44
  const narrow=maxW<180
  const panelW=Math.max(100,Math.min(narrow?fullW:maxW, Math.max(nameW,objectiveW)))
  const fade=g.createLinearGradient(x,y,x+panelW+14,y)
  fade.addColorStop(0,'#04101ed6')
  fade.addColorStop(.84,'#04101ea8')
  fade.addColorStop(1,'#04101e00')
  g.fillStyle=fade; g.fillRect(x,y,panelW+14,tall)
  g.fillStyle=orange;g.fillRect(x,y,3,tall*.51)
  text(g,name,x+12,y+(compact?14:19),font,ice,'left',Math.max(76,maxW-12))
  const oy=y+(compact?36:46)
  diamond(g,x+17,oy,4.6,gold)
  text(g,s.objective,x+30,oy+1,small,ice,'left',panelW-31)
  const score=String(Math.floor(s.score)).padStart(6,'0')
  const end=scoreX-4
  if (narrow) {
    text(g,score,end,y+14,mono(14),ice,'right',scoreW,true)
  } else {
    plate(g,scoreX-scoreW,y,scoreW,tall,7)
    text(g,'SCORE',end-6,y+(compact?13:17),heading(compact?12:14),gray,'right')
    text(g,score,end-6,y+(compact?33:43),heading(compact?19:26),ice,'right',scoreW-15)
  }
  let bottom=y+tall
  if(s.escape) {
    const t=Math.max(0,Math.ceil(s.remaining))
    const clock=Math.floor(t/60)+':'+String(t%60).padStart(2,'0')
    const crowded=scoreX-scoreW-x-panelW<110
    const tx=crowded ? w/2 : scoreX-scoreW-(compact?48:58)
    const ty=crowded ? y+tall+20 : y+tall/2
    if(crowded)bottom+=36
    const width=compact?78:94
    plate(g,tx-width/2,ty-16,width,32,6)
    text(g,clock,tx,ty+1,mono(compact?19:22),t<=15?danger:gold,'center')
  }
  if(stats) text(g,Math.round(fps)+' FPS',x+3,y+tall+13,mono(12),gray,'left',74,true)
  return Math.max(bottom,y+tall+(stats&&w<520?18:0))
}

// Use the camera-space direction to place arrows even for points behind the pilot.
function waypoint(g,s,camera,w,h,compact,touch,topY) {
  if (!s.waypoint) return
  const hw=w/2,hh=h/2
  vector.copy(s.waypoint).applyMatrix4(camera.matrixWorldInverse)
  const proj=camera.projectionMatrix.elements
  let dx=vector.x*proj[0]*hw,dy=-vector.y*proj[5]*hh
  const depth=-vector.z
  if (depth<=0 && Math.abs(dx)+Math.abs(dy)<1) dx=1
  const landscape=touch&&w>h
  const sx=touch? (landscape?76:32) : 42
  const button=clamp(Math.min(.06*w,.12*h),42,59)
  const pad=clamp(Math.min(.26*w,.32*h),94,138)
  const padTop=h-h*.08-pad-button-20
  const inset=Math.min(hw-66,Math.max(60,w*.04)+pad+button+28)
  const bottom=touch&&!landscape ? Math.max(70,h*.1)+clamp(.26*w,88,135)+button+47 : compact?76:110
  const halfY=Math.max(42,hh-(dy<0 ? topY+22 : bottom))
  let projected=Math.max(Math.abs(dx)/Math.max(55,hw-sx),Math.abs(dy)/halfY)
  if(landscape) {
    // Keep the guidance cue inside the unobstructed portion of the viewport.
    const py=hh+dy/Math.max(.00001,depth,projected)
    const margin=sx+(inset-sx)*clamp((py-padTop+56)/56,0,1)
    projected=Math.max(projected,Math.abs(dx)/(hw-margin))
  }
  const outside=depth<=0 || projected>depth
  const scale=1/Math.max(.00001,depth,projected)
  dx*=scale;dy*=scale
  const angle=Math.atan2(dy,dx)
  // An objective straight ahead should never cover the impact point.
  if(!outside && Math.abs(dx)<39 && Math.abs(dy)<45) {
    const origin=dy
    dy=dy>18 || hh-45<topY+32 ? 45 : -45
    // A short stem keeps the displaced label anchored to the flight path.
    const sign=Math.sign(dy)
    const end=sign*Math.max(origin*sign,Math.abs(dx)<24?24:1)
    if(Math.abs(end)<30) {
      poly(g,[hw+dx,hh+dy-sign*11,hw+dx,hh+end],null,gold+'be',1.2)
    }
  }
  const x=hw+dx,y=hh+dy
  const r=compact?7:9
  if(outside) {
    g.save()
    g.translate(x,y);g.rotate(angle)
    poly(g,[-6,-8,10,0,-6,8,-2,0],gold,'#261a0d',1.6)
    if(depth<0) poly(g,[-12,-7,-8,0,-12,7],null,gold,1.9)
    g.restore()
  } else {
    diamond(g,x,y,r,gold)
  }
  const meters=Math.max(0,Math.round(s.distance))+' m'
  const label=(s.marker ? s.marker.toUpperCase()+'  ' : '')+meters
  const font=heading(compact?14:16)
  g.font=font
  const tw=Math.min(g.measureText(label).width,w*.43,190)
  const above=dy<0 && y>topY+32 || dy>=0 && y>h-(touch ? 110 : 70)
  let ly=y+(above?-1:1)*(r+13)
  const margin=landscape&&ly>padTop-5 ? Math.min(inset,hw-tw/2) : sx*.7
  const lx=clamp(x,tw/2+margin,w-tw/2-margin)
  if(Math.abs(lx-hw)<tw/2+25&&Math.abs(ly-hh)<32)ly=hh+(dy<0?-1:1)*35
  text(g,label,lx,ly,font,gold,'center',tw+1,true)
}

function sight(g,s,camera,w,h,compact) {
  const x=w*.5,y=h*.5, a=s.target
  if (a?.p && a.hp>0 && a.max>0) {
    vector.copy(a.p).applyMatrix4(camera.matrixWorldInverse)
    if(vector.z<-.2) {
      const r=clamp(a.r*(-y/vector.z)*camera.projectionMatrix.elements[5]+5,17,Math.min(y*.54,105))
      vector.applyMatrix4(camera.projectionMatrix)
      const u=x+vector.x*x,v=y-vector.y*y
      if(Math.abs(vector.x)<.92 && Math.abs(vector.y)<.9) {
        const k=clamp(r*.35,6,13)
        for(const i of [-1,1]) for(const j of [-1,1])
          poly(g,[u+i*(r-k),v+j*r,u+i*r,v+j*r,u+i*r,v+j*(r-k)],null,'#ff8269dd',1.6)
        g.fillStyle='#180e14ce';g.fillRect(u-21,v-r-8,42,5)
        g.fillStyle=danger;g.fillRect(u-20,v-r-7,40*clamp(a.hp/a.max,0,1),3)
      }
    }
  }
  const hit=s.hit||0, tint=s.aimLocked?danger:s.weapon?'#d699fc':cyan
  if(s.hurt>.02){
   const v=s.lastHurt
   const arc=Math.atan2(-v.dot(s.up),v.dot(s.side))
   g.save();g.globalAlpha=s.hurt;g.strokeStyle=danger;g.lineWidth=4
   g.beginPath();g.arc(x,y,compact?42:62,arc-.49,arc+.49);g.stroke();g.restore()
  }
  const r=(compact?12:16)+(s.flash||0)*2
  g.save();g.translate(x,y)
  g.beginPath()
  for(let i=0;i<4;i++) {
    const angle=i*tau/4
    g.moveTo(Math.cos(angle-.48)*r,Math.sin(angle-.48)*r)
    g.arc(0,0,r,angle-.48,angle+.48)
    g.moveTo(Math.cos(angle)*(r-4),Math.sin(angle)*(r-4))
    g.lineTo(Math.cos(angle)*(r+5),Math.sin(angle)*(r+5))
  }
  g.lineWidth=3.2;g.strokeStyle='#001424af';g.stroke()
  g.lineWidth=1.35;g.strokeStyle=tint;g.stroke()
  g.fillStyle=ice;g.beginPath();g.arc(0,0,1.7,0,tau);g.fill()
  if (hit>.01) {
    g.globalAlpha=Math.min(1,hit*2)
    for (const i of [-1,1]) for (const j of [-1,1])
      poly(g,[i*5,j*5,i*11,j*11],null,ice,2.3)
  }
  g.restore()
}

export function drawHUD(canvas,sim,camera,touch,settings,fps) {
  const w=canvas.clientWidth,h=canvas.clientHeight
  if(!w||!h)return
  const dpr=Math.min(globalThis.devicePixelRatio||1,2)
  if(canvas.width!==Math.round(w*dpr))canvas.width=Math.round(w*dpr)
  if(canvas.height!==Math.round(h*dpr))canvas.height=Math.round(h*dpr)
  const g=canvas.getContext('2d')
  g.setTransform(dpr,0,0,dpr,0,0)
  g.clearRect(0,0,w,h)
  g.textBaseline='middle';g.lineJoin='round';g.lineCap='round'
  const compact=touch||w<660||h<410, portrait=h>=w
  if(sim.hurt>.01) {
    const r=Math.hypot(w,h)*.5
    const gradient=g.createRadialGradient(w/2,h/2,r*.24,w/2,h/2,r)
    gradient.addColorStop(0,'#ff330000')
    gradient.addColorStop(.68,'#ff361945')
    gradient.addColorStop(1,'#ff3514c8')
    g.globalAlpha=clamp(sim.hurt,0,1);g.fillStyle=gradient;g.fillRect(0,0,w,h)
    g.globalAlpha=1
  }
  const upper=top(g,sim,w,h,touch,compact,portrait,settings.stats,fps)
  gauges(g,sim,w,h,compact,portrait)
  const show=sim.messageTime>0 && sim.message
  const messageY=Math.max(upper+(sim.unlocked&&sim.boss?.hp>0&&sim.boss.p.distanceToSquared(sim.pos)<35**2?60:23),h*.155)
  waypoint(g,sim,camera,w,h,compact,touch,show ? messageY+16 : upper+(settings.stats?17:0))
  for(const obj of sim.items){
    if(obj.gone||obj.kind!=='pod'||obj.p.distanceToSquared(sim.pos)>900||!clear(sim.world,sim.pos,obj.p))continue
    vector.copy(obj.p).applyMatrix4(camera.matrixWorldInverse)
    if(vector.z>-.5)continue
    vector.applyMatrix4(camera.projectionMatrix)
    if(Math.abs(vector.x)>.82||Math.abs(vector.y)>.68)continue
    text(g,'CREW POD',w*.5*(1+vector.x),h*.5*(1-vector.y)-27,heading(15),'#69ffca','center',110,true)
  }
  if(sim.boss?.hp>0&&sim.boss.p.distanceToSquared(sim.pos)<35**2&&sim.unlocked){
   const width=Math.min(240,w*.38),y=upper+20
   text(g,'GUARDIAN',w/2,y,heading(16),ice,'center',width,true)
   meter(g,w/2-width/2,y+12,width,5,sim.boss.hp/sim.boss.max*100,danger)
  }
  sight(g,sim,camera,w,h,compact)
  if (show) {
    const font=heading(compact?16:19)
    g.font=font
    const width=Math.min(w-(touch&&!portrait?170:44), g.measureText(show).width+34)
    const y=messageY
    g.globalAlpha=clamp(sim.messageTime*4,0,1)
    plate(g,w/2-width/2,y-15,width,30,7)
    text(g,show,w/2,y+1,font,ice,'center',width-20)
    g.globalAlpha=1
  }
}
