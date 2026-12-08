import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import * as shaders from './shaders.js';

const TAU=Math.PI*2;
function seededRandom(seed=42){return()=>{seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
const random=seededRandom();
const mix=THREE.MathUtils.lerp;
function lineCircle(radius,color,from=0,length=TAU){const pts=[];for(let i=0;i<=160;i++){const a=from+i/160*length;pts.push(new THREE.Vector3(Math.cos(a)*radius,Math.sin(a)*radius,0));}return new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts),new THREE.LineBasicMaterial({color,transparent:true,opacity:.65}));}
function bandGeometry(radius,width,depth,start,length){const shape=new THREE.Shape();shape.absarc(0,0,radius+width/2,start,start+length,false);shape.absarc(0,0,radius-width/2,start+length,start,true);shape.closePath();return new THREE.ExtrudeGeometry(shape,{depth,bevelEnabled:true,bevelSegments:2,steps:1,bevelSize:.012,bevelThickness:.014,curveSegments:40});}

export class Universe{
 constructor(container,{onPulse=()=>{},onRelic=()=>{},onError=()=>{}}={}){
  this.container=container;this.onPulse=onPulse;this.onRelic=onRelic;this.onError=onError;
  this.mobile=innerWidth<801;this.exploring=false;this.frames=0;this.pulseValue=0;this.burstProgress=-1;this.lastNow=0;this.age=.38;this.time=0;this.ready=false;this.lowQuality=false;this.disposed=false;
  this.scene=new THREE.Scene();this.camera=new THREE.PerspectiveCamera(this.mobile?50:40,innerWidth/innerHeight,.1,220);this.camera.position.set(0,1.5,this.mobile?23.5:15.6);
  this.renderer=new THREE.WebGLRenderer({antialias:false,alpha:false,powerPreference:'high-performance'});
  this.renderer.setPixelRatio(Math.min(devicePixelRatio,this.mobile?1.35:1.75));this.renderer.setSize(innerWidth,innerHeight);this.renderer.setClearColor(0x080a0c);this.renderer.toneMapping=THREE.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.1;this.renderer.outputColorSpace=THREE.SRGBColorSpace;
  this.renderer.domElement.setAttribute('aria-label','实时生成的星核、星仪、悬浮遗迹与星尘');container.appendChild(this.renderer.domElement);
  this.contextLost=false;this.renderer.domElement.addEventListener('webglcontextlost',e=>{e.preventDefault();this.contextLost=true;this.onError('图形连接已中断。重新连接后，你可以再次进入宇宙。');});
  this.controls=new OrbitControls(this.camera,this.renderer.domElement);this.controls.enableDamping=true;this.controls.dampingFactor=.055;this.controls.enablePan=false;this.controls.minDistance=7;this.controls.maxDistance=34;this.controls.minPolarAngle=.2;this.controls.maxPolarAngle=Math.PI-.2;this.controls.rotateSpeed=.5;this.controls.zoomSpeed=.7;
  this.controls.target.set(0,0,0);this.controls.update();this.controls.addEventListener('start',()=>{this.cameraTween=null;});
  this.world=new THREE.Group();this.scene.add(this.world);this.relics=[];this.shards=[];this.rings=[];this.uniforms=[];
  this.createLighting();this.createBackdrop();this.createSingularity();this.createAstrolabe();this.createDebris();this.createRelics();this.createDust();this.createWave();
  this.composer=new EffectComposer(this.renderer);this.composer.addPass(new RenderPass(this.scene,this.camera));this.bloom=new UnrealBloomPass(new THREE.Vector2(innerWidth,innerHeight),.45,.45,1.05);this.composer.addPass(this.bloom);this.composer.addPass(new OutputPass());this.finish=new ShaderPass(shaders.finishingShader);this.composer.addPass(this.finish);
  this.raycaster=new THREE.Raycaster();this.pointer=new THREE.Vector2();this.down=null;
  this.activePointers=new Set();this.renderer.domElement.addEventListener('pointerdown',e=>{this.activePointers.add(e.pointerId);if(this.activePointers.size>1){this.down=null;return;}if(e.button===0&&e.isPrimary)this.down={x:e.clientX,y:e.clientY,t:performance.now(),id:e.pointerId};});
  this.renderer.domElement.addEventListener('pointercancel',e=>{this.activePointers.delete(e.pointerId);this.down=null;});this.renderer.domElement.addEventListener('pointerup',e=>{this.activePointers.delete(e.pointerId);if(!this.down||this.down.id!==e.pointerId)return;const d=Math.hypot(e.clientX-this.down.x,e.clientY-this.down.y);if(d<6&&performance.now()-this.down.t<450)this.pick(e);this.down=null;});
  this.resize=()=>{const wasMobile=this.mobile;this.mobile=innerWidth<801;if(wasMobile!==this.mobile){this.camera.fov=this.mobile?50:40;this.camera.position.multiplyScalar(this.mobile?23.5/15.6:15.6/23.5);}this.camera.aspect=innerWidth/innerHeight;this.camera.updateProjectionMatrix();this.renderer.setSize(innerWidth,innerHeight);this.composer.setSize(innerWidth,innerHeight);this.updateComposition();};
  window.addEventListener('resize',this.resize);this.updateComposition();this.ready=true;
 }
 createLighting(){
  const pmrem=new THREE.PMREMGenerator(this.renderer);const room=new RoomEnvironment();this.environment=pmrem.fromScene(room,.06);this.scene.environment=this.environment.texture;room.dispose();pmrem.dispose();
  this.scene.add(new THREE.AmbientLight(0x708a9b,.25));
  const key=new THREE.DirectionalLight(0xffdc9d,5);key.position.set(-4,5,5);this.scene.add(key);
  const rim=new THREE.DirectionalLight(0x83b8ce,3);rim.position.set(5,-1,-3);this.scene.add(rim);
  this.coreLight=new THREE.PointLight(0xffb54e,22,12,2);this.coreLight.position.set(0,.2,2.2);this.scene.add(this.coreLight);
  const fill=new THREE.DirectionalLight(0xb2c3ce,1.3);fill.position.set(2,6,0);this.scene.add(fill);
  this.bronze=new THREE.MeshStandardMaterial({color:0x807053,metalness:.92,roughness:.31,envMapIntensity:.65});
  this.darkMetal=new THREE.MeshStandardMaterial({color:0x1d2528,metalness:.82,roughness:.52,envMapIntensity:.7});
  this.gold=new THREE.MeshStandardMaterial({color:0xc9a263,metalness:.86,roughness:.24,envMapIntensity:.9});
  this.emissive=new THREE.MeshBasicMaterial({color:new THREE.Color(2.4,1.5,.62),toneMapped:false});
 }
 material(vertex,fragment,extra={}){const uniforms={uTime:{value:0},uAge:{value:.38},uPulse:{value:0},uPixelRatio:{value:this.renderer.getPixelRatio()},...extra};this.uniforms.push(uniforms);return new THREE.ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,uniforms});}
 createBackdrop(){
  const sky=this.material(shaders.discVertex,shaders.nebulaFragment);sky.side=THREE.BackSide;sky.depthWrite=false;const dome=new THREE.Mesh(new THREE.SphereGeometry(110,48,32),sky);this.scene.add(dome);
  const count=this.mobile?2100:4200,positions=[],sizes=[],seeds=[],colors=[];for(let i=0;i<count;i++){const a=random()*TAU,z=random()*2-1,r=42+random()*60,k=Math.sqrt(1-z*z);positions.push(Math.cos(a)*k*r,z*r,Math.sin(a)*k*r);sizes.push(.7+Math.pow(random(),5)*2.5);seeds.push(random());const col=new THREE.Color().setHSL(.08+random()*.5,.12+random()*.3,.35+random()*.55);colors.push(col.r,col.g,col.b);}
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geo.setAttribute('aSize',new THREE.Float32BufferAttribute(sizes,1));geo.setAttribute('aSeed',new THREE.Float32BufferAttribute(seeds,1));geo.setAttribute('aColor',new THREE.Float32BufferAttribute(colors,3));const mat=this.material(shaders.starVertex,shaders.dustFragment);mat.transparent=true;mat.depthWrite=false;mat.blending=THREE.AdditiveBlending;this.stars=new THREE.Points(geo,mat);this.scene.add(this.stars);
 }
 createSingularity(){
  this.singularity=new THREE.Group();this.singularity.rotation.set(-.18,.17,-.22);this.world.add(this.singularity);
  const coreMat=this.material(shaders.coreVertex,shaders.coreFragment);this.core=new THREE.Mesh(new THREE.SphereGeometry(1.5,96,64),coreMat);this.singularity.add(this.core);
  const diskMat=this.material(shaders.discVertex,shaders.discFragment);diskMat.transparent=true;diskMat.side=THREE.DoubleSide;diskMat.depthWrite=false;diskMat.blending=THREE.AdditiveBlending;
  const disc=new THREE.Mesh(new THREE.RingGeometry(1.49,3.02,192,20),diskMat);disc.position.z=-.18;this.singularity.add(disc);
  const haloMat=this.material(shaders.discVertex,shaders.haloFragment,{uColor:{value:new THREE.Color(1.4,.69,.2)},uPower:{value:.65}});haloMat.transparent=true;haloMat.side=THREE.DoubleSide;haloMat.depthWrite=false;haloMat.blending=THREE.AdditiveBlending;
  const halo=new THREE.Mesh(new THREE.PlaneGeometry(10,10),haloMat);halo.position.z=-.25;this.singularity.add(halo);
  const horizon=new THREE.Mesh(new THREE.TorusGeometry(1.535,.012,8,256),this.emissive);this.singularity.add(horizon);
  // An inclined second disc supplies depth: the core occludes its rear half.
  this.accretion=new THREE.Mesh(new THREE.RingGeometry(1.56,2.95,192,10),diskMat);this.accretion.rotation.x=1.17;this.accretion.rotation.y=.15;this.singularity.add(this.accretion);
 }
 createAstrolabe(){
  this.astrolabe=new THREE.Group();this.astrolabe.rotation.set(.25,-.22,-.3);this.world.add(this.astrolabe);
  const shell=new THREE.Group();this.astrolabe.add(shell);this.rings.push({group:shell,speed:.014,axis:'z'});
  const sectors=15;
  for(let i=0;i<sectors;i++){
   const a=i/sectors*TAU,length=TAU/sectors*(.73+random()*.18),rad=3.12;
   const segment=new THREE.Group();const band=new THREE.Mesh(bandGeometry(rad,.23,.15,a,length),i%3?this.bronze:this.darkMetal);segment.add(band);
   const seam=lineCircle(rad+.11,new THREE.Color(.9,.58,.25),a,length);seam.position.z=.18;segment.add(seam);
   const seam2=lineCircle(rad-.11,0x76694c,a,length);seam2.position.z=.18;segment.add(seam2);
   const base=new THREE.Vector3(Math.cos(a+length/2),Math.sin(a+length/2),Math.sin(a*3)*.2);segment.userData={base,distance:.07+random()*.35,seed:random()*TAU};shell.add(segment);this.shards.push(segment);
  }
  for(const r of [2.93,3.5]){const orbit=lineCircle(r,0x796c52);orbit.rotation.z=.2;this.astrolabe.add(orbit);}
  const tickGeo=new THREE.BoxGeometry(.014,.1,.025);const ticks=new THREE.InstancedMesh(tickGeo,this.gold,144);const dummy=new THREE.Object3D();
  for(let i=0;i<144;i++){const a=i/144*TAU;dummy.position.set(Math.sin(a)*3.49,Math.cos(a)*3.49,.05);dummy.rotation.z=-a;dummy.scale.set(1,i%12===0?2.9:i%6===0?1.7:1,1);dummy.updateMatrix();ticks.setMatrixAt(i,dummy.matrix);}this.astrolabe.add(ticks);
  const numerals=['XII','I','II','III','IV','V','VI','VII','VIII','IX','X','XI'];
  for(let i=0;i<12;i++){const a=i/12*TAU;const canvas=document.createElement('canvas');canvas.width=128;canvas.height=64;const ctx=canvas.getContext('2d');ctx.fillStyle='#cbb88d';ctx.font='34px Georgia';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(numerals[i],64,34);const tx=new THREE.CanvasTexture(canvas);tx.colorSpace=THREE.SRGBColorSpace;const mat=new THREE.MeshBasicMaterial({map:tx,transparent:true,depthWrite:false,side:THREE.DoubleSide,color:0x8d836b});const label=new THREE.Mesh(new THREE.PlaneGeometry(.36,.18),mat);label.position.set(Math.sin(a)*3.77,Math.cos(a)*3.77,.04);label.rotation.z=-a;this.astrolabe.add(label);}
  // Off-axis rings form a freely orbitable astronomical instrument.
  for(let k=0;k<3;k++){const group=new THREE.Group();group.rotation.set(k===0?1.05:.5+k*.5,.15+k*.55,k*.8);this.world.add(group);const r=3.85+k*.36;
   const arc=new THREE.Mesh(new THREE.TorusGeometry(r,k===2?.014:.032,8,180,k===1?5.1:5.9),k===1?this.darkMetal:this.bronze);group.add(arc);
   const thread=lineCircle(r+.07,0x8c7652,.1,5.5);group.add(thread);
   for(let j=0;j<2;j++){const a=j*3.8+.4;const bead=new THREE.Mesh(new THREE.SphereGeometry(.065,12,8),this.emissive);bead.position.set(Math.cos(a)*r,Math.sin(a)*r,0);group.add(bead);}
   this.rings.push({group,speed:(k%2?-.016:.01)*(k+1),axis:'z',base:group.rotation.z});
  }
 }
 createDebris(){
  const geometry=new THREE.DodecahedronGeometry(1,0);this.debris=new THREE.InstancedMesh(geometry,this.darkMetal,this.mobile?140:250);this.debrisData=[];const dummy=new THREE.Object3D();
  for(let i=0;i<this.debris.count;i++){const a=random()*TAU,r=3.9+Math.pow(random(),2)*4.5;const p=new THREE.Vector3(Math.cos(a)*r,Math.sin(a)*r*.6,(random()-.5)*4);const scale=.018+Math.pow(random(),5)*.25;this.debrisData.push({p,scale,rot:random()*TAU,speed:.01+random()*.04,seed:random()*TAU});dummy.position.copy(p);dummy.scale.set(scale,scale*(1+random()*2.8),scale);dummy.rotation.set(random()*TAU,random()*TAU,random()*TAU);dummy.updateMatrix();this.debris.setMatrixAt(i,dummy.matrix);}
  this.world.add(this.debris);this.dummy=dummy;
  // Large torn fragments make the scale tangible without a loaded model.
  this.fragments=[];for(let i=0;i<10;i++){const geo=new THREE.IcosahedronGeometry(.3+random()*.3,0);const rock=new THREE.Mesh(geo,this.darkMetal);const a=i/10*TAU,r=4.5+random();rock.position.set(Math.cos(a)*r,Math.sin(a)*r*.68,(random()-.5)*3);rock.scale.set(.45,1.5+random(),.6);rock.rotation.set(random(),random(),a);rock.userData={base:rock.position.clone(),seed:random()*TAU};this.world.add(rock);this.fragments.push(rock);}
 }
 createRelics(){
  const configs=[{position:[-3.4,1.15,1.1],type:0},{position:[3.35,1.8,.35],type:1},{position:[2.3,-2.7,1.8],type:2}];
  configs.forEach((cfg,index)=>{const group=new THREE.Group();group.position.fromArray(cfg.position);group.userData={base:group.position.clone(),seed:index*2,relic:index};
   const main=new THREE.Mesh(index===0?new THREE.OctahedronGeometry(.23):index===1?new THREE.BoxGeometry(.22,.6,.16):new THREE.IcosahedronGeometry(.18,1),this.gold);group.add(main);
   const orbit=new THREE.Mesh(new THREE.TorusGeometry(.4,.008,6,64),this.emissive);orbit.rotation.x=index*.7+.3;group.add(orbit);
   const glow=new THREE.Mesh(new THREE.SphereGeometry(.045,12,8),this.emissive);glow.position.y=.48;group.add(glow);
   const target=new THREE.Mesh(new THREE.SphereGeometry(.48,12,8),new THREE.MeshBasicMaterial({transparent:true,opacity:0,depthWrite:false}));target.userData.relic=index;group.add(target);this.world.add(group);this.relics.push({group,target,index});
  });
 }
 createDust(){
  const count=this.mobile?6500:12500;const positions=[],sizes=[],colors=[],seeds=[];
  for(let i=0;i<count;i++){const a=random()*TAU;const r=2.1+Math.pow(random(),1.7)*7.8;const y=(random()-.5)*(.06+r*.08);positions.push(Math.cos(a)*r,y,Math.sin(a)*r);sizes.push(.3+Math.pow(random(),4)*1.7);seeds.push(random());const c=new THREE.Color().setHSL(.07+random()*.07,.25+random()*.4,.17+random()*.36);colors.push(c.r,c.g,c.b);}
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geo.setAttribute('aSize',new THREE.Float32BufferAttribute(sizes,1));geo.setAttribute('aSeed',new THREE.Float32BufferAttribute(seeds,1));geo.setAttribute('aColor',new THREE.Float32BufferAttribute(colors,3));const mat=this.material(shaders.dustVertex,shaders.dustFragment);mat.transparent=true;mat.depthWrite=false;mat.blending=THREE.AdditiveBlending;this.dust=new THREE.Points(geo,mat);this.dust.rotation.set(.3,0,-.24);this.world.add(this.dust);
 }
 createWave(){this.wave=new THREE.Mesh(new THREE.TorusGeometry(1,.012,6,180),new THREE.MeshBasicMaterial({color:new THREE.Color(2,1.4,.65),transparent:true,opacity:0,blending:THREE.AdditiveBlending,depthWrite:false}));this.world.add(this.wave);this.wave.visible=false;this.waveClock=10;}
 updateComposition(){const w=innerWidth,h=innerHeight;const offset=this.exploring?0:(w<801?0:-w*.145);const vertical=w<801?(this.exploring?0:-h*.055):h*.015;this.camera.setViewOffset(w,h,offset,vertical,w,h);this.camera.updateProjectionMatrix();}
 setExploring(value,reduced=false){this.exploring=value;this.updateComposition();if(value){const to=this.camera.position.clone().multiplyScalar(.88);if(reduced){this.camera.position.copy(to);this.controls.update();}else this.cameraTween={from:this.camera.position.clone(),to,progress:0};}}
 reset(reduced=false){const to=new THREE.Vector3(0,1.5,this.mobile?23.5:15.6);if(reduced){this.camera.position.copy(to);this.controls.target.set(0,0,0);this.controls.update();return;}this.cameraTween={from:this.camera.position.clone(),to,progress:0};}
 focusRelic(index,reduced=false){const relic=this.relics[index];if(!relic)return;const dir=relic.group.position.clone().normalize();const to=dir.multiplyScalar(10.5);to.z=Math.max(to.z,7);if(reduced){this.camera.position.copy(to);this.controls.update();}else this.cameraTween={from:this.camera.position.clone(),to,progress:0};}
 pick(event){const rect=this.renderer.domElement.getBoundingClientRect();this.pointer.set((event.clientX-rect.left)/rect.width*2-1,-(event.clientY-rect.top)/rect.height*2+1);this.raycaster.setFromCamera(this.pointer,this.camera);const hits=this.raycaster.intersectObjects([this.core,...this.relics.map(x=>x.target)],false);if(!hits.length)return;if(hits[0].object===this.core){this.pulse();this.onPulse();}else this.onRelic(hits[0].object.userData.relic);}
 pulse(){this.pulseValue=1;this.waveClock=0;this.wave.visible=true;}
 rebirth(){this.burstProgress=0;this.pulse();}
 get rebirthActive(){return this.burstProgress>=0;}
 projectRelics(){return this.relics.map(({group,index})=>{const p=group.getWorldPosition(new THREE.Vector3());p.project(this.camera);return{index,x:(p.x*.5+.5)*innerWidth,y:(-p.y*.5+.5)*innerHeight,visible:p.z>-1&&p.z<1&&Math.abs(p.x)<.9&&Math.abs(p.y)<.65};});}
 render(time,age,delta,now){
  if(this.contextLost||this.disposed)return;
  this.time=time;this.age=age;this.frames++;this.pulseValue=Math.max(0,this.pulseValue-delta*.75);
  const burst=this.burstProgress>=0?Math.sin(this.burstProgress*Math.PI):0;
  const pulse=this.pulseValue+burst*.9;
  this.uniforms.forEach(u=>{u.uTime.value=time;u.uAge.value=age;u.uPulse.value=pulse;});
  this.core.rotation.y=time*.023;this.singularity.rotation.z=-.22+Math.sin(time*.023)*.04;this.astrolabe.rotation.y=-.22+Math.sin(time*.033)*.14;
  this.rings.forEach(r=>{r.group.rotation[r.axis]=(r.base||0)+time*r.speed;});
  const spread=age*age*1.4+burst*.6;
  this.shards.forEach(s=>{const {base,distance,seed}=s.userData;s.position.copy(base).multiplyScalar((.06+spread)*distance);s.rotation.z=Math.sin(time*.14+seed)*.008*age;s.position.z+=Math.sin(time*.3+seed)*.04;});
  this.fragments.forEach(f=>{const{base,seed}=f.userData;f.position.copy(base).multiplyScalar(1+spread*.15);f.position.y+=Math.sin(time*.2+seed)*.16;f.rotation.y=time*.04+seed;});
  this.debrisData.forEach((d,i)=>{this.dummy.position.copy(d.p).multiplyScalar(1+spread*.12);this.dummy.position.y+=Math.sin(time*d.speed+d.seed)*.18;this.dummy.rotation.set(d.rot+time*d.speed,d.rot+time*.03,d.seed);this.dummy.scale.set(d.scale,d.scale*(1.4+Math.sin(d.seed)*.5),d.scale);this.dummy.updateMatrix();this.debris.setMatrixAt(i,this.dummy.matrix);});this.debris.instanceMatrix.needsUpdate=true;
  this.relics.forEach(({group},i)=>{group.position.copy(group.userData.base);group.position.y+=Math.sin(time*.22+i*2)*.14;group.rotation.y=time*.16+i;group.rotation.z=Math.sin(time*.15+i)*.1;});
  this.waveClock+=delta;if(this.waveClock<2.4){this.wave.visible=true;this.wave.scale.setScalar(1.5+this.waveClock*5.5);this.wave.material.opacity=(1-this.waveClock/2.4)*.65;this.wave.quaternion.copy(this.camera.quaternion);}else this.wave.visible=false;
  this.coreLight.intensity=22+burst*28;this.bloom.strength=.45+burst*.4;this.world.scale.setScalar(1-burst*.16);
  if(this.cameraTween){this.cameraTween.progress=Math.min(1,this.cameraTween.progress+delta*.85);const p=this.cameraTween.progress,e=p*p*(3-2*p);this.camera.position.lerpVectors(this.cameraTween.from,this.cameraTween.to,e);if(p===1)this.cameraTween=null;}
  this.controls.update();this.finish.uniforms.uTime.value=time;this.finish.uniforms.uPulse.value=pulse;this.composer.render();
 }
 lowerQuality(){if(this.lowQuality)return;this.lowQuality=true;this.renderer.setPixelRatio(1);this.composer.setPixelRatio(1);this.uniforms.forEach(u=>{u.uPixelRatio.value=1;});}
 snapshot(){return{ready:this.ready,frames:this.frames,time:this.time,age:this.age,rebirthActive:this.rebirthActive,camera:this.camera.position.toArray(),renderer:this.renderer.getContext().getParameter(this.renderer.getContext().RENDERER),drawCalls:this.renderer.info.render.calls,quality:this.lowQuality?'adaptive':'high',webgl:2};}
 dispose(){this.disposed=true;window.removeEventListener('resize',this.resize);this.controls.dispose();const geometries=new Set(),materials=new Set(),textures=new Set();this.scene.traverse(o=>{if(o.geometry)geometries.add(o.geometry);const ms=Array.isArray(o.material)?o.material:[o.material];ms.filter(Boolean).forEach(m=>{materials.add(m);Object.values(m).forEach(v=>{if(v?.isTexture)textures.add(v);});});});geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());textures.forEach(t=>t.dispose());this.environment.dispose();this.composer.passes.forEach(pass=>pass.dispose?.());this.composer.dispose();this.renderer.dispose();}
}
