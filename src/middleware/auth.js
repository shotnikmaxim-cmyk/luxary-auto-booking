const jwt = require('jsonwebtoken');
const config = require('../config');
const { AppError, asyncHandler } = require('../utils/errors');

const authenticate = asyncHandler(async (req, res, next) => {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) throw new AppError(401, 'AUTH_REQUIRED', 'Войдите, чтобы продолжить');
  try {
    req.user = jwt.verify(token, config.accessSecret);
  } catch {
    throw new AppError(401, 'INVALID_TOKEN', 'Срок действия токена истёк или он недействителен');
  }
  return next();
});

function allowRoles(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) return next(new AppError(403, 'FORBIDDEN', 'У вас недостаточно прав для этого действия'));
    return next();
  };
}

module.exports = { authenticate, allowRoles };
