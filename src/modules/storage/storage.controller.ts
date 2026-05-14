import {
  Controller,
  Post,
  UseInterceptors,
  UploadedFile,
  UploadedFiles,
  UseGuards,
  Query,
  BadRequestException,
  ParseFilePipe,
  MaxFileSizeValidator,
  FileTypeValidator,
} from '@nestjs/common';
import { FileInterceptor, FilesInterceptor } from '@nestjs/platform-express';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiConsumes } from '@nestjs/swagger';
import { StorageService, UploadFolder } from './storage.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';

const MAX_IMAGE_SIZE = 5 * 1024 * 1024; // 5MB
const MAX_FILE_SIZE = 100 * 1024 * 1024; // 100MB

@ApiTags('Storage')
@Controller('upload')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class StorageController {
  constructor(private readonly storageService: StorageService) {}

  @Post('image')
  @ApiOperation({ summary: 'Upload a single image' })
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_IMAGE_SIZE } }))
  async uploadImage(
    @UploadedFile(
      new ParseFilePipe({
        validators: [
          new MaxFileSizeValidator({ maxSize: MAX_IMAGE_SIZE }),
          new FileTypeValidator({ fileType: /image\/(jpeg|png|webp|gif)/ }),
        ],
      }),
    )
    file: Express.Multer.File,
    @Query('folder') folder: UploadFolder = 'misc',
  ) {
    const result = await this.storageService.uploadImage(file.buffer, folder);
    return { url: result.url, publicId: result.publicId };
  }

  @Post('images')
  @ApiOperation({ summary: 'Upload multiple images (max 10)' })
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FilesInterceptor('files', 10, { limits: { fileSize: MAX_IMAGE_SIZE } }))
  async uploadImages(
    @UploadedFiles() files: Express.Multer.File[],
    @Query('folder') folder: UploadFolder = 'products',
  ) {
    if (!files?.length) throw new BadRequestException('Dosya seçilmedi');
    const results = await Promise.all(
      files.map((f) => this.storageService.uploadImage(f.buffer, folder)),
    );
    return results.map((r) => ({ url: r.url, publicId: r.publicId }));
  }

  @Post('file')
  @ApiOperation({ summary: 'Upload a digital product file' })
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_FILE_SIZE } }))
  async uploadFile(
    @UploadedFile() file: Express.Multer.File,
    @Query('folder') folder: UploadFolder = 'digital',
  ) {
    if (!file) throw new BadRequestException('Dosya seçilmedi');
    const result = await this.storageService.uploadFile(
      file.buffer,
      file.originalname,
      folder,
    );
    return { url: result.url, publicId: result.publicId, bytes: result.bytes };
  }
}
