import { Table, Column, Model, DataType, HasMany } from 'sequelize-typescript';
import { OrderItem } from './order-item.entity';

export enum OrderStatus {
  INITIATED = 'initiated',
  SENT = 'sent',
  DELIVERED = 'delivered',
}

export interface OrderAttributes {
  id: number;
  clientName: string;
  status: OrderStatus;
  createdAt: Date;
  updatedAt: Date;
}

export interface OrderCreationAttributes
  extends Omit<OrderAttributes, 'id' | 'status' | 'createdAt' | 'updatedAt'> {
  status?: OrderStatus;
}

@Table({ tableName: 'orders', timestamps: true })
export class Order extends Model<OrderAttributes, OrderCreationAttributes> {
  @Column({ type: DataType.INTEGER, primaryKey: true, autoIncrement: true })
  declare id: number;

  @Column({ type: DataType.STRING, allowNull: false })
  declare clientName: string;

  @Column({
    type: DataType.ENUM('initiated', 'sent', 'delivered'),
    defaultValue: OrderStatus.INITIATED,
  })
  declare status: OrderStatus;

  @HasMany(() => OrderItem)
  declare items: OrderItem[];

  @Column({ type: DataType.DATE })
  declare createdAt: Date;

  @Column({ type: DataType.DATE })
  declare updatedAt: Date;
}
