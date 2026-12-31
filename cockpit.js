import {projectUV} from './surfaces.js'
// Camera-local geometry. The airframe is mirrored after vertex colours and bevels
// have been baked so the two sides share one material pass for each finish.
import * as T from './lib/three.webgpu.min.js'
import { mergeGeometries } from './lib/BufferGeometryUtils.js'

const iron=0x384653, rubber=0x151e29, gap=0x0a131e, alloy=0x8193a4,
  shell=0xe1e3dd, orange=0xff521f, silver=0xc8d8df, cyan=0x59eaff, gold=0xff9534
const X=1.696, Y=-1.20
const P=(x,y,d)=>new T.Vector3(x,y,-d)
const clamp=T.MathUtils.clamp

function buildFrame() {
  const parts=[[],[],[]]  // cabin metal, status lamps, pulsed plasma
  function finish(shape,color,pass=0) {
    const g=shape.index?shape.toNonIndexed():shape
    g.deleteAttribute('uv')
    const n=g.attributes.position.count, colors=new Float32Array(n*3)
    const rgb=new T.Color(color)
    if(!g.attributes.normal) g.computeVertexNormals()
    for(let i=0;i<n;i++) {
      // Painted contact darkening and a weak cool bounce along upward facets.
      const light = pass ? 1 : .79+.21*g.attributes.normal.getY(i)
      colors[3*i]=rgb.r*light
      colors[3*i+1]=rgb.g*light
      colors[3*i+2]=rgb.b*light
    }
    g.setAttribute('color',new T.BufferAttribute(colors,3))
    parts[pass].push(g)
  }
  // Polygonal cross-sections in the cockpit XY plane, ordered near to far.
  function plate(color,profiles,pass=0) {
    const corners=profiles.map(([x,y,z,w,h,b])=>{
      const q=Math.min(b,w,h)
      return [[w-q,h],[-w+q,h],[-w,h-q],[-w,-h+q],[-w+q,-h],[w-q,-h],[w,-h+q],[w,h-q]]
        .map(([dx,dy])=>[x+dx,y+dy,-z])
    })
    const vertices=[]
    for(let j=1;j<corners.length;j++) {
      const a=corners[j-1], b=corners[j]
      for(let i=0;i<8;i++){
        const k=(i+1)%8
        vertices.push(...a[i],...b[i],...b[k], ...a[i],...b[k],...a[k])
      }
    }
    const a=corners[0],b=corners[corners.length-1]
    for(let i=1;i<7;i++) vertices.push(...a[0],...a[i],...a[i+1],...b[0],...b[i+1],...b[i])
    const geom=new T.BufferGeometry()
    geom.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
    finish(geom,color,pass)
  }
  function slab(col,x,y,d0,d1,w,h,b=.01,pass=0) {
    plate(col,[[x,y,d0,w,h,b],[x,y,d1,w,h,b]],pass)
  }
  function shaft(color,a,b,r,pass=0,sides=8,r2=r) {
    const v=b.clone().sub(a)
    const rot=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),v.clone().normalize())
    const g=new T.CylinderGeometry(r2,r,v.length(),sides).applyQuaternion(rot)
    g.translate((a.x+b.x)*.5,(a.y+b.y)*.5,(a.z+b.z)*.5)
    finish(g,color,pass)
  }
  function bolt(x,y,z,r=.013) {
    shaft(gap,P(x,y-.004,z),P(x,y+.002,z),r,0,8)
    shaft(alloy,P(x,y+.002,z),P(x,y+.005,z),r*.69,0,6)
  }
  // Concentric floating field rings and the recessed emitter.
  const ring=(c,a,b,r,p=0,r2=r)=>shaft(c,P(X,Y,a),P(X,Y,b),r,p,12,r2)
  ring(rubber,1.56,2,.128)
  ring(silver,1.985,2,.122,0,.105)
  ring(cyan,1.945,1.986,.135,2)
  ring(iron,1.914,1.956,.148)
  ring(alloy,1.905,1.921,.152)
  ring(gap,1.76,1.905,.146)
  for(let j=0;j<3;j++) {
    const z=1.88-j*.047
    ring(cyan,z-.015,z,.150,2)
    ring(iron,z,z+.021,.162)
  }
  ring(alloy,1.732,1.784,.188,0,.163)
  ring(orange,1.69,1.733,.195)
  ring(gap,1.639,1.69,.197)
  // Main ceramic cowling over a dark frame. Panels stop short of one another
  // so the channels hold their silhouette during oblique motion.
  plate(rubber,[[X,Y,1.02,.286,.28,.11],[X,Y,1.6,.227,.217,.079],[X,Y,1.71,.197,.19,.073]])
  plate(shell,[[X,Y,1.289,.3,.26,.113],[X,Y,1.58,.25,.233,.091],[X,Y,1.669,.211,.207,.071]])
  plate(orange,[[X,Y,1.365,.292,.258,.112],[X,Y,1.422,.282,.253,.111]])
  slab(gap,X,Y,1.264,1.299,.295,.255,.112)
  plate(iron,[[X,Y,1.025,.37,.322,.097],[X,Y,1.237,.322,.282,.099],[X,Y,1.274,.29,.257,.109]])
  plate(alloy,[[X,Y,1.17,.354,.302,.11],[X,Y,1.182,.352,.300,.109]])
  // Raised spine and the two titanium rails around the luminous channel.
  plate(iron,[[X,Y+.26,1.11,.132,.064,.03],[X,Y+.233,1.508,.109,.05,.028],[X,Y+.206,1.644,.092,.036,.022]])
  plate(gap,[[X,Y+.319,1.174,.082,.01,.006],[X,Y+.244,1.622,.06,.007,.004]])
  for(const s of [-1,1]){
    shaft(silver,P(X+s*.092,Y+.317,1.17),P(X+s*.072,Y+.246,1.623),.013)
    shaft(cyan,P(X+s*.026,Y+.333,1.179),P(X+s*.017,Y+.252,1.61),.012,2)
    for(const z of [1.342,1.536]) bolt(X+s*.141,Y+.26-(z-1.289)*.094,z,.012)
  }
  for(let i=0;i<5;i++) {
    const z=1.227+i*.052
    slab(iron,X,Y+.331-(z-1.175)*.18,z,z+.019,.081,.013,.009)
  }
  // Inboard heat exchanger, exposed cable and inset slats.
  plate(iron,[[X-.303,Y+.015,1.18,.047,.119,.028],[X-.249,Y+.015,1.496,.039,.103,.027],[X-.221,Y+.013,1.595,.034,.084,.019]])
  for(let i=0;i<7;i++) {
    const d=1.247+i*.04
    slab(gap,X-.343+(d-1.18)*.18,Y+.024,d,d+.023,.011,.076,.007)
  }
  shaft(alloy,P(X-.362,Y+.076,1.105),P(X-.269,Y+.066,1.621),.022)
  shaft(rubber,P(X-.396,Y-.073,1.071),P(X-.288,Y-.05,1.572),.035)
  for(let i=0;i<3;i++) {
    const d=1.205+i*.124
    shaft(orange,P(X-.396+(d-1.071)*.215,Y-.073+(d-1.071)*.046,d),
      P(X-.39+(d-1.071)*.215,Y-.072+(d-1.071)*.046,d+.026),.039)
  }

  // Window frame. Cross sections flare into the lower corners and dip away
  // below the sightline, leaving the middle and upper panes open.
  const rail=[[1.194,-.405,.657],[.965,-.505,.634],[.815,-.546,.607],
    [.539,-.58,.574],[.282,-.636,.564],[.105,-.659,.562],[0,-.663,.562]]
  // Each frame piece sweeps from the edge to centre with a constant breadth
  // in screen space and different depths. Extrude along X by rotating a loft.
  function sill(col,centers,sizeY,sizeZ,pass=0) {
    const sections=centers.map(([x,y,d])=>[-d,y,x,sizeZ,sizeY,Math.min(sizeY,sizeZ)*.43]).reverse()
    plate(col,sections,pass)
    parts[pass].at(-1).rotateY(-Math.PI/2)
  }
  sill(rubber,rail,.076,.041)
  sill(iron,rail.map(([x,y,z])=>[x,y+.015,z-.035]),.047,.027)
  sill(iron,rail.map(([x,y,z])=>[x,y+.065,z]),.015,.025)
  sill(alloy,rail.map(([x,y,z])=>[x,y+.068,z-.019]),.006,.008)
  sill(gap,rail.map(([x,y,z])=>[x,y+.074,z+.03]),.012,.008)
  sill(gap,rail.slice(0,3).map(([x,y,z])=>[x,y+.082,z+.001]),.006,.014)
  sill(cyan,rail.slice(0,3).map(([x,y,z])=>[x,y+.087,z+.002]),.002,.004,1)
  for (let i=0;i<3;i++) {
    const x=.886+i*.044,y=-.526+i*.012,z=.619+i*.008
    sill(alloy,[[x+.012,y+.068,z+.004],[x,y+.063,z]],.025,.033)
  }
  sill(orange,rail.slice(2,4).map(([x,y,z])=>[x,y+.047,z-.052]),.005,.003)
  // Side braces with inset indicator windows.
  sill(iron,[[1.203,-.388,.717],[1.046,-.465,.686],[.963,-.507,.648]],.051,.039)
  sill(orange,[[1.146,-.415,.706],[1.078,-.454,.691]],.056,.042)
  sill(gap,[[1.025,-.439,.625],[.964,-.5,.598]],.019,.021)
  for(let j=0;j<3;j++){
    const x=1.008-j*.017,y=-.45-j*.017,d=.599-j*.007
    shaft(gold,P(x,y,d),P(x-.009,y-.009,d-.004),.004,1,6)
  }
  // Segmented instrument housing, with machined trim and fasteners.
  plate(rubber,[[.599,-.526,.39,.203,.144,.051],[.631,-.532,.511,.236,.142,.059],
    [.693,-.562,.559,.182,.112,.042]])
  plate(iron,[[.637,-.489,.471,.194,.105,.037],[.648,-.507,.508,.193,.102,.033],
    [.671,-.542,.543,.171,.1,.03]])
  slab(iron,.627,-.419,.429,.498,.121,.034,.015)
  slab(gap,.627,-.397,.448,.5,.105,.015,.01)
  for(let i=0;i<9;i++) {
    const x=.527+.023*i
    slab(gap,x,-.392,.426,.451,.006,.011,.004)
  }
  sill(iron,[[.761,-.391,.419],[.488,-.391,.419],[.420,-.430,.428]],.011,.013)
  sill(alloy,[[.69,-.391,.418],[.484,-.391,.418],[.418,-.427,.423]],.002,.014)
  sill(gap,[[.697,-.4,.402],[.509,-.4,.402],[.432,-.439,.409]],.012,.008)
  for(let i=0;i<4;i++) {
    const z=.405+i*.006
    slab(iron,.581,-.406,z,z+.003,.116,.002,.001)
  }
  for(let i=0;i<8;i++){
    const x=.54+.024*i
    slab(i<6?cyan:gold,x,-.38,.471,.487,.007,.003,.002,1)
  }
  for(let i=0;i<2;i++) bolt(.493+.251*i,-.392,.484,.012)
  sill(iron,[[.526,-.448,.429],[.319,-.467,.439],[.202,-.464,.455],[0,-.483,.465]],.026,.034)
  sill(alloy,[[.454,-.425,.436],[.318,-.442,.447],[.204,-.442,.463],[0,-.46,.472]],.005,.007)

  return parts.map(set=>{
    const side=mergeGeometries(set)
    const opposite=side.clone().scale(-1,1,1)
    for(const attr of Object.values(opposite.attributes)) {
      const a=attr.array
      for(let v=0;v<a.length;v+=9) {
        for(let k=0;k<3;k++) {
          const n=a[v+k]; a[v+k]=a[v+k+6]; a[v+k+6]=n
        }
      }
    }
    return mergeGeometries([side,opposite])
  })
}

export function makeCockpit(camera) {
  const group=new T.Group()
  group.name='Cockpit'
  camera.add(group)
  const metal=new T.MeshPhongMaterial({vertexColors:true,specular:0x30353a,shininess:32,emissive:0x060b14,fog:false})
  const leds=new T.MeshBasicMaterial({vertexColors:true,fog:false,toneMapped:false})
  const pulse=leds.clone()
  const geometry=buildFrame()
  projectUV(geometry[0],1.25)
  function finish({maps,normals}){
    metal.map=maps.pilot
    metal.normalMap=normals.pilot||null
    metal.normalScale.setScalar(.48)
    metal.color.setScalar(1.55)
    metal.needsUpdate=true
  }
  const original=geometry.map(g=>g.attributes.position.array.slice())
  const materials=[metal,leds,pulse]
  for(let i=0;i<3;i++) {
    const mesh=new T.Mesh(geometry[i],materials[i])
    mesh.frustumCulled=false
    mesh.renderOrder=9+i
    group.add(mesh)
  }
  let aspect=0,roll=0,recoil=0
  function update(time=0,dt=0,thrust=0,bank=0,flash=0) {
    if(aspect!==camera.aspect){
      aspect=camera.aspect
      // Preserve the launch points while slimming the pods on tall displays.
      const width=clamp(Math.sqrt(1.6/aspect),.80,1.38)
      const height=clamp(Math.sqrt(aspect/1.6),.58,1.12)
      geometry.forEach((g,i)=>{
        const p=g.attributes.position, src=original[i]
        for(let j=0;j<src.length;j+=3) {
          if(src[j+2]>-1) continue
          const anchor=X*Math.sign(src[j])
          p.array[j]=anchor+(src[j]-anchor)*width
          p.array[j+1]=Y+(src[j+1]-Y)*height
        }
        p.needsUpdate=true
      })
    }
    const tangent=Math.tan(camera.fov*Math.PI/360)/(camera.zoom||1)
    roll+=(clamp(bank,-1,1)-roll)*(1-Math.exp(-dt*8))
    recoil=Math.max(flash,recoil*Math.exp(-dt*19))
    group.scale.set(.20*tangent*aspect/1.6,.20*tangent,.20)
    group.rotation.z=-roll*.008
    group.position.y=tangent*(.0006*Math.sin(time*1.72)+thrust*.00027*Math.sin(time*37)-recoil*.0011)
    group.position.z=recoil*.0026
    pulse.color.setScalar(1.05+.08*Math.sin(time*3.7)+flash*6)
    metal.emissive.setRGB(.002+flash*.026,.004+flash*.098,.007+flash*.165)
  }
  update(0,0,0,0,0)
  return {group,update,finish,release:()=>metal.dispose()}
}
