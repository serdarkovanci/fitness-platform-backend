import { PrismaClient, UserRole, UserStatus, ProductType, ProductStatus, CourseLevel } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Seeding database...');

  // Admin user
  const adminHash = await bcrypt.hash(process.env.ADMIN_PASSWORD || 'Admin@123456', 12);
  const admin = await prisma.user.upsert({
    where: { email: process.env.ADMIN_EMAIL || 'admin@fitnessplatform.com' },
    update: {},
    create: {
      email: process.env.ADMIN_EMAIL || 'admin@fitnessplatform.com',
      username: 'admin',
      firstName: 'Admin',
      lastName: 'User',
      passwordHash: adminHash,
      role: UserRole.ADMIN,
      status: UserStatus.ACTIVE,
      emailVerified: true,
    },
  });
  console.log('✅ Admin user:', admin.email);

  // Test user
  const userHash = await bcrypt.hash('User@123456', 12);
  const testUser = await prisma.user.upsert({
    where: { email: 'test@fitnessplatform.com' },
    update: {},
    create: {
      email: 'test@fitnessplatform.com',
      username: 'testuser',
      firstName: 'Test',
      lastName: 'Kullanıcı',
      passwordHash: userHash,
      role: UserRole.USER,
      status: UserStatus.ACTIVE,
      emailVerified: true,
    },
  });
  console.log('✅ Test user:', testUser.email);

  // Categories
  const categories = await Promise.all([
    prisma.category.upsert({
      where: { slug: 'takviyeler' },
      update: {},
      create: { name: 'Takviyeler', slug: 'takviyeler', description: 'Protein, kreatin ve diğer takviyeler', sortOrder: 1 },
    }),
    prisma.category.upsert({
      where: { slug: 'ekipmanlar' },
      update: {},
      create: { name: 'Ekipmanlar', slug: 'ekipmanlar', description: 'Fitness ekipmanları', sortOrder: 2 },
    }),
    prisma.category.upsert({
      where: { slug: 'giyim' },
      update: {},
      create: { name: 'Giyim', slug: 'giyim', description: 'Spor giyim', sortOrder: 3 },
    }),
    prisma.category.upsert({
      where: { slug: 'kurslar' },
      update: {},
      create: { name: 'Kurslar', slug: 'kurslar', description: 'Online fitness kursları', sortOrder: 4 },
    }),
    prisma.category.upsert({
      where: { slug: 'e-kitaplar' },
      update: {},
      create: { name: 'E-Kitaplar', slug: 'e-kitaplar', description: 'Dijital içerikler', sortOrder: 5 },
    }),
  ]);
  console.log('✅ Categories:', categories.map((c) => c.name).join(', '));

  // Sample affiliate product
  const affiliateProduct = await prisma.product.upsert({
    where: { slug: 'optimum-nutrition-whey-protein' },
    update: {},
    create: {
      name: 'Optimum Nutrition Gold Standard Whey 2.27kg',
      slug: 'optimum-nutrition-whey-protein',
      shortDesc: 'Dünya 1 numaralı whey protein. 24g protein, 5.5g BCAA.',
      description: 'Gold Standard Whey, dünya çapında en çok satan whey protein markasıdır. Her porsiyonda 24g protein, 5.5g BCAA ve 4g glutamin içerir.',
      type: ProductType.AFFILIATE,
      price: 1299,
      comparePrice: 1499,
      currency: 'TRY',
      status: ProductStatus.PUBLISHED,
      isFeatured: true,
      isTrending: true,
      tags: ['protein', 'whey', 'takviye', 'kas'],
      affiliateProduct: {
        create: {
          affiliateUrl: 'https://example.com/on-whey-affiliate',
          brand: 'Optimum Nutrition',
          platform: 'Trendyol',
          commissionRate: 5,
        },
      },
      categories: { create: [{ categoryId: categories[0].id }] },
    },
  });
  console.log('✅ Affiliate product:', affiliateProduct.name);

  // Sample course product
  const courseProduct = await prisma.product.upsert({
    where: { slug: 'baslangic-fitness-programi' },
    update: {},
    create: {
      name: 'Başlangıç Fitness Programı — 12 Hafta',
      slug: 'baslangic-fitness-programi',
      shortDesc: 'Sıfırdan başlayanlara özel 12 haftalık kapsamlı program.',
      description: 'Hiç spor deneyimi olmasa bile bu program ile 12 haftada formunuzu değiştirin. Beslenme rehberi dahildir.',
      type: ProductType.COURSE,
      price: 499,
      currency: 'TRY',
      status: ProductStatus.PUBLISHED,
      isFeatured: true,
      tags: ['kurs', 'başlangıç', 'program', 'beslenme'],
      course: {
        create: {
          level: CourseLevel.BEGINNER,
          language: 'tr',
          requirements: ['Herhangi bir ekipman gerekmez', 'Haftada 3 gün 45 dakika'],
          objectives: ['Temel egzersizleri öğrenmek', 'Düzenli spor alışkanlığı kazanmak', '12 haftada görünür değişim'],
          targetAudience: ['Sporla hiç tanışmayanlar', '40 yaş üstü bireyler'],
          totalDuration: 1440,
          hasCertificate: true,
          sections: {
            create: [
              {
                title: 'Başlangıç — Temel Bilgiler',
                sortOrder: 1,
                lessons: {
                  create: [
                    {
                      title: 'Programa Hoş Geldiniz',
                      type: 'VIDEO',
                      videoDuration: 5,
                      isPreview: true,
                      sortOrder: 1,
                    },
                    {
                      title: 'Temel Fitness Prensipleri',
                      type: 'VIDEO',
                      videoDuration: 15,
                      sortOrder: 2,
                    },
                  ],
                },
              },
            ],
          },
        },
      },
      categories: { create: [{ categoryId: categories[3].id }] },
    },
  });
  console.log('✅ Course product:', courseProduct.name);

  // Sample digital product
  const digitalProduct = await prisma.product.upsert({
    where: { slug: 'beslenme-rehberi-pdf' },
    update: {},
    create: {
      name: 'Sporcu Beslenme Rehberi — PDF',
      slug: 'beslenme-rehberi-pdf',
      shortDesc: '100 sayfalık kapsamlı sporcu beslenme rehberi.',
      type: ProductType.DIGITAL,
      price: 149,
      currency: 'TRY',
      status: ProductStatus.PUBLISHED,
      tags: ['pdf', 'beslenme', 'rehber', 'diyet'],
      isDigitalDownload: true,
      digitalProduct: {
        create: {
          fileUrl: 'fitness-platform/digital/sporcu-beslenme-rehberi',
          fileName: 'sporcu-beslenme-rehberi.pdf',
          fileType: 'application/pdf',
          fileSize: 5242880, // 5MB
          version: '1.0',
        },
      },
      categories: { create: [{ categoryId: categories[4].id }] },
    },
  });
  console.log('✅ Digital product:', digitalProduct.name);

  // Site settings
  await prisma.siteSettings.upsert({
    where: { id: 'default' },
    update: {},
    create: {
      id: 'default',
      siteName: 'FitnessPlatform',
      siteDescription: 'Fitness ekipmanları, takviyeler, kurslar ve daha fazlası',
      primaryColor: '#f97316',
      currency: 'TRY',
      currencySymbol: '₺',
      contactEmail: 'info@fitnessplatform.com',
    },
  });
  console.log('✅ Site settings');

  console.log('\n🎉 Seeding complete!');
}

main()
  .catch((e) => {
    console.error('❌ Seed error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
