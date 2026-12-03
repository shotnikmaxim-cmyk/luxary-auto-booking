const app = require('./app');
const config = require('./config');
const prisma = require('./config/db');
const redis = require('./config/redis');

async function start() {
  await prisma.$connect();
  await redis.connect();
  const server = app.listen(config.port, () => console.log(`LuxeDrive API работает на порту ${config.port}`));
  const shutdown = async () => {
    server.close(async () => {
      await Promise.allSettled([prisma.$disconnect(), redis.quit()]);
      process.exit(0);
    });
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

start().catch((error) => {
  console.error('Не удалось запустить приложение:', error);
  process.exit(1);
});
