import dotenv from 'dotenv';
dotenv.config();

import express, { type Request, type Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import delphiMarketsHandler from './api/markets/delphi.ts';
import manifoldMarketsHandler from './api/markets/manifold.ts';
import polymarketMarketsHandler from './api/markets/polymarket.ts';
import polymarketBookHandler from './api/markets/polymarket/book/[tokenId].ts';
import fetchUrlHandler from './api/fetch-url.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const app = express();
app.use(express.json({ limit: '1mb' }));

// Delegate all /api/* routes directly to the canonical Vercel handlers in /api/*
// so Vercel, Render, Railway, Cloud Run, and local dev share one source of truth.
app.all('/api/markets/delphi', async (req: Request, res: Response) => {
  await delphiMarketsHandler(req, res);
});

app.all('/api/markets/manifold', async (req: Request, res: Response) => {
  await manifoldMarketsHandler(req, res);
});

app.all('/api/markets/polymarket', async (req: Request, res: Response) => {
  await polymarketMarketsHandler(req, res);
});

app.all('/api/markets/polymarket/book/:tokenId', async (req: Request, res: Response) => {
  await polymarketBookHandler(
    {
      method: req.method,
      url: req.originalUrl,
      query: { tokenId: req.params.tokenId },
    },
    res
  );
});

app.all('/api/fetch-url', async (req: Request, res: Response) => {
  await fetchUrlHandler(req, res);
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ProofPulse server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
