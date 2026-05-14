import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../database/prisma/prisma.service';
import { IyzicoService } from './iyzico.service';
import { InitiatePaymentDto } from './dto/initiate-payment.dto';
import { OrderStatus, PaymentStatus, PaymentProvider, ProductType } from '@prisma/client';

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    private prisma: PrismaService,
    private iyzico: IyzicoService,
    private config: ConfigService,
  ) {}

  async initiateCheckout(userId: string, dto: InitiatePaymentDto, userIp: string) {
    const order = await this.prisma.order.findUnique({
      where: { id: dto.orderId },
      include: {
        items: { include: { product: { select: { type: true } } } },
        shippingAddress: true,
        user: true,
      },
    });

    if (!order) throw new NotFoundException('Sipariş bulunamadı');
    if (order.userId !== userId) throw new BadRequestException('Yetkisiz erişim');
    if (order.status !== OrderStatus.PENDING && order.status !== OrderStatus.AWAITING_PAYMENT) {
      throw new BadRequestException('Bu sipariş için ödeme yapılamaz');
    }

    const callbackUrl =
      dto.callbackUrl ||
      `${this.config.get('APP_URL')}/api/payments/callback/${order.id}`;

    const buyer = {
      id: userId,
      name: order.user.firstName || 'Ad',
      surname: order.user.lastName || 'Soyad',
      email: order.user.email,
      identityNumber: '11111111111', // Required by iyzico; real KYC would be collected
      registrationAddress: order.shippingAddress?.addressLine1 || 'N/A',
      city: order.shippingAddress?.city || 'Istanbul',
      country: order.shippingAddress?.country || 'Turkey',
      ip: userIp,
    };

    const billingAddress = {
      contactName: `${buyer.name} ${buyer.surname}`,
      city: order.shippingAddress?.city || 'Istanbul',
      country: order.shippingAddress?.country || 'Turkey',
      address: order.shippingAddress?.addressLine1 || 'N/A',
    };

    const basketItems = order.items.map((item) => ({
      id: item.productId,
      name: item.productName,
      category1: item.product?.type === ProductType.COURSE ? 'Kurs' : 'Ürün',
      itemType: item.product?.type === ProductType.PHYSICAL ? 'PHYSICAL' : 'VIRTUAL',
      price: Number(item.totalPrice).toFixed(2),
    }));

    const totalStr = Number(order.total).toFixed(2);

    const result = await this.iyzico.initializeCheckoutForm({
      price: totalStr,
      paidPrice: totalStr,
      orderId: order.id,
      conversationId: order.orderNumber,
      callbackUrl,
      buyer,
      billingAddress,
      basketItems,
    });

    // Mark order as awaiting payment
    await this.prisma.order.update({
      where: { id: order.id },
      data: { status: OrderStatus.AWAITING_PAYMENT },
    });

    // Create payment record
    await this.prisma.payment.upsert({
      where: { orderId: order.id },
      create: {
        orderId: order.id,
        amount: order.total,
        currency: 'TRY',
        provider: PaymentProvider.IYZICO,
        status: PaymentStatus.PENDING,
        providerPaymentId: result.token,
      },
      update: {
        status: PaymentStatus.PENDING,
        providerPaymentId: result.token,
      },
    });

    return {
      checkoutFormContent: result.checkoutFormContent,
      token: result.token,
      tokenExpireTime: result.tokenExpireTime,
      orderId: order.id,
    };
  }

  async handleCallback(orderId: string, token: string) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: {
        items: { include: { product: { select: { type: true } } } },
        user: { select: { id: true, email: true, firstName: true } },
      },
    });

    if (!order) throw new NotFoundException('Sipariş bulunamadı');

    const result = await this.iyzico.retrieveCheckoutForm(token, order.orderNumber);
    this.logger.log(`Payment callback for order ${orderId}: ${result.status}`);

    if (result.status === 'success' && result.paymentStatus === 'SUCCESS') {
      await this.prisma.$transaction(async (tx) => {
        // Update payment
        await tx.payment.update({
          where: { orderId },
          data: {
            status: PaymentStatus.COMPLETED,
            providerPaymentId: result.paymentId,
            providerTransactionId: result.paymentTransactionId,
            paidAt: new Date(),
            rawResponse: result,
          },
        });

        // Update order
        await tx.order.update({
          where: { id: orderId },
          data: { status: OrderStatus.PROCESSING },
        });

        // Grant access for digital products / courses
        for (const item of order.items) {
          if (item.product?.type === ProductType.DIGITAL) {
            await tx.downloadAccess.create({
              data: {
                userId: order.userId,
                productId: item.productId,
                orderId,
                expiresAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000), // 1 year
              },
            });
          } else if (item.product?.type === ProductType.COURSE) {
            const course = await tx.course.findFirst({
              where: { productId: item.productId },
            });
            if (course) {
              await tx.courseEnrollment.upsert({
                where: { userId_courseId: { userId: order.userId, courseId: course.id } } as any,
                create: { userId: order.userId, courseId: course.id, orderId },
                update: {},
              });
            }
          }
        }

        // Update purchase counts
        await tx.product.updateMany({
          where: { id: { in: order.items.map((i) => i.productId) } },
          data: { purchaseCount: { increment: 1 } },
        });
      });

      return { success: true, orderId };
    } else {
      await this.prisma.payment.update({
        where: { orderId },
        data: {
          status: PaymentStatus.FAILED,
          failureMessage: result.errorMessage,
          rawResponse: result,
        },
      });

      await this.prisma.order.update({
        where: { id: orderId },
        data: { status: OrderStatus.FAILED },
      });

      return { success: false, error: result.errorMessage, orderId };
    }
  }

  async getPaymentStatus(orderId: string, userId: string) {
    const order = await this.prisma.order.findUnique({ where: { id: orderId } });
    if (!order) throw new NotFoundException('Sipariş bulunamadı');
    if (order.userId !== userId) throw new BadRequestException('Yetkisiz erişim');

    const payment = await this.prisma.payment.findUnique({ where: { orderId } });
    return {
      orderId,
      orderStatus: order.status,
      payment: payment
        ? {
            status: payment.status,
            amount: payment.amount,
            currency: payment.currency,
            paidAt: payment.paidAt,
          }
        : null,
    };
  }
}
