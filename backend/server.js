const { Pool } = require('pg');
const { S3Client, GetObjectCommand } = require('@aws-sdk/client-s3');
const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');

const { demoFileHandler } = require('./demoFiles');

const pool = new Pool();
const express = require('express');
const app = express();
const PORT = 3000;
const DOWNLOAD_URL_EXPIRATION_SECONDS = 300;

const s3Client = new S3Client({
  region: process.env.S3_REGION || process.env.AWS_REGION || 'us-east-1',
});

async function generatePresignedDownloadUrl(bucket, key) {
  if (!bucket || !key) {
    throw new TypeError('Both bucket and key are required');
  }

  return getSignedUrl(
    s3Client,
    new GetObjectCommand({
      Bucket: bucket,
      Key: key,
    }),
    { expiresIn: DOWNLOAD_URL_EXPIRATION_SECONDS },
  );
}

const allowedOrigin =
  process.env.FRONTEND_ORIGIN || 'http://localhost:5173';

app.use('/api/demo-files', (req, res, next) => {
  const origin = req.headers.origin;

  if (origin && origin === allowedOrigin) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }

  if (req.method === 'OPTIONS') {
    if (origin !== allowedOrigin) {
      return res.sendStatus(403);
    }

    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    return res.sendStatus(204);
  }

  if (origin && origin !== allowedOrigin) {
    return res.sendStatus(403);
  }

  next();
});

app.get('/api/demo-files/:name', demoFileHandler);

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

function handlePresignedDownload(req, res) {
  const bucket = req.query.bucket || process.env.S3_BUCKET;
  const key = req.query.key || process.env.S3_KEY;

  if (!bucket || !key) {
    return res.status(400).json({
      error: 'Specify bucket and key, or configure S3_BUCKET and S3_KEY',
    });
  }

  generatePresignedDownloadUrl(bucket, key)
    .then((url) => {
      res.json({
        url,
        bucket,
        key,
        expiresInSeconds: DOWNLOAD_URL_EXPIRATION_SECONDS,
      });
    })
    .catch((error) => {
      console.error('Failed to generate presigned download URL:', error);
      res.status(500).json({ error: 'Failed to generate presigned download URL' });
    });
}

app.get('/s3/presigned-download', handlePresignedDownload);
app.get('/presigned-download', handlePresignedDownload);

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Server running at http://localhost:${PORT}`);
  });
}

module.exports = { app, generatePresignedDownloadUrl };

