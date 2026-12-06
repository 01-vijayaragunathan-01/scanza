import express from 'express';

// Minimal skeleton (Prompt 1). Env validation, middlewares, error handling and
// graceful shutdown are added in Prompt 2 (Backend core).
const app = express();

app.get('/api/v1/health', (_req, res) => {
  res.json({ success: true, data: 'ok' });
});

const port = Number(process.env.PORT ?? 4000);

app.listen(port, () => {
  console.log(`[renza-api] listening on http://localhost:${port}`);
});
