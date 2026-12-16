import { createInterface } from 'node:readline';
import { call } from './service.mjs';

createInterface({ input: process.stdin, terminal: false }).on('line', async line => {
  let id = null;
  try {
    const request = JSON.parse(line);
    id = request.id;
    const result = await call(request.method, request.params);
    process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id, result }) + '\n');
  } catch {
    process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id, error: { code: -32600, message: 'Invalid request' } }) + '\n');
  }
});
