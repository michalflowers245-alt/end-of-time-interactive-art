const { chromium } = await import('playwright');
import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';

// Real browser checks. Run against a running local preview, never a mock renderer.
const root = path.resolve(import.meta.dirname, '..');
const output = path.join(root, 'tests', 'results');
const url = process.env.QA_URL || 'http://127.0.0.1:5178/';
await fs.mkdir(output, { recursive: true });
const macChrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const executablePath = process.env.CHROME_PATH || (await fs.access(macChrome).then(()=>true).catch(()=>false) ? macChrome : undefined);
const browser = await chromium.launch({ executablePath, headless: true });
const report = {
  generatedAt: new Date().toISOString(),
  url, browser: browser.version(),
  conditions: { headless: true, device: 'Actual renderer recorded by the live WebGL probe below', mobile: 'Chrome viewport and touch emulation, not a physical phone' },
  checks: [], screenshots: [], unverified: ['Physical mobile devices', 'Subjective sound listening', 'Non-Chromium browsers'],
};
async function check(name, body) {
  const start = Date.now();
  try { const evidence = await body(); report.checks.push({ name, status: 'passed', durationMs: Date.now()-start, evidence }); console.log('PASS', name); }
  catch (error) { report.checks.push({ name, status: 'failed', durationMs: Date.now()-start, error: error.stack }); console.error('FAIL', name, error.message); }
}
async function screenshot(page, file) { await page.screenshot({path:path.join(output,file), fullPage:false}); report.screenshots.push(file); }
async function newPage(options={}) {
  const context=await browser.newContext({viewport:{width:1440,height:1000}, deviceScaleFactor:1,...options});
  const page=await context.newPage();
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text());});
  return {page,context,errors};
}
async function snapshot(page) { return page.evaluate(()=>window.__END_OF_TIME__.snapshot()); }
async function ready(page) {
  await page.goto(url,{waitUntil:'networkidle'});
  await page.waitForFunction(()=>window.__END_OF_TIME__?.snapshot().ready, null, {timeout:30000});
  await page.waitForTimeout(900);
}
async function layout(page) {
  return page.evaluate(()=>({
    viewport:{width:innerWidth,height:innerHeight},
    overflow:Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)>innerWidth+1,
    canvas:document.querySelector('#universe canvas')?.getBoundingClientRect().toJSON(),
    loading:getComputedStyle(document.querySelector('#loading')).opacity,
    fallback:!document.querySelector('#fallback').hidden,
    controls:['pause','reverse','epoch','reset','rebirth','memories','sound'].map(id=>{
      const el=document.getElementById(id),r=el.getBoundingClientRect();
      return {id,x:r.x,y:r.y,width:r.width,height:r.height,inBounds:r.left>=-1&&r.top>=-1&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1};
    })
  }));
}

try {
  await check('WebGL2 hardware capability', async()=>{
    const {page,context}=await newPage();
    const value=await page.evaluate(()=>{const gl=document.createElement('canvas').getContext('webgl2');if(!gl)return {webgl2:false};const ext=gl.getExtension('WEBGL_debug_renderer_info');return {webgl2:true,renderer:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER)};});
    assert.equal(value.webgl2,true); await context.close(); return value;
  });

  await check('First render: genuine WebGL, stable canvas, no errors', async()=>{
    const {page,context,errors}=await newPage(); await ready(page);
    const before=await snapshot(page); await page.waitForTimeout(350); const after=await snapshot(page);
    assert.ok(after.frames>before.frames); assert.ok(after.time!==before.time);
    const box=await layout(page); assert.equal(box.fallback,false);assert.equal(box.overflow,false);
    assert.ok(box.canvas.width>=1400&&box.canvas.height>=980);
    await screenshot(page,'desktop-artwork.png'); assert.deepEqual(errors,[]);
    await context.close(); return {before,after,layout:box};
  });
  await check('Desktop time controls, native keys, orbit, zoom and reset', async()=>{
    const {page,context,errors}=await newPage(); await ready(page);
    await page.locator('#pause').click(); let paused=await snapshot(page); assert.equal(paused.paused,true);
    await page.waitForTimeout(300);assert.ok(Math.abs((await snapshot(page)).time-paused.time)<0.0001);
    await page.locator('#pause').click(); await page.locator('#reverse').click();
    const reverse=await snapshot(page);await page.waitForTimeout(350);const reversed=await snapshot(page);
    assert.ok(reverse.rate<0);assert.ok(reversed.time<reverse.time);
    await page.locator('#reverse').click();
    await page.locator('[data-epoch="92"]').click();
    assert.ok(Math.abs(Number(await page.locator('#epoch').inputValue())-92)<1);
    await page.locator('#epoch').focus();await page.locator('#epoch').press('Home');await page.locator('#epoch').press('ArrowRight');
    assert.ok(Number(await page.locator('#epoch').inputValue())<2);
    const focusedPause=(await snapshot(page)).paused;await page.locator('#epoch').press('Space');assert.equal((await snapshot(page)).paused,focusedPause);
    await page.locator('#universe').focus();await page.keyboard.press('Space');assert.equal((await snapshot(page)).paused,!focusedPause);
    await page.locator('#explore').click();await page.waitForTimeout(1200);assert.equal((await snapshot(page)).mode,'explore');
    assert.equal(await page.locator('#intro').evaluate(el=>el.inert),true);
    for(let i=0;i<16;i++){await page.keyboard.press('Tab');assert.equal(await page.evaluate(()=>document.querySelector('#intro').contains(document.activeElement)),false);}
    const cameraBefore=(await snapshot(page)).camera;
    await page.mouse.move(880,430);await page.mouse.down();await page.mouse.move(1100,510,{steps:20});await page.mouse.up();await page.waitForTimeout(500);
    const cameraAfter=(await snapshot(page)).camera;assert.notDeepEqual(cameraBefore,cameraAfter);
    await page.mouse.wheel(0,-350);await page.waitForTimeout(500);const zoomed=(await snapshot(page)).camera;assert.notDeepEqual(zoomed,cameraAfter);
    await screenshot(page,'desktop-exploring.png');
    await page.locator('#return-home').click();await page.waitForTimeout(1200);assert.equal((await snapshot(page)).mode,'home');assert.equal(await page.locator('#intro').evaluate(el=>el.inert),false);
    await page.locator('#reset').click();await page.waitForTimeout(1200);
    await page.locator('#universe').focus();await page.keyboard.press('h');await page.waitForTimeout(450);assert.equal(await page.locator('#show-ui').isVisible(),true);
    await page.locator('#show-ui').click();assert.equal(await page.locator('#show-ui').isVisible(),false);
    assert.deepEqual(errors,[]);await context.close();return {paused,reverse,reversed,cameraBefore,cameraAfter,zoomed};
  });
  await check('Keyboard modal focus and memory archive', async()=>{
    const {page,context,errors}=await newPage();await ready(page);
    await page.locator('#about').click();assert.equal(await page.locator('#about-dialog').evaluate(el=>el.open),true);
    for(let i=0;i<8;i++)await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(()=>document.querySelector('#about-dialog').contains(document.activeElement)),true);
    await page.keyboard.press('Escape');assert.equal(await page.locator('#about-dialog').evaluate(el=>el.open),false);
    assert.equal(await page.evaluate(()=>document.activeElement.id),'about');
    await page.locator('#memories').click();assert.equal(await page.locator('#story-dialog').evaluate(el=>el.open),true);
    await screenshot(page,'memory-archive.png');
    await page.keyboard.press('Escape');
    assert.deepEqual(errors,[]);await context.close();return {aboutFocusRestored:true,memoryArchiveOpened:true};
  });
  await check('Star-core raycast, drag discrimination and rebirth', async()=>{
    const {page,context,errors}=await newPage();await ready(page);
    await page.locator('#pause').click();
    const first=await snapshot(page);await page.mouse.click(930,500);await page.waitForTimeout(150);
    const pulsed=await snapshot(page);assert.equal(pulsed.pulseCount,first.pulseCount+1);
    await page.mouse.move(930,500);await page.mouse.down();await page.mouse.move(1050,470,{steps:12});await page.mouse.up();
    assert.equal((await snapshot(page)).pulseCount,pulsed.pulseCount);
    await page.locator('[data-epoch="92"]').click();const oldAge=(await snapshot(page)).age;
    await page.locator('#rebirth').click();assert.equal((await snapshot(page)).rebirthActive,true);
    assert.equal(await page.locator('#rebirth').isDisabled(),true);assert.equal(await page.locator('#epoch').isDisabled(),true);
    await page.waitForTimeout(700);const during=await snapshot(page);assert.ok(during.age<oldAge);
    await page.locator('#pause').click();const frozen=await snapshot(page);assert.equal(frozen.paused,true);await page.waitForTimeout(350);assert.equal((await snapshot(page)).age,frozen.age);
    await page.locator('#reverse').click();await page.waitForTimeout(350);const reversingRebirth=await snapshot(page);assert.ok(reversingRebirth.age>frozen.age);
    await page.locator('#reverse').click();
    await screenshot(page,'rebirth.png');
    await page.waitForFunction(()=>!window.__END_OF_TIME__.snapshot().rebirthActive,null,{timeout:7000});
    const after=await snapshot(page);assert.ok(after.age<.12);assert.equal(after.rate,1);
    assert.equal(await page.locator('#rebirth').isEnabled(),true);assert.equal(await page.locator('#epoch').isEnabled(),true);
    assert.deepEqual(errors,[]);await context.close();return {firstPulseCount:first.pulseCount,pulsed:pulsed.pulseCount,during,frozen,reversingRebirth,after};
  });
  await check('Discover all three relics through focus and actual marker clicks', async()=>{
    const {page,context,errors}=await newPage();await ready(page);await page.locator('#pause').click();
    const steps=[];
    for(let i=0;i<3;i++){
      await page.locator('#memories').click();await page.locator(`[data-find="${i}"]`).click();
      await page.waitForTimeout(1500);
      const marker=page.locator(`[data-relic="${i}"]`);
      await marker.waitFor({state:'visible'});assert.equal(await marker.evaluate(el=>el.classList.contains('visible')),true);
      await marker.click();assert.equal(await page.locator('#story-dialog').evaluate(el=>el.open),true);
      const state=await snapshot(page);assert.ok(state.discovered.includes(i));assert.equal(state.discovered.length,i+1);steps.push(state.discovered);
      if(i===2)await screenshot(page,'all-memories-recovered.png');
      await page.keyboard.press('Escape');
    }
    assert.equal((await page.locator('#memory-count').innerText()).trim(),'03 / 03');
    assert.deepEqual(errors,[]);await context.close();return {discoverySteps:steps,allThree:true};
  });
  await check('Audio opt-in and repeated toggle', async()=>{
    const {page,context,errors}=await newPage();await ready(page);assert.equal((await snapshot(page)).sound,false);
    await page.locator('#sound').click();await page.waitForFunction(()=>window.__END_OF_TIME__.snapshot().sound);
    assert.equal(await page.locator('#sound').getAttribute('aria-pressed'),'true');
    await page.locator('#sound').click();await page.waitForFunction(()=>!window.__END_OF_TIME__.snapshot().sound);
    assert.equal(await page.locator('#sound').getAttribute('aria-pressed'),'false');
    assert.deepEqual(errors,[]);await context.close();return {defaultSilent:true,userActivated:true,offRestored:true,subjectiveListening:'not verified'};
  });
  await check('Reduced motion pauses time and preserves manual exploration', async()=>{
    const {page,context,errors}=await newPage({reducedMotion:'reduce'});await ready(page);
    const before=await snapshot(page);assert.equal(before.reducedMotion,true);assert.equal(before.paused,true);
    await page.waitForTimeout(350);assert.equal((await snapshot(page)).time,before.time);
    await page.locator('#explore').click();const immediate=(await snapshot(page)).camera;await page.waitForTimeout(300);assert.deepEqual((await snapshot(page)).camera,immediate);
    await page.locator('#pause').click();await page.waitForTimeout(250);assert.ok((await snapshot(page)).time>before.time);
    await page.locator('#rebirth').click();await page.waitForFunction(()=>!window.__END_OF_TIME__.snapshot().rebirthActive,null,{timeout:1500});
    const after=await snapshot(page);assert.equal(after.paused,true);assert.ok(after.age<.12);
    assert.deepEqual(errors,[]);await context.close();return {before,after};
  });
  await check('Responsive viewport and portrait/landscape composition', async()=>{
    const {page,context,errors}=await newPage({hasTouch:true,isMobile:true,viewport:{width:390,height:844}});await ready(page);
    const results=[];
    for(const [width,height] of [[390,844],[320,740],[768,1024],[844,390],[1366,768],[1920,1080]]){
      await page.setViewportSize({width,height});await page.waitForTimeout(400);const result=await layout(page);
      assert.equal(result.overflow,false);assert.equal(result.fallback,false);
      assert.ok(result.controls.every(x=>x.inBounds));results.push(result);
      if(width===390)await screenshot(page,'mobile-artwork.png');
      if(width===844)await screenshot(page,'landscape-artwork.png');
    }
    assert.deepEqual(errors,[]);await context.close();return results;
  });
  await check('Touch orbit and pinch on mobile', async()=>{
    const {page,context,errors}=await newPage({hasTouch:true,isMobile:true,viewport:{width:390,height:844}});await ready(page);
    await page.locator('#explore').tap();await page.waitForTimeout(1500);
    const before=await snapshot(page);const session=await context.newCDPSession(page);
    await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:170,y:420,id:0}]});
    for(let i=1;i<=12;i++)await session.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:170+i*8,y:420+i*2,id:0}]});
    await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await page.waitForTimeout(500);
    const orbited=await snapshot(page);assert.notDeepEqual(orbited.camera,before.camera);
    await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:150,y:440,id:0},{x:250,y:440,id:1}]});
    for(let i=1;i<=8;i++)await session.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:150-i*6,y:440,id:0},{x:250+i*6,y:440,id:1}]});
    await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await page.waitForTimeout(500);
    const zoomed=await snapshot(page);assert.notDeepEqual(zoomed.camera,orbited.camera);assert.equal(zoomed.pulseCount,before.pulseCount);
    assert.deepEqual(errors,[]);await context.close();return {before:before.camera,orbited:orbited.camera,zoomed:zoomed.camera,device:'Chrome touch emulation'};
  });
  await check('WebGL context loss is recoverable', async()=>{
    const {page,context}=await newPage();await ready(page);
    const supported=await page.evaluate(()=>{const gl=document.querySelector('#universe canvas').getContext('webgl2');const ext=gl.getExtension('WEBGL_lose_context');if(!ext)return false;ext.loseContext();return true;});
    assert.equal(supported,true);await page.locator('#fallback').waitFor({state:'visible'});assert.equal((await snapshot(page)).ready,false);
    await page.locator('#fallback button').click();await page.waitForFunction(()=>window.__END_OF_TIME__?.snapshot().ready);assert.equal(await page.locator('#fallback').isVisible(),false);
    await context.close();return {contextLost:true,fallbackDisplayed:true,reloadRecovered:true};
  });
  await check('Hardware frame pacing sample', async()=>{
    const samples=[];
    for(const viewport of [{width:1440,height:1000},{width:390,height:844}]){
      const {page,context}=await newPage({viewport});await ready(page);
      const timing=await page.evaluate(()=>new Promise(resolve=>{const values=[];let last,started;const sample=t=>{if(started===undefined)started=t;if(last)values.push(t-last);last=t;if(t-started>=10000){values.sort((a,b)=>a-b);resolve({frames:values.length,medianFrameMs:values[Math.floor(values.length/2)],p95FrameMs:values[Math.floor(values.length*.95)],averageFrameMs:values.reduce((a,b)=>a+b,0)/values.length});}else requestAnimationFrame(sample);};requestAnimationFrame(sample);}));
      samples.push({viewport,...timing,averageFPS:1000/timing.averageFrameMs,rendererState:await snapshot(page)});await context.close();
    }
    return {samples,note:'Local hardware rendering, no network or CPU throttling; not a real-user performance claim.'};
  });
  await check('WebGL unavailable: honest usable fallback', async()=>{
    const {page,context}=await newPage();
    await page.addInitScript(()=>{const original=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,...args){if(/webgl/i.test(type))return null;return original.call(this,type,...args);};});
    await page.goto(url,{waitUntil:'networkidle'});await page.locator('#fallback').waitFor({state:'visible'});
    assert.ok((await page.locator('#fallback').innerText()).length>20);
    assert.equal(await page.locator('#fallback button').isVisible(),true);
    await screenshot(page,'webgl-fallback.png');await context.close();return {fallback:true,retryVisible:true};
  });
  await check('JavaScript disabled: instructions remain visible', async()=>{
    const {page,context}=await newPage({javaScriptEnabled:false});await page.goto(url,{waitUntil:'networkidle'});
    assert.equal(await page.locator('.no-script').isVisible(),true);
    await context.close();return {noScriptMessage: true};
  });
} finally {
  report.status=report.checks.every(x=>x.status==='passed')?'passed':'failed';
  await browser.close();
  await fs.writeFile(path.join(output,'report.json'), JSON.stringify(report,null,2));
}
if(report.status==='failed') process.exitCode=1;
