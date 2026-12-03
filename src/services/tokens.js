const crypto = require('node:crypto');
const jwt = require('jsonwebtoken');
const config = require('../config');
const redis = require('../config/redis');

async function issueTokens(user) {
  const payload = { sub: user.id, role: user.role, name: user.name, email: user.email };
  const accessToken = jwt.sign(payload, config.accessSecret, { expiresIn: config.accessTtl });
  const jti = crypto.randomUUID();
  const refreshToken = jwt.sign({ sub: user.id, jti }, config.refreshSecret, { expiresIn: config.refreshTtl });
  await redis.set(`${config.redisKeyPrefix}refresh:${jti}`, user.id, 'EX', config.refreshTtlSeconds);
  return { accessToken, refreshToken, tokenType: 'Bearer', expiresIn: config.accessTtl };
}

async function revokeRefreshToken(token) {
  const payload = jwt.verify(token, config.refreshSecret);
  if (!payload.jti) return false;
  return (await redis.del(`${config.redisKeyPrefix}refresh:${payload.jti}`)) === 1;
}

module.exports = { issueTokens, revokeRefreshToken };
