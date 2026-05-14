import { Controller, Get, Param, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { DigitalProductsService } from './digital-products.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators';

@ApiTags('Digital Products')
@Controller('digital-products')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class DigitalProductsController {
  constructor(private readonly service: DigitalProductsService) {}

  @Get('my')
  @ApiOperation({ summary: 'Get user digital product library' })
  getUserDownloads(@CurrentUser('id') userId: string) {
    return this.service.getUserDownloads(userId);
  }

  @Get(':productId/download')
  @ApiOperation({ summary: 'Get secure download URL for a digital product' })
  getDownloadUrl(@Param('productId') productId: string, @CurrentUser('id') userId: string) {
    return this.service.getDownloadUrl(userId, productId);
  }
}
