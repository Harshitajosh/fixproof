import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const files = new Map([
  ['/', ['index.html', 'text/html']],
  ['/style.css', ['style.css', 'text/css']],
  ...['app.js', 'runner.js', 'demos.js'].map(file => [`/${file}`, [file, 'text/javascript']]),
]);

export function createAppServer() {
  return createServer(async (request, response) => {
    const file = files.get(request.url);
    if (!file) return response.writeHead(404).end();
    try {
      const body = await readFile(new URL(file[0], import.meta.url));
      response.writeHead(200, { 'Content-Type': `${file[1]}; charset=utf-8` }).end(body);
    } catch {
      response.writeHead(500).end();
    }
  });
}

if (import.meta.main) {
  createAppServer().listen(3000, '127.0.0.1', () => {
    console.log('FixProof is available at http://127.0.0.1:3000');
  });
}
