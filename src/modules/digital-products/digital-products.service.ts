import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../../database/prisma/prisma.service';
import { StorageService } from '../storage/storage.service';

@Injectable()
export class DigitalProductsService {
  constructor(
    private prisma: PrismaService,
    private storage: StorageService,
  ) {}

  async getDownloadUrl(userId: string, productId: string) {
    // Check download access
    const access = await this.prisma.downloadAccess.findFirst({
      where: {
        userId,
        productId,
        isActive: true,
        OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
      },
    });

    if (!access) {
      throw new ForbiddenException('Bu ürüne erişim izniniz yok veya süreniz dolmuş');
    }

    // Check download limit
    if (access.downloadLimit && access.downloadCount >= access.downloadLimit) {
      throw new BadRequestException('İndirme limitiniz dolmuştur');
    }

    // Get digital product
    const digitalProduct = await this.prisma.digitalProduct.findFirst({
      where: { productId },
    });

    if (!digitalProduct) throw new NotFoundException('Dijital ürün bulunamadı');

    // Generate signed URL (1 hour)
    const url = this.storage.generateSignedUrl(digitalProduct.fileUrl, 3600);

    // Increment download count
    await this.prisma.downloadAccess.update({
      where: { id: access.id },
      data: { downloadCount: { increment: 1 }, lastDownloadAt: new Date() },
    });

    return {
      url,
      fileName: digitalProduct.fileName,
      fileType: digitalProduct.fileType,
      fileSize: digitalProduct.fileSize,
      expiresIn: 3600,
    };
  }

  async getUserDownloads(userId: string) {
    const accesses = await this.prisma.downloadAccess.findMany({
      where: { userId, isActive: true },
      include: {
        product: {
          select: {
            id: true,
            name: true,
            thumbnail: true,
            slug: true,
            digitalProduct: {
              select: { fileName: true, fileType: true, fileSize: true, version: true },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return accesses.map((a) => ({
      accessId: a.id,
      productId: a.productId,
      product: a.product,
      downloadCount: a.downloadCount,
      downloadLimit: a.downloadLimit,
      expiresAt: a.expiresAt,
      lastDownloadAt: a.lastDownloadAt,
      isExpired: a.expiresAt ? a.expiresAt < new Date() : false,
    }));
  }
}
