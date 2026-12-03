require('dotenv').config();

const required = ['DATABASE_URL', 'REDIS_URL', 'JWT_ACCESS_SECRET', 'JWT_REFRESH_SECRET'];
const missing = required.filter((key) => !process.env[key]);
if (missing.length) throw new Error(`Missing required environment variables: ${missing.join(', ')}. Copy .env.example to .env and configure it.`);

module.exports = {
  port: Number(process.env.PORT || 3000),
  accessSecret: process.env.JWT_ACCESS_SECRET,
  refreshSecret: process.env.JWT_REFRESH_SECRET,
  accessTtl: process.env.ACCESS_TOKEN_TTL || '15m',
  refreshTtl: process.env.REFRESH_TOKEN_TTL || '7d',
  refreshTtlSeconds: 7 * 24 * 60 * 60,
  redisKeyPrefix: process.env.REDIS_KEY_PREFIX || '',
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:3000',
};
