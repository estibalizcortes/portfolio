import * as THREE from 'three';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {ShaderPass} from 'three/addons/postprocessing/ShaderPass.js';
import {NOISE,NZ} from './world.js';
const V=`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;

export function createFX(renderer,scene,camera,lite){
  const sz=renderer.getDrawingBufferSize(new THREE.Vector2());
  const rt=new THREE.WebGLRenderTarget(sz.x,sz.y,{type:THREE.HalfFloatType,samples:lite?2:4});
  if(!lite)rt.depthTexture=new THREE.DepthTexture(sz.x,sz.y);
  const comp=new EffectComposer(renderer,rt);
  comp.addPass(new RenderPass(scene,camera));
  let dof;
  if(!lite){
    // Profundidad de campo en una pasada: espiral áurea de 28 muestras
    dof=new ShaderPass({uniforms:{tDiffuse:{value:null},tDepth:{value:null},near:{value:.02},far:{value:200},focus:{value:3},ap:{value:1},asp:{value:1}},vertexShader:V,
      fragmentShader:`#include <packing>
      varying vec2 vUv;uniform sampler2D tDiffuse,tDepth;uniform float near,far,focus,ap,asp;
      float Z(vec2 u){return -perspectiveDepthToViewZ(texture2DLodEXT(tDepth,u,0.).x,near,far);}
      float coc(float z){return clamp(abs(z-focus)/max(z,.05)*ap,0.,1.);}
      void main(){float z=Z(vUv),c0=coc(z);vec3 s=texture2D(tDiffuse,vUv).rgb;float w=1.;
        for(int i=1;i<29;i++){float f=float(i),r=sqrt(f/28.)*.0135;float a=f*2.39996;vec2 u=vUv+vec2(cos(a),sin(a)*asp)*r;float zi=Z(u),ci=coc(zi);
          float k=(zi<z-.05?ci:min(ci,c0));k=smoothstep(r-.0025,r+.0025,k*.0135);vec3 q=min(texture2DLodEXT(tDiffuse,u,0.).rgb,vec3(6.));s+=q*k;w+=k;}
        gl_FragColor=vec4(s/w,1.);}`});
    const base=dof.render.bind(dof);
    dof.render=(r,wb,rb,...x)=>{dof.uniforms.tDepth.value=rb.depthTexture;base(r,wb,rb,...x)};
    comp.addPass(dof);
  }
  const bloom=new UnrealBloomPass(new THREE.Vector2(sz.x/2,sz.y/2),.35,.7,.92);comp.addPass(bloom);
  comp.addPass(new OutputPass());
  const grade=new ShaderPass({uniforms:{tDiffuse:{value:null},nz:{value:null},uT:{value:0},water:{value:0},vel:{value:0},asp:{value:1},fade:{value:0}},vertexShader:V,
    fragmentShader:NOISE+`varying vec2 vUv;uniform sampler2D tDiffuse;uniform float uT,water,vel,asp,fade;
    void main(){vec2 u=vUv,c=u-.5;
      if(water>.001){u+=water*.006*vec2(sin(u.y*16.+uT*1.5)+sin(u.y*31.-uT),cos(u.x*14.+uT*1.2));u=(u-.5)*(1.-.02*water)+.5;}
      float r2=dot(c,c);vec2 ca=c*r2*(.006+vel*.03+water*.012);
      vec3 col=vec3(texture2D(tDiffuse,u+ca).r,texture2D(tDiffuse,u).g,texture2D(tDiffuse,u-ca).b);
      if(water>.001){float ray=fbm(vec2((u.x-u.y*.35)*7.+uT*.1,uT*.12));col=mix(col,col*vec3(.62,1.02,1.05)+vec3(.0,.045,.06),water*.8);col+=vec3(.35,.8,.75)*smoothstep(.5,.85,ray)*u.y*water*.4;}
      float l=dot(col,vec3(.299,.587,.114));
      col=mix(col,col*mix(vec3(.93,.95,1.09),vec3(1.05,1.,.94),smoothstep(.05,.75,l)),.8);
      col=mix(vec3(l),col,1.1);col=mix(col,col*col*(3.-2.*col),.22);
      col*=1.-smoothstep(.18,.95,r2*1.7)*.62;
      col+=(h21(gl_FragCoord.xy+fract(uT)*91.)-.5)*.032;
      gl_FragColor=vec4(col*(1.-fade),1.);}`});
  grade.uniforms.nz=NZ;comp.addPass(grade);
  return{comp,dof,bloom,grade,size(w,h,pr){comp.setPixelRatio(pr);comp.setSize(w,h);bloom.setSize(w*pr/2,h*pr/2);grade.uniforms.asp.value=w/h;if(dof)dof.uniforms.asp.value=w/h}};
}
