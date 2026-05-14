import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../../database/prisma/prisma.service';

@Injectable()
export class CoursesService {
  constructor(private prisma: PrismaService) {}

  async getCourseContent(courseId: string, userId: string) {
    const enrollment = await this.prisma.courseEnrollment.findUnique({
      where: { userId_courseId: { userId, courseId } } as any,
    });
    if (!enrollment) throw new ForbiddenException('Bu kursa erişiminiz yok');

    const course = await this.prisma.course.findUnique({
      where: { id: courseId },
      include: {
        product: { select: { name: true, thumbnail: true } },
        sections: {
          include: {
            lessons: {
              orderBy: { sortOrder: 'asc' },
            },
          },
          orderBy: { sortOrder: 'asc' },
        },
      },
    });

    if (!course) throw new NotFoundException('Kurs bulunamadı');

    // Fetch lesson progress
    const lessonIds = course.sections.flatMap((s) => s.lessons.map((l) => l.id));
    const progress = await this.prisma.lessonProgress.findMany({
      where: { userId, lessonId: { in: lessonIds } },
    });
    const progressMap = new Map(progress.map((p) => [p.lessonId, p]));

    const sectionsWithProgress = course.sections.map((section) => ({
      ...section,
      lessons: section.lessons.map((lesson) => ({
        ...lesson,
        progress: progressMap.get(lesson.id) || null,
      })),
    }));

    return { ...course, sections: sectionsWithProgress, enrollment };
  }

  async getLessonContent(lessonId: string, userId: string) {
    const lesson = await this.prisma.lesson.findUnique({
      where: { id: lessonId },
      include: { section: { include: { course: true } } },
    });

    if (!lesson) throw new NotFoundException('Ders bulunamadı');

    // Check if preview
    if (!lesson.isPreview) {
      const enrollment = await this.prisma.courseEnrollment.findFirst({
        where: { userId, courseId: lesson.section.courseId },
      });
      if (!enrollment) throw new ForbiddenException('Bu derse erişiminiz yok');
    }

    return lesson;
  }

  async updateLessonProgress(
    lessonId: string,
    userId: string,
    data: { watchedSeconds?: number; completed?: boolean },
  ) {
    const lesson = await this.prisma.lesson.findUnique({
      where: { id: lessonId },
      include: { section: true },
    });
    if (!lesson) throw new NotFoundException('Ders bulunamadı');

    const enrollment = await this.prisma.courseEnrollment.findFirst({
      where: { userId, courseId: lesson.section.courseId },
    });
    if (!enrollment) throw new ForbiddenException('Bu kursa kayıtlı değilsiniz');

    const progress = await this.prisma.lessonProgress.upsert({
      where: { userId_lessonId: { userId, lessonId } },
      create: {
        userId,
        lessonId,
        watchedSeconds: data.watchedSeconds || 0,
        isCompleted: data.completed || false,
        completedAt: data.completed ? new Date() : null,
      },
      update: {
        ...(data.watchedSeconds !== undefined && { watchedSeconds: data.watchedSeconds }),
        ...(data.completed !== undefined && {
          isCompleted: data.completed,
          completedAt: data.completed ? new Date() : null,
        }),
      },
    });

    // Update enrollment progress
    await this.updateEnrollmentProgress(enrollment.id, lesson.section.courseId, userId);

    return progress;
  }

  async getUserEnrollments(userId: string, page = 1, limit = 10) {
    const skip = (page - 1) * limit;
    const [items, total] = await Promise.all([
      this.prisma.courseEnrollment.findMany({
        where: { userId },
        include: {
          course: {
            include: {
              product: { select: { name: true, thumbnail: true, slug: true } },
              _count: { select: { sections: true } },
            },
          },
        },
        orderBy: { enrolledAt: 'desc' } as any,
        skip,
        take: limit,
      }),
      this.prisma.courseEnrollment.count({ where: { userId } }),
    ]);

    return {
      data: items,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  async addCourseSection(courseId: string, data: { title: string; sortOrder?: number; description?: string }) {
    return this.prisma.courseSection.create({
      data: { courseId, ...data },
    });
  }

  async addLesson(
    sectionId: string,
    data: {
      title: string;
      type: any;
      videoUrl?: string;
      content?: string;
      videoDuration?: number;
      sortOrder?: number;
      isPreview?: boolean;
    },
  ) {
    return this.prisma.lesson.create({
      data: { sectionId, ...data },
    });
  }

  private async updateEnrollmentProgress(
    enrollmentId: string,
    courseId: string,
    userId: string,
  ) {
    const course = await this.prisma.course.findUnique({
      where: { id: courseId },
      include: { sections: { include: { lessons: true } } },
    });

    const allLessonIds = course?.sections.flatMap((s) => s.lessons.map((l) => l.id)) || [];
    if (!allLessonIds.length) return;

    const completed = await this.prisma.lessonProgress.count({
      where: { userId, lessonId: { in: allLessonIds }, isCompleted: true },
    });

    const progressPercentage = Math.round((completed / allLessonIds.length) * 100);
    const isCompleted = progressPercentage === 100;

    await this.prisma.courseEnrollment.update({
      where: { id: enrollmentId },
      data: {
        progressPercentage,
        completedAt: isCompleted ? new Date() : null,
      },
    });
  }
}
