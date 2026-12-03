const express = require('express');
const prisma = require('../config/db');
const { authenticate, allowRoles } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { createBookingSchema, updateBookingStatusSchema, listBookingsQuerySchema } = require('../schemas');
const { AppError, asyncHandler } = require('../utils/errors');
const { ok } = require('../utils/response');

const router = express.Router();
const includeBooking = { car: true, customer: { select: { id: true, name: true, email: true } } };
router.use(authenticate);

router.get('/', validate(listBookingsQuerySchema, 'query'), asyncHandler(async (req, res) => {
  const { page, limit, status } = req.validatedQuery;
  const where = req.user.role === 'FLEET_MANAGER' ? { car: { managerId: req.user.sub } } : { customerId: req.user.sub };
  if (status) where.status = status;
  const [items, total] = await prisma.$transaction([
    prisma.booking.findMany({ where, include: includeBooking, orderBy: { startAt: 'desc' }, skip: (page - 1) * limit, take: limit }),
    prisma.booking.count({ where }),
  ]);
  return ok(res, items, 200, { page, limit, total, pages: Math.ceil(total / limit) });
}));

router.post('/', allowRoles('CUSTOMER'), validate(createBookingSchema), asyncHandler(async (req, res) => {
  const { carId, startAt, endAt, pickupAddress, dropoffAddress, passengerCount } = req.body;
  const car = await prisma.car.findUnique({ where: { id: carId } });
  if (!car || !car.available) throw new AppError(404, 'CAR_UNAVAILABLE', 'Автомобиль сейчас недоступен');
  if (passengerCount > car.passengerCapacity) throw new AppError(400, 'PASSENGER_LIMIT', `В автомобиле максимум ${car.passengerCapacity} пассажирских мест`);
  const overlap = await prisma.booking.findFirst({ where: { carId, status: { in: ['REQUESTED', 'CONFIRMED'] }, startAt: { lt: endAt }, endAt: { gt: startAt } } });
  if (overlap) throw new AppError(409, 'TIME_SLOT_TAKEN', 'На это время автомобиль уже забронирован или ожидает подтверждения');
  const hours = Math.ceil((endAt.getTime() - startAt.getTime()) / 3600000);
  const booking = await prisma.booking.create({ data: { customerId: req.user.sub, carId, startAt, endAt, pickupAddress, dropoffAddress, passengerCount, hours, totalPrice: hours * car.hourlyRate }, include: includeBooking });
  return ok(res, booking, 201);
}));

router.get('/:id', asyncHandler(async (req, res) => {
  const booking = await prisma.booking.findUnique({ where: { id: req.params.id }, include: includeBooking });
  if (!booking) throw new AppError(404, 'BOOKING_NOT_FOUND', 'Бронирование не найдено');
  const owns = booking.customerId === req.user.sub || (req.user.role === 'FLEET_MANAGER' && booking.car.managerId === req.user.sub);
  if (!owns) throw new AppError(403, 'NOT_OWNER', 'Это бронирование принадлежит другому клиенту');
  return ok(res, booking);
}));

router.patch('/:id', validate(updateBookingStatusSchema), asyncHandler(async (req, res) => {
  const booking = await prisma.booking.findUnique({ where: { id: req.params.id }, include: { car: true } });
  if (!booking) throw new AppError(404, 'BOOKING_NOT_FOUND', 'Бронирование не найдено');
  const nextStatus = req.body.status;
  if (req.user.role === 'CUSTOMER') {
    if (booking.customerId !== req.user.sub) throw new AppError(403, 'NOT_OWNER', 'Изменить можно только своё бронирование');
    if (nextStatus !== 'CANCELLED' || !['REQUESTED', 'CONFIRMED'].includes(booking.status)) throw new AppError(403, 'STATUS_FORBIDDEN', 'Клиент может отменить только ожидающее или подтверждённое бронирование');
  } else {
    if (booking.car.managerId !== req.user.sub) throw new AppError(403, 'NOT_OWNER', 'Бронирование принадлежит другому автопарку');
    const allowed = booking.status === 'REQUESTED' ? ['CONFIRMED', 'CANCELLED'] : booking.status === 'CONFIRMED' ? ['COMPLETED', 'CANCELLED'] : [];
    if (!allowed.includes(nextStatus)) throw new AppError(409, 'INVALID_STATUS_TRANSITION', 'Этот переход статуса недопустим');
  }
  const updated = await prisma.booking.update({ where: { id: booking.id }, data: { status: nextStatus }, include: includeBooking });
  return ok(res, updated);
}));

router.delete('/:id', asyncHandler(async (req, res) => {
  const booking = await prisma.booking.findUnique({ where: { id: req.params.id }, include: { car: true } });
  if (!booking) throw new AppError(404, 'BOOKING_NOT_FOUND', 'Бронирование не найдено');
  const customerOwns = booking.customerId === req.user.sub && booking.status === 'CANCELLED';
  const managerOwns = req.user.role === 'FLEET_MANAGER' && booking.car.managerId === req.user.sub && ['CANCELLED', 'COMPLETED'].includes(booking.status);
  if (!customerOwns && !managerOwns) throw new AppError(403, 'NOT_OWNER', 'Удалить можно только свою отменённую запись или завершённое бронирование своего автопарка');
  await prisma.booking.delete({ where: { id: booking.id } });
  return ok(res, { id: booking.id, message: 'Бронирование удалено' });
}));

module.exports = router;
