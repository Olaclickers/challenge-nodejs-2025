import {
  Table,
  Column,
  Model,
  DataType,
  ForeignKey,
} from 'sequelize-typescript';
import { Order } from './order.entity';

export interface OrderItemAttributes {
  id: number;
  description: string;
  quantity: number;
  unitPrice: number;
  orderId: number;
}

@Table({ tableName: 'order_items', timestamps: false })
export class OrderItem extends Model<
  OrderItemAttributes,
  Omit<OrderItemAttributes, 'id'>
> {
  declare id: number;

  @Column({ type: DataType.STRING, allowNull: false })
  declare description: string;

  @Column({ type: DataType.INTEGER, allowNull: false })
  declare quantity: number;

  @Column({ type: DataType.FLOAT, allowNull: false })
  declare unitPrice: number;

  @ForeignKey(() => Order)
  @Column({ type: DataType.INTEGER })
  declare orderId: number;
}
