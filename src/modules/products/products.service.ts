import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../../database/prisma/prisma.service';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { ProductQueryDto } from './dto/product-query.dto';
import { Prisma, ProductType, ProductStatus } from '@prisma/client';
import slugify from 'slugify';

@Injectable()
export class ProductsService {
  constructor(private prisma: PrismaService) {}

  async findAll(query: ProductQueryDto, userId?: string) {
    const {
      type,
      categoryId,
      search,
      minPrice,
      maxPrice,
      tags,
      isFeatured,
      isTrending,
      sortBy = 'createdAt',
      sortOrder = 'desc',
      page = 1,
      limit = 20,
    } = query;

    const skip = (page - 1) * limit;
    const where: Prisma.ProductWhereInput = {
      status: ProductStatus.PUBLISHED,
    };

    if (type) where.type = type as ProductType;
    if (isFeatured) where.isFeatured = true;
    if (isTrending) where.isTrending = true;
    if (tags?.length) where.tags = { hasSome: tags };

    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { shortDesc: { contains: search, mode: 'insensitive' } },
        { tags: { hasSome: [search] } },
      ];
    }

    if (categoryId) {
      where.categories = { some: { categoryId } };
    }

    if (minPrice !== undefined || maxPrice !== undefined) {
      where.price = {};
      if (minPrice !== undefined) where.price = { ...where.price as any, gte: minPrice };
      if (maxPrice !== undefined) where.price = { ...where.price as any, lte: maxPrice };
    }

    const orderBy: Prisma.ProductOrderByWithRelationInput = {};
    if (sortBy === 'price') orderBy.price = sortOrder as any;
    else if (sortBy === 'rating') orderBy.rating = sortOrder as any;
    else if (sortBy === 'popularity') orderBy.purchaseCount = sortOrder as any;
    else if (sortBy === 'viewCount') orderBy.viewCount = sortOrder as any;
    else orderBy.createdAt = sortOrder as any;

    const [items, total] = await Promise.all([
      this.prisma.product.findMany({
        where,
        include: {
          categories: { include: { category: true } },
          affiliateProduct: { select: { affiliateUrl: true, brand: true, platform: true } },
          _count: { select: { reviews: true, favorites: true } },
          ...(userId && {
            favorites: {
              where: { userId },
              select: { id: true },
            },
          }),
        },
        orderBy,
        skip,
        take: limit,
      }),
      this.prisma.product.count({ where }),
    ]);

    return {
      data: items.map((p) => this.formatProduct(p, userId)),
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async findOne(slugOrId: string, userId?: string) {
    const product = await this.prisma.product.findFirst({
      where: {
        OR: [{ slug: slugOrId }, { id: slugOrId }],
        status: ProductStatus.PUBLISHED,
      },
      include: {
        categories: { include: { category: true } },
        affiliateProduct: true,
        digitalProduct: { select: { fileName: true, fileType: true, fileSize: true, version: true } },
        course: {
          include: {
            sections: {
              include: {
                lessons: {
                  select: {
                    id: true,
                    title: true,
                    type: true,
                    videoDuration: true,
                    isPreview: true,
                    isLocked: true,
                    sortOrder: true,
                  },
                  orderBy: { sortOrder: 'asc' },
                },
              },
              orderBy: { sortOrder: 'asc' },
            },
          },
        },
        reviews: {
          where: { status: 'APPROVED' },
          include: {
            user: { select: { firstName: true, lastName: true, avatar: true } },
          },
          orderBy: { createdAt: 'desc' },
          take: 10,
        },
        _count: { select: { reviews: true, favorites: true } },
        ...(userId && {
          favorites: {
            where: { userId },
            select: { id: true },
          },
        }),
      },
    });

    if (!product) throw new NotFoundException('Ürün bulunamadı');

    // Increment view count (async, non-blocking)
    this.prisma.product.update({
      where: { id: product.id },
      data: { viewCount: { increment: 1 } },
    }).catch(() => {});

    return this.formatProduct(product, userId);
  }

  async getFeatured(type?: string) {
    return this.prisma.product.findMany({
      where: {
        status: ProductStatus.PUBLISHED,
        isFeatured: true,
        ...(type && { type: type as ProductType }),
      },
      include: {
        categories: { include: { category: { select: { name: true, slug: true } } } },
        affiliateProduct: { select: { affiliateUrl: true, brand: true } },
        _count: { select: { reviews: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 12,
    });
  }

  async getTrending() {
    return this.prisma.product.findMany({
      where: { status: ProductStatus.PUBLISHED, isTrending: true },
      include: {
        categories: { include: { category: { select: { name: true, slug: true } } } },
        _count: { select: { reviews: true } },
      },
      orderBy: [{ viewCount: 'desc' }, { purchaseCount: 'desc' }],
      take: 8,
    });
  }

  async getRelated(productId: string, limit = 6) {
    const product = await this.prisma.product.findUnique({
      where: { id: productId },
      include: { categories: true },
    });

    if (!product) return [];

    const categoryIds = product.categories.map((c) => c.categoryId);

    return this.prisma.product.findMany({
      where: {
        id: { not: productId },
        status: ProductStatus.PUBLISHED,
        type: product.type,
        categories: { some: { categoryId: { in: categoryIds } } },
      },
      include: {
        affiliateProduct: { select: { affiliateUrl: true, brand: true } },
        _count: { select: { reviews: true } },
      },
      orderBy: { rating: 'desc' },
      take: limit,
    });
  }

  // Admin-only methods
  async create(dto: CreateProductDto) {
    const slug = await this.generateUniqueSlug(dto.name);

    const { categoryIds, affiliateData, digitalData, courseData, ...productData } = dto;

    return this.prisma.product.create({
      data: {
        ...productData,
        slug,
        categories: categoryIds
          ? { create: categoryIds.map((id) => ({ categoryId: id })) }
          : undefined,
        affiliateProduct: affiliateData ? { create: affiliateData } : undefined,
        digitalProduct: digitalData ? { create: digitalData } : undefined,
        course: courseData ? { create: courseData } : undefined,
      },
      include: {
        categories: { include: { category: true } },
        affiliateProduct: true,
        digitalProduct: true,
        course: true,
      },
    });
  }

  async update(id: string, dto: UpdateProductDto) {
    const product = await this.prisma.product.findUnique({ where: { id } });
    if (!product) throw new NotFoundException('Ürün bulunamadı');

    const { categoryIds, affiliateData, digitalData, courseData, ...productData } = dto;

    // Update slug if name changed
    if (productData.name && productData.name !== product.name) {
      (productData as any).slug = await this.generateUniqueSlug(productData.name, id);
    }

    return this.prisma.product.update({
      where: { id },
      data: {
        ...productData,
        ...(categoryIds && {
          categories: {
            deleteMany: {},
            create: categoryIds.map((catId) => ({ categoryId: catId })),
          },
        }),
        ...(affiliateData && {
          affiliateProduct: {
            upsert: { create: affiliateData, update: affiliateData },
          },
        }),
        ...(digitalData && {
          digitalProduct: {
            upsert: { create: digitalData, update: digitalData },
          },
        }),
      },
      include: {
        categories: { include: { category: true } },
        affiliateProduct: true,
        digitalProduct: true,
      },
    });
  }

  async remove(id: string) {
    const product = await this.prisma.product.findUnique({ where: { id } });
    if (!product) throw new NotFoundException('Ürün bulunamadı');
    await this.prisma.product.update({
      where: { id },
      data: { status: ProductStatus.ARCHIVED },
    });
    return { message: 'Ürün arşivlendi' };
  }

  async trackAffiliateClick(productId: string, userId?: string, meta?: any) {
    const affiliateProduct = await this.prisma.affiliateProduct.findFirst({
      where: { productId },
    });
    if (!affiliateProduct) throw new NotFoundException('Affiliate ürün bulunamadı');

    await Promise.all([
      this.prisma.affiliateClick.create({
        data: {
          affiliateProductId: affiliateProduct.id,
          userId,
          ipAddress: meta?.ipAddress,
          userAgent: meta?.userAgent,
          referrer: meta?.referrer,
        },
      }),
      this.prisma.affiliateProduct.update({
        where: { id: affiliateProduct.id },
        data: { clickCount: { increment: 1 } },
      }),
    ]);

    return { url: affiliateProduct.affiliateUrl };
  }

  private formatProduct(product: any, userId?: string) {
    const isFavorited = userId
      ? (product.favorites?.length > 0 || false)
      : false;

    const { favorites, ...rest } = product;
    return { ...rest, isFavorited };
  }

  private async generateUniqueSlug(name: string, excludeId?: string): Promise<string> {
    let slug = slugify(name, { lower: true, strict: true, locale: 'tr' });
    let count = 0;

    while (true) {
      const current = count === 0 ? slug : `${slug}-${count}`;
      const existing = await this.prisma.product.findFirst({
        where: {
          slug: current,
          ...(excludeId && { id: { not: excludeId } }),
        },
      });
      if (!existing) return current;
      count++;
    }
  }
}
