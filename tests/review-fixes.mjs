import { chromium } from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
const root=path.resolve(new URL('..',import.meta.url).pathname);
const report={date:'2026-11-09',scope:'仅复核独立审查的五项问题，生产 dist 本地预览；不重复全矩阵',url:'http://127.0.0.1:5178/',checks:[],errors:[]};
const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
report.browser=browser.version();
const context=await browser.newContext({viewport:{width:1440,height:900}});
await context.addInitScript(()=>{const Real=window.AudioContext;window.AudioContext=class extends Real{constructor(...args){super(...args);window.__reviewAudio=this;}};});
const page=await context.newPage();page.on('pageerror',e=>report.errors.push(String(e)));
async function ready(){await page.goto(report.url);await page.waitForFunction(()=>window.__END_OF_TIME__?.snapshot().ready);await page.waitForTimeout(100);}
async function snapshot(){return page.evaluate(()=>__END_OF_TIME__.snapshot());}
async function check(id,fn){try{const evidence=await fn();report.checks.push({id,status:'通过',evidence});}catch(e){report.checks.push({id,status:'未通过',error:String(e)});}}
await check('隐藏介绍不接受键盘焦点',async()=>{
 await ready();await page.click('#explore');
 const immediate=await page.evaluate(()=>({inert:document.querySelector('#intro').inert,focus:document.activeElement.id}));
 assert.equal(immediate.inert,true);assert.equal(immediate.focus,'universe');
 await page.focus('#about');const sequence=[];
 for(let i=0;i<14;i++){await page.keyboard.press('Tab');sequence.push(await page.evaluate(()=>document.activeElement.id||document.activeElement.getAttribute('aria-label')));}
 assert(!sequence.includes('explore'));
 await page.click('#return-home');assert.equal(await page.locator('#intro').evaluate(e=>e.inert),false);
 return {immediate,tabSequence:sequence,homeRestoresIntro:true};
});
await check('重生尊重暂停与倒流',async()=>{
 await ready();await page.click('#rebirth');await page.waitForTimeout(350);await page.click('#pause');await page.waitForTimeout(100);
 const heldStart=await snapshot();await page.waitForTimeout(4100);const heldEnd=await snapshot();
 assert.equal(heldStart.paused,true);assert.equal(heldEnd.paused,true);assert.equal(heldEnd.rebirthActive,true);assert(Math.abs(heldStart.age-heldEnd.age)<1e-8);
 await page.click('#pause');await page.waitForFunction(()=>!__END_OF_TIME__.snapshot().rebirthActive,{},{timeout:8000});
 const completed=await snapshot();assert.equal(completed.paused,false);
 await page.click('#rebirth');await page.waitForTimeout(550);await page.click('#reverse');
 await page.waitForFunction(()=>!__END_OF_TIME__.snapshot().rebirthActive,{},{timeout:5000});
 const reversed=await snapshot();assert.equal(reversed.rate,-1);assert.equal(reversed.paused,false);
 return {heldStart,heldEnd,completed,reversed};
});
await check('减少动态探索立即定位',async()=>{
 await page.emulateMedia({reducedMotion:'reduce'});await ready();const before=await snapshot();
 const immediate=await page.evaluate(()=>{document.querySelector('#explore').click();return __END_OF_TIME__.snapshot();});await page.waitForTimeout(1350);const after=await snapshot();
 assert.equal(before.paused,true);assert.notDeepEqual(immediate.camera,before.camera);
 assert(immediate.camera.every((v,i)=>Math.abs(v-after.camera[i])<1e-8));
 await page.click('#rebirth');await page.waitForFunction(()=>!__END_OF_TIME__.snapshot().rebirthActive,{},{timeout:2500});const rebirthEnd=await snapshot();assert.equal(rebirthEnd.paused,true);
 await page.emulateMedia({reducedMotion:'no-preference'});
 return {before:before.camera,immediate:immediate.camera,after:after.camera,rebirthEndsPaused:true};
});
await check('图形故障暂停声音且不被恢复事件重开',async()=>{
 await ready();await page.click('#sound');await page.waitForFunction(()=>__reviewAudio.state==='running');
 await page.evaluate(()=>document.querySelector('canvas').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext());
 await page.waitForFunction(()=>__reviewAudio.state==='suspended'&&!document.querySelector('#fallback').hidden);
 await page.evaluate(()=>{window.dispatchEvent(new Event('pageshow'));document.dispatchEvent(new Event('visibilitychange'));});await page.waitForTimeout(250);
 const observed=await page.evaluate(()=>({audio:__reviewAudio.state,fallback:!document.querySelector('#fallback').hidden,ready:__END_OF_TIME__.snapshot().ready}));
 assert.equal(observed.audio,'suspended');assert.equal(observed.ready,false);return observed;
});
await check('后期 Pass 单独释放',async()=>{
 const source=await fs.readFile(path.join(root,'src/universe.js'),'utf8');
 const composer=await fs.readFile(path.join(root,'node_modules/three/examples/jsm/postprocessing/EffectComposer.js'),'utf8');
 assert(source.includes('this.composer.passes.forEach(pass=>pass.dispose?.());this.composer.dispose();'));
 return {method:'只读源码核对',sourceHash:crypto.createHash('sha256').update(source).digest('hex'),actual:'scene资源后先逐项pass.dispose，再composer.dispose与renderer.dispose',limit:'未使用GPU显存遥测；不声称已测得显存归零',composerOwnDispose:composer.slice(composer.lastIndexOf('\tdispose() {'),composer.lastIndexOf('\tdispose() {')+180)};
});
await browser.close();report.passed=report.checks.every(c=>c.status==='通过')&&report.errors.length===0;
await fs.mkdir(path.join(root,'tests/results'),{recursive:true});await fs.writeFile(path.join(root,'tests/results/review-fixes.json'),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({passed:report.passed,checks:report.checks.map(({id,status,error})=>({id,status,error})),errors:report.errors},null,2));if(!report.passed)process.exitCode=1;
