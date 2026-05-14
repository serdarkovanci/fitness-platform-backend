import {
  IsString,
  IsEnum,
  IsNumber,
  IsBoolean,
  IsArray,
  IsOptional,
  IsUrl,
  Min,
  MaxLength,
  MinLength,
  ValidateNested,
  IsObject,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ProductType, ProductStatus, CourseLevel } from '@prisma/client';

export class AffiliateProductDto {
  @ApiProperty()
  @IsUrl()
  affiliateUrl: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  brand?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  platform?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  originalUrl?: string;

  @ApiPropertyOptional()
  @IsNumber()
  @IsOptional()
  commissionRate?: number;
}

export class DigitalProductDto {
  @ApiProperty()
  @IsString()
  fileUrl: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  fileName?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  fileType?: string;

  @ApiPropertyOptional()
  @IsNumber()
  @IsOptional()
  fileSize?: number;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  version?: string;

  @ApiPropertyOptional()
  @IsNumber()
  @IsOptional()
  downloadLimit?: number;
}

export class CourseDataDto {
  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  level?: CourseLevel;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  language?: string;

  @ApiPropertyOptional()
  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  requirements?: string[];

  @ApiPropertyOptional()
  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  objectives?: string[];

  @ApiPropertyOptional()
  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  targetAudience?: string[];

  @ApiPropertyOptional()
  @IsNumber()
  @IsOptional()
  totalDuration?: number;

  @ApiPropertyOptional()
  @IsBoolean()
  @IsOptional()
  hasCertificate?: boolean;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  previewVideoUrl?: string;
}

export class CreateProductDto {
  @ApiProperty()
  @IsString()
  @MinLength(3)
  @MaxLength(200)
  name: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  @MaxLength(300)
  shortDesc?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  description?: string;

  @ApiProperty({ enum: ProductType })
  @IsEnum(ProductType)
  type: ProductType;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  price: number;

  @ApiPropertyOptional()
  @IsNumber()
  @Min(0)
  @IsOptional()
  comparePrice?: number;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  currency?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  thumbnail?: string;

  @ApiPropertyOptional()
  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  images?: string[];

  @ApiPropertyOptional()
  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  tags?: string[];

  @ApiPropertyOptional({ enum: ProductStatus })
  @IsEnum(ProductStatus)
  @IsOptional()
  status?: ProductStatus;

  @ApiPropertyOptional()
  @IsBoolean()
  @IsOptional()
  isFeatured?: boolean;

  @ApiPropertyOptional()
  @IsBoolean()
  @IsOptional()
  isTrending?: boolean;

  @ApiPropertyOptional()
  @IsBoolean()
  @IsOptional()
  isDigitalDownload?: boolean;

  @ApiPropertyOptional()
  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  categoryIds?: string[];

  @ApiPropertyOptional()
  @ValidateNested()
  @Type(() => AffiliateProductDto)
  @IsOptional()
  affiliateData?: AffiliateProductDto;

  @ApiPropertyOptional()
  @ValidateNested()
  @Type(() => DigitalProductDto)
  @IsOptional()
  digitalData?: DigitalProductDto;

  @ApiPropertyOptional()
  @ValidateNested()
  @Type(() => CourseDataDto)
  @IsOptional()
  courseData?: CourseDataDto;
}
