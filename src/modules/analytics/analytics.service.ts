import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma/prisma.service';
import { OrderStatus } from '@prisma/client';

@Injectable()
export class AnalyticsService {
  constructor(private prisma: PrismaService) {}

  async trackPageView(data: {
    path: string;
    userId?: string;
    sessionId?: string;
    referrer?: string;
    userAgent?: string;
    ipAddress?: string;
  }) {
    return this.prisma.pageView.create({ data }).catch(() => null); // Non-blocking
  }

  async getDashboardStats() {
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

    const [
      totalUsers,
      newUsersThisMonth,
      totalProducts,
      totalOrders,
      ordersThisMonth,
      revenueThisMonth,
      totalRevenue,
      pendingReviews,
      topProducts,
      revenueByDay,
    ] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.user.count({ where: { createdAt: { gte: thirtyDaysAgo } } }),
      this.prisma.product.count({ where: { status: 'PUBLISHED' } }),
      this.prisma.order.count(),
      this.prisma.order.count({ where: { createdAt: { gte: thirtyDaysAgo } } }),
      this.prisma.order.aggregate({
        where: { createdAt: { gte: thirtyDaysAgo }, status: { in: ['PROCESSING', 'DELIVERED'] as any } },
        _sum: { total: true },
      }),
      this.prisma.order.aggregate({
        where: { status: { in: ['PROCESSING', 'DELIVERED'] as any } },
        _sum: { total: true },
      }),
      this.prisma.review.count({ where: { status: 'PENDING' } }),
      this.prisma.product.findMany({
        where: { status: 'PUBLISHED' },
        orderBy: { purchaseCount: 'desc' },
        take: 10,
        select: {
          id: true,
          name: true,
          thumbnail: true,
          price: true,
          purchaseCount: true,
          rating: true,
          type: true,
        },
      }),
      this.getRevenueByDay(thirtyDaysAgo),
    ]);

    return {
      users: { total: totalUsers, newThisMonth: newUsersThisMonth },
      products: { total: totalProducts },
      orders: { total: totalOrders, thisMonth: ordersThisMonth },
      revenue: {
        total: totalRevenue._sum.total ?? 0,
        thisMonth: revenueThisMonth._sum.total ?? 0,
      },
      pendingReviews,
      topProducts,
      revenueByDay,
    };
  }

  async getAffiliateStats(dateFrom?: Date, dateTo?: Date) {
    const where: any = {};
    if (dateFrom) where.createdAt = { ...where.createdAt, gte: dateFrom };
    if (dateTo) where.createdAt = { ...where.createdAt, lte: dateTo };

    const [totalClicks, clicksByProduct] = await Promise.all([
      this.prisma.affiliateClick.count({ where }),
      this.prisma.affiliateClick.groupBy({
        by: ['affiliateProductId'],
        where,
        _count: true,
        orderBy: { _count: { affiliateProductId: 'desc' } },
        take: 10,
      }),
    ]);

    const productIds = clicksByProduct.map((c) => c.affiliateProductId);
    const affiliateProducts = await this.prisma.affiliateProduct.findMany({
      where: { id: { in: productIds } },
      include: { product: { select: { name: true, thumbnail: true } } },
    });
    const apMap = new Map(affiliateProducts.map((ap) => [ap.id, ap]));

    return {
      totalClicks,
      byProduct: clicksByProduct.map((c) => ({
        affiliateProductId: c.affiliateProductId,
        clicks: c._count,
        product: apMap.get(c.affiliateProductId)?.product,
        brand: apMap.get(c.affiliateProductId)?.brand,
      })),
    };
  }

  async getRevenueReport(dateFrom: Date, dateTo: Date) {
    const orders = await this.prisma.order.findMany({
      where: {
        createdAt: { gte: dateFrom, lte: dateTo },
        status: { in: ['PROCESSING', 'DELIVERED'] as any },
      },
      include: {
        items: { select: { productName: true, productType: true, quantity: true, totalPrice: true } },
      },
    });

    const byType = orders.reduce((acc, order) => {
      for (const item of order.items) {
        const type = item.productType;
        acc[type] = (acc[type] || 0) + Number(item.totalPrice);
      }
      return acc;
    }, {} as Record<string, number>);

    const total = orders.reduce((sum, o) => sum + Number(o.total), 0);

    return {
      period: { from: dateFrom, to: dateTo },
      total,
      byType,
      orderCount: orders.length,
    };
  }

  private async getRevenueByDay(from: Date) {
    // Raw query for daily revenue grouping
    const result = await this.prisma.$queryRaw<Array<{ date: string; revenue: number; orders: number }>>`
      SELECT
        DATE("createdAt")::text as date,
        COALESCE(SUM(total), 0)::float as revenue,
        COUNT(*)::int as orders
      FROM "Order"
      WHERE "createdAt" >= ${from}
        AND status IN ('PROCESSING', 'DELIVERED')
      GROUP BY DATE("createdAt")
      ORDER BY date ASC
    `;
    return result;
  }
}
