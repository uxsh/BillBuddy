import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { handleWorkerRequest, WorkerEnv } from './worker/index.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * Local Node/Express adapter for AI Studio preview (port 3000) and standalone Node hosting.
 * All bill-parsing logic lives in pure Web Fetch worker/index.ts so Cloudflare Workers runs identically.
 */
async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  // Read raw body so handleWorkerRequest enforces identical payload caps and parsing
  app.use('/api', express.raw({ type: '*/*', limit: '12mb' }));

  app.all('/api/*', async (req, res) => {
    const protocol = req.protocol || 'http';
    const host = req.get('host') || `localhost:${PORT}`;
    const targetUrl = `${protocol}://${host}${req.originalUrl}`;

    const headers = new Headers();
    Object.entries(req.headers).forEach(([key, value]) => {
      if (typeof value === 'string') headers.set(key, value);
      else if (Array.isArray(value)) headers.set(key, value.join(', '));
    });

    const hasBody = req.method !== 'GET' && req.method !== 'HEAD';
    const bodyBuffer = hasBody && Buffer.isBuffer(req.body) ? new Uint8Array(req.body) : undefined;

    const webRequest = new Request(targetUrl, {
      method: req.method,
      headers,
      body: bodyBuffer,
    });

    const workerEnv: WorkerEnv = {
      GEMINI_API_KEY: process.env.GEMINI_API_KEY,
      OPENROUTER_API_KEY: process.env.OPENROUTER_API_KEY,
      ALLOWED_ORIGINS: process.env.ALLOWED_ORIGINS,
      PUBLIC_APP_URL: process.env.APP_URL,
    };

    const webResponse = await handleWorkerRequest(webRequest, workerEnv);
    res.status(webResponse.status);
    webResponse.headers.forEach((value, key) => {
      res.setHeader(key, value);
    });
    const outText = await webResponse.text();
    res.send(outText);
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(
      '/assets',
      express.static(path.join(distPath, 'assets'), {
        maxAge: '1y',
        immutable: true,
      })
    );
    app.use(
      '/src/assets',
      express.static(path.join(distPath, 'src', 'assets'), {
        maxAge: '7d',
      })
    );
    app.use(
      express.static(distPath, {
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('index.html')) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      })
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Bill Buddy local adapter running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Bill Buddy server:', err);
  process.exit(1);
});
