import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Param,
  Body,
  Query,
  Req,
  HttpCode,
  HttpStatus,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { Request } from 'express';
import { ProductsService } from './products.service';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { ProductQueryDto } from './dto/product-query.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { CurrentUser } from '../../common/decorators';
import { Roles } from '../../common/decorators';
import { Public } from '../../common/decorators';
import { UserRole } from '@prisma/client';

@ApiTags('Products')
@Controller('products')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ProductsController {
  constructor(private readonly productsService: ProductsService) {}

  @Get()
  @Public()
  @ApiOperation({ summary: 'List all published products with filtering and pagination' })
  findAll(@Query() query: ProductQueryDto, @CurrentUser('id') userId?: string) {
    return this.productsService.findAll(query, userId);
  }

  @Get('featured')
  @Public()
  @ApiOperation({ summary: 'Get featured products' })
  @ApiQuery({ name: 'type', required: false })
  getFeatured(@Query('type') type?: string) {
    return this.productsService.getFeatured(type);
  }

  @Get('trending')
  @Public()
  @ApiOperation({ summary: 'Get trending products' })
  getTrending() {
    return this.productsService.getTrending();
  }

  @Get(':id/related')
  @Public()
  @ApiOperation({ summary: 'Get related products' })
  getRelated(@Param('id') id: string, @Query('limit') limit?: number) {
    return this.productsService.getRelated(id, limit);
  }

  @Get(':slugOrId')
  @Public()
  @ApiOperation({ summary: 'Get product by slug or ID' })
  findOne(@Param('slugOrId') slugOrId: string, @CurrentUser('id') userId?: string) {
    return this.productsService.findOne(slugOrId, userId);
  }

  @Post(':id/affiliate-click')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Track affiliate link click and get redirect URL' })
  trackAffiliateClick(
    @Param('id') id: string,
    @CurrentUser('id') userId?: string,
    @Req() req?: Request,
  ) {
    const meta = {
      ipAddress: req?.ip,
      userAgent: req?.headers['user-agent'],
      referrer: req?.headers['referer'],
    };
    return this.productsService.trackAffiliateClick(id, userId, meta);
  }

  // Admin routes
  @Post()
  @Roles(UserRole.ADMIN, UserRole.MODERATOR)
  @ApiBearerAuth()
  @ApiOperation({ summary: '[Admin] Create product' })
  create(@Body() dto: CreateProductDto) {
    return this.productsService.create(dto);
  }

  @Put(':id')
  @Roles(UserRole.ADMIN, UserRole.MODERATOR)
  @ApiBearerAuth()
  @ApiOperation({ summary: '[Admin] Update product' })
  update(@Param('id') id: string, @Body() dto: UpdateProductDto) {
    return this.productsService.update(id, dto);
  }

  @Delete(':id')
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: '[Admin] Archive (soft delete) product' })
  remove(@Param('id') id: string) {
    return this.productsService.remove(id);
  }
}
