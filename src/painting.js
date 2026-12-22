// El cuadro del original (cielo, colina, sol y flores rojas) pintado a pinceladas que avanzan con el scroll
export function createPainting(){
  const W=900,H=700,canvas=document.createElement('canvas');canvas.width=W;canvas.height=H;const x=canvas.getContext('2d');
  let s=11;const R=()=>(s=(s*16807)%2147483647)/2147483647,L=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
  const hill=(u,k)=>k?.66+.07*Math.sin(u*4.2+.6)+.02*Math.sin(u*11):.54+.05*Math.sin(u*5+2)+.03*Math.sin(u*9);
  function col(u,v){const d=Math.hypot((u-.72)*1.28,v-.27);
    if(v<hill(u,0)){let c=L([64,122,196],[255,196,138],Math.min(1,v/.55));if(d<.085)return[255,236,150];c=L(c,[255,214,120],Math.max(0,1-d/.36)*.75);
      const cl=Math.sin(u*9+v*22)*Math.sin(u*4-1+v*9);return cl>.35&&v<.42?L(c,[255,240,232],.65):c}
    if(v<hill(u,1))return L([86,120,150],[128,164,110],(v-.5)*5);
    return L([132,184,88],[38,98,66],(v-.62)*2.4)}
  const S=[],dir=(u,v)=>v<hill(u,0)?Math.atan2(v-.27,(u-.72)*1.28)+Math.PI/2+.2:v<hill(u,1)?-.15:Math.cos(u*4.2)*.3+(v>.8?-.9:0);
  [[260,54,120],[1300,28,72],[3400,13,40],[2600,7,24]].forEach(([n,w,l])=>{for(let i=0;i<n;i++){const u=R(),v=R(),j=()=>(R()-.5)*34,c=col(u,v);const g=j();S.push([u*W,v*H,dir(u,v)+(R()-.5)*.4,w*(.7+R()*.6),l*(.6+R()*.8),c.map(k=>k+g+j()*.3)])}});
  for(let i=0;i<620;i++){const v=.7+Math.pow(R(),.7)*.3,u=R(),z=(v-.6)*2.6;S.push([u*W,v*H,R()*6,7*z+2,9*z,R()<.78?[196+R()*50,38+R()*40,58]:[250,226,190]])}
  let done=0,user=[],lx=null,dirty=false;
  function dab([px,py,a,w,l,c]){x.save();x.translate(px,py);x.rotate(a);const f=k=>`rgba(${c.map(v=>Math.max(0,Math.min(255,v*k))|0)},`;
    x.lineCap='round';x.strokeStyle=f(1)+'.9)';x.lineWidth=w;x.beginPath();x.moveTo(-l/2,0);x.quadraticCurveTo(0,w*.25,l/2,0);x.stroke();
    x.lineWidth=Math.max(1,w*.14);x.strokeStyle=f(1.17)+'.55)';x.beginPath();x.moveTo(-l/2,-w*.25);x.lineTo(l/2,-w*.22);x.stroke();x.strokeStyle=f(.8)+'.4)';x.beginPath();x.moveTo(-l/2,w*.28);x.lineTo(l/2,w*.3);x.stroke();x.restore()}
  function ground(){x.fillStyle='#e9dcc6';x.fillRect(0,0,W,H);x.strokeStyle='rgba(120,80,60,.35)';x.lineWidth=2;for(const k of[0,1]){x.beginPath();for(let i=0;i<=40;i++)x.lineTo(i/40*W,hill(i/40,k)*H);x.stroke()}x.beginPath();x.arc(.72*W,.27*H,58,0,7);x.stroke();dirty=true}
  ground();
  const pal=[[179,48,79],[47,127,134],[224,169,59],[122,76,160]];let pi=0;
  return{canvas,
    progress(p){const n=Math.min(Math.floor(p*S.length),done+160);while(done<n)dab(S[done++]),dirty=true;const d=dirty;dirty=false;return d},
    stroke(u,v){const X=u*W,Y=v*H;if(lx)for(let i=0,m=Math.max(1,Math.hypot(X-lx[0],Y-lx[1])/9|0);i<m;i++){const k=(i+1)/m;dab([lx[0]+(X-lx[0])*k,lx[1]+(Y-lx[1])*k,Math.atan2(Y-lx[1],X-lx[0]),24,30,pal[pi]])}else dab([X,Y,.3,26,30,pal[pi]]);lx=[X,Y];dirty=true},
    lift(){if(lx){lx=null;pi=(pi+1)%4}},
    reset(){ground();done=0}};
}
