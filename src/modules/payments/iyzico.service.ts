import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as Iyzipay from 'iyzipay';

@Injectable()
export class IyzicoService {
  private readonly logger = new Logger(IyzicoService.name);
  private iyzipay: any;

  constructor(private config: ConfigService) {
    this.iyzipay = new Iyzipay({
      apiKey: config.get('IYZICO_API_KEY'),
      secretKey: config.get('IYZICO_SECRET_KEY'),
      uri: config.get('IYZICO_BASE_URL', 'https://sandbox-api.iyzipay.com'),
    });
  }

  async initializeCheckoutForm(params: {
    price: string;
    paidPrice: string;
    orderId: string;
    conversationId: string;
    callbackUrl: string;
    buyer: {
      id: string;
      name: string;
      surname: string;
      email: string;
      identityNumber: string;
      registrationAddress: string;
      city: string;
      country: string;
      ip: string;
    };
    shippingAddress?: {
      contactName: string;
      city: string;
      country: string;
      address: string;
    };
    billingAddress: {
      contactName: string;
      city: string;
      country: string;
      address: string;
    };
    basketItems: Array<{
      id: string;
      name: string;
      category1: string;
      itemType: string;
      price: string;
    }>;
  }): Promise<{ checkoutFormContent: string; token: string; tokenExpireTime: number }> {
    return new Promise((resolve, reject) => {
      const request = {
        locale: Iyzipay.LOCALE.TR,
        conversationId: params.conversationId,
        price: params.price,
        paidPrice: params.paidPrice,
        currency: Iyzipay.CURRENCY.TRY,
        basketId: params.orderId,
        paymentGroup: Iyzipay.PAYMENT_GROUP.PRODUCT,
        callbackUrl: params.callbackUrl,
        enabledInstallments: [2, 3, 6, 9],
        buyer: params.buyer,
        shippingAddress: params.shippingAddress || params.billingAddress,
        billingAddress: params.billingAddress,
        basketItems: params.basketItems,
      };

      this.iyzipay.checkoutFormInitialize.create(request, (err: any, result: any) => {
        if (err) {
          this.logger.error('Iyzico checkout form init error', err);
          reject(err);
          return;
        }
        if (result.status !== 'success') {
          this.logger.error('Iyzico checkout form failed', result);
          reject(new Error(result.errorMessage || 'Ödeme başlatılamadı'));
          return;
        }
        resolve({
          checkoutFormContent: result.checkoutFormContent,
          token: result.token,
          tokenExpireTime: result.tokenExpireTime,
        });
      });
    });
  }

  async retrieveCheckoutForm(token: string, conversationId: string): Promise<any> {
    return new Promise((resolve, reject) => {
      this.iyzipay.checkoutForm.retrieve(
        { locale: Iyzipay.LOCALE.TR, conversationId, token },
        (err: any, result: any) => {
          if (err) reject(err);
          else resolve(result);
        },
      );
    });
  }

  async createRefund(params: {
    paymentTransactionId: string;
    price: string;
    conversationId: string;
    ip: string;
  }): Promise<any> {
    return new Promise((resolve, reject) => {
      this.iyzipay.refund.create(
        {
          locale: Iyzipay.LOCALE.TR,
          conversationId: params.conversationId,
          paymentTransactionId: params.paymentTransactionId,
          price: params.price,
          currency: Iyzipay.CURRENCY.TRY,
          ip: params.ip,
        },
        (err: any, result: any) => {
          if (err) reject(err);
          else resolve(result);
        },
      );
    });
  }
}
