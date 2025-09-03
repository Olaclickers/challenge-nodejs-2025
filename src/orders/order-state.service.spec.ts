import { OrderStateService } from './order-state.service';
import { Order, OrderStatus } from './entities/order.entity';

describe('OrderStateService', () => {
  const svc = new OrderStateService();

  it('advances from INITIATED to SENT', () => {
    const order = { status: OrderStatus.INITIATED } as unknown as Order;
    const res = svc.advance(order) as Order;
    expect(res.status).toBe(OrderStatus.SENT);
  });

  it('returns deleted for SENT', () => {
    const order = { status: OrderStatus.SENT } as unknown as Order;
    const res = svc.advance(order);
    expect(res).toEqual({ deleted: true });
  });

  it('canAdvance false for DELIVERED', () => {
    const order = { status: OrderStatus.DELIVERED } as unknown as Order;
    expect(svc.canAdvance(order)).toBe(false);
  });
});
