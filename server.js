import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

try { process.loadEnvFile(); } catch { /* no .env file: the offline demo needs none */ }
const { handleChat, handleStatus, paidCallsAllowed } = await import('./agent/http.js');

const root = fileURLToPath(new URL('.', import.meta.url));
const port = Number(process.env.PORT ?? 3000);
const PUBLIC = ['app', 'engine', 'reader', join('evals', 'results')].map((d) => join(root, d) + sep);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };

async function serveFile(pathname) {
  if (['/hinge-review','/hinge-review/','/hinge-review/index.html'].includes(pathname)) {
    return {body: await readFile(join(root, 'hinge-review', 'index.html')), type: 'text/html; charset=utf-8'};
  }
  const file = pathname === '/' ? join(root, 'index.html') : normalize(join(root, decodeURIComponent(pathname)));
  // Only the page and its modules are public. The .env file and the server code are not.
  if (file !== join(root, 'index.html') && !PUBLIC.some((dir) => file.startsWith(dir))) return null;
  try {
    return { body: await readFile(file), type: `${TYPES[extname(file)] ?? 'application/octet-stream'}; charset=utf-8` };
  } catch {
    return null;
  }
}

createServer(async (req, res) => {
  const { pathname } = new URL(req.url, 'http://localhost');
  try {
    if (pathname.startsWith('/api/')) {
      let response;
      if (pathname === '/api/status' && req.method === 'GET') response = handleStatus();
      else if (pathname === '/api/chat' && req.method === 'POST') {
        const chunks = [];
        let size = 0;
        for await (const chunk of req) {
          size += chunk.length;
          if (size > 64_000) break;
          chunks.push(chunk);
        }
        const request = new Request(`http://localhost${pathname}`, { method: 'POST', body: Buffer.concat(chunks) });
        response = await handleChat(request, { ip: req.socket.remoteAddress ?? 'local' });
      } else response = new Response('{"error":"Not found"}', { status: 404 });
      res.writeHead(response.status, Object.fromEntries(response.headers));
      res.end(await response.text());
      return;
    }
    const file = await serveFile(pathname);
    res.writeHead(file ? 200 : 404, { 'content-type': file?.type ?? 'text/plain' });
    res.end(file?.body ?? 'Not found');
  } catch (err) {
    console.error(err);
    if (!res.headersSent) res.writeHead(500);
    res.end();
  }
}).listen(port, '127.0.0.1', () => {
  console.log(`Open http://127.0.0.1:${port}`);
  console.log(paidCallsAllowed()
    ? 'Grok API mode is on. Every message sent in that mode costs money.'
    : 'Offline demo only. Grok API mode needs XAI_API_KEY and ALLOW_PAID_CALLS=yes in .env.');
});
