const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const net = require('node:net');
const path = require('node:path');
const { spawn } = require('node:child_process');

const freePort = () => new Promise((resolve) => {
  const s = net.createServer().listen(0, () => {
    const { port } = s.address();
    s.close(() => resolve(port));
  });
});

// http.get sends the path as written, so odd paths reach the server unchanged
const get = (port, p) => new Promise((resolve, reject) => {
  http.get({ host: '127.0.0.1', port, path: p, agent: false }, (res) => {
    res.resume();
    res.on('end', () => resolve(res.statusCode));
  }).on('error', reject);
});

test('a malformed request is refused and the server keeps running', async (t) => {
  const port = await freePort();
  const child = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
    env: Object.assign({}, process.env, { PORT: String(port) }),
    stdio: ['ignore', 'pipe', 'ignore']
  });
  t.after(() => child.kill());
  await new Promise((resolve, reject) => {
    child.stdout.once('data', resolve);
    child.once('exit', () => reject(new Error('server did not start')));
  });

  for (const bad of ['//', '/%00', '/index.html%00.png', '/%E0%A4%A']) {
    assert.strictEqual(await get(port, bad), 400, bad);
    assert.strictEqual(await get(port, '/healthz'), 200, 'alive after ' + bad);
  }
  assert.strictEqual(await get(port, '/'), 200);
  assert.strictEqual(await get(port, '/nofile'), 404);
});
