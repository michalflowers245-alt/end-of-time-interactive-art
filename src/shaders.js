// All visual textures are mathematical; no downloaded skies or pre-rendered scenes.
export const noise = `
float hash(vec3 p){p=fract(p*.3183099+vec3(.1,.2,.3));p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float noise3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){float a=.5,v=0.;for(int i=0;i<4;i++){v+=a*noise3(p);p=p*2.03+vec3(3.1,1.8,2.4);a*=.5;}return v;}
`;

export const discVertex=`varying vec3 vPos;void main(){vPos=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
export const discFragment=`
uniform float uTime,uAge,uPulse;varying vec3 vPos;${noise}
void main(){
 float r=length(vPos.xy);float a=atan(vPos.y,vPos.x);float d=(r-1.49)/1.53;
 float inner=smoothstep(0.,.025,d);float outer=1.-smoothstep(.12,1.,d);
 float n=fbm(vec3(cos(a)*5.,sin(a)*5.,r*8.-uTime*.18));
 float streak=pow(.5+.5*sin(r*108.+n*12.+a*4.-uTime*.7),5.);
 float filaments=pow(.5+.5*sin(r*240.+n*18.-a*5.+uTime*.5),12.);
 float bright=exp(-d*8.);float hot=pow(1.-clamp(d,0.,1.),7.);
 vec3 gold=mix(vec3(.32,.13,.035),vec3(.95,.49,.16),streak*.85);
 gold=mix(gold,vec3(1.8,1.25,.6),hot*.9);
 vec3 cold=mix(vec3(.055,.2,.26),vec3(.7,1.2,1.3),streak*.6+hot*.4);
 vec3 color=mix(gold,cold,smoothstep(.66,1.,uAge)*.78);
 float intensity=(bright*.9+streak*.8+filaments*.4)*outer*inner;
 intensity*=.55+.65*pow(.5+.5*cos(a-.7),2.);
 gl_FragColor=vec4(color*intensity*(1.+uPulse*.8),clamp(outer*inner*(.38+streak*.6),0.,1.));
}`;

export const haloFragment=`uniform vec3 uColor;uniform float uPower;varying vec3 vPos;void main(){float r=length(vPos.xy);float h=exp(-pow((r-1.55)*7.,2.))*.5+exp(-pow((r-1.55)*1.3,2.))*.08;gl_FragColor=vec4(uColor*uPower,h);}`;
export const coreVertex=`varying vec3 vNormal,vWorld,vLocal;void main(){vNormal=normalize(mat3(modelMatrix)*normal);vWorld=(modelMatrix*vec4(position,1.)).xyz;vLocal=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
export const coreFragment=`
uniform float uTime,uAge,uPulse;varying vec3 vNormal,vWorld,vLocal;${noise}
void main(){vec3 N=normalize(vNormal),V=normalize(cameraPosition-vWorld);float rim=pow(1.-max(dot(N,V),0.),4.);float n=fbm(vLocal*6.);float fine=noise3(vLocal*82.);float light=max(dot(N,normalize(vec3(-3.,4.,5.))),0.);vec3 base=vec3(.018,.022,.026)*(n*.5+.3)*light;
float cracks=pow(1.-abs(sin(n*22.+vLocal.y*2.)),80.);vec3 ember=mix(vec3(.9,.38,.07),vec3(.19,.5,.6),smoothstep(.6,1.,uAge));
vec3 color=base+vec3(.08,.095,.1)*fine*light*.22+ember*(rim*.5+cracks*.12*(.5+.5*sin(uTime*.2+n*9.)))*(1.+uPulse);
gl_FragColor=vec4(color,1.);}`;

export const dustVertex=`
attribute float aSize,aSeed;attribute vec3 aColor;varying vec3 vColor;varying float vAlpha;uniform float uTime,uAge,uPixelRatio,uPulse;
void main(){vec3 p=position;float r=length(p.xz);float a=atan(p.z,p.x)+uTime*(.015+.07/(r+.5));float spread=1.+uAge*.35+uPulse*.8;p.x=cos(a)*r*spread;p.z=sin(a)*r*spread;p.y+=sin(a*3.+uTime*.1+aSeed*30.)*.08;vec4 mv=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;gl_PointSize=clamp(aSize*uPixelRatio*55./-mv.z,1.,7.);vColor=aColor;vAlpha=(.4+.6*sin(aSeed*200.+uTime*.3)*sin(aSeed*200.+uTime*.3))*(1.-uAge*.2);}`;
export const dustFragment=`varying vec3 vColor;varying float vAlpha;void main(){float d=length(gl_PointCoord-.5);if(d>.5)discard;float alpha=pow(1.-d*2.,2.)*vAlpha;gl_FragColor=vec4(vColor,alpha);}`;

export const starVertex=`attribute float aSize,aSeed;attribute vec3 aColor;varying vec3 vColor;varying float vAlpha;uniform float uTime,uPixelRatio;void main(){vec4 mv=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mv;gl_PointSize=aSize*uPixelRatio;vColor=aColor;vAlpha=.45+.55*pow(sin(uTime*.16+aSeed*24.),2.);}`;
export const nebulaFragment=`varying vec3 vPos;uniform float uTime;${noise}void main(){vec3 p=normalize(vPos);float n=fbm(p*4.2+vec3(0.,uTime*.0004,0.));float ribbon=exp(-pow((p.y+p.x*.22-.06)*5.,2.));float cloud=pow(n,3.)*ribbon;vec3 color=mix(vec3(.007,.013,.019),vec3(.09,.064,.035),cloud*2.);color+=vec3(.017,.036,.042)*pow(fbm(p*6.+12.),3.);gl_FragColor=vec4(color,1.);}`;

export const finishingShader={uniforms:{tDiffuse:{value:null},uTime:{value:0},uPulse:{value:0}},vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,fragmentShader:`uniform sampler2D tDiffuse;uniform float uTime,uPulse;varying vec2 vUv;void main(){vec2 p=vUv-.5;float vignette=1.-dot(p,p)*.65;vec3 c=texture2D(tDiffuse,vUv).rgb*vignette;float grain=fract(sin(dot(vUv+fract(uTime*.01),vec2(12.9898,78.233)))*43758.5453);c+=(grain-.5)*.018;c+=vec3(.11,.07,.025)*uPulse*.12;gl_FragColor=vec4(c,1.);}`};
