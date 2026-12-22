/* Portado de original/curriculum-interactivo.html (script, líneas 150-393).
   Sin DOM de panel/botones ni bucle requestAnimationFrame: el llamador invoca update(t, dt). */
export function createPixelRoom(){
var W=192,H=144,SP=70;
var calm=false;
function mk(){var c=document.createElement('canvas');c.width=W;c.height=H;return c}
var cv=mk(),ctx=cv.getContext('2d');
ctx.imageSmoothingEnabled=false;
var bg=mk(),fg=mk();
function R(c,x,y,w,h,col){c.fillStyle=col;c.fillRect(x,y,w,h)}

/* ---------- zonas ---------- */
var Z=[
 {id:'formacion',label:'Formación',aria:'Estantería: formación e idiomas',box:[6,14,30,50],tx:22,ty:80,pill:'l'},
 {id:'tecnologias',label:'Tecnologías',aria:'Escritorio: tecnologías',box:[40,34,48,44],tx:64,ty:86},
 {id:'sobremi',label:'Sobre mí',aria:'Acuario: sobre mí',box:[92,26,42,52],tx:113,ty:84},
 {id:'experiencia',label:'Experiencia',aria:'Jaula de agapornis: experiencia',box:[140,8,26,44],tx:153,ty:84},
 {id:'contacto',label:'Contacto',aria:'Puerta: contacto',box:[169,13,22,51],tx:180,ty:74,pill:'r'},
 {id:'fitona',label:'FITona',aria:'Fiona en su percha: proyecto FITona',box:[168,78,18,42],tx:162,ty:112,pill:'r'},
 {id:'aficiones',label:'Aficiones',aria:'Caballete: aficiones',box:[8,86,36,44],tx:50,ty:112,pill:'l'}
];

/* ---------- habitación (capa fija) ---------- */
function room(b){
  R(b,0,0,W,64,'#f3d5d8');
  for(var x=0;x<W;x+=12)R(b,x,0,6,64,'#f0cdd1');
  R(b,0,0,W,3,'#e6bcc2');
  R(b,0,52,W,10,'#e3b5bc');R(b,0,52,W,1,'#fff2f3');
  R(b,0,62,W,2,'#fff');
  R(b,0,64,W,80,'#c99a6b');
  for(var y=64,r=0;y<H;y+=8,r++){R(b,0,y,W,1,'#b3845a');for(var xx=(r%2)*14;xx<W;xx+=28)R(b,xx,y,1,8,'#b3845a')}
  /* alfombra */
  R(b,56,98,80,34,'#8f2540');R(b,58,100,76,30,'#b3304f');R(b,62,104,68,22,'#c9516c');R(b,66,108,60,14,'#b3304f');
  for(var rx=58;rx<134;rx+=4){R(b,rx,97,2,1,'#f5d0d8');R(b,rx,132,2,1,'#f5d0d8')}
  /* estantería */
  R(b,13,6,8,5,'#3f9e5a');R(b,15,4,4,3,'#2f8a4a');R(b,14,10,6,4,'#c9764a');
  R(b,6,14,30,50,'#7a4b30');R(b,8,16,26,46,'#5e3724');
  [29,43,57].forEach(function(yy){R(b,8,yy,26,2,'#8a5a3b')});
  var bc=['#b3304f','#2f7f86','#e0a93b','#4a5fa8','#7a9e4a','#d9d2c3','#8a4f9e'];
  [29,43,57].forEach(function(base,ri){
    var bx=9,i=ri*3;
    while(bx<30){var w=3+((i*7)%3),h=7+((i*5)%5);R(b,bx,base-h,w,h,bc[i%bc.length]);R(b,bx,base-h,1,h,'rgba(255,255,255,.25)');bx+=w+((i%4===0)?1:0);i++}
  });
  /* ventana */
  R(b,42,6,38,30,'#fff');
  R(b,44,8,15,12,'#a9d9f2');R(b,61,8,15,12,'#a9d9f2');R(b,44,22,15,12,'#a9d9f2');R(b,61,22,15,12,'#a9d9f2');
  R(b,66,10,4,4,'#ffe27a');R(b,46,12,8,3,'#fff');R(b,48,10,5,2,'#fff');R(b,46,26,9,3,'#fff');
  R(b,40,35,42,2,'#f6efe9');
  /* escritorio */
  R(b,40,50,48,4,'#9a6a45');R(b,41,54,46,2,'#7a4b30');
  R(b,42,56,3,22,'#7a4b30');R(b,83,56,3,22,'#7a4b30');
  R(b,46,56,14,14,'#8a5a3b');R(b,46,56,14,1,'#7a4b30');R(b,51,62,4,1,'#e8c27a');
  R(b,51,48,20,2,'#cfcfd6');
  R(b,53,36,16,12,'#2a2433');R(b,54,37,14,10,'#1d1a26');
  R(b,55,39,6,1,'#7ee0a1');R(b,57,41,8,1,'#f2a4b8');R(b,55,43,5,1,'#9ad0ff');R(b,59,45,6,1,'#ffd27a');
  R(b,76,46,4,4,'#fff');R(b,76,46,4,1,'#b3304f');
  R(b,82,40,1,10,'#444');R(b,79,38,6,3,'#e8c27a');
  /* acuario */
  R(b,94,58,38,20,'#7a4b30');R(b,112,60,1,16,'#5e3724');R(b,96,78,3,2,'#5e3724');R(b,127,78,3,2,'#5e3724');
  R(b,92,26,42,3,'#c8d0d6');R(b,96,29,34,1,'#fff6a8');
  R(b,92,30,42,29,'#dfe6ea');R(b,94,32,38,24,'#7cc7e4');R(b,94,32,38,3,'#a6dcf0');
  R(b,94,52,38,4,'#e8d3a0');
  R(b,97,44,2,8,'#3f9e5a');R(b,99,40,2,12,'#2f8a4a');R(b,124,42,2,10,'#3f9e5a');R(b,126,46,2,6,'#2f8a4a');R(b,108,50,8,4,'#8d8d99');
  /* percha de la jaula */
  R(b,142,30,22,2,'#8a5a3b');R(b,142,39,22,2,'#8a5a3b');
  /* puerta */
  R(b,169,13,22,51,'#7a4b30');R(b,171,15,18,49,'#c98a6b');
  R(b,173,32,6,12,'#b87a5b');R(b,181,32,6,12,'#b87a5b');
  R(b,184,42,2,2,'#e8c27a');
  R(b,175,20,10,7,'#fff');
  for(var k=0;k<5;k++){R(b,175+k,20+k,1,1,'#b3304f');R(b,184-k,20+k,1,1,'#b3304f')}
  R(b,170,64,20,4,'#8a5a3b');
  /* percha de Fiona */
  R(b,176,96,2,22,'#7a4b30');R(b,170,116,14,3,'#5e3724');R(b,168,95,18,2,'#8a5a3b');
  /* caballete y zapatillas */
  R(b,16,104,2,26,'#7a4b30');R(b,30,104,2,26,'#7a4b30');R(b,23,106,2,24,'#5e3724');
  R(b,12,102,22,3,'#9a6a45');
  R(b,12,86,22,16,'#e8d9c8');R(b,14,88,18,12,'#a9d9f2');R(b,14,95,18,5,'#7ccf7a');
  R(b,25,89,4,4,'#ffe27a');R(b,18,96,2,2,'#d33a3a');R(b,21,98,2,1,'#d33a3a');
  R(b,35,126,9,3,'#fff');R(b,35,128,9,2,'#b3304f');R(b,40,124,4,3,'#fff');
}
function front(b){
  for(var x=141;x<=165;x+=3)R(b,x,16,1,30,'#d4aa54');
  R(b,141,14,25,2,'#d4aa54');R(b,146,10,14,4,'#d4aa54');R(b,152,8,3,2,'#d4aa54');R(b,153,0,1,8,'#9a9a9a');
  R(b,140,46,27,3,'#b07d3a');
  R(b,96,33,1,14,'rgba(255,255,255,.35)');R(b,98,33,1,6,'rgba(255,255,255,.25)');
}
room(bg.getContext('2d'));front(fg.getContext('2d'));

/* ---------- personaje ---------- */
var ch={x:96,y:104,dir:1,moving:false},target=null,keys={l:0,r:0,u:0,d:0},cur=null;
var autoOn=true,autoIdx=0,autoWait=0;
function drawChar(t){
  var x=Math.round(ch.x),y=Math.round(ch.y),d=ch.dir,st=ch.moving?(Math.floor(t*8)%2):0,bob=(ch.moving&&st)?-1:0;
  function P(dx,dy,w,h,c,b){R(ctx,d>0?x+dx:x-dx-w,y+dy+(b?bob:0),w,h,c)}
  R(ctx,x-5,y-1,10,2,'rgba(0,0,0,.18)');
  P(-6,-15+(st?1:0),2,6,'#4a2e24',1);
  P(-2,-15,6,6,'#f2c9a5',1);
  P(-3,-18,8,4,'#4a2e24',1);
  P(-3,-14,2,5,'#4a2e24',1);
  P(2,-13,1,1,'#222',1);
  P(-3,-9,7,6,'#2f7f86',1);
  P(3,-8,1,5,'#2a6f76',1);
  P(-2,-4-(st?1:0),2,3,'#3b4a6b',0);
  P(1,-4-(st?0:1),2,3,'#3b4a6b',0);
  P(-3,-1-(st?1:0),3,1,'#2b2b33',0);
  P(1,-1-(st?0:1),3,1,'#2b2b33',0);
}

/* ---------- animales ---------- */
function guppy(x,y,d,c,tc){
  R(ctx,x-3,y,6,3,c);
  R(ctx,d>0?x-6:x+3,y-1,3,5,tc);
  R(ctx,d>0?x+2:x-3,y,1,1,'#111');
}
function fish(t){
  var f=[{cx:113,amp:12,sp:.7,ph:0,y:40,c:'#ff8a3d',tc:'#3d6bff'},{cx:114,amp:11,sp:.5,ph:2,y:47,c:'#f27bb5',tc:'#7b5cf0'}];
  f.forEach(function(o){
    var a=t*o.sp+o.ph;
    guppy(Math.round(o.cx+Math.sin(a)*o.amp),Math.round(o.y+Math.sin(a*2.3)*2),Math.cos(a)>=0?1:-1,o.c,o.tc);
  });
  if(!calm)for(var k=0;k<3;k++){var by=52-((t*8+k*9)%20);if(by>34)R(ctx,119+k*2,Math.round(by),1,1,'#e8f8ff')}
}
function bird(x,y,f,a){
  R(ctx,x,y+2+a,5,5,'#5bbf4e');R(ctx,x+1,y+4+a,3,2,'#46a83f');
  R(ctx,f?x:x+2,y+a,3,3,'#ff8f3f');
  R(ctx,f?x+1:x+3,y+1+a,1,1,'#111');
  R(ctx,f?x-1:x+5,y+1+a,1,2,'#e8dcc8');
  R(ctx,f?x+5:x-2,y+5+a,2,2,'#3f9e5a');
}
function birds(t){
  [[146,23,1],[158,23,0],[145,32,0],[156,32,1]].forEach(function(b,i){
    bird(b[0],b[1],b[2],Math.sin(t*2.4+i*1.7)>.93?-2:0);
  });
}
function fiona(t){
  var bl=!calm&&Math.floor(t*10)%36===0,tilt=(!calm&&Math.floor(t*1.2)%7===0)?1:0;
  R(ctx,176,95,4,8,'#2f7a46');R(ctx,177,94,3,1,'#d33a3a');
  R(ctx,173,86,8,9,'#4aa05a');R(ctx,175,90,4,5,'#7ccf7a');
  R(ctx,172,80+tilt,7,7,'#3a4a8c');R(ctx,172,81+tilt,3,1,'#f2f2f2');
  R(ctx,173,83+tilt,2,2,bl?'#3a4a8c':'#fff');if(!bl)R(ctx,173,84+tilt,1,1,'#111');
  R(ctx,170,84+tilt,3,3,'#e8dcc8');
  R(ctx,174,95,1,1,'#555');R(ctx,177,95,1,1,'#555');
}

/* ---------- bucle ---------- */
function outline(b,t){
  var x=b[0],y=b[1],w=b[2],h=b[3];
  ctx.globalAlpha=.65+.35*Math.sin(t*5);
  R(ctx,x-1,y-1,w+2,1,'#fff');R(ctx,x-1,y+h,w+2,1,'#fff');R(ctx,x-1,y,1,h,'#fff');R(ctx,x+w,y,1,h,'#fff');
  ctx.globalAlpha=1;
}
function draw(t){
  var ta=calm?0:t;
  ctx.clearRect(0,0,W,H);ctx.drawImage(bg,0,0);
  fish(ta);birds(ta);
  if(Math.floor(ta*2)%2===0)R(ctx,63,45,1,1,'#fff');
  if(ch.y<119){drawChar(t);fiona(ta)}else{fiona(ta);drawChar(t)}
  ctx.drawImage(fg,0,0);
  if(cur)outline(cur.box,t);
}
function move(dx,dy){
  ch.x=Math.max(8,Math.min(184,ch.x+dx));ch.y=Math.max(72,Math.min(138,ch.y+dy));
  if(Math.abs(dx)>.01)ch.dir=dx>0?1:-1;
}
function near(){
  var best=null,bd=14;
  Z.forEach(function(z){var d=Math.hypot(ch.x-z.tx,ch.y-z.ty);if(d<bd){bd=d;best=z}});
  return best;
}
function show(z){
  if(z===cur)return;
  cur=z;
}
function go(x,y){target={x:Math.max(8,Math.min(184,x)),y:Math.max(72,Math.min(138,y))}}
function update(t,dt){
  dt=Math.min(.05,dt);
  var vx=keys.r-keys.l,vy=keys.d-keys.u;
  if(vx||vy){
    var n=Math.hypot(vx,vy);move(vx/n*SP*dt,vy/n*SP*dt);target=null;ch.moving=true;show(near());
  }else{
    if(!target&&autoOn){
      if(autoWait>0)autoWait-=dt;
      else{var z=Z[autoIdx];autoIdx=(autoIdx+1)%Z.length;go(z.tx,z.ty)}
    }
    if(target){
      var dx=target.x-ch.x,dy=target.y-ch.y,dist=Math.hypot(dx,dy),st=SP*dt;
      if(dist<=st){ch.x=target.x;ch.y=target.y;target=null;ch.moving=false;show(near());if(autoOn)autoWait=1.6}
      else{move(dx/dist*st,dy/dist*st);ch.moving=true}
    }else ch.moving=false;
  }
  draw(t);
}

/* ---------- entrada ---------- */
var KM={arrowleft:'l',a:'l',arrowright:'r',d:'r',arrowup:'u',w:'u',arrowdown:'d',s:'d'};
function key(name,down){
  var n=String(name).toLowerCase();
  if(!Object.prototype.hasOwnProperty.call(KM,n))return false;
  keys[KM[n]]=down?1:0;
  if(down)target=null;
  return true;
}
function releaseKeys(){keys={l:0,r:0,u:0,d:0}}

show(near());

return {
  canvas:cv,
  zones:Z,
  update:update,
  go:go,
  key:key,
  releaseKeys:releaseKeys,
  get auto(){return autoOn},
  set auto(v){autoOn=!!v},
  get current(){return near()},
  get calm(){return calm},
  set calm(v){calm=!!v}
};
}
