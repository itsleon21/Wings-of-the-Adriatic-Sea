const {app, BrowserWindow, net, protocol} = require('electron');
const {createReadStream} = require('node:fs');
const {stat} = require('node:fs/promises');
const {resolve, sep} = require('node:path');
const {Readable} = require('node:stream');
const {pathToFileURL} = require('node:url');

const origin = 'adriatic://game';
const root = resolve(__dirname, 'dist');
const benchmark = process.argv.find(arg => /^--benchmark=(harbor|cloud|night)$/.test(arg))?.split('=')[1];
const quality = process.argv.find(arg => /^--benchmark-quality=(high|ultra|cinema|balanced|performance)$/.test(arg))?.split('=')[1];
const departure = process.argv.includes('--benchmark=departure');
if (departure) {
  // Keep the scripted flights out of the pilot's log and graphics settings.
  app.setPath('userData', require('node:fs').mkdtempSync(resolve(app.getPath('temp'), 'adriatic-departure-')));
  app.commandLine.appendSwitch('mute-audio');
}
const diagnostics = process.argv.includes('--gpu-report');
app.commandLine.appendSwitch('force-high-performance-gpu');

protocol.registerSchemesAsPrivileged([{
  scheme: 'adriatic',
  privileges: {standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true},
}]);

function isGamePage(url) {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'adriatic:' && parsed.host === 'game';
  } catch {
    return false;
  }
}

async function localMusic(file, request) {
  const info = await stat(file).catch(() => null);
  if (!info?.isFile()) return new Response(null, {status: 404});

  const headers = new Headers({'content-type': 'audio/mpeg', 'accept-ranges': 'bytes'});
  let start = 0;
  let end = info.size - 1;
  let status = 200;
  const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('range') ?? '');
  if (range && (range[1] || range[2])) {
    if (range[1]) {
      start = Number(range[1]);
      if (range[2]) end = Math.min(end, Number(range[2]));
    } else {
      start = Math.max(0, info.size - Number(range[2]));
    }
    if (start > end) {
      headers.set('content-range', `bytes */${info.size}`);
      return new Response(null, {status: 416, headers});
    }
    status = 206;
    headers.set('content-range', `bytes ${start}-${end}/${info.size}`);
  }
  headers.set('content-length', String(end - start + 1));
  const body = request.method === 'HEAD' || info.size === 0
    ? null
    : Readable.toWeb(createReadStream(file, {start, end}));
  return new Response(body, {status, headers});
}

function openGame() {
  const window = new BrowserWindow({
    width: 1440,
    height: 900,
    backgroundColor: '#10242b',
    autoHideMenuBar: true,
    webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false },
  });
  window.webContents.setWindowOpenHandler(() => ({action: 'deny'}));
  window.webContents.on('will-navigate', (event, url) => {
    if (!isGamePage(url)) event.preventDefault();
  });
  const parameters = new URLSearchParams();
  if (benchmark) {
    parameters.set('bench', benchmark);
    parameters.set('time', benchmark === 'night' ? 'night' : 'noon');
    parameters.set('weather', benchmark === 'cloud' ? 'cloudy' : 'sunny');
    if (quality) parameters.set('quality', quality);
    window.webContents.once('did-finish-load', async () => {
      try {
        const report = await window.webContents.executeJavaScript(`new Promise((resolve, reject) => {
          const timer = setInterval(() => {
            const panel = document.querySelector('.graphics-benchmark[data-finished="true"] output');
            if (panel) { clearInterval(timer); resolve(panel.textContent); }
          }, 250);
          setTimeout(() => {clearInterval(timer); reject(new Error('Benchmark timed out'));}, 90000);
        })`);
        console.log(report);
      } catch (error) {
        console.error(error.message);
        process.exitCode = 1;
      } finally {
        app.quit();
      }
    });
  }
  const home = '/index.html';
  const entry = benchmark || diagnostics ? '/index.html?' + parameters : home;
  if (departure) {
    window.setContentSize(1440, 872);
    window.webContents.once('did-finish-load', async () => {
      try {
        const script = require('node:fs').readFileSync(resolve(__dirname, 'departure-test.js'), 'utf8');
        console.log('DEPARTURE ' + JSON.stringify(await window.webContents.executeJavaScript(script)));
        app.quit();
      } catch (err) {
        console.error(err);
        app.exit(1);
      }
    });
    window.loadURL(origin + '/index.html?aircraft=redwing&quality=high&weather=sunny&launch=1');
  } else window.loadURL(origin + entry);
  if (diagnostics) {
    window.webContents.once('did-finish-load', async () => {
      try {
        const page = await window.webContents.executeJavaScript(`(async () => {
          const start = performance.now();
          while (!document.querySelector('#viewport canvas') && performance.now() - start < 30000) {
            await new Promise(resolve => setTimeout(resolve, 50));
          }
          const context = document.createElement('canvas').getContext('webgl2', {powerPreference:'high-performance'});
          const debug = context?.getExtension('WEBGL_debug_renderer_info');
          return { gameLoaded: !!document.querySelector('#viewport canvas'),
            webglRenderer: debug ? context.getParameter(debug.UNMASKED_RENDERER_WEBGL) : null };
        })()`);
        const {gpuDevice, auxAttributes} = await app.getGPUInfo('complete');
        console.log(JSON.stringify({
          page,
          features: app.getGPUFeatureStatus(),
          devices: gpuDevice,
          renderer: auxAttributes?.glRenderer,
        }, null, 2));
      } finally {
        app.quit();
      }
    });
  }
}

app.whenReady().then(() => {
  protocol.handle('adriatic', request => {
    if (!isGamePage(request.url)) return new Response(null, {status: 404});
    const pathname = decodeURIComponent(new URL(request.url).pathname);
    const file = resolve(root, '.' + (pathname === '/' ? '/index.html' : pathname));
    if (!file.startsWith(root + sep)) return new Response(null, {status: 404});
    if (file.endsWith('.mp3')) return localMusic(file, request);
    return net.fetch(pathToFileURL(file).href);
  });
  openGame();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) openGame();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
