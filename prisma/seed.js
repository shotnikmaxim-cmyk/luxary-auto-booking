require('dotenv').config();
const bcrypt = require('bcryptjs');
const prisma = require('../src/config/db');

async function main() {
  const email = process.env.SEED_MANAGER_EMAIL;
  const password = process.env.SEED_MANAGER_PASSWORD;
  if (!email || !password) throw new Error('SEED_MANAGER_EMAIL and SEED_MANAGER_PASSWORD must be set');
  const manager = await prisma.user.upsert({
    where: { email },
    update: { role: 'FLEET_MANAGER' },
    create: { name: 'LuxeDrive Fleet', email, passwordHash: await bcrypt.hash(password, 12), role: 'FLEET_MANAGER' },
  });
  const cars = [
    { make: 'Mercedes-Benz', model: 'S-Class', year: 2025, vehicleClass: 'FIRST_CLASS', city: 'Москва', description: 'Флагманский седан с индивидуальным климатом, массажными креслами и тишиной бизнес-лаунжа.', passengerCapacity: 3, luggageCapacity: 3, hourlyRate: 12500 },
    { make: 'BMW', model: '7 Series', year: 2025, vehicleClass: 'PREMIUM', city: 'Москва', description: 'Современный представительский седан для деловых встреч, трансфера и поездок по городу.', passengerCapacity: 3, luggageCapacity: 3, hourlyRate: 9800 },
    { make: 'Rolls-Royce', model: 'Ghost', year: 2024, vehicleClass: 'FIRST_CLASS', city: 'Москва', description: 'Просторный автомобиль для особых событий с безупречной посадкой и персональным водителем.', passengerCapacity: 3, luggageCapacity: 3, hourlyRate: 18500 },
    { make: 'Mercedes-Benz', model: 'V-Class', year: 2025, vehicleClass: 'LUXURY_VAN', city: 'Москва', description: 'Комфортный салон для семьи, делегации или небольшой команды с местом для багажа.', passengerCapacity: 6, luggageCapacity: 6, hourlyRate: 8900 },
    { make: 'Audi', model: 'A8 L', year: 2025, vehicleClass: 'BUSINESS', city: 'Москва', description: 'Сдержанный длиннобазный седан с мягким ходом для аэропорта и встреч без суеты.', passengerCapacity: 3, luggageCapacity: 3, hourlyRate: 8200 },
    { make: 'Lexus', model: 'LS 500', year: 2024, vehicleClass: 'PREMIUM', city: 'Москва', description: 'Тихий кожаный салон, плавный ход и внимательный водитель для комфортного маршрута.', passengerCapacity: 3, luggageCapacity: 3, hourlyRate: 9200 },
  ];
  for (const data of cars) {
    const existing = await prisma.car.findFirst({ where: { make: data.make, model: data.model, managerId: manager.id } });
    if (existing) await prisma.car.update({ where: { id: existing.id }, data });
    else await prisma.car.create({ data: { ...data, managerId: manager.id } });
  }
  console.log(`LuxeDrive fleet ready: ${cars.length} cars, manager ${email}`);
}

main().catch((error) => { console.error(error); process.exitCode = 1; }).finally(() => prisma.$disconnect());
