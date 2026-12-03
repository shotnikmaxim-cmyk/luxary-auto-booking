require('dotenv').config();
process.env.NODE_ENV = 'test';

jest.mock('../src/config/redis', () => require('./support/redis-mock'));

const prisma = require('../src/config/db');
const redis = require('../src/config/redis');

beforeAll(async () => {
  await prisma.$connect();
  if (redis.status === 'wait') await redis.connect();
});

beforeEach(async () => {
  await prisma.booking.deleteMany();
  await prisma.car.deleteMany();
  await prisma.user.deleteMany();
  await redis.flushdb();
});

afterAll(async () => {
  await prisma.$disconnect();
  if (redis.status === 'ready') await redis.quit();
});
