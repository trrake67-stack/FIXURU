import { createServer, request } from 'node:http';
import type { Config } from '@netlify/server';
import { app } from '../../server.ts';

export default createServer((req, res) => {
  const url = req.url || '/';
  if (process.env.NETLIFY_DEV !== 'true' || url.startsWith('/api/') || !['GET', 'HEAD'].includes(req.method || '')) {
    app(req, res);
    return;
  }

  const vite = request({ hostname: 'localhost', port: 5173, path: url, method: req.method }, (response) => {
    res.writeHead(response.statusCode || 502, response.headers);
    response.pipe(res);
  });
  vite.on('error', () => {
    if (!res.headersSent) res.writeHead(502);
    res.end();
  });
  res.on('close', () => vite.destroy());
  vite.end();
});

export const config: Config = {
  path: '/api/*',
  includedFiles: ['../../data/bengaluru_wards.geojson'],
};
