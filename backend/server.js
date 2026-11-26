const { Pool } = require('pg');
const express = require('express');
const { createAuth, getJwtSecret } = require('./auth');
const { createPlaid } = require('./plaid');
const PORT = 3000;

function createApp(pool, authOptions, plaidOptions) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '8kb' }));
  const auth = createAuth(pool, authOptions);
  app.use('/api/auth', auth.router);
  app.use('/api/plaid', createPlaid(pool, auth.requireAuth, { origins: authOptions?.origins, ...plaidOptions }));

  app.get('/health', (req, res) => {
    res.json({ status: 'ok' });
  });

  app.get('/db-health', async (req, res) => {
    try {
      await pool.query('SELECT 1');
      res.json({ database: 'connected' });
    } catch (error) {
      console.error('Database connection failed:', error);
      res.status(503).json({ database: 'unavailable' });
    }
  });

  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    res.status(error.status === 413 ? 413 : 400).json({ error: 'Invalid request body.' });
  });
  return app;
}

if (require.main === module) {
  const production = process.env.NODE_ENV === 'production';
  if (production && !process.env.FRONTEND_ORIGIN) throw new Error('FRONTEND_ORIGIN is required in production.');
  const app = createApp(new Pool(), {
    secret: getJwtSecret(), production, trialDays: Number(process.env.TRIAL_DAYS || 14),
    origins: process.env.FRONTEND_ORIGIN ? [process.env.FRONTEND_ORIGIN] : undefined,
  }, {
    env: process.env.PLAID_ENV, clientId: process.env.PLAID_CLIENT_ID,
    secret: process.env.PLAID_SECRET, sandboxSecret: process.env.PLAID_SANDBOX_SECRET,
    productionSecret: process.env.PLAID_PRODUCTION_SECRET,
    productionEnabled: process.env.PLAID_PRODUCTION_ENABLED === 'true',
    encryptionKey: process.env.PLAID_TOKEN_ENCRYPTION_KEY,
  });
  app.listen(PORT, () => {
    console.log(`Server running at http://localhost:${PORT}`);
  });
}
module.exports = { createApp };

