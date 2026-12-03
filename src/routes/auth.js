const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const prisma = require('../config/db');
const config = require('../config');
const redis = require('../config/redis');
const { authenticate } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { registerSchema, loginSchema } = require('../schemas');
const { AppError, asyncHandler } = require('../utils/errors');
const { ok } = require('../utils/response');
const { issueTokens, revokeRefreshToken } = require('../services/tokens');

const router = express.Router();
const publicUser = ({ id, name, email, role, createdAt }) => ({ id, name, email, role, createdAt });

router.post('/register', validate(registerSchema), asyncHandler(async (req, res) => {
  const { name, email, password } = req.body;
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) throw new AppError(409, 'EMAIL_TAKEN', 'Аккаунт с таким email уже существует');
  const user = await prisma.user.create({ data: { name, email, passwordHash: await bcrypt.hash(password, 12) } });
  const tokens = await issueTokens(user);
  return ok(res, { user: publicUser(user), ...tokens }, 201);
}));

router.post('/login', validate(loginSchema), asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) throw new AppError(401, 'INVALID_CREDENTIALS', 'Неверный email или пароль');
  return ok(res, { user: publicUser(user), ...(await issueTokens(user)) });
}));

router.post('/refresh', asyncHandler(async (req, res) => {
  const { refreshToken } = req.body || {};
  if (typeof refreshToken !== 'string') throw new AppError(400, 'REFRESH_REQUIRED', 'Передайте refreshToken');
  let payload;
  try { payload = jwt.verify(refreshToken, config.refreshSecret); }
  catch { throw new AppError(401, 'INVALID_REFRESH_TOKEN', 'Refresh-токен недействителен или истёк'); }
  const key = `${config.redisKeyPrefix}refresh:${payload.jti}`;
  const sessionUserId = await redis.get(key);
  if (!sessionUserId || sessionUserId !== payload.sub) throw new AppError(401, 'SESSION_REVOKED', 'Сессия завершена, войдите снова');
  await redis.del(key);
  const user = await prisma.user.findUnique({ where: { id: payload.sub } });
  if (!user) throw new AppError(401, 'USER_NOT_FOUND', 'Пользователь не найден');
  return ok(res, { user: publicUser(user), ...(await issueTokens(user)) });
}));

router.post('/logout', asyncHandler(async (req, res) => {
  const { refreshToken } = req.body || {};
  if (typeof refreshToken === 'string') {
    try { await revokeRefreshToken(refreshToken); } catch { /* Idempotent logout for expired tokens. */ }
  }
  return ok(res, { message: 'Вы вышли из аккаунта' });
}));

router.get('/me', authenticate, asyncHandler(async (req, res) => {
  const user = await prisma.user.findUnique({ where: { id: req.user.sub } });
  if (!user) throw new AppError(404, 'USER_NOT_FOUND', 'Пользователь не найден');
  return ok(res, { user: publicUser(user) });
}));

module.exports = router;
