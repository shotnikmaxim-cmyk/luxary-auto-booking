const schemas = {
  ApiError: { type: 'object', properties: { success: { type: 'boolean', example: false }, error: { type: 'object', properties: { code: { type: 'string' }, message: { type: 'string' }, details: { type: 'array', items: { type: 'object' } } } } } },
  User: { type: 'object', properties: { id: { type: 'string', format: 'uuid' }, name: { type: 'string' }, email: { type: 'string', format: 'email' }, role: { type: 'string', enum: ['CUSTOMER', 'FLEET_MANAGER'] }, createdAt: { type: 'string', format: 'date-time' } } },
  Tokens: { type: 'object', properties: { accessToken: { type: 'string' }, refreshToken: { type: 'string' }, tokenType: { type: 'string', example: 'Bearer' }, expiresIn: { type: 'string', example: '15m' } } },
  CarInput: { type: 'object', required: ['make', 'model', 'year', 'vehicleClass', 'city', 'description', 'passengerCapacity', 'luggageCapacity', 'hourlyRate'], properties: { make: { type: 'string' }, model: { type: 'string' }, year: { type: 'integer', minimum: 2000 }, vehicleClass: { type: 'string', enum: ['BUSINESS', 'PREMIUM', 'FIRST_CLASS', 'LUXURY_VAN'] }, city: { type: 'string' }, description: { type: 'string' }, passengerCapacity: { type: 'integer', minimum: 1 }, luggageCapacity: { type: 'integer', minimum: 0 }, hourlyRate: { type: 'integer', minimum: 1000 }, available: { type: 'boolean' } } },
  Car: { allOf: [{ $ref: '#/components/schemas/CarInput' }, { type: 'object', properties: { id: { type: 'string', format: 'uuid' }, managerId: { type: 'string', format: 'uuid' }, createdAt: { type: 'string', format: 'date-time' }, updatedAt: { type: 'string', format: 'date-time' } } }] },
  BookingInput: { type: 'object', required: ['carId', 'startAt', 'endAt', 'pickupAddress', 'dropoffAddress', 'passengerCount'], properties: { carId: { type: 'string', format: 'uuid' }, startAt: { type: 'string', format: 'date-time' }, endAt: { type: 'string', format: 'date-time' }, pickupAddress: { type: 'string' }, dropoffAddress: { type: 'string' }, passengerCount: { type: 'integer', minimum: 1, maximum: 12 } } },
  Booking: { type: 'object', properties: { id: { type: 'string', format: 'uuid' }, status: { type: 'string', enum: ['REQUESTED', 'CONFIRMED', 'CANCELLED', 'COMPLETED'] }, startAt: { type: 'string', format: 'date-time' }, endAt: { type: 'string', format: 'date-time' }, pickupAddress: { type: 'string' }, dropoffAddress: { type: 'string' }, passengerCount: { type: 'integer' }, hours: { type: 'integer' }, totalPrice: { type: 'integer' }, customerId: { type: 'string', format: 'uuid' }, carId: { type: 'string', format: 'uuid' }, car: { $ref: '#/components/schemas/Car' } } },
  PageMeta: { type: 'object', properties: { page: { type: 'integer' }, limit: { type: 'integer' }, total: { type: 'integer' }, pages: { type: 'integer' } } },
  Success: { type: 'object', properties: { success: { type: 'boolean', example: true }, data: {}, meta: { $ref: '#/components/schemas/PageMeta' } } },
};
schemas.CarPatch = { type: 'object', minProperties: 1, properties: schemas.CarInput.properties };

const schemasJson = { type: 'object', properties: { schema: { type: 'object' } } };
const jsonBody = (schema) => ({ required: true, content: { 'application/json': { schema } } });
const response = (description) => ({ description });
const idParam = { in: 'path', name: 'id', required: true, schema: { type: 'string', format: 'uuid' } };

const swagger = {
  openapi: '3.0.3',
  info: { title: 'LuxeDrive API', version: '1.0.0', description: 'API бронирования автомобилей бизнес- и премиум-класса с водителем. Передавайте access-токен в Authorization: Bearer <token>.' },
  servers: [{ url: '/api', description: 'Текущий сервер' }],
  tags: [
    { name: 'Auth', description: 'Регистрация, вход и токены' },
    { name: 'Cars', description: 'Каталог и управление автопарком' },
    { name: 'Bookings', description: 'Бронирования автомобилей' },
    { name: 'System', description: 'Состояние сервиса' },
  ],
  components: {
    securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } },
    schemas,
    responses: { Unauthorized: response('Требуется авторизация'), Forbidden: response('Недостаточно прав или нет владения ресурсом'), NotFound: response('Ресурс не найден'), ValidationError: { description: 'Ошибка валидации', content: { 'application/json': { schema: { $ref: '#/components/schemas/ApiError' } } } } },
    requestBodies: { JsonObject: jsonBody(schemasJson) },
  },
  paths: {
    '/': { get: { tags: ['System'], summary: 'Информация об API и ссылки на проверку состояния', responses: { 200: response('Название API, Swagger UI и healthcheck') } } },
    '/health': { get: { tags: ['System'], summary: 'Проверить API, PostgreSQL и Redis', responses: { 200: response('Все компоненты доступны'), 503: response('Есть недоступный компонент') } } },
    '/auth/register': { post: { tags: ['Auth'], summary: 'Зарегистрировать клиента', requestBody: jsonBody({ type: 'object', required: ['name', 'email', 'password'], properties: { name: { type: 'string', minLength: 2 }, email: { type: 'string', format: 'email' }, password: { type: 'string', minLength: 8 } } }), responses: { 201: response('Клиент и пара токенов созданы'), 400: response('Ошибка валидации'), 409: response('Email уже зарегистрирован') } } },
    '/auth/login': { post: { tags: ['Auth'], summary: 'Войти и получить пару токенов', requestBody: jsonBody({ type: 'object', required: ['email', 'password'], properties: { email: { type: 'string', format: 'email' }, password: { type: 'string' } } }), responses: { 200: response('Вход выполнен'), 401: response('Неверные учётные данные') } } },
    '/auth/refresh': { post: { tags: ['Auth'], summary: 'Обновить токены', requestBody: jsonBody({ type: 'object', required: ['refreshToken'], properties: { refreshToken: { type: 'string' } } }), responses: { 200: response('Токены обновлены'), 401: response('Refresh-токен истёк или отозван') } } },
    '/auth/logout': { post: { tags: ['Auth'], summary: 'Отозвать refresh-сессию', requestBody: jsonBody({ type: 'object', properties: { refreshToken: { type: 'string' } } }), responses: { 200: response('Сессия завершена') } } },
    '/auth/me': { get: { tags: ['Auth'], summary: 'Текущий пользователь', security: [{ bearerAuth: [] }], responses: { 200: response('Профиль клиента или менеджера'), 401: response('Требуется авторизация') } } },
    '/cars': {
      get: { tags: ['Cars'], summary: 'Каталог с фильтрами и пагинацией', parameters: [{ in: 'query', name: 'page', schema: { type: 'integer', minimum: 1 } }, { in: 'query', name: 'limit', schema: { type: 'integer', minimum: 1, maximum: 50 } }, { in: 'query', name: 'city', schema: { type: 'string' } }, { in: 'query', name: 'vehicleClass', schema: { type: 'string', enum: ['BUSINESS', 'PREMIUM', 'FIRST_CLASS', 'LUXURY_VAN'] } }, { in: 'query', name: 'passengers', schema: { type: 'integer' } }, { in: 'query', name: 'priceMax', schema: { type: 'integer' } }, { in: 'query', name: 'search', schema: { type: 'string' } }, { in: 'query', name: 'sort', schema: { type: 'string', enum: ['rate-asc', 'rate-desc', 'newest'] } }], responses: { 200: response('Список автомобилей и метаданные страницы'), 400: response('Некорректные фильтры') } },
      post: { tags: ['Cars'], summary: 'Добавить автомобиль (менеджер автопарка)', security: [{ bearerAuth: [] }], requestBody: jsonBody({ $ref: '#/components/schemas/CarInput' }), responses: { 201: response('Автомобиль добавлен'), 401: response('Требуется авторизация'), 403: response('Только менеджер автопарка'), 400: response('Ошибка валидации') } },
    },
    '/cars/{id}': {
      get: { tags: ['Cars'], summary: 'Получить карточку автомобиля', parameters: [idParam], responses: { 200: response('Автомобиль'), 404: response('Автомобиль не найден') } },
      patch: { tags: ['Cars'], summary: 'Изменить автомобиль автопарка менеджера', security: [{ bearerAuth: [] }], parameters: [idParam], requestBody: jsonBody({ $ref: '#/components/schemas/CarPatch' }), responses: { 200: response('Изменения сохранены'), 400: response('Ошибка валидации'), 403: response('Проверка владельца не пройдена'), 404: response('Автомобиль не найден') } },
      delete: { tags: ['Cars'], summary: 'Удалить автомобиль без активных броней', security: [{ bearerAuth: [] }], parameters: [idParam], responses: { 200: response('Автомобиль удалён'), 403: response('Проверка владельца не пройдена'), 404: response('Не найден'), 409: response('Есть активные бронирования') } },
    },
    '/bookings': {
      get: { tags: ['Bookings'], summary: 'Список своих бронирований или заявок автопарка', security: [{ bearerAuth: [] }], parameters: [{ in: 'query', name: 'page', schema: { type: 'integer', minimum: 1 } }, { in: 'query', name: 'limit', schema: { type: 'integer', minimum: 1, maximum: 50 } }, { in: 'query', name: 'status', schema: { type: 'string', enum: ['REQUESTED', 'CONFIRMED', 'CANCELLED', 'COMPLETED'] } }], responses: { 200: response('Список с метаданными страницы'), 401: response('Требуется авторизация') } },
      post: { tags: ['Bookings'], summary: 'Запросить бронирование (клиент)', security: [{ bearerAuth: [] }], requestBody: jsonBody({ $ref: '#/components/schemas/BookingInput' }), responses: { 201: response('Запрос создан; стоимость рассчитана сервером'), 400: response('Ошибка валидации'), 401: response('Требуется авторизация'), 403: response('Бронировать может клиент'), 409: response('Время уже занято') } },
    },
    '/bookings/{id}': {
      get: { tags: ['Bookings'], summary: 'Получить бронирование с проверкой владельца', security: [{ bearerAuth: [] }], parameters: [idParam], responses: { 200: response('Бронирование'), 403: response('Нет доступа'), 404: response('Не найдено') } },
      patch: { tags: ['Bookings'], summary: 'Отменить, подтвердить или завершить бронирование по роли', security: [{ bearerAuth: [] }], parameters: [idParam], requestBody: jsonBody({ type: 'object', required: ['status'], properties: { status: { type: 'string', enum: ['CONFIRMED', 'CANCELLED', 'COMPLETED'] } } }), responses: { 200: response('Статус изменён'), 403: response('Нет прав или владения'), 404: response('Не найдено'), 409: response('Переход статуса недопустим') } },
      delete: { tags: ['Bookings'], summary: 'Удалить отменённую или завершённую бронь', security: [{ bearerAuth: [] }], parameters: [idParam], responses: { 200: response('Бронь удалена'), 403: response('Нет доступа'), 404: response('Не найдено') } },
    },
  },
};

module.exports = swagger;
