import * as THREE from 'three';
export default function battle(cities){
const T=THREE,V=T.Vector3,PI=Math.PI,TAU=PI*2;
const $=id=>document.getElementById(id);
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const damp=(a,b,k,dt)=>a+(b-a)*(1-Math.exp(-k*dt));
const diff=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const bearing=(a,b)=>Math.atan2(b.x-a.x,-(b.z-a.z));
const turn=(a,b,s)=>a+clamp(diff(b,a),-s,s);
const dir=(y,p=0)=>new V(Math.sin(y)*Math.cos(p),Math.sin(p),-Math.cos(y)*Math.cos(p));

let seed=491728;
function random(){
 seed=(Math.imul(seed,1664525)+1013904223)>>>0;
 return seed/4294967296;
}
const R=(a,b)=>a+(b-a)*random();
const pick=a=>a[Math.floor(random()*a.length)];

// ============================================================
// ENGINE AND LIGHTING
// ============================================================

const renderer=new T.WebGLRenderer({
 antialias:false,powerPreference:'high-performance'
});
renderer.domElement.id='world';
document.body.prepend(renderer.domElement);
renderer.outputColorSpace=T.SRGBColorSpace;
renderer.toneMapping=T.ACESFilmicToneMapping;
renderer.toneMappingExposure=1.08;
renderer.autoClear=false;
renderer.info.autoReset=false;
renderer.shadowMap.type=T.PCFShadowMap;
renderer.shadowMap.autoUpdate=false;

const scene=new T.Scene(),viewScene=new T.Scene();
const camera=new T.PerspectiveCamera(77,1,.04,440);
const viewCamera=new T.PerspectiveCamera(58,1,.01,10);
scene.background=new T.Color(0xadc1c8);
scene.fog=new T.FogExp2(0xb8c6c2,.0068);

const sun=new T.DirectionalLight(0xffe3b6,2.65);
sun.position.set(-47,75,28);
Object.assign(sun.shadow.camera,{
 left:-42,right:42,top:42,bottom:-42,near:1,far:240
});
sun.shadow.camera.updateProjectionMatrix();
sun.shadow.mapSize.set(1024,1024);
sun.shadow.bias=-.00035;
sun.shadow.normalBias=.04;
scene.add(sun,sun.target);
scene.add(new T.HemisphereLight(0xe3f1ff,0x998361,1.56));

const viewSun=new T.DirectionalLight(0xffe9c3,2.65);
viewSun.position.set(-3,5,-2);
viewScene.add(viewSun,new T.HemisphereLight(0xe5f2ff,0xac8b69,1.9));

const sky=new T.Mesh(
 new T.SphereGeometry(365,32,20),
 new T.ShaderMaterial({
  side:T.BackSide,depthWrite:false,
  vertexShader:`
   varying vec3 p;
   void main(){
    p=position;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
   }`,
  fragmentShader:`
   varying vec3 p;
   float hash(vec2 a){
    return fract(sin(dot(a,vec2(127.1,311.7)))*43758.5453);
   }
   float noise(vec2 p){
    vec2 i=floor(p),f=fract(p);
    f=f*f*(3.-2.*f);
    return mix(
     mix(hash(i),hash(i+vec2(1.,0.)),f.x),
     mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x),f.y
    );
   }
   void main(){
    vec3 d=normalize(p);
    float h=max(d.y,0.);
    vec3 col=mix(vec3(.74,.81,.80),vec3(.16,.34,.53),pow(h,.52));
    float s=max(dot(d,normalize(vec3(-47.,75.,28.))),0.);
    col+=vec3(1.,.84,.64)*(.25*pow(s,24.)+2.*pow(s,700.));
    vec2 uv=d.xz/max(.08,d.y)*2.;
    float n=noise(uv)*.55+noise(uv*2.)*.28+noise(uv*4.)*.17;
    float cloud=smoothstep(.46,.74,n)*smoothstep(.02,.22,d.y);
    col=mix(col,vec3(.9,.91,.88),cloud*.6);
    gl_FragColor=vec4(col,1.);
   }`
 })
);
scene.add(sky);
// Three normally traverses all invisible subtrees for matrix updates.
scene.updateMatrixWorld=function(force){
 for(const o of this.children)if(o.visible)o.updateMatrixWorld(force);
};

let adaptive=.86;
let quality=1,shadows=false,showPerf=false,showAI=false,shadowTimer=0;
const qualities=['LOW','BALANCED','HIGH'];

function resize(){
 renderer.setPixelRatio(Math.min(devicePixelRatio,[.62,adaptive,1.16][quality],Math.sqrt(1800000/(innerWidth*innerHeight))));
 renderer.setSize(innerWidth,innerHeight);
 camera.aspect=viewCamera.aspect=innerWidth/innerHeight;
 camera.updateProjectionMatrix();
 viewCamera.updateProjectionMatrix();
}
function cycleQuality(){
 quality=(quality+1)%3;
 scene.fog.density=[.0086,.0068,.0053][quality];
 $('quality').textContent='GRAPHICS: '+qualities[quality];
 resize();
}
function toggleShadows(){
 shadows=!shadows;
 sun.castShadow=shadows;
 renderer.shadowMap.enabled=shadows;
 renderer.shadowMap.needsUpdate=true;
 shadowTimer=0;
 $('shadows').textContent='SHADOWS: '+(shadows?'ON':'OFF');
 const materials=new Set();
 scene.traverse(o=>{if(o.material)materials.add(o.material)});
 materials.forEach(m=>m.needsUpdate=true);
}
$('quality').onclick=cycleQuality;
$('shadows').onclick=toggleShadows;
window.addEventListener('resize',resize);
resize();

// ============================================================
// PROCEDURAL TEXTURES
// ============================================================

function canvas(n){
 const c=document.createElement('canvas');
 c.width=c.height=n;
 return c;
}
function texture(c,color=true){
 const t=new T.CanvasTexture(c);
 if(color)t.colorSpace=T.SRGBColorSpace;
 t.wrapS=t.wrapT=T.RepeatWrapping;
 t.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
 return t;
}
function paint(n,fn){
 const c=canvas(n);fn(c.getContext('2d'),n);
 return texture(c);
}
function grit(c,n,count){
 for(let i=0;i<count;i++){
  c.fillStyle=random()<.5?'#231d1322':'#ffffff18';
  c.fillRect(random()*n,random()*n,R(.5,3.5),R(.5,2.4));
 }
}

const grassMap=paint(512,(c,n)=>{
 c.fillStyle='#777f55';c.fillRect(0,0,n,n);
 for(let i=0;i<25000;i++){
  c.fillStyle=pick(['#354a2a32','#acaa6350','#5a4d3330','#c7c18b32']);
  c.fillRect(random()*n,random()*n,R(1,9),R(1,5));
 }
});
grassMap.repeat.set(49,49);

const plasterMap=paint(512,(c,n)=>{
 c.fillStyle='#e2ddcb';c.fillRect(0,0,n,n);
 for(let i=0;i<1700;i++){
  c.fillStyle=pick(['#483b2710','#ffffff16','#856a4916']);
  c.beginPath();
  c.ellipse(random()*n,random()*n,R(1,24),R(1,10),random()*PI,0,TAU);
  c.fill();
 }
 for(let i=0;i<18;i++){
  let x=random()*n,y=random()*n;
  c.beginPath();c.moveTo(x,y);
  for(let j=0;j<9;j++){
   x+=R(-6,6);y+=R(1,10);c.lineTo(x,y);
  }
  c.strokeStyle='#52473449';c.stroke();
 }
 const g=c.createLinearGradient(0,320,0,512);
 g.addColorStop(0,'#59401f00');g.addColorStop(1,'#59401f42');
 c.fillStyle=g;c.fillRect(0,320,512,192);
 grit(c,n,22000);
});

const woodMap=paint(512,(c,n)=>{
 c.fillStyle='#493120';c.fillRect(0,0,n,n);
 for(let y=0;y<n;y+=32){
  c.fillStyle=pick(['#997853','#806044','#987253','#856449']);
  c.fillRect(0,y,512,30);
  for(let j=0;j<30;j++){
   const yy=y+random()*29;
   c.beginPath();c.moveTo(0,yy);
   c.bezierCurveTo(120,yy+R(-3,3),370,yy+R(-4,4),512,yy);
   c.strokeStyle=random()<.5?'#2e190f2b':'#ffe7be29';c.stroke();
  }
  c.fillStyle='#271a1466';c.fillRect(random()*500,y,2,31);
 }
 grit(c,n,8000);
});

const brickMap=paint(512,(c,n)=>{
 c.fillStyle='#a39882';c.fillRect(0,0,n,n);
 for(let y=0;y<512;y+=24){
  for(let x=-32;x<512;x+=64){
   const xx=x+(y%48?32:0);
   c.fillStyle=pick(['#955846','#a7684e','#ad7156','#834f40','#9a6049']);
   c.fillRect(xx+1,y+1,61,21);
   c.fillStyle='#ffffff1b';c.fillRect(xx+2,y+2,59,3);
  }
 }
 grit(c,n,23000);
});

const roofMap=paint(512,(c,n)=>{
 c.fillStyle='#50362c';c.fillRect(0,0,n,n);
 for(let y=-30;y<540;y+=28){
  for(let x=-30;x<540;x+=32){
   const xx=x+(Math.floor(y/28)%2)*16;
   c.fillStyle=pick(['#98513b','#8b4532','#a55c43','#9e5639','#81402d']);
   c.beginPath();c.moveTo(xx,y);c.lineTo(xx+31,y);
   c.lineTo(xx+31,y+21);c.quadraticCurveTo(xx+16,y+33,xx,y+21);
   c.closePath();c.fill();c.strokeStyle='#45251e80';c.stroke();
  }
 }
 grit(c,n,16000);
});
roofMap.repeat.set(2,3);

function makeCobble(){
 const n=1024;
 const color=canvas(n),height=canvas(n),rough=canvas(n);
 const c=color.getContext('2d'),h=height.getContext('2d');
 const r=rough.getContext('2d');

 c.fillStyle='#4b493f';c.fillRect(0,0,n,n);
 h.fillStyle='#252525';h.fillRect(0,0,n,n);
 r.fillStyle='#eeeeee';r.fillRect(0,0,n,n);

 function poly(ctx,points){
  ctx.beginPath();
  points.forEach((p,i)=>{
   if(i)ctx.lineTo(p[0],p[1]);else ctx.moveTo(p[0],p[1]);
  });
  ctx.closePath();
 }
 for(let row=0;row<32;row++){
  let x=-R(0,42);
  const y=row*32;
  while(x<n){
   const w=R(40,62),p=R(1.1,2.1);
   const tone=R(101,146),warm=R(-5,9);
   const points=[
    [x+p+R(2,6),y+p],[x+w-R(4,8),y+p],
    [x+w-p,y+R(4,8)],[x+w-p,y+32-R(4,8)],
    [x+w-R(4,8),y+32-p],[x+R(4,8),y+32-p],
    [x+p,y+32-R(4,8)],[x+p,y+R(4,8)]
   ];
   poly(c,points);
   const g=c.createLinearGradient(x,y,x+w*.3,y+32);
   g.addColorStop(0,`rgb(${tone+16+warm},${tone+14},${tone+10-warm})`);
   g.addColorStop(.52,`rgb(${tone+warm},${tone},${tone-4-warm})`);
   g.addColorStop(1,`rgb(${tone-13+warm},${tone-14},${tone-18-warm})`);
   c.fillStyle=g;c.fill();
   c.lineWidth=1.6;c.strokeStyle='#352f2766';c.stroke();

   poly(h,points);
   const v=Math.floor(R(154,225));
   h.fillStyle=`rgb(${v},${v},${v})`;h.fill();
   h.strokeStyle='#666666';h.lineWidth=3;h.stroke();

   poly(r,points);
   const rv=Math.floor(R(125,220));
   r.fillStyle=`rgb(${rv},${rv},${rv})`;r.fill();

   c.save();poly(c,points);c.clip();
   for(let j=0;j<36;j++){
    c.fillStyle=pick(['#ffffff20','#2b241c28','#e7dbb726','#5a51411c']);
    c.fillRect(x+random()*w,y+random()*32,R(.6,3.4),R(.6,2.7));
   }
   if(random()<.17){
    let xx=x+R(7,w-7),yy=y;
    c.beginPath();c.moveTo(xx,yy);
    for(let k=0;k<6;k++){
     xx+=R(-5,5);yy+=R(3,7);c.lineTo(xx,yy);
    }
    c.strokeStyle='#352e2670';c.lineWidth=1.1;c.stroke();
   }
   c.restore();
   x+=w;
  }
 }
 grit(c,n,85000);

 const src=h.getImageData(0,0,n,n).data;
 const nc=canvas(n),ctx=nc.getContext('2d');
 const image=ctx.createImageData(n,n),data=image.data;
 const sample=(x,y)=>src[(((y+n)%n)*n+(x+n)%n)*4]/255;
 for(let y=0;y<n;y++){
  for(let x=0;x<n;x++){
   const i=(y*n+x)*4;
   const dx=(sample(x-2,y)-sample(x+2,y))*.92+R(-.027,.027);
   const dy=(sample(x,y+2)-sample(x,y-2))*.92+R(-.027,.027);
   const len=Math.sqrt(dx*dx+dy*dy+1);
   data[i]=128+127*dx/len;data[i+1]=128+127*dy/len;
   data[i+2]=128+127/len;data[i+3]=255;
  }
 }
 ctx.putImageData(image,0,0);
 return {
  map:texture(color),normalMap:texture(nc,false),
  roughnessMap:texture(rough,false)
 };
}
const cobble=makeCobble();

const smokeMap=paint(128,c=>{
 const g=c.createRadialGradient(64,64,0,64,64,64);
 g.addColorStop(0,'#ffffffdf');g.addColorStop(.44,'#ffffff8a');
 g.addColorStop(1,'#ffffff00');
 c.fillStyle=g;c.fillRect(0,0,128,128);
});
const stainMap=paint(256,(c,n)=>{
 const g=c.createRadialGradient(128,128,0,128,128,128);
 g.addColorStop(0,'#171713dd');g.addColorStop(.45,'#29251d9a');
 g.addColorStop(.75,'#51412d48');g.addColorStop(1,'#51412d00');
 c.fillStyle=g;c.fillRect(0,0,n,n);
});

const mat=(color,roughness=.82,metalness=0,map=null)=>
 new T.MeshStandardMaterial({color,roughness,metalness,map});

const M={
 grass:mat(0xffffff,.98,0,grassMap),
 plaster:mat(0xffffff,.91,0,plasterMap),
 cream:mat(0xe5d3ae,.91,0,plasterMap),
 grayWall:mat(0xbcc0b4,.91,0,plasterMap),
 brick:mat(0xffffff,.91,0,brickMap),
 timber:mat(0xffffff,.84,0,woodMap),
 roof:mat(0xffffff,.87,0,roofMap),
 stone:mat(0x79776a),stone2:mat(0x979286),
 concrete:mat(0x9b9688),brickPiece:mat(0x985c46),
 wood:mat(0x755137),wood2:mat(0x997552),
 bark:mat(0x57452f),leaf:mat(0x4d683c),
 leaf2:mat(0x617b48),darkLeaf:mat(0x354e31),
 olive:mat(0x687454),gray:mat(0x69716a),
 vest:mat(0x424e37),vest2:mat(0x464f4c),
 pouch:mat(0x6e6549),tan:mat(0x8b7b58),
 skin:mat(0xb88766),boot:mat(0x302920),
 glove:mat(0x34392e),black:mat(0x151b1a,.7,.16),
 rifle:mat(0x262e2d,.43,.65),steel:mat(0x515a55,.39,.7),
 iron:mat(0x343b36,.51,.65),rust:mat(0x76523a,.82,.22),
 rubber:mat(0x212421),blue:mat(0x64bcf0),
 red:mat(0xde664e),neutral:mat(0xc8c8b5),
 ally:mat(0x687b52,.72,.21),enemy:mat(0x887558,.73,.2),
 burned:mat(0x252824),sand:mat(0x9e9071),
 cloth:mat(0xc5bdab),green:mat(0x536b59),
 redPaint:mat(0x874c3c),rug:mat(0x794238),mud:mat(0x5a4935),
 fire:new T.MeshBasicMaterial({color:0xff7b2d}),
 flame:new T.MeshBasicMaterial({color:0xffdb84}),
 lamp:mat(0xf1dba9),
 tracer:new T.MeshBasicMaterial({
  color:0xffdc96,transparent:true,opacity:.85,
  blending:T.AdditiveBlending,depthWrite:false
 }),
 glass:new T.MeshStandardMaterial({
  color:0xa6c2c1,transparent:true,opacity:.18,
  roughness:.19,depthWrite:false,side:T.DoubleSide
 }),
 stain:new T.MeshBasicMaterial({
  map:stainMap,transparent:true,depthWrite:false,
  polygonOffset:true,polygonOffsetFactor:-2
 })
};

// ============================================================
// MODEL GENERATION AND MERGING
// ============================================================

const cube=new T.BoxGeometry(1,1,1);
const sphere=new T.SphereGeometry(1,10,7);
const lowSphere=new T.SphereGeometry(1,6,4);
const rock=new T.IcosahedronGeometry(1,0),pebble=new T.OctahedronGeometry(1);
const planeGeo=new T.PlaneGeometry(1,1);
const cache=new Map();

function group(p,x=0,y=0,z=0){
 const g=new T.Group();g.position.set(x,y,z);
 if(p)p.add(g);return g;
}
function mesh(p,geo,m,x=0,y=0,z=0){
 const o=new T.Mesh(geo,m);o.position.set(x,y,z);
 o.castShadow=true;o.receiveShadow=true;
 if(p)p.add(o);return o;
}
function box(p,x,y,z,w,h,d,m){
 const o=mesh(p,cube,m,x,y,z);o.scale.set(w,h,d);return o;
}
function oval(p,x,y,z,w,h,d,m,geo=sphere){
 const o=mesh(p,geo,m,x,y,z);o.scale.set(w,h,d);return o;
}
function cyl(p,x,y,z,a,b,h,m,n=12){
 n=Math.min(n,Math.max(a,b)<.28?7:12);
 const key='c'+[a,b,h,n].join('/');
 if(!cache.has(key))cache.set(key,new T.CylinderGeometry(a,b,h,n));
 return mesh(p,cache.get(key),m,x,y,z);
}
function cap(p,x,y,z,r,h,m){
 const key='a'+r+'/'+h;
 if(!cache.has(key))cache.set(key,new T.CapsuleGeometry(r,h,2,7));
 return mesh(p,cache.get(key),m,x,y,z);
}
function limb(p,a,b,r,m){
 const v=b.clone().sub(a),q=a.clone().lerp(b,.5);
 const o=cap(p,q.x,q.y,q.z,r,Math.max(.001,v.length()-r*1.15),m);
 o.quaternion.setFromUnitVectors(new V(0,1,0),v.normalize());
 return o;
}
function rod(p,a,b,r,m,n=8){
 const v=b.clone().sub(a),q=a.clone().lerp(b,.5);
 const o=cyl(p,q.x,q.y,q.z,r,r,v.length(),m,n);
 o.quaternion.setFromUnitVectors(new V(0,1,0),v.normalize());
 return o;
}
function barrel(p,x,y,z,r,len,m){
 const o=cyl(p,x,y,z,r,r,len,m,16);o.rotation.x=PI/2;return o;
}
function remove(o){if(o&&o.parent)o.parent.remove(o)}

const rigid=new T.MeshLambertMaterial({
 vertexColors:true
});

function bake(root){
 root.updateWorldMatrix(true,true);
 const groups=[];
 root.traverse(o=>{if(o.isGroup)groups.push(o)});
 for(const g of groups){
  const parts=g.children.filter(o=>
   o.isMesh&&!o.material.transparent&&!o.material.map&&
   !o.material.vertexColors&&o.geometry.attributes.normal
  );
  if(parts.length<2)continue;
  const pos=[],nor=[],color=[],index=[];
  const inv=g.matrixWorld.clone().invert(),v=new V();
  for(const o of parts){
   const geo=o.geometry,p=geo.attributes.position,n=geo.attributes.normal;
   const start=pos.length/3;
   const matrix=new T.Matrix4().multiplyMatrices(inv,o.matrixWorld);
   const nm=new T.Matrix3().getNormalMatrix(matrix);
   const col=o.material.color;
   for(let i=0;i<p.count;i++){
    v.fromBufferAttribute(p,i).applyMatrix4(matrix);
    pos.push(v.x,v.y,v.z);
    v.fromBufferAttribute(n,i).applyMatrix3(nm).normalize();
    nor.push(v.x,v.y,v.z);color.push(col.r,col.g,col.b);
   }
   if(geo.index){
    for(let i=0;i<geo.index.count;i++)index.push(start+geo.index.getX(i));
   }else{
    for(let i=0;i<p.count;i++)index.push(start+i);
   }
   remove(o);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('normal',new T.Float32BufferAttribute(nor,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(color,3));
  geo.setIndex(index);geo.computeBoundingSphere();
  mesh(g,geo,rigid);
 }
 return root;
}

// ============================================================
// WORLD COLLISION AND SPATIAL GRID
// ============================================================

const houses=[],obstacles=[],covers=[],props=[],chunks=[];
const soldiers=[],squads=[],tanks=[],streetSectors=[];
const bins=new Map();
const BIN=8;
const bin=x=>Math.floor(x/BIN);
const binID=(x,z)=>(x+512)*2048+z+512;

let queryID=0,collisionTests=0,rayTests=0,navDirty=true;

function obstacle(x,z,w,d,h,section=null,bottom=0){
 const b={
  x,z,w,d,h,bottom,top:bottom+h,
  x1:x-w/2,x2:x+w/2,z1:z-d/2,z2:z+d/2,
  active:true,section,stamp:0
 };
 obstacles.push(b);
 if(section)section.collisions.push(b);
 for(let iz=bin(b.z1);iz<=bin(b.z2);iz++){
  for(let ix=bin(b.x1);ix<=bin(b.x2);ix++){
   const k=binID(ix,iz);
   if(!bins.has(k))bins.set(k,[]);
   bins.get(k).push(b);
  }
 }
 return b;
}
function coverPoints(b){
 covers.push(
  {x:b.x1-.78,z:b.z,b},{x:b.x2+.78,z:b.z,b},
  {x:b.x,z:b.z1-.78,b},{x:b.x,z:b.z2+.78,b}
 );
}
function blocked(x,z,r=.34,y=0,h=1.72){
 if(Math.abs(x)>94-r||z>94-r||z< -1094+r)return true;
 const id=++queryID;
 for(let iz=bin(z-r);iz<=bin(z+r);iz++){
  for(let ix=bin(x-r);ix<=bin(x+r);ix++){
   const list=bins.get(binID(ix,iz));
   if(!list)continue;
   for(const b of list){
    if(!b.active||b.stamp===id)continue;
    b.stamp=id;collisionTests++;
    if(b.top<=y+.075||b.bottom>=y+h)continue;
    const dx=x-clamp(x,b.x1,b.x2),dz=z-clamp(z,b.z1,b.z2);
    if(dx*dx+dz*dz<r*r)return true;
   }
  }
 }
 return false;
}
function houseAt(x,z){
 if(z< -75||z>75)return null;
 for(const b of houses){
  if(!b.collapsed&&Math.abs(x-b.x)<b.w/2+.18&&
   Math.abs(z-b.z)<b.d/2+.18)return b;
 }
 return null;
}

// ============================================================
// VILLAGE STREETS
// ============================================================

const ground=mesh(scene,new T.PlaneGeometry(700,700),M.grass);
for(let i=1;i<=2;i++){
 const tile=ground.clone();tile.rotation.x=-PI/2;tile.position.z=-700*i;scene.add(tile);
}
ground.rotation.x=-PI/2;ground.castShadow=false;

const streets=[
 {v:true,c:0,w:10},{v:true,c:-48,w:8},{v:true,c:48,w:8},
 {v:false,c:0,w:10},{v:false,c:-43,w:7},{v:false,c:43,w:7}
];

function roadInfo(x,z){
 let best=Infinity;
 for(const s of streets){
  best=Math.min(best,Math.abs((s.v?x:z)-s.c)-s.w/2);
 }
 return best;
}
function pavement(x,z){
 const d=roadInfo(x,z);
 return d>0&&d<1.8?.145:0;
}
function road(s){
 const w=s.v?s.w:255,d=s.v?1255:s.w;
 const m=new T.MeshStandardMaterial({
  color:0xffffff,roughness:.92,metalness:.025,
  map:cobble.map,normalMap:cobble.normalMap,
  roughnessMap:cobble.roughnessMap
 });
 m.normalScale.set(.82,.82);
 const geo=new T.PlaneGeometry(w,d),uv=geo.attributes.uv;
 for(let i=0;i<uv.count;i++){
  const u=uv.getX(i),v=uv.getY(i);
  uv.setXY(i,s.v?u*w/7.5:v*d/7.5,s.v?v*d/7.5:u*w/7.5);
 }
 const o=mesh(scene,geo,m,s.v?s.c:0,s.v?.016:.021,s.v?-500:s.c);
 o.rotation.x=-PI/2;o.castShadow=false;
}
streets.forEach(road);

const sectorMap=new Map();
function sector(x,z,detail=false){
 const k=Math.floor(x/22)+'/'+Math.floor(z/22)+'/'+detail;
 if(!sectorMap.has(k))sectorMap.set(k,{root:group(scene),detail});
 return sectorMap.get(k).root;
}
function streetBox(s,a,o,y,w,h,d,m){
 const x=s.v?s.c+o:a,z=s.v?a:s.c+o;
 return box(sector(x,z),x,y,z,s.v?w:d,h,s.v?d:w,m);
}
function crossing(s,a,extra=0){
 return streets.some(q=>q.v!==s.v&&Math.abs(a-q.c)<q.w/2+extra);
}

for(const s of streets){
 for(const side of [-1,1]){
  for(let a=-98;a<98;a+=1.25){
   if(crossing(s,a,.75))continue;
   const edge=side*(s.w/2+.11);
   streetBox(s,a,edge,.087,.23,.18,1.235,pick([M.stone,M.stone2,M.concrete]));
   streetBox(s,a,side*(s.w/2+.98),.07,1.55,.14,1.235,
    pick([M.stone2,M.concrete,M.stone2]));
   streetBox(s,a,side*(s.w/2-.13),.029,.25,.028,1.235,M.stone);
   if(random()<.42){
    const x=s.v?s.c+edge:a,z=s.v?a:s.c+edge;
    const g=sector(x,z,true);
    for(let j=0;j<4;j++){
     const q=mesh(g,pebble,pick([M.stone,M.stone2,M.mud]),
      x+(s.v?side*.2:R(-.52,.52)),.16,z+(s.v?R(-.52,.52):side*.2));
     q.scale.set(R(.025,.085),R(.012,.04),R(.02,.07));
     q.rotation.y=random()*TAU;
    }
   }
  }
  for(let a=-88;a<90;a+=13){
   if(crossing(s,a,1))continue;
   const o=side*(s.w/2-.32);
   const x=s.v?s.c+o:a,z=s.v?a:s.c+o;
   const g=sector(x,z,true);
   box(g,x,.043,z,s.v?.46:.75,.032,s.v?.75:.46,M.black);
   for(let j=-3;j<=3;j++){
    box(g,x+(s.v?0:j*.095),.065,z+(s.v?j*.095:0),
     s.v?.45:.038,.025,s.v?.038:.45,M.iron);
   }
  }
 }
}

const manholeGeo=new T.TorusGeometry(.34,.026,3,14);
for(const s of streets){
 for(let a=-84;a<90;a+=24){
  const o=R(-1.7,1.7);
  const x=s.v?s.c+o:a,z=s.v?a:s.c+o;
  const g=sector(x,z,true);
  cyl(g,x,.043,z,.35,.35,.034,M.iron,24);
  mesh(g,manholeGeo,M.black,x,.067,z).rotation.x=PI/2;
  for(let j=-3;j<=3;j++){
   box(g,x,.065,z+j*.071,.54-Math.abs(j)*.048,.012,.021,M.steel);
  }
 }
}

const wetMat=new T.MeshStandardMaterial({
 color:0x62706c,metalness:.22,roughness:.12,
 transparent:true,opacity:.4,depthWrite:false
});
const puddleGeo=new T.CircleGeometry(1,17);
for(let i=0;i<74;i++){
 const s=pick(streets),a=R(-95,95);
 const off=(random()<.5?-1:1)*(s.w/2-R(.35,1.75));
 const x=s.v?s.c+off:a,z=s.v?a:s.c+off;
 const q=mesh(sector(x,z,true),puddleGeo,wetMat,x,.036,z);
 q.rotation.x=-PI/2;q.rotation.z=random()*TAU;
 q.scale.set(R(.25,.86),R(.15,.46),1);q.castShadow=false;
}

function stain(x,z,size){
 const o=mesh(scene,planeGeo,M.stain,x,.048+pavement(x,z),z);
 o.rotation.x=-PI/2;o.rotation.z=random()*TAU;
 o.scale.setScalar(size);o.castShadow=false;
 return o;
}

// ============================================================
// PERIOD STREET FURNITURE
// ============================================================

function prop(x,z,w,d,h,type,hp,build){
 const root=group(scene,x,pavement(x,z),z);
 const p={
  x,z,w,d,h,type,hp,maxHP:hp,root,
  alive:true,collisions:[],street:true
 };
 build(root,p);bake(root);props.push(p);
 const b=obstacle(x,z,w,d,h,p);
 if(h>.7&&Math.max(w,d)>.45)coverPoints(b);
 return p;
}

function lamp(x,z){
 return prop(x,z,.32,.32,4.45,'lamp',48,g=>{
  cyl(g,0,.16,0,.22,.32,.32,M.iron,16);
  cyl(g,0,.51,0,.12,.19,.45,M.iron,16);
  cyl(g,0,2.14,0,.061,.108,3.13,M.iron,12);
  for(const y of [.77,1.03,3.43,3.65]){
   cyl(g,0,y,0,.119,.119,.065,M.steel,14);
  }
  cyl(g,0,3.78,0,.25,.105,.2,M.iron,8);
  cyl(g,0,4.04,0,.205,.155,.48,M.lamp,8);
  for(let i=0;i<4;i++){
   const a=i*PI/2+PI/4;
   rod(g,new V(Math.sin(a)*.16,3.8,Math.cos(a)*.16),
    new V(Math.sin(a)*.215,4.29,Math.cos(a)*.215),.018,M.iron);
  }
  cyl(g,0,4.36,0,.063,.32,.19,M.iron,8);
  oval(g,0,4.51,0,.062,.105,.062,M.iron,lowSphere);
 });
}
function bench(x,z,rot=0){
 const p=prop(x,z,rot?.7:2.15,rot?2.15:.7,1.02,'bench',33,g=>{
  for(let j=0;j<5;j++)box(g,0,.5,-.24+j*.12,2.12,.067,.105,M.wood2);
  for(let j=0;j<3;j++)box(g,0,.7+j*.135,.29,2.12,.105,.061,M.wood);
  for(const side of [-1,1]){
   const xx=side*.82;
   for(const q of [-1,1]){
    rod(g,new V(xx,.04,q*.25),new V(xx,.48,q*.18),.046,M.iron);
   }
   rod(g,new V(xx,.3,.24),new V(xx,1.07,.32),.035,M.iron);
   box(g,xx,.45,0,.085,.08,.59,M.iron);
  }
 });
 p.root.rotation.y=rot;
}
function crate(x,z,scale=1){
 prop(x,z,.93*scale,.88*scale,.91*scale,'crate',27,g=>{
  g.scale.setScalar(scale);
  box(g,0,.45,0,.89,.88,.84,M.wood);
  for(let i=-2;i<=2;i++){
   for(const side of [-1,1]){
    box(g,i*.17,.45,side*.428,.151,.78,.039,M.wood2);
    box(g,side*.45,.45,i*.16,.032,.77,.145,M.wood2);
   }
  }
  for(const side of [-1,1]){
   for(const y of [.09,.82]){
    box(g,0,y,side*.46,.98,.1,.065,M.wood);
    box(g,side*.46,y,0,.065,.1,.91,M.wood);
   }
   box(g,0,.46,side*.477,1.08,.092,.045,M.wood).rotation.z=.7;
  }
  for(let i=-2;i<=2;i++)box(g,i*.18,.91,0,.17,.043,.86,M.wood2);
 });
}
function drum(x,z){
 prop(x,z,.69,.69,1.03,'barrel',30,g=>{
  cyl(g,0,.5,0,.35,.35,.96,M.wood,18);
  for(let i=0;i<14;i++){
   const a=i*TAU/14;
   box(g,Math.sin(a)*.348,.5,Math.cos(a)*.348,
    .142,.92,.028,i%2?M.wood:M.wood2).rotation.y=a;
  }
  for(const y of [.085,.26,.75,.93]){
   cyl(g,0,y,0,.371,.371,.055,M.iron,18);
  }
  cyl(g,0,1,0,.343,.343,.032,M.wood2,18);
 });
}
const wheelRing=new T.TorusGeometry(.47,.046,6,28);
function cart(x,z){
 prop(x,z,2.15,3.3,1.4,'cart',65,g=>{
  for(const side of [-1,1]){
   const xx=side*.91;
   mesh(g,wheelRing,M.iron,xx,.54,0).rotation.y=PI/2;
   cyl(g,xx,.54,0,.1,.1,.24,M.iron).rotation.z=PI/2;
   for(let i=0;i<6;i++){
    const a=i*PI/6;
    rod(g,new V(xx,.54+Math.sin(a)*.45,Math.cos(a)*.45),
     new V(xx,.54-Math.sin(a)*.45,-Math.cos(a)*.45),.022,M.wood);
   }
   box(g,side*.63,.59,-1.35,.095,.11,3.2,M.wood);
   for(let j=0;j<4;j++)box(g,side*.77,.82+j*.157,0,.08,.14,2.17,M.wood2);
   for(const end of [-1,1])box(g,side*.74,1.05,end*.97,.11,.85,.11,M.wood);
  }
  for(let j=-3;j<=3;j++)box(g,j*.21,.69,0,.195,.09,2.19,M.wood2);
  for(let j=0;j<4;j++)box(g,0,.82+j*.157,1.03,1.49,.14,.08,M.wood);
 });
}
function fence(x,z,length,rot=false){
 const p=prop(x,z,rot?.28:length,rot?length:.28,1.15,'fence',65,g=>{
  box(g,0,.18,0,length,.36,.29,M.stone);
  for(const y of [.55,.99])box(g,0,y,0,length,.042,.055,M.iron);
  for(let a=-length/2;a<=length/2;a+=.22){
   cyl(g,a,.79,0,.019,.019,.84,M.iron,6);
   cyl(g,a,1.26,0,.001,.047,.14,M.iron,6);
  }
  for(const side of [-1,1]){
   box(g,side*length/2,.71,0,.32,1.42,.32,M.stone2);
   box(g,side*length/2,1.46,0,.41,.1,.41,M.concrete);
  }
 });
 if(rot)p.root.rotation.y=PI/2;
}

const signs=new Map();
function signFace(g,text,x,y,z,w,h,rot=0,back='#24413d',ink='#e8dfc3'){
 const key=text+back+ink;
 if(!signs.has(key)){
  const c=canvas(512);c.height=160;
  const q=c.getContext('2d');
  q.fillStyle=back;q.fillRect(0,0,512,160);
  q.strokeStyle=ink;q.lineWidth=5;q.strokeRect(9,9,494,142);
  q.font='bold 47px Georgia';q.textAlign='center';q.textBaseline='middle';
  q.fillStyle=ink;q.fillText(text,256,84,466);
  grit(q,512,1700);
  signs.set(key,new T.MeshStandardMaterial({
   map:texture(c),roughness:.88,side:T.DoubleSide
  }));
 }
 const o=mesh(g,planeGeo,signs.get(key),x,y,z);
 o.scale.set(w,h,1);o.rotation.y=rot;o.castShadow=false;
}

for(const x of [-5.86,5.86,-52.86,-43.14,43.14,52.86]){
 for(const z of [-82,-65,-53,-32,-14,14,32,53,65,82]){
  if(random()<.78)lamp(x,z);
 }
}
for(const z of [-47.35,-38.65,38.65,47.35]){
 for(const x of [-82,-66,-34,-16,16,34,66,82]){
  if(random()<.7)lamp(x,z);
 }
}
[
 [-6.2,7,'RUE DU PONT'],[6.2,-7,'PLACE DU MARCHÉ'],
 [-42.6,-6.4,'RUE DES LILAS'],[42.6,6.4,'ROUTE DE L’EST'],
 [-6.2,48.4,'RUE DE LA GARE'],[6.2,-48.4,'GRANDE RUE']
].forEach(([x,z,text])=>{
 prop(x,z,.16,.16,2.55,'sign',22,g=>{
  cyl(g,0,1.3,0,.04,.059,2.6,M.iron,10);
  box(g,0,2.38,0,1.79,.53,.09,M.iron);
  signFace(g,text,0,2.38,.051,1.74,.5);
 });
});
[
 [-6.16,23,PI/2],[6.16,-23,PI/2],[18,6.1,0],[-18,-6.1,0],
 [31,47.65,0],[-31,-47.65,0],[-53.18,24,PI/2],[53.18,-24,PI/2]
].forEach(a=>bench(...a));
[
 [-8,17],[8,-17],[12,38],[-12,-38],[40,17],[-40,-17],
 [32,35],[-32,-35],[11,57],[-11,-57],[54,37],[-54,-37],
 [-8,68],[8,-68],[20,-9],[-20,9]
].forEach(([x,z])=>{
 crate(x,z,R(.84,1.11));drum(x+1.12,z+.12);
 if(random()<.65)crate(x,z+1.15,.8);
});
cart(-9,24);cart(9,-24);cart(56,15);cart(-56,-15);
fence(-15,38,7);fence(15,-38,7);
fence(-39,19,7,true);fence(39,-19,7,true);
fence(31,13,6);fence(-31,-13,6);
fence(-22,54,7);fence(24,-55,7);

function pole(x,z){
 const p=prop(x,z,.29,.29,6.7,'pole',85,g=>{
  cyl(g,0,3.28,0,.097,.16,6.56,M.bark);
  box(g,0,6.08,0,2.15,.12,.14,M.wood);
  box(g,0,6.48,0,1.75,.12,.14,M.wood);
  for(const side of [-1,1]){
   rod(g,new V(0,5.52,0),new V(side*.81,6.08,0),.043,M.wood);
   for(const y of [6.14,6.55])cyl(g,side*.74,y,0,.065,.065,.19,M.cloth,10);
  }
 });
 p.wires=[];return p;
}
const wireMat=new T.LineBasicMaterial({color:0x302e27});
function connectPoles(a,b){
 for(const off of [-.74,.74]){
  for(const y of [6.16,6.57]){
   const points=[];
   for(let i=0;i<=16;i++){
    const t=i/16;
    points.push(new V(a.x+(b.x-a.x)*t+off,
     y+.14-Math.sin(t*PI)*.62,a.z+(b.z-a.z)*t));
   }
   const line=new T.Line(new T.BufferGeometry().setFromPoints(points),wireMat);
   scene.add(line);a.wires.push(line);b.wires.push(line);
  }
 }
}
for(const x of [-6.54,42.43]){
 let prev=null;
 for(const z of [-88,-66,-45,-22,8,29,51,73,91]){
  const p=pole(x,z);
  if(prev)connectPoles(prev,p);
  prev=p;
 }
}

// ============================================================
// DESTROYABLE ARCHITECTURE
// ============================================================

function building(x,z,w,d,floors){
 const height=floors*3.2;
 const root=group(scene,x,0,z);
 const exterior=group(root),interior=group(root),details=group(root);
 const roof=group(root,0,height,0),structure=group(root);

 const b={
  x,z,w,d,floors,height,root,exterior,interior,details,roof,structure,
  sections:[],permanent:[],windows:[],rubble:[],stairs:null,
  collapsed:false,falling:false,velocity:0,tilt:R(-.24,.24),
  bounds:new T.Box3(
   new V(x-w/2-1,-.3,z-d/2-1),
   new V(x+w/2+1,height+4,z+d/2+1)
  )
 };
 houses.push(b);

 const wallMat=pick([M.plaster,M.cream,M.grayWall,M.brick]);
 const shutters=pick([M.green,M.wood,M.redPaint]);

 function section(lx,ly,lz,sw,sh,sd,type,hp,parent=exterior){
  const s={
   x:x+lx,y:ly,z:z+lz,w:sw,h:sh,d:sd,
   type,hp,maxHP:hp,b,alive:true,collisions:[],panes:[],
   root:group(parent),extra:group(details)
  };
  b.sections.push(s);return s;
 }
 function solid(s,lx,ly,lz,sw,sh,sd){
  const o=obstacle(x+lx,z+lz,sw,sd,sh,s,ly-sh/2);
  if(!s)b.permanent.push(o);
  return o;
 }
 function piece(s,lx,ly,lz,sw,sh,sd,m,collision=false,g=null){
  const o=box(g||(s?s.root:structure),lx,ly,lz,sw,sh,sd,m);
  if(collision)return solid(s,lx,ly,lz,sw,sh,sd);
  return o;
 }

 box(root,0,-.12,0,w+.28,.29,d+.28,M.stone);
 box(root,0,.035,0,w-.24,.045,d-.24,M.timber);

 if(floors===2){
  const sx=-w/2+1.55,sw=1.84,start=2.7,end=-2.7,count=18;
  b.stairs={x:sx,w:sw,start,end,count};

  function slab(lx,lz,width,depth){
   if(width<.03||depth<.03)return;
   box(structure,lx,3.1,lz,width,.2,depth,M.timber);
   solid(null,lx,3.1,lz,width,.2,depth).floor=true;
  }
  const left=sx-sw/2,right=sx+sw/2;
  slab((-w/2+left)/2,0,left+w/2,d);
  slab((right+w/2)/2,0,w/2-right,d);
  slab(sx,(-d/2+end)/2,sw,end+d/2);
  slab(sx,(start+d/2)/2,sw,d/2-start);

  for(let i=0;i<count;i++){
   const sy=(i+1)*3.2/count,sz=start-(i+.5)*(start-end)/count;
   box(structure,sx,sy-.065,sz,sw,.13,.32,M.wood2);
   box(structure,sx,sy-.09,sz+.135,sw,.18,.055,M.wood);
   if(i%3===0)box(structure,sx+sw*.45,sy+.43,sz,.055,.86,.055,M.wood);
  }
  rod(structure,new V(sx+sw*.45,.98,start),
   new V(sx+sw*.45,4.1,end),.05,M.wood);
  for(let i=0;i<9;i++){
   box(structure,right+.04,3.66,end+i*5.4/8,.055,.92,.055,M.wood);
  }
  box(structure,right+.04,4.13,0,.085,.085,5.4,M.wood);
  solid(null,right+.04,3.66,0,.09,.92,5.1);
 }

 function bay(horizontal,face,offset,length,f,door=false,window=true){
  const base=f*3.2,fixed=face*(horizontal?d:w)/2;
  const lx=horizontal?offset:fixed,lz=horizontal?fixed:offset;
  const s=section(lx,base,lz,horizontal?length:.32,3.2,
   horizontal?.32:length,'wall',125);

  function part(a,y,n,width,high,deep,m,collision=false,detail=false){
   return piece(s,horizontal?lx+a:lx+n,base+y,
    horizontal?lz+n:lz+a,horizontal?width:deep,high,
    horizontal?deep:width,m,collision,detail?s.extra:s.root);
  }
  function masonry(a,y,ww,hh){
   if(ww<.01||hh<.01)return;
   return part(a,y,0,ww,hh,.32,wallMat,true);
  }

  if(door){
   const open=1.95,edge=(length-open)/2;
   for(const side of [-1,1]){
    masonry(side*(open/2+edge/2),1.6,edge,3.2);
    part(side*(open/2+.04),1.15,0,.11,2.3,.4,M.wood);
   }
   masonry(0,2.78,open,.84);
   part(0,2.35,0,open+.22,.15,.42,M.wood);
   part(0,.065,face*.24,open+.2,.12,.64,M.stone2);
   if(horizontal){
    piece(s,lx+open*.48,base+1.09,lz-face*.68,
     .075,2.14,1.24,M.wood,false,s.extra);
    for(let j=0;j<3;j++){
     piece(s,lx+open*.48-.045,base+.43+j*.65,lz-face*.68,
      .026,.49,.93,M.wood2,false,s.extra);
    }
    signFace(s.extra,String(12+houses.length*2),lx+1.36,2.06,
     lz+face*.175,.39,.25,face===1?0:PI,'#263c43','#f0e4bc');
   }
  }else if(window){
   const open=Math.min(1.77,length-.64),edge=(length-open)/2;
   for(const side of [-1,1]){
    masonry(side*(open/2+edge/2),1.6,edge,3.2);
   }
   const low=masonry(0,.47,open,.94);
   masonry(0,2.795,open,.81);

   for(const side of [-1,1]){
    part(side*(open/2-.045),1.665,0,.09,1.45,.21,M.wood);
   }
   part(0,1.665,0,.055,1.45,.1,M.wood);
   part(0,1.82,0,open,.065,.12,M.wood);
   part(0,.94,face*.08,open+.29,.115,.52,M.stone2);
   part(0,2.41,face*.06,open+.18,.105,.43,M.wood);

   if(random()<.84){
    for(const side of [-1,1]){
     const a=side*(open/2+.29);
     part(a,1.65,face*.22,.46,1.43,.07,shutters,false,true);
     for(let j=0;j<8;j++){
      part(a,1.06+j*.165,face*.267,.42,.046,.032,shutters,false,true);
     }
    }
   }
   if(random()<.55){
    const pane=box(s.extra,lx,base+1.65,lz,
     horizontal?open:.016,1.31,horizontal?.016:open,M.glass);
    pane.castShadow=false;
    const glass={
     mesh:pane,s,x:x+lx,y:base+1.65,z:z+lz,
     width:open,horizontal,broken:false
    };
    b.windows.push(glass);s.panes.push(glass);
   }
   if(f===0&&low){
    for(const side of [-1,1]){
     covers.push({
      x:x+lx+(horizontal?0:side*.87),
      z:z+lz+(horizontal?side*.87:0),
      b:low,window:true
     });
    }
   }
  }else{
   const wall=masonry(0,1.6,length,3.2);
   if(f===0&&wall)coverPoints(wall);
  }

  if(!door){
   part(0,.17,face*.025,length,.34,.36,M.stone);
   part(0,.1,-face*.2,length,.18,.07,M.wood);
  }
  part(0,3.11,face*.025,length,.18,.4,M.wood);
  bake(s.root);bake(s.extra);
 }

 for(let f=0;f<floors;f++){
  for(let i=0;i<3;i++){
   const xx=-w/2+(i+.5)*w/3,zz=-d/2+(i+.5)*d/3;
   bay(true,1,xx,w/3,f,f===0&&i===1);
   bay(true,-1,xx,w/3,f,f===0&&i===1);
   bay(false,1,zz,d/3,f);
   bay(false,-1,zz,d/3,f,false,!(floors===2&&i===1));
  }
 }

 function partition(lx,lz,sw,sd,f){
  const base=f*3.2;
  const s=section(lx,base,lz,sw,3.08,sd,'partition',68,interior);
  const o=piece(s,lx,base+1.54,lz,sw,3.08,sd,M.cloth,true);
  piece(s,lx,base+.1,lz,sw+.04,.2,sd+.04,M.wood);
  piece(s,lx,base+2.99,lz,sw+.04,.1,sd+.04,M.wood);
  if(!f)coverPoints(o);
  bake(s.root);
 }
 for(let f=0;f<floors;f++){
  const base=f*3.2,rw=w/2-1.14;
  partition(1.14,-d*.30,.14,d*.34,f);
  partition(1.14,d*.30,.14,d*.34,f);
  partition(1.14+rw*.16,0,rw*.32,.16,f);
  partition(w/2-rw*.15,0,rw*.30,.16,f);

  box(structure,1.14,base+2.71,0,.19,.68,d*.27,M.wood);
  for(let j=0;j<4;j++){
   const bz=-d*.36+j*d*.24;
   box(structure,!f&&floors===2?1.2:0,base+2.94,bz,
    !f&&floors===2?w-2.8:w-.3,.15,.15,M.wood);
  }
  if(f===floors-1){
   box(structure,0,base+3.135,0,w-.27,.095,d-.27,M.cloth);
   solid(null,0,base+3.135,0,w-.27,.095,d-.27);
  }
 }

 function furniture(lx,lz,width,depth,high,f,hp,build){
  const base=f*3.2;
  const s=section(lx,base,lz,width,high,depth,'furniture',hp,interior);
  const o=solid(s,lx,base+high/2,lz,width,high,depth);
  if(!f&&high>.72)coverPoints(o);
  const a=(dx,dy,dz,bw,bh,bd,m=M.wood)=>
   piece(s,lx+dx,base+dy,lz+dz,bw,bh,bd,m);
  build(a);bake(s.root);
 }
 function table(lx,lz,f){
  furniture(lx,lz,1.65,.92,.83,f,35,a=>{
   a(0,.79,0,1.73,.095,1,M.wood2);
   for(const i of [-1,1])for(const j of [-1,1]){
    a(i*.7,.39,j*.35,.085,.78,.085);
   }
   a(-.35,.86,.1,.32,.045,.22,M.cloth);
   a(.32,.88,-.12,.2,.13,.18,M.stone2);
  });
 }
 function chair(lx,lz,f,side){
  furniture(lx,lz,.48,.48,.95,f,16,a=>{
   a(0,.46,0,.51,.075,.51,M.wood2);
   for(const i of [-1,1]){
    for(const j of [-1,1])a(i*.19,.235,j*.19,.048,.47,.048);
    a(i*.19,.68,side*.21,.047,.55,.047);
   }
   a(0,.84,side*.21,.46,.16,.055,M.wood2);
  });
 }
 function bed(lx,lz,f){
  furniture(lx,lz,1.6,2.18,.65,f,45,a=>{
   a(0,.29,0,1.6,.27,2.18);
   a(0,.5,0,1.55,.22,2.13,M.cloth);
   a(0,.64,.32,1.57,.1,1.44,M.vest);
   for(const i of [-1,1]){
    a(i*.37,.675,-.73,.64,.145,.42,M.neutral);
    for(const j of [-1,1])a(i*.71,.15,j*.98,.1,.3,.1);
   }
   a(0,.62,-1.065,1.66,.89,.105,M.wood2);
  });
 }
 function cupboard(lx,lz,f){
  furniture(lx,lz,1.51,.58,2.1,f,55,a=>{
   a(0,1.05,0,1.51,2.1,.58);
   a(0,2.115,0,1.61,.095,.66,M.wood2);
   for(const side of [-1,1]){
    a(side*.375,1.1,.3,.715,1.83,.045,M.wood2);
    a(side*.075,1.03,.355,.05,.13,.065,M.steel);
   }
  });
 }
 function books(lx,lz,f){
  furniture(lx,lz,1.55,.42,1.96,f,40,a=>{
   a(0,.97,-.175,1.55,1.94,.075);
   for(const side of [-1,1])a(side*.75,.98,0,.07,1.96,.42);
   for(let i=0;i<5;i++){
    a(0,.15+i*.44,0,1.51,.055,.42);
    if(i<4)for(let j=0;j<10;j++){
     const h=R(.22,.37);
     a(-.62+j*.137,.18+i*.44+h/2,.015,.118,h,.23,
      pick([M.vest,M.redPaint,M.tan,M.gray,M.wood2]));
    }
   }
  });
 }
 function rug(lx,lz,f){
  box(details,lx,f*3.2+(f?.018:.073),lz,2.55,.015,2.65,M.rug);
  for(const side of [-1,1]){
   box(details,lx+side*1.16,f*3.2+(f?.03:.085),lz,.055,.014,2.5,M.tan);
  }
 }

 const east=w/2-2.15;
 table(east,d*.245,0);
 chair(east,d*.245+.83,0,1);
 chair(east,d*.245-.83,0,-1);
 rug(east,d*.245,0);
 books(-1.75,-d/2+.51,0);
 furniture(east,-d/2+.62,1.8,.61,.91,0,42,a=>{
  a(0,.44,0,1.8,.88,.61);
  a(0,.92,0,1.88,.09,.69,M.stone2);
  for(let i=-1;i<=1;i++){
   a(i*.58,.45,.32,.54,.71,.04,M.wood2);
   a(i*.58,.69,.355,.18,.035,.04,M.steel);
  }
 });

 if(floors===1){
  bed(-w/2+1.53,-1.12,0);
  cupboard(-w/2+1.53,d/2-.62,0);rug(-1.6,1.25,0);
 }else{
  bed(east,-d*.245,1);cupboard(east,d/2-.62,1);
  books(-1.35,-d/2+.54,1);rug(east,d*.16,1);
 }

 const slope=.43,half=w/2+.49,rise=half*Math.tan(slope);
 for(const side of [-1,1]){
  box(roof,side*half*.5,rise*.5,0,half/Math.cos(slope),.19,d+1.07,M.roof)
   .rotation.z=-side*slope;
  box(roof,side*half,-.04,0,.15,.26,d+1.04,M.wood);
  box(roof,side*(half+.075),-.16,0,.12,.11,d+1.11,M.iron);
  for(let i=0;i<14;i++){
   box(roof,0,(i+.5)*rise/14,side*d/2,
    w*(1-i/14),rise/14+.014,.23,M.cloth);
  }
  cyl(structure,side*(w/2+.2),height*.5,d/2-.31,.065,.065,height,M.iron,8);
 }
 box(roof,0,rise+.06,0,.25,.21,d+1.15,M.redPaint);
 box(roof,w*.26,1.34,-d*.21,.8,3.32,.82,M.brick);
 box(roof,w*.26,3.03,-d*.21,.98,.19,1,M.stone2);
 box(roof,w*.26,3.145,-d*.21,.59,.055,.59,M.black);

 if(houses.length%3===1){
  signFace(details,pick(['BOULANGERIE','CAFÉ DU PONT','ÉPICERIE']),
   0,2.79,d/2+.19,3.08,.72,0,'#714335','#e9d7ac');
 }
 for(let i=0;i<5;i++){
  const o=obstacle(x+R(-w*.32,w*.32),z+R(-d*.32,d*.32),
   R(1.15,2.08),R(.75,1.37),R(.67,1.18));
  o.active=false;b.rubble.push(o);coverPoints(o);
 }
 b.supports=b.sections.filter(s=>s.type==='wall').length;
 bake(structure);bake(roof);bake(details);
 return b;
}

[
 [-22,-19,12,11,2],[-35,-24,10,12,1],
 [22,-20,12,11,2],[35,-24,10,12,1],
 [-22,20,12,11,2],[-35,24,10,12,1],
 [22,20,12,11,2],[35,24,10,12,1],
 [-66,-29,12,13,2],[-65,21,12,12,1],
 [65,28,12,12,2],[65,-22,12,12,1],
 [-22,63,11,12,2],[24,-64,11,12,2],
 [-24,-64,11,11,1],[24,63,11,11,1]
].forEach(a=>building(...a));

// ============================================================
// BARRIERS AND VEGETATION
// ============================================================

function barrier(x,z,w,d,h=1.32){
 const b=obstacle(x,z,w,d,h),g=sector(x,z);
 box(g,x,h*.45,z,w,h*.9,d,M.concrete);
 for(let i=0;i<8;i++){
  const q=mesh(g,rock,M.stone,x+R(-w*.5,w*.5),h*.9,z+R(-d*.5,d*.5));
  q.scale.set(R(.14,.44),R(.12,.29),R(.15,.46));
 }
 coverPoints(b);
}
[
 [-10,9,6,1.1,1.45],[10,-9,6,1.1,1.45],
 [-10,-9,1.1,6,1.5],[10,9,1.1,6,1.5],
 [-12,31,7,1.1,1.3],[13,31,7,1.1,1.4],
 [-12,-31,7,1.1,1.3],[13,-31,7,1.1,1.4],
 [-42,13,5,1,1.3],[-53,-12,5,1,1.5],
 [42,-13,5,1,1.3],[53,12,5,1,1.5],
 [-8,54,5,1.2,1.4],[8,-54,5,1.2,1.4],
 [-38,52,7,1,1.35],[38,-52,7,1,1.35],
 [60,-5,1.1,7,1.5],[-60,5,1.1,7,1.5]
].forEach(a=>barrier(...a));

function sandbags(x,z,count,rot=false){
 const w=rot?1.1:count*.93,d=rot?count*.93:1.1;
 const b=obstacle(x,z,w,d,1.08);coverPoints(b);
 const g=sector(x,z);
 for(let i=0;i<count;i++){
  for(let j=0;j<3;j++){
   const off=(i-(count-1)/2)*.93+(j%2?.25:0);
   const q=oval(g,x+(rot?0:off),.2+j*.33,z+(rot?off:0),
    .56,.23,.36,M.sand,lowSphere);
   if(rot)q.rotation.y=PI/2;
  }
 }
}
sandbags(-4,6,5);sandbags(4,-6,5);
sandbags(-48,7,7);sandbags(48,-7,7);
sandbags(28,42,6);sandbags(-28,-42,6);
sandbags(15,54,6);sandbags(-15,-54,6);
sandbags(-38,-5,6,true);sandbags(38,5,6,true);

for(let i=0;i<47;i++){
 const a=i/47*TAU,r=R(170,258);
 const q=mesh(scene,new T.ConeGeometry(R(24,58),R(28,68),9),
  pick([M.darkLeaf,M.stone,M.leaf]),Math.sin(a)*r,-6,Math.cos(a)*r);
 if(q.position.z<0&&Math.abs(q.position.x)<160)q.position.x=q.position.x<0?-170:170;
 q.rotation.y=random()*TAU;q.castShadow=false;
}

sectorMap.forEach(s=>{
 bake(s.root);
 const bounds=new T.Box3().setFromObject(s.root);
 streetSectors.push({...s,bounds,center:bounds.getCenter(new V())});
});

const dummy=new T.Object3D();

function instances(geo,m,items,grass=false){
 const sets=new Map(),size=grass?30:48;
 for(const a of items){
  const k=Math.floor(a[0]/size)*4096+Math.floor(a[2]/size);
  if(!sets.has(k))sets.set(k,[]);
  sets.get(k).push(a);
 }
 sets.forEach(list=>{
  const batch=new T.InstancedMesh(geo,m,list.length);
  list.forEach((a,i)=>{
   dummy.position.set(a[0],a[1],a[2]);
   dummy.scale.set(a[3],a[4],a[5]);
   dummy.rotation.set(0,a[6]||0,0);
   dummy.updateMatrix();batch.setMatrixAt(i,dummy.matrix);
  });
  batch.instanceMatrix.setUsage(T.StaticDrawUsage);
  batch.instanceMatrix.needsUpdate=true;
  batch.computeBoundingBox();batch.computeBoundingSphere();
  batch.receiveShadow=true;batch.castShadow=false;
  batch.matrixAutoUpdate=false;batch.updateMatrix();
  scene.add(batch);
  chunks.push({
   batch,bounds:batch.boundingBox.clone(),sphere:batch.boundingSphere.clone(),
   grass,count:list.length
  });
 });
}

const trunks=[],leaves=[[],[],[]],broad=[],grassItems=[];
for(let i=0;i<1000;i++){
 const x=R(-155,155),z=R(-155,155);
 if(roadInfo(x,z)<3.5)continue;
 if(houses.some(b=>Math.abs(x-b.x)<b.w/2+2&&Math.abs(z-b.z)<b.d/2+2))continue;
 if(Math.abs(x)<75&&Math.abs(z)<75&&random()<.75)continue;
 const h=R(5,13),r=R(.14,.29);
 trunks.push([x,h*.3,z,r,h*.62,r]);
 if(Math.abs(x)<90&&Math.abs(z)<90){
  const b=obstacle(x,z,r*2,r*2,h*.6);coverPoints(b);
 }
 const type=Math.floor(random()*3);
 if(random()<.58){
  for(let j=0;j<3;j++){
   const w=h*(.31-j*.052);
   leaves[type].push([x,h*(.51+j*.17),z,w,h*.55,w,random()*TAU]);
  }
 }else{
  for(let j=0;j<4;j++){
   const w=R(1.5,3.14);
   broad.push([x+R(-1.4,1.4),h*.7+R(-1,1),z+R(-1.4,1.4),
    w,w*1.13,w,random()*TAU]);
  }
 }
}

for(let i=0;i<7600;i++){
 const x=R(-115,115),z=R(-115,115);
 if(roadInfo(x,z)<1.8||houseAt(x,z))continue;
 grassItems.push([x,.12,z,R(.07,.23),R(.16,.46),R(.07,.23),random()*TAU]);
}
instances(new T.CylinderGeometry(.65,1,1,5,1,true),M.bark,trunks);
leaves.forEach((list,i)=>instances(new T.ConeGeometry(1,1,6),
 [M.leaf,M.leaf2,M.darkLeaf][i],list));
instances(rock,M.leaf2,broad);
instances(new T.ConeGeometry(1,1,4),M.leaf,grassItems,true);

// ============================================================
// OBJECTIVES
// ============================================================

function marker(){
 const e=document.createElement('div');
 e.className='marker';$('markers').appendChild(e);return e;
}
let front=0;
const objectives=cities.map((title,i)=>({title:title.toUpperCase(),name:'ABCDE'[i],x:[0,-48,0,48,0][i],z:-250*i}));
// Merge street furniture and create low-cost silhouettes for distant destructible buildings.

for(const b of houses){
 const g=b.proxy=group(scene,b.x,0,b.z);
 box(g,0,b.height/2,0,b.w,b.height,b.d,M.stone2);
 box(g,0,b.height+.6,0,b.w+.7,1.2,b.d+.7,M.wood);
 for(let f=0;f<b.floors;f++)for(const a of [-1,1])for(const n of [-3,0,3]){
  box(g,n,1.65+3.2*f,a*b.d/2,1.3,1.6,.08,M.gray);
  box(g,a*b.w/2,1.65+3.2*f,n,.08,1.6,1.3,M.gray);
 }
 bake(g);
}
// Each city has its own building heights, palette, skyline and defensive layout.
const blocks=new Map(),pines=[],logs=[];
function block(material,x,y,z,w,h,d){
 if(!blocks.has(material))blocks.set(material,[]);
 blocks.get(material).push([x,y,z,w,h,d]);
}
for(let i=1;i<5;i++){
 const city=objectives[i],z=city.z;
 for(const offset of [-48,0,48]){
  const st={v:false,c:z+offset,w:offset?7:10};streets.push(st);road(st);
 }
 for(const x of [-79,-60,-36,-14,14,36,60,79])for(const oz of [-62,-35,-15,15,35,62]){
  if(random()<.16)continue;
  const cz=z+oz,w=R(9,12),d=R(10,14),floors=1+Math.floor(random()*[0,3,2,4,5][i]),h=floors*3.3;
  const wall=pick([M.cream,M.grayWall,[null,M.brick,M.plaster,M.stone2,M.brick][i]]);
  block(wall,x,h/2,cz,w,h,d);coverPoints(obstacle(x,cz,w,d,h));
  block(M.wood,x,h+.18,cz,w+.65,.36,d+.65);
  block(M.stone,x+3,h+.85,cz-2,1,1.7,1);
  if(i!==3)for(let k=0;k<4;k++)block(M.roof,x,h+.6+k*.48,cz,w*(1-k*.22),.5,d+.2);
  for(const a of [-1,1]){
   block(M.wood,x,.99,cz+a*d/2,1.55,2,.14);
   for(let j=0;j<floors;j++)for(const n of [-3,0,3]){
    if(n||j)block(M.gray,x+n,1.75+j*3.3,cz+a*d/2,1.4,1.65,.1);
    block(M.gray,x+a*w/2,1.75+j*3.3,cz+n,.1,1.65,1.4);
   }
  }
 }
 for(let j=0;j<100;j++){
  const x=R(-106,106),cz=z+R(78,149),h=R(4,10);
  if(roadInfo(x,cz)<3)continue;
  logs.push([x,h*.25,cz,.45,h*.5,.45]);pines.push([x,h*.7,cz,h*.24,h*.87,h*.24]);obstacle(x,cz,.5,.5,h*.48);
 }
 for(const lane of [-48,0,48])for(const side of [-1,1])for(const oz of [-76,-23,9,28,72]){
  const x=lane+side*R(4,6),cz=z+oz;
  block(M.sand,x,.55,cz,3.6,1.1,1.1);coverPoints(obstacle(x,cz,3.6,1.1,1.1));
 }
}
for(const [material,items] of blocks)instances(new T.BoxGeometry(),material,items);
instances(new T.CylinderGeometry(.65,1,1,6),M.bark,logs);
instances(new T.ConeGeometry(1,1,7),M.darkLeaf,pines);

for(const p of objectives){
 p.owner=-1;p.progress=0;p.contested=false;
 const root=group(scene,p.x,0,p.z);
 cyl(root,0,4,0,.055,.09,8,M.steel);
 cyl(root,0,.22,0,.65,.85,.44,M.stone);
 p.flag=box(root,1.15,7,0,2.3,1.28,.045,M.red);
 p.ring=mesh(root,new T.RingGeometry(11.83,12,64),
  new T.MeshBasicMaterial({
   color:0xd7ceb0,opacity:.36,transparent:true,
   side:T.DoubleSide,depthWrite:false
  }),0,.065,0);
 p.ring.rotation.x=-PI/2;p.ring.castShadow=false;
 p.marker=marker();
}

// ============================================================
// INFANTRY MODELS
// ============================================================

function rifle(parent,detailed=true){
 const g=group(parent);
 box(g,0,0,-.16,.085,.09,.33,M.rifle);
 box(g,0,.045,-.17,.09,.03,.35,M.steel);
 barrel(g,0,.01,-.45,.042,.28,M.wood);
 barrel(g,0,.01,-.68,.015,.25,M.steel);
 barrel(g,0,.01,-.8,.024,.075,M.black);
 box(g,0,-.005,.15,.075,.12,.28,M.wood).rotation.x=-.06;
 box(g,0,.03,.08,.08,.06,.2,M.rifle);
 box(g,0,-.117,-.047,.055,.16,.075,M.wood).rotation.x=-.27;
 box(g,0,-.127,-.182,.065,.19,.087,M.rifle).rotation.x=.105;
 box(g,0,-.223,-.2,.076,.02,.095,M.black);

 if(detailed){
  for(let i=0;i<10;i++)barrel(g,0,.01,-.338-i*.024,.045,.009,M.steel);
  for(const side of [-1,1]){
   for(let j=0;j<3;j++)box(g,side*.035,-.13,-.209+j*.025,.005,.15,.008,M.steel);
  }
  mesh(g,new T.TorusGeometry(.033,.005,8,24),M.steel,0,.133,-.08);
 }
 box(g,0,.095,-.12,.085,.032,.11,M.black);
 for(const side of [-1,1])box(g,side*.037,.134,-.12,.011,.065,.07,M.steel);
 box(g,0,.166,-.12,.084,.012,.07,M.black);
 box(g,0,.09,-.75,.012,.06,.012,M.black);
 return g;
}

function soldierModel(team,far=false){
 const root=group(null),hips=group(root,0,.86,0);
 const chest=group(hips,0,.255,0),head=group(hips,0,.715,-.015);
 const arms=group(chest);

 hips.name='hips';chest.name='chest';head.name='head';arms.name='arms';
 const cloth=team===1?M.olive:M.gray,vest=team===1?M.vest:M.vest2;
 const mark=team===1?M.blue:M.red,geo=far?lowSphere:sphere;
 const shape=(g,x,y,z,w,h,d,m)=>oval(g,x,y,z,w,h,d,m,geo);

 shape(hips,0,.017,0,.205,.153,.145,cloth);
 shape(chest,0,.092,0,.247,.326,.156,cloth);
 shape(chest,0,.07,-.015,.255,.265,.172,vest);
 shape(chest,0,.1,.156,.222,.266,.111,vest);

 if(!far){
  for(let j=-1;j<=1;j++){
   cap(chest,j*.109,.02,-.175,.052,.085,M.pouch).scale.z=.72;
   shape(chest,j*.109,.09,-.196,.055,.023,.03,M.tan);
  }
  for(const side of [-1,1]){
   cap(chest,side*.141,.205,-.123,.029,.192,M.tan).rotation.z=side*.16;
   shape(chest,side*.219,.231,0,.102,.123,.113,cloth);
   shape(chest,side*.255,.212,-.06,.046,.044,.035,mark);
   cap(hips,side*.208,.021,.016,.048,.108,M.pouch);
  }
  shape(chest,0,.16,.229,.18,.171,.062,M.pouch);
  cyl(hips,0,.555,0,.085,.099,.162,cloth);
 }

 shape(head,0,.009,-.006,.142,.182,.143,M.skin);
 shape(head,0,-.067,-.032,.125,.111,.116,M.skin);

 if(!far){
  shape(head,0,-.015,-.146,.023,.04,.033,M.skin);
  for(const side of [-1,1]){
   shape(head,side*.14,-.008,.005,.029,.048,.025,M.skin);
   shape(head,side*.059,.016,-.138,.028,.009,.008,M.boot);
   shape(head,side*.059,.041,-.13,.034,.007,.009,M.boot);
   cap(head,side*.12,-.056,-.07,.009,.119,vest).rotation.z=side*.23;
  }
  shape(head,0,-.077,-.136,.043,.007,.009,M.boot);
 }
 shape(head,0,.112,.012,.177,.133,.187,vest);
 shape(head,0,.052,.004,.19,.019,.205,vest);
 if(!far){
  cyl(head,0,.077,.012,.161,.184,.06,vest,24);
  shape(head,0,.083,-.167,.054,.022,.018,M.tan);
 }

 for(const side of [-1,1]){
  const thigh=group(hips,side*.111,-.015,0);
  const shin=group(thigh,0,-.406,0);
  thigh.name=side<0?'thighL':'thighR';
  shin.name=side<0?'shinL':'shinR';

  if(far){
   shape(thigh,0,-.194,0,.104,.25,.105,cloth);
   shape(shin,0,-.158,0,.084,.21,.09,cloth);
  }else{
   cap(thigh,0,-.194,0,.104,.22,cloth);
   shape(thigh,side*.071,-.187,.006,.059,.108,.092,vest);
   shape(thigh,0,-.351,-.043,.101,.105,.094,cloth);
   cap(shin,0,-.158,0,.084,.189,cloth);
   shape(shin,0,-.012,-.07,.09,.107,.045,vest);
   cyl(shin,0,-.267,0,.095,.1,.092,M.boot);
  }
  shape(shin,0,-.337,-.04,.1,.085,.15,M.boot);
  shape(shin,0,-.388,-.047,.103,.032,.158,M.black);
 }
 if(far){
  for(const side of [-1,1]){
   shape(arms,side*.186,.125,-.19,.093,.115,.278,cloth).rotation.x=.3;
  }
  box(arms,.04,.16,-.42,.08,.09,.57,M.rifle);
  box(arms,.04,.16,-.8,.023,.023,.24,M.steel);
 }else{
  limb(arms,new V(-.228,.235,0),new V(-.308,-.027,-.22),.084,cloth);
  limb(arms,new V(-.308,-.027,-.22),new V(-.081,.1,-.54),.07,cloth);
  limb(arms,new V(.228,.235,0),new V(.301,-.008,-.185),.085,cloth);
  limb(arms,new V(.301,-.008,-.185),new V(.075,.075,-.247),.071,cloth);
  shape(arms,-.081,.101,-.54,.061,.066,.078,M.glove);
  shape(arms,.075,.075,-.247,.063,.06,.071,M.glove);
  const gun=rifle(arms,false);gun.position.set(.037,.159,-.231);
  gun.scale.setScalar(.89);
 }
 return bake(root);
}

const infantryTemplates=[
 soldierModel(1),soldierModel(-1),soldierModel(1,true),soldierModel(-1,true)
];

const weapon=group(viewScene);
rifle(weapon,true);
const leftArm=group(weapon,-.044,-.045,-.45);
const rightArm=group(weapon,.021,-.105,-.032);
limb(leftArm,new V(-.015,-.02,.032),new V(-.23,-.25,.34),.066,M.olive);
oval(leftArm,0,0,0,.055,.052,.075,M.glove);
for(let i=0;i<4;i++){
 cap(leftArm,.033,.006,-.044+i*.026,.012,.043,M.glove).rotation.z=.8;
}
oval(leftArm,-.009,.039,.033,.021,.024,.043,M.glove);
limb(rightArm,new V(.012,-.04,.02),new V(.19,-.25,.18),.07,M.olive);
oval(rightArm,0,0,0,.05,.068,.064,M.glove);
for(let i=0;i<4;i++){
 oval(rightArm,.022,-.03+i*.019,-.049,.035,.011,.017,M.glove);
}
bake(weapon);
const muzzle=oval(weapon,0,.01,-.89,.052,.055,.14,M.flame);
muzzle.visible=false;
const muzzleLight=new T.PointLight(0xffaa4b,0,2);
muzzleLight.position.set(0,.04,-.75);
weapon.add(muzzleLight);
weapon.traverse(o=>{
 if(o.isMesh){o.castShadow=false;o.receiveShadow=false}
});

// ============================================================
// ARMORED VEHICLE MODELS
// ============================================================

function armor(parent,coords,height,y,m){
 const shape=new T.Shape();
 shape.moveTo(...coords[0]);
 for(let i=1;i<coords.length;i++)shape.lineTo(...coords[i]);
 shape.closePath();
 const geo=new T.ExtrudeGeometry(shape,{
  depth:height,bevelEnabled:true,bevelSize:.08,
  bevelThickness:.07,bevelSegments:2
 });
 const o=mesh(parent,geo,m,0,y,0);o.rotation.x=-PI/2;
 return o;
}

function tankModel(team){
 const root=group(null),hull=group(root);
 const turret=group(root,0,1.52,0),gun=group(turret,0,.48,-1.1);
 hull.name='hull';turret.name='turret';gun.name='gun';
 const paint=team===1?M.ally:M.enemy,trim=team===1?M.vest:M.vest2;
 const mark=team===1?M.blue:M.red;

 armor(hull,[
  [-1.52,-2.48],[-1.22,-2.9],[1.22,-2.9],[1.52,-2.48],
  [1.52,2.25],[1.16,2.86],[-1.16,2.86],[-1.52,2.25]
 ],.7,.61,paint);
 armor(hull,[
  [-1.43,-2.28],[1.43,-2.28],[1.43,2.13],
  [1.08,2.68],[-1.08,2.68],[-1.43,2.13]
 ],.24,1.25,paint);
 box(hull,0,1.18,-2.55,2.78,.29,1.04,paint).rotation.x=.42;

 for(const side of [-1,1]){
  box(hull,side*1.56,.69,0,.65,1.02,5.05,M.rubber);
  for(let i=0;i<7;i++){
   const z=-2.29+i*.763;
   cyl(hull,side*1.86,.62,z,.393,.393,.19,M.rubber,20).rotation.z=PI/2;
   cyl(hull,side*1.97,.62,z,.308,.308,.07,trim,18).rotation.z=PI/2;
   cyl(hull,side*2.02,.62,z,.109,.109,.07,M.steel,14).rotation.z=PI/2;
  }
  for(let i=0;i<20;i++){
   const z=-2.46+i*.258;
   box(hull,side*1.65,.17,z,.75,.19,.16,M.black);
   box(hull,side*1.65,1.19,z,.75,.14,.16,M.rifle);
  }
  for(const end of [-1,1]){
   for(let i=0;i<7;i++){
    const a=-PI/2+i*PI/6;
    box(hull,side*1.62,.68+Math.sin(a)*.51,
     end*(2.47+Math.cos(a)*.47),.7,.18,.15,M.rifle).rotation.x=-end*a;
   }
  }
  for(let i=0;i<6;i++){
   box(hull,side*1.88,1.19,-2.12+i*.846,.22,.55,.77,paint);
  }
  box(hull,side*2.005,1.21,1.26,.035,.2,.61,mark);
  oval(hull,side*1.04,1.34,-2.79,.17,.14,.14,M.steel);
  oval(hull,side*1.04,1.35,-2.88,.128,.107,.07,M.neutral);
 }
 for(let i=0;i<10;i++)box(hull,0,1.552,2.35-i*.086,2.05,.04,.045,M.black);

 cyl(turret,0,.055,0,1.31,1.4,.2,M.steel,28);
 armor(turret,[
  [-1.43,-1.05],[-1.11,-1.4],[1.11,-1.4],[1.43,-1.05],
  [1.43,.46],[.8,1.5],[-.8,1.5],[-1.43,.46]
 ],.64,.14,paint);

 for(const side of [-1,1]){
  box(turret,side*1.06,.48,-.97,.58,.51,1.12,paint).rotation.y=-side*.5;
  for(let j=0;j<4;j++){
   cyl(turret,side*1.34,.79,-.52+j*.16,.069,.069,.31,M.rifle)
    .rotation.z=-side*.63;
  }
 }
 cyl(turret,.49,.89,.35,.43,.45,.14,trim,24);
 cyl(turret,.49,.99,.35,.37,.38,.08,paint,24);
 box(turret,-.55,.91,-.21,.44,.29,.42,M.rifle);
 cyl(turret,-.95,1.71,.93,.012,.03,1.92,M.black,7);
 oval(gun,0,0,-.16,.53,.41,.54,trim);
 barrel(gun,0,0,-2.25,.132,4.3,M.rifle);
 barrel(gun,0,0,-1.32,.209,1.95,paint);
 barrel(gun,0,0,-2.4,.18,.43,trim);
 barrel(gun,0,0,-3.35,.15,1.41,paint);
 barrel(gun,0,0,-4.31,.179,.48,M.rifle);
 barrel(gun,0,0,-4.56,.137,.04,M.black);
 for(let i=0;i<6;i++)barrel(gun,0,0,-.64-i*.26,.216,.04,trim);
 return bake(root);
}
const tankTemplates=[tankModel(1),tankModel(-1)];

// ============================================================
// BATTLE STATE
// ============================================================

let state='menu',deployment='infantry';
let player=null,playerSquad=null;
let yaw=0,pitch=0,aiming=false,firing=false,aim=0,kick=0;
let shake=0,flashTime=0,damageTime=0,hitTime=0,noticeTime=0;
let deadTimer=0,repair=0,steps=0,blue=100,red=0,kills=0;
let scoreClock=0,artilleryClock=17,gameTime=0;
const keys=Object.create(null);
const names=['MILLER','WALKER','HAYES','COLE','REED'];

function announce(text,time=1.7){
 $('notice').textContent=text;noticeTime=time;
}
function feed(text){
 const e=document.createElement('div');
 e.className='event';e.textContent=text;$('feed').prepend(e);
 while($('feed').children.length>5)$('feed').lastChild.remove();
 setTimeout(()=>e.remove(),4100);
}
function rig(root){
 return {
  root,hips:root.getObjectByName('hips'),chest:root.getObjectByName('chest'),
  head:root.getObjectByName('head'),arms:root.getObjectByName('arms'),
  thighs:[root.getObjectByName('thighL'),root.getObjectByName('thighR')],
  shins:[root.getObjectByName('shinL'),root.getObjectByName('shinR')]
 };
}

// Individual perception state. No globally shared enemy coordinates.
function resetMind(s){
 Object.assign(s,{
  target:null,candidate:null,detection:0,identified:false,
  visual:false,lastSeen:null,lastSeenTime:-100,
  heard:null,heardTime:-100,heardStrength:0,
  report:null,reportTime:-100,reportDue:0,
  suspicion:0,reaction:0,aimTime:0,alert:0,
  lookYaw:s.yaw,lookPitch:0,scanGoal:0,scanTime:R(.4,2),
  glance:0,scanBias:R(-.2,.2),weaponReady:0,
  suppression:0,morale:R(.82,1),panic:0,
  cover:null,coverTime:0,peek:0,flankGoal:null,flankTime:0,
  think:R(0,.18),sightElapsed:0,communicate:0,
  searchGoal:null,searchTime:0,
  footTimer:R(0,.4),gunFlash:0,
  burst:0,burstPause:0,flinch:0,
  state:'PATROLLING',path:[],pathTimer:0,
  heardSerial:0,aiDelay:R(0,.04),aiElapsed:0,
  skill:R(.86,1.12),attention:R(.88,1.12)
 });
}

function makeSoldier(team,squad,x,z,index){
 const near=infantryTemplates[team===1?0:1].clone(true);
 const far=infantryTemplates[team===1?2:3].clone(true);
 scene.add(near,far);near.visible=far.visible=false;
 const s={
  id:soldiers.length,kind:'soldier',team,squad,index,name:names[index],
  models:[rig(near),rig(far)],pos:new V(x,0,z),
  hp:100,alive:true,vehicle:null,yaw:team===1?0:PI,pitch:0,
  speed:0,walk:R(0,TAU),crouch:0,ammo:30,reserve:150,
  reload:0,cooldown:0,recoil:0,respawn:0,
  jump:0,vy:0,smoothY:0,animationTime:0,
  marker:team===1?marker():null
 };
 resetMind(s);
 soldiers.push(s);squad.members.push(s);return s;
}
function makeSquad(team,x,z,task,isPlayer=false){
 const q={
  team,members:[],task,player:isPlayer,
  order:isPlayer?'FOLLOW':'ASSAULT',destination:new V(),
  boardTank:null,timer:0,spawnX:x,spawnZ:z
 };
 squads.push(q);
 for(let i=0;i<5;i++){
  makeSoldier(team,q,x+(i%2===0?1:-1)*Math.ceil(i/2)*1.5,
   z+Math.floor(i/2)*1.6,i);
 }
 return q;
}
function makeTank(team,x,z,ai=false){
 const root=tankTemplates[team===1?0:1].clone(true);
 root.position.set(x,0,z);scene.add(root);
 const t={
  kind:'tank',team,root,pos:root.position,
  turret:root.getObjectByName('turret'),gun:root.getObjectByName('gun'),
  ai,crew:[],alive:true,hp:100,engine:100,leftTrack:100,rightTrack:100,
  turretHealth:100,speed:0,yaw:team===1?0:PI,turretYaw:team===1?0:PI,
  pitch:0,reload:0,reloadMax:3.1,recoil:0,burning:false,burnTime:0,
  smokeTime:0,target:null,think:0,task:team===1?0:2,
  marker:marker(),stuck:0,avoid:0,engineNoise:0,
  observed:null,lastSeen:null,memory:0,identify:0,
  scanTime:0,scanAngle:0,aimTime:0,visual:false
 };
 root.rotation.y=-t.yaw;tanks.push(t);return t;
}

playerSquad=makeSquad(1,0,72,1,true);
player=playerSquad.members[0];
makeSquad(1,-45,72,0);
makeSquad(1,45,72,2);
makeSquad(-1,0,-72,1);
makeSquad(-1,-45,-72,0);
makeSquad(-1,45,-72,2);

const personalTank=makeTank(1,5,72);
const alliedTank=makeTank(1,-47,64,true);
const enemyTank=makeTank(-1,47,-64,true);
const alliedCrew=makeSquad(1,-47,65,0);
const enemyCrew=makeSquad(-1,47,-65,2);

function playerPos(){return player.vehicle?player.vehicle.pos:player.pos}
function eye(s){
 return new V(s.pos.x,s.pos.y+1.59-s.crouch*.52+s.jump,s.pos.z);
}
function center(e){
 return e.kind==='tank'?new V(e.pos.x,1.45,e.pos.z):
  new V(e.pos.x,e.pos.y+1.19-e.crouch*.39+e.jump,e.pos.z);
}

// ============================================================
// GAME AUDIO AND AI SOUND EVENTS
// ============================================================

let audio=null,noiseBuffer=null;

function initAudio(){
 if(!audio){
  const AC=window.AudioContext||window.webkitAudioContext;
  if(!AC)return;
  audio=new AC();
  noiseBuffer=audio.createBuffer(1,audio.sampleRate*2,audio.sampleRate);
  const data=noiseBuffer.getChannelData(0);
  for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;
 }
 audio.resume();
}
function noise(length,volume,freq,delay=0){
 if(!audio||volume<.001)return;
 const time=audio.currentTime+delay;
 const src=audio.createBufferSource();
 const filter=audio.createBiquadFilter(),gain=audio.createGain();
 src.buffer=noiseBuffer;filter.type='lowpass';filter.frequency.value=freq;
 gain.gain.setValueAtTime(volume,time);
 gain.gain.exponentialRampToValueAtTime(.0001,time+length);
 src.connect(filter);filter.connect(gain);gain.connect(audio.destination);
 src.start(time);src.stop(time+length);
}
function tone(a,b,length,volume,type='sine'){
 if(!audio)return;
 const time=audio.currentTime;
 const src=audio.createOscillator(),gain=audio.createGain();
 src.type=type;src.frequency.setValueAtTime(a,time);
 src.frequency.exponentialRampToValueAtTime(b,time+length);
 gain.gain.setValueAtTime(volume,time);
 gain.gain.exponentialRampToValueAtTime(.0001,time+length);
 src.connect(gain);gain.connect(audio.destination);
 src.start(time);src.stop(time+length);
}
function boom(v){
 noise(1.35,.4*v,380);noise(.35,.3*v,2200);
 tone(115,24,.51,.31*v,'triangle');
}
function gunSound(s){
 const d=dist(s.pos,playerPos());if(d>110)return;
 const v=s===player?.78:clamp(5/Math.max(1,d),.02,.25);
 noise(.18,.35*v,4200);noise(.4,.14*v,740,.03);
 tone(155,35,.16,.22*v,'triangle');
 if(s===player&&houseAt(s.pos.x,s.pos.z)){
  noise(.15,.095,1800,.05);noise(.26,.048,950,.115);
 }
}

// Sound events only store a snapshot at the time of the noise.
// A listening soldier never gets a live reference to the source.
const sounds=[];
let soundSerial=0,hearingChecks=0,visionChecks=0;

function emitSound(p,radius,team,type,power=1){
 sounds.push({
  id:++soundSerial,
  x:p.x,y:Math.max(.3,p.y||0),z:p.z,
  radius,team,type,power,time:gameTime
 });
 if(sounds.length>100)sounds.shift();
}
function updateSounds(){
 while(sounds.length&&gameTime-sounds[0].time>.9)sounds.shift();
}

// ============================================================
// MOVEMENT
// ============================================================

function stairHeight(b,x,z,old){
 const s=b.stairs,lx=x-b.x,lz=z-b.z;
 if(Math.abs(lx-s.x)<s.w/2&&lz>=s.end&&lz<=s.start){
  return Math.ceil(clamp((s.start-lz)/(s.start-s.end),0,1)*s.count)*3.2/s.count;
 }
 return old>1.65?3.2:0;
}
function moveEntity(e,dx,dz,r){
 const p=e.pos,ox=p.x,oz=p.z;
 const infantry=e.kind==='soldier';
 const count=Math.max(1,Math.ceil(Math.max(Math.abs(dx),Math.abs(dz))/.18));

 function attempt(x,z){
  let y=p.y;
  if(infantry){
   const b=houseAt(x,z);
   if(b&&b.stairs){
    y=stairHeight(b,x,z,p.y);
    if(Math.abs(y-p.y)>.39)return;
   }else{
    if(p.y>.4)return;
    y=0;
   }
  }
  if(!infantry&&Math.abs(e.speed)>3){
   for(const q of props){
    if(!q.alive||q.type==='pole')continue;
    if(Math.abs(q.x-x)<q.w/2+r&&Math.abs(q.z-z)<q.d/2+r){
     destroyPart(q);e.speed*=.84;
    }
   }
  }
  if(blocked(x,z,r,y,infantry?1.72-e.crouch*.38:2.6))return;
  if(y<2.3){
   for(const t of tanks){
    if(e===t||e.vehicle===t)continue;
    const next=(x-t.pos.x)**2+(z-t.pos.z)**2;
    const old=(p.x-t.pos.x)**2+(p.z-t.pos.z)**2;
    if(next<(r+1.94)**2&&next<=old)return;
   }
  }
  p.set(x,y,z);
 }
 for(let i=0;i<count;i++){
  if(dx)attempt(p.x+dx/count,p.z);
  if(dz)attempt(p.x,p.z+dz/count);
 }
 return Math.hypot(p.x-ox,p.z-oz);
}

// ============================================================
// ACCELERATED RAYCASTS
// ============================================================

function rayBox(o,d,x1,y1,z1,x2,y2,z2,max){
 let near=0,far=max;
 if(Math.abs(d.x)<.000001){
  if(o.x<x1||o.x>x2)return Infinity;
 }else{
  let a=(x1-o.x)/d.x,b=(x2-o.x)/d.x;
  if(a>b){const q=a;a=b;b=q}
  near=Math.max(near,a);far=Math.min(far,b);
 }
 if(near>far)return Infinity;
 if(Math.abs(d.y)<.000001){
  if(o.y<y1||o.y>y2)return Infinity;
 }else{
  let a=(y1-o.y)/d.y,b=(y2-o.y)/d.y;
  if(a>b){const q=a;a=b;b=q}
  near=Math.max(near,a);far=Math.min(far,b);
 }
 if(near>far)return Infinity;
 if(Math.abs(d.z)<.000001){
  if(o.z<z1||o.z>z2)return Infinity;
 }else{
  let a=(z1-o.z)/d.z,b=(z2-o.z)/d.z;
  if(a>b){const q=a;a=b;b=q}
  near=Math.max(near,a);far=Math.min(far,b);
 }
 return near<=far&&far>=0?near:Infinity;
}

function worldTrace(o,d,max=230){
 let length=max,wall=null;
 if(d.y<-.00001){
  const t=-o.y/d.y;
  if(t>0&&t<length)length=t;
 }
 let ix=bin(o.x),iz=bin(o.z);
 const sx=Math.sign(d.x),sz=Math.sign(d.z);
 const stepX=sx?BIN/Math.abs(d.x):Infinity;
 const stepZ=sz?BIN/Math.abs(d.z):Infinity;
 let nextX=sx?((ix+(sx>0?1:0))*BIN-o.x)/d.x:Infinity;
 let nextZ=sz?((iz+(sz>0?1:0))*BIN-o.z)/d.z:Infinity;
 const id=++queryID;

 for(let i=0;i<140;i++){
  const list=bins.get(binID(ix,iz));
  if(list){
   for(const b of list){
    if(!b.active||b.stamp===id)continue;
    b.stamp=id;rayTests++;
    const t=rayBox(o,d,b.x1,b.bottom,b.z1,b.x2,b.top,b.z2,length);
    if(t<length){wall=b;length=t}
   }
  }
  if(Math.min(nextX,nextZ)>length)break;
  if(nextX<nextZ){ix+=sx;nextX+=stepX}
  else if(nextZ<nextX){iz+=sz;nextZ+=stepZ}
  else{ix+=sx;iz+=sz;nextX+=stepX;nextZ+=stepZ}
 }
 return {distance:length,wall};
}

function tankRay(t,o,d,max){
 const co=Math.cos(t.yaw),si=Math.sin(t.yaw);
 const dx=o.x-t.pos.x,dz=o.z-t.pos.z;
 const lo=new V(dx*co+dz*si,o.y,-dx*si+dz*co);
 const ld=new V(d.x*co+d.z*si,d.y,-d.x*si+d.z*co);
 return rayBox(lo,ld,-1.94,.12,-2.72,1.94,2.42,2.72,max);
}

function sight(a,b,ignore=null,target=null){
 const d=b.clone().sub(a),len=d.length();
 if(len<.01)return true;
 d.normalize();
 if(worldTrace(a,d,len).distance<len-.045)return false;

 for(const t of tanks){
  if(t===ignore||t===target||ignore?.vehicle===t)continue;
  if(tankRay(t,a,d,len)<len-.05)return false;
 }
 return true;
}

function trace(o,d,ignore,max=230){
 const base=worldTrace(o,d,max);
 let len=base.distance,wall=base.wall,target=null,head=false;

 for(const t of tanks){
  if(t===ignore||ignore?.vehicle===t)continue;
  const q=tankRay(t,o,d,len);
  if(q<len){len=q;target=t;wall=null}
 }
 for(const s of soldiers){
  if(!s.alive||s===ignore||s.vehicle)continue;
  const p=s.pos,y=p.y+s.jump,h=1.78-s.crouch*.49;
  const q=rayBox(o,d,p.x-.265,y+.05,p.z-.235,p.x+.265,y+h,p.z+.235,len);
  if(q<len){
   len=q;target=s;wall=null;head=o.y+d.y*q>y+h-.34;
  }
 }
 return {distance:len,wall,target,head,point:o.clone().addScaledVector(d,len)};
}

// ============================================================
// PATHFINDING
// ============================================================

const N=192, rows=1192;
const nav=new Uint8Array(N*rows);
const visited=new Int32Array(N*rows),previous=new Int32Array(N*rows);
const queue=new Int32Array(N*rows);
let searchID=0,navClock=0,pathBudget=1;
const cellX=i=>i%N-95.5;
const cellZ=i=>Math.floor(i/N)-1095.5;
function cellAt(x,z){
 return clamp(Math.floor(z+1096),0,rows-1)*N+clamp(Math.floor(x+96),0,N-1);
}
function onStairs(x,z){
 const b=houseAt(x,z);if(!b||!b.stairs)return false;
 const st=b.stairs;
 return Math.abs(x-b.x-st.x)<st.w*.54&&z-b.z<st.start&&z-b.z>st.end;
}
function rebuildNav(){
 nav.fill(0);
 for(let i=0;i<nav.length;i++){
  if(Math.abs(cellX(i))>93.5||cellZ(i)>93.5||cellZ(i)<-1093.5)nav[i]=1;
 }
 for(const b of obstacles){
  if(!b.active||b.bottom>=1.72||b.top<=.075)continue;
  const x1=clamp(Math.floor(b.x1+95.1),0,N-1);
  const x2=clamp(Math.ceil(b.x2+95.9),0,N-1);
  const z1=clamp(Math.floor(b.z1+1095.1),0,rows-1);
  const z2=clamp(Math.ceil(b.z2+1095.9),0,rows-1);

  for(let z=z1;z<=z2;z++){
   for(let x=x1;x<=x2;x++){
    const xx=x-95.5,zz=z-1095.5;
    const dx=xx-clamp(xx,b.x1,b.x2),dz=zz-clamp(zz,b.z1,b.z2);
    if(dx*dx+dz*dz<.36*.36)nav[z*N+x]=1;
   }
  }
 }
 for(const b of houses){
  if(b.collapsed||!b.stairs)continue;
  const st=b.stairs;
  for(let z=-3;z<=3;z++){
   for(let x=-1;x<=1;x++){
    const i=cellAt(b.x+st.x+x,b.z+z);
    if(onStairs(cellX(i),cellZ(i)))nav[i]=1;
   }
  }
 }
 navDirty=false;navClock=1.3;
}
function nearestCell(p){
 const start=cellAt(p.x,p.z);
 if(!nav[start])return start;
 let best=start,score=Infinity;
 for(let z=-4;z<=4;z++){
  for(let x=-4;x<=4;x++){
   const i=start+z*N+x;
   if(i<0||i>=nav.length||nav[i])continue;
   const d=(cellX(i)-p.x)**2+(cellZ(i)-p.z)**2;
   if(d<score){best=i;score=d}
  }
 }
 return best;
}
function pathfind(from,to){
 const start=nearestCell(from),goal=nearestCell(to);
 if(start===goal)return [to.clone()];
 const id=++searchID;
 let head=0,tail=0;
 visited[start]=id;previous[start]=-1;queue[tail++]=start;
 function add(i,parent){
  if(i<0||i>=nav.length||nav[i]||visited[i]===id)return;
  visited[i]=id;previous[i]=parent;queue[tail++]=i;
 }
 while(head<tail){
  const i=queue[head++];
  if(i===goal)break;
  const x=i%N;
  if(x>0)add(i-1,i);
  if(x<N-1)add(i+1,i);
  add(i-N,i);add(i+N,i);
 }
 if(visited[goal]!==id)return [];
 const path=[new V(cellX(goal),0,cellZ(goal))];
 let index=goal,lastDir=goal-previous[goal];
 while(index!==start&&index!==-1){
  const parent=previous[index];if(parent===-1)break;
  const delta=index-parent;
  if(delta!==lastDir)path.push(new V(cellX(index),0,cellZ(index)));
  lastDir=delta;index=parent;
 }
 path.reverse();
 if(!blocked(to.x,to.z,.35))path.push(to.clone());
 return path;
}
function clearWalk(a,b){
 const n=Math.ceil(dist(a,b)/.55);
 for(let i=1;i<=n;i++){
  const t=i/n,x=a.x+(b.x-a.x)*t,z=a.z+(b.z-a.z)*t;
  if(blocked(x,z,.36)||onStairs(x,z))return false;
 }
 return true;
}
rebuildNav();

// ============================================================
// EFFECTS AND DESTRUCTION
// ============================================================

const fragments=[],smoke=[],flashes=[],rubbleVisuals=[],scorches=[];
const fragmentPool=[],smokePool=[],flashPool=[];
const smokeClouds=[];

function fragment(p,v,size,m,life=1.2,stay=false){
 if(fragments.length>=[70,135,210][quality])return;
 const o=fragmentPool.pop()||new T.Mesh(rock,m);
 o.material=m;o.visible=true;o.position.copy(p);o.rotation.set(0,0,0);
 o.scale.set(size*R(.6,1.3),size*R(.6,1.3),size*R(.6,1.3));
 if(!o.parent)scene.add(o);
 fragments.push({o,v,size,life,stay});
}
function smokePuff(p,size,life,color=0x464942,opacity=.5){
 if(smoke.length>=[36,72,115][quality])return;
 let o=smokePool.pop();
 if(!o){
  o=new T.Sprite(new T.SpriteMaterial({
   map:smokeMap,transparent:true,depthWrite:false
  }));
  scene.add(o);
 }
 o.visible=true;o.material.color.set(color);
 o.material.opacity=opacity;o.position.copy(p);o.scale.setScalar(size);
 smoke.push({o,size,life,total:life,opacity,
  v:new V(R(-.4,.65),R(.7,1.7),R(-.4,.4))});
}
function flash(p,size=.2,life=.065){
 const o=flashPool.pop()||new T.Mesh(lowSphere,M.flame);
 o.geometry=lowSphere;o.material=M.flame;o.visible=true;
 o.position.copy(p);o.scale.setScalar(size);
 if(!o.parent)scene.add(o);
 flashes.push({o,life});
}
function tracer(a,b){
 const d=b.clone().sub(a),len=d.length();if(len<.12)return;
 const o=flashPool.pop()||new T.Mesh(cube,M.tracer);
 o.geometry=cube;o.material=M.tracer;o.visible=true;
 o.position.copy(a).lerp(b,.5);o.scale.set(.012,.012,len);
 o.quaternion.setFromUnitVectors(new V(0,0,1),d.normalize());
 if(!o.parent)scene.add(o);
 flashes.push({o,life:.045});
}

function explosion(p,large=false){
 const d=dist(p,playerPos());
 emitSound(p,150,0,'explosion',1.35);
 smokeClouds.push({
  p:p.clone(),r:large?3.6:2.2,life:large?3.8:1.8
 });
 if(smokeClouds.length>24)smokeClouds.shift();

 for(const s of soldiers){
  if(!s.alive||s.vehicle)continue;
  const range=dist(s.pos,p);
  if(range<18){
   s.suppression=Math.min(2.5,s.suppression+(1-range/18)*1.4);
   s.flinch=Math.max(s.flinch,.18);
  }
 }
 if(d<125){
  for(let i=0;i<(large?23:11);i++){
   fragment(p,new V(R(-6,6),R(1,9),R(-6,6)),R(.07,large?.6:.31),
    pick([M.fire,M.flame,M.stone,M.burned]),R(.25,1.2));
  }
  flash(p,large?3.7:1.5,.16);
  for(let i=0;i<(large?7:3);i++){
   smokePuff(p.clone().add(new V(R(-1,1),R(0,1),R(-1,1))),
    large?4.7:2.7,R(2,5),large?0x272b28:0x786c59,.65);
  }
 }
 if(p.y<1.25){
  scorches.push(stain(p.x,p.z,large?7:4.7));
  if(scorches.length>55)remove(scorches.shift());
  if(roadInfo(p.x,p.z)<.2){
   for(let j=0;j<13;j++){
    const a=random()*TAU;
    fragment(new V(p.x+Math.sin(a)*.65,.18,p.z+Math.cos(a)*.65),
     new V(Math.sin(a)*R(1,4),R(1,5),Math.cos(a)*R(1,4)),
     R(.07,.19),pick([M.stone,M.stone2,M.mud]),2.4,true);
   }
  }
 }
 boom(clamp(17/Math.max(1,d),.025,.7));
 if(d<18)shake=Math.max(shake,.22);
}

function updateParticles(dt){
 for(let i=smokeClouds.length-1;i>=0;i--){
  const c=smokeClouds[i];c.life-=dt;
  c.p.x+=dt*.4;c.p.y+=dt*.34;
  if(c.life<=0)smokeClouds.splice(i,1);
 }
 for(let i=fragments.length-1;i>=0;i--){
  const e=fragments[i];e.life-=dt;e.v.y-=15*dt;
  e.o.position.addScaledVector(e.v,dt);
  e.o.rotation.x+=dt*5;e.o.rotation.z+=dt*7;
  if(e.life<=0||e.o.position.y<e.size*.35){
   if(e.stay&&e.o.position.y<1){
    e.o.position.y=e.size*.35+pavement(e.o.position.x,e.o.position.z);
    rubbleVisuals.push(e.o);
    while(rubbleVisuals.length>[70,150,235][quality]){
     const o=rubbleVisuals.shift();o.visible=false;fragmentPool.push(o);
    }
   }else{
    e.o.visible=false;fragmentPool.push(e.o);
   }
   fragments.splice(i,1);
  }
 }
 for(let i=smoke.length-1;i>=0;i--){
  const e=smoke[i];e.life-=dt;
  e.o.position.addScaledVector(e.v,dt);e.o.position.x+=dt*.45;
  const f=Math.max(0,e.life/e.total);
  e.o.scale.setScalar(e.size*(2.35-f*1.35));e.o.material.opacity=e.opacity*f;
  if(e.life<=0){
   e.o.visible=false;smokePool.push(e.o);smoke.splice(i,1);
  }
 }
 for(let i=flashes.length-1;i>=0;i--){
  const e=flashes[i];e.life-=dt;
  if(e.life<=0){
   e.o.visible=false;flashPool.push(e.o);flashes.splice(i,1);
  }
 }
}

function breakGlass(o,d,max){
 for(const b of houses){
  if(b.collapsed)continue;
  if(rayBox(o,d,b.x-b.w/2-.3,0,b.z-b.d/2-.3,
   b.x+b.w/2+.3,b.height,b.z+b.d/2+.3,max)===Infinity)continue;
  for(const pane of b.windows){
   if(pane.broken||!pane.s.alive)continue;
   const den=pane.horizontal?d.z:d.x;
   if(Math.abs(den)<.00001)continue;
   const t=pane.horizontal?(pane.z-o.z)/den:(pane.x-o.x)/den;
   if(t<0||t>max||Math.abs(o.y+d.y*t-pane.y)>.66)continue;
   const a=pane.horizontal?o.x+d.x*t-pane.x:o.z+d.z*t-pane.z;
   if(Math.abs(a)>pane.width/2)continue;
   pane.broken=true;pane.mesh.visible=false;
   const p=o.clone().addScaledVector(d,t);
   emitSound(p,25,0,'glass',.7);
   if(dist(playerPos(),pane)<35){
    noise(.2,.08,6100);
    for(let i=0;i<7;i++){
     fragment(p,new V(R(-2,2),R(-1,3),R(-2,2)),R(.018,.047),M.glass,.55);
    }
   }
  }
 }
}

function destroyPart(s){
 if(!s||!s.alive)return;
 s.alive=false;s.hp=0;s.root.visible=false;
 if(s.extra)s.extra.visible=false;
 for(const o of s.collisions)o.active=false;
 if(s.panes)for(const p of s.panes){p.broken=true;p.mesh.visible=false}
 if(s.wires)for(const line of s.wires)line.visible=false;
 navDirty=true;shadowTimer=0;

 const small=s.street||s.type==='furniture';
 emitSound(new V(s.x,s.y||.5,s.z),small?18:38,0,'debris',.6);

 if(dist(playerPos(),s)<76){
  for(let i=0;i<(small?8:15);i++){
   fragment(new V(s.x+R(-s.w*.44,s.w*.44),(s.y||0)+R(.16,Math.max(.2,s.h)),
    s.z+R(-s.d*.44,s.d*.44)),
    new V(R(-3.2,3.2),R(.3,4.8),R(-3.2,3.2)),
    small?R(.07,.22):R(.13,.39),
    small?pick([M.wood,M.tan,M.iron]):pick([M.stone,M.brickPiece,M.concrete]),
    3,true);
  }
  smokePuff(new V(s.x,(s.y||0)+s.h*.48,s.z),small?1.1:3.2,
   small?1.1:3.2,0xa59b85,.58);
  if(dist(playerPos(),s)<23)noise(small?.24:.68,small?.07:.16,small?950:450);
 }

 if(s.street||s.type!=='wall')return;
 const b=s.b;if(b.collapsed||b.falling)return;
 const supports=b.sections.filter(q=>q.type==='wall'&&q.alive).length;
 if(supports<b.supports*.48){
  b.falling=true;b.velocity=0;
  if(dist(playerPos(),b)<52){feed('STRUCTURAL FAILURE');noise(1.5,.24,290)}
 }
}

function blast(p,power,owner){
 for(const b of houses){
  if(b.collapsed||dist(p,b)>19)continue;
  for(const s of b.sections){
   if(!s.alive)continue;
   const dx=p.x-clamp(p.x,s.x-s.w/2,s.x+s.w/2);
   const dz=p.z-clamp(p.z,s.z-s.d/2,s.z+s.d/2);
   const dy=p.y-clamp(p.y,s.y,s.y+s.h);
   const d=Math.hypot(dx,dy,dz);
   if(d>=5.6)continue;
   s.hp-=(d<.65?155:94*(1-d/5.6))*power;
   if(s.hp<=0)destroyPart(s);
  }
  for(const pane of b.windows){
   if(!pane.broken&&(p.x-pane.x)**2+(p.y-pane.y)**2+(p.z-pane.z)**2<36){
    pane.broken=true;pane.mesh.visible=false;
   }
  }
 }
 for(const q of props){
  if(!q.alive)continue;
  const d=dist(q,p);
  if(d<5.7){
   q.hp-=110*(1-d/5.7)*power;
   if(q.hp<=0)destroyPart(q);
  }
 }
 for(const s of soldiers){
  if(!s.alive||s.vehicle||owner&&owner.team===s.team)continue;
  const target=center(s),d=target.distanceTo(p);
  if(d>=6.5)continue;
  const source=p.clone();source.y+=.2;
  hurtSoldier(s,(1-d/6.5)*120*power*(sight(source,target)?1:.18),owner);
 }
}

function updateBuildings(dt){
 for(const b of houses){
  if(!b.falling)continue;
  b.velocity+=13*dt;b.roof.position.y-=b.velocity*dt;
  b.roof.rotation.z+=b.tilt*dt;
  if(b.roof.position.y>.4)continue;

  b.collapsed=true;b.falling=false;
  b.exterior.visible=b.interior.visible=b.structure.visible=false;
  b.details.visible=b.roof.visible=false;
  for(const s of b.sections){
   s.alive=false;s.hp=0;for(const o of s.collisions)o.active=false;
  }
  for(const o of b.permanent)o.active=false;
  for(const o of b.rubble){
   o.active=true;
   const root=group(scene,o.x,0,o.z);
   for(let i=0;i<5;i++){
    const q=mesh(root,rock,pick([M.stone,M.brickPiece,M.concrete]),
     R(-o.w*.22,o.w*.22),o.h*.3,R(-o.d*.22,o.d*.22));
    q.scale.set(o.w*R(.25,.51),o.h*R(.46,.81),o.d*R(.28,.58));
    q.rotation.set(R(-.5,.5),random()*PI,R(-.5,.5));
   }
   bake(root);
  }
  navDirty=true;
  emitSound(new V(b.x,1,b.z),100,0,'collapse',1.2);
  smokeClouds.push({p:new V(b.x,1,b.z),r:5,life:4});
  for(let i=0;i<6;i++){
   smokePuff(new V(b.x+R(-b.w*.34,b.w*.34),R(.6,2),
    b.z+R(-b.d*.34,b.d*.34)),R(4,7),R(3.1,5.6),0xa69880,.63);
  }
  for(let i=0;i<22;i++){
   fragment(new V(b.x+R(-b.w*.44,b.w*.44),R(.5,2.6),
    b.z+R(-b.d*.44,b.d*.44)),
    new V(R(-2.3,2.3),R(.1,3),R(-2.3,2.3)),
    R(.2,.64),pick([M.wood,M.stone,M.concrete]),3,true);
  }
  for(const s of soldiers){
   if(!s.alive||s.vehicle)continue;
   if(Math.abs(s.pos.x-b.x)<b.w/2&&Math.abs(s.pos.z-b.z)<b.d/2){
    const upper=s.pos.y>1;s.pos.y=0;s.smoothY=0;
    hurtSoldier(s,upper?78:53,null);
    if(s.alive&&blocked(s.pos.x,s.pos.z,.34)){
     for(let i=0;i<32;i++){
      const a=i*2.399,r=.65+i*.12;
      const x=s.pos.x+Math.sin(a)*r,z=s.pos.z+Math.cos(a)*r;
      if(!blocked(x,z,.36)){s.pos.set(x,0,z);break}
     }
    }
   }
  }
  if(dist(playerPos(),b)<42){shake=.3;boom(.45)}
 }
}

// ============================================================
// CREW AND SQUAD COMMANDS
// ============================================================

function hideSoldier(s){for(const m of s.models)m.root.visible=false}

function board(s,t,force=false){
 if(!s.alive||!t.alive||s.vehicle||t.team!==s.team||t.crew.length>=5)return false;
 if(!force&&(dist(s.pos,t.pos)>5.2||s.pos.y>.7))return false;
 t.crew.push(s);s.vehicle=t;s.pos.copy(t.pos);
 resetMind(s);s.state='CREW';hideSoldier(s);
 if(s===player){
  yaw=t.turretYaw;pitch=t.pitch;repair=0;aim=0;announce('VEHICLE ENTERED');
 }
 return true;
}
function exitPosition(t,index){
 for(let k=0;k<45;k++){
  const a=t.yaw+(index+k)*2.399,r=3.7+Math.floor(k/8)*1.15;
  const x=t.pos.x+Math.sin(a)*r,z=t.pos.z-Math.cos(a)*r;
  if(blocked(x,z,.38))continue;
  if(tanks.some(q=>q!==t&&Math.hypot(q.pos.x-x,q.pos.z-z)<2.6))continue;
  if(soldiers.some(q=>q.alive&&!q.vehicle&&Math.hypot(q.pos.x-x,q.pos.z-z)<.75))continue;
  return new V(x,0,z);
 }
 return null;
}
function dismount(s,emergency=false){
 const t=s.vehicle;if(!t)return false;
 const index=t.crew.indexOf(s),position=exitPosition(t,Math.max(0,index));
 if(!position&&!emergency){
  if(s===player)announce('EXIT BLOCKED');
  return false;
 }
 if(index>=0)t.crew.splice(index,1);
 s.vehicle=null;s.pos.copy(position||t.pos);s.yaw=t.yaw;
 resetMind(s);s.smoothY=0;s.state='DISMOUNTED';
 if(s===player){
  yaw=t.yaw;pitch=0;aim=0;repair=0;announce('DISMOUNTED');
 }
 if(!t.crew.length)t.speed=0;
 return true;
}
function nearbyTank(){
 if(player.vehicle)return player.vehicle;
 if(player.pos.y>.7)return null;
 let best=null,nearest=5.2;
 for(const t of tanks){
  if(!t.alive||t.team!==player.team)continue;
  const d=dist(player.pos,t.pos);
  if(d<nearest){best=t;nearest=d}
 }
 return best;
}
function interact(){
 if(!player.alive)return;
 if(player.vehicle){
  if(dismount(player)){playerSquad.order='FOLLOW';playerSquad.boardTank=null}
  return;
 }
 const t=nearbyTank();
 if(t&&!board(player,t))announce('VEHICLE FULL');
}
function squadBoard(){
 if(!player.alive)return;
 const aboard=playerSquad.members.filter(s=>s.alive&&s.vehicle);
 if(aboard.length&&(playerSquad.order==='BOARD'||aboard.length>1)){
  for(const s of aboard)dismount(s);
  playerSquad.order='FOLLOW';playerSquad.boardTank=null;
  announce('SQUAD — DISMOUNT');return;
 }
 const t=nearbyTank()||aboard[0]?.vehicle;
 if(!t){announce('MOVE CLOSER TO A FRIENDLY TANK');return}
 playerSquad.order='BOARD';playerSquad.boardTank=t;
 for(const s of playerSquad.members){
  if(s.alive&&!s.vehicle&&dist(s.pos,t.pos)<5.2)board(s,t);
 }
 announce('SQUAD — BOARD VEHICLE');
}
function order(command){
 if(!player.alive)return;
 playerSquad.order=command;playerSquad.boardTank=null;
 if(command==='HOLD')playerSquad.destination.copy(playerPos());
 if(command==='ADVANCE'){
  const hit=trace(camera.position,dir(yaw,pitch),player.vehicle||player,65);
  playerSquad.destination.set(clamp(hit.point.x,-90,90),0,clamp(hit.point.z,-1090,90));
 }
 for(const s of playerSquad.members){
  s.path=[];s.pathTimer=0;s.cover=null;s.coverTime=0;
  s.flankGoal=null;
 }
 announce('SQUAD — '+command);
}

// ============================================================
// INFANTRY COMBAT
// ============================================================

function hurtSoldier(s,amount,attacker){
 if(!s.alive||attacker&&attacker.team===s.team)return;
 s.hp=Math.max(0,s.hp-amount);
 s.suppression=Math.min(2.5,s.suppression+.8);
 s.flinch=R(.15,.34);
 s.alert=Math.max(s.alert,8);
 s.morale=Math.max(.12,s.morale-amount*.0025);

 if(s===player){
  damageTime=.65;shake=Math.max(shake,.07);noise(.18,.11,390);
 }
 if(s.hp>0)return;

 if(s.vehicle)dismount(s,true);
 s.alive=false;s.respawn=s.team===1?10:22;s.target=null;s.state='KIA';s.fall=0;
 if(s.marker)s.marker.style.display='none';

 for(const mate of s.squad.members){
  if(mate===s||!mate.alive||mate.vehicle)continue;
  if(dist(mate.pos,s.pos)<16){
   mate.morale=Math.max(.1,mate.morale-R(.16,.29));
   mate.suppression=Math.min(2.5,mate.suppression+.35);
   mate.alert=Math.max(mate.alert,6);
   if(mate.morale<.36)mate.panic=R(2,4);
  }
 }

 if(attacker===player||player.vehicle&&attacker===player.vehicle){
  kills++;feed('YOU ▸ ENEMY INFANTRY');
 }
 if(s.squad===playerSquad&&s!==player)feed(s.name+' — CASUALTY');
 if(s===player){deadTimer=1.8;announce('SOLDIER KILLED — SWITCHING',1.8)}
 if(s.team===1)blue=Math.max(0,blue-1);
}

function reload(s){
 if(s.reload>0||s.ammo>=30||s.reserve<=0)return;
 s.reload=2.15;
 if(s===player){
  noise(.14,.11,2600);noise(.17,.13,1700,.95);
  tone(650,180,.13,.05,'triangle');noise(.11,.14,3200,1.67);
 }
}

function shoot(s,targetPoint=null){
 if(!s.alive||s.vehicle||s.reload>0||s.cooldown>0)return;
 if(s.ammo<=0){reload(s);return}

 const human=s===player;
 if(!human&&!targetPoint)return;

 const origin=human?camera.position.clone():eye(s);
 let d;

 if(human){
  d=dir(yaw,pitch+kick*.024);
  const error=(.003+s.speed*.0017+kick*.009)*(1-aim*.8);
  d.x+=R(-error,error);d.y+=R(-error,error);d.z+=R(-error,error);
  pitch=clamp(pitch+.008*(1-aim*.4),-1.45,1.45);
  kick=Math.min(1,kick+.62);flashTime=.045;
 }else{
  // Never fire just because a hostile was heard or reported.
  if(!s.visual||!s.identified||s.reaction>0||s.flinch>0)return;

  d=targetPoint.clone().sub(origin).normalize();

  // Final line-of-fire check, including friendly bodies.
  const check=trace(origin,d,s,origin.distanceTo(targetPoint)+.5);
  if(check.target!==s.target)return;

  const error=(.009+s.suppression*.015+s.speed*.003+
   (100-s.hp)*.000055+(1-s.morale)*.009)/s.skill;
  d.x+=R(-error,error);d.y+=R(-error,error);d.z+=R(-error,error);
 }

 s.ammo--;s.cooldown=human?.113:R(.15,.26);
 s.recoil=1;s.gunFlash=.19;
 d.normalize();

 const hit=trace(origin,d,s,165);
 emitSound(origin,85,s.team,'rifle',1.05);
 breakGlass(origin,d,hit.distance);gunSound(s);

 if(!human&&dist(s.pos,playerPos())<78){
  flash(origin.clone().addScaledVector(d,.8),.105,.06);
 }
 if((!human||s.ammo%3===0)&&dist(s.pos,playerPos())<93){
  tracer(origin.clone().addScaledVector(d,.65),hit.point);
 }

 if(hit.target){
  const t=hit.target;
  if(t.team!==s.team){
   if(t.kind==='soldier'){
    if(human){
     hitTime=.15;$('hit').style.color=hit.head?'#ff8665':'white';
    }
    hurtSoldier(t,hit.head?110:human?42:R(17,27),s);
   }else{
    for(let i=0;i<4;i++){
     fragment(hit.point,new V(R(-3,3),R(1,4),R(-3,3)),.038,M.flame,.25);
    }
   }
  }
 }else if(hit.distance<164){
  if(dist(hit.point,playerPos())<67){
   for(let i=0;i<4;i++){
    fragment(hit.point,new V(R(-2,2),R(1,3),R(-2,2)),
     R(.018,.055),M.concrete,.33);
   }
  }
  const part=hit.wall?.section;
  if(part){
   part.hp-=part.street?9:part.type==='furniture'?12:
    part.type==='partition'?5.5:1.3;
   if(part.hp<=0)destroyPart(part);
  }
 }

 for(const other of soldiers){
  if(!other.alive||other.vehicle||other.team===s.team)continue;
  const offset=center(other).sub(origin),along=offset.dot(d);
  if(along<0||along>hit.distance)continue;

  const near=offset.lengthSq()-along*along;
  if(near<3.2){
   other.suppression=Math.min(2.5,other.suppression+.25);
   other.alert=Math.max(other.alert,5);
   if(near<.8&&random()<.45)other.flinch=R(.08,.21);
  }
 }
 if(!s.ammo)reload(s);
}

// ============================================================
// HUMAN INSTINCT — PERCEPTION ENGINE
// ============================================================

// Smoke is tested independently of rendering distance or quality.
function obscured(a,b){
 const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z;
 const l2=dx*dx+dy*dy+dz*dz;
 if(l2<1)return false;
 for(const cloud of smokeClouds){
  const p=cloud.p;
  const t=clamp(((p.x-a.x)*dx+(p.y-a.y)*dy+(p.z-a.z)*dz)/l2,0,1);
  const x=a.x+dx*t-p.x,y=a.y+dy*t-p.y,z=a.z+dz*t-p.z;
  if(x*x+y*y+z*z<cloud.r*cloud.r&&cloud.life>.45)return true;
 }
 return false;
}

// Geometric vision: distance, head direction, elevation,
// actual clear sight lines and smoke all have to agree.
function observe(s,other){
 if(!other.alive||other.team===s.team||other.vehicle)return null;
 if(other.kind==='tank'&&!other.crew.length)return null;

 const dx=other.pos.x-s.pos.x,dz=other.pos.z-s.pos.z;
 const range=Math.hypot(dx,dz);
 const vehicle=other.kind==='tank';
 if(range>(vehicle?105:82))return null;

 const angle=Math.abs(diff(Math.atan2(dx,-dz),s.lookYaw));
 const movement=vehicle?Math.abs(other.speed):other.speed;
 const flash=vehicle?other.recoil>.6:other.gunFlash>0;

 // Absolute rear blind spot. No random through-the-back detection.
 if(angle>PI*.49)return null;

 const central=angle<PI*.19;
 const peripheral=angle<PI*.37;
 if(!peripheral&&movement<1.1&&!flash)return null;

 let rangeLimit=central?82:peripheral?47:21;
 if(vehicle)rangeLimit*=1.32;

 const crouch=vehicle?0:other.crouch;
 if(!flash){
  rangeLimit*=1-crouch*.27;
  if(movement<.2)rangeLimit*=.84;
 }
 if(range>rangeLimit)return null;

 const from=eye(s);
 const target=center(other);
 const elevation=Math.atan2(target.y-from.y,Math.max(.1,range));
 if(Math.abs(elevation-s.lookPitch)>.86)return null;

 visionChecks++;
 let point=null,exposure=1;

 if(sight(from,target,s,other)&&!obscured(from,target)){
  point=target;
 }else if(!vehicle){
  const head=eye(other);
  if(sight(from,head,s,other)&&!obscured(from,head)){
   point=head;exposure=.54;
  }
 }

 if(!point)return null;

 let rate=central?2.7:peripheral?1.05:.48;
 rate*=clamp(1.12-range/110,.34,1.1);
 rate*=exposure;
 rate*=1-crouch*.35;
 rate*=movement>5?1.45:movement>1?1.15:.77;
 if(flash)rate*=1.8;
 if(vehicle)rate*=1.4;
 if(s.alert>0)rate*=1.27;
 rate*=s.attention;
 rate/=1+s.suppression*.19;

 return {other,point,rate,angle,range,exposure};
}

function listen(s){
 let best=null,strength=0;
 const from=eye(s);

 for(let i=sounds.length-1;i>=0;i--){
  const e=sounds[i];
  if(e.id<=s.heardSerial)break;
  if(e.team===s.team)continue;

  const dx=e.x-s.pos.x,dz=e.z-s.pos.z;
  const d2=dx*dx+dz*dz;
  if(d2>e.radius*e.radius)continue;

  const d=Math.sqrt(d2);
  hearingChecks++;
  const soundPoint=new V(e.x,e.y,e.z);
  const delta=soundPoint.clone().sub(from);
  const length=delta.length();
  let radius=e.radius;

  if(length>.1&&worldTrace(from,delta.normalize(),length).distance<length-.08){
   radius*=e.type==='explosion'?.67:.4;
  }
  if(d>radius)continue;

  const volume=(1-d/radius)*e.power;
  if(volume>strength){strength=volume;best=e}
 }
 s.heardSerial=soundSerial;

 if(!best||strength<.055||s.visual)return;
 if(s.heard&&gameTime-s.heardTime<.7&&s.heardStrength>strength)return;

 const range=dist(s.pos,best);
 const uncertainty=clamp(.55+range*.105,1.1,10);
 const a=random()*TAU,r=R(.3,uncertainty);

 s.heard=new V(
  clamp(best.x+Math.sin(a)*r,-91,91),
  best.y,
  clamp(best.z+Math.cos(a)*r,-1091,91)
 );
 s.heardTime=gameTime;
 s.heardStrength=strength;
 s.alert=Math.max(s.alert,best.type==='step'?3.8:7.5);
 s.suspicion=Math.min(1,s.suspicion+strength*.72);
 s.scanTime=0;

 if(best.type==='explosion'&&range<24)s.morale=Math.max(.1,s.morale-.08);
}

// Squad communication carries an old approximate observation,
// not a pointer to the actual enemy.
function shareContact(s,point){
 if(s.communicate>0)return;
 s.communicate=R(2.2,4.1);
 for(const mate of s.squad.members){
  if(mate===s||mate===player||!mate.alive||mate.vehicle)continue;
  if(dist(s.pos,mate.pos)>32||mate.visual)continue;
  mate.report=new V(point.x+R(-2.4,2.4),point.y,point.z+R(-2.4,2.4));
  mate.reportTime=gameTime;
  mate.reportDue=gameTime+R(.28,.95);
 }
}

function perceive(s,elapsed){
 listen(s);
 let best=null,score=-Infinity;

 for(const other of soldiers){
  const seen=observe(s,other);
  if(!seen)continue;
  const value=seen.rate*5-seen.range*.045+
   (other===s.target?3:0)+(other===s.candidate?1.5:0);
  if(value>score){score=value;best=seen}
 }

 for(const tank of tanks){
  const seen=observe(s,tank);
  if(!seen)continue;
  const value=seen.rate*2-seen.range*.033;
  if(value>score){score=value;best=seen}
 }

 if(!best){
  s.visual=false;
  s.aimTime=0;
  s.detection=Math.max(0,s.detection-elapsed*.95);

  if(s.detection<=0)s.candidate=null;
  if(gameTime-s.lastSeenTime>1.2){
   s.target=null;s.identified=false;
  }
  return;
 }

 if(best.other!==s.candidate){
  s.candidate=best.other;
  s.detection=0;
  s.identified=false;
  s.visual=false;
  s.target=null;
  s.aimTime=0;
 }

 s.detection=clamp(s.detection+best.rate*elapsed,0,1);
 s.suspicion=Math.max(s.suspicion,s.detection*.85);

 // An unidentified shape can attract the head, but cannot be shot.
 s.interest=best.point.clone();
 s.interestUntil=gameTime+.38;

 if(s.detection<1)return;

 const wasLost=!s.visual;
 if(!s.identified){
  s.reaction=(s.alert>0?R(.35,.8):R(.8,1.6))/s.skill;
  s.reaction+=s.suppression*.16+(100-s.hp)*.0025;
  s.identified=true;s.aimTime=0;
 }else if(wasLost&&gameTime-s.lastSeenTime>.45){
  s.reaction=Math.max(s.reaction,R(.22,.55));
 }

 s.visual=true;
 s.target=best.other;
 s.lastSeen=best.point.clone();
 s.lastSeenTime=gameTime;
 s.alert=10;
 s.suspicion=1;
 s.heard=null;
 s.report=null;
 shareContact(s,s.lastSeen);
}

function memoryPoint(s){
 if(s.lastSeen&&gameTime-s.lastSeenTime<9)return s.lastSeen;
 if(s.report&&gameTime>=s.reportDue&&gameTime-s.reportTime<7)return s.report;
 if(s.heard&&gameTime-s.heardTime<6)return s.heard;
 return null;
}

// Check before each actual AI burst. A soldier cannot maintain
// fire on a target that has just disappeared behind a wall.
function verifyTarget(s){
 if(!s.target||!s.visual||!s.identified)return null;
 const other=s.target;
 const seen=observe(s,other);
 if(!seen){
  s.visual=false;s.aimTime=0;
  return null;
 }
 s.lastSeen=seen.point.clone();
 s.lastSeenTime=gameTime;
 return seen.point;
}

const coverGrid=new Map();
for(const c of covers){
 for(let i=Math.floor((c.z-17)/32);i<=Math.floor((c.z+17)/32);i++){
  if(!coverGrid.has(i))coverGrid.set(i,[]);
  coverGrid.get(i).push(c);
 }
}
function seekCover(s,threat){
 if(!threat)return null;
 let best=null,bestScore=Infinity;
 const low=new V(),high=new V();

 for(const c of coverGrid.get(Math.floor(s.pos.z/32))||[]){
  if(!c.b.active)continue;
  const dx=c.x-s.pos.x,dz=c.z-s.pos.z,d2=dx*dx+dz*dz;
  if(d2>289||d2<.16)continue;
  const d=Math.sqrt(d2);
  if(d>bestScore+5||blocked(c.x,c.z,.36))continue;

  low.set(c.x,.78,c.z);
  if(sight(threat,low))continue;

  let occupied=false;
  for(const q of s.squad.members){
   if(q===s||!q.alive||!q.cover)continue;
   if(dist(c,q.cover)<1.3){occupied=true;break}
  }
  if(occupied)continue;

  high.set(c.x,1.57,c.z);
  let score=d+R(0,.48);
  if(sight(high,threat))score-=3.1;
  if(c.window)score-=1.7;
  if(roadInfo(c.x,c.z)<0)score+=1.4;
  if(score<bestScore){bestScore=score;best=new V(c.x,0,c.z)}
 }
 return best;
}

function formationGoal(s){
 const q=s.squad;
 let base;
 if(q.player){
  base=q.order==='HOLD'||q.order==='ADVANCE'?
   q.destination.clone():playerPos().clone();
 }else{
  const p=objectives[q.task];base=new V(p.x,0,p.z);
 }
 const side=s.index%2===0?1:-1,row=Math.ceil(s.index/2);
 const spread=2.1*row,angle=q.player?yaw:s.team===1?0:PI;

 if(q.player&&q.order==='FOLLOW'){
  base.x+=Math.cos(angle)*side*spread-Math.sin(angle)*(1.5+row*1.8);
  base.z+=Math.sin(angle)*side*spread+Math.cos(angle)*(1.5+row*1.8);
 }else{
  base.x+=side*spread;
  base.z+=s.index%3*2.1-2.1;
 }
 base.y=0;
 return base;
}

function followGoal(s,goal,dt,speed,faceMove=true){
 if(!goal)return 0;
 const d=dist(s.pos,goal);
 if(d<.48)return 0;

 s.pathTimer-=dt;
 if(s.pathTimer<=0&&pathBudget>0){
  pathBudget--;s.pathTimer=d>90?R(3,4):R(.8,1.2);
  s.path=clearWalk(s.pos,goal)?[]:pathfind(s.pos,goal);
 }
 while(s.path.length&&dist(s.pos,s.path[0])<.48)s.path.shift();
 let target=s.path.length?s.path[0]:goal;

 if(s.pos.y>.1){
  const b=houseAt(s.pos.x,s.pos.z);
  if(b&&b.stairs){
   const st=b.stairs,sx=b.x+st.x;
   target=Math.abs(s.pos.x-sx)<st.w*.45&&s.pos.z-b.z>st.end-.45?
    new V(sx,0,b.z+st.start+.6):new V(sx,0,b.z+st.end-.47);
  }
 }

 let dx=target.x-s.pos.x,dz=target.z-s.pos.z;
 const len=Math.max(.01,Math.hypot(dx,dz));
 dx/=len;dz/=len;

 for(const other of s.squad.members){
  if(other===s||!other.alive||other.vehicle)continue;
  const ox=s.pos.x-other.pos.x,oz=s.pos.z-other.pos.z;
  const r=Math.hypot(ox,oz);
  if(r<1.5&&r>.01){
   dx+=ox/r*(1.5-r)*.79;dz+=oz/r*(1.5-r)*.79;
  }
 }
 for(const t of tanks){
  const ox=s.pos.x-t.pos.x,oz=s.pos.z-t.pos.z,r=Math.hypot(ox,oz);
  if(r<4.2&&r>.01&&s.squad.order!=='BOARD'){
   const side=s.index%2?1:-1;
   dx+=(-oz/r*side+ox/r*.3)*(4.2-r)*.42;
   dz+=(ox/r*side+oz/r*.3)*(4.2-r)*.42;
  }
 }

 const norm=Math.max(1,Math.hypot(dx,dz));
 const moved=moveEntity(s,dx/norm*speed*dt,dz/norm*speed*dt,.33);
 if(moved<.003&&d>1)s.pathTimer=Math.min(s.pathTimer,.15);

 if(faceMove)s.yaw=turn(s.yaw,Math.atan2(dx,-dz),dt*3.2);
 return moved/Math.max(.001,dt);
}

// ============================================================
// HUMAN INSTINCT — BEHAVIOR CONTROLLER
// ============================================================

function updateAI(s,dt){
 const q=s.squad;
 s.think-=dt;s.sightElapsed+=dt;
 s.coverTime-=dt;s.peek-=dt;s.scanTime-=dt;
 s.flankTime-=dt;s.communicate-=dt;
 s.searchTime-=dt;s.footTimer-=dt;
 s.reaction=Math.max(0,s.reaction-dt);
 s.flinch=Math.max(0,s.flinch-dt);
 s.burstPause=Math.max(0,s.burstPause-dt);
 s.alert=Math.max(0,s.alert-dt);
 s.panic=Math.max(0,s.panic-dt);
 s.suppression=Math.max(0,s.suppression-dt*.32);
 s.suspicion=Math.max(0,s.suspicion-dt*.16);
 s.morale=clamp(s.morale+dt*(s.suppression<.3?.038:.007),.1,1);

 if(s.think<=0){
  s.think=s.visual?R(.075,.12):s.alert>0?R(.12,.2):R(.18,.3);
  perceive(s,Math.min(.36,s.sightElapsed));
  s.sightElapsed=0;
 }

 if(q.order==='BOARD'&&q.boardTank?.alive&&q.boardTank.crew.length<5){
  const t=q.boardTank;
  if(dist(s.pos,t.pos)<4.9&&board(s,t))return;
  s.state='BOARDING';
  s.speed=followGoal(s,t.pos,dt,4.65);
  s.lookYaw=turn(s.lookYaw,s.yaw,dt*4);
  return;
 }

 const memory=memoryPoint(s);
 const seen=s.visual&&s.identified&&s.lastSeen;
 const suspicion=s.interest&&gameTime<s.interestUntil?s.interest:null;
 const threat=seen?s.lastSeen:memory;
 const holding=q.order==='HOLD';

 if(s.suppression>1.65&&s.morale<.58&&s.panic<=0){
  s.panic=R(1.6,3.5);
 }
 if(threat&&s.coverTime<=0&&
   (s.suppression>.45||s.hp<65||s.panic>0||s.index===1||s.index===2)){
  s.cover=seekCover(s,threat);
  s.coverTime=R(3.5,6.5);
  if(s.cover){s.path=[];s.pathTimer=0}
 }

 let goal=formationGoal(s);
 let speed=3.5,crouching=false;
 let look=null,faceMove=true,canShoot=false;
 let ready=s.alert>0?.65:.15;

 if(s.panic>0){
  s.state='FALLING BACK';
  ready=.25;
  if(s.cover){
   goal=s.cover;speed=4.7;
   if(dist(s.pos,goal)<.8){speed=0;crouching=true}
  }else if(threat){
   const a=bearing(threat,s.pos);
   goal=s.pos.clone().addScaledVector(dir(a),7);
   goal.x=clamp(goal.x,-90,90);goal.z=clamp(goal.z,-1090,90);
   speed=4.6;
  }else{
   speed=0;crouching=true;
  }
 }else if(seen){
  const p=s.lastSeen;
  const range=dist(s.pos,p);
  look=p;ready=1;faceMove=false;
  const desired=bearing(s.pos,p);
  const rotationRate=(2.25+s.skill*.88)*(1-s.suppression*.13);
  s.yaw=turn(s.yaw,desired,Math.max(.75,rotationRate)*dt);

  const angle=Math.abs(diff(desired,s.yaw));
  const enemyTank=s.target?.kind==='tank';

  if(enemyTank){
   s.state='AVOIDING ARMOR';
   if(s.cover){
    goal=s.cover;speed=4.5;
    if(dist(s.pos,goal)<.7){speed=0;crouching=true}
   }else{
    const away=bearing(p,s.pos);
    goal=s.pos.clone().addScaledVector(dir(away),8);
    speed=range<30?4.6:0;
    crouching=speed===0;
   }
  }else if(s.cover&&s.coverTime>0){
   goal=s.cover;speed=4.1;s.state='MOVING TO COVER';
   if(dist(s.pos,goal)<.8){
    speed=0;
    if(s.peek<=0)s.peek=R(1.4,2.8);
    crouching=s.peek>.85;
    s.state=crouching?'IN COVER':'PEEKING';
    canShoot=!crouching;
   }
  }else if(s.index>=3&&range>13&&range<42&&!holding&&s.suppression<1){
   if(!s.flankGoal||s.flankTime<=0){
    const side=s.index===3?1:-1;
    const dx=p.x-s.pos.x,dz=p.z-s.pos.z;
    s.flankGoal=new V(
     clamp(p.x+dz/range*side*8-dx/range*8,-89,89),0,
     clamp(p.z-dx/range*side*8-dz/range*8,-89,89)
    );
    s.flankTime=R(4,7);s.pathTimer=0;
   }
   goal=s.flankGoal;
   speed=dist(s.pos,goal)>1.4?3.3:0;
   s.state='FLANKING';
   canShoot=speed<1.5||range<20;
  }else{
   speed=0;
   crouching=s.suppression>.6||range>26;
   s.state=s.reaction>0?'REACTING':'ENGAGING';
   canShoot=true;
  }

  if(angle<.105&&s.reaction<=0&&s.flinch<=0&&s.weaponReady>.86){
   s.aimTime+=dt;
  }else{
   s.aimTime=0;
  }

  if(canShoot&&s.aimTime>.17+s.suppression*.11&&
    s.burstPause<=0&&s.cooldown<=0&&s.reload<=0){
   const point=verifyTarget(s);
   if(point){
    if(s.burst<=0)s.burst=1+Math.floor(R(1,4));
    const before=s.ammo;
    shoot(s,point);
    if(s.ammo<before){
     s.burst--;
     if(s.burst<=0){
      s.burstPause=R(.36,.92)+s.suppression*.2;
      s.aimTime=0;
     }
    }
   }
  }
 }else if(suspicion&&s.detection>.08){
  // The soldier noticed something but has not identified it.
  look=suspicion;ready=.68;
  s.state='SUSPICIOUS';
  speed=0;
  s.yaw=turn(s.yaw,bearing(s.pos,look),dt*1.7);
 }else if(memory){
  // Search stored coordinates only. No live target position here.
  look=memory;ready=.76;
  const d=dist(s.pos,memory);
  const known=s.lastSeen&&gameTime-s.lastSeenTime<9;

  if(s.cover&&s.coverTime>0&&s.suppression>.5){
   goal=s.cover;speed=3.7;
   if(dist(s.pos,goal)<.8){
    speed=0;crouching=true;
   }
   s.state='TAKING COVER';
  }else if(holding){
   goal=formationGoal(s);
   speed=dist(s.pos,goal)>2?2.5:0;
   s.state='WATCHING';
  }else if(d>3){
   if(!s.searchGoal||s.searchTime<=0){
    const off=(s.index-2)*.85;
    s.searchGoal=new V(memory.x+off,0,memory.z+R(-1.2,1.2));
    s.searchTime=R(1.3,2.5);
    s.pathTimer=0;
   }
   goal=s.searchGoal;
   speed=known?2.9:2.35;
   s.state=known?'SEARCHING':'INVESTIGATING';
   if(q.player&&q.order==='FOLLOW'&&dist(s.pos,playerPos())>14){
    goal=formationGoal(s);speed=4.2;
   }
  }else{
   speed=0;
   s.state='CHECKING AREA';
   const a=bearing(s.pos,memory)+Math.sin(gameTime*1.6+s.id)*1.15;
   s.yaw=turn(s.yaw,a,dt*1.55);
   look=s.pos.clone().addScaledVector(dir(a),5);
   look.y=1.45;
  }
  if(d>3&&speed===0)s.yaw=turn(s.yaw,bearing(s.pos,memory),dt*1.85);
 }else{
  s.state=q.player?q.order:'PATROLLING';
  if(dist(s.pos,goal)<1.35){
   speed=0;
   if(holding)crouching=true;
   s.state=holding?'GUARDING':'OBSERVING';
  }
  if(q.player&&dist(s.pos,goal)>10)speed=5.25;

  if(s.scanTime<=0){
   s.scanTime=R(1.2,3.7);
   s.scanGoal=R(-.82,.82)+s.scanBias;
   if(s.index===4&&random()<.32){
    s.glance=R(.7,1.7);
   }
  }
  if(s.glance>0){
   s.glance-=dt;
   const a=q.player?yaw+PI:(s.team===1?PI:0);
   s.yaw=turn(s.yaw,a,dt*2.25);
   faceMove=false;
   s.state='REAR WATCH';
  }else if(speed===0){
   const base=q.player?yaw:(s.team===1?0:PI);
   const sectorOffset=[0,-.85,.85,-1.5,1.5][s.index];
   s.yaw=turn(s.yaw,base+sectorOffset,dt*1.1);
  }
 }

 if(s.flinch>.1){
  crouching=true;
  speed*=.55;
 }

 s.crouch=damp(s.crouch,crouching?1:0,10,dt);
 s.weaponReady=damp(s.weaponReady,ready,6.5,dt);

 if(speed>0){
  s.speed=followGoal(s,goal,dt,
   speed*(1-s.crouch*.42)*(.76+.24*s.hp/100),faceMove);
 }else{
  s.speed=damp(s.speed,0,12,dt);
 }

 let desiredHead=look?bearing(s.pos,look):s.yaw+s.scanGoal;
 const relative=clamp(diff(desiredHead,s.yaw),-1.18,1.18);
 desiredHead=s.yaw+relative;
 s.lookYaw=turn(s.lookYaw,desiredHead,dt*4.1);

 const headElevation=look?
  Math.atan2(look.y-eye(s).y,Math.max(.5,dist(s.pos,look))):0;

 s.lookPitch=damp(s.lookPitch,clamp(headElevation,-.7,.7),7,dt);
 s.pitch=damp(s.pitch,look?headElevation:0,8,dt);

 if(s.speed>1.1&&s.footTimer<=0){
  emitSound(s.pos,s.crouch>.6?3:s.speed>4.4?19:9,s.team,'step',.65);
  s.footTimer=s.speed>4.4?.31:.46;
 }
}

function updateSquads(){
 for(const q of squads)q.task=front;
 for(const t of tanks)t.task=front;
}

// ============================================================
// TANK COMBAT
// ============================================================

function damageTank(t,amount,attacker,impact=null){
 if(!t.alive||attacker&&attacker.team===t.team)return;

 if(impact&&attacker){
  const dx=impact.x-t.pos.x,dz=impact.z-t.pos.z;
  const lx=dx*Math.cos(t.yaw)+dz*Math.sin(t.yaw);
  const lz=-dx*Math.sin(t.yaw)+dz*Math.cos(t.yaw);
  const front=lz<-1.65,rear=lz>1.65;

  if(front&&random()<.18){
   if(attacker===player.vehicle)announce('RICOCHET',.75);
   for(let i=0;i<12;i++){
    fragment(impact,new V(R(-5,5),R(2,7),R(-5,5)),.05,M.flame,.42);
   }
   return;
  }
  amount*=front?.73:rear?1.24:1;
  if(rear||random()<.22)t.engine=Math.max(0,t.engine-R(25,57));
  if(impact.y<1.25||random()<.28){
   if(lx<0)t.leftTrack=Math.max(0,t.leftTrack-R(31,67));
   else t.rightTrack=Math.max(0,t.rightTrack-R(31,67));
  }
  if(impact.y>1.5)t.turretHealth=Math.max(0,t.turretHealth-R(20,48));
  if(t.crew.length&&random()<.34)hurtSoldier(pick(t.crew),R(22,59),attacker);
 }

 t.hp=Math.max(0,t.hp-amount);
 if(t.hp<42&&random()<.43)t.burning=true;
 if(player.vehicle===t){damageTime=.6;shake=.28}
 if(t.hp>0)return;

 const playerKill=attacker&&attacker===player.vehicle;
 t.alive=false;t.speed=0;t.burning=true;t.burnTime=24;
 const p=t.pos.clone();p.y=1.5;explosion(p,true);
 t.root.traverse(o=>{if(o.isMesh)o.material=M.burned});

 for(const s of t.crew.slice()){
  dismount(s,true);hurtSoldier(s,R(25,95),attacker);
  if(s.alive){
   s.suppression=1.6;s.coverTime=0;s.panic=2.8;s.state='ESCAPING';
  }
 }
 for(const q of squads){
  if(q.boardTank===t){q.boardTank=null;q.order=q.player?'FOLLOW':'ASSAULT'}
 }
 if(t.team===1)blue=Math.max(0,blue-4);
 if(playerKill)feed('YOU ▸ ENEMY VEHICLE DESTROYED');
 feed(t.team===1?'ALLIED TANK DESTROYED':'ENEMY TANK DESTROYED');
 blast(p,.65,attacker);
}

function cannon(t){
 if(!t.alive||t.reload>0||!t.crew.length)return;
 t.reloadMax=t.crew.length>=3?3.1:4.7;
 t.reload=t.reloadMax;t.recoil=1;
 const origin=t.pos.clone();origin.y=2.04;
 let d=dir(t.turretYaw,t.pitch);

 if(t===player.vehicle){
  const crosshair=trace(camera.position,d,t,210);
  if(crosshair.distance>3)d=crosshair.point.clone().sub(origin).normalize();
 }
 if(t.turretHealth<40){
  d.x+=R(-.012,.012);d.y+=R(-.012,.012);d.normalize();
 }
 const hit=trace(origin,d,t,210);
 breakGlass(origin,d,hit.distance);
 emitSound(origin,145,t.team,'cannon',1.3);
 const start=origin.clone().addScaledVector(d,Math.min(5,hit.distance*.6));
 flash(start,1.05,.13);smokePuff(start,2.3,1.4,0xb5a88f,.51);
 tracer(start,hit.point);boom(t===player.vehicle?.85:.3);
 if(t===player.vehicle)shake=.31;

 if(hit.target&&hit.target.team!==t.team){
  if(hit.target.kind==='tank')damageTank(hit.target,R(44,69),t,hit.point);
  else hurtSoldier(hit.target,150,t);
 }
 if(hit.distance<209.99){
  explosion(hit.point,false);blast(hit.point,1,t);
  if(hit.wall?.section)destroyPart(hit.wall.section);
 }
}

function driveTank(t,speed,turnAmount,dt){
 const tracks=(t.leftTrack+t.rightTrack)/200;
 const factor=t.engine/100*(.22+.78*tracks);
 t.speed=damp(t.speed,speed*factor,2.6,dt);
 if(!t.engine||!t.leftTrack&&!t.rightTrack)t.speed=0;
 if(!t.leftTrack||!t.rightTrack)t.speed*=.95;
 t.yaw+=turnAmount*dt*(.25+.75*tracks);

 const moved=moveEntity(t,Math.sin(t.yaw)*t.speed*dt,
  -Math.cos(t.yaw)*t.speed*dt,2.05);
 if(moved<.003)t.speed*=.8;
 t.root.rotation.y=-t.yaw;
 return moved;
}

// Tank observation uses hull and turret direction instead of
// unrestricted 360-degree enemy searches.
function tankObserve(t,other){
 if(!other.alive||other.team===t.team||other.vehicle)return null;
 if(other.kind==='tank'&&!other.crew.length)return null;

 const d=dist(t.pos,other.pos);
 const vehicle=other.kind==='tank';
 if(d>(vehicle?128:86))return null;
 if(!vehicle&&d<3.8)return null;

 const a=bearing(t.pos,other.pos);
 const turretAngle=Math.abs(diff(a,t.turretYaw));
 const hullAngle=Math.abs(diff(a,t.yaw));

 const gunner=turretAngle<.53;
 const commander=t.crew.length>=3&&turretAngle<1.12;
 const driver=t.crew.length>=2&&hullAngle<.62&&d<52;

 if(!gunner&&!commander&&!driver)return null;

 const from=t.pos.clone();from.y=2.17;
 const p=center(other);
 visionChecks++;
 if(!sight(from,p,t,other)||obscured(from,p))return null;

 return {
  other,point:p,
  rate:(gunner?1.5:commander?.78:.48)*
   (vehicle?1.4:1)*clamp(1.22-d/140,.36,1)*
   clamp(t.crew.length/4,.45,1)
 };
}

function updateTanks(dt){
 for(const t of tanks){
  t.reload=Math.max(0,t.reload-dt);
  t.recoil=damp(t.recoil,0,6,dt);
  t.gun.position.z=-1.1+t.recoil*.47;

  if(t.burning){
   t.smokeTime-=dt;
   if(t.smokeTime<=0){
    t.smokeTime=.3;
    const p=t.pos.clone();p.y=1.8;
    smokePuff(p,3.3,4.8,0x242926,.66);
    fragment(p,new V(R(-.5,.5),R(2,4),R(-.5,.5)),R(.28,.62),M.fire,.4);
    if(t.alive)damageTank(t,.85,null);
   }
   if(!t.alive){t.burnTime-=dt;if(t.burnTime<=0)t.burning=false}
  }
  if(!t.alive)continue;

  for(const s of t.crew)s.pos.copy(t.pos);
  t.engineNoise-=dt;
  if(t.crew.length&&t.engineNoise<=0){
   emitSound(t.pos,Math.abs(t.speed)>1?55:22,t.team,'engine',.85);
   t.engineNoise=.8;
  }

  if(t===player.vehicle||!t.ai||!t.crew.length)continue;

  t.memory-=dt;t.think-=dt;t.scanTime-=dt;

  if(t.think<=0){
   const elapsed=.24;
   t.think=elapsed;
   let best=null,score=-Infinity;
   for(const other of tanks.concat(soldiers)){
    const seen=tankObserve(t,other);
    if(!seen)continue;
    const value=seen.rate+(other.kind==='tank'?1:0)+
     (other===t.observed?.other?1.2:0);
    if(value>score){score=value;best=seen}
   }

   if(best){
    if(t.observed?.other!==best.other){
     t.identify=0;t.aimTime=0;t.target=null;
    }
    t.observed=best;
    t.identify=Math.min(1,t.identify+elapsed*best.rate);
    t.visual=true;t.lastSeen=best.point.clone();t.memory=5;
    if(t.identify>=1)t.target=best.other;
   }else{
    t.visual=false;t.observed=null;t.identify=0;t.target=null;t.aimTime=0;
   }
  }

  const goal=objectives[t.task];
  const desired=bearing(t.pos,goal);
  let speed=dist(t.pos,goal)>12?6:0;
  const traverse=.88*(.25+.75*t.turretHealth/100);

  if(t.lastSeen&&t.memory>0){
   const p=t.lastSeen;
   const dx=p.x-t.pos.x,dz=p.z-t.pos.z;
   const targetYaw=Math.atan2(dx,-dz);
   t.turretYaw=turn(t.turretYaw,targetYaw,traverse*dt);
   t.pitch=damp(t.pitch,Math.atan2(p.y-2.04,Math.hypot(dx,dz)),5,dt);

   if(t.visual&&Math.hypot(dx,dz)<56)speed=0;

   if(t.target&&t.visual&&Math.abs(diff(targetYaw,t.turretYaw))<.045){
    t.aimTime+=dt;

    if(t.aimTime>.65&&t.reload<=0){
     const fresh=tankObserve(t,t.target);
     if(fresh){
      const from=t.pos.clone();from.y=2.04;
      const d=fresh.point.clone().sub(from).normalize();
      const check=trace(from,d,t,from.distanceTo(fresh.point)+.5);
      if(check.target===t.target)cannon(t);
     }
     t.aimTime=0;
    }
   }else t.aimTime=0;
  }else{
   if(t.scanTime<=0){
    t.scanTime=R(2.3,4.8);
    t.scanAngle=R(-1.17,1.17);
   }
   t.turretYaw=turn(t.turretYaw,t.yaw+t.scanAngle,traverse*.65*dt);
   t.pitch=damp(t.pitch,0,4,dt);
  }

  let steering=clamp(diff(desired,t.yaw),-.7,.7);
  if(t.avoid>0){
   t.avoid-=dt;speed=-3;steering=t.team*.85;
  }
  const moved=driveTank(t,speed,steering,dt);
  if(speed>2&&moved<.005)t.stuck+=dt;else t.stuck=0;
  if(t.stuck>1.1){t.avoid=1.2;t.stuck=0}

  t.turret.rotation.y=t.yaw-t.turretYaw;t.gun.rotation.x=t.pitch;

  if(t.hp<23||t.burning){
   for(const s of t.crew.slice()){
    dismount(s,true);s.suppression=1;s.coverTime=0;s.panic=2;
   }
   t.ai=false;
  }
 }
}

// ============================================================
// FRUSTUM CULLING AND ANIMATION LOD
// ============================================================

const frustum=new T.Frustum(),projection=new T.Matrix4();
const viewSphere=new T.Sphere();
let visibleChunks=0,visibleHouses=0,visibleTroops=0,lodTroops=0;
let visibleStreets=0,visibleProps=0;

function prepareVisibility(){
 camera.updateMatrixWorld(true);
 projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
 frustum.setFromProjectionMatrix(projection);
 visibleChunks=visibleHouses=visibleTroops=lodTroops=visibleStreets=visibleProps=0;
 const p=camera.position;

 for(const c of chunks){
  const dx=c.sphere.center.x-p.x,dz=c.sphere.center.z-p.z;
  const range=c.grass?[19,38,68][quality]:[100,140,198][quality];
  const limit=range+c.sphere.radius;
  const visible=dx*dx+dz*dz<limit*limit&&frustum.intersectsBox(c.bounds);
  c.batch.visible=visible;
  if(visible){
   visibleChunks++;
   if(c.grass){
    const d=Math.sqrt(dx*dx+dz*dz);
    c.batch.count=Math.max(1,Math.floor(c.count*clamp(1.25-d/range*.52,.42,1)));
   }
  }
 }

 for(const s of streetSectors){
  const limit=s.detail?[12,24,55][quality]:[80,120,185][quality];
  s.root.visible=dist(p,s.center)<limit+17&&frustum.intersectsBox(s.bounds);
  if(s.root.visible)visibleStreets++;
 }
 for(const q of props){
  if(!q.alive){q.root.visible=false;continue}
  const d=dist(p,q);
  const range=q.type==='lamp'||q.type==='pole'?[62,86,130][quality]:[36,57,95][quality];
  viewSphere.center.set(q.x,q.h*.5,q.z);
  viewSphere.radius=Math.max(q.w,q.d,q.h)*.72+.4;
  q.root.visible=d<range&&(frustum.intersectsSphere(viewSphere)||shadows&&d<36);
  if(q.root.visible)visibleProps++;
 }
 for(const b of houses){
  const dx=b.x-p.x,dz=b.z-p.z,d2=dx*dx+dz*dz;
  const inside=Math.abs(dx)<b.w/2+.4&&Math.abs(dz)<b.d/2+.4;
  const inView=d2<[110,145,195][quality]**2&&frustum.intersectsBox(b.bounds);
  b.proxy.visible=inView&&!b.collapsed&&!b.falling&&d2>[32,46,75][quality]**2;
  const visible=inside||(inView&&!b.proxy.visible);
  b.root.visible=visible||shadows&&d2<42*42;
  if(visible)visibleHouses++;
  if(b.collapsed||!b.root.visible)continue;

  const detailRange=[12,20,42][quality]*(aim>.6?1.45:1);
  const roomRange=[19,28,52][quality]*(aim>.65?1.35:1);
  b.details.visible=visible&&(inside||d2<detailRange**2);
  b.interior.visible=inside||d2<roomRange**2;
  b.exterior.visible=true;b.structure.visible=true;
 }
 for(const t of tanks){
  viewSphere.center.set(t.pos.x,1.48,t.pos.z);viewSphere.radius=6;
  t.root.visible=t===player.vehicle||frustum.intersectsSphere(viewSphere)||
   shadows&&dist(t.pos,p)<35;
 }
}

function animateSoldier(s,dt){
 if(s.vehicle||s===player&&s.alive){hideSoldier(s);return}

 const d2=(s.pos.x-camera.position.x)**2+(s.pos.z-camera.position.z)**2;
 const limit=[95,130,158][quality];
 viewSphere.center.set(s.pos.x,s.pos.y+.9,s.pos.z);
 viewSphere.radius=1.48;
 if(d2>limit**2||!frustum.intersectsSphere(viewSphere)){
  hideSoldier(s);return;
 }

 visibleTroops++;
 const detail=[14,22,42][quality]*(aim>.65?1.42:1);
 const far=d2>detail**2;if(far)lodTroops++;
 const r=s.models[far?1:0];s.models[far?0:1].root.visible=false;

 const root=r.root;root.visible=true;root.position.copy(s.pos);
 root.position.y+=pavement(s.pos.x,s.pos.z);
 root.rotation.y=-s.yaw;

 if(!s.alive){
  s.fall=damp(s.fall||0,PI/2,6.7,dt);
  root.rotation.z=s.fall;root.position.y+=Math.sin(s.fall)*.19;return;
 }

 root.rotation.z=0;s.animationTime+=dt;
 const interval=far?1/22:d2>400?1/38:0;
 if(s.animationTime<interval)return;

 const step=Math.min(.1,s.animationTime);s.animationTime=0;
 const motion=Math.min(1,s.speed/3.2);
 s.walk+=step*(4+s.speed*2.1);

 r.hips.position.y=.86-s.crouch*.36+
  Math.abs(Math.sin(s.walk))*.035*motion-
  Math.min(.1,s.flinch*.36);

 r.chest.rotation.x=.06*motion+s.crouch*.12+s.flinch*.24;

 // Head turns independently from walking direction.
 const lookOffset=clamp(diff(s.lookYaw,s.yaw),-1.2,1.2);
 r.head.rotation.y=-lookOffset*.82;
 r.head.rotation.x=s.lookPitch*.7;
 r.chest.rotation.y=-lookOffset*.16;

 // Relaxed soldiers carry their rifles lower.
 r.arms.rotation.x=s.pitch+s.recoil*.075-
  (1-s.weaponReady)*.57-s.flinch*.4;

 for(let i=0;i<2;i++){
  const phase=Math.sin(s.walk+i*PI);
  r.thighs[i].rotation.x=phase*.61*motion+s.crouch*.9;
  r.shins[i].rotation.x=-Math.max(0,phase)*.67*motion-s.crouch*1.3;
 }
 r.hips.rotation.y=Math.sin(s.walk)*.045*motion;
 r.arms.rotation.z=s.reload>0?Math.sin((1-s.reload/2.15)*PI)*.48:0;
}

function updateSoldiers(dt){
 pathBudget=1;
 for(const s of soldiers){
  if(!s.alive){
   s.respawn-=dt;if(s.respawn<=0)respawn(s);
   animateSoldier(s,dt);continue;
  }
  s.cooldown=Math.max(0,s.cooldown-dt);
  s.gunFlash=Math.max(0,s.gunFlash-dt);
  s.recoil=damp(s.recoil,0,12,dt);
  if(s.reload>0){
   s.reload-=dt;
   if(s.reload<=0){
    s.reload=0;
    const count=Math.min(30-s.ammo,s.reserve);
    s.ammo+=count;s.reserve-=count;
   }
  }

  // All soldiers simulate, even outside the camera frustum.
  if(s!==player&&!s.vehicle){
   const d2=(s.pos.x-playerPos().x)**2+(s.pos.z-playerPos().z)**2;
   s.aiElapsed+=dt;s.aiDelay-=dt;
   if(s.aiDelay<=0){
    s.aiDelay=s.squad===playerSquad?1/30:
     d2<38**2?1/27:d2<80**2?1/18:1/10;
    updateAI(s,Math.min(.11,s.aiElapsed));
    s.aiElapsed=0;
   }
  }
  animateSoldier(s,dt);
 }
}

// ============================================================
// PLAYER
// ============================================================

function switchSoldier(manual=true){
 const members=playerSquad.members,index=members.indexOf(player);
 let next=null;
 for(let i=1;i<members.length;i++){
  const s=members[(index+i)%members.length];
  if(s.alive){next=s;break}
 }
 if(!next){
  if(manual)announce('NO OTHER SURVIVING SOLDIER');
  return false;
 }

 if(player.alive&&!player.vehicle){
  player.lookYaw=player.yaw;
  player.lookPitch=player.pitch;
  player.think=0;
  player.visual=false;
  player.target=null;
  player.identified=false;
  player.detection=0;
 }

 player=next;hideSoldier(player);
 yaw=player.vehicle?player.vehicle.turretYaw:player.yaw;
 pitch=player.vehicle?player.vehicle.pitch:0;
 player.smoothY=player.pos.y;
 aim=kick=repair=deadTimer=0;
 announce('CONTROLLING '+player.name);
 return true;
}

function respawn(s){
 if(s.vehicle)dismount(s,true);
 let x,z;
 for(let i=0;i<50;i++){
  x=s.squad.spawnX+R(-6,6);z=s.squad.spawnZ+R(-5,7);
  if(i===49){x=objectives[front].x;z=objectives[front].z+s.team*65}
  if(!blocked(x,z,.5)&&tanks.every(t=>Math.hypot(t.pos.x-x,t.pos.z-z)>3))break;
 }
 s.pos.set(x,0,z);
 Object.assign(s,{
  alive:true,hp:100,ammo:30,reserve:150,cooldown:0,reload:0,
  vehicle:null,crouch:0,jump:0,vy:0,smoothY:0,fall:0,speed:0,
  yaw:s.team===1?0:PI,pitch:0
 });
 resetMind(s);
 s.heardSerial=soundSerial;
 for(const m of s.models){
  m.root.visible=false;m.root.rotation.set(0,0,0);
 }
}

function infantryPlayer(dt){
 const s=player;
 const forward=(keys.KeyW?1:0)-(keys.KeyS?1:0);
 const side=(keys.KeyD?1:0)-(keys.KeyA?1:0);
 const norm=Math.max(1,Math.hypot(forward,side));
 const crouching=keys.ControlLeft||keys.ControlRight;
 const sprint=(keys.ShiftLeft||keys.ShiftRight)&&
  !aiming&&!firing&&!crouching&&(forward||side);

 s.crouch=damp(s.crouch,crouching?1:0,13,dt);
 aim=damp(aim,aiming&&s.reload<=0?1:0,14,dt);

 const speed=(sprint?6.8:4.25)*(1-s.crouch*.51)*(1-aim*.42);
 const dx=(Math.sin(yaw)*forward+Math.cos(yaw)*side)/norm;
 const dz=(-Math.cos(yaw)*forward+Math.sin(yaw)*side)/norm;
 const moved=moveEntity(s,dx*speed*dt,dz*speed*dt,.34);
 s.speed=moved/Math.max(.001,dt);
 s.yaw=yaw;s.pitch=pitch;s.lookYaw=yaw;s.lookPitch=pitch;

 if(keys.Space&&s.jump<=0&&!crouching)s.vy=4.9;
 s.vy-=15.4*dt;s.jump+=s.vy*dt;
 const house=houseAt(s.pos.x,s.pos.z);
 if(house&&s.jump>.52){s.jump=.52;s.vy=Math.min(0,s.vy)}
 if(s.jump<=0){s.jump=0;s.vy=0}

 s.walk+=s.speed*dt*2.34;
 const walking=Math.min(1,s.speed/4)*(s.jump<=0?1:0);
 const origin=eye(s);
 const groundY=s.pos.y+(house?0:pavement(s.pos.x,s.pos.z));
 if(Math.abs(s.smoothY-groundY)>1)s.smoothY=groundY;
 s.smoothY=damp(s.smoothY,groundY,17,dt);
 origin.y+=s.smoothY-s.pos.y;

 camera.position.copy(origin);
 camera.position.y+=Math.sin(s.walk*2)*.023*walking;
 camera.position.x+=R(-shake,shake);camera.position.y+=R(-shake,shake);
 camera.rotation.set(pitch+kick*.025,-yaw,Math.sin(s.walk)*.004*walking,'YXZ');
 camera.fov=77-aim*20+(sprint?s.speed*.55:0);
 camera.updateProjectionMatrix();camera.updateMatrixWorld();

 if(firing)shoot(s);
 steps-=dt;

 if(s.speed>.75&&s.jump<=0&&steps<=0){
  const stone=roadInfo(s.pos.x,s.pos.z)<1.8;
  const loudness=crouching?3:sprint?19:9;
  emitSound(s.pos,loudness*(stone?1.05:1),s.team,'step',.72);

  noise(.085,crouching?.016:.045,house?780:stone?1450:500);
  if(stone&&!house)noise(.045,crouching?.008:.025,3100,.015);
  steps=sprint?.26:crouching?.55:.39;
 }

 const hip=1-aim,progress=s.reload>0?1-s.reload/2.15:0;
 const rm=Math.sin(progress*PI);
 const breathing=Math.sin(gameTime*1.81)*.0024+Math.sin(gameTime*.84)*.0013;

 weapon.position.set(
  .203*hip+Math.sin(s.walk)*.012*walking*hip+rm*.07,
  -.216+.083*aim-Math.abs(Math.cos(s.walk))*.018*walking*hip-
   rm*.14-(sprint?.075:0)+breathing*(1-aim*.73),
  -.35+.085*aim+kick*.05+rm*.07
 );
 weapon.rotation.set(
  kick*.075-rm*.55-(sprint?.27:0),
  -.035*hip+rm*.36+(sprint?.32:0),
  -.035*hip+Math.sin(s.walk)*.025*walking*hip+rm*.55+
   Math.sin(gameTime*1.37)*.0025*(1-aim*.7)
 );
 leftArm.position.y=-.045-rm*.21;
 leftArm.position.z=-.45+rm*.24;
 muzzle.visible=flashTime>0;
 if(muzzle.visible)muzzle.scale.set(R(.04,.07),R(.04,.07),R(.1,.18));
 muzzleLight.intensity=muzzle.visible?.95:0;
 renderer.toneMappingExposure=damp(renderer.toneMappingExposure,house?1.17:1.08,4,dt);

 const t=nearbyTank();
 $('prompt').textContent=t?'[ E ] ENTER TANK     [ X ] BOARD SQUAD':
  s.pos.y>2.95?'UPPER FLOOR':'';
 $('action').textContent=s.reload>0?'RELOADING':
  s.ammo===0&&s.reserve===0?'OUT OF AMMUNITION':s.ammo<8?'R — RELOAD':'';
 $('scope').style.display='none';
 $('cross').style.opacity=1-aim;
 $('dot').style.display=aim>.75?'block':'none';
 $('cross').style.setProperty('--gap',(6+s.speed*1.05+kick*8)+'px');
}

function tankPlayer(dt){
 const t=player.vehicle;
 const forward=(keys.KeyW?1:0)-(keys.KeyS?1:0);
 const steer=(keys.KeyD?1:0)-(keys.KeyA?1:0);
 const boost=keys.ShiftLeft||keys.ShiftRight;
 driveTank(t,forward*(forward<0?7:boost?16:11),steer*.95,dt);

 aim=damp(aim,aiming?1:0,10,dt);
 const traverse=1.4*(.26+.74*t.turretHealth/100);
 t.turretYaw=turn(t.turretYaw,yaw,traverse*dt);
 t.pitch=damp(t.pitch,clamp(pitch,-.22,.33),8,dt);
 t.turret.rotation.y=t.yaw-t.turretYaw;
 t.gun.rotation.x=t.pitch;

 const d=dir(t.turretYaw,t.pitch);
 camera.position.copy(t.pos);camera.position.y=2.69;
 camera.position.addScaledVector(d,1.13);
 camera.position.x+=R(-shake,shake);camera.position.y+=R(-shake,shake);
 camera.lookAt(camera.position.clone().add(d));
 camera.fov=68-aim*37;
 camera.updateProjectionMatrix();camera.updateMatrixWorld();

 if(firing)cannon(t);

 $('scope').style.display='block';$('cross').style.opacity=1;
 $('dot').style.display='block';$('cross').style.setProperty('--gap','14px');
 $('prompt').textContent='[ E ] EXIT TANK     [ X ] SQUAD DISMOUNT';
 $('action').textContent=t.burning?'ENGINE FIRE':t.reload>0?'CANNON RELOADING':'';

 if(keys.KeyR){
  if(Math.abs(t.speed)<.5&&!firing){
   repair+=dt/(t.burning?3:6);
   $('action').textContent='REPAIRING '+Math.floor(repair*100)+'%';
   if(repair>=1){
    t.engine=Math.min(100,t.engine+55);
    t.leftTrack=Math.min(100,t.leftTrack+55);
    t.rightTrack=Math.min(100,t.rightTrack+55);
    t.turretHealth=Math.min(100,t.turretHealth+45);
    t.burning=false;repair=0;announce('REPAIRS COMPLETE');
   }
  }else{repair=0;$('action').textContent='STOP TO REPAIR'}
 }else repair=0;
}

function updatePlayer(dt){
 kick=damp(kick,0,12,dt);shake=damp(shake,0,8,dt);
 flashTime=Math.max(0,flashTime-dt);

 if(!player.alive){
  deadTimer-=dt;
  if(deadTimer<=0&&!switchSoldier(false)){
   if(!playerSquad.members.some(s=>s.alive)){
    playerSquad.members.forEach(respawn);
    player=playerSquad.members[0];yaw=pitch=0;
    announce('SQUAD REINFORCEMENTS');
   }
  }
  return;
 }

 if(player.vehicle)tankPlayer(dt);else infantryPlayer(dt);

 if(shadows){
  shadowTimer-=dt;
  if(shadowTimer<=0){
   sun.position.copy(playerPos()).add(new V(-47,75,28));
   sun.target.position.copy(playerPos());sun.target.updateMatrixWorld();
   renderer.shadowMap.needsUpdate=true;
   shadowTimer=quality===2?.045:.082;
  }
 }
}

// ============================================================
// CONQUEST MODE
// ============================================================

function invasion(dt){
 if(state!=='playing')return;
 if(blue<=0){finish(false);return}
 const p=objectives[front];let allied=0,enemy=0;
 for(const s of soldiers)if(s.alive&&!s.vehicle&&dist(s.pos,p)<12){if(s.team===1)allied++;else enemy++}
 for(const t of tanks)if(t.alive&&t.crew.length&&dist(t.pos,p)<12){if(t.team===1)allied+=2;else enemy+=2}
 p.contested=allied>0&&enemy>0;
 if(allied&&!enemy&&dist(playerPos(),p)<12&&player.alive)p.progress=Math.min(1,p.progress+dt/8);
 p.flag.position.y=7-p.progress*4;p.ring.material.color.set(0xffc347);
 if(p.progress>=1){
  p.owner=1;p.flag.material=M.blue;p.ring.material.color.set(0x66beff);p.flag.position.y=7;
  tone(420,780,.26,.055);blue+=25;red=++front;
  $('route').dataset.front=front;
  if(front===5){finish(true);return}
  const next=objectives[front];
  announce(p.title+' SECURED  •  +25 TICKETS  •  ADVANCE TO '+next.title,5);
  for(const q of squads){
   q.task=front;
   q.spawnX=clamp((q.team===1?p.x:next.x)+(q.spawnX===0?0:Math.sign(q.spawnX)*24),-77,77);
   q.spawnZ=q.team===1?p.z-22:next.z-58;
  }
  for(const s of soldiers){
   if(s.team===-1&&!s.vehicle){respawn(s)}
   if(s.team===1){s.reserve=150;if(s.alive)s.hp=100}
  }
  if(enemyTank.alive){enemyTank.pos.set(next.x,0,next.z-43);enemyTank.memory=0;enemyTank.target=null}
 }
 // Move the rally point up only once the player reaches the next approach.
 if(front&&playerPos().z<objectives[front].z+72){
  for(const q of squads)if(q.team===1){q.spawnX=objectives[front].x;q.spawnZ=objectives[front].z+64}
 }
 artilleryClock-=dt;
 if(artilleryClock<=0){
  artilleryClock=R(15,25);
  const impact=new V(p.x+R(-25,25),.3,p.z+R(-25,25));
  explosion(impact,true);blast(impact,.85,null);
 }
}

// ============================================================
// MAP, HUD AND AI INSPECTOR
// ============================================================

const map=$('map'),ctx=map.getContext('2d');
const markerVector=new V();
let fps=0,frameTime=0,frames=0,fpsTime=0;
let mapTimer=0,hudTimer=0,perfTimer=0,debugTimer=0;

function drawMap(){
 const c=ctx;
 c.fillStyle='#273b30';c.fillRect(0,0,350,350);
 c.save();c.translate(175,175);c.scale(1.68,1.68);c.translate(0,-playerPos().z);

 for(const s of streets){
  c.fillStyle='#8c887b';
  if(s.v)c.fillRect(s.c-s.w/2-1.6,-1100,s.w+3.2,1200);
  else c.fillRect(-100,s.c-s.w/2-1.6,200,s.w+3.2);
  c.fillStyle='#61615a';
  if(s.v)c.fillRect(s.c-s.w/2,-1100,s.w,1200);
  else c.fillRect(-100,s.c-s.w/2,200,s.w);
 }

 for(const b of houses){
  c.fillStyle=b.collapsed?'#514c41':'#777569';
  c.fillRect(b.x-b.w/2,b.z-b.d/2,b.w,b.d);
 }
 c.fillStyle='#afa993';
 for(const b of obstacles){
  if(Math.abs(b.z-playerPos().z)>115||!b.active||b.bottom>.3||b.floor)continue;
  c.fillRect(b.x1,b.z1,Math.max(.6,b.w),Math.max(.6,b.d));
 }

 for(const p of objectives){
  c.fillStyle=p.owner===1?'#61bfee':p.owner===-1?'#f17c5f':'#c9c8ae';
  c.beginPath();c.arc(p.x,p.z,7.8,0,TAU);c.fill();
  c.fillStyle='#16231b';c.textAlign='center';c.font='bold 9px Arial';
  c.fillText(p.name,p.x,p.z+3);
 }

 for(const s of soldiers){
  if(!s.alive||s.vehicle)continue;

  // No automatic proximity radar for enemy infantry.
  if(s.team===-1&&!showAI){
   const reported=playerSquad.members.some(m=>
    m.alive&&m!==player&&m.visual&&m.target===s);
   if(!reported)continue;
  }

  if(showAI&&s.team===-1){
   c.save();c.translate(s.pos.x,s.pos.z);c.rotate(s.lookYaw);
   c.fillStyle=s.visual?'#ff685032':'#e7cb7330';
   c.beginPath();c.moveTo(0,0);
   c.arc(0,0,12,-PI/2-.95,-PI/2+.95);
   c.closePath();c.fill();c.restore();
  }

  c.fillStyle=s===player?'#fff6a0':s.squad===playerSquad?'#9be39a':
   s.team===1?'#61c2ff':'#ff8061';
  c.beginPath();c.arc(s.pos.x,s.pos.z,s===player?2.7:1.5,0,TAU);c.fill();
 }

 for(const t of tanks){
  if(t.team===-1&&!showAI){
   const reported=playerSquad.members.some(s=>s.visual&&s.target===t);
   if(!reported)continue;
  }
  c.save();c.translate(t.pos.x,t.pos.z);c.rotate(t.yaw);
  c.fillStyle=!t.alive?'#262925':t===player.vehicle?'#fff69a':
   t.team===1?'#65c5ff':'#ff8569';
  c.fillRect(-2,-3,4,6);c.fillRect(-.6,-5,1.2,5);c.restore();
 }

 const p=playerPos();
 c.save();c.translate(p.x,p.z);
 c.rotate(player.vehicle?player.vehicle.turretYaw:yaw);
 c.fillStyle='#fff09a45';
 c.beginPath();c.moveTo(0,0);c.lineTo(-7,-14);c.lineTo(7,-14);
 c.closePath();c.fill();
 c.fillStyle='#fff2a4';c.beginPath();c.moveTo(0,-4);
 c.lineTo(-2.4,2.4);c.lineTo(2.4,2.4);c.closePath();c.fill();
 c.restore();c.restore();
 c.strokeStyle='#ffffff30';c.lineWidth=2;c.strokeRect(1,1,348,348);
}

function placeMarker(e,x,y,z,text,color){
 markerVector.set(x,y,z).project(camera);
 const v=markerVector;
 if(v.z>1||v.z< -1||Math.abs(v.x)>1||Math.abs(v.y)>1){
  e.style.display='none';return;
 }
 e.style.display='block';
 e.style.left=(v.x*.5+.5)*innerWidth+'px';
 e.style.top=(-v.y*.5+.5)*innerHeight+'px';
 e.style.color=color;
 if(e.innerHTML!==text)e.innerHTML=text;
}

function updateMarkers(){
 for(const p of objectives){
  if(p!==objectives[front]){p.marker.style.display='none';continue}
  const d=Math.round(dist(playerPos(),p));
  placeMarker(p.marker,p.x,8.8,p.z,
   '<b>'+p.name+'</b>'+d+' M',
   p.owner===1?'#86d2ff':p.owner===-1?'#ff8669':'#eee2bd');
 }
 for(const s of soldiers){
  if(!s.marker)continue;
  if(!s.alive||s===player||s.vehicle||dist(s.pos,playerPos())>62){
   s.marker.style.display='none';continue;
  }
  const squad=s.squad===playerSquad;
  placeMarker(s.marker,s.pos.x,s.pos.y+2.1,s.pos.z,
   squad?'◆ '+s.name:'◆',squad?'#99e59b':'#86cfff');
 }
 for(const t of tanks){
  if(t===player.vehicle||!t.alive||t.team!==1||dist(t.pos,playerPos())>90){
   t.marker.style.display='none';continue;
  }
  placeMarker(t.marker,t.pos.x,3.35,t.pos.z,
   '▰ '+Math.round(dist(t.pos,playerPos()))+' M','#a3d8f1');
 }
}

function aiInspector(){
 let best=null,nearest=Infinity;
 for(const s of soldiers){
  if(!s.alive||s.vehicle||s.team===1)continue;
  const d=dist(s.pos,playerPos());
  if(d<nearest){nearest=d;best=s}
 }
 if(!best){
  $('debug').textContent='AI INSPECTOR\nNo active enemy infantry.';
  return;
 }

 const s=best;
 const angle=Math.abs(diff(bearing(s.pos,playerPos()),s.lookYaw))*180/PI;
 const target=s.target===player?'YOU':
  s.target===player.vehicle&&player.vehicle?'YOUR TANK':
  s.target?'OTHER UNIT':'NONE';

 $('debug').textContent=
  'HUMAN INSTINCT / AI INSPECTOR\n'+
  'NEAREST ENEMY      #'+s.id+'\n'+
  'DISTANCE           '+nearest.toFixed(1)+' m\n'+
  'BEHAVIOR           '+s.state+'\n'+
  'YOU / HEAD ANGLE   '+angle.toFixed(0)+'°\n'+
  'REAR BLIND SPOT    '+(angle>88?'YES':'NO')+'\n'+
  'DETECTION          '+Math.round(s.detection*100)+'%\n'+
  'CURRENT TARGET     '+target+'\n'+
  'VISUAL CONTACT     '+(s.visual?'YES':'NO')+'\n'+
  'REACTION DELAY     '+s.reaction.toFixed(2)+' s\n'+
  'WEAPON READY       '+Math.round(s.weaponReady*100)+'%\n'+
  'SUPPRESSION        '+Math.round(s.suppression/2.5*100)+'%\n'+
  'MORALE             '+Math.round(s.morale*100)+'%\n'+
  'LAST OBSERVATION   '+(s.lastSeen?
    (gameTime-s.lastSeenTime).toFixed(1)+' s ago':'NONE')+'\n'+
  'HEARD SOMETHING    '+(s.heard&&gameTime-s.heardTime<6?'YES':'NO')+'\n'+
  'SQUAD REPORT       '+(s.report&&gameTime-s.reportTime<7?'YES':'NO');
}

function updateHUD(dt){
 damageTime=Math.max(0,damageTime-dt);
 hitTime=Math.max(0,hitTime-dt);
 noticeTime=Math.max(0,noticeTime-dt);
 $('blood').style.opacity=Math.min(.82,damageTime*1.3);
 $('hit').style.opacity=hitTime>0?1:0;
 if(noticeTime<=0)$('notice').textContent='';

 hudTimer-=dt;mapTimer-=dt;perfTimer-=dt;debugTimer-=dt;

 if(hudTimer<=0){
  hudTimer=.075;
  const s=player,t=s.vehicle;
  $('blue').textContent=blue;$('red').textContent=red+'/5';
  objectives.forEach((o,i)=>$('f'+i).style.background=i<front?'#3678aa':i===front?'#ae7821':'#393f42');
  $('hp').textContent=Math.ceil(t?t.hp:s.hp);
  $('health').style.width=clamp(t?t.hp:s.hp,0,100)+'%';
  $('health').style.background=(t?t.hp:s.hp)<35?'#f37f60':'#a4dfaf';
  $('role').textContent=t?'ARMORED CREW • '+s.name:
   (s.index===0?'SQUAD LEADER':'RIFLEMAN')+' • '+s.name;
  $('gunname').textContent=t?'120 MM / MAIN CANNON':'AR-46 / SERVICE RIFLE';
  $('ammo').textContent=t?(t.reload>0?'0':'1'):s.ammo;
  $('reserve').textContent=t?' / '+(t.reload>0?t.reload.toFixed(1)+'s':'READY'):
   ' / '+s.reserve;
  $('reloadbar').style.width=100*(t?1-t.reload/t.reloadMax:
   s.reload>0?1-s.reload/2.15:s.ammo/30)+'%';
  $('kills').textContent=kills+' ELIMINATIONS';
  $('vehicle').style.display=t?'block':'none';

  if(t){
   const line=(name,value)=>name+' <span style="float:right;color:'+
    (value<35?'#ff8769':'#a9deb0')+'">'+Math.ceil(value)+'%</span><br>';
   $('vehicle').innerHTML='<div class="small">VEHICLE SYSTEMS</div>'+
    line('ENGINE',t.engine)+line('LEFT TRACK',t.leftTrack)+
    line('RIGHT TRACK',t.rightTrack)+line('TURRET',t.turretHealth)+
    'CREW <span style="float:right">'+t.crew.length+' / 5</span><br>'+
    'SPEED <span style="float:right">'+Math.round(Math.abs(t.speed)*3.6)+' KM/H</span>'+
    (t.burning?'<br><span style="color:#ff7755">FIRE — HOLD R</span>':'');
  }

  let message='';
  for(const p of objectives){
   if(dist(playerPos(),p)<12){
    message=p.title+' — '+(p.contested?'CONTESTED':
     p.owner===1?'SECURED':p!==objectives[front]?'LOCKED':'CAPTURING '+Math.round(p.progress*100)+'%');
   }
  }
  $('objective').textContent=message;
  $('status').innerHTML=
   '<b style="color:#d9c398">'+fps+' FPS</b> &nbsp; '+qualities[quality]+
   '<br>INVASION / '+objectives[front].title+' • '+Math.round(dist(playerPos(),objectives[front]))+' M';
  updateMarkers();
 }

 if(mapTimer<=0){
  mapTimer=.16;drawMap();
  let html='<div class="small">SQUAD / '+playerSquad.order+'</div>';
  for(const s of playerSquad.members){
   const color=!s.alive?'#e77e65':s===player?'#f2d596':'#add9b5';
   const text=!s.alive?'KIA '+Math.ceil(s.respawn)+'s':
    s.vehicle?'CREW':s===player?Math.ceil(s.hp)+' HP':
    s.state+' · '+Math.ceil(s.hp);
   html+='<div class="member" style="color:'+color+'"><span>'+
    (s===player?'▸ ':'')+s.name+'</span><span>'+text+'</span></div>';
  }
  $('squad').innerHTML=html;
 }

 if(showAI&&debugTimer<=0){debugTimer=.13;aiInspector()}

 if(showPerf&&perfTimer<=0){
  perfTimer=.25;
  const info=renderer.info;
  $('perf').textContent=
   'IRON FRONT / PERFORMANCE\n'+
   'FPS                '+fps+'\n'+
   'FRAME TIME         '+frameTime.toFixed(2)+' ms\n'+
   'DRAW CALLS         '+info.render.calls+'\n'+
   'TRIANGLES          '+info.render.triangles.toLocaleString()+'\n'+
   'VISIBLE HOUSES     '+visibleHouses+' / '+houses.length+'\n'+
   'STREET SECTORS     '+visibleStreets+' / '+streetSectors.length+'\n'+
   'STREET PROPS       '+visibleProps+' / '+props.length+'\n'+
   'VEGETATION CHUNKS  '+visibleChunks+'\n'+
   'VISIBLE SOLDIERS   '+visibleTroops+'\n'+
   'DISTANT MODELS     '+lodTroops+'\n'+
   'VISION CHECKS      '+visionChecks+'\n'+
   'HEARING CHECKS     '+hearingChecks+'\n'+
   'SOUND EVENTS       '+sounds.length+'\n'+
   'COLLISION TESTS    '+collisionTests+'\n'+
   'RAY BOX TESTS      '+rayTests+'\n'+
   'DEBRIS             '+fragments.length+'\n'+
   'SMOKE              '+smoke.length+'\n'+
   'GEOMETRIES         '+info.memory.geometries+'\n'+
   'TEXTURES           '+info.memory.textures+'\n'+
   'QUALITY            '+qualities[quality]+'\n'+
   'SHADOWS            '+(shadows?'ON':'OFF');
 }
}

// ============================================================
// INPUT AND DEPLOYMENT
// ============================================================

function selectRole(role){
 deployment=role;
 $('infantry').classList.toggle('active',role==='infantry');
 $('armored').classList.toggle('active',role==='armored');
}
$('infantry').onclick=()=>selectRole('infantry');
$('armored').onclick=()=>selectRole('armored');

function clearInput(){
 for(const k of Object.keys(keys))keys[k]=false;
 firing=false;aiming=false;
}

let ignoreLookUntil=0;
function lockMouse(){
 ignoreLookUntil=performance.now()+180;
 try{
  const result=renderer.domElement.requestPointerLock();
  if(result&&result.catch)result.catch(()=>{});
 }catch(e){}
}

function startGame(){
 initAudio();

 for(const s of alliedCrew.members)board(s,alliedTank,true);
 for(const s of enemyCrew.members)board(s,enemyTank,true);

 if(deployment==='armored'){
  playerSquad.order='BOARD';
  playerSquad.boardTank=personalTank;
  for(const s of playerSquad.members)board(s,personalTank,true);
 }else{
  playerSquad.order='FOLLOW';
  player.pos.set(0,0,72);
 }

 for(const s of soldiers){
  if(!s.vehicle&&(
   blocked(s.pos.x,s.pos.z,.36)||
   tanks.some(t=>dist(t.pos,s.pos)<2.45)
  ))respawn(s);
 }

 yaw=0;pitch=0;state='playing';
 $('menu').style.display='none';
 $('hud').style.display='block';
 announce('TAKE A • HOLD THE FLAG FOR 8 SECONDS',3);
 updatePlayer(.016);prepareVisibility();
 lockMouse();
}

function pauseGame(){
 if(state!=='playing')return;
 state='paused';clearInput();
 $('menu').style.display='flex';
 $('roles').style.display='none';
 $('eyebrow').textContent='BATTLE PAUSED';
 $('mission').textContent='Your squad is waiting. Resume the battle when ready.';
 $('deploy').textContent='RESUME ▶';
 if(document.pointerLockElement)document.exitPointerLock();
}
function resumeGame(){
 state='playing';clearInput();
 $('menu').style.display='none';$('hud').style.display='block';
 initAudio();lockMouse();
}
function finish(win){
 if(state!=='playing')return;
 state='ended';clearInput();
 if(document.pointerLockElement)document.exitPointerLock();
 $('hud').style.display='none';$('menu').style.display='flex';
 $('roles').style.display='none';
 $('eyebrow').textContent=win?'VICTORY — CAMPAIGN WON':'DEFEAT — NO TICKETS LEFT';
 $('mission').textContent=front+' of 5 cities secured • '+kills+' eliminations';
 $('deploy').textContent='NEW BATTLE ▶';
}
$('deploy').onclick=()=>{
 if(state==='menu')startGame();
 else if(state==='paused')resumeGame();
 else if(state==='ended')location.reload();
};

document.addEventListener('pointerlockchange',()=>{
 ignoreLookUntil=performance.now()+120;
 if(!document.pointerLockElement&&state==='playing')pauseGame();
});
window.addEventListener('blur',()=>{
 clearInput();
 if(state==='playing')pauseGame();
});
document.addEventListener('visibilitychange',()=>{
 if(document.hidden&&state==='playing')pauseGame();
});
window.addEventListener('contextmenu',e=>e.preventDefault());

window.addEventListener('mousemove',e=>{
 if(state!=='playing'||!player.alive)return;
 if(performance.now()<ignoreLookUntil||Math.abs(e.movementY)>260||Math.abs(e.movementX)>450)return;
 const sensitivity=.0021*(1-aim*.53);
 yaw+=e.movementX*sensitivity;
 pitch=clamp(pitch-e.movementY*sensitivity,
  player.vehicle?-.22:-1.45,player.vehicle?.33:1.45);
});

window.addEventListener('mousedown',e=>{
 if(state!=='playing')return;
 if(!document.pointerLockElement)lockMouse();
 if(e.button===0)firing=true;
 if(e.button===2)aiming=true;
});
window.addEventListener('mouseup',e=>{
 if(e.button===0)firing=false;
 if(e.button===2)aiming=false;
});

window.addEventListener('keydown',e=>{
 if(['Space','ControlLeft','ControlRight','F3','F4'].includes(e.code)){
  e.preventDefault();
 }
 if(e.repeat)return;

 if(e.code==='KeyF'){
  if(!document.fullscreenElement){
   document.documentElement.requestFullscreen?.().catch(()=>{});
  }else document.exitFullscreen?.();
  return;
 }
 if(e.code==='KeyH'){toggleShadows();return}
 if(e.code==='KeyG'){cycleQuality();return}
 if(e.code==='F3'){
  showPerf=!showPerf;
  $('perf').style.display=showPerf?'block':'none';
  return;
 }
 if(e.code==='F4'){
  showAI=!showAI;
  $('debug').style.display=showAI?'block':'none';
  return;
 }
 if(state!=='playing')return;
 keys[e.code]=true;

 switch(e.code){
  case 'KeyE':interact();break;
  case 'KeyX':squadBoard();break;
  case 'KeyQ':switchSoldier();break;
  case 'KeyZ':order('FOLLOW');break;
  case 'KeyC':order('HOLD');break;
  case 'KeyV':order('ADVANCE');break;
  case 'KeyR':
   if(!player.vehicle&&player.alive)reload(player);
   break;
  case 'Escape':pauseGame();break;
 }
});
window.addEventListener('keyup',e=>keys[e.code]=false);

// ============================================================
// MAIN LOOP
// ============================================================

let last=performance.now(),menuTime=0,dustTimer=0;

function render(){
 renderer.info.reset();
 renderer.clear();
 sky.position.copy(camera.position);
 renderer.render(scene,camera);
 if(state==='playing'&&player.alive&&!player.vehicle){
  renderer.clearDepth();
  renderer.render(viewScene,viewCamera);
 }
}

function loop(now){
 requestAnimationFrame(loop);

 const raw=Math.max(.0001,(now-last)/1000);
 last=now;
 const dt=Math.min(.05,raw);

 frames++;fpsTime+=raw;
 if(fpsTime>=.55){
  fps=Math.round(frames/fpsTime);
  frameTime=fpsTime*1000/frames;
  fpsTime=0;frames=0;
  if(state==='playing'&&quality===1){
   const target=clamp(adaptive+(fps<39?-.08:fps>57?.025:0),.55,1);
   if(adaptive!==target){adaptive=target;resize()}
  }
 }

 if(state!=='playing')return;

 collisionTests=0;rayTests=0;visionChecks=0;hearingChecks=0;
 gameTime+=dt;
 navClock-=dt;

 if(navDirty&&navClock<=0)rebuildNav();

 updateSounds();
 updatePlayer(dt);
 updateTanks(dt);
 updateSquads(dt);
 prepareVisibility();
 updateSoldiers(dt);
 updateBuildings(dt);
 updateParticles(dt);
 invasion(dt);if(state!=='playing')return;

 dustTimer-=dt;
 if(dustTimer<=0){
  dustTimer=R(.7,1.6);
  const p=playerPos();
  const x=p.x+R(-22,22),z=p.z+R(-22,22);
  if(roadInfo(x,z)<.5&&!houseAt(x,z)){
   smokePuff(new V(x,.1,z),R(.65,1.8),R(1.6,3.2),0xb7a88c,.095);
  }
 }

 updateHUD(dt);
 render();
}


requestAnimationFrame(loop);

}