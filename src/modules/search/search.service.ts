import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma/prisma.service';
import { ProductStatus } from '@prisma/client';

@Injectable()
export class SearchService {
  constructor(private prisma: PrismaService) {}

  async search(query: string, limit = 10) {
    if (!query || query.trim().length < 2) return { products: [], categories: [] };

    const q = query.trim();

    const [products, categories] = await Promise.all([
      this.prisma.product.findMany({
        where: {
          status: ProductStatus.PUBLISHED,
          OR: [
            { name: { contains: q, mode: 'insensitive' } },
            { shortDesc: { contains: q, mode: 'insensitive' } },
            { tags: { hasSome: [q.toLowerCase()] } },
          ],
        },
        select: {
          id: true,
          name: true,
          slug: true,
          thumbnail: true,
          price: true,
          type: true,
          rating: true,
        },
        take: limit,
        orderBy: [{ purchaseCount: 'desc' }, { rating: 'desc' }],
      }),
      this.prisma.category.findMany({
        where: { name: { contains: q, mode: 'insensitive' } },
        select: { id: true, name: true, slug: true },
        take: 5,
      }),
    ]);

    return { products, categories, query: q };
  }

  async getSuggestions(query: string) {
    if (!query || query.length < 1) return [];

    const products = await this.prisma.product.findMany({
      where: {
        status: ProductStatus.PUBLISHED,
        name: { contains: query, mode: 'insensitive' },
      },
      select: { name: true, slug: true, type: true },
      take: 8,
      orderBy: { purchaseCount: 'desc' },
    });

    return products;
  }
}
