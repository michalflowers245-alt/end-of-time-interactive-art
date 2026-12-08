import { Universe } from './universe.js';
import { Soundscape } from './audio.js';

const $=id=>document.getElementById(id);
const prefersReduced=matchMedia('(prefers-reduced-motion: reduce)');
const state={ready:false,time:34,age:.38,rate:1,paused:prefersReduced.matches,mode:'home',discovered:new Set(),pulseCount:0,uiVisible:true};
const sound=new Soundscape();
let playbackRevision=0;
let universe,last=performance.now(),frame=0,toastTimer,returnFocus=null,rebirth=null,hidden=false;
const stories=[
 {title:'最后的钟摆',subtitle:'THE LAST PENDULUM',quote:'它停下的那一刻，\n宇宙终于拥有了永恒。',text:'没有人知道这座星仪为谁计时。文明消失以后，它仍绕着一颗死去的恒星转动。你触碰到的不是过去，而是过去留在此刻的重量。',note:'碎片 01 · 时间的重量'},
 {title:'无声的档案',subtitle:'THE SILENT ARCHIVE',quote:'所有消失的事物，\n都曾照亮过什么。',text:'这枚金属碎片储存不了名字，也储存不了声音。但它的表面留下了一道朝向光的划痕。也许记忆不是保存一切，而是不让一切从未发生。',note:'碎片 02 · 记忆的形状'},
 {title:'第一束光',subtitle:'THE FIRST LIGHT',quote:'如果终点足够寂静，\n你会听见起点。',text:'这是最后一颗恒星留下的余烬，也可能是下一片宇宙的种子。时间没有回答你。它只是把一次重新开始的机会，放进了你的手里。',note:'碎片 03 · 新生的可能'}
];

function toast(text){clearTimeout(toastTimer);$('toast').textContent=text;$('toast').classList.add('visible');toastTimer=setTimeout(()=>$('toast').classList.remove('visible'),3400);}
function fail(message){state.ready=false;sound.suspend();$('loading').hidden=true;$('interface').hidden=true;$('fallback').hidden=false;$('fallback-reason').textContent=message||'当前浏览器无法启动 WebGL 2。请使用开启硬件加速的新版 Chrome、Safari 或 Edge。';}
function showDialog(id){returnFocus=document.activeElement;$(id).showModal();$(id).querySelector('.dialog-close').focus();}
function closeDialogs(){document.querySelectorAll('dialog[open]').forEach(d=>d.close());}
function updatePlayback(){
 $('pause').setAttribute('aria-pressed',String(state.paused));$('pause').setAttribute('aria-label',state.paused?'继续时间':'暂停时间');$('pause').title=state.paused?'继续时间 · 空格':'暂停时间 · 空格';$('reverse').setAttribute('aria-pressed',String(state.rate<0));$('reverse').setAttribute('aria-label',state.rate<0?'恢复时间正向流动':'倒流时间');$('rate').textContent=state.paused?'0.0 ×':`${state.rate<0?'−':''}1.0 ×`;sound.setTimeRate(state.paused?0:state.rate);
}
function updateAge(){
 const value=state.age*100;const epoch=value<22?'诞生':value<72?'余晖':'尽头';$('epoch').value=value;$('epoch').style.setProperty('--progress',`${value}%`);$('epoch').setAttribute('aria-valuetext',`${epoch}，${Math.round(value)}%`);
 document.querySelectorAll('[data-epoch]').forEach(b=>b.classList.toggle('active',Number(b.dataset.epoch)===(value<22?8:value<72?38:92)));
 $('epoch-caption').textContent=value<22?'所有尚未发生的事，都在这一束光里。':value<72?'万物归于寂静，只有光还记得来路。':'此刻之后，再无时刻。此刻之中，仍有永恒。';
}
function setAge(value){if(rebirth)return;state.age=Math.max(0,Math.min(1,value));state.time=state.age*90;updateAge();}
function explore(){state.mode='explore';$('intro').inert=true;$('interface').classList.add('exploring');$('explore-toolbar').hidden=false;universe.setExploring(true,prefersReduced.matches);$('universe').focus({preventScroll:true});toast('拖动环绕星仪，点击编号收集记忆碎片');}
function home(){state.mode='home';$('intro').inert=false;$('interface').classList.remove('exploring');$('explore-toolbar').hidden=true;universe.setExploring(false);universe.reset(prefersReduced.matches);}
function showStory(index){
 const story=stories[index];if(!story)return;const wasNew=!state.discovered.has(index);state.discovered.add(index);sound.chime(index);
 $('memory-count').textContent=`${String(state.discovered.size).padStart(2,'0')} / 03`;document.querySelector(`[data-relic="${index}"]`).classList.add('found');
 $('story-content').innerHTML=`<span class="eyebrow">${story.subtitle}</span><div class="story-number">0${index+1}</div><h2>${story.title}</h2><p class="story-quote">${story.quote.replace('\n','<br>')}</p><p>${story.text}</p><p class="colophon mono">${story.note} · ${wasNew?'已拾取':'再次聆听'}<br>${state.discovered.size===3?'三枚记忆已汇合。你已找回这个宇宙的全部回声。':`已找回 ${state.discovered.size} / 3 枚记忆。`}</p><button class="story-next" id="continue-explore">${state.discovered.size===3?'让宇宙重生 ↗':'继续寻找 →'}</button>`;
 closeDialogs();showDialog('story-dialog');$('continue-explore').onclick=()=>{closeDialogs();if(state.discovered.size===3)startRebirth();else if(state.mode==='home')explore();};
}
function showMemories(){
 $('story-content').innerHTML=`<span class="eyebrow">TRACES OF A FORGOTTEN UNIVERSE</span><h2>宇宙留下的三封信</h2><p>点击星仪周围的编号，或从这里靠近一枚遗迹。每一次发现，都让终点多一分意义。</p><div class="memory-list">${stories.map((s,i)=>`<button data-find="${i}">${s.title}<span>${state.discovered.has(i)?'已拾取 ↗':'前往观测 →'}</span></button>`).join('')}</div><p class="colophon mono">${state.discovered.size} / 3 MEMORIES RECOVERED</p>`;showDialog('story-dialog');
 document.querySelectorAll('[data-find]').forEach(b=>b.onclick=()=>{const i=Number(b.dataset.find);if(state.discovered.has(i)){closeDialogs();showStory(i);}else{closeDialogs();if(state.mode==='home')explore();universe.focusRelic(i,prefersReduced.matches);toast(`寻找编号 0${i+1} · ${stories[i].title}`);}});
}
function startRebirth(){
 if(rebirth)return;closeDialogs();sound.pulse();universe.rebirth();state.paused=false;state.rate=1;updatePlayback();rebirth={elapsed:0,revision:playbackRevision,from:state.age,duration:prefersReduced.matches?400:3700};$('rebirth').disabled=true;$('epoch').disabled=true;
 if(prefersReduced.matches){universe.burstProgress=-1;universe.pulseValue=0;universe.waveClock=10;}
 toast('把最后一束光，还给最初的宇宙。');
}
function toggleUI(){state.uiVisible=!state.uiVisible;$('interface').classList.toggle('is-hidden',!state.uiVisible);$('interface').inert=!state.uiVisible;$('show-ui').hidden=state.uiVisible;if(!state.uiVisible)$('show-ui').focus();else $('universe').focus();}

try{
 universe=new Universe($('universe'),{onPulse:()=>{state.pulseCount++;sound.chime(2);toast('你唤起了一道引力回声。');},onRelic:showStory,onError:fail});state.ready=true;
 $('loading').classList.add('done');setTimeout(()=>$('loading').hidden=true,700);
 $('explore').onclick=explore;$('return-home').onclick=home;$('home').onclick=e=>{e.preventDefault();home();};
 $('pause').onclick=()=>{playbackRevision++;state.paused=!state.paused;updatePlayback();};
 $('reverse').onclick=()=>{playbackRevision++;state.rate=-state.rate;state.paused=false;updatePlayback();toast(state.rate<0?'时间正在倒流。':'时间重新向前。');};
 $('epoch').addEventListener('input',e=>setAge(Number(e.target.value)/100));document.querySelectorAll('[data-epoch]').forEach(b=>b.onclick=()=>setAge(Number(b.dataset.epoch)/100));
 $('reset').onclick=()=>{universe.reset(prefersReduced.matches);toast('已回到初始观测视角。');};$('rebirth').onclick=startRebirth;
 $('about').onclick=()=>showDialog('about-dialog');$('memories').onclick=showMemories;
 document.querySelectorAll('[data-relic]').forEach(b=>b.onclick=()=>showStory(Number(b.dataset.relic)));
 $('sound').onclick=async()=>{try{const enabled=await sound.toggle();$('sound').setAttribute('aria-pressed',String(enabled));$('sound').setAttribute('aria-label',enabled?'关闭声音':'开启声音');$('sound').title=enabled?'关闭环境声音':'开启环境声音';toast(enabled?'声音已开启 · 建议佩戴耳机':'声音已关闭');}catch{toast('浏览器尚未允许声音，请再次点击。');}};
 if(!document.fullscreenEnabled)$('fullscreen').hidden=true;
 $('fullscreen').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch{toast('当前窗口不支持全屏，可使用浏览器全屏功能。');}};
 document.addEventListener('fullscreenchange',()=>$('fullscreen').setAttribute('aria-label',document.fullscreenElement?'退出全屏':'进入全屏'));
 $('show-ui').onclick=toggleUI;
 document.querySelectorAll('dialog').forEach(dialog=>{dialog.querySelector('.dialog-close').onclick=()=>dialog.close();dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();}});dialog.addEventListener('close',()=>{if(returnFocus?.isConnected)returnFocus.focus({preventScroll:true});});});
 document.addEventListener('keydown',e=>{if(e.ctrlKey||e.metaKey||e.altKey||e.repeat)return;if(document.querySelector('dialog[open]'))return;if(/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)||e.target.isContentEditable)return;
  if(e.code==='Space'){if(e.target.closest('button,a'))return;e.preventDefault();playbackRevision++;state.paused=!state.paused;updatePlayback();}
  if(e.key.toLowerCase()==='r'){universe.reset(prefersReduced.matches);}
  if(e.key.toLowerCase()==='h'){e.preventDefault();toggleUI();}
  if(e.key==='Escape'&&!state.uiVisible)toggleUI();
  if(e.target===$('universe')&&['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();const p=universe.camera.position;const theta=Math.atan2(p.x,p.z)+(e.key==='ArrowLeft'?-.08:e.key==='ArrowRight'?.08:0);const r=Math.hypot(p.x,p.z);p.x=Math.sin(theta)*r;p.z=Math.cos(theta)*r;p.y=Math.max(-12,Math.min(12,p.y+(e.key==='ArrowUp'?.4:e.key==='ArrowDown'?-.4:0)));universe.cameraTween=null;}
 });
 prefersReduced.addEventListener('change',e=>{if(e.matches){state.paused=true;updatePlayback();}});
 document.addEventListener('visibilitychange',()=>{hidden=document.hidden;last=performance.now();if(hidden)sound.suspend();else if(state.ready)sound.resume();});
 updatePlayback();updateAge();
 let slow=0,measured=0;
 function animate(now){frame=requestAnimationFrame(animate);if(hidden||!state.ready)return;const rawDelta=(now-last)/1000;const delta=Math.min(rawDelta,.05);last=now;
  if(!state.paused&&!rebirth){state.time+=delta*state.rate;state.age=Math.max(0,Math.min(1,state.age+delta*.00032*state.rate));}
  if(rebirth){if(!state.paused)rebirth.elapsed=Math.max(0,Math.min(rebirth.duration,rebirth.elapsed+delta*1000*state.rate));const progress=rebirth.elapsed/rebirth.duration;const eased=progress*progress*(3-2*progress);state.age=rebirth.from+(.08-rebirth.from)*eased;state.time=state.age*90;universe.burstProgress=prefersReduced.matches?-1:progress;if(progress===1||(progress===0&&state.rate<0)){if(prefersReduced.matches&&rebirth.revision===playbackRevision)state.paused=true;rebirth=null;universe.burstProgress=-1;$('rebirth').disabled=false;$('epoch').disabled=false;updatePlayback();toast(progress===0?'你让重生退回了它开始的地方。':state.discovered.size===3?'记忆没有消失。它们成为了新宇宙的第一道光。':'新的宇宙，仍在等待你的三个发现。');}}
  universe.render(state.time,state.age,delta,now);
  if(universe.frames%4===0){updateAge();const mobile=innerWidth<801;universe.projectRelics().forEach(({index,x,y,visible})=>{const marker=document.querySelector(`[data-relic="${index}"]`);const notIntro=state.mode==='explore'||(mobile?y>300:x>innerWidth*.43);const safe=y>115&&y<innerHeight-210;marker.classList.toggle('visible',visible&&notIntro&&safe);marker.style.left=`${x}px`;marker.style.top=`${y}px`;marker.tabIndex=visible&&notIntro&&safe?0:-1;});}
  if(universe.frames>120&&measured<180&&rawDelta<.5){if(rawDelta>.034)slow++;measured++;if(measured===180&&slow>120){universe.lowerQuality();$('render-status').innerHTML='<i></i> ADAPTIVE RENDER';}}
 }
 frame=requestAnimationFrame(animate);
 window.__END_OF_TIME__=Object.freeze({snapshot:()=>({...universe.snapshot(),ready:state.ready,time:state.time,age:state.age,rate:state.rate,paused:state.paused,mode:state.mode,discovered:[...state.discovered],pulseCount:state.pulseCount,sound:sound.enabled,rebirthActive:!!rebirth,reducedMotion:prefersReduced.matches})});
 window.addEventListener('pagehide',e=>{sound.suspend();if(!e.persisted){cancelAnimationFrame(frame);universe.dispose();sound.dispose();}});
 window.addEventListener('pageshow',()=>{last=performance.now();if(state.ready)sound.resume();});
}catch(error){console.error('Unable to start the observatory:',error);fail();}
