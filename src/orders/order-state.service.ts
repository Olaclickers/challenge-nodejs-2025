import { Injectable } from '@nestjs/common';
import { Order, OrderStatus } from './entities/order.entity';

@Injectable()
export class OrderStateService {
  canAdvance(order: Order): boolean {
    return order.status !== OrderStatus.DELIVERED;
  }

  advance(order: Order): { deleted?: true } | Order {
    if (order.status === OrderStatus.INITIATED) {
      order.status = OrderStatus.SENT;
      return order;
    }

    if (order.status === OrderStatus.SENT) {
      return { deleted: true };
    }

    return order;
  }
}
