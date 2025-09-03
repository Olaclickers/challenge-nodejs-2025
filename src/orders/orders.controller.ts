import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  ParseIntPipe,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import { OrdersService } from './orders.service';
import { CreateOrderDto } from './dto/create-order.dto';
import {
  ApiTags,
  ApiOperation,
  ApiCreatedResponse,
  ApiOkResponse,
} from '@nestjs/swagger';

@ApiTags('orders')
@Controller('orders')
export class OrdersController {
  constructor(private readonly service: OrdersService) {}

  @Get()
  @ApiOperation({ summary: 'Listar órdenes activas' })
  @ApiOkResponse({ description: 'Lista de órdenes' })
  list() {
    return this.service.listActive();
  }

  @Post()
  @UsePipes(new ValidationPipe({ transform: true }))
  @ApiOperation({ summary: 'Crear una nueva orden' })
  @ApiCreatedResponse({ description: 'Orden creada' })
  create(@Body() dto: CreateOrderDto) {
    return this.service.create(dto);
  }

  @Post(':id/advance')
  @ApiOperation({ summary: 'Avanzar el estado de una orden' })
  @ApiOkResponse({
    description: 'Orden actualizada o eliminada si llegó a delivered',
  })
  advance(@Param('id', ParseIntPipe) id: number) {
    return this.service.advance(id);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Obtener detalle de una orden' })
  @ApiOkResponse({ description: 'Detalle de la orden' })
  getOne(@Param('id', ParseIntPipe) id: number) {
    return this.service.findOne(id);
  }
}
