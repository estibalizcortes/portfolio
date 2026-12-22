import * as THREE from 'three';
import {Reflector} from 'three/addons/objects/Reflector.js';

// ruido precalculado: una lectura de textura por octava en vez de cuatro hashes
const nd=new Uint16Array(65536).map(()=>THREE.DataUtils.toHalfFloat(Math.random()));
const nt=new THREE.DataTexture(nd,256,256,THREE.RedFormat,THREE.HalfFloatType);nt.wrapS=nt.wrapT=THREE.RepeatWrapping;nt.minFilter=nt.magFilter=THREE.LinearFilter;nt.needsUpdate=true;
export const NZ={value:nt};
export const NOISE=`uniform sampler2D nz;
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return texture2D(nz,(i+f+.5)/256.).r;}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<3;i++){s+=a*vn(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}return s*1.1;}
float caustic(vec2 p,float t){mat2 m=mat2(-.66,-.75,.75,-.66);float c=1.;vec2 q=p;for(int i=0;i<3;i++){q=m*q*1.35;vec2 w=q+vec2(sin(t+q.y*1.7),cos(t*.8+q.x*1.6));c=min(c,length(fract(w)-.5));}return pow(smoothstep(.55,.0,c),3.)*2.2;}
`;

// Estados de luz: un día entero, uno por sección (amanecer -> noche)
const c=h=>new THREE.Color(h);
export const DAY=[
 {top:c('#3b3a72'),hor:c('#ff9f78'),sun:c('#ffb37a'),si:2.6,dir:[-5,2.6,5],amb:.62,star:.25,lamp:.8,exp:1.0,sky:[-.42,.05],h:7.17},
 {top:c('#4f93cf'),hor:c('#ffe0c2'),sun:c('#ffdcb0'),si:2.6,dir:[-4,4.5,4.5],amb:.75,star:0,lamp:.15,exp:.95,sky:[-.5,.4],h:9.5},
 {top:c('#3c8bd6'),hor:c('#cfe8f4'),sun:c('#fff1da'),si:2.7,dir:[-1.5,6,4],amb:.8,star:0,lamp:.1,exp:.92,sky:[-.1,.9],h:12.75},
 {top:c('#4b88c9'),hor:c('#ffe3b4'),sun:c('#ffe0ac'),si:2.8,dir:[3,5,4.5],amb:.72,star:0,lamp:.2,exp:.95,sky:[.3,.5],h:17},
 {top:c('#5262a6'),hor:c('#ffa650'),sun:c('#ff9d4d'),si:3.6,dir:[-4.5,2.4,4.2],amb:.5,star:0,lamp:.7,exp:1.0,sky:[.12,.12],h:19.67},
 {top:c('#38295f'),hor:c('#ee6a70'),sun:c('#ff7d62'),si:1.7,dir:[4.5,1.9,4.5],amb:.42,star:.25,lamp:1.2,exp:1.02,sky:[.1,.03],h:20.75},
 {top:c('#141c49'),hor:c('#7d5796'),sun:c('#8f8be0'),si:.8,dir:[3,4,5],amb:.3,star:.7,lamp:1.25,exp:1.05,sky:[.1,-.06],h:21.67},
 {top:c('#060a20'),hor:c('#2b3d78'),sun:c('#8fb0ff'),si:.75,dir:[2.5,4,5],amb:.22,star:1,lamp:.95,exp:1.08,sky:[.1,-.2],h:23.33}
];
const A=new THREE.Color();
export function dayAt(T,o={top:c(0),hor:c(0),sun:c(0),dir:[0,0,0],sky:[0,0]}){
  const i=Math.min(DAY.length-2,Math.max(0,Math.floor(T))),u=Math.min(1,Math.max(0,T-i)),a=DAY[i],b=DAY[i+1];
  for(const k in a){const x=a[k],y=b[k];
    if(x.isColor)o[k].copy(x).lerp(y,u);else if(Array.isArray(x))x.forEach((v,j)=>o[k][j]=v+(y[j]-v)*u);else o[k]=x+(y-x)*u}
  return o;
}

export function createWorld(lite){
  const group=new THREE.Group();
  const U={nz:NZ,uT:{value:0},top:{value:c('#000')},hor:{value:c('#000')},sun:{value:c('#fff')},star:{value:0},sd:{value:new THREE.Vector3()},night:{value:0}};

  const sky=new THREE.Mesh(new THREE.SphereGeometry(160,48,32),new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,uniforms:U,
    vertexShader:`varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:NOISE+`varying vec3 d;uniform vec3 top,hor,sun,sd;uniform float uT,star;
    void main(){vec3 n=normalize(d);float y=max(n.y,0.);
      vec3 col=mix(hor,top,pow(smoothstep(-.03,.42,y),.72));
      float s=max(dot(n,normalize(sd)),0.);
      col+=sun*(pow(s,900.)*3.+pow(s,60.)*.45+pow(s,7.)*.2)*(1.-star*.85);
      vec2 p=n.xz/(n.y+.16);float cl=fbm(p*1.15+uT*.012+fbm(p*2.2)*.7);
      float m=smoothstep(.48,.86,cl)*smoothstep(.01,.16,n.y);
      vec3 lit=mix(hor*1.12,vec3(1.),.35*(1.-star));col=mix(col,mix(lit,sun*1.05,.35*pow(s,2.)),m*(.72-.5*star));
      vec2 g=vec2(atan(n.x,n.z)*70.,asin(n.y)*70.);vec2 id=floor(g);float r=h21(id);
      float tw=.6+.4*sin(uT*1.6+r*60.);vec2 q=fract(g)-.5-(vec2(h21(id+7.),h21(id+3.))-.5)*.6;
      col+=vec3(.9,.95,1.)*step(.93,r)*smoothstep(.1,.0,length(q))*tw*star*(1.-m)*smoothstep(0.,.25,y)*1.4;
      vec3 mo=normalize(vec3(.34,.36,-1.));float md=dot(n,mo);
      col+=vec3(1.,.96,.86)*(smoothstep(.99935,.9995,md)*1.5+pow(max(md,0.),220.)*.3)*smoothstep(.5,1.,star);
      gl_FragColor=vec4(col,1.);}`}));
  sky.frustumCulled=false;sky.renderOrder=20;group.add(sky);

  // Sevilla en tres planos
  let seed=7;const R=()=>(seed=(seed*16807)%2147483647)/2147483647;
  const B=-1.3;
  const poly=pts=>{const s=new THREE.Shape();pts.forEach((p,i)=>i?s.lineTo(p[0],p[1]):s.moveTo(p[0],p[1]));return s};
  const box=(x,y,w,h)=>poly([[x-w/2,y],[x+w/2,y],[x+w/2,y+h],[x-w/2,y+h]]);
  const giralda=(x,k)=>[box(x,B,1.5*k,6.2*k),box(x,B+6.2*k,1.7*k,.16*k),box(x,B+6.3*k,1.36*k,1.15*k),box(x,B+7.45*k,1.5*k,.12*k),box(x,B+7.5*k,.92*k,.8*k),box(x,B+8.3*k,.62*k,.6*k),
    poly([[x-.36*k,B+8.9*k],[x+.36*k,B+8.9*k],[x+.08*k,B+9.5*k],[x-.08*k,B+9.5*k]]),poly([[x-.09*k,B+9.4*k],[x+.09*k,B+9.4*k],[x+.13*k,B+9.8*k],[x+.02*k,B+10.15*k],[x-.05*k,B+9.8*k]])];
  // huecos y paños de la Giralda: balcones centrales, sebka a los lados y arcos del campanario
  const arco=(x,y,w,h)=>{const s=poly([[x-w/2,y],[x+w/2,y],[x+w/2,y+h-w/2]]);s.absarc(x,y+h-w/2,w/2,0,Math.PI);return s};
  const sebka=(x,k)=>{const o=[];
    for(let f=0;f<4;f++){const y=B+(1.3+f*1.22)*k;o.push(arco(x-.13*k,y,.17*k,.62*k),arco(x+.13*k,y,.17*k,.62*k),box(x,y-.1*k,.62*k,.05*k));
      for(const s of[-1,1])for(let r=0;r<4;r++)for(let c=0;c<2;c++){const a=x+s*(.42+c*.16)*k,b=y+(r+.5*(c%2))*.2*k,d=.055*k;o.push(poly([[a-d,b+d*1.5],[a,b],[a+d,b+d*1.5],[a,b+d*3]]))}}
    for(const a of[-.45,-.15,.15,.45])o.push(arco(x+a*k,B+6.5*k,.18*k,.72*k));
    for(const a of[-.27,0,.27])o.push(arco(x+a*k,B+7.65*k,.14*k,.48*k));o.push(arco(x,B+8.38*k,.2*k,.4*k));return o};
  const oro=(x,k)=>{const o=[box(x,B,2.2*k,2.7*k),box(x,B+2.9*k,1.1*k,1.2*k),box(x,B+4.1*k,.6*k,.55*k)];for(let i=0;i<7;i++)o.push(box(x-1*k+i*.333*k,B+2.7*k,.2*k,.26*k));const s=new THREE.Shape();s.absarc(x,B+4.65*k,.3*k,0,Math.PI);o.push(s);return o};
  const palm=(x,h)=>{const o=[poly([[x-.05,B],[x+.05,B],[x+.12,B+h],[x+.04,B+h]])];for(let i=0;i<9;i++){const a=-.5+i/8*4.14,l=.75+R()*.25,cx=x+.08,cy=B+h;const s=new THREE.Shape();s.moveTo(cx,cy);s.quadraticCurveTo(cx+Math.cos(a)*l*.6,cy+Math.sin(a)*l*.6+.28,cx+Math.cos(a)*l,cy+Math.sin(a)*l-.18);s.quadraticCurveTo(cx+Math.cos(a)*l*.55,cy+Math.sin(a)*l*.55+.1,cx,cy-.05);o.push(s)}return o};
  const roofs=(lo,hi,w)=>{const o=[];for(let x=-60;x<60;){const bw=1.2+R()*2.4,h=lo+R()*(hi-lo);const t=R();
      if(t<.45)o.push(poly([[x,B],[x+bw,B],[x+bw,B+h],[x+bw/2,B+h+.35*bw*.6],[x,B+h]]));
      else{o.push(box(x+bw/2,B,bw,h));if(t>.8){o.push(box(x+bw*.3,B+h,.4,.5));}
        if(t>.7&&t<.76){const s=new THREE.Shape();s.absarc(x+bw/2,B+h,bw*.32,0,Math.PI);o.push(s,box(x+bw/2,B+h+bw*.3,.08,.7))}}
      x+=bw*w}return o};
  const bridge=x0=>{const o=[];for(let i=0;i<4;i++){const x=x0+i*5,s=poly([[x,B-.1],[x,B+1.35],[x+5,B+1.35],[x+5,B-.1],[x+4.75,B-.1]]);s.absellipse(x+2.5,B-.1,2.25,1.15,0,Math.PI,false);o.push(s);for(let k=0;k<6;k++)o.push(box(x+.4+k*.84,B+1.35,.05,.3))}o.push(box(x0+10,B+1.62,20,.06));return o};
  const layers=[[-46,.60,[...roofs(1.6,3.4,.98),...giralda(15.4,.0001)]],[-44,.4,giralda(-9.6,1.75)],[-43.9,.16,sebka(-9.6,1.75)],[-33,.38,[...roofs(1,2.4,.97),...oro(13.5,1.05),...palm(4,3.6),...palm(5.1,3),...palm(-15,3.5)]],[-23,.16,[...roofs(.35,1.15,1.05).filter((_,i)=>i%3),...bridge(-21),...palm(8.6,3),...palm(9.5,2.4),...palm(-2.2,2.7)]]];
  layers.forEach(([z,haze,shapes],i)=>{
    const m=new THREE.Mesh(new THREE.ShapeGeometry(shapes,10),new THREE.ShaderMaterial({side:THREE.DoubleSide,uniforms:{...U,haze:{value:haze}},
      vertexShader:`varying vec3 w;void main(){w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
      fragmentShader:NOISE+`varying vec3 w;uniform vec3 top,hor,sun;uniform float haze,night,uT;
      void main(){vec3 base=mix(top*.55+vec3(.05,.02,.04),vec3(.72,.42,.34)*(hor*.6+.3),.42*(1.-night));
        float v=fbm(w.xy*vec2(1.2,.5));base*=.82+.36*v;
        vec3 col=mix(base,hor,haze*mix(1.,.55,night));col=mix(col,hor,.45*exp(-max(w.y+1.3,0.)*1.3));
        vec2 g=w.xy*vec2(2.4,2.);vec2 id=floor(g),f=fract(g)-.5;float r=h21(id+haze*91.);
        float win=step(.74,r)*step(abs(f.x),.17)*step(abs(f.y),.25);
        col+=mix(vec3(1.,.62,.25),vec3(1.,.83,.55),h21(id+4.))*win*night*(.75+.25*sin(uT*.7+r*90.))*1.25;
        gl_FragColor=vec4(col,1.);}`}));
    m.position.z=z;m.renderOrder=12-i;group.add(m);
  });

  // Río: espejo con ondas; fuera de los planos que lo enseñan no se calcula el reflejo
  const waterFrag=NOISE+`uniform sampler2D tDiffuse;uniform vec3 color,top,hor,sun;uniform float uT,mir,night;varying vec4 vUv;varying vec3 w;
    void main(){vec2 p=w.xz;float d=length(w-cameraPosition);
      float e=.08;vec2 q=p*vec2(.45,1.3);float n0=fbm(q+vec2(uT*.08,uT*.2)),nx=fbm(q+vec2(e,0)+vec2(uT*.08,uT*.2)),ny=fbm(q+vec2(0,e)+vec2(uT*.08,uT*.2));
      vec2 g=vec2(nx-n0,ny-n0)/e;vec3 V=normalize(cameraPosition-w);vec3 N=normalize(vec3(-g.x*.05,1.,-g.y*.05));
      float F=.3+.7*pow(clamp(1.-dot(V,N),0.,1.),3.);
      vec4 u=vUv;u.xy+=g*vec2(.012,.04)*u.w*smoothstep(0.,6.,d);
      vec3 refl=mix(mix(hor,top,.35),texture2DProj(tDiffuse,u).rgb,mir);
      refl=max(refl,mix(hor,top,.6)*.55);
      vec3 deep=mix(top*.32+vec3(0.,.05,.07),vec3(.02,.05,.1),night);
      vec3 col=mix(deep,refl,clamp(F+.22+n0*.15,0.,1.));
      col+=sun*pow(max(n0-.55,0.)*3.,4.)*.25;
      col=mix(col,hor,smoothstep(25.,75.,d)*.75);
      gl_FragColor=vec4(col,1.);}`;
  const wv=`uniform mat4 textureMatrix;varying vec4 vUv;varying vec3 w;void main(){vUv=textureMatrix*vec4(position,1.);w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
  const river=new Reflector(new THREE.PlaneGeometry(260,200),{textureWidth:lite?512:1024,textureHeight:lite?512:1024,clipBias:.003,multisample:lite?0:2,
    shader:{name:'rio',uniforms:{color:{value:null},tDiffuse:{value:null},textureMatrix:{value:null},uT:{value:0},top:{value:null},hor:{value:null},sun:{value:null},mir:{value:1},night:{value:0}},vertexShader:wv,fragmentShader:waterFrag}});
  const ru=river.material.uniforms;Object.assign(ru,{nz:NZ,uT:U.uT,top:U.top,hor:U.hor,sun:U.sun,night:U.night});
  river.rotation.x=-Math.PI/2;river.position.y=B;river.renderOrder=9;group.add(river);
  const mirror=river.onBeforeRender;

  return{group,U,B,update(t,D,mirrorOn,skip){
    U.uT.value=t;U.top.value.copy(D.top);U.hor.value.copy(D.hor);U.sun.value.copy(D.sun);U.star.value=D.star;U.night.value=THREE.MathUtils.smoothstep(D.star,.15,.8);
    U.sd.value.set(D.sky[0],D.sky[1],-1);ru.mir.value=mirrorOn?1:0;river.onBeforeRender=mirrorOn&&!skip?mirror:()=>{};
  }};
}

// Agua del acuario: volumen, superficie, cáusticas y burbujas. Interior centrado en (0,.35,0) desde la base
export function createTankWater(){
  const group=new THREE.Group(),U={nz:NZ,uT:{value:0},on:{value:1},ins:{value:0}},W=1.28,H=.62,D=.48;
  const add={transparent:true,depthWrite:false,uniforms:U};
  const back=new THREE.Mesh(new THREE.BoxGeometry(W,H,D),new THREE.ShaderMaterial({...add,side:THREE.BackSide,
    vertexShader:`varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:NOISE+`varying vec3 p;uniform float uT,ins;void main(){float y=p.y/${H}+.5;
      vec3 c=mix(vec3(.008,.11,.17),vec3(.07,.46,.52),smoothstep(0.,1.05,y));
      float r=fbm(vec2(p.x*7.+p.y*2.2+uT*.12,uT*.16))*fbm(vec2(p.x*15.+p.y*3.-uT*.1,4.));c+=vec3(.45,.95,.9)*smoothstep(.16,.48,r)*y*.75;
      c+=vec3(.3,.8,.75)*caustic(p.xy*5.,uT*.7)*.12;
      gl_FragColor=vec4(c,.93);}`}));
  back.renderOrder=1;
  const front=new THREE.Mesh(new THREE.BoxGeometry(W,H,D),new THREE.ShaderMaterial({...add,
    vertexShader:`varying vec3 p,n,v;void main(){p=position;n=normalMatrix*normal;vec4 m=modelViewMatrix*vec4(position,1.);v=-m.xyz;gl_Position=projectionMatrix*m;}`,
    fragmentShader:`varying vec3 p,n,v;uniform float uT;void main(){float f=pow(clamp(1.-abs(dot(normalize(n),normalize(v))),0.,1.),2.5);float s=smoothstep(.03,.0,abs(fract(p.x*.9+p.y*.55+.15)-.5)-.05);
      gl_FragColor=vec4(mix(vec3(.12,.6,.65),vec3(.8,1.,1.),f+s*.4),.07+f*.4+s*.05);}`}));
  front.renderOrder=6;
  const surf=new THREE.Mesh(new THREE.PlaneGeometry(W,D,60,24),new THREE.ShaderMaterial({...add,side:THREE.DoubleSide,
    vertexShader:`varying float h;varying vec2 u;uniform float uT;void main(){u=uv;vec3 p=position;h=sin(p.x*15.+uT*2.)*.5+sin(p.y*23.-uT*1.6+p.x*7.)*.35+sin((p.x+p.y)*31.+uT*2.7)*.15;p.z+=h*.006;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
    fragmentShader:NOISE+`varying float h;varying vec2 u;uniform float uT;void main(){float k=caustic(u*vec2(7.,3.),uT*.8);gl_FragColor=vec4(vec3(.45,.92,.92)*(.55+h*.25)+k*.6,.42+k*.3);}`}));
  surf.rotation.x=-Math.PI/2;surf.position.y=H/2;surf.renderOrder=5;
  const sand=new THREE.Mesh(new THREE.PlaneGeometry(W,D),new THREE.ShaderMaterial({...add,blending:THREE.AdditiveBlending,
    vertexShader:`varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:NOISE+`varying vec2 u;uniform float uT;void main(){float k=caustic(u*vec2(8.,3.2),uT*.75);gl_FragColor=vec4(vec3(.75,1.,.9)*k*.42,1.);}`}));
  sand.rotation.x=-Math.PI/2;sand.position.y=-H/2+.075;sand.renderOrder=2;
  const N=70,bp=new Float32Array(N*3),bs=new Float32Array(N);
  for(let i=0;i<N;i++){const c=i%3;bp.set([[-.47,.12,.5][c]+(Math.random()-.5)*.05,Math.random(),[-.12,-.14,.06][c]+(Math.random()-.5)*.04],i*3);bs[i]=Math.random()}
  const bg=new THREE.BufferGeometry();bg.setAttribute('position',new THREE.BufferAttribute(bp,3));bg.setAttribute('s',new THREE.BufferAttribute(bs,1));
  const bub=new THREE.Points(bg,new THREE.ShaderMaterial({...add,
    vertexShader:`attribute float s;uniform float uT;varying float a;void main(){vec3 p=position;float y=fract(p.y+uT*(.12+s*.12));p.y=mix(-${H/2-.08},${H/2},y);p.x+=sin(uT*3.+s*40.+y*12.)*.008;a=smoothstep(1.,.93,y);vec4 m=modelViewMatrix*vec4(p,1.);gl_PointSize=min(26.,(3.+s*5.)/-m.z);gl_Position=projectionMatrix*m;}`,
    fragmentShader:`varying float a;void main(){vec2 q=gl_PointCoord-.5;float r=length(q);if(r>.5)discard;float e=smoothstep(.3,.48,r)*.8+smoothstep(.16,.0,length(q+vec2(.14,.14)))*.9;gl_FragColor=vec4(vec3(.85,1.,1.),(e+.08)*a*.8);}`}));
  bub.frustumCulled=false;bub.renderOrder=4;
  group.add(back,sand,bub,surf,front);
  return{group,U,front,H,update(t){U.uT.value=t}};
}

export function createAir(lite){
  const N=lite?160:420,p=new Float32Array(N*3),s=new Float32Array(N);
  for(let i=0;i<N;i++){p.set([Math.random()*8-4,Math.random()*3.1,Math.random()*5-2.4],i*3);s[i]=Math.random()}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(p,3));g.setAttribute('s',new THREE.BufferAttribute(s,1));
  const U={nz:NZ,uT:{value:0},col:{value:c('#fff')},k:{value:1}};
  const dust=new THREE.Points(g,new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,uniforms:U,
    vertexShader:`attribute float s;uniform float uT;varying float a;void main(){vec3 p=position;p+=vec3(sin(uT*.13+s*50.),sin(uT*.17+s*90.),cos(uT*.11+s*70.))*.22;vec4 m=modelViewMatrix*vec4(p,1.);a=(.3+.7*pow(max(.5+.5*sin(uT*.8+s*99.),0.),3.))*smoothstep(.2,.9,-m.z);gl_PointSize=min(9.,(5.+s*9.)/-m.z);gl_Position=projectionMatrix*m;}`,
    fragmentShader:`varying float a;uniform vec3 col;uniform float k;void main(){float r=length(gl_PointCoord-.5);gl_FragColor=vec4(col*smoothstep(.5,.0,r)*a*k*.5,1.);}`}));
  dust.frustumCulled=false;
  // Haz de luz que entra por la ventana
  const sg=new THREE.BufferGeometry(),v=[],a=[];
  const w=[[-2.2,1.38],[-.8,1.38],[-.8,2.52],[-2.2,2.52]],dx=.9,dy=-1.75,dz=2.5;
  for(let k=0;k<9;k++){const u=k/8,L=[-2.2+1.4*u,1.38],T=[-2.2+1.4*u,2.52];
    const q=[[L[0],L[1],-2.45,0],[T[0],T[1],-2.45,0],[T[0]+dx,T[1]+dy,-2.45+dz,1],[L[0]+dx*.7,L[1]+dy*.75,-2.45+dz*.75,1]];
    for(const i of[0,1,2,0,2,3]){v.push(q[i][0],q[i][1],q[i][2]);a.push(q[i][3],u)}}
  sg.setAttribute('position',new THREE.Float32BufferAttribute(v,3));sg.setAttribute('uv',new THREE.Float32BufferAttribute(a,2));
  const shaft=new THREE.Mesh(sg,new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending,uniforms:U,
    vertexShader:`varying vec2 u;varying vec3 w;void main(){u=uv;w=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:NOISE+`varying vec2 u;varying vec3 w;uniform vec3 col;uniform float uT,k;void main(){float n=fbm(w.xy*2.+uT*.08);gl_FragColor=vec4(col*pow(clamp(1.-u.x,0.,1.),1.6)*smoothstep(0.,.08,u.x)*(.4+n)*.05*k,1.);}`}));
  const group=new THREE.Group();group.add(dust,shaft);
  return{group,update(t,D){U.uT.value=t;U.col.value.copy(D.sun);U.k.value=1-D.star*.65}};
}
