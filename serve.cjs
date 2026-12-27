const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { spawn } = require('node:child_process');

const args = process.argv.slice(2);
const [directory, portArg] = args.filter(arg => arg !== '--open');
const root = fs.realpathSync(directory || __dirname);
const firstPort = Number(portArg || 5177);
const host = '127.0.0.1';
const instancePath = '/.well-known/starry-little-house';
const instanceId = createHash('sha256').update(root).digest('hex');
const mime = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml', '.wav': 'audio/wav', '.woff2': 'font/woff2',
  '.json': 'application/json', '.ico': 'image/x-icon', '.csv': 'text/csv; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
};

const server = http.createServer(async (req, res) => {
  function reply(status, body, type = 'text/plain') {
    res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store' });
    res.end(body);
  }
  let pathname;
  try { pathname = decodeURIComponent(req.url.split('?')[0]); }
  catch { return reply(400, 'Invalid URL'); }
  if (pathname === instancePath) return reply(200, instanceId);
  const parts = pathname.replaceAll('\\', '/').split('/');
  if (parts.some(part => part.startsWith('.') || part.includes(':') || part.includes('\0'))) return reply(403, 'Forbidden');
  try {
    const file = await fs.promises.realpath(path.join(root, pathname === '/' ? 'index.html' : pathname));
    const relative = path.relative(root, file);
    if (relative.startsWith('..' + path.sep) || path.isAbsolute(relative)) return reply(403, 'Forbidden');
    reply(200, await fs.promises.readFile(file), mime[path.extname(file).toLowerCase()] || 'application/octet-stream');
  } catch { reply(404, 'Not found'); }
});

function sameInstance(port) {
  return new Promise(resolve => {
    const req = http.get({ host, port, path: instancePath }, res => {
      let body = '';
      res.on('data', chunk => {
        body += chunk;
        if (body.length > instanceId.length) req.destroy();
      });
      res.on('end', () => resolve(res.statusCode === 200 && body === instanceId));
      res.on('close', () => resolve(false));
    });
    const timer = setTimeout(() => req.destroy(), 800);
    req.on('close', () => clearTimeout(timer));
    req.on('error', () => resolve(false));
  });
}

function ready(port, reused) {
  const url = 'http://' + host + ':' + port + '/';
  console.log((reused ? '已复用正在运行的小屋：' : '小屋已启动：') + url);
  if (args.includes('--open')) {
    const command = process.platform === 'win32' ? 'explorer.exe' : process.platform === 'darwin' ? 'open' : 'xdg-open';
    const child = spawn(command, [url], { detached: true, stdio: 'ignore', windowsHide: true });
    child.on('error', () => console.log('请在浏览器打开 ' + url));
    child.unref();
  }
}

let port = firstPort;
server.on('error', async err => {
  if (err.code === 'EADDRINUSE') {
    if (await sameInstance(port)) return ready(port, true);
    if (port < Math.min(firstPort + 20, 65535)) return server.listen(++port, host);
  }
  console.error('启动失败：', err.message);
  process.exitCode = 1;
});
server.on('listening', () => ready(server.address().port, false));
server.listen(port, host);
