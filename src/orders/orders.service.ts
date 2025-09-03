import { Injectable, NotFoundException, Inject } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Order, OrderStatus } from './entities/order.entity';
import { OrderItem } from './entities/order-item.entity';
import { CreateOrderDto } from './dto/create-order.dto';
import { Op } from 'sequelize';
import { I_REDIS_SERVICE } from '../common/redis/redis.module';
import { IRedisService } from '../common/redis/redis.service';
import { OrderStateService } from './order-state.service';

@Injectable()
export class OrdersService {
  constructor(
    @InjectModel(Order) private orderModel: typeof Order,
    @InjectModel(OrderItem) private itemModel: typeof OrderItem,
    @Inject(I_REDIS_SERVICE) private readonly redisClient: IRedisService,
    private readonly orderState: OrderStateService,
  ) {}

  async listActive() {
    const cacheKey = 'orders:active';
    const cached = await this.redisClient.get(cacheKey);
    if (cached) return JSON.parse(cached) as Order[];

    const orders = await this.orderModel.findAll({
      where: { status: { [Op.ne]: OrderStatus.DELIVERED } },
      include: [OrderItem],
    });

    await this.redisClient.setex(cacheKey, 30, JSON.stringify(orders));
    return orders;
  }

  async create(data: CreateOrderDto) {
    const order = this.orderModel.build({ clientName: data.clientName });
    await order.save();

    const itemsPayload = data.items.map((i) => ({
      description: i.description,
      quantity: i.quantity,
      unitPrice: i.unitPrice,
      orderId: order.id,
    }));

    const itemInstances = itemsPayload.map((p) => this.itemModel.build(p));
    await Promise.all(itemInstances.map((inst) => inst.save()));

    await this.redisClient.del('orders:active');
    return this.orderModel.findByPk(order.id, { include: [OrderItem] });
  }

  async advance(id: number) {
    const order = await this.orderModel.findByPk(id);
    if (!order) throw new NotFoundException('Order not found');

    const result = this.orderState.advance(order);

    if ((result as { deleted?: true }).deleted) {
      await this.itemModel.destroy({ where: { orderId: order.id } });
      await order.destroy();
      await this.redisClient.del('orders:active');
      return { deleted: true };
    }

    await (result as Order).save();
    await this.redisClient.del('orders:active');
    return result as Order;
  }

  async findOne(id: number) {
    const order = await this.orderModel.findByPk(id, { include: [OrderItem] });
    if (!order) throw new NotFoundException('Order not found');
    return order;
  }
}
