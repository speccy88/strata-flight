import * as T from './lib/three.webgpu.min.js';

// A set of repeatable surface finishes generated at level initialization.
// All shading here is local to the material (bevels, recesses and contact shadows).
const S = 512, MASK = S - 1;
function canvas() {
  const c = document.createElement('canvas');
  c.width = c.height = S;
  return c.getContext('2d', { alpha: false });
}

// Periodic value noise. Reuse interpolation weights across every scanline.
function field(random, nx, ny) {
  const lattice = new Float32Array(nx * ny);
  for (let i = 0; i < lattice.length; i++) lattice[i] = random() * 2 - 1;
  const out = new Float32Array(S * S);
  const k = new Uint16Array(S), u = new Float32Array(S);
  for (let x = 0; x < S; x++) {
    const p = x * nx / S;
    k[x] = p;
    const d = p - k[x];
    u[x] = d * d * (3 - 2 * d);
  }
  for (let y = 0; y < S; y++) {
    const p = y * ny / S, a = Math.floor(p), b = (a + 1) % ny;
    const d = p - a, v = d * d * (3 - 2 * d);
    for (let x = 0; x < S; x++) {
      const l = k[x], r = (l + 1) % nx;
      const top = lattice[a * nx + l] * (1 - u[x]) + lattice[a * nx + r] * u[x];
      const bot = lattice[b * nx + l] * (1 - u[x]) + lattice[b * nx + r] * u[x];
      out[y * S + x] = top + (bot - top) * v;
    }
  }
  return out;
}

// Fine brushed grain, oxidation, and areas where paint has worn through.
function patina(random) {
  const c = canvas(), pixels = c.createImageData(S, S);
  const stain = field(random, 8, 8), mottling = field(random, 34, 34);
  const grain = field(random, 22, 256), dust = field(random, 128, 128);
  for (let i = 0; i < S*S; i++) {
    const corrosion = Math.max(0, 0.72 * mottling[i] + stain[i] + 0.5 * dust[i] - 0.82);
    const oxide = corrosion * corrosion * 115;
    const v = 127 + 13 * stain[i] + 11 * mottling[i] + 10 * dust[i] +
      8 * grain[i] + 39 * (random() - .5) - oxide;
    pixels.data[4*i] = v + oxide * .5;
    pixels.data[4*i + 1] = v + oxide * .18;
    pixels.data[4*i + 2] = v;
    pixels.data[4*i + 3] = 255;
  }
  c.putImageData(pixels, 0, 0);
  // Batch the scratches and pitting. Their angles and placement are nonuniform.
  for (let i = 0; i < 4; ++i) {
    c.strokeStyle = ['#edf5ff59', '#1122317a', '#ffffff83', '#05091188'][i];
    c.lineWidth = i < 2 ? 0.75 : 1.1;
    c.beginPath();
    for (let j = 0; j < (i < 2 ? 240 : 720); j++) {
      const x = random() * S, y = random() * S;
      const len = i < 2 ? random() ** 3 * 46 + 2 : random() ** 3 * 5 + 0.5;
      const slope = random() * 2 - 1;
      c.moveTo(x, y);
      c.lineTo(x + len, y + len * slope);
    }
    c.stroke();
  }
  return c.canvas;
}

// A domain-warped ridge field gives the exposed rock irregular faults and ledges.
// The wrapped central derivatives bake a directional light into each small facet.
function basalt(c, random) {
  const warp = field(random, 6, 8), grain = field(random, 23, 14);
  const surface = new Float32Array(S*S), cracks = new Float32Array(S*S);
  for (let o = 0; o < 6; o++) {
    const f = field(random, 6 << o, 4 << o), amplitude = 1 / (1 << o);
    for (let y = 0; y < S; ++y) {
      for (let x = 0; x < S; ++x) {
        const p = y * S + x;
        const dx = x + 18*warp[p] + 3*grain[p] + y;
        const dy = y - 13*warp[p] + 4*grain[p];
        const h = Math.abs(f[(Math.floor(dy) & MASK) * S + (Math.floor(dx) & MASK)]);
        surface[p] += amplitude * h;
        if (o < 3) cracks[p] += (amplitude * Math.max(0, 1 - h * 16));
      }
    }
  }
  const im = c.createImageData(S, S), d = im.data;
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const i = y * S + x;
      const nx = (surface[y*S + ((x+1)&MASK)] - surface[y*S + ((x-1)&MASK)]) * 11;
      const ny = (surface[((y+1)&MASK)*S+x] - surface[((y-1)&MASK)*S+x]) * 11;
      const light = (nx * .38 + ny * .76 + .53) / Math.sqrt(1 + nx*nx + ny*ny);
      const lum = 29 + 45 * light + 25 * surface[i] - 33 * cracks[i] + (random() - .5) * 21;
      const ore = Math.max(0, grain[i]*.73 - warp[i] - .39);
      d[4*i] = lum * .92 + ore * 28;
      d[4*i+1] = lum + ore * 9;
      d[4*i+2] = lum * 1.10 - ore * 5;
      d[4*i+3] = 255;
    }
  }
  c.putImageData(im, 0, 0);
}

export function createSurfaces() {
  let seed = 0x540b41fe;
  const random = () => {
    seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5;
    return (seed >>> 0) / 4294967296;
  };
  const wear = patina(random);
  let c;
  function rect(x,y,w,h,fill) { c.fillStyle = fill; c.fillRect(x,y,w,h); }
  function gradient(x,y,w,h,colors) {
    const g = c.createLinearGradient(x,y,x+w,y+h);
    colors.forEach((s,i) => g.addColorStop(i/(colors.length-1),s));
    return g;
  }
  const vgrad = (y,h,...colors) => gradient(0,y,0,h,colors);
  const hgrad = (x,w,...colors) => gradient(x,0,w,0,colors);
  function shape(points,fill,stroke,weight=1) {
    c.beginPath();
    c.moveTo(points[0],points[1]);
    for (let i=2; i<points.length; i+=2) c.lineTo(points[i],points[i+1]);
    c.closePath();
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = weight; c.stroke(); }
  }
  function chamfer(x,y,w,h,r) {
    return [x+r,y, x+w-r,y, x+w,y+r, x+w,y+h-r, x+w-r,y+h, x+r,y+h, x,y+h-r, x,y+r];
  }
  // Lit top and left chamfers, recessed black gasket and hard-edged contact shadow.
  function plate(pts,paint,b=3) {
    c.save(); c.translate(0,b);
    shape(pts, '#070e15','#070e15bb',b*1.6);
    c.restore();
    shape(pts,'#131e29','#0b131d',b*1.9);
    c.save();
    c.clip();
    shape(pts,paint);
    c.lineCap = 'square';
    for (let i=0; i<pts.length; i+=2) {
      const x=pts[i], y=pts[i+1], x2=pts[(i+2)%pts.length], y2=pts[(i+3)%pts.length];
      const facing=(x2-x)*.85-(y2-y)*.48;
      const light=facing/Math.max(1, Math.hypot(x2-x,y2-y));
      const amount = .11 + Math.abs(light)*.5;
      c.beginPath(); c.moveTo(x,y); c.lineTo(x2,y2);
      c.lineWidth=b*2; c.strokeStyle = light>0 ? 'rgba(225,242,255,'+amount+')' : 'rgba(5,12,22,'+amount+')';
      c.stroke();
      c.lineWidth=1.5; c.strokeStyle = light>0 ? '#f5fcff9c' : '#0b131aa6'; c.stroke();
    }
    c.restore();
  }
  function socket(x,y,w,h,r=3) {
    shape(chamfer(x,y+1,w,h+1,r),'#c2d1de');
    shape(chamfer(x,y-1,w,h+1,r),'#263540');
    shape(chamfer(x+1,y+1,w-2,h-2,r),vgrad(y,h,'#070f16','#111a23','#344552'));
  }
  function disc(x,y,r,color) {
    c.fillStyle=color; c.beginPath(); c.arc(x,y,r,0,Math.PI*2); c.fill();
  }
  function bolt(x,y,r=3) {
    disc(x,y+1,r+1,'#afc1ccba'); disc(x,y,r+1,'#1a2028');
    disc(x,y+.3,r*.68,'#8899a3');
    disc(x,y-.4,r*.43,'#18212a');
  }
  function anchors(x,y,w,h,r=3) {
    bolt(x,y,r); bolt(x+w,y,r); bolt(x,y+h,r); bolt(x+w,y+h,r);
  }
  function vents(x,y,w,h,n) {
    socket(x,y,w,h,5);
    const step=(h-10)/n;
    for (let i=0; i<n; ++i) {
      const yy=y+4+i*step;
      rect(x+5,yy+2,w-10,step*.74,'#00060c');
      rect(x+5,yy,w-10,step*.62,vgrad(yy,step*.62,'#98aab5','#50606d','#243345'));
    }
    rect(x+3,y+1,w-6,h-2,hgrad(x,w,'#030b14db','#0f1c2600','#030b14bb'));
  }
  function marks(x,y,n,w,h,paint,offset=4) {
    for (let i=0;i<n;i++) {
      const a=x+(w+3)*i;
      shape([a+offset,y,a+offset+w,y,a+w,y+h,a,y+h],paint);
    }
  }
  const silver = (y,h) => vgrad(y,h,'#a7b9c6','#8296a8','#aabac4','#748393');
  const blue = (y,h) => vgrad(y,h,'#788b9c','#566c81','#697f91','#405364');
  const dark = (y,h) => vgrad(y,h,'#445261','#263647','#354656');
  function paintWall() {
    rect(0,0,S,S,'#101b25');
    // Reinforced top rail and its recessed service stack.
    for (const y of [0,418]) {
      plate(chamfer(4,y+4,157,85,10),blue(y,94));
      plate(chamfer(168,y+4,340,85,10),silver(y,94));
      vents(20,y+16,125,57,6);
      socket(192,y+25,292,38,8);
      rect(199,y+31,278,26,dark(y+31,26));
      for(let i=0;i<6;i++) {
        const x=205+i*46;
        rect(x,y+34,38,20,hgrad(x,38,'#354858','#677c8d','#344859'));
        rect(x+5,y+35,28,1,'#aac0d5');
        rect(x+10,y+41,18,5,'#101822');
      }
      anchors(182,y+16,312,61,2.2);
      for(const x of [216,406]) rect(x,y+74,65,3,'#dae2e1');
    }
    plate(chamfer(4,97,504,317,18),blue(97,317),4);
    // The two main plates meet along an offset dogleg.
    plate([25,109,289,109,308,128,308,174,349,215,349,378,328,399,37,399,16,378,16,118],
      vgrad(110,289,'#718899','#9dafbc','#a2b3bd','#778999'),5);
    plate([321,109,476,109,495,128,495,381,477,399,343,399,357,385,357,209,316,168,316,114],
      hgrad(316,179,'#596b7e','#8a9dac','#697e8e'),4);
    // Pale ceramic stripe with a safety-yellow interrupted datum.
    rect(48,115,23,278,'#d1d8d7'); rect(75,115,4,278,'#c7d1d0');
    rect(48,145,31,49,'#d19738'); rect(48,199,31,6,'#d19738');
    rect(48,359,31,9,'#536777'); rect(48,371,31,5,'#536777');
    anchors(32,129,253,250);
    bolt(329,228); bolt(329,379); bolt(330,130); bolt(479,130); bolt(479,378);
    // Flush access hatch, lift handle and small color-coded inspection tags.
    shape(chamfer(101,153,180,190,11),null,'#d4e1eb88',2);
    shape(chamfer(101,151,180,190,11),null,'#2d3c4f9c',2);
    socket(121,176,64,21,5);
    rect(127,182,52,10,silver(182,10)); rect(133,184,40,2,'#43576b');
    rect(122,301,64,18,'#263849'); rect(122,301,13,18,'#dc9a28');
    for (let i=0;i<3;i++) rect(139,304+i*4,34-i*6,2,'#b0c3cc');
    marks(244,176,3,5,12,'#f3d58e');
    for (const y of [250,324]) {
      socket(294,y,42,23,4);
      plate(chamfer(300,y+5,30,13,2),silver(y+5,13),1.5);
    }
    socket(373,136,91,28,4);
    marks(382,144,6,8,11,'#c5923a');
    vents(378,197,92,159,14);
    rect(373,372,90,4,'#a9bdca');
    rect(373,380,52,2,'#d8e3e9');
  }
  function paintFloor() {
    rect(0,0,S,S,'#101822');
    for (const x of [0,256]) {
      plate(chamfer(x+3,3,250,506,10),dark(0,512));
      for (const y of [0,256]) {
        plate(chamfer(x+12,y+12,232,232,13),blue(y,256),3);
        anchors(x+25,y+25,206,206,3);
        // A steel grate over shadowed stringers.
        socket(x+38,y+19,180,218,9);
        for(let i=0;i<8;i++) {
          const xx=x+48+i*22;
          rect(xx,y+24,6,208,hgrad(xx,6,'#84919a','#374957','#162632'));
        }
        for(let i=0;i<15;i++) {
          const yy=y+28+i*14;
          rect(x+42,yy+2,172,9,'#0b131f99');
          rect(x+42,yy,172,7,vgrad(yy,7,'#a7b3ba','#5b6d79','#43525e','#273845'));
        }
        rect(x+40,y+24,176,206,hgrad(x+40,176,'#09131fcc','#09131f10','#09131f02','#09131f10','#09131fbd'));
        for (const xx of [x+86,x+161]) {
          rect(xx,y+23,8,210,hgrad(xx,8,'#80909d','#3f5163','#1a2936'));
          for (const yy of [y+34,y+222]) bolt(xx+4,yy,1.6);
        }
        for (const xx of [x+20,x+226]) {
          socket(xx,y+50,10,156,2);
          for(let j=0;j<11;++j) rect(xx+2,y+55+j*13.6,6,8,silver(y+55+j*13.6,8));
        }
        for (const yy of [y+5,y+246]) rect(x+84,yy,88,5,'#af8638');
      }
    }
  }
  function paintTrim() {
    rect(0,0,S,S,'#283a49');
    for(const y of [0,256]) {
      // Folded sheet steel with a raised central flange.
      plate(chamfer(3,y+3,506,250,7),vgrad(y,256,'#92a6b5','#576d7b','#d1dbe1','#758798','#93a6b5'),4);
      plate(chamfer(9,y+47,494,162,12),vgrad(y+47,162,'#b1c2ce','#dbe2e7','#9fafbf','#8296a8','#a6b3c3'),5);
      anchors(24,y+63,464,130,3.3);
      for (const yy of [y+17,y+223]) {
        socket(30,yy,452,15,4); rect(33,yy+4,446,7,silver(yy+4,7));
        for (const x of [13,499]) bolt(x,yy+7,3);
      }
      for (const x of [44,436]) {
        socket(x,y+82,32,92,6);
        rect(x+5,y+88,22,80,hgrad(x+5,22,'#52697a','#aebecd','#304353'));
        for (const yy of [y+97,y+159]) bolt(x+16,yy,3);
      }
      rect(90,y+69,332,2,'#6075848f'); rect(90,y+71,332,1,'#def7ff8f');
      rect(90,y+184,332,2,'#6075848f'); rect(90,y+186,332,1,'#def7ff8f');
      for (const x of [114,370]) {
        rect(x,y+52,10,151,'#566c7c96');
        rect(x+12,y+52,3,151,'#566c7c96');
      }
    }
  }
  function paintHazard() {
    rect(0,0,S,S,'#1e272e');
    for (let x=-S; x<=S; x+=128)
      shape([x,0,x+64,0,x+64+S,S,x+S,S], '#e1a736');
    // Flaked paint at stripe boundaries.
    c.fillStyle = '#697379';
    for(let i=0;i<650;i++) {
      const y=random()*S, x=(y+64*(i%8)+random()**3*6)%S;
      c.fillRect(x,y,random()*4,random()*2+.4);
    }
    rect(0,0,S,S,vgrad(0,S,'#101d253d','#ffffff0f','#101d253d'));
  }
  function paintShutter() {
    rect(0,0,S,S,'#0c1b2a');
    for(let y=0;y<S;y+=128) {
      plate(chamfer(3,y+3,506,118,9),vgrad(y,122,'#6a7d8b','#394e60','#35475b','#5c6b7a'),3);
      plate(chamfer(9,y+12,494,80,9),vgrad(y+12,80,'#7c919e','#9eaeb6','#748b9b','#495d70'),5);
      rect(17,y+103,478,8,vgrad(y+103,8,'#203240','#728897','#9daeb7','#122233'));
      for (const x of [53,422]) {
        rect(x,y+17,37,70,'#df6826');
        rect(x+5,y+17,2,70,'#ff9140');
        rect(x,y+70,37,17,'#6b341566');
        rect(x,y+104,37,6,'#b5501e');
      }
      anchors(26,y+28,460,48,3);
      socket(126,y+34,260,36,6);
      rect(132,y+39,248,26,blue(y+39,26));
      rect(141,y+46,230,11,vgrad(y+46,11,'#182633','#334354','#73879a'));
      for (const x of [109,403]) bolt(x,y+52,4);
    }
  }
  function build(name, draw) {
    c=canvas(); c.lineJoin='round';
    draw();
    if (name !== 'rock') {
      c.globalCompositeOperation='overlay';
      c.drawImage(wear,0,0);
      // Give the armor the lighter blue finish used for high-contrast wayfinding.
      // This preserves black cavities and the contrast of the painted markings.
      if (name === 'wall') {
        c.globalCompositeOperation='color-dodge';
        if (c.globalCompositeOperation === 'color-dodge') rect(0,0,S,S,'#1d2027');
      }
      c.globalCompositeOperation='source-over';
    }
    const tex=new T.CanvasTexture(c.canvas);
    tex.name='strata-'+name;
    tex.wrapS=tex.wrapT=T.RepeatWrapping;
    tex.colorSpace=T.SRGBColorSpace;
    tex.anisotropy=4;
    return tex;
  }
  return {
    wall:build('wall',paintWall), floor:build('floor',paintFloor),
    trim:build('trim',paintTrim), rock:build('rock',()=>basalt(c,random)),
    hazard:build('hazard',paintHazard), shutter:build('shutter',paintShutter)
  };
}
