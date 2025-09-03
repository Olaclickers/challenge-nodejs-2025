import { Test, TestingModule } from '@nestjs/testing';
import { OrdersService } from './orders.service';
import { getModelToken } from '@nestjs/sequelize';
import { Order } from './entities/order.entity';
import { OrderItem } from './entities/order-item.entity';
import { OrderStateService } from './order-state.service';

describe('OrdersService', () => {
  let service: OrdersService;
  let stateSvc: { advance: jest.Mock };

  type MockOrderModel = {
    findAll: jest.Mock;
    findByPk: jest.Mock;
    build: jest.Mock;
  };
  const mockOrderModel: MockOrderModel = {
    findAll: jest.fn(),
    findByPk: jest.fn(),
    build: jest.fn(),
  };

  type MockItemModel = {
    build: jest.Mock;
    destroy: jest.Mock;
  };
  const mockItemModel: MockItemModel = {
    build: jest.fn(),
    destroy: jest.fn(),
  };

  type MockRedis = {
    get: jest.Mock;
    setex: jest.Mock;
    del: jest.Mock;
  };
  const mockRedis: MockRedis = {
    get: jest.fn(),
    setex: jest.fn(),
    del: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OrdersService,
        {
          provide: getModelToken(Order),
          useValue: mockOrderModel as unknown as typeof Order,
        },
        {
          provide: getModelToken(OrderItem),
          useValue: mockItemModel as unknown as typeof OrderItem,
        },
        { provide: 'IRedisService', useValue: mockRedis },
        { provide: OrderStateService, useValue: { advance: jest.fn() } },
      ],
    }).compile();

    service = module.get<OrdersService>(OrdersService);
    stateSvc = module.get<{ advance: jest.Mock }>(OrderStateService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('listActive returns cached when available', async () => {
    mockRedis.get.mockResolvedValueOnce(JSON.stringify([{ id: 1 }]));
    const res = await service.listActive();
    expect(res).toEqual([{ id: 1 }]);
  });

  it('create stores order and invalidates cache', async () => {
    mockOrderModel.build.mockReturnValueOnce({
      save: jest.fn().mockResolvedValue({ id: 10 }),
      id: 10,
    });
    mockItemModel.build.mockReturnValue({
      save: jest.fn().mockResolvedValue({}),
    });
    mockOrderModel.findByPk.mockResolvedValueOnce({
      id: 10,
      items: [],
    });
    const dto: import('./dto/create-order.dto').CreateOrderDto = {
      clientName: 'c',
      items: [],
    } as unknown as import('./dto/create-order.dto').CreateOrderDto;
    const res = await service.create(dto);
    expect(res).toEqual({ id: 10, items: [] });
    expect(mockRedis.del).toHaveBeenCalledWith('orders:active');
  });

  it('advance deletes when SENT', async () => {
    stateSvc.advance.mockReturnValue({ deleted: true });
    mockOrderModel.findByPk.mockResolvedValueOnce({
      id: 5,
      status: 'sent',
      destroy: jest.fn().mockResolvedValue({}),
    });
    const res = await service.advance(5);
    expect(res).toEqual({ deleted: true });
  });

  it('listActive queries DB when cache empty and caches result', async () => {
    mockRedis.get.mockResolvedValueOnce(null);
    mockOrderModel.findAll.mockResolvedValueOnce([{ id: 2 }] as any);
    const res = await service.listActive();
    expect(res).toEqual([{ id: 2 }]);
    expect(mockRedis.setex).toHaveBeenCalledWith(
      'orders:active',
      30,
      JSON.stringify([{ id: 2 }]),
    );
  });

  it('advance updates from initiated to sent', async () => {
    const save = jest.fn().mockResolvedValue({});
    mockOrderModel.findByPk.mockResolvedValueOnce({
      id: 7,
      status: 'initiated',
      save,
    });
    stateSvc.advance.mockReturnValue({ id: 7, status: 'sent', save } as any);
    const res = await service.advance(7);
    expect(save).toHaveBeenCalled();
    expect(res).toEqual({ id: 7, status: 'sent', save });
  });

  it('findOne throws when not found', async () => {
    mockOrderModel.findByPk.mockResolvedValueOnce(null);
    await expect(service.findOne(999)).rejects.toBeDefined();
  });
});
