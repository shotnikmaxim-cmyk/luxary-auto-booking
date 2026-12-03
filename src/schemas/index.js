const { z } = require('zod');

const email = z.string().trim().email().max(254).transform((value) => value.toLowerCase());
const password = z.string().min(8).max(72);
const registerSchema = z.object({ name: z.string().trim().min(2).max(80), email, password });
const loginSchema = z.object({ email, password: z.string().min(1).max(72) });
const carFields = {
  make: z.string().trim().min(2).max(60),
  model: z.string().trim().min(1).max(80),
  year: z.coerce.number().int().min(2000).max(new Date().getFullYear() + 1),
  vehicleClass: z.enum(['BUSINESS', 'PREMIUM', 'FIRST_CLASS', 'LUXURY_VAN']),
  city: z.string().trim().min(2).max(80),
  description: z.string().trim().min(20).max(1000),
  passengerCapacity: z.coerce.number().int().min(1).max(12),
  luggageCapacity: z.coerce.number().int().min(0).max(12),
  hourlyRate: z.coerce.number().int().min(1000).max(500000),
  available: z.boolean().optional(),
};
const createCarSchema = z.object(carFields);
const updateCarSchema = z.object(Object.fromEntries(Object.entries(carFields).map(([key, value]) => [key, value.optional()]))).refine((data) => Object.keys(data).length > 0, 'Укажите хотя бы одно поле');
const listCarsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(9),
  city: z.string().trim().max(80).optional(),
  vehicleClass: z.enum(['BUSINESS', 'PREMIUM', 'FIRST_CLASS', 'LUXURY_VAN']).optional(),
  passengers: z.coerce.number().int().min(1).max(12).optional(),
  priceMax: z.coerce.number().int().min(1000).optional(),
  search: z.string().trim().max(100).optional(),
  sort: z.enum(['rate-asc', 'rate-desc', 'newest']).default('rate-asc'),
});
const createBookingSchema = z.object({
  carId: z.string().uuid(),
  startAt: z.coerce.date(),
  endAt: z.coerce.date(),
  pickupAddress: z.string().trim().min(5).max(180),
  dropoffAddress: z.string().trim().min(5).max(180),
  passengerCount: z.coerce.number().int().min(1).max(12),
}).superRefine((data, ctx) => {
  const duration = data.endAt.getTime() - data.startAt.getTime();
  if (data.startAt <= new Date()) ctx.addIssue({ code: 'custom', path: ['startAt'], message: 'Время подачи должно быть в будущем' });
  if (duration < 2 * 60 * 60 * 1000 || duration > 24 * 60 * 60 * 1000) ctx.addIssue({ code: 'custom', path: ['endAt'], message: 'Продолжительность — от 2 до 24 часов' });
});
const updateBookingStatusSchema = z.object({ status: z.enum(['CONFIRMED', 'CANCELLED', 'COMPLETED']) });
const listBookingsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
  status: z.enum(['REQUESTED', 'CONFIRMED', 'CANCELLED', 'COMPLETED']).optional(),
});

module.exports = { registerSchema, loginSchema, createCarSchema, updateCarSchema, listCarsQuerySchema, createBookingSchema, updateBookingStatusSchema, listBookingsQuerySchema };
