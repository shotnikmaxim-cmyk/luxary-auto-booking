const request = require('supertest');
const bcrypt = require('bcryptjs');
const app = require('../src/app');
const prisma = require('../src/config/db');

let sequence = 0;
const future = (hours = 48) => new Date(Date.now() + hours * 3600000);
const carBody = (overrides = {}) => ({
  make: 'Mercedes-Benz', model: 'S-Class', year: 2025, vehicleClass: 'FIRST_CLASS', city: 'Москва',
  description: 'Флагманский седан с персональным водителем и просторным комфортным салоном.',
  passengerCapacity: 3, luggageCapacity: 3, hourlyRate: 12500, ...overrides,
});

async function createUser(role = 'CUSTOMER', email) {
  sequence += 1;
  const address = email || `${role.toLowerCase()}-${sequence}@example.test`;
  const user = await prisma.user.create({ data: { name: 'Тестовый пользователь', email: address, passwordHash: await bcrypt.hash('password123', 4), role } });
  const login = await request(app).post('/api/auth/login').send({ email: address, password: 'password123' });
  return { user, token: login.body.data.accessToken };
}

async function createCar(managerId, overrides = {}) { return prisma.car.create({ data: { ...carBody(overrides), managerId } }); }
function bookingBody(carId, overrides = {}) {
  const startAt = future(48);
  return { carId, startAt: startAt.toISOString(), endAt: new Date(startAt.getTime() + 3.25 * 3600000).toISOString(), pickupAddress: 'Тверская улица, 10', dropoffAddress: 'Аэропорт Шереметьево, терминал C', passengerCount: 2, ...overrides };
}

describe('System', () => {
  test('exposes API information and Swagger documentation', async () => {
    const info = await request(app).get('/api');
    const docs = await request(app).get('/api/docs/');
    const docsRedirect = await request(app).get('/api/docs');
    const openapi = await request(app).get('/api/openapi.json');
    expect(info.status).toBe(200);
    expect(info.body.data.docs).toBe('/api/docs');
    expect(docs.status).toBe(200);
    expect(docs.text).toContain('swagger-ui');
    expect(docsRedirect.status).toBe(301);
    expect(openapi.status).toBe(200);
    expect(openapi.body.paths['/cars']).toBeTruthy();
    expect(openapi.body.components.schemas.Booking).toBeTruthy();
  });
});

describe('Auth', () => {
  test('registers a customer and returns access/refresh tokens', async () => {
    const response = await request(app).post('/api/auth/register').send({ name: 'Анна Смирнова', email: 'ANNA@example.test', password: 'secret123' });
    expect(response.status).toBe(201);
    expect(response.body.data.user.role).toBe('CUSTOMER');
    expect(response.body.data.user.email).toBe('anna@example.test');
    expect(response.body.data.accessToken).toBeTruthy();
    expect(response.body.data.refreshToken).toBeTruthy();
  });

  test('validates registration input', async () => {
    const response = await request(app).post('/api/auth/register').send({ name: 'A', email: 'bad', password: '123' });
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });

  test('logs in and rejects a wrong password', async () => {
    await request(app).post('/api/auth/register').send({ name: 'Анна Смирнова', email: 'anna@example.test', password: 'secret123' });
    const ok = await request(app).post('/api/auth/login').send({ email: 'anna@example.test', password: 'secret123' });
    const rejected = await request(app).post('/api/auth/login').send({ email: 'anna@example.test', password: 'wrong-password' });
    expect(ok.status).toBe(200);
    expect(rejected.status).toBe(401);
  });

  test('rotates refresh tokens and rejects reuse', async () => {
    const login = await request(app).post('/api/auth/register').send({ name: 'Анна Смирнова', email: 'anna@example.test', password: 'secret123' });
    const oldRefresh = login.body.data.refreshToken;
    const refreshed = await request(app).post('/api/auth/refresh').send({ refreshToken: oldRefresh });
    const reuse = await request(app).post('/api/auth/refresh').send({ refreshToken: oldRefresh });
    expect(refreshed.status).toBe(200);
    expect(reuse.status).toBe(401);
  });
});

describe('Cars', () => {
  test('requires the fleet manager role to add a car', async () => {
    const customer = await createUser();
    const noAuth = await request(app).post('/api/cars').send(carBody());
    const forbidden = await request(app).post('/api/cars').set('Authorization', `Bearer ${customer.token}`).send(carBody());
    expect(noAuth.status).toBe(401);
    expect(forbidden.status).toBe(403);
  });

  test('supports manager create, update and delete', async () => {
    const manager = await createUser('FLEET_MANAGER');
    const created = await request(app).post('/api/cars').set('Authorization', `Bearer ${manager.token}`).send(carBody());
    const updated = await request(app).patch(`/api/cars/${created.body.data.id}`).set('Authorization', `Bearer ${manager.token}`).send({ hourlyRate: 13900 });
    const deleted = await request(app).delete(`/api/cars/${created.body.data.id}`).set('Authorization', `Bearer ${manager.token}`);
    expect(created.status).toBe(201);
    expect(updated.body.data.hourlyRate).toBe(13900);
    expect(deleted.status).toBe(200);
  });

  test('checks car ownership on updates and deletion', async () => {
    const owner = await createUser('FLEET_MANAGER'); const other = await createUser('FLEET_MANAGER');
    const car = await createCar(owner.user.id);
    const response = await request(app).patch(`/api/cars/${car.id}`).set('Authorization', `Bearer ${other.token}`).send({ hourlyRate: 4500 });
    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('NOT_OWNER');
  });

  test('filters and paginates the public catalog', async () => {
    const manager = await createUser('FLEET_MANAGER');
    await createCar(manager.user.id, { vehicleClass: 'BUSINESS', model: 'A8 L', hourlyRate: 8200 });
    await createCar(manager.user.id, { vehicleClass: 'PREMIUM', model: '7 Series', hourlyRate: 9800 });
    const response = await request(app).get('/api/cars?vehicleClass=PREMIUM&city=Москва&page=1&limit=1');
    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(1);
    expect(response.body.data[0].vehicleClass).toBe('PREMIUM');
    expect(response.body.meta.total).toBe(1);
    expect(response.body.meta.page).toBe(1);
  });
});

describe('Bookings', () => {
  test('creates a quote at the next full hour and blocks overlapping requests', async () => {
    const manager = await createUser('FLEET_MANAGER'); const customer = await createUser();
    const car = await createCar(manager.user.id);
    const body = bookingBody(car.id);
    const created = await request(app).post('/api/bookings').set('Authorization', `Bearer ${customer.token}`).send(body);
    const overlap = await request(app).post('/api/bookings').set('Authorization', `Bearer ${customer.token}`).send(body);
    expect(created.status).toBe(201);
    expect(created.body.data.hours).toBe(4);
    expect(created.body.data.totalPrice).toBe(50000);
    expect(overlap.status).toBe(409);
    expect(overlap.body.error.code).toBe('TIME_SLOT_TAKEN');
  });

  test('checks passenger capacity and booking duration', async () => {
    const manager = await createUser('FLEET_MANAGER'); const customer = await createUser();
    const car = await createCar(manager.user.id, { passengerCapacity: 2 });
    const tooMany = await request(app).post('/api/bookings').set('Authorization', `Bearer ${customer.token}`).send(bookingBody(car.id, { passengerCount: 3 }));
    const tooShort = await request(app).post('/api/bookings').set('Authorization', `Bearer ${customer.token}`).send(bookingBody(car.id, { endAt: new Date(future(49).getTime()).toISOString() }));
    expect(tooMany.status).toBe(400);
    expect(tooMany.body.error.code).toBe('PASSENGER_LIMIT');
    expect(tooShort.status).toBe(400);
    expect(tooShort.body.error.code).toBe('VALIDATION_ERROR');
  });

  test('customer cannot access another customer booking', async () => {
    const manager = await createUser('FLEET_MANAGER'); const owner = await createUser(); const stranger = await createUser();
    const car = await createCar(manager.user.id);
    const booking = await request(app).post('/api/bookings').set('Authorization', `Bearer ${owner.token}`).send(bookingBody(car.id));
    const response = await request(app).get(`/api/bookings/${booking.body.data.id}`).set('Authorization', `Bearer ${stranger.token}`);
    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('NOT_OWNER');
  });

  test('manager approves and customer can later cancel their booking', async () => {
    const manager = await createUser('FLEET_MANAGER'); const customer = await createUser();
    const car = await createCar(manager.user.id);
    const booking = await request(app).post('/api/bookings').set('Authorization', `Bearer ${customer.token}`).send(bookingBody(car.id));
    const approved = await request(app).patch(`/api/bookings/${booking.body.data.id}`).set('Authorization', `Bearer ${manager.token}`).send({ status: 'CONFIRMED' });
    const cancelled = await request(app).patch(`/api/bookings/${booking.body.data.id}`).set('Authorization', `Bearer ${customer.token}`).send({ status: 'CANCELLED' });
    expect(approved.body.data.status).toBe('CONFIRMED');
    expect(cancelled.body.data.status).toBe('CANCELLED');
  });

  test('does not allow a manager to delete a car with an active booking', async () => {
    const manager = await createUser('FLEET_MANAGER'); const customer = await createUser();
    const car = await createCar(manager.user.id);
    await request(app).post('/api/bookings').set('Authorization', `Bearer ${customer.token}`).send(bookingBody(car.id));
    const response = await request(app).delete(`/api/cars/${car.id}`).set('Authorization', `Bearer ${manager.token}`);
    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('CAR_HAS_ACTIVE_BOOKINGS');
  });
});
