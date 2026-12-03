const Redis = require('ioredis');

const redis = new Redis(process.env.REDIS_URL || 'redis://127.0.0.1:6379', {
  lazyConnect: true,
  maxRetriesPerRequest: 2,
  retryStrategy: (attempt) => (attempt > 5 ? null : Math.min(attempt * 200, 1500)),
});

module.exports = redis;
