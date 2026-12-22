export const NOISE = /* glsl */ `
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float h31(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
vec2 h22(vec2 p){ float n=h21(p); return vec2(n,h21(p+n*17.0+3.1)); }
float pn(vec2 p,float per){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); vec2 a=mod(i,per),b=mod(i+1.,per); return mix(mix(h21(a),h21(vec2(b.x,a.y)),f.x),mix(h21(vec2(a.x,b.y)),h21(b),f.x),f.y); }
float pfbm(vec2 p,float per){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*pn(p,per); p*=2.; per*=2.; a*=.5; } return s; }
float n3(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm3(vec3 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*n3(p); p=p*2.03+7.1; a*=.5; } return s; }
vec2 pvor(vec2 p,float per){ vec2 i=floor(p),f=fract(p); float d1=9.,d2=9.; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y); vec2 o=h22(mod(i+g,per)); vec2 r=g+o-f; float d=dot(r,r); if(d<d1){d2=d1;d1=d;}else if(d<d2)d2=d; } return sqrt(vec2(d1,d2)); }
vec2 vor3(vec3 p){ vec3 i=floor(p),f=fract(p); float d1=9.,d2=9.; for(int z=-1;z<=1;z++)for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec3 g=vec3(x,y,z); vec3 c=i+g; vec3 o=vec3(h31(c),h31(c+11.7),h31(c+23.1)); vec3 r=g+o-f; float d=dot(r,r); if(d<d1){d2=d1;d1=d;}else if(d<d2)d2=d; } return sqrt(vec2(d1,d2)); }
`;
/** tileable surfaces. S.h height 0..1, S.m colour mix, S.r roughness delta, S.o occlusion, S.k metal multiplier */
export const SURFACE = /* glsl */ `
struct S{ float h; float m; float r; float o; float k; };
S surf(int id, vec2 u){
  S s=S(.5,0.,0.,1.,1.); float P=6.28318;
  if(id==0){ vec2 g=u*48.; float a=abs(sin(g.x*3.14159)),b=abs(sin(g.y*3.14159)); float c=mod(floor(g.x)+floor(g.y),2.); s.h=mix(a,b,c)*.5+pfbm(u*8.,8.)*.5; s.m=(1.-mix(a,b,c))*.35+pfbm(u*4.,4.)*.5-.15; s.r=.03; }
  else if(id==1){ vec2 g=u*vec2(64.); float t=fract((g.x+g.y)*.5); float tw=smoothstep(0.,.35,t)*smoothstep(1.,.65,t); float w=pn(u*vec2(128.,16.),128.); s.h=tw*.7+w*.3; s.m=(1.-tw)*.35*w+smoothstep(.5,.9,pfbm(u*vec2(24.,6.),6.))*.35; }
  else if(id==2){ vec2 g=u*vec2(14.,18.); g.y+=abs(fract(g.x)-.5)*1.1; float x=abs(fract(g.x)-.5)*2.; float r=abs(sin(fract(g.y)*3.14159)); s.h=pow(r,.6)*(1.-pow(abs(x*2.-1.),2.))*.9+pn(u*96.,96.)*.12; s.m=1.-s.h; s.o=.6+.4*s.h; }
  else if(id==3){ vec2 g=u*vec2(40.); float nx=pn(vec2(floor(g.x),g.y*.25),40.),ny=pn(vec2(g.x*.25,floor(g.y)),40.); float a=abs(sin(g.x*3.14159))*(.6+.6*nx),b=abs(sin(g.y*3.14159))*(.6+.6*ny); float c=mod(floor(g.x)+floor(g.y),2.); s.h=mix(a,b,c); s.m=clamp(1.-s.h,0.,1.)*.6+(pfbm(u*5.,5.)-.4)*.6; }
  else if(id==4){ float f=pfbm(u*vec2(3.,5.),1.*3.); s.h=f*.8+.2*pn(u*vec2(128.,8.),128.); s.m=f*.5; s.r=(f-.5)*.12; }
  else if(id==5){ float f=pfbm(u*6.,6.); s.h=pn(u*160.,160.)*.6+f*.4; s.m=f*.9; }
  else if(id==6){ vec2 g=fract(u*2.); float a=step(.5,g.x),b=step(.5,g.y); float th=step(.5,fract((u.x+u.y)*96.)); float m=(a+b)*.5; if(m==.5)m=th; float ln=smoothstep(.02,.0,abs(g.x-.25))+smoothstep(.02,0.,abs(g.y-.25)); s.m=m-ln*.0; s.h=.4+.3*th+pn(u*64.,64.)*.3; s.m=clamp(s.m+ln*.6*(1.-m),0.,1.); }
  else if(id==7){ float g=fract(u.y*2.); s.m=step(.5,g); s.h=.5+.3*abs(sin(u.x*P*48.))*abs(sin(u.y*P*48.)); }
  else if(id==8){ float a=pfbm(u*5.+vec2(.3,0.),5.),b=pfbm(u*vec2(4.,6.)+3.,2.*2.); s.m=smoothstep(.48,.5,a)*.55+smoothstep(.55,.57,b)*.45; s.h=.5*abs(sin(u.x*P*80.))*abs(sin(u.y*P*80.))+.3; }
  else if(id==9){ vec2 g=floor(u*48.)/48.; float a=pfbm(g*6.,6.),b=pfbm(g*8.+5.,8.); s.m=step(.5,a)*.6+step(.56,b)*.4; s.h=.5*abs(sin(u.x*P*80.))*abs(sin(u.y*P*80.))+.3; }
  else if(id==10){ vec2 g=vec2(u.x+u.y,u.x-u.y)*2.; vec2 f=abs(fract(g)-.5)*2.; float e=max(f.x,f.y); s.h=pow(clamp(1.-pow(e,3.),0.,1.),.7)*.92+.08*abs(sin(u.x*P*48.))*abs(sin(u.y*P*48.)); float st=smoothstep(.93,.97,e)*step(.4,fract((f.x<f.y?g.x:g.y)*10.)); s.m=smoothstep(.75,1.,e)*.8+st*.0; s.o=.55+.45*smoothstep(1.,.7,e); }
  else if(id==11){ vec2 g=u*2.; vec2 c=fract(g)-.5; float an=atan(c.y,c.x),r=length(c); float f=smoothstep(.02,.0,abs(r-.3-.08*cos(an*6.)))+smoothstep(.16,.13,r*(1.+.35*cos(an*8.)))+smoothstep(.03,.01,abs(length(abs(c)-.5)-.18)); f=clamp(f,0.,1.); s.m=f; s.h=.4+f*.4+.15*abs(sin(u.x*P*96.)); s.r=-f*.2; s.k=f*6.; }
  else if(id==12){ vec2 g=u*vec2(28.,56.); float c=mod(floor(g.x)+floor(g.y),2.); float a=abs(sin(g.x*3.14159)),b=abs(sin(g.y*3.14159)); s.h=mix(a,b,c); s.m=1.-s.h; }
  else if(id==13){ vec2 v=pvor(u*26.+pfbm(u*8.,8.)*.8,26.); float c=smoothstep(.0,.22,v.y-v.x); float f=pfbm(u*4.,4.); s.h=c*.55+f*.45; s.m=(1.-c)*.5+smoothstep(.45,.75,f)*.5; s.r=(1.-c)*.12+(f-.5)*.25; s.o=.75+.25*c; }
  else if(id==14){ float f=pfbm(u*6.,6.),g=pn(u*180.,180.); s.h=f*.6+g*.4; s.m=f*1.1-.2; }
  else if(id==15){ vec2 v=pvor(u*vec2(12.,12.),12.); float c=smoothstep(.02,.3,v.y-v.x); s.h=c; s.m=(1.-c)*.9+pn(u*6.,6.)*.3; s.o=.5+.5*c; s.r=(1.-c)*.3; }
  else if(id==16){ float w=pn(u*8.,8.)*2.; float a=pn(vec2(u.x*90.+w*4.,u.y*10.),90.),b=pn(vec2(u.x*160.-w*5.,u.y*20.),160.); s.h=a*.6+b*.4; s.m=clamp(1.2-s.h*1.6+pfbm(u*4.,4.)*.3,0.,1.); s.o=.5+.5*s.h; }
  else if(id==17){ float f=pfbm(u*5.,5.); float sc=0.; for(int i=0;i<5;i++){ vec2 q=h22(vec2(float(i),7.)); float a=q.x*6.28; vec2 d=vec2(cos(a),sin(a)); float l=abs(dot(fract(u+q)-.5,vec2(-d.y,d.x))); float t=dot(fract(u+q)-.5,d); sc=max(sc,smoothstep(.0016,.0,l)*smoothstep(.3,.1,abs(t))); } s.h=.6+f*.25-sc*.4; s.m=f*.35+sc*.3; s.r=(f-.5)*.3+sc*.2; }
  else if(id==18){ vec2 v=pvor(u*9.,9.); s.h=smoothstep(0.,.8,v.x)*.8+pfbm(u*24.,24.)*.2; float f=pfbm(u*6.,6.); s.m=smoothstep(.4,.8,f)*.8; s.r=(f-.4)*.4; s.o=.8+.2*s.h; }
  else if(id==19){ float f=pfbm(u*5.,5.),g=pfbm(u*22.,22.); float r=smoothstep(.36,.58,f*.7+g*.4); s.m=r; s.h=.6-r*.2+g*.35*r; s.r=r*.2; s.k=1.-r; }
  else if(id==20){ float f=pn(vec2(u.x*4.,u.y*220.),220.); s.h=.5+f*.3; s.m=f*.5; s.r=(f-.5)*.18; }
  else if(id==21){ vec2 g=u*vec2(6.,6.); float best=0.; float mk=0.; for(int k=0;k<2;k++){ vec2 q=g+vec2(.5,.5)*float(k); vec2 c=fract(q)-.5; float r=length(c*vec2(1.,1.12)); float ring=1.-smoothstep(.05,.13,abs(r-.42)); float over=(k==0)?(.75+.25*sin(atan(c.y,c.x))):(.75-.25*sin(atan(c.y,c.x))); if(ring*over>best){best=ring*over;} mk=max(mk,ring);} s.h=best; s.m=1.-smoothstep(.05,.45,mk); s.o=.25+.75*best; s.r=(1.-best)*.3; s.k=.3+.7*mk; }
  else if(id==22){ vec2 g=u*vec2(6.,8.); float bh=0.,m=1.; for(int k=2;k>=0;k--){ float row=floor(g.y)+float(k)-1.; vec2 q=vec2(g.x+.5*mod(row,2.),g.y-row); float cx=fract(q.x)-.5; float d=length(vec2(cx*1.05,(q.y-1.)*.62)); float in_=step(d,.56)*step(q.y,1.02); if(in_>.5){ bh=.25+.75*smoothstep(1.2,-.1,q.y)*(1.-cx*cx*1.4); m=smoothstep(.44,.56,d); } } s.h=bh; s.m=m*.85+pn(u*6.,6.)*.15; s.o=1.-m*.6; s.r=m*.25; }
  else if(id==23){ float f=pfbm(u*7.,7.); s.h=.5+pn(u*90.,90.)*.2; s.m=f*.7; s.r=(f-.5)*.2; }
  else if(id==24){ s.h=pn(u*70.,70.)*.8; s.m=pfbm(u*5.,5.)*.5; s.r=(pfbm(u*6.,6.)-.5)*.12; }
  else if(id==25){ vec2 f=abs(fract(u*8.)-.5); s.h=pn(u*50.,50.)*.35+step(.42,max(f.x,f.y))*-.3+.5; s.m=pfbm(u*5.,5.)*.6; }
  else if(id==26){ vec2 g=u*8.; float c=mod(floor(g.x)+floor(g.y),2.); vec2 f=fract(g); float a=c>.5?abs(sin(f.x*P*2.)):abs(sin(f.y*P*2.)); s.h=.5+.3*a; s.m=c*.7+a*.2; s.r=c*.12; }
  else if(id==27){ vec2 g=u*2.; vec2 i=floor(g),f=fract(g); float sp=h21(mod(i,2.)); vec2 q=f; float ln; if(sp>.5){ q=vec2(f.x,fract(f.y*2.)); } else if(sp>.2){ q=vec2(fract(f.x*2.),f.y);} ln=min(min(q.x,1.-q.x)*(sp>.2&&sp<=.5?.5:1.),min(q.y,1.-q.y)*(sp>.5?.5:1.)); float gr=smoothstep(.006,.02,ln); vec2 b=abs(q-.5); float bolt=smoothstep(.022,.014,length(b-vec2(.41,.41))); s.h=.3+.6*gr-bolt*.25; s.m=(1.-gr)*.95+bolt*.6+step(.82,h21(mod(i,2.)+floor(q*1.01)+.3))*.25; s.o=.5+.5*gr; s.r=(pfbm(u*6.,6.)-.5)*.25; }
  else if(id==28){ vec2 r=vec2(1.,1.7320508); vec2 g=u*vec2(8.,8.*1.7320508*.57735); g=u*vec2(8.,4.*1.7320508); vec2 a=mod(g,r)-r*.5,b=mod(g-r*.5,r)-r*.5; vec2 c=dot(a,a)<dot(b,b)?a:b; c=abs(c); float d=max(dot(c,normalize(r)),c.x); float e=smoothstep(.5,.42,d); s.h=e; s.m=1.-e; s.o=.5+.5*e; s.r=(1.-e)*.2; }
  else if(id==29||id==30){ s.h=.5; }
  else if(id==31){ float w=pfbm(u*vec2(4.,2.),2.)*1.; float g=pn(vec2(u.x*22.+w*5.,u.y*2.),22.),f=pn(vec2(u.x*110.,u.y*6.),110.); s.h=g*.5+f*.5; s.m=smoothstep(.25,.8,g)*.7+f*.35; s.r=f*.1; }
  else if(id==32){ float f=pfbm(u*6.,6.),g=pn(vec2(u.x*60.,u.y*6.),60.); s.h=.5+f*.3-g*.2; s.m=smoothstep(.45,.8,f)*.7+g*.2; s.r=(f-.4)*.3; }
  else if(id==33){ float g=pn(vec2(u.x*8.,u.y*14.+pn(u*4.,4.)),4.*2.); float r=abs(sin(u.y*P*7.+pn(u*6.,6.)*3.)); s.h=r*.6+g*.4; s.m=(1.-r)*.5+g*.4; }
  else if(id==34){ float f=pfbm(u*6.,6.); vec2 v=pvor(u*5.+f,5.); s.h=f*.7+smoothstep(0.,.1,v.y-v.x)*.3; s.m=f*.9; }
  else if(id==35){ vec2 v=pvor(u*5.,5.); s.h=v.x; s.m=v.y-v.x; s.r=.05; }
  else if(id==36){ vec2 v=pvor(u*7.+pfbm(u*5.,5.),7.); s.h=1.-v.x+pfbm(u*12.,12.)*.3; s.m=smoothstep(.1,.5,v.x); s.r=(v.x-.3)*.4; }
  else if(id==37){ float f=pfbm(u*4.,4.),g=pfbm(u*18.,18.); s.h=f*.4+g*.6; s.m=smoothstep(.4,.75,f)*.32+smoothstep(.5,.75,g)*.22; s.r=(g-.5)*.2; }
  else if(id==38){ float f=pfbm(u*4.,4.),g=pfbm(u*13.+3.,13.); vec2 v=pvor(u*9.+f,9.); s.m=smoothstep(.5,.62,f*.6+g*.45)*.95+smoothstep(.08,.0,v.y-v.x)*.35; s.h=.6-s.m*.35+g*.3; s.r=(.5-g)*.4; }
  else if(id==39){ vec2 k=u*vec2(32.,36.); vec2 c=floor(k); float x=mod(c.x,16.),y=mod(c.y,36.); float ax=abs(x-7.5)+.5; float p=0.; if(y<5.)p=step(abs(mod(x,8.)-3.5)+.5,4.5-y); else if(y<7.)p=mod(floor(x*.5)+y,2.); else if(y<9.)p=0.; else if(y<24.){ float ty=abs(y-16.); float d=ax+ty; p=step(abs(d-7.),.6)+step(abs(ax-ty),.6)*step(d,6.)+step(d,1.6); } else if(y<26.)p=0.; else if(y<28.)p=mod(floor(x*.5)+y,2.); else if(y<33.)p=step(4.-abs(mod(x+4.,8.)-3.5)-.5,y-28.5)*0.+step(abs(mod(x+4.,8.)-3.5)+.5,y-28.); p=clamp(p,0.,1.); vec2 f=fract(k); float st=pow(abs(sin(f.y*3.14159)),.6)*(1.-pow(abs(abs(f.x-.5)*4.-1.),2.)); s.h=st; s.m=p*.92+(1.-st)*.12*(1.-p); s.o=.6+.4*st; }
  else if(id==40){ float a=pn(vec2(u.x*26.+pn(u*4.,4.)*3.,u.y*3.),26.),b=pn(vec2(u.x*70.,u.y*5.),70.); s.h=a*.6+b*.4; s.m=smoothstep(.35,.85,a)*.7+b*.2; s.r=(b-.5)*.25; s.o=.7+.3*a; }
  return s; }
`;
export const QUAD_VS = /* glsl */ `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`;
export const SURFACE_FS = /* glsl */ `
precision highp float; varying vec2 vUv; uniform int id,pass; uniform vec3 c1,c2; uniform float rough,metal,wear,bump,texel; 
${NOISE}${SURFACE}
float wearMask(vec2 u){ return smoothstep(1.02-wear*.75,1.25-wear*.55,pfbm(u*3.,3.)*.9+pfbm(u*17.,17.)*.6); }
float H(vec2 u){ S s=surf(id,u); return s.h-wearMask(u)*wear*.25*pn(u*60.,60.); }
void main(){ vec2 u=vUv; S s=surf(id,u); float w=wearMask(u)*wear; 
 if(pass==0){ vec3 c=mix(c1,c2,clamp(s.m,0.,1.)); float g=pfbm(u*2.,2.); c*=.93+.14*g; bool metalic=metal>.5; vec3 dirt=metalic?mix(c*.45,vec3(.09,.06,.035),.5):mix(c*.5,vec3(.12,.09,.06),.55); c=mix(c,dirt,w*.85); float ed=metalic?0.:smoothstep(.62,.8,pfbm(u*9.+3.,9.))*wear*.35; c=mix(c,c*1.5+.03,ed); gl_FragColor=vec4(c,1.); }
 else if(pass==1){ float e=texel; float k=bump*2.4; float hx=H(u+vec2(e,0.))-H(u-vec2(e,0.)),hy=H(u+vec2(0.,e))-H(u-vec2(0.,e)); vec3 n=normalize(vec3(-hx*k,-hy*k,1.)); gl_FragColor=vec4(n*.5+.5,1.); }
 else { gl_FragColor=vec4(clamp(s.o,0.,1.),clamp(rough+s.r+w*.3,.04,1.),clamp(metal*s.k*(1.-w*.6),0.,1.),1.); } }`;

export const SKIN_VS = /* glsl */ `
attribute vec3 aBase; attribute vec3 aBaseN; attribute vec4 aMask; attribute vec4 aMask2; varying vec3 P; varying vec3 N; varying vec4 M; varying vec4 M2; varying vec2 vUv; uniform vec4 rect;
void main(){ P=aBase; N=aBaseN; M=aMask; M2=aMask2; vUv=uv; vec2 q=rect.xy+uv*rect.zw; gl_Position=vec4(q*2.-1.,0.,1.); }`;
/** Skin is painted from the neutral 3D position, so UV seams vanish. M: lips, nail, ear/nose redness, scalp. M2: cavity, beard, eyelid, palm */
export const SKIN_FS = /* glsl */ `
precision highp float; varying vec3 P; varying vec3 N; varying vec4 M; varying vec4 M2; varying vec2 vUv;
uniform int pass,kind,paint; uniform vec3 tone,accent,browC,hairC,paintC; uniform float rough,detail,freckles,wrinkles,blush,stubble,dirt,blood,veins,pattern,scars,lipsK,browT,gender,styl,texel,scalpK,seed;
uniform vec3 eye; 
${NOISE}
float brow(vec3 p){ float x=abs(p.x); float t=(x-.13)/(.56-.13); float y=eye.y+.135+.075*smoothstep(0.,.66,t)-.09*smoothstep(.62,1.15,t); float w=(.030+.026*(1.-t))*browT*mix(1.,.72,1.-gender); float d=abs(p.y-y)/max(w,1e-3); float m=smoothstep(1.15,.55,d)*smoothstep(-.12,.06,t)*smoothstep(1.12,.85,t)*step(.4,p.z); 
  if(styl<.5){ float a=mix(1.2,.12,clamp(t,0.,1.))*sign(p.x); vec2 q=vec2(p.x*cos(a)-p.y*sin(a),p.x*sin(a)+p.y*cos(a)); float st=n3(vec3(q.x*95.,q.y*11.,3.)); m*=smoothstep(.18,.62,st+.28*(1.-d)); } return clamp(m,0.,1.); }
float height(vec3 p){
  float h=0.; float d=detail*(styl>.5?.12:1.);
  bool head=p.y>5.6&&abs(p.x)<1.3;
  float pores=vor3(p*(head?26.:18.)).x; h+=pores*.035*d; h+=fbm3(p*9.)*.045*d;
  float kn=smoothstep(.5,.2,abs(p.x)-9.)*0.; vec2 cr=vor3(p*24.+n3(p*4.)*1.5); h-=(1.-smoothstep(0.,.16,cr.y-cr.x))*.012*d;
  if(head){ float e=p.y-eye.y; float wr=smoothstep(.36,.55,e)*smoothstep(1.25,.8,e)*step(0.,p.z); h-=wr*wrinkles*pow(abs(sin(e*19.+n3(p*3.)*2.)),8.)*.55; vec2 eo=vec2(abs(p.x)-.62,e+.02); float cf=smoothstep(.34,.05,length(eo))*step(.2,p.z); h-=cf*wrinkles*pow(abs(sin(atan(eo.y,eo.x+.2)*9.)),6.)*.5; }
  h-=wrinkles*.25*pow(n3(p*vec3(6.,20.,6.)),3.);
  float vn=pow(1.-abs(n3(p*3.1+2.)*2.-1.),14.); h+=vn*veins*.4*smoothstep(.2,.6,n3(p*1.3+4.));
  if(kind==3){ vec2 v=vor3(p*vec3(6.5,8.,6.5)); h+=smoothstep(0.,.25,v.y-v.x)*.9*detail; }
  if(kind==2){ float r=smoothstep(.52,.68,fbm3(p*2.2+seed)); h-=r*.5; h+=fbm3(p*14.)*.4*r; }
  if(kind==5){ h+=pow(abs(n3(p*vec3(5.,1.2,5.))*2.-1.),.5)*.9*detail; }
  if(scars>0.){ float s1=abs(p.y-eye.y+.3+(p.x-.45)*1.7); h+=step(0.,p.z)*smoothstep(.05,.0,s1)*smoothstep(.55,.3,abs(p.x-.42))*scars*.6*(head?1.:0.); float s2=pow(1.-abs(n3(p*1.1+seed+9.)*2.-1.),40.); h+=s2*scars*.7*smoothstep(.55,.7,n3(p*.6+seed)); }
  return h; }
void main(){ vec3 p=P;
 float lips=M.x,nail=M.y,red=M.z,scalp=M.w,cav=M2.x,beard=M2.y,lid=M2.z,palm=M2.w;
 float lum=dot(tone,vec3(.3,.6,.1));
 float rot=kind==2?smoothstep(.50,.66,fbm3(p*2.2+seed)):0.;
 float b=brow(p); bool isHead=p.y>5.7;
 if(pass==0){
  vec3 c=tone; float n=fbm3(p*1.3),nf=fbm3(p*6.);
  if(styl<1.5) c*=1.+(n-.48)*.34*detail+(nf-.48)*.22*detail;
  bool hum=kind==0||kind==1||kind==2;
  vec3 warm=mix(c*vec3(1.18,.72,.66),accent,kind==0?0.:.35);
  float bl=red*(.35+.65*blush)*(kind==2?.35:1.); c=mix(c,warm,clamp(bl,0.,1.)*.62);
  c=mix(c,c*vec3(1.1,.80,.74),(1.-smoothstep(.0,.5,cav))*.35*detail);
  c=mix(c,mix(c,vec3(.75,.5,.42),.35)*mix(1.12,1.,step(.4,lum)),palm*.55*(kind==0?1.:.3));
  if(kind==0) c=mix(c,c*vec3(.95,.86,.86),lid*.4);
  if(freckles>0.){ float f=vor3(p*17.).x; float fm=smoothstep(.62,.3,fbm3(p*3.))*freckles; float area=isHead?smoothstep(.75,.0,abs(p.y-eye.y+.22)):smoothstep(3.6,5.2,p.y)*.7; c=mix(c,c*vec3(.62,.42,.30),smoothstep(.27,.12,f)*fm*area); }
  if(pattern>0.||kind==3){ float k=max(pattern,kind==3?.6:0.); float s=smoothstep(.45,.58,fbm3(vec3(p.x*1.6,p.y*2.6,p.z*1.6)+seed)); float dorsal=smoothstep(.2,-.6,N.z)*.5+.5; c=mix(c,accent,s*k*dorsal*.85); }
  if(kind==3){ vec2 v=vor3(p*vec3(6.5,8.,6.5)); c*=mix(.55,1.08,smoothstep(0.,.22,v.y-v.x)); c=mix(c,c*1.45+.03,smoothstep(.1,.8,N.z)*smoothstep(5.9,4.5,p.y)*.55*step(abs(p.x),1.2)); }
  if(kind==4){ c=mix(c,accent,smoothstep(.4,.75,fbm3(p*1.1+seed))*.35); c+=accent*pow(1.-abs(n3(p*2.2)*2.-1.),12.)*.35; }
  if(kind==5){ c=mix(c,accent,smoothstep(.35,.65,n3(p*vec3(5.,1.2,5.)))); }
  if(kind==2){ c=mix(c,accent,smoothstep(.38,.6,fbm3(p*1.7+seed+4.))*.55); c=mix(c,vec3(.16,.022,.018),rot*.85); c=mix(c,vec3(.33,.09,.05),smoothstep(.62,.72,fbm3(p*2.2+seed))*.7); }
  float vn=pow(1.-abs(n3(p*3.1+2.)*2.-1.),14.)*smoothstep(.2,.6,n3(p*1.3+4.)); c=mix(c,c*vec3(.62,.72,.86),vn*veins*.75);
  vec3 lipC=mix(c*vec3(.93,.50,.48),vec3(.36,.07,.08)*(.5+lum),.25); if(kind!=0) lipC=c*vec3(.72,.62,.62); lipC=mix(lipC,vec3(.42,.02,.04),max(0.,lipsK-.5)*1.6*(kind==0?1.:0.)); c=mix(c,lipC,lips*clamp(.45+lipsK,0.,1.));
  vec3 nailC=kind==0?mix(c*vec3(1.12,.92,.88)+.04,c,.3):c*.45; c=mix(c,nailC,nail);
  if(styl<.5||true){ float st=styl<.5?smoothstep(.45,.75,n3(p*vec3(60.,30.,60.))):.55; c=mix(c,mix(c*.55,hairC,.45),beard*stubble*(.35+.65*st)*.8); c=mix(c,mix(c*.5,hairC,.6),scalp*scalpK*(.5+.5*st)*.9); }
  c=mix(c,browC,b*.93);
  if(paint==1){ float m=smoothstep(.17,.14,abs(p.y-eye.y+.02))*step(.1,p.z)*(isHead?1.:0.); c=mix(c,paintC,m*.88*(.7+.3*nf)); }
  if(paint==2){ float m=isHead?step(.25,p.z)*smoothstep(.05,.035,abs(fract((p.y-eye.y)*3.2+abs(p.x)*.5)-.5)*.32)*smoothstep(.25,.35,abs(p.x))*step(p.y,eye.y-.05):0.; c=mix(c,paintC,m*.9); }
  if(paint==3){ float m=(isHead&&p.x>0.02)?1.:0.; c=mix(c,paintC,m*.85*(.75+.35*nf)*smoothstep(5.6,5.9,p.y)); }
  if(paint==4){ vec3 q=vec3(abs(p.x),p.y,p.z); float s=sin(q.y*3.+sin(q.x*4.+q.z*2.)*2.); float m=smoothstep(.09,.05,abs(s))*smoothstep(.3,.35,n3(q*1.1+2.)); c=mix(c,paintC,m*.8); }
  if(paint==5){ float dE=length(vec2(abs(p.x)-abs(eye.x),(p.y-eye.y)*1.1)); float m=smoothstep(.36,.2,dE)*step(.3,p.z); c=mix(c,paintC,m*.8); }
  float dm=smoothstep(.95-dirt*.6,1.2-dirt*.5,fbm3(p*2.1+3.)*1.1+fbm3(p*9.)*.5); c=mix(c,vec3(.075,.052,.034),dm*dirt*.8);
  if(blood>0.){ float drip=fbm3(vec3(p.x*7.,p.y*1.3,p.z*7.)+seed); float bm=smoothstep(.62-blood*.2,.70-blood*.2,drip); float mouthy=isHead?smoothstep(.75,.1,length(vec2(p.x,p.y-eye.y+.85)))*step(.3,p.z):0.; bm=max(bm*.9,smoothstep(.35,.6,mouthy*(.6+drip*.8))); c=mix(c,vec3(.12,.006,.006),bm*blood); }
  c=mix(c,c*vec3(.42,.16,.13),smoothstep(.55,.12,cav)); 
  gl_FragColor=vec4(max(c,0.),1.); }
 else if(pass==1){ vec3 dx=dFdx(p),dy=dFdy(p); float s=1.; float h0=height(p); float hx=height(p+dx)-h0,hy=height(p+dy)-h0; float lx=max(length(dx),1e-5),ly=max(length(dy),1e-5); float k=.055; vec3 n=normalize(vec3(-hx/lx*k,-hy/ly*k,1.)); n=mix(n,vec3(0.,0.,1.),lips*.4+nail); gl_FragColor=vec4(normalize(n)*.5+.5,1.); }
 else { float r=rough+(fbm3(p*7.)-.5)*.16; r=mix(r,r-.14,red*.6); r=mix(r,.36,lips*.7); r=mix(r,.34,nail); r=mix(r,.7,b); r=mix(r,.85,smoothstep(.4,.1,cav)); r=mix(r,r-.22,rot); if(blood>0.) r-=.1*blood; gl_FragColor=vec4(.12+.88*smoothstep(0.02,.6,cav),clamp(r,.08,1.),0.,1.); } }`;

export const EYE_FS = /* glsl */ `
precision highp float; varying vec2 vUv; uniform int pass,pupil; uniform vec3 iris,sclera; uniform float styl,glow;
${NOISE}
void main(){ vec2 q=vUv-.5; float r=length(q)*2.; float a=atan(q.y,q.x); float R=styl>.5?.21:.165; float t=r/R;
 if(pass==1){ gl_FragColor=vec4(.5,.5,1.,1.); return; }
 if(pass==2){ gl_FragColor=vec4(1.,.08,0.,1.); return; }
 vec3 c=sclera*(1.-.25*smoothstep(.15,.5,r)); float v=pow(1.-abs(pn(vec2(a*5.+pn(q*20.,64.)*2.,r*5.),64.)*2.-1.),18.)*smoothstep(.2,.5,r); c=mix(c,vec3(.55,.08,.06),v*.4*(1.-styl)); c=mix(c,c*vec3(1.,.8,.76),smoothstep(.22,.5,r)*.5);
 float f=pn(vec2((a+3.14159)*14.,t*3.),88.)*.6+pn(vec2((a+3.14159)*28.,t*5.),176.)*.4; vec3 ic=iris*mix(.65,1.6,f*(1.-styl*.6)); ic=mix(ic,iris*1.9+.03,smoothstep(.75,.35,t)*.5); ic*=mix(1.,.22,smoothstep(.78,1.,t)); 
 c=mix(c,ic,smoothstep(1.04,.96,t));
 float pu= pupil==0?smoothstep(.40,.35,t):(pupil==1?smoothstep(1.,.75,length(q*vec2(1./(.10*R),1./(.46*R)))*1.):0.);
 c=mix(c,vec3(.004),pu); c+=iris*glow*.8*smoothstep(1.1,.2,t);
 gl_FragColor=vec4(c,1.); }`;

export const HAIR_FS = /* glsl */ `
precision highp float; varying vec2 vUv; uniform int pass,mode; uniform vec3 c1,c2; uniform float dens;
${NOISE}
void main(){ // 4 columns of strand clumps, v=0 root, v=1 tip
 vec2 u=vUv; float col=floor(u.x*4.); float x=fract(u.x*4.); float y=u.y; float wob=(pn(vec2(y*3.,col*5.),64.)-.5)*.12*y; 
 float s=pn(vec2((x+wob)*26.+col*31.,y*1.6+col*7.),512.); float s2=pn(vec2((x+wob*.5)*60.+col*13.,y*2.5),512.);
 float edge=smoothstep(0.,.16,x)*smoothstep(1.,.84,x); float tipc=mix(1.,.15+.85*(1.-abs(x-.5)*1.9),smoothstep(.35,1.,y)); float cover=edge*tipc*(1.-smoothstep(.72+.25*s,1.,y)); float a=smoothstep(.30,.42,cover*(.62+.62*s)*(.75+.4*s2)*dens+ (1.-smoothstep(0.,.25,y))*edge*.3);
 if(mode==1){ a=smoothstep(.36,.55,pn(vec2(u.x*90.,y*2.),512.))*(1.-smoothstep(.2+.7*pn(vec2(u.x*90.,3.),512.),1.,y)); }
 if(mode==2){ a=1.; }
 if(pass==0){ vec3 c=mix(c1,c2,smoothstep(.25,1.,y)); c*=.42+1.05*mix(s,s2,.4); c*=mix(.55,1.,smoothstep(0.,.3,y)); gl_FragColor=vec4(c,a); }
 else if(pass==1){ float e=.004; float h1=pn(vec2((x+e+wob)*26.+col*31.,y*1.6+col*7.),512.)-pn(vec2((x-e+wob)*26.+col*31.,y*1.6+col*7.),512.); vec3 n=normalize(vec3(-h1*3.5+(x-.5)*.9,0.,1.)); gl_FragColor=vec4(n*.5+.5,1.); }
 else gl_FragColor=vec4(.6+.4*s,.46+.22*s2,0.,1.); }`;
