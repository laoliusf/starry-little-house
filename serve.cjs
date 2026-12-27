const http = require('http'), fs = require('fs'), path = require('path'), url = require('url');
const ROOT = process.argv[2] || process.cwd();
const START_PORT = +(process.argv[3] || 5177);
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml', '.wav': 'audio/wav', '.woff2': 'font/woff2',
  '.json': 'application/json', '.ico': 'image/x-icon', '.csv': 'text/csv; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
};

const server = http.createServer((req, res) => {
  let p = decodeURIComponent(url.parse(req.url).pathname);
  if (p === '/') p = '/index.html';
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT)) { res.writeHead(403); return res.end('no'); }
  fs.readFile(f, (e, buf) => {
    if (e) { res.writeHead(404); return res.end('404 ' + p); }
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(f).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': 'no-store',
    });
    res.end(buf);
  });
});

// 端口占了就往后找一个空的（最多试 20 个），并打印实际地址
let port = START_PORT, tries = 0;
server.on('error', (err) => {
  if (err.code === 'EADDRINUSE' && tries < 20) {
    tries += 1;
    port = START_PORT + tries;
    console.log('端口 ' + (port - 1) + ' 已被占用，换到 ' + port);
    setTimeout(() => server.listen(port, '127.0.0.1'), 60);
  } else {
    console.error('启动失败：', err.message);
    process.exit(1);
  }
});
server.on('listening', () => {
  console.log('');
  console.log('  星星小屋已经在运行');
  console.log('  浏览器打开：  http://127.0.0.1:' + port + '/');
  console.log('  这个窗口不要关，关了就停了。');
  console.log('');
});
server.listen(port, '127.0.0.1');