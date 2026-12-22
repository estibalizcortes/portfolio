import * as THREE from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {createRoom} from './room.js';
import {createFiona,createLovebirds,createGuppies} from './creatures.js';
import {createPixelRoom} from './pixelroom.js';
import {createWorld,createTankWater,createAir,dayAt} from './world.js';
import {createFX} from './fx.js';
import {createPainting} from './painting.js';

const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const {clamp,lerp,smootherstep}=THREE.MathUtils,V3=(...a)=>new THREE.Vector3(...a);
const calm=matchMedia('(prefers-reduced-motion: reduce)').matches;
const body=document.body,secs=$$('main section'),links=$$('[data-nav]');
const ids=secs.map(s=>s.id);
const mobile=()=>innerWidth<820;

/* Planos: dos por sección (entrada y salida). pos, mira, fov, desplazamiento del encuadre, enfoque suave */
const K=[
 {p:[1.6,2.5,17.5],l:[0,2.55,-1],f:30,s:.215,a:.2},{p:[1.1,2.1,12.5],l:[.1,1.85,-1],f:30,s:.2,a:.25},
 {p:[.95,1.42,.1],l:[.75,1.13,-2],f:34,s:.2,a:.9},{p:[1.22,1.17,-1.83],l:[.2,1.08,-2.14],f:58,s:.12,a:.35,m:[1.1,1.17,-1.8]},
 {p:[-.55,1.55,-.15],l:[-1.5,1.05,-2.1],f:36,s:-.2,a:.8},{p:[-1.38,1.2,-1.05],l:[-1.5,1.02,-2.2],f:34,s:-.2,a:.9},
 {p:[1.45,1.6,.15],l:[2.15,1.7,-1.9],f:32,s:.2,a:1},{p:[2.5,1.78,-.35],l:[2.15,1.72,-1.9],f:32,s:.2,a:1},
 {p:[1.7,1.42,2.75],l:[2.7,1.3,.7],f:26,s:-.23,a:1},{p:[3.05,1.3,2.6],l:[2.7,1.32,.7],f:25,s:-.23,a:1},
 {p:[-1.7,1.6,1.1],l:[-3.3,1.35,-2.2],f:36,s:.2,a:.8},{p:[-2.7,1.45,.2],l:[-3.3,1.3,-2.2],f:34,s:.2,a:.8},
 {p:[-1.5,1.62,3.3],l:[-2.75,1.22,.8],f:32,s:-.2,a:.8},{p:[-2.0,1.4,2.5],l:[-2.72,1.28,.8],f:32,s:-.2,a:.8},
 {p:[3.1,1.6,1.3],l:[3.38,1.4,-2.5],f:36,s:.19,a:.5},{p:[3.38,1.62,-1.75],l:[3.55,1.95,-8],f:44,s:.13,a:.12}
].map(k=>({p:V3(...k.p),l:V3(...k.l),f:k.f,s:k.s,a:k.a}));
// Tope de avance por tramo: cuanto más lejos o más giro, más despacio (unos 4 m/s de cámara)
const TOPE=K.slice(1).map((b,i)=>{const a=K[i],w=a.p.distanceTo(b.p)+1.6*a.l.clone().sub(a.p).angleTo(b.l.clone().sub(b.p));return clamp(4/(1.875*w*(i===2?2.4:i===14?2.2:1)),.62,1.6)});
const HIT=[['sobremi',[.75,1.1,-2],[1.4,.8,.6]],['tecnologias',[-1.5,1,-2.05],[1.6,.8,.8]],['experiencia',[2.15,1.75,-1.9],[.85,1.1,.85]],['fitona',[2.7,1.2,.7],[.7,.9,.6]],['formacion',[-3.3,1.2,-2.25],[1.1,2.4,.5]],['aficiones',[-2.75,1.2,.8],[1.1,1.4,.6]],['contacto',[3.4,1.1,-2.5],[.95,2.2,.25]]];

let q=0,qs=0,qt=0,fly=null,flat=false,running=false,playing=false;
const pose={p:V3(),l:V3(),f:30,s:0,a:0,T:0};
const ease=u=>smootherstep(u,0,1);

function measure(){ // posición de lectura -> fotograma clave continuo
  const mid=innerHeight*.5,R=secs.map(s=>s.getBoundingClientRect());
  if(mid<R[0].top)return 0;
  for(let i=0;i<R.length;i++){
    if(mid<=R[i].bottom)return 2*i+clamp((mid-R[i].top)/R[i].height,0,1);
    if(i<R.length-1&&mid<R[i+1].top)return 2*i+1+(mid-R[i].bottom)/(R[i+1].top-R[i].bottom);
  }
  return K.length-1;
}
function poseAt(v,o){
  const i=clamp(Math.floor(v),0,K.length-2),gap=i%2===1,a=K[i],b=K[i+1],r=clamp((v-i)*(i===2?2.4:i===14?2.2:1),0,1),u=gap?ease(r):r*r*(3-2*r);
  o.p.lerpVectors(a.p,b.p,u);o.l.lerpVectors(a.l,b.l,u);
  if(gap){const d=a.p.distanceTo(b.p),k=Math.sin(Math.PI*u);o.p.z+=k*Math.min(.9,d*.16);o.p.y+=k*.02*d;}
  o.f=lerp(a.f,b.f,u);o.s=lerp(a.s,b.s,u);o.a=lerp(a.a,b.a,u);o.T=(i>>1)+(gap?u:0);return o;
}

function goTo(id,push=true){
  const s=document.getElementById(id);if(!s)return;
  if(flat){s.scrollIntoView({behavior:calm?'auto':'smooth'});return}
  const far=Math.abs(2*ids.indexOf(id)-qt)>1.2;
  if(far)fly={p:pose.p.clone(),l:pose.l.clone(),f:pose.f,s:pose.s,a:pose.a,T:pose.T,t:0};
  const anchor=mobile()||id==='inicio'?s:($('.txt',s)||s);
  const r=anchor.getBoundingClientRect(),y=scrollY+r.top-(mobile()?0:Math.max(110,(innerHeight-r.height)/2));
  scrollTo({top:Math.max(0,y),behavior:'instant'});
  qt=measure();if(far)q=qs=qt;
  if(push)try{history.replaceState(null,'','#'+id)}catch{}
}

/* ---------- navegación y modo texto (funciona sin WebGL) ---------- */
const dlg=$('#indice');
document.addEventListener('click',e=>{const a=e.target.closest('a[href^="#"]');if(!a)return;e.preventDefault();if(dlg.open)dlg.close();goTo(a.getAttribute('href').slice(1))});
$('#imprimir').onclick=()=>print();
$('#menu').onclick=()=>dlg.showModal();dlg.addEventListener('click',e=>{if(e.target===dlg)dlg.close()});
const tb=$$('.modo');
function setFlat(v,keep){flat=v;body.classList.toggle('flat',v);if(v)body.classList.add('ready');tb.forEach(b=>b.textContent=v?'Volver a la habitación':'CV en texto');if(!keep)scrollTo(0,0);if(!v&&!running)boot();qt=qs=q=measure()}
tb.forEach(b=>b.onclick=()=>{if(dlg.open)dlg.close();setFlat(!flat);try{history.replaceState(null,'',flat?'#cv':'#inicio')}catch{}});
const io=new IntersectionObserver(es=>es.forEach(e=>e.target.classList.toggle('in',e.isIntersecting)),{rootMargin:'-8% 0px -8% 0px'});
$$('.txt').forEach(t=>io.observe(t));

/* ---------- escena ---------- */
function boot(){
  const cv=$('#gl');
  let r;try{r=new THREE.WebGLRenderer({canvas:cv,powerPreference:'high-performance',antialias:false})}catch{setFlat(true,true);tb.forEach(b=>b.hidden=true);body.classList.add('ready');return}
  running=true;
  // gráficas integradas y móviles: sin profundidad de campo y con menos muestras
  const gi=r.getContext(),dbg=gi.getExtension('WEBGL_debug_renderer_info'),gpu=dbg?gi.getParameter(dbg.UNMASKED_RENDERER_WEBGL):'';
  // Sin GPU real (robots de buscadores, equipos sin aceleración) el 3D bloquearía la página: se muestra el CV.
  if(/SwiftShader|llvmpipe|Basic Render/i.test(gpu)){r.dispose();r.forceContextLoss();setFlat(true,true);tb.forEach(b=>b.hidden=true);body.classList.add('ready');return}
  const lite=mobile()||/Intel|Radeon\(TM\) (Graphics|\d+M)|Vega|Mali|Adreno|PowerVR|SwiftShader|Basic Render/i.test(gpu);
  r.toneMapping=THREE.ACESFilmicToneMapping;r.shadowMap.enabled=true;r.shadowMap.autoUpdate=false;r.shadowMap.type=THREE.PCFSoftShadowMap;
  const scene=new THREE.Scene(),cam=new THREE.PerspectiveCamera(30,1,.02,200);
  scene.environment=new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment(),.04).texture;
  let pr=Math.min(devicePixelRatio,lite?(mobile()?1.5:1):1.75);r.setPixelRatio(pr);r.setSize(innerWidth,innerHeight,false);
  const fx=createFX(r,scene,cam,lite);

  const world=createWorld(lite),room=createRoom(),air=createAir(lite),water=createTankWater();
  const fiona=createFiona(),birds=createLovebirds(),fish=createGuppies(45),px=createPixelRoom(),art=createPainting();
  water.group.position.set(.75,1.13,-2);fish.group.position.set(.75,1.13,-2);
  birds.group.position.set(2.15,1.75,-1.9);fiona.group.position.set(2.7,1.15,.7);fiona.group.rotation.y=-.12;fiona.group.scale.setScalar(1.25);
  scene.add(world.group,room.group,air.group,water.group,fish.group,birds.group,fiona.group);
  const A=room.anchors;px.calm=calm;

  // Portátil: la habitación pixel art original, viva
  const sc=document.createElement('canvas');sc.width=640;sc.height=400;const sx=sc.getContext('2d');sx.imageSmoothingEnabled=false;
  const st=new THREE.CanvasTexture(sc);st.colorSpace=THREE.SRGBColorSpace;st.anisotropy=8;
  A.screen.material=new THREE.MeshBasicMaterial({map:st,toneMapped:false,color:'#e8e2e4'});
  const at=new THREE.CanvasTexture(art.canvas);at.colorSpace=THREE.SRGBColorSpace;at.anisotropy=8;
  A.canvas.material=new THREE.MeshStandardMaterial({map:at,roughness:.62,bumpMap:at,bumpScale:1.2,envMapIntensity:.5});

  const sun=new THREE.DirectionalLight('#fff',3);sun.castShadow=true;sun.shadow.mapSize.setScalar(lite?1024:2048);sun.shadow.radius=5;sun.shadow.normalBias=.025;sun.shadow.bias=-.0004;
  Object.assign(sun.shadow.camera,{left:-6,right:6,top:5,bottom:-4,near:.5,far:18});sun.target.position.set(0,1,-.5);
  const hemi=new THREE.HemisphereLight('#fff','#a0654a',1);
  const lamp=new THREE.PointLight('#ffbd73',0,4.5,1.7);
  const tank=new THREE.PointLight('#5fe0e6',1,3.6,1.6);tank.position.set(.75,1.45,-1.55);
  const fairy=(lite?[0]:[-2,2]).map(x=>{const l=new THREE.PointLight('#ffb066',0,6.5,1.5);l.position.set(x,2.7,-1.5);scene.add(l);return l});
  const key=new THREE.PointLight('#ffd9b5',0,3.2,1.4); // relleno discreto que acompaña a la cámara
  scene.add(sun,sun.target,hemi,lamp,tank);if(!lite)scene.add(key);

  const hits=HIT.map(([id,p,s])=>{const m=new THREE.Mesh(new THREE.BoxGeometry(...s),new THREE.MeshBasicMaterial());m.position.set(...p);m.userData.id=id;m.updateMatrixWorld();return m});

  /* interacción */
  const mouse=new THREE.Vector2(),sm=new THREE.Vector2(),ray=new THREE.Raycaster(),lookP=V3(),pl=new THREE.Plane(),fishP=V3(),home=V3();
  let hover=null,spread=0,spreadT=0,excite=0,painting=false,lastMove=-9,vel=0,t=0;
  const tip=$('#tip'),names={sobremi:'Sobre mí',tecnologias:'Tecnologías',experiencia:'Experiencia',fitona:'FITona',formacion:'Formación',aficiones:'Aficiones',contacto:'Contacto'};
  const here=()=>ids[Math.round(clamp(q-.5,0,14)/2)];
  const free=e=>!e.target.closest?.('a,button,.txt,dialog,header');
  const uvArt=()=>{ray.setFromCamera(mouse,cam);return ray.intersectObject(A.canvas)[0]?.uv};
  addEventListener('pointermove',e=>{
    mouse.set(e.clientX/innerWidth*2-1,1-e.clientY/innerHeight*2);lastMove=t;
    if(flat||playing)return;
    const id=here();
    if(painting){const u=uvArt();u?art.stroke(u.x,1-u.y):art.lift();return}
    hover=null;
    if(free(e)&&e.pointerType!=='touch'){ray.setFromCamera(mouse,cam);const h=ray.intersectObjects(hits)[0];if(h)hover=h.object.userData.id}
    let m='';if(hover)m=hover!==id?names[hover]:{fitona:'Haz que Fiona abra las alas',tecnologias:'Jugar en la habitación original',aficiones:'Pinta sobre el lienzo',experiencia:'Saluda a los agapornis'}[id]||'';
    tip.textContent=m;tip.classList.toggle('on',!!m);tip.style.transform=`translate(${Math.min(e.clientX+18,innerWidth-250)}px,${e.clientY+18}px)`;
    body.style.cursor=m?'pointer':'';
  });
  addEventListener('pointerdown',e=>{mouse.set(e.clientX/innerWidth*2-1,1-e.clientY/innerHeight*2);if(!flat&&!playing&&free(e)&&here()==='aficiones'){const u=uvArt();if(u){painting=true;art.stroke(u.x,1-u.y);if(e.pointerType==='mouse')e.preventDefault()}}});
  const up=()=>{painting=false;art.lift()};addEventListener('pointerup',up);addEventListener('pointercancel',up);
  addEventListener('click',e=>{
    if(flat||playing||!free(e))return;
    mouse.set(e.clientX/innerWidth*2-1,1-e.clientY/innerHeight*2);ray.setFromCamera(mouse,cam);const h=ray.intersectObjects(hits)[0]?.object.userData.id;if(!h)return;
    if(h!==here())return goTo(h);
    if(h==='fitona')wings();if(h==='tecnologias')play();if(h==='experiencia')excite=1;
  });
  const wings=()=>{spreadT=1;clearTimeout(wings.t);wings.t=setTimeout(()=>spreadT=0,2600)};
  $('#alas').onclick=wings;$('#limpiar').onclick=()=>art.reset();

  /* juego original en grande */
  const gd=$('#juego'),gc=$('#pix'),gx=gc.getContext('2d'),gl=$('#zona');gx.imageSmoothingEnabled=false;
  function play(){playing=true;px.auto=false;tip.classList.remove('on');gd.showModal();gc.focus()}
  $('#jugar').onclick=play;
  gd.addEventListener('close',()=>{playing=false;px.auto=true;px.releaseKeys()});
  gd.addEventListener('keydown',e=>{if(e.ctrlKey||e.metaKey||e.altKey||e.target.closest('button'))return;if(px.key(e.key,true))e.preventDefault()});
  gd.addEventListener('keyup',e=>px.key(e.key,false));
  gc.addEventListener('pointerdown',e=>{const b=gc.getBoundingClientRect(),x=(e.clientX-b.left)/b.width*192,y=(e.clientY-b.top)/b.height*144;const z=px.zones.find(z=>x>=z.box[0]&&x<=z.box[0]+z.box[2]&&y>=z.box[1]&&y<=z.box[1]+z.box[3]);z?px.go(z.tx,z.ty):px.go(x,y)});
  gl.onclick=()=>{const z=px.current;if(z){gd.close();goTo(z.id)}};

  function resize(){r.setPixelRatio(pr);r.setSize(innerWidth,innerHeight,false);fx.size(innerWidth,innerHeight,pr);cam.aspect=innerWidth/innerHeight}
  addEventListener('resize',resize);resize();

  const tmp={p:V3(),l:V3()},cur={p:V3(),l:V3()},clock=$('#hora');
  let last=performance.now(),slow=0,n=0,artP=0,D,intro=calm||location.hash.length>1?1:0,wIn=0,hud=-1,prevP=V3();
  qt=qs=q=measure();

  function frame(now){
    requestAnimationFrame(frame);
    const raw=Math.min(.1,(now-last)/1000);last=now;if(flat||document.hidden)return;
    const dt=Math.min(.05,raw);t+=dt;n++;
    qt=measure();{const e=calm?1:1-Math.exp(-dt*3.4);qs+=(qt-qs)*e;const lag=Math.abs(qs-q),m=calm?99:TOPE[clamp(Math.floor(q),0,TOPE.length-1)]*Math.max(1,lag)*dt;q+=clamp((qs-q)*e,-m,m)} // doble suavizado: arranca y frena sin tirones
    poseAt(q,pose);
    if(fly){fly.t+=dt/(calm?.01:2.6);const u=ease(clamp(fly.t,0,1)),d=fly.p.distanceTo(pose.p),k=Math.sin(Math.PI*u);
      pose.p.lerpVectors(fly.p,pose.p,u);pose.p.z+=k*Math.min(1.1,d*.16);pose.l.lerpVectors(fly.l,pose.l,u);for(const x of['f','s','a','T'])pose[x]=lerp(fly[x],pose[x],u);if(fly.t>=1)fly=null}
    if(intro<1){intro=Math.min(1,intro+raw/4.2);const u=1-Math.pow(1-intro,3);pose.p.z+=(1-u)*15;pose.p.y+=(1-u)*5;pose.l.y+=(1-u)*2.2}
    D=dayAt(pose.T,D);

    sm.lerp(mouse,1-Math.exp(-dt*3));
    const M=mobile(),par=calm||M?0:1,dist=pose.p.distanceTo(pose.l),br=calm?0:1;
    cam.position.copy(pose.p).add(tmp.p.set(sm.x*.05*dist*par+Math.sin(t*.31)*.004*dist*br,sm.y*.028*dist*par+Math.sin(t*.43)*.004*dist*br,0));
    if(cam.position.y<.12)cam.position.y=.12;
    cam.lookAt(pose.l);
    const asp=innerWidth/innerHeight,k=asp<1.25?Math.min(2.1,1.25/asp*(M?.78:1)):1;
    cam.fov=2*Math.atan(Math.tan(pose.f*Math.PI/360)*k)*180/Math.PI;
    const w=innerWidth,h=innerHeight;M?cam.setViewOffset(w,h,0,h*.17,w,h):cam.setViewOffset(w,h,-w*pose.s,0,w,h);
    cam.updateMatrixWorld();
    vel=lerp(vel,clamp(prevP.distanceTo(cam.position)/Math.max(dt,.004)*.12,0,1),.12);prevP.copy(cam.position);

    // luz del día
    sun.color.copy(D.sun);sun.intensity=D.si;sun.position.set(...D.dir).multiplyScalar(1.25);
    hemi.color.copy(D.hor).lerp(D.top,.35);hemi.intensity=D.amb*1.15;scene.environmentIntensity=D.amb*.42;r.toneMappingExposure=D.exp;
    lamp.intensity=D.lamp*1.1;
    A.lampTip.getWorldPosition(lamp.position);if('emissiveIntensity'in A.lampMat)A.lampMat.emissiveIntensity=.3+D.lamp*2.2;
    const fl=D.lamp*(1+.03*Math.sin(t*2.1));A.bulbs.emissiveIntensity=.4+fl*2.4;fairy.forEach(l=>l.intensity=fl*(lite?2.1:1.35));
    tank.intensity=.8+D.star*1.3;A.tankLight.emissiveIntensity=1.6;
    key.position.copy(cam.position).add(tmp.l.set(-.5,.5,0));key.intensity=(.35+D.star*.5)*(q>1.6?1:0);key.color.copy(D.sun).lerp(tmp.c||(tmp.c=new THREE.Color('#ffd2a6')),.7);

    // dentro del agua
    const c=cam.position,ins=Math.abs(c.x-.75)<.65&&Math.abs(c.z+2)<.27&&c.y>.8&&c.y<1.46?1:0;wIn+=(ins-wIn)*(1-Math.exp(-dt*9));
    fx.grade.uniforms.water.value=wIn;water.front.visible=!ins;(A.glass||[]).forEach(g=>g.visible=wIn<.5);

    // puerta
    A.doorPivot.rotation.y=(A.doorPivot.userData.openSign||1)*1.5*smootherstep(q,13.6,14.6);

    // vida
    const ta=calm?t*.15:t;
    world.update(ta,D,q<1.9||q>13.4,lite&&n%2===1);if(!lite||n<4||n%4===0)r.shadowMap.needsUpdate=true;water.update(ta);air.update(ta,D);room.update(ta,dt,{});
    const near=(x,y)=>q>x&&q<y;
    ray.setFromCamera(sm,cam);
    if(near(1.2,4.2)||q<1.2){ // los guppies siguen el puntero
      let at_=q>1.9&&q<3.4?home.set(Math.sin(ta*.23)*.06+.06,Math.sin(ta*.31)*.03+.04,M?-.04:-.085):undefined;if(t-lastMove<3&&near(1.5,3.6)){pl.set(V3(0,0,1),2);if(ray.ray.intersectPlane(pl,fishP)){at_=fish.group.worldToLocal(fishP);at_.set(clamp(at_.x,-.5,.5),clamp(at_.y,-.2,.2),0)}}
      fish.update(ta,dt,{attract:at_})}
    if(near(4.6,9.5)||q<1.5){excite=Math.max(near(5.6,6.6)?.35:0,excite-dt*.22);birds.update(ta,dt,{excite})}
    if(near(6.6,11.2)||q<1.5){spread+=(Math.max(spreadT,near(8.25,8.75)&&!calm?1:0)-spread)*(1-Math.exp(-dt*4.5));
      lookP.copy(ray.ray.direction).multiplyScalar(1.1).add(ray.ray.origin);fiona.update(ta,dt,{spread,look:t-lastMove<4?lookP:undefined})}
    if(playing||(near(2.8,6.4)&&n%2===0)){px.update(t,playing?dt:dt*2);
      if(playing){gx.drawImage(px.canvas,0,0);const z=px.current;gl.hidden=!z;if(z)gl.textContent='Ver '+z.label}
      else{sx.fillStyle='#1b1622';sx.fillRect(0,0,640,400);sx.drawImage(px.canvas,53,0,534,400);st.needsUpdate=true}}
    if(near(10.5,14.5)||q<1.4){artP=Math.max(artP,q<1.4?.35:smootherstep(q,11,12.9));if(art.progress(calm?1:artP))at.needsUpdate=true}

    // óptica
    if(fx.dof){const u=fx.dof.uniforms;u.focus.value=lerp(u.focus.value,ins?.55:dist,1-Math.exp(-dt*6));u.ap.value=pose.a*1.25}
    const G=fx.grade.uniforms;G.uT.value=t%50;G.vel.value=vel*.3;G.fade.value=calm?0:Math.pow(1-Math.min(1,intro*3),2);fx.bloom.strength=.22+D.star*.3+wIn*.15;
    fx.comp.render(dt);

    // reloj e índice
    const mm=Math.floor(D.h*60);if(mm!==hud){hud=mm;clock.textContent=String(mm/60|0).padStart(2,'0')+':'+String(mm%60).padStart(2,'0')}
    const id=here();if(id!==frame.id){frame.id=id;links.forEach(a=>a.getAttribute('href')==='#'+id?a.setAttribute('aria-current','true'):a.removeAttribute('aria-current'));body.dataset.at=id}

    // calidad adaptable
    if(n>40){slow=slow*.94+raw*.06;if(n%45===0&&slow>(fx.dof?.enabled?.024:.034)){
      if(fx.dof?.enabled)fx.dof.enabled=false;else if(pr>.7)pr=Math.max(.7,pr*.82),resize();slow=.018}}
    if(n===2)body.classList.add('ready');
  }
  // compila los materiales sin bloquear la página
  poseAt(q,pose);cam.position.copy(pose.p);cam.lookAt(pose.l);
  const go=()=>{last=performance.now();requestAnimationFrame(frame)};
  // mismo destino que el compositor: si no, el primer fotograma lo recompila todo en bloqueo
  r.setRenderTarget(fx.comp.renderTarget1);const cp=r.compileAsync(scene,cam);r.setRenderTarget(null);cp.then(go,go);
  window.__room={fx,scene,cam,world,r,info:()=>({q,pr,slow,calls:r.info.render.calls,tris:r.info.render.triangles})};
}

const h0=location.hash.slice(1);
if(h0==='cv')setFlat(true);else{
  if(ids.includes(h0))goTo(h0,false);
  // deja pintar la portada antes de construir la escena
  requestAnimationFrame(()=>setTimeout(()=>{try{boot()}catch(e){console.error(e);setFlat(true,true);tb.forEach(b=>b.hidden=true);body.classList.add('ready')}},30));
}
addEventListener('hashchange',()=>{const h=location.hash.slice(1);h==='cv'?setFlat(true):ids.includes(h)&&goTo(h,false)});
