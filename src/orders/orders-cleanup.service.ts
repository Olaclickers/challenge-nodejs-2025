import { Injectable, Inject, Logger, OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Order, OrderStatus } from './entities/order.entity';
import { OrderItem } from './entities/order-item.entity';
import { Op } from 'sequelize';
import { I_REDIS_SERVICE } from '../common/redis/redis.module';
import { IRedisService } from '../common/redis/redis.service';
import { ConfigService } from '@nestjs/config';
import { CronExpression, SchedulerRegistry } from '@nestjs/schedule';
import { CronJob } from 'cron';

@Injectable()
export class OrdersCleanupService implements OnModuleInit {
  private readonly logger = new Logger(OrdersCleanupService.name);

  constructor(
    @InjectModel(Order) private readonly orderModel: typeof Order,
    @InjectModel(OrderItem) private readonly itemModel: typeof OrderItem,
    @Inject(I_REDIS_SERVICE) private readonly redis: IRedisService,
    private readonly schedulerRegistry: SchedulerRegistry,
    private readonly config: ConfigService,
  ) {}

  onModuleInit() {
    const enabled = this.config.get('CRON_CLEANUP_ENABLED', 'true') === 'true';
    if (!enabled) {
      this.logger.log(
        'Cleanup cron disabled by env (CRON_CLEANUP_ENABLED=false)',
      );
      return;
    }

    let expr: string | undefined = this.config.get<string>(
      'CRON_CLEANUP_EXPR',
    ) as string;
    if (!expr) {
      if (
        typeof CronExpression === 'object' &&
        CronExpression !== null &&
        'EVERY_HOUR' in CronExpression
      ) {
        expr = (CronExpression as { EVERY_HOUR: string }).EVERY_HOUR;
      } else {
        expr = '0 * * * *';
      }
    }
    const job = new CronJob(expr, async () => {
      try {
        await this.runCleanup();
      } catch (e) {
        this.logger.error('Cleanup job failed', e as Error);
      }
    });
    this.schedulerRegistry.addCronJob('orders-cleanup', job);
    job.start();
    this.logger.log(`Cleanup cron scheduled with expression: ${expr}`);
  }

  async runCleanup() {
    const now = new Date();
    const cutoffInitiated = new Date(now.getTime() - 48 * 60 * 60 * 1000);
    const cutoffSent = new Date(now.getTime() - 24 * 60 * 60 * 1000);

    const stale = await this.orderModel.findAll({
      attributes: ['id'],
      where: {
        [Op.or]: [
          {
            status: OrderStatus.INITIATED,
            createdAt: { [Op.lt]: cutoffInitiated },
          },
          { status: OrderStatus.SENT, updatedAt: { [Op.lt]: cutoffSent } },
        ],
      },
    });

    const ids = stale.map((o) => o.id);
    if (ids.length === 0) return { deleted: 0 };

    await this.itemModel.destroy({ where: { orderId: { [Op.in]: ids } } });
    const deleted = await this.orderModel.destroy({
      where: { id: { [Op.in]: ids } },
    });
    await this.redis.del('orders:active');
    this.logger.log(`Cleanup removed ${deleted} orders`);
    return { deleted };
  }
}
