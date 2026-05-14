import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../../database/prisma/prisma.service';
import { CreateOrderDto } from './dto/create-order.dto';
import { OrderStatus, ProductType, ProductStatus } from '@prisma/client';
import { v4 as uuidv4 } from 'uuid';

@Injectable()
export class OrdersService {
  constructor(private prisma: PrismaService) {}

  async createOrder(userId: string, dto: CreateOrderDto) {
    // Validate coupon if provided
    let coupon: any = null;
    if (dto.couponCode) {
      coupon = await this.prisma.coupon.findUnique({
        where: { code: dto.couponCode.toUpperCase() },
      });
      if (!coupon || !coupon.isActive) throw new BadRequestException('Geçersiz kupon kodu');
      if (coupon.expiresAt && coupon.expiresAt < new Date()) {
        throw new BadRequestException('Kupon süresi dolmuş');
      }
      if (coupon.usageLimit && coupon.usageCount >= coupon.usageLimit) {
        throw new BadRequestException('Kupon kullanım limiti dolmuş');
      }
    }

    // Fetch products
    const productIds = dto.items.map((i) => i.productId);
    const products = await this.prisma.product.findMany({
      where: {
        id: { in: productIds },
        status: ProductStatus.PUBLISHED,
      },
    });

    if (products.length !== productIds.length) {
      throw new BadRequestException('Bir veya daha fazla ürün bulunamadı');
    }

    // Calculate totals
    const productMap = new Map(products.map((p) => [p.id, p]));
    let subtotal = 0;
    const orderItems = dto.items.map((item) => {
      const product = productMap.get(item.productId)!;
      const unitPrice = Number(product.price);
      subtotal += unitPrice * item.quantity;
      return {
        productId: item.productId,
        quantity: item.quantity,
        unitPrice,
        totalPrice: unitPrice * item.quantity,
        productName: product.name,
        productType: product.type,
        productImage: product.thumbnail,
      };
    });

    // Apply coupon discount
    let discount = 0;
    if (coupon) {
      if (coupon.discountType === 'PERCENTAGE') {
        discount = (subtotal * coupon.discountValue) / 100;
        if (coupon.maxDiscountAmount) discount = Math.min(discount, coupon.maxDiscountAmount);
      } else {
        discount = Math.min(coupon.discountValue, subtotal);
      }
    }

    const total = Math.max(0, subtotal - discount);
    const orderNumber = `FP-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

    // Create order in transaction
    const order = await this.prisma.$transaction(async (tx) => {
      const newOrder = await tx.order.create({
        data: {
          orderNumber,
          userId,
          subtotal,
          discount,
          total,
          shippingAddressId: dto.shippingAddressId,
          couponId: coupon?.id,
          notes: dto.notes,
          status: OrderStatus.PENDING,
          items: {
            create: orderItems,
          },
        },
        include: {
          items: { include: { product: { select: { name: true, thumbnail: true } } } },
          shippingAddress: true,
        },
      });

      // Increment coupon usage
      if (coupon) {
        await tx.coupon.update({
          where: { id: coupon.id },
          data: { usageCount: { increment: 1 } },
        });
      }

      return newOrder;
    });

    return order;
  }

  async findUserOrders(userId: string, page = 1, limit = 10) {
    const skip = (page - 1) * limit;
    const [items, total] = await Promise.all([
      this.prisma.order.findMany({
        where: { userId },
        include: {
          items: {
            include: { product: { select: { name: true, thumbnail: true, type: true } } },
          },
          payment: { select: { status: true, provider: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.order.count({ where: { userId } }),
    ]);

    return {
      data: items,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  async findOrderById(orderId: string, userId?: string) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: {
        items: {
          include: {
            product: {
              select: {
                id: true,
                name: true,
                thumbnail: true,
                type: true,
                slug: true,
              },
            },
          },
        },
        shippingAddress: true,
        payment: true,
        user: { select: { firstName: true, lastName: true, email: true } },
      },
    });

    if (!order) throw new NotFoundException('Sipariş bulunamadı');

    // Non-admins can only see their own orders
    if (userId && order.userId !== userId) throw new ForbiddenException();

    return order;
  }

  async cancelOrder(orderId: string, userId: string) {
    const order = await this.prisma.order.findUnique({ where: { id: orderId } });
    if (!order) throw new NotFoundException('Sipariş bulunamadı');
    if (order.userId !== userId) throw new ForbiddenException();

    const cancellable = [OrderStatus.PENDING, OrderStatus.AWAITING_PAYMENT];
    if (!cancellable.includes(order.status)) {
      throw new BadRequestException('Bu sipariş iptal edilemez');
    }

    return this.prisma.order.update({
      where: { id: orderId },
      data: { status: OrderStatus.CANCELLED },
    });
  }

  // Admin methods

  async findAllOrders(page = 1, limit = 20, status?: OrderStatus) {
    const skip = (page - 1) * limit;
    const where = status ? { status } : {};

    const [items, total] = await Promise.all([
      this.prisma.order.findMany({
        where,
        include: {
          user: { select: { firstName: true, lastName: true, email: true } },
          items: { select: { productName: true, quantity: true, totalPrice: true } },
          payment: { select: { status: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.order.count({ where }),
    ]);

    return {
      data: items,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  async updateOrderStatus(orderId: string, status: OrderStatus) {
    const order = await this.prisma.order.findUnique({ where: { id: orderId } });
    if (!order) throw new NotFoundException('Sipariş bulunamadı');

    return this.prisma.order.update({
      where: { id: orderId },
      data: { status, ...(status === OrderStatus.DELIVERED ? { deliveredAt: new Date() } : {}) },
    });
  }

  async getOrderStats() {
    const [total, pending, completed, revenue] = await Promise.all([
      this.prisma.order.count(),
      this.prisma.order.count({ where: { status: OrderStatus.PENDING } }),
      this.prisma.order.count({ where: { status: OrderStatus.DELIVERED } }),
      this.prisma.order.aggregate({
        where: { status: OrderStatus.DELIVERED },
        _sum: { total: true },
      }),
    ]);

    return {
      total,
      pending,
      completed,
      revenue: revenue._sum.total ?? 0,
    };
  }
}
