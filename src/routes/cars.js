const express = require('express');
const prisma = require('../config/db');
const { authenticate, allowRoles } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { createCarSchema, updateCarSchema, listCarsQuerySchema } = require('../schemas');
const { AppError, asyncHandler } = require('../utils/errors');
const { ok } = require('../utils/response');

const router = express.Router();

router.get('/', validate(listCarsQuerySchema, 'query'), asyncHandler(async (req, res) => {
  const { page, limit, city, vehicleClass, passengers, priceMax, search, sort } = req.validatedQuery;
  const where = { available: true };
  if (city) where.city = { contains: city, mode: 'insensitive' };
  if (vehicleClass) where.vehicleClass = vehicleClass;
  if (passengers) where.passengerCapacity = { gte: passengers };
  if (priceMax) where.hourlyRate = { lte: priceMax };
  if (search) where.OR = [{ make: { contains: search, mode: 'insensitive' } }, { model: { contains: search, mode: 'insensitive' } }, { description: { contains: search, mode: 'insensitive' } }];
  const orderBy = sort === 'rate-desc' ? { hourlyRate: 'desc' } : sort === 'newest' ? { createdAt: 'desc' } : { hourlyRate: 'asc' };
  const [items, total] = await prisma.$transaction([
    prisma.car.findMany({ where, orderBy, skip: (page - 1) * limit, take: limit }),
    prisma.car.count({ where }),
  ]);
  return ok(res, items, 200, { page, limit, total, pages: Math.ceil(total / limit) });
}));

router.get('/:id', asyncHandler(async (req, res) => {
  const car = await prisma.car.findUnique({ where: { id: req.params.id } });
  if (!car) throw new AppError(404, 'CAR_NOT_FOUND', 'Автомобиль не найден');
  return ok(res, car);
}));

router.post('/', authenticate, allowRoles('FLEET_MANAGER'), validate(createCarSchema), asyncHandler(async (req, res) => {
  const car = await prisma.car.create({ data: { ...req.body, managerId: req.user.sub } });
  return ok(res, car, 201);
}));

router.patch('/:id', authenticate, allowRoles('FLEET_MANAGER'), validate(updateCarSchema), asyncHandler(async (req, res) => {
  const car = await prisma.car.findUnique({ where: { id: req.params.id } });
  if (!car) throw new AppError(404, 'CAR_NOT_FOUND', 'Автомобиль не найден');
  if (car.managerId !== req.user.sub) throw new AppError(403, 'NOT_OWNER', 'Изменить автомобиль может только его менеджер');
  const updated = await prisma.car.update({ where: { id: car.id }, data: req.body });
  return ok(res, updated);
}));

router.delete('/:id', authenticate, allowRoles('FLEET_MANAGER'), asyncHandler(async (req, res) => {
  const car = await prisma.car.findUnique({ where: { id: req.params.id } });
  if (!car) throw new AppError(404, 'CAR_NOT_FOUND', 'Автомобиль не найден');
  if (car.managerId !== req.user.sub) throw new AppError(403, 'NOT_OWNER', 'Удалить автомобиль может только его менеджер');
  const active = await prisma.booking.count({ where: { carId: car.id, status: { in: ['REQUESTED', 'CONFIRMED'] }, endAt: { gt: new Date() } } });
  if (active) throw new AppError(409, 'CAR_HAS_ACTIVE_BOOKINGS', 'Сначала завершите или отмените активные бронирования');
  await prisma.car.delete({ where: { id: car.id } });
  return ok(res, { id: car.id, message: 'Автомобиль удалён из каталога' });
}));

module.exports = router;
