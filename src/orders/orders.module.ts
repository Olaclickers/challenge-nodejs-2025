import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { OrdersService } from './orders.service';
import { OrdersController } from './orders.controller';
import { Order } from './entities/order.entity';
import { OrderItem } from './entities/order-item.entity';
import { RedisModule } from '../common/redis/redis.module';
import { OrderStateService } from './order-state.service';
import { OrdersCleanupService } from './orders-cleanup.service';

@Module({
  imports: [SequelizeModule.forFeature([Order, OrderItem]), RedisModule],
  providers: [OrdersService, OrderStateService, OrdersCleanupService],
  controllers: [OrdersController],
})
export class OrdersModule {}
