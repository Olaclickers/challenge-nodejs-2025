# OlaClick Backend - NestJS Challenge

API de órdenes construida con NestJS 11, Sequelize (PostgreSQL) y Redis. Versionado v1, validación y Swagger.

## Ejecutar con Docker o Docker Compose

Opción A: Docker Compose (recomendado)

```bash
docker-compose up --build
```

Esto levanta:

- app en <http://localhost:3000>
- PostgreSQL en localhost:5432 (db: orders_db, user/pass: postgres)
- Redis en localhost:6379

Variables de entorno relevantes (ya provistas en docker-compose.yml):

- DB_HOST, DB_PORT, DB_USER, DB_PASS, DB_NAME
- REDIS_HOST, REDIS_PORT
- CRON_CLEANUP_ENABLED (default true)
- CRON_CLEANUP_EXPR (default cada hora)

Opción B: Docker solo para la app (requiere DB y Redis accesibles)

```bash
docker build -t orders-api .
docker run -p 3000:3000 \
  -e DB_HOST=localhost -e DB_PORT=5432 \
  -e DB_USER=postgres -e DB_PASS=postgres -e DB_NAME=orders_db \
  -e REDIS_HOST=localhost -e REDIS_PORT=6379 \
  orders-api
```

## Probar endpoints

Swagger UI

- Abrir: <http://localhost:3000/v1/docs>

cURL

- Listar órdenes activas

```bash
curl -s http://localhost:3000/v1/orders
```

- Crear orden

```bash
curl -s -X POST http://localhost:3000/v1/orders \
  -H "Content-Type: application/json" \
  -d '{
    "clientName": "John",
    "items": [
      { "description": "Item A", "quantity": 2, "unitPrice": 10.5 }
    ]
  }'
```

- Avanzar estado

```bash
curl -s -X POST http://localhost:3000/v1/orders/1/advance
```

- Obtener una orden

```bash
curl -s http://localhost:3000/v1/orders/1
```

Postman

- Importar manualmente los endpoints anteriores o usar la colección Swagger (Export desde /v1/docs).


## Endpoints (v1)

- GET /v1/orders
- POST /v1/orders
- POST /v1/orders/:id/advance
- GET /v1/orders/:id
- Swagger: /v1/docs

## Consideraciones técnicas

- Stack
  - NestJS 11, @nestjs/sequelize + sequelize-typescript
  - PostgreSQL (pg), Redis (ioredis)
  - Validación (class-validator/transformer), Swagger (@nestjs/swagger)
  - Versionado por URI (v1)

- Capa de datos
  - Modelos: Order y OrderItem con Sequelize; timestamps en Order
  - Auto-migración de modelos activada (autoLoadModels)

- Caché
  - Redis para cachear GET /orders (clave: orders:active, TTL 30s)

- Manejo de errores
  - Filtro global AllExceptionsFilter para dar formato homogéneo

- Validaciones
  - ValidationPipe global con whitelist + transform

- Swagger
  - Documentación en /v1/docs con descripciones en DTOs y endpoints

- Jobs programados
  - Limpieza de órdenes obsoletas con @nestjs/schedule (cron)
  - Configurable por CRON_CLEANUP_ENABLED y CRON_CLEANUP_EXPR

- Tests
  - Jest unit tests con alta cobertura efectiva

- Desarrollo local sin Docker

```bash
npm install

npm run start:dev
```

Variables de entorno locales

```bash
cp .env.example .env
# Edita si necesitas cambiar credenciales locales
```

## Troubleshooting

- Error de tipos CronJob: asegurar cron=4.3.0 para alinear con @nestjs/schedule.
- Conexión a DB: validar variables DB_* y que el contenedor postgres esté iniciado.

## ¿Cómo desacoplarías la lógica de negocio del framework NestJS?

### Guía: refactor a arquitectura limpia (Clean/Hexagonal)

Objetivo

- Desacoplar la lógica de negocio del framework y de las herramientas (Nest, Sequelize, Redis), facilitando testeo y evolución.

Capas y límites

- Dominio (puro TypeScript)
  - Entidades y reglas (Order, OrderItem, OrderStatus).
  - Errores de dominio o Result/Either (sin HttpException).
- Aplicación (casos de uso)
  - CreateOrder, AdvanceOrder, ListActiveOrders, GetOrderById, CleanupStaleOrders.
  - Dependen de puertos (interfaces): OrderRepository, CachePort, UnitOfWork, Clock/IdGenerator.
- Infraestructura (adaptadores)
  - SequelizeOrderRepository, RedisCacheAdapter, SchedulerAdapter.
  - Mapeo ORM ↔ dominio y detalles técnicos.
- Interfaz (delivery)
  - Controllers/Dtos/Validación/Swagger; traducen dominio ↔ HTTP.

Mapeo desde el proyecto actual

- OrderStateService → reglas de Dominio.
- OrdersService → dividir en casos de uso (Aplicación).
- Modelos Sequelize y RedisService → adaptadores en Infraestructura.
- OrdersCleanupService → caso de uso Cleanup + adaptador de Scheduler.
- Controllers Nest → permanecen, ahora invocan casos de uso.

Estructura de carpetas propuesta

```text
src/
  domain/orders/              # entidades, VOs, reglas, errores
  application/orders/         # use-cases y puertos (interfaces)
  infrastructure/persistence  # sequelize models + repos
  infrastructure/cache        # redis adapter
  infrastructure/scheduler    # job que invoca use-case
  interface/http              # controllers, dtos, filters
```

Plan incremental (sin romper API)

1) Crear dominion/orders con reglas de estado y entidades.
2) Crear application/orders con puertos y casos de uso.
3) Implementar OrderRepository (Sequelize) y CachePort (Redis) en infra.
4) Reemplazar OrdersService por casos de uso: el controller inyecta y llama use-cases.
5) Mover limpieza a use-case y conectar el job del scheduler.

Inyección de dependencias (idea)

```ts
// tokens.ts
export const TOKENS = {
  ORDER_REPOSITORY: Symbol('ORDER_REPOSITORY'),
  CACHE_PORT: Symbol('CACHE_PORT'),
  UOW: Symbol('UOW'),
};
```

Pruebas

- Dominio y casos de uso: unit tests sin Nest ni DB/Redis.
- Infraestructura: integración (repos Sequelize, Redis adapter).
- HTTP: controller specs o e2e manteniendo contratos.

Criterios de finalización

- Controladores sin lógica de negocio; orquestan casos de uso.
- Dominio y aplicación sin dependencias de Nest/Sequelize/Redis.
- Tests rápidos en dominio/aplicación; integración sólo donde aporta valor.

## ¿Cómo escalarías esta API para soportar miles de órdenes concurrentes?

### Escalabilidad: miles de órdenes concurrentes

- Plataforma y procesos
  - Instancias stateless detrás de un balanceador; Kubernetes con HPA por CPU/RPS/latencia p95.
  - `@nestjs/platform-fastify` para mejorar throughput.
  - Timeouts, reintentos y circuit breakers; rate limiting por IP/API key.

- Base de datos (PostgreSQL)
  - Pooling en Sequelize y PgBouncer en modo transaction.
  - Índices: (status, updatedAt) o parcial para activos; (status, createdAt) y (status, updatedAt) para limpieza.
  - Avance de estado atómico con `UPDATE ... WHERE id=? AND status=? RETURNING *` para evitar carreras.
  - Transacciones cortas (READ COMMITTED); particionado/archivado por fecha si crece.

- Caché (Redis)
  - Cache-aside en GET con TTL corto; invalidación en writes.
  - Invalida multi-réplica con Pub/Sub; Redis Cluster/Sentinel para HA.

- Mensajería y trabajo asíncrono
  - Colas para tareas no críticas (RabbitMQ/Kafka/SQS).
  - Outbox pattern para publicar eventos de forma consistente.
  - Job de limpieza por lotes y paginado, fuera del hot-path.

- Contrato de API
  - Idempotency-Key en POST para evitar duplicados bajo reintentos.
  - Paginación por cursor y límites razonables en listados.
  - Validación eficiente en el borde.

- Código y acceso a datos
  - Evitar N+1; seleccionar columnas necesarias y joins controlados.
  - CQRS ligero para separar lectura cacheada de escritura.
  - Materializar `is_active` para índices más selectivos si aplica.

- Observabilidad y fiabilidad
  - Métricas RED, tracing con OpenTelemetry y logs JSON con request-id.
  - Healthchecks liveness/readiness; backpressure y límites de concurrencia por proceso.

- Seguridad y operaciones
  - Gestión de secretos segura; despliegues rolling y alertas sobre SLO (p95, error rate).

## ¿Qué ventajas ofrece Redis en este caso y qué alternativas considerarías?

### Redis: ventajas y alternativas

Ventajas

- Cache de baja latencia para GET de órdenes activas con TTL y claves simples.
- Invalidación sencilla: borrar `orders:active` en create/advance; con Pub/Sub se sincroniza entre réplicas.
- TTL nativo: útil para claves efímeras (Idempotency-Key en POST, rate limiting).
- Estructuras de datos útiles: sets/hashes/streams y locks distribuidos (usar redlock con cuidado).
- Alta disponibilidad y escala: Cluster o Sentinel, alto throughput en lectura.

Patrones que habilita

- Cache-aside con TTL corto e invalidación en writes.
- Idempotencia: almacenar Idempotency-Key con TTL para POST.
- Rate limiting: token bucket/leaky bucket en Redis.
- Locks distribuidos: prevenir dobles "advance" bajo alta concurrencia.

Trade-offs

- Complejidad de invalidación y coherencia eventual (datos "stale").
- Coste de memoria y operación de un componente adicional (HA, monitoreo, backups si aplica).
- Necesidad de anti-stampede (TTL aleatorio, jitter, request coalescing).

Alternativas

- Memcached: cache puro en memoria, muy rápido.
  - Pros: simplicidad; latencia baja.
  - Contras: sin persistencia, sin Pub/Sub, menos estructuras.
- Cache en memoria por instancia (LRU): sin dependencia externa.
  - Pros: ultra-rápido; simple.
  - Contras: inconsistente entre réplicas; se pierde al reiniciar.
- PostgreSQL optimizado: índices adecuados, materializar `is_active`, réplicas de lectura.
  - Pros: coherencia fuerte; menos moving parts.
  - Contras: mayor latencia que Redis; presión sobre la DB.
- KeyDB/Dragonfly: reemplazos compatibles con protocolo Redis.
  - Pros: rendimiento y multihilo.
  - Contras: ecosistema menos maduro.
- Mensajería dedicada (RabbitMQ/Kafka/SQS) para colas/eventos; idempotencia en DB.
  - Pros: fiabilidad y semánticas de entrega.
  - Contras: más complejidad operativa.

Recomendación pragmática

- Mantener Redis para cache, idempotencia y rate limiting.
- Añadir Pub/Sub para invalidación entre réplicas si escalas horizontalmente.
- Fortalecer la DB: índices por estado/fecha y operaciones atómicas en "advance".
