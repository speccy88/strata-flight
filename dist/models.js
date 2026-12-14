import {projectUV} from './surfaces.js'
import * as T from './lib/three.webgpu.min.js';

// Build each rigid part once. At run time each one is two draws (painted
// surfaces and luminous inlays), regardless of how many fittings it has.
const PI = Math.PI, TAU = 2*PI, both = [-1,1];
const dark=0x141c28, rubber=0x080f18, steel=0x465565, nickel=0x96adba, ice=0xdce7e5, orange=0xfc5b14,
      gold=0xffac20, crimson=0xbc2034, indigo=0x464768;
const lamp = (c, gain=2) => new T.Color(c).multiplyScalar(gain);
const red=lamp(0xff100c,3), hot=lamp(0xff8967,3.5), blue=lamp(0x21ccff,2.7), amber=lamp(0xff6307,2.8),
      green=lamp(0x13ff98,2.5), mint=lamp(0x87ffd8,2.7), white=lamp(0xffecd2,3);
const paint = new T.MeshStandardMaterial({vertexColors:true, roughness:.47, metalness:.26});
export function releaseRobotFinish(){paint.dispose()}
export function robotFinish({maps,normals}){
  paint.map=maps.machine;
  paint.normalMap=normals.machine||null;
  paint.normalScale.setScalar(.65);
  paint.color.setScalar(2.2);
  paint.needsUpdate=true;
}
const light = new T.MeshBasicMaterial({vertexColors:true});
const vec=(x,y,z)=>new T.Vector3(x,y,z);

class Batch {
  constructor(){
    this.m=new T.Matrix4();
    this.layers=[0,1].map(()=>({p:[],n:[],c:[],i:[]}));
  }
  frame(x,y,z,rx,ry,rz,fn,flip=1) {
    const old=this.m;
    const m=new T.Matrix4().makeRotationFromEuler(new T.Euler(rx,ry,rz,'XYZ'));
    m.scale(vec(flip,1,1)).setPosition(x,y,z);
    this.m=old.clone().multiply(m);
    fn();
    this.m=old;
  }
  mirror(fn) {
    fn();
    this.frame(0,0,0,0,0,0,fn,-1);
  }
  face(color,vs,faces) {
    const glow=!!color.isColor;
    const layer=this.layers[+glow], base=layer.p.length/3;
    const c=glow?color:new T.Color(color);
    const mirrored = this.m.determinant()<0;
    if(mirrored) vs=vs.slice().reverse();
    let n;
    if(!glow) n=vs[1].clone().sub(vs[0]).cross(vs[2].clone().sub(vs[0])).normalize();
    for(const v of vs) {
      layer.p.push(v.x,v.y,v.z);
      if(!glow) layer.n.push(n.x,n.y,n.z);
      layer.c.push(c.r,c.g,c.b);
    }
    if(faces) {
      for(const f of faces) for(const k of (mirrored?f.slice().reverse():f))
        layer.i.push(base+(mirrored?vs.length-1-k:k));
    } else {
      for(let i=2;i<vs.length;i++) layer.i.push(base,base+i-1,base+i);
    }
  }
  // Outlines are counterclockwise in the local XY plane.
  loft(color,rings,cap=true,faces) {
    for(const ring of rings) for(const v of ring) v.applyMatrix4(this.m);
    const count=rings[0].length;
    for(let r=1;r<rings.length;r++) for(let i=0;i<count;i++){
      const a=rings[r-1],b=rings[r],j=(i+1)%count;
      this.face(Array.isArray(color)?color[r-1]:color,[a[i],a[j],b[j],b[i]]);
    }
    if(cap) {
      const bottom=rings[0].slice().reverse();
      this.face(Array.isArray(color)?color[0]:color,bottom,faces?.map(f=>f.map(i=>count-i-1).reverse()));
      this.face(Array.isArray(color)?color.at(-1):color,rings.at(-1),faces);
    }
  }
  // Cross sections: Z, half width, half height, corner cut, X, Y.
  armor(c,...sections) {
    this.loft(c,sections.map(([z,w,h,b,x=0,y=0])=>{
      const p=b?[[w,h-b],[w-b,h],[-w+b,h],[-w,h-b],[-w,-h+b],[-w+b,-h],[w-b,-h],[w,-h+b]]:
                [[w,h],[-w,h],[-w,-h],[w,-h]];
      return p.map(([u,v])=>vec(x+u,y+v,z));
    }));
  }
  block(c,x,y,z,w,h,d,b=0){
    this.armor(c,[z-d/2,w/2,h/2,b,x,y],[z+d/2,w/2,h/2,b,x,y]);
  }
  profile(c,x,y,n,...sections) {
    this.loft(c,sections.map(([z,r,h=r])=>Array.from({length:n},(_,i)=>{
      const a=(i+.5)*TAU/n;
      return vec(x+Math.cos(a)*r,y+Math.sin(a)*h,z);
    })));
  }
  plate(c,z,depth,points){
    const outline=points.map(([x,y])=>new T.Vector2(x,y));
    if(T.ShapeUtils.isClockWise(outline)) outline.reverse();
    const faces=T.ShapeUtils.triangulateShape(outline,[]);
    this.loft(c,[z-depth/2,z+depth/2].map(s=>outline.map(p=>vec(p.x,p.y,s))),true,faces);
  }
  arc(c,r,w,z,d,n=24,start=0,length=TAU){
    const loop=length===TAU, count=loop?n:n+1;
    const rows=[];
    for(const [radius,depth] of [[r+w/2,z-d/2],[r+w/2,z+d/2],[r-w/2,z+d/2],[r-w/2,z-d/2]]){
      rows.push(Array.from({length:count},(_,i)=>{
        const a=start+length*i/n;
        return vec(Math.cos(a)*radius,Math.sin(a)*radius,depth).applyMatrix4(this.m);
      }));
    }
    for(let k=0;k<4;k++) {
      const a=rows[k],b=rows[(k+1)%4];
      for(let i=0;i<n;i++) {
        const j=(i+1)%count;
        this.face(c,[a[i],a[j],b[j],b[i]]);
      }
    }
    if(!loop) {
      this.face(c,rows.map(row=>row[0]).reverse());
      this.face(c,rows.map(row=>row.at(-1)));
    }
  }
  finish(parent,name=''){
    const g=new T.Group();
    g.name=name;
    this.layers.forEach(({p,n,c,i},j)=>{
      if(!p.length) return;
      const geometry=new T.BufferGeometry();
      geometry.setAttribute('position',new T.Float32BufferAttribute(p,3));
      geometry.setAttribute('color',new T.Float32BufferAttribute(c,3));
      if(n.length) geometry.setAttribute('normal',new T.Float32BufferAttribute(n,3));
      geometry.setIndex(i);if(!n.length)geometry.computeVertexNormals();
      if(!j) projectUV(geometry,.85);
      geometry.computeBoundingSphere();
      g.add(new T.Mesh(geometry,j?light:paint));
    });
    parent.add(g);
    return g;
  }
}

let haloMap;
const flareMaterials=new Map();
function halo(parent,color,size,x=0,y=0,z=0,h=size) {
  if(!haloMap) {
    const dim=96, data=new Uint8Array(dim*dim*4);
    for(let v=0;v<dim;v++) for(let u=0;u<dim;u++){
      const r=Math.hypot(2*(u+.5)/dim-1,2*(v+.5)/dim-1);
      const falloff=Math.max(0,1-r);
      data.set([255,255,255,Math.round(255*falloff**2.7)],4*(v*dim+u));
    }
    haloMap=new T.DataTexture(data,dim,dim);
    haloMap.magFilter=haloMap.minFilter=T.LinearFilter;
    haloMap.needsUpdate=true;
  }
  if(!flareMaterials.has(color)) flareMaterials.set(color,new T.SpriteMaterial({
    map:haloMap, color, blending:T.AdditiveBlending, depthWrite:false, transparent:true
  }));
  const s=new T.Sprite(flareMaterials.get(color));
  s.position.set(x,y,z);
  s.scale.set(size,h,1);
  s.userData={w:size,h};
  parent.add(s);
  return s;
}
const prototypes=new Map();
function getModel(key,build) {
  if(!prototypes.has(key)){
    const g=new T.Group();
    g.userData.model=key;
    build(g);
    prototypes.set(key,g);
  }
  const obj=prototypes.get(key).clone();
  obj.userData.phase=Math.random()*TAU;
  return obj;
}

function stripes(b,x,y,z,w,h,count=4){
  b.block(gold,x,y,z,w,h,.012);
  const step=w/count;
  for(let i=0;i<count-1;i++){
    const left=x-w/2+(i+.15)*step;
    b.plate(dark,z+.008,.006,[[left,y-h/2],[left+step*.55,y-h/2],[left+step*1.2,y+h/2],[left+step*.65,y+h/2]]);
  }
}
function optical(b,x,y,z,r){
  b.profile([rubber,steel,nickel],x,y,12,[z-.19,r*1.11],[z-.07,r*1.11],[z-.04,r],[z,r]);
  b.profile(dark,x,y,12,[z-.01,.88*r],[z+.022,r*.88]);
  b.profile(red,x,y,12,[z+.02,.74*r],[z+.054,.65*r]);
  b.profile(hot,x,y,10,[z+.053,.31*r],[z+.062,.26*r]);
  for(let i=0;i<4;i++) b.frame(x,y,z,0,0,TAU*i/4,()=>b.block(steel,r*.98,0,0,r*.24,r*.25,.08));
}
function jet(b,x,y,z,r) {
  b.profile([steel,dark,steel],x,y,8,[z,r],[z+.08,r],[z+.13,r*.85],[z+.32,r*1.2]);
  b.profile(blue,x,y,8,[z-.016,r*.7],[z+.01,r*.7]);
}

function scout(g) {
  const b=new Batch();
  // Compact survey unit with a ceramic hood and two outboard turbines.
  b.armor([dark,steel,dark],[-.59,.22,.19,.08],[-.29,.39,.32,.13],[.26,.36,.27,.1],[.45,.24,.22,.09]);
  b.armor([steel,ice,nickel],[-.44,.18,.06,.04,0,.24],[-.14,.38,.115,.075,0,.29],
    [.34,.36,.08,.04,0,.26],[.52,.27,.045,.028,0,.23]);
  b.armor(orange,[.1,.068,.01,0,0,.383],[.39,.065,.013,0,0,.331],[.527,.05,.008,0,0,.276]);
  b.block(orange,0,-.286,.13,.47,.14,.55,.06);
  stripes(b,0,-.293,.41,.32,.064);
  b.mirror(()=>{
    b.plate(steel,-.08,.3,[[.25,.2],[.68,.13],[.81,-.05],[.49,-.2],[.26,-.12]]);
    b.frame(.62,-.015,-.08,0,0,-.34,()=>{
      b.armor([dark,orange,steel],[-.54,.1,.22,.05],[-.32,.167,.33,.08],[.21,.187,.28,.084],[.35,.153,.21,.06]);
      b.block(rubber,0,.01,.355,.23,.31,.04,.039);
      for(let j=0;j<3;j++) b.block(nickel,0,.025+j*.067,.39,.19,.023,.046);
      b.block(red,0,-.079,.385,.16,.045,.032);
      b.block(ice,0,.31,-.14,.16,.047,.28,.018);
      b.plate(dark,-.29,.15,[[-.1,-.23],[.08,-.2],[.15,-.57],[.02,-.51]]);
      b.plate(orange,-.204,.04,[[.002,-.43],[.12,-.42],[.15,-.57],[.02,-.51]]);
      b.frame(.182,.018,-.083,0,PI/2,0,()=>{
        b.block(steel,0,0,0,.354,.258,.045,.046);
        b.block(dark,0,0,.019,.292,.183,.048,.034);
        for(let j=0;j<3;j++) b.block(nickel,(j-1)*.069,0,.049,.027,.122,.028);
      });
      jet(b,0,.015,-.58,.14);
    });
    b.block(steel,.32,-.138,.36,.088,.071,.25,.017);
    b.block(red,.32,-.138,.497,.065,.038,.03);
  });
  optical(b,0,.007,.529,.235);
  b.finish(g);
  halo(g,0xff1308,1.34,0,0,.65);
  halo(g,0xff3210,1.84,0,0,.63,.14);
}

function heavy(g) {
  const b=new Batch();
  // Twin vertical lift banks flanking a narrow armored viewport.
  b.armor([dark,steel,dark],[-.78,.43,.42,.17],[-.49,.69,.59,.21],[.34,.65,.58,.14],[.67,.46,.43,.14]);
  b.armor([orange,orange,nickel],[-.53,.44,.145,.075,0,.5],[-.33,.59,.195,.068,0,.56],
    [.47,.58,.16,.07,0,.53],[.735,.44,.088,.043,0,.408]);
  b.block(dark,0,.08,.655,1.19,.47,.26,.125);
  b.block(nickel,0,.09,.782,1.07,.36,.057,.11);
  b.block(rubber,0,.09,.812,1.015,.299,.054,.088);
  b.block(red,0,.09,.843,.9,.106,.032,.046);
  b.block(hot,0,.09,.865,.32,.071,.02,.035);
  b.block(steel,0,-.303,.574,.68,.31,.24,.055);
  stripes(b,0,-.234,.703,.53,.104,6);
  for(let j=-2;j<=2;j++) b.block(dark,j*.098,-.37,.705,.055,.108,.037,.012);
  b.mirror(()=>{
    b.frame(.907,0,-.045,0,0,-.085,()=>{
      b.armor([steel,dark,orange],[-.73,.173,.396,.1],[-.45,.29,.61,.121],[.375,.29,.643,.12],[.614,.215,.538,.101]);
      b.block(steel,0,.55,.027,.42,.33,.83,.071);
      b.block(orange,0,.64,.035,.447,.215,.841,.066);
      b.block(dark,0,.27,.615,.376,.38,.078,.056);
      b.block(nickel,0,.27,.66,.315,.308,.06,.056);
      b.block(dark,0,.27,.696,.279,.264,.05,.056);
      for(let j=0;j<3;j++) b.block(j===0?red:steel,0,.19+j*.078,.723,.216,.038,.046,.014);
      b.block(ice,0,-.197,.635,.391,.482,.09,.063);
      b.profile([steel,dark],0,-.19,8,[.647,.21],[.795,.195],[.88,.164]);
      b.profile(rubber,0,-.19,8,[.874,.132],[.914,.132]);
      b.profile(amber,0,-.19,8,[.915,.079],[.92,.075]);
      b.block(steel,0,-.572,.013,.479,.184,.697,.064);
      b.frame(.29,0,-.053,0,PI/2,0,()=>{
        b.block(steel,0,0,0,.678,.921,.052,.091);
        b.block(dark,0,.031,.035,.596,.727,.049,.073);
        for(let j=0;j<4;j++) b.block(nickel,0,.026+.087*j,.068,.422,.032,.046,.012);
        stripes(b,0,-.184,.07,.481,.088,5);
      });
      jet(b,0,.238,-.79,.21);
      jet(b,0,-.235,-.79,.21);
    });
    b.frame(.52,-.49,.128,-.14,0,.175,()=>{
      b.block(dark,0,0,0,.245,.472,.783,.075);
      b.block(orange,0,-.19,.032,.267,.218,.684,.05);
      b.block(red,0,-.126,.401,.094,.034,.079);
    });
    b.block(steel,.276,.754,.063,.122,.097,.662,.04);
    b.block(nickel,.286,.676,.498,.1,.055,.136,.019);
  });
  b.finish(g);
  halo(g,0xff0401,2.28,0,.09,.929,.92);
  halo(g,0xff2610,3.4,0,.09,.924,.17);
}

function elite(g){
  const b=new Batch();
  b.armor([dark,indigo,dark],[-.791,.12,.137,.041],[-.275,.364,.397,.2],[.27,.316,.33,.161],[.604,.176,.203,.071]);
  b.plate(crimson,.22,.5,[[0,-.503],[.2,-.196],[.19,.227],[0,.514],[-.19,.227],[-.2,-.196]]);
  jet(b,0,0,-.82,.143);
  for(const sign of both) {
    b.frame(0,0,0,0,0,sign===1?0:PI,()=>{
      b.mirror(()=>{
        b.plate(steel,-.048,.302,[[.166,.031],[.395,.05],[.673,.271],[.562,.461],[.252,.265]]);
        b.frame(.505,.283,.034,0,.04,-.684,()=>{
          b.block(dark,0,0,0,.251,.341,.676,.078);
          b.block(nickel,0,0,.338,.21,.292,.091,.076);
          b.block(rubber,0,0,.387,.175,.236,.045,.061);
          b.block(red,0,0,.421,.056,.161,.029,.022);
          jet(b,0,0,-.443,.115);
        });
        b.armor([indigo,ice,steel],[-.347,.116,.184,.046,.517,.456],[-.074,.119,.237,.065,.632,.589],
          [.354,.075,.184,.051,.771,.741],[.617,.032,.068,.018,.803,.805]);
        b.plate(dark,-.199,.09,[[.311,.412],[.528,.747],[.393,.77],[.2,.49]]);
        b.plate(crimson,-.078,.062,[[.398,.728],[.491,.799],[.301,.974],[.298,.91]]);
        b.armor([crimson,red],[.335,.041,.14,.021,.76,.743],[.606,.041,.093,.028,.816,.82],[.694,.019,.029,.012,.824,.864]);
      });
      b.plate(ice,.492,.05,[[0,.262],[-.094,.312],[0,.474],[.094,.312]]);
    });
  }
  optical(b,0,0,.652,.231);
  b.finish(g);
  halo(g,0xff0019,1.55,0,0,.799);
  halo(g,0xff2649,2.23,0,0,.793,.108);
}
function fit(g,r) {
  let max2=0;
  const v=vec(0,0,0);
  g.updateMatrixWorld();
  g.traverse(child=>{
    if(!child.isMesh) return;
    const p=child.geometry.attributes.position;
    for(let i=0;i<p.count;i++) max2=Math.max(max2,v.fromBufferAttribute(p,i).applyMatrix4(child.matrixWorld).lengthSq());
  });
  const ratio=r/Math.sqrt(max2);
  for(const child of g.children){
    child.position.multiplyScalar(ratio);
    child.scale.multiplyScalar(ratio);
    if(child.isSprite) {
      child.userData.w*=ratio;
      child.userData.h*=ratio;
    }
  }
}

export function makeDrone(type=0) {
  const i=(type===1||type===2)?type:0;
  return getModel('drone'+i,g=>{
    [scout,heavy,elite][i](g);
    fit(g,[1.05,1.42,1.2][i]);
  });
}

// Double-sided pickup silhouettes remain recognizable during rotation.
function pickup(g,kind){
  const b=new Batch();
  const tint={key:0xffa200,shield:0x11ff7a,missile:0xba7aff,power:0x00c7ff}[kind] ?? 0x00c7ff;
  const rim=lamp(tint,2.6);
  const face=lamp(tint,.7);
  const glyph=lamp(new T.Color(tint).lerp(new T.Color(0xffffff),.65),2.7);
  if(kind==='key') {
    b.block(rim,0,0,0,1.16,.806,.136,.092);
    b.block(dark,0,0,0,1.076,.717,.164,.072);
    b.block(face,0,-.063,0,1.017,.555,.176,.047);
    b.block(rim,-.278,.281,0,.456,.052,.186);
    b.block(rim,.412,.281,0,.172,.052,.186);
    b.frame(-.223,-.046,0,0,0,0,()=>{
      for(const side of both) b.arc(glyph,.143,.086,side*.098,.017,10);
    });
    b.block(glyph,.167,-.046,0,.491,.088,.193);
    b.block(glyph,.239,-.128,0,.071,.129,.193);
    b.block(glyph,.375,-.132,0,.072,.154,.193);
  } else if(kind==='shield') {
    const outline=[[0,-.637],[.348,-.412],[.497,-.101],[.497,.427],[0,.592],[-.497,.427],[-.497,-.101],[-.348,-.412]];
    b.plate(rim,0,.164,outline);
    b.plate(dark,0,.18,outline.map(([x,y])=>[x*.845,y*.845]));
    b.plate(face,0,.194,outline.map(([x,y])=>[x*.738,y*.738]));
    b.block(glyph,0,.005,0,.158,.549,.207);
    b.block(glyph,0,.005,0,.51,.153,.209);
  } else if(kind==='missile') {
    b.frame(0,0,0,0,0,-.53,()=>{
      b.plate(rim,0,.156,[[0,.662],[.15,.451],[.162,-.087],[.336,-.263],[.336,-.458],[.162,-.379],[-.162,-.379],[-.336,-.458],[-.336,-.263],[-.162,-.087],[-.15,.451]]);
      b.block(dark,0,.087,0,.198,.569,.185,.05);
      b.block(glyph,0,.146,0,.088,.346,.195,.035);
      b.block(glyph,0,-.327,0,.288,.086,.191);
      b.plate(glyph,0,.142,[[0,-.684],[.116,-.451],[-.116,-.451]]);
    });
  } else {
    const shape=[[.026,.613],[-.422,-.052],[-.122,-.052],[-.212,-.603],[.422,.13],[.116,.13],[.271,.613]];
    b.plate(rim,0,.122,shape);
    b.plate(glyph,0,.16,shape.map(([x,y])=>[x*.76,y*.752]));
  }
  for(let j=0;j<4;j++) b.arc(rim,.716,.029,0,.047,5,PI*.12+j*PI/2,.8);
  const m=b.finish(g,'pickup');
  halo(g,tint,2.75,0,0,0);
  m.rotation.z=kind==='key' ? .155 : 0;
  fit(g,.76);
}
export function guardian(){
 return getModel('guardian',g=>{
  heavy(g)
  const b=new Batch()
  for(let j=0;j<6;j++)b.frame(0,0,0,0,0,j*PI/3,()=>{
   b.block(steel,0,1.66,0,.38,1.1,.35,.08)
   b.block(crimson,0,2.14,0,.89,.54,.57,.13)
   b.block(hot,0,2.14,.32,.61,.11,.13)
   b.arc(amber,1.88,.08,.39,.06,8,1.16,.82)
   b.arc(nickel,2.42,.18,.09,.22,8,1.22,.70)
  })
  b.finish(g,'sweep');fit(g,2.56)
 })
}
export function makePickup(kind) {
 if(kind==='pod'||kind==='relay')return getModel(kind,g=>{
  const b=new Batch(),pod=kind==='pod',glow=pod?mint:amber
  if(pod){
   b.block(steel,0,0,0,1.25,2.6,1.04,.33)
   b.block(ice,0,0,0,1.35,2.45,1.1,.28)
   b.block(dark,0,.37,0,1.16,1.32,1.19,.18)
   b.block(0x116666,0,.40,0,.95,1.07,1.22,.17)
   for(const i of both){
    b.block(orange,0,i,0,1.34,.31,1.17,.1)
    b.block(mint,i*.63,0,0,.079,1.5,1.24)
   }
   b.block(mint,0,.42,0,.51,.14,1.27)
   b.block(mint,0,.42,0,.14,.51,1.27)
  }else{
   b.profile(steel,0,0,8,[-.52,.4],[0,.92],[.52,.4])
   b.profile(glow,0,0,8,[-.66,.24],[.66,.24])
   for(let j=0;j<3;j++){
    b.arc(nickel,1.15,.29,0,.42,12,j*TAU/3,1.65)
    b.arc(glow,1.15,.12,0,.45,12,j*TAU/3,1.60)
   }
  }
  b.finish(g,'pickup');halo(g,pod?0x2effc9:0xffa133,4.8);fit(g,1.29)
 })
  return getModel('pickup-'+kind,g=>pickup(g,kind));
}

export function makeGate(){
  return getModel('gate',g=>{
    const b=new Batch();
    b.arc(steel,2.993,.466,0,.423,48);
    b.arc(dark,2.941,.465,0,.668,48);
    b.arc(green,2.72,.09,0,.715,48);
    b.arc(mint,2.648,.05,0,.403,48);
    for(let i=0;i<16;i++){
      const a=i*TAU/16;
      b.arc(i%4===0?orange:nickel,3.115,.328,0,.722,3,a+.02,TAU/16-.04);
      b.arc(green,2.889,.142,0,.745,3,a+.033,TAU/16-.066);
      b.frame(0,0,0,0,0,a,()=>{
        b.block(steel,3.056,0,0,.496,.24,.834,.045);
        b.block(mint,2.948,0,0,.204,.105,.852,.018);
      });
    }
    b.finish(g);
    const sweep=new Batch();
    for(let i=0;i<6;i++){
      const a=i*TAU/6;
      sweep.arc(green,2.478,.035,0,.076,6,a,.758);
      sweep.frame(0,0,0,0,0,a,()=>{
        sweep.plate(mint,0,.055,[[2.38,-.242],[2.174,0],[2.38,.242],[2.38,.379],[2.021,0],[2.38,-.379]]);
      });
    }
    sweep.finish(g,'sweep');
    const wave=new Batch();
    wave.arc(green,2.464,.029,0,.03,40);
    wave.finish(g,'wave');
    for(let i=0;i<6;i++) {
      const a=TAU*i/6;
      halo(g,0x09e678,3.36,2.544*Math.cos(a),2.544*Math.sin(a),0);
    }
    fit(g,3.3);
  });
}

function makeDrum(g){
  const b=new Batch();
  // Opposed induction heads and the main bus bars bridging both drums.
  for(const sign of both){
    b.frame(0,0,0,sign*PI/2,0,0,()=>{
      b.profile([rubber,steel,dark,steel,orange],0,0,16,
        [1.041,.421],[1.197,.659],[1.444,.759],[1.954,1.185],[2.161,1.296],[2.481,1.202]);
      b.profile(white,0,0,16,[.971,.381],[1.049,.422]);
      b.arc(amber,.762,.115,1.383,.158,20);
      b.arc(steel,1.093,.688,1.691,.239,24);
      b.arc(blue,1.379,.053,1.824,.046,24);
      b.arc(dark,1.411,.224,1.775,.186,24);
      b.arc(blue,1.53,.037,1.78,.091,24);
      b.arc(dark,1.497,.813,2.307,.419,24);
      b.arc(nickel,1.931,.055,2.405,.111,24);
      b.arc(blue,1.839,.066,2.53,.037,24);
      b.arc(steel,.974,.312,2.531,.325,24);
      b.arc(amber,.772,.066,2.541,.344,24);
      b.profile(dark,0,0,16,[2.466,.729],[2.624,.668]);
      b.arc(blue,.531,.066,2.646,.074,16);
      for(let i=0;i<12;i++){
        const a=i*TAU/12;
        b.arc(i%3===0?ice:orange,1.697,.437,2.063,.331,3,a+.04,.444);
        b.frame(0,0,0,0,0,a,()=>{
          b.block(steel,1.541,0,2.285,.679,.121,.681,.036);
          b.block(blue,1.681,0,2.634,.246,.051,.033);
          b.block(orange,.873,0,1.533,.316,.191,.396,.046);
        });
      }
    });
  }
  for(let i=0;i<3;i++){
    const a=i*TAU/3+.2094;
    b.frame(0,0,0,0,a,0,()=>{
      b.block(dark,0,0,2.137,.206,4.368,.224,.069);
      b.block(blue,0,0,2.254,.086,3.711,.051);
      b.block(blue,0,0,2.014,.086,3.711,.051);
      for(const side of both){
        b.block(steel,0,side*1.752,2.137,.362,.792,.366,.065);
        b.block(orange,0,side*1.946,2.153,.399,.511,.427,.084);
        b.block(dark,0,side*2.162,1.903,.431,.231,.623,.063);
        b.block(white,0,side*2.178,2.247,.232,.091,.081);
        b.block(steel,0,side*.939,2.122,.319,.174,.361,.049);
      }
    });
  }
  b.finish(g);
}
function turbine(g,name,r,tint,n){
  const b=new Batch();
  const step=TAU/n;
  b.arc(dark,r,.102,0,.165,40);
  b.arc(tint,r-.08,.066,0,.104,40);
  for(let j=0;j<n;j++){
    const a=j*step;
    b.arc(j%2?nickel:orange,r+.026,.114,0,.287,4,a+.048,step-.096);
    b.arc(tint,r+.099,.035,0,.119,4,a+.084,step-.168);
    b.frame(0,0,0,0,0,a,()=>{
      b.block(steel,r+.039,0,0,.251,.141,.352,.044);
      b.block(tint,r+.039,0,0,.139,.058,.366,.021);
    });
  }
  b.finish(g,name);
}
export function makeCore() {
  return getModel('core',g=>{
    makeDrum(g);
    turbine(g,'outer',1.841,blue,12);
    turbine(g,'inner',1.381,amber,9);
    const b=new Batch();
    b.frame(0,0,0,PI/2,0,0,()=>{
      b.profile([amber,white,white,white,amber],0,0,14,
        [-.732,.203],[-.489,.574],[-.21,.702],[.21,.702],[.489,.574],[.732,.203]);
      b.profile(white,0,0,12,[-1.007,.178],[1.007,.178]);
      for(let i=0;i<9;i++){
        const a=i*TAU/9;
        b.profile(amber,.282*Math.cos(a),.282*Math.sin(a),5,[-1.003,.03],[1.003,.03]);
        b.arc(amber,.819,.051,0,.097,5,a,.495);
      }
    });
    b.finish(g,'plasma');
    // A photosphere, separate from the geometric core, gives softer edges
    // without a postprocessing target, even on low-power GPU profiles.
    halo(g,0xff5705,5.841);
    halo(g,0xffaf29,6.652,0,0,0,.477);
    for(const sign of both) halo(g,0xff821a,2.293,0,sign*.857,0);
    fit(g,3.25);
  });
}

// Animations affect only local parts. The scene owns orientation, flight,
// pickup collection, damage and destruction.
export function animateModel(group,time) {
  const key=group.userData.model;
  if(!key) return;
  const t=time+group.userData.phase;
  const pulse=1+.048*Math.sin(3.8*t)+.029*Math.cos(13*t);
  for(const p of group.children){
    if(p.isSprite){
      const size=key==='core'?pulse+.054*Math.cos(27*t):pulse;
      p.scale.set(p.userData.w*size,p.userData.h*size,1);
    } else if(p.name==='pickup') {
      p.rotation.y=t*1.431;
      p.rotation.x=.29*Math.sin(t*1.467);
    } else if(p.name==='outer'){
      p.rotation.set(PI/2+.452*Math.sin(t*1.43),.331*Math.sin(t),t*.762);
    } else if(p.name==='inner'){
      p.rotation.set(PI/2+.786*Math.cos(t*1.64),.621*Math.cos(t),-t*1.544);
    } else if(p.name==='plasma'){
      p.rotation.y=2.91*t;
      p.scale.set(pulse,1,pulse);
    } else if(p.name==='sweep') {
      p.rotation.z=t*.389;
    } else if(p.name==='wave'){
      const ratio=.5-.5*Math.cos(t*3.19);
      p.scale.setScalar(.83+.17*ratio);
      p.position.z=.327*Math.cos(PI*ratio);
    }
  }
}
