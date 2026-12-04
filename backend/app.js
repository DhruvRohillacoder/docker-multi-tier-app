'use strict';

const express = require('express');
const { Pool } = require('pg');
const { createClient } = require('redis');

const app = express();
const port = Number(process.env.PORT || 3000);
const pool = new Pool({
  host: process.env.POSTGRES_HOST || 'postgres',
  port: Number(process.env.POSTGRES_PORT || 5432),
  database: process.env.POSTGRES_DB || 'appdb',
  user: process.env.POSTGRES_USER || 'appuser',
  password: process.env.POSTGRES_PASSWORD,
  connectionTimeoutMillis: 3000,
});
const redis = createClient({ url: process.env.REDIS_URL || 'redis://redis:6379' });

redis.on('error', (error) => {
  console.error('Redis client error:', error.message);
});

app.get('/health', async (_request, response) => {
  try {
    const [, redisStatus] = await Promise.all([pool.query('SELECT 1'), redis.ping()]);
    response.status(200).json({
      status: 'ok',
      service: 'backend',
      dependencies: { postgres: 'ok', redis: redisStatus.toLowerCase() },
    });
  } catch (error) {
    console.error('Health check failed:', error.message);
    response.status(503).json({ status: 'error', service: 'backend' });
  }
});

app.get('/api/status', async (_request, response) => {
  try {
    const [databaseResult, redisStatus, requestCount] = await Promise.all([
      pool.query('SELECT CURRENT_TIMESTAMP AS database_time'),
      redis.ping(),
      redis.incr('demo:api-requests'),
    ]);
    response.json({
      service: 'backend',
      status: 'ok',
      dependencies: {
        postgres: 'connected',
        databaseTime: databaseResult.rows[0].database_time,
        redis: redisStatus.toLowerCase(),
      },
      apiRequests: requestCount,
    });
  } catch (error) {
    console.error('Status request failed:', error.message);
    response.status(503).json({ status: 'error', message: 'A backend dependency is unavailable.' });
  }
});

async function start() {
  await redis.connect();
  await pool.query('SELECT 1');

  const server = app.listen(port, '0.0.0.0', () => {
    console.log(`Backend listening on port ${port}`);
  });

  const shutdown = (signal) => {
    console.log(`${signal} received; shutting down gracefully.`);
    server.close(async (error) => {
      if (error) {
        console.error('HTTP server shutdown failed:', error.message);
        process.exit(1);
      }
      await Promise.allSettled([redis.quit(), pool.end()]);
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10000).unref();
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

start().catch((error) => {
  console.error('Backend startup failed:', error.message);
  process.exit(1);
});
