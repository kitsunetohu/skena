// One desktop preview per process. The browser cannot select a path or invoke agent tools.
import { createServer } from 'node:http';
import { resolve, join } from 'node:path';
import { readFileSync } from 'node:fs';
import { call } from './service.mjs';

async function main() {
  const result = await call('open_canvas', { path: resolve(process.argv[2] || '') });
  if (result.isError) throw Error(result.content[0].text);
  const { session } = result._meta;
  const html = readFileSync(join(__dirname, 'canvas.html'), 'utf8').replace('<body>', '<body data-local>');
  let origin, lastUse = Date.now();
  const server = createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'none'; connect-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; font-src data:; img-src data:; base-uri 'none'; frame-ancestors 'none'");
    const reject = () => res.writeHead(403).end();
    if ('http://' + req.headers.host !== origin) return reject();
    if (req.method === 'GET' && req.url === '/') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(html);
      return;
    }
    if (req.url !== '/canvas' || req.method !== 'POST' || req.headers.origin !== origin ||
        req.headers.authorization !== 'Bearer ' + session) return reject();
    try {
      const chunks = [];
      let size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        if (size > 1200000) return reject();
        chunks.push(chunk);
      }
      const { name, revision, json } = JSON.parse(Buffer.concat(chunks).toString());
      if (!['refresh_canvas', 'save_canvas'].includes(name)) return reject();
      lastUse = Date.now();
      const data = await call(name, { session, revision, json });
      res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(data));
    } catch { reject(); }
  });
  server.listen(0, '127.0.0.1', () => {
    origin = 'http://127.0.0.1:' + server.address().port;
    console.log(origin + '/#' + session);
  });
  setInterval(() => {
    if (Date.now() - lastUse > 2 * 3600000) server.close();
  }, 60000).unref();
}
main().catch(e => { console.error(e.message); process.exitCode = 1; });
