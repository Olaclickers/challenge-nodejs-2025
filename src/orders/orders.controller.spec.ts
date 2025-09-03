import { Test, TestingModule } from '@nestjs/testing';
import { OrdersController } from './orders.controller';
import { OrdersService } from './orders.service';

describe('OrdersController', () => {
  let controller: OrdersController;
  const serviceMock = {
    listActive: jest.fn().mockResolvedValue([{ id: 1 }]),
    create: jest.fn().mockResolvedValue({ id: 1 }),
    advance: jest.fn().mockResolvedValue({ id: 1 }),
    findOne: jest.fn().mockResolvedValue({ id: 1 }),
  } as unknown as OrdersService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [OrdersController],
      providers: [{ provide: OrdersService, useValue: serviceMock }],
    }).compile();

    controller = module.get<OrdersController>(OrdersController);
  });

  it('list calls service', async () => {
    const res = await controller.list();
    expect(res).toEqual([{ id: 1 }]);
  });

  it('create calls service', async () => {
    const dto = {
      clientName: 'c',
      items: [],
    } as unknown as import('./dto/create-order.dto').CreateOrderDto;
    const res = await controller.create(dto);
    expect(res).toEqual({ id: 1 });
  });

  it('advance calls service', async () => {
    const res = await controller.advance(1);
    expect(res).toEqual({ id: 1 });
  });

  it('getOne calls service', async () => {
    const res = await controller.getOne(1);
    expect(res).toEqual({ id: 1 });
  });
});
