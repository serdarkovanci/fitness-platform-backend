import { IsUUID, IsString, IsOptional, IsEnum } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export enum PaymentMethod {
  CREDIT_CARD = 'CREDIT_CARD',
  BANK_TRANSFER = 'BANK_TRANSFER',
}

export class CardDto {
  @ApiProperty()
  @IsString()
  cardHolderName: string;

  @ApiProperty()
  @IsString()
  cardNumber: string;

  @ApiProperty()
  @IsString()
  expireMonth: string;

  @ApiProperty()
  @IsString()
  expireYear: string;

  @ApiProperty()
  @IsString()
  cvc: string;
}

export class InitiatePaymentDto {
  @ApiProperty()
  @IsUUID()
  orderId: string;

  @ApiPropertyOptional({ enum: PaymentMethod })
  @IsEnum(PaymentMethod)
  @IsOptional()
  method?: PaymentMethod;

  // 3D Secure callback URL (optional, defaults to server callback)
  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  callbackUrl?: string;
}
