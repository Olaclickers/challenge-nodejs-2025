import { Injectable, OnModuleDestroy } from '@nestjs/common';
import Redis from 'ioredis';

export interface IRedisService {
  get(key: string): Promise<string | null>;
  setex(key: string, ttl: number, value: string): Promise<'OK'> | Promise<void>;
  del(key: string): Promise<number>;
}

@Injectable()
export class RedisService implements IRedisService, OnModuleDestroy {
  constructor(private readonly client: Redis) {}

  async get(key: string) {
    return this.client.get(key);
  }

  async setex(key: string, ttl: number, value: string) {
    return this.client.setex(key, ttl, value);
  }

  async del(key: string) {
    return this.client.del(key);
  }

  onModuleDestroy() {
    try {
      this.client.disconnect();
    } catch {
      return;
    }
  }
}
