// Orthographic mine survey. All coordinates past project() are in CSS pixels.
const CYAN = '#62f1ff', GOLD = '#ffc265';
const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
const add = (p, x, y, z) => ({x:p.x+x, y:p.y+y, z:p.z+z});
const overlap = (a,b) => a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t;
const rect = (p,w,h=w) => ({l:p.x-w, t:p.y-h, r:p.x+w, b:p.y+h});
function bounds(points) {
  let l=Infinity,r=-Infinity,t=Infinity,b=-Infinity;
  for (const p of points) {
    l=Math.min(l,p.x); r=Math.max(r,p.x);
    t=Math.min(t,p.y); b=Math.max(b,p.y);
  }
  return {l,r,t,b};
}

export function drawMap(canvas, world, playerPos, forward, targetRoom, path=[], yaw=-.48, pitch=.5, zoom=1,items=[],objective=null) {
  const w=canvas.clientWidth, h=canvas.clientHeight, dpr=Math.min(2,globalThis.devicePixelRatio||1);
  if (!w || !h || !world?.rooms?.length) return;
  if (canvas.width!==Math.round(w*dpr)) canvas.width=Math.round(w*dpr);
  if (canvas.height!==Math.round(h*dpr)) canvas.height=Math.round(h*dpr);
  const ctx=canvas.getContext('2d');
  ctx.setTransform(dpr,0,0,dpr,0,0);
  ctx.clearRect(0,0,w,h);
  ctx.save();
  ctx.lineJoin='round';
  ctx.lineCap='round';
  const cx=Math.cos(yaw), sx=Math.sin(yaw), cy=Math.cos(pitch), sy=Math.sin(pitch);
  function rotate({x,y,z}) {
    const depth=z*cx-x*sx;
    return {x:x*cx+z*sx, y:depth*sy-y*cy, z:depth*cy+y*sy};
  }
  const small=w<590 || h<320;
  const points=[];
  for (const {p,r} of world.rooms) {
    for(const x of [-r,r]) for(const y of [-r,r]) for(const z of [-r,r])
      points.push(rotate(add(p,x,y,z)));
  }
  for(const x of [-38,38])for(const y of [-9,26])points.push(rotate({x,y,z:62}));
  const bb=bounds(points);
  const scale=Math.min((w-Math.min(w*.23,105))/(bb.r-bb.l),
    (h-Math.min(h*.26,90))/(bb.b-bb.t))*zoom;
  // Magnification focuses on the player, keeping the heading visible.
  const focus=rotate(playerPos), anchor=zoom>1 ? 1-1/(zoom*zoom) : 0;
  const ox=w/2-((bb.r+bb.l)*.5*(1-anchor)+focus.x*anchor)*scale;
  const oy=h/2-((bb.t+bb.b)*.5*(1-anchor)+focus.y*anchor)*scale;
  const project = p => {
    const d=rotate(p);
    return {x:ox+d.x*scale, y:oy+d.y*scale, z:d.z};
  };
  function line(pts, stroke, width=1, fill=null) {
    ctx.beginPath();
    for (let i=0;i<pts.length;i++) {
      const p=pts[i];
      i ? ctx.lineTo(p.x,p.y) : ctx.moveTo(p.x,p.y);
    }
    if (fill) {ctx.closePath();ctx.fillStyle=fill;ctx.fill();}
    if (stroke) {ctx.lineWidth=width;ctx.strokeStyle=stroke;ctx.stroke();}
  }
  function glow(p, r, color) {
    const brush=ctx.createRadialGradient(p.x,p.y,0,p.x,p.y,r);
    brush.addColorStop(0,color+'50'); brush.addColorStop(1,color+'00');
    ctx.fillStyle=brush; ctx.fillRect(p.x-r,p.y-r,2*r,2*r);
  }
  // A faint registration grid stays fixed while the survey turns.
  ctx.fillStyle='#94ccf222';
  for (let x=w/2%40;x<w;x+=40) for (let y=h/2%40;y<h;y+=40) {
    ctx.fillRect(x-.6,y-.6,1.2,1.2);
  }

  const pad=[[-38,-9],[38,-9],[38,62],[-38,62],[-38,-9]].map(([x,z])=>project({x,y:-9,z}))
  line(pad,'#5bc8ea77',1,'#4babc010')
  const gate=project(world.gate)
  ctx.beginPath();ctx.arc(gate.x,gate.y,5,0,2*Math.PI);ctx.strokeStyle='#61efb5';ctx.stroke()
  const ship=project(playerPos);
  const route=path||[];
  const nearby=world.rooms.reduce((best,room)=>{
    const v=room.p;
    const d=(v.x-playerPos.x)**2+(v.y-playerPos.y)**2+(v.z-playerPos.z)**2;
    return d<best.d ? {id:room.id,d} : best;
  }, {d:Infinity}).id;
  const rooms=world.rooms.map((room,i)=>{
    const {p,r,visited}=room;
    const target=i===targetRoom, current=i===nearby;
    const color=target ? GOLD : current ? CYAN : visited ? '#acdbff' : '#85a4c1';
    const center=project(p), k=r*.66;
    const ring=[[-k,-r],[k,-r],[r,-k],[r,k],[k,r],[-k,r],[-r,k],[-r,-k]];
    const lo=ring.map(([x,z])=>project(add(p,x,-r,z)));
    const hi=ring.map(([x,z])=>project(add(p,x,r,z)));
    return {p,r,visited,current,target,color,center,lo,hi,box:bounds([...lo,...hi]),
      name:room.name, priority:target?4:current?3:route.includes(i)?2:visited?1:0};
  });
  // The tunnels connect the surfaces of each pair of rooms.
  const objects=[];
  for (const {a,b} of world.edges) {
    const A=rooms[a],B=rooms[b];
    const delta=['x','y','z'].map(axis=>Math.sign(B.p[axis]-A.p[axis]));
    const start=add(A.p,...delta.map(v=>v*A.r)), end=add(B.p,...delta.map(v=>-v*B.r));
    const axis=delta.findIndex(v=>v!==0);
    if(axis<0) continue;
    const corner=(p,s,t)=>{
      const d=[0,0,0];
      d[(axis+1)%3]=s*3.1; d[(axis+2)%3]=t*3.1;
      return project(add(p,...d));
    };
    const ring=p=>[corner(p,-1,-1),corner(p,1,-1),corner(p,1,1),corner(p,-1,1)];
    const lo=ring(start), hi=ring(end);
    const known=A.visited && B.visited;
    objects.push({lo,hi,z:(A.center.z+B.center.z)*.5,color:known?'#76bbdf':'#688daf',
      bright:known, tunnel:true, sign:delta[axis]});
  }
  for(const room of rooms) objects.push({...room,z:room.center.z,bright:room.visited||room.target||room.current});
  objects.sort((a,b)=>a.z-b.z);
  for (const obj of objects) {
    const {lo,hi,color,bright,tunnel}=obj, n=lo.length;
    const alpha=tunnel ? bright ? '80' : '51' : bright ? 'ca' : '8f';
    // Back edges remain visible through the translucent steel faces.
    const visible=[];
    for(let i=0;i<n;i++){
      const j=(i+1)%n, face=[lo[i],lo[j],hi[j],hi[i]];
      const a=lo[i], b=lo[j], c=hi[i];
      const winding=(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
      const front=tunnel ? winding*obj.sign<0 : winding>0;
      if(front) visible.push(face);
      line([a,c],color+'32',.85);
    }
    line(lo,color+'45',.9,'#07152480');
    line(hi,color+'45',.9,'#07152480');
    for(const face of visible) line(face,color+alpha,tunnel ? .85 : 1.15,color+(bright?'19':'0c'));
    if(!tunnel) {
      const top=sy>=0?hi:lo;
      line(top,color+alpha,bright?1.4:1,color+(bright?'2a':'13'));
      if (obj.current || obj.target) {
        for (let i=0;i<n;i+=2) line([top[i],top[i+1]],color+'f2',1.7);
      }
    }
  }
  // Route stays readable even if another deck projects directly over it.
  const trace=route.filter(id=>rooms[id]).map(id=>rooms[id].center);
  if (trace.length>1) {
    line(trace,'#121820da',4.4);
    ctx.setLineDash([7,5]);
    line(trace,GOLD,2.2);
    ctx.setLineDash([]);
    for (const p of trace.slice(1,-1)) {
      ctx.beginPath(); ctx.arc(p.x,p.y,3.2,0,2*Math.PI);
      ctx.fillStyle=GOLD; ctx.fill();
    }
  }
  for(const item of items){
    if(item.kind!=='pod'||item.gone)continue
    const pt=project(item.p)
    glow(pt,22,'#70ffca')
    ctx.fillStyle='#71ffd3'
    ctx.fillRect(pt.x-6,pt.y-2,12,4);ctx.fillRect(pt.x-2,pt.y-6,4,12)
  }
  const goal=objective?project(objective):targetRoom===0?gate:rooms[targetRoom]?.center;
  if(targetRoom===0)line([rooms[0].center,goal],GOLD,1.5)
  if(goal) {
    glow(goal,35,GOLD);
    ctx.save(); ctx.translate(goal.x,goal.y); ctx.rotate(Math.PI/4);
    const radius=Math.hypot(goal.x-ship.x,goal.y-ship.y)<12 ? 15 : 6;
    ctx.fillStyle='#1c1b18a8'; ctx.fillRect(-radius,-radius,2*radius,2*radius);
    ctx.lineWidth=2; ctx.strokeStyle=GOLD; ctx.strokeRect(-radius,-radius,2*radius,2*radius);
    ctx.fillStyle=GOLD;ctx.fillRect(-2,-2,4,4);
    ctx.restore();
  }
  const dir=rotate(forward), len=Math.hypot(dir.x,dir.y);
  glow(ship,32,CYAN);
  ctx.save(); ctx.translate(ship.x,ship.y);
  ctx.beginPath();ctx.arc(0,0,12.5,0,2*Math.PI);
  ctx.strokeStyle=CYAN+'90';ctx.lineWidth=1.25;ctx.stroke();
  if (len>.055) {
    ctx.rotate(Math.atan2(dir.y,dir.x));
    const mark=(x,y)=>({x,y});
    line([mark(12+len*4,0),mark(-9,7),mark(-5,0),mark(-9,-7)],'#03141f',1.8,CYAN);
  } else {
    ctx.beginPath(); ctx.arc(0,0,4,0,2*Math.PI);ctx.fillStyle=CYAN;ctx.fill();
  }
  ctx.restore();

  // Place high-priority labels first. Keep them outside room outlines and
  // off the route whenever the viewport has sufficient clear space.
  const fontSize=small?14:16;
  ctx.font='700 '+fontSize+'px Rajdhani, sans-serif';
  ctx.textAlign='center';ctx.textBaseline='middle';
  const taken=[rect(ship,16)];
  if(goal)taken.push(rect(goal,11));
  const ordered=[...rooms].sort((a,b)=>b.priority-a.priority);
  for(const room of ordered){
    const {center:p,color,box:b,priority}=room;
    if (p.x<0 || p.y<0 || p.x>w || p.y>h || !room.name) continue;
    const text=room.name.toUpperCase(), tw=ctx.measureText(text).width/2+7, th=fontSize*.5+4;
    if (tw*2>w-4 || th*2>h-4) continue;
    const sides=[p.x,w-p.x,p.y,h-p.y];
    let best=null;
    for(let i=0;i<8;i++) {
      const dx=[0,0,-1,1,-1,1,-1,1][i],dy=[-1,1,0,0,-1,-1,1,1][i];
      const x=dx<0?b.l-tw-6:dx>0?b.r+tw+6:p.x;
      const y=dy<0?b.t-th-4:dy>0?b.b+th+4:p.y;
      const c={x:clamp(x,tw+2,w-tw-2),y:clamp(y,th+2,h-th-2)};
      const area=rect(c,tw+1,th+2);
      if(taken.some(block=>overlap(area,block)))continue;
      let cost=i*.5+Math.abs(x-c.x)+Math.abs(y-c.y);
      if(i<4) cost+=12/(1+sides[[2,3,0,1][i]]);
      for (const other of rooms) {
        if(overlap(area,other.box)) cost+=other===room?36:26;
        if(overlap(area,rect(other.center,5)))cost+=45;
      }
      for(let j=1;j<trace.length;j++){
        const a=trace[j-1],d=trace[j];
        const nx=d.x-a.x,ny=d.y-a.y;
        const t=clamp(((c.x-a.x)*nx+(c.y-a.y)*ny)/(nx*nx+ny*ny||1),0,1);
        if (Math.abs(a.x+t*nx-c.x)<tw && Math.abs(a.y+t*ny-c.y)<th)cost+=42;
      }
      if (!best || cost<best.cost) best={cost,c,area};
    }
    if(!best || (best.cost>35 && priority<2) || (best.cost>67 && priority<3))continue;
    const {c,area}=best;
    taken.push(area);
    if(Math.abs(c.x-p.x)>tw && Math.abs(c.y-p.y)>th) {
      const start={x:c.x<p.x?b.l:b.r,y:c.y<p.y?b.t:b.b};
      line([start,{x:c.x+(c.x<p.x?tw:-tw),y:c.y}],color+'99');
    }
    ctx.fillStyle='#07101bd9'; ctx.fillRect(c.x-tw,c.y-th,tw*2,th*2);
    ctx.fillStyle=color;
    ctx.fillText(text,c.x,c.y+1);
  }
  ctx.restore();
}
