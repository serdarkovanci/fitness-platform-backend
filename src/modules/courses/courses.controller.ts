import {
  Controller,
  Get,
  Post,
  Put,
  Param,
  Body,
  Query,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { CoursesService } from './courses.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { CurrentUser, Roles } from '../../common/decorators';
import { UserRole } from '@prisma/client';

@ApiTags('Courses')
@Controller('courses')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class CoursesController {
  constructor(private readonly coursesService: CoursesService) {}

  @Get('my')
  @ApiOperation({ summary: 'Get enrolled courses' })
  getEnrollments(
    @CurrentUser('id') userId: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.coursesService.getUserEnrollments(userId, page, limit);
  }

  @Get(':courseId/content')
  @ApiOperation({ summary: 'Get full course content (enrolled users only)' })
  getCourseContent(@Param('courseId') courseId: string, @CurrentUser('id') userId: string) {
    return this.coursesService.getCourseContent(courseId, userId);
  }

  @Get('lessons/:lessonId')
  @ApiOperation({ summary: 'Get lesson content' })
  getLesson(@Param('lessonId') lessonId: string, @CurrentUser('id') userId: string) {
    return this.coursesService.getLessonContent(lessonId, userId);
  }

  @Put('lessons/:lessonId/progress')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Update lesson progress' })
  updateProgress(
    @Param('lessonId') lessonId: string,
    @CurrentUser('id') userId: string,
    @Body() body: { watchedSeconds?: number; completed?: boolean },
  ) {
    return this.coursesService.updateLessonProgress(lessonId, userId, body);
  }

  // Admin
  @Post(':courseId/sections')
  @Roles(UserRole.ADMIN, UserRole.MODERATOR)
  @ApiOperation({ summary: '[Admin] Add section to course' })
  addSection(
    @Param('courseId') courseId: string,
    @Body() body: { title: string; sortOrder?: number; description?: string },
  ) {
    return this.coursesService.addCourseSection(courseId, body);
  }

  @Post('sections/:sectionId/lessons')
  @Roles(UserRole.ADMIN, UserRole.MODERATOR)
  @ApiOperation({ summary: '[Admin] Add lesson to section' })
  addLesson(
    @Param('sectionId') sectionId: string,
    @Body() body: any,
  ) {
    return this.coursesService.addLesson(sectionId, body);
  }
}
