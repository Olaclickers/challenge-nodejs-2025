import { Test, TestingModule } from '@nestjs/testing';
import { OrdersCleanupService } from './orders-cleanup.service';
import { getModelToken } from '@nestjs/sequelize';
import { Order } from './entities/order.entity';
import { OrderItem } from './entities/order-item.entity';
import { SchedulerRegistry } from '@nestjs/schedule';
import { ConfigService } from '@nestjs/config';
import { Logger } from '@nestjs/common';

const cronState: {
  onTick?: () => Promise<void> | void;
  lastJob?: { start: jest.Mock };
} = {};

jest.mock('cron', () => ({
  CronJob: jest
    .fn()
    .mockImplementation((expr: unknown, onTick: () => unknown) => {
      cronState.onTick = onTick as () => Promise<void> | void;
      const job = { start: jest.fn() };
      cronState.lastJob = job;
      return job;
    }),
}));

describe('OrdersCleanupService', () => {
  let service: OrdersCleanupService;

  const orderModel = {
    findAll: jest.fn(),
    destroy: jest.fn(),
  };
  const itemModel = {
    destroy: jest.fn(),
  };
  const redis = { del: jest.fn() };
  const scheduler = { addCronJob: jest.fn() } as unknown as SchedulerRegistry;
  const config = {
    get: (key: string, def?: unknown) =>
      key === 'CRON_CLEANUP_ENABLED' ? 'false' : def,
  } as unknown as ConfigService;

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OrdersCleanupService,
        {
          provide: getModelToken(Order),
          useValue: orderModel as unknown as typeof Order,
        },
        {
          provide: getModelToken(OrderItem),
          useValue: itemModel as unknown as typeof OrderItem,
        },
        {
          provide: 'IRedisService',
          useValue: redis,
        },
        {
          provide: SchedulerRegistry,
          useValue: scheduler,
        },
        {
          provide: ConfigService,
          useValue: config,
        },
      ],
    }).compile();

    service = module.get(OrdersCleanupService);
  });

  it('returns zero when nothing to delete', async () => {
    orderModel.findAll.mockResolvedValueOnce([]);
    const res = await service.runCleanup();
    expect(res).toEqual({ deleted: 0 });
  });

  it('deletes stale orders and clears cache', async () => {
    orderModel.findAll.mockResolvedValueOnce([{ id: 1 }, { id: 2 }]);
    itemModel.destroy.mockResolvedValueOnce(2);
    orderModel.destroy.mockResolvedValueOnce(2);
    const res = await service.runCleanup();
    expect(res).toEqual({ deleted: 2 });
    expect(redis.del).toHaveBeenCalledWith('orders:active');
  });

  it('onModuleInit does nothing when disabled', async () => {
    const addCronJob = jest.fn();
    const schedulerLocal = {
      addCronJob,
    } as unknown as SchedulerRegistry;
    const configLocal = {
      get: (k: string) => (k === 'CRON_CLEANUP_ENABLED' ? 'false' : undefined),
    } as unknown as ConfigService;
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OrdersCleanupService,
        {
          provide: getModelToken(Order),
          useValue: orderModel as unknown as typeof Order,
        },
        {
          provide: getModelToken(OrderItem),
          useValue: itemModel as unknown as typeof OrderItem,
        },
        { provide: 'IRedisService', useValue: redis },
        { provide: SchedulerRegistry, useValue: schedulerLocal },
        { provide: ConfigService, useValue: configLocal },
      ],
    }).compile();
    const svc = module.get(OrdersCleanupService);
    svc.onModuleInit();
    expect(addCronJob).not.toHaveBeenCalled();
  });

  it('onModuleInit schedules job when enabled and handles errors', async () => {
    const addCronJob = jest.fn();
    const schedulerLocal = {
      addCronJob,
    } as unknown as SchedulerRegistry;
    const configLocal = {
      get: (k: string) => (k === 'CRON_CLEANUP_ENABLED' ? 'true' : undefined),
    } as unknown as ConfigService;
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OrdersCleanupService,
        {
          provide: getModelToken(Order),
          useValue: orderModel as unknown as typeof Order,
        },
        {
          provide: getModelToken(OrderItem),
          useValue: itemModel as unknown as typeof OrderItem,
        },
        { provide: 'IRedisService', useValue: redis },
        { provide: SchedulerRegistry, useValue: schedulerLocal },
        { provide: ConfigService, useValue: configLocal },
      ],
    }).compile();
    const svc = module.get<OrdersCleanupService>(OrdersCleanupService);
    const errorSpy = jest.spyOn(Logger.prototype, 'error').mockImplementation();
    jest.spyOn(svc, 'runCleanup').mockRejectedValue(new Error('boom'));
    svc.onModuleInit();
    expect(addCronJob).toHaveBeenCalled();
    expect(cronState.lastJob?.start).toHaveBeenCalled();
    await cronState.onTick?.();
    expect(errorSpy).toHaveBeenCalled();
  });
});
