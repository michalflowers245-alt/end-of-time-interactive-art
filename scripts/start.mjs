import { spawn, execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
function open(url){const command=process.platform==='darwin'?'open':process.platform==='win32'?'cmd':'xdg-open';const args=process.platform==='win32'?['/c','start','',url]:[url];execFile(command,args,()=>{});}
async function isArtwork(port){try{const response=await fetch(`http://127.0.0.1:${port}/`,{signal:AbortSignal.timeout(700)});return response.ok&&(await response.text()).includes('THE END OF TIME');}catch{return false;}}
function free(port){return new Promise(resolve=>{const server=createServer();server.once('error',()=>resolve(false));server.listen(port,'127.0.0.1',()=>server.close(()=>resolve(true)));});}
async function install(){if(existsSync(path.join(root,'node_modules/vite/bin/vite.js')))return;console.log('首次启动，正在安装锁定版本的依赖…');await new Promise((resolve,reject)=>{const child=spawn(process.platform==='win32'?'npm.cmd':'npm',['ci','--no-audit','--no-fund'],{cwd:root,stdio:'inherit'});child.once('exit',code=>code===0?resolve():reject(new Error('依赖安装失败，请检查网络与 Node.js 版本。')));child.once('error',reject);});}
let port=5178;
for(;port<5200;port++){if(await isArtwork(port)){const url=`http://127.0.0.1:${port}/`;console.log(`作品已经运行：${url}`);open(url);process.exit(0);}if(await free(port))break;}
if(port===5200)throw new Error('5178—5199 端口暂不可用。请释放一个端口后重试。');
await install();
const preview=existsSync(path.join(root,'dist/index.html'));
const args=[path.join(root,'node_modules/vite/bin/vite.js'),...(preview?['preview']:[]),'--host','127.0.0.1','--port',String(port),'--strictPort'];
const child=spawn(process.execPath,args,{cwd:root,stdio:'inherit'});const url=`http://127.0.0.1:${port}/`;
const timer=setInterval(async()=>{if(await isArtwork(port)){clearInterval(timer);console.log(`\n《时间的尽头》 ${url}\n保留此窗口即可持续游玩。按 Ctrl+C 停止。\n`);open(url);}},500);
child.on('exit',code=>{clearInterval(timer);process.exit(code||0);});
process.on('SIGINT',()=>{child.kill('SIGINT');});process.on('SIGTERM',()=>child.kill('SIGTERM'));
