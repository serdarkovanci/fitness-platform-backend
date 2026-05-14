import { Module } from '@nestjs/common';
import { DigitalProductsService } from './digital-products.service';
import { DigitalProductsController } from './digital-products.controller';

@Module({
  controllers: [DigitalProductsController],
  providers: [DigitalProductsService],
})
export class DigitalProductsModule {}
