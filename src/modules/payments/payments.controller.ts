import {
  Controller,
  Post,
  Get,
  Param,
  Body,
  Req,
  Res,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { Request, Response } from 'express';
import { PaymentsService } from './payments.service';
import { InitiatePaymentDto } from './dto/initiate-payment.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { Public, CurrentUser } from '../../common/decorators';
import { ConfigService } from '@nestjs/config';

@ApiTags('Payments')
@Controller('payments')
@UseGuards(JwtAuthGuard)
export class PaymentsController {
  constructor(
    private readonly paymentsService: PaymentsService,
    private readonly config: ConfigService,
  ) {}

  @Post('checkout')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Initiate iyzico checkout form' })
  initiateCheckout(
    @CurrentUser('id') userId: string,
    @Body() dto: InitiatePaymentDto,
    @Req() req: Request,
  ) {
    const ip = (req.headers['x-forwarded-for'] as string)?.split(',')[0] || req.ip || '127.0.0.1';
    return this.paymentsService.initiateCheckout(userId, dto, ip);
  }

  @Get(':orderId/status')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get payment status for an order' })
  getStatus(@Param('orderId') orderId: string, @CurrentUser('id') userId: string) {
    return this.paymentsService.getPaymentStatus(orderId, userId);
  }

  // iyzico POSTs to this callback after 3D secure
  @Post('callback/:orderId')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'iyzico payment callback (internal)' })
  async handleCallback(
    @Param('orderId') orderId: string,
    @Body('token') token: string,
    @Res() res: Response,
  ) {
    const result = await this.paymentsService.handleCallback(orderId, token);
    const frontendUrl = this.config.get('FRONTEND_URL', 'http://localhost:3001');
    const redirectUrl = result.success
      ? `${frontendUrl}/orders/${orderId}?payment=success`
      : `${frontendUrl}/orders/${orderId}?payment=failed&error=${encodeURIComponent(result.error || '')}`;
    return res.redirect(302, redirectUrl);
  }
}
