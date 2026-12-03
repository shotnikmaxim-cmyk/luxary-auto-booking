const { ZodError } = require('zod');
const { AppError } = require('../utils/errors');

function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({ success: false, error: { code: 'INVALID_JSON', message: 'Тело запроса должно содержать корректный JSON' } });
  }
  if (err instanceof ZodError) {
    return res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Проверьте введённые данные', details: err.issues.map((issue) => ({ field: issue.path.join('.'), message: issue.message })) } });
  }
  if (err.code === 'P2002') return res.status(409).json({ success: false, error: { code: 'ALREADY_EXISTS', message: 'Такая запись уже существует' } });
  if (err.code === 'P2025') return res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Запись не найдена' } });
  if (err instanceof AppError) {
    return res.status(err.status).json({ success: false, error: { code: err.code, message: err.message, ...(err.details ? { details: err.details } : {}) } });
  }
  console.error(err);
  return res.status(500).json({ success: false, error: { code: 'INTERNAL_ERROR', message: 'Внутренняя ошибка сервера' } });
}

module.exports = errorHandler;
