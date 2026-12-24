const fs = require('node:fs'), cp = require('node:child_process'), http = require('node:http'), path = require('node:path'), os = require('node:os');
const port = 53991;
const base = 'http://127.0.0.1:' + port;
const mime = {html:'text/html', css:'text/css', js:'application/javascript', json:'application/json', wasm:'application/wasm', svg:'image/svg+xml'};
if (!process.argv[2]) throw Error('Usage: node tests/onboarding-mobile.browser.cjs <isolated mock fixture>');
process.chdir(path.resolve(process.argv[2]));
if (JSON.parse(fs.readFileSync('wwwroot/appsettings.json','utf8').replace(/^\uFEFF/, '')).OnboardingApi?.BaseUrl !== base + '/mock') throw Error('Refusing to run against a non-mock API.');
let queryCount = 0;
const server = http.createServer((req,res) => {
  const url = new URL(req.url,base), p = url.pathname;
  if (p.startsWith('/mock/')) {
    if (p.endsWith('/query/stream')) {
      queryCount++;
      res.writeHead(200,{'Content-Type':'text/event-stream'});
      const answer = ('Mock answer '+queryCount+': This is a detailed compliance answer, with a long unbroken identifier '+ 'POLICY_IDENTIFIER_'.repeat(8)+' and several paragraphs.\n\n').repeat(9);
      res.write('event: token\ndata: '+JSON.stringify({text:answer})+'\n\n');
      setTimeout(() => res.end('event: done\ndata: {}\n\n'),300);
      return;
    }
    res.setHeader('Content-Type','application/json');
    return res.end(JSON.stringify({success:true,tenants:[{tenantId:'tenant_001',displayId:'Tenant_001',name:'Beacon Hill Endowment',partitionKey:'TENANT#001',vectorCollection:'tenant_001'},{tenantId:'tenant_002',displayId:'Tenant_002',name:'Fixture',partitionKey:'TENANT#002',vectorCollection:'tenant_002'}],documents:[], status:'completed'}));
  }
  if (p==='/onboarding') {
    res.setHeader('Content-Type','text/html');
    return res.end(fs.readFileSync('wwwroot/index.html','utf8').replace('<script src="_framework/blazor.webassembly.js">','<script>localStorage.setItem("onboarding-tutorial-seen","1");</script><script src="_framework/blazor.webassembly.js">'));
  }
  let file = p.startsWith('/_framework/') ? 'bin/Debug/net10.0/wwwroot'+p : p==='/blazor-portfolio-2026.styles.css' ? 'obj/Debug/net10.0/scopedcss/bundle/blazor-portfolio-2026.styles.css' : 'wwwroot'+p;
  if (!fs.existsSync(file)||!fs.statSync(file).isFile()) {res.writeHead(404);return res.end();}
  res.setHeader('Content-Type',mime[file.split('.').pop()]||'application/octet-stream');
  fs.createReadStream(file).pipe(res);
});
const delay=ms=>new Promise(r=>setTimeout(r,ms));
let chrome, ws;
(async()=>{
  await new Promise(r=>server.listen(port,'127.0.0.1',r));
  const profile=fs.mkdtempSync(path.join(os.tmpdir(),'mobile-console-test-'));
  chrome=cp.spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless','--disable-background-networking','--no-first-run','--disable-extensions','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{windowsHide:true,stdio:'ignore'});
  const dev=path.join(profile,'DevToolsActivePort');
  for(let i=0;i<100&&!fs.existsSync(dev);i++) await delay(100);
  const debugPort=fs.readFileSync(dev,'utf8').split(/\r?\n/)[0];
  const tab=(await(await fetch('http://127.0.0.1:'+debugPort+'/json/list')).json()).find(t=>t.type==='page');
  ws=new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j});
  let id=0,pending=new Map();
  ws.onmessage=e=>{let m=JSON.parse(e.data);if(m.method==='Runtime.exceptionThrown')console.log(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text);if(m.method==='Network.responseReceived'&&m.params.response.status>=400)console.log(m.params.response.status,m.params.response.url);if(m.method==='Runtime.consoleAPICalled'&&['error','warning'].includes(m.params.type))console.log(m.params.args.map(x=>x.value||x.description)); if(m.id&&pending.has(m.id)){let [r,j]=pending.get(m.id);pending.delete(m.id);m.error?j(m.error):r(m.result)}};
  const send=(method,params={})=>new Promise((r,j)=>{let n=++id;pending.set(n,[r,j]);ws.send(JSON.stringify({id:n,method,params}))});
  const evaluate=async expression=>{let r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.text+' '+r.exceptionDetails.exception?.description);return r.result.value;};
  const wait=async expression=>{for(let i=0;i<160;i++){if(await evaluate(expression))return;await delay(100)}console.log(await evaluate('document.body.innerText.slice(0,1000)'));throw Error('Timeout '+expression)};
  const check=async (expression,label)=>{if(!await evaluate(expression))throw Error(label);};
  const metrics=(width,height,mobile)=>send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile});
  async function screenshot(name){let r=await send('Page.captureScreenshot',{format:'png'});fs.writeFileSync(name,Buffer.from(r.data,'base64'));}
  await send('Page.enable');await send('Runtime.enable');
  await send('Network.enable');
  await send('Network.setBlockedURLs',{urls:['https://*','http://*mattopie.com*','http://*amazonaws.com*']});
  await metrics(390,744,true);
  await send('Page.navigate',{url:base+'/onboarding'});
  await wait("document.querySelector('.chat-input') && !document.querySelector('.chat-input').disabled");
  const fits="document.documentElement.scrollWidth<=innerWidth && document.querySelector('.chat-transcript').scrollWidth<=document.querySelector('.chat-transcript').clientWidth";
  const composer="(()=>{let e=document.querySelector('.chat-input'),r=e.getBoundingClientRect();return r.width>100&&r.top>=0&&r.bottom<=innerHeight&&document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===e})()";
  for (const [w,h] of [[390,744],[360,640],[320,600]]) {
    await metrics(w,h,true);await delay(100);
    await check(fits,'initial width '+w);
    await check(composer,'initial reachable composer '+w);
  }
  await metrics(390,744,true);
  async function ask(q,n){
    await evaluate("(()=>{let e=document.querySelector('.chat-input');e.value="+JSON.stringify(q)+";e.dispatchEvent(new Event('input',{bubbles:true}));})()");
    await wait("!document.querySelector('.chat-submit').disabled");
    await evaluate("document.querySelector('.chat-submit').click()");
    await wait("document.querySelectorAll('.chat-bubble--assistant').length==="+n+" && !document.querySelector('.chat-input').disabled");
    await check(fits,'answer fits '+n);await check(composer,'followup reachable '+n); await check("(()=>{let r=document.querySelector('.chat-transcript').getBoundingClientRect(),u=[...document.querySelectorAll('.chat-bubble--user')].at(-1).getBoundingClientRect();return u.bottom>r.top&&u.top<r.bottom})()",'latest question visible '+n);
  }
  await ask('Who is the compliance officer?',1); await ask('And what are their responsibilities?',2);
  await check("document.querySelector('.chat-transcript').scrollHeight>document.querySelector('.chat-transcript').clientHeight",'transcript scroll');
  await evaluate("document.querySelector('.chat-transcript').scrollTop=document.querySelector('.chat-transcript').scrollHeight");
  await screenshot('mobile-after-followup.png');
  await evaluate("document.querySelector('.mobile-panel-toggle').click()");
  await wait("getComputedStyle(document.querySelector('.dashboard-right')).display!=='none'");
  await check("getComputedStyle(document.querySelector('.panel-chat')).display==='none'",'diagnostic view');
  await screenshot('mobile-diagnostics.png');
  await evaluate("document.querySelector('.mobile-panel-toggle').click()");
  await wait(composer);
  await check("document.querySelectorAll('.chat-bubble--assistant').length===2",'chat retained');
  await evaluate("document.querySelector('.mobile-chat-tools button').click()");
  await wait("document.querySelector('.chat-history').offsetHeight>0");
  await check(composer,'history composer reachable');
  await evaluate("document.querySelector('.mobile-chat-tools button').click()");
  await evaluate("document.querySelector('.mobile-chat-tools button:last-child').click()");
  await wait("document.querySelector('.sample-queries').offsetHeight>0");
  await check(composer,'examples composer reachable');
  await evaluate("document.querySelector('.mobile-chat-tools button:last-child').click()");
  await evaluate("document.querySelector('.chat-input').focus()");
  await metrics(390,380,true);await delay(100);
  await check(composer,'short viewport composer reachable');
  await metrics(1280,840,false);await delay(100);
  await check("getComputedStyle(document.querySelector('.dashboard-right')).display!=='none' && getComputedStyle(document.querySelector('.panel-chat')).display!=='none' && document.querySelector('.chat-input').getBoundingClientRect().bottom<=innerHeight",'desktop retains chat and telemetry');
  await screenshot('desktop.png');
  console.log('PASS: 320/360/390px, two mock questions, long answer, accessible composer, diagnostic/history/examples, 380px keyboard-sized viewport, 1280px desktop; mock stream calls '+queryCount);
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>{if(ws)ws.close();if(chrome)chrome.kill();server.close();server.closeAllConnections()});
