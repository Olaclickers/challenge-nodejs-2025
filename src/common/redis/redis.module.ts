import { Module, Provider } from '@nestjs/common';
import Redis from 'ioredis';
import { ConfigService, ConfigModule } from '@nestjs/config';
import { RedisService } from './redis.service';

const REDIS_CLIENT = 'REDIS_CLIENT';
export const I_REDIS_SERVICE = 'IRedisService';

const redisClientProvider: Provider = {
  provide: REDIS_CLIENT,
  useFactory: (config: ConfigService) => {
    const client = new Redis({
      host: config.get('REDIS_HOST', process.env.REDIS_HOST || 'localhost'),
      port: +(config.get('REDIS_PORT', process.env.REDIS_PORT) || 6379),
    });

    client.on('error', () => {});
    return client;
  },
  inject: [ConfigService],
};

@Module({
  imports: [ConfigModule],
  providers: [
    redisClientProvider,
    {
      provide: RedisService,
      useFactory: (client: Redis) => new RedisService(client),
      inject: [REDIS_CLIENT],
    },
    {
      provide: I_REDIS_SERVICE,
      useExisting: RedisService,
    },
  ],
  exports: [RedisService, I_REDIS_SERVICE],
})
export class RedisModule {}
