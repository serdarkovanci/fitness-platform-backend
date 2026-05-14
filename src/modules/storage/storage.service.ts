import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { v2 as cloudinary, UploadApiResponse } from 'cloudinary';
import { Readable } from 'stream';

export type UploadFolder = 'products' | 'avatars' | 'digital' | 'courses' | 'misc';

@Injectable()
export class StorageService {
  private readonly logger = new Logger(StorageService.name);

  constructor(private config: ConfigService) {
    cloudinary.config({
      cloud_name: config.get('CLOUDINARY_CLOUD_NAME'),
      api_key: config.get('CLOUDINARY_API_KEY'),
      api_secret: config.get('CLOUDINARY_API_SECRET'),
    });
  }

  async uploadBuffer(
    buffer: Buffer,
    folder: UploadFolder = 'misc',
    options: Record<string, any> = {},
  ): Promise<UploadApiResponse> {
    return new Promise((resolve, reject) => {
      const uploadStream = cloudinary.uploader.upload_stream(
        {
          folder: `fitness-platform/${folder}`,
          resource_type: 'auto',
          ...options,
        },
        (error, result) => {
          if (error) reject(error);
          else resolve(result!);
        },
      );

      const readable = new Readable();
      readable.push(buffer);
      readable.push(null);
      readable.pipe(uploadStream);
    });
  }

  async uploadImage(
    buffer: Buffer,
    folder: UploadFolder = 'misc',
    transformations?: string,
  ): Promise<{ url: string; publicId: string; width: number; height: number }> {
    const result = await this.uploadBuffer(buffer, folder, {
      resource_type: 'image',
      transformation: transformations || [
        { width: 1200, height: 1200, crop: 'limit', quality: 'auto:good' },
        { fetch_format: 'auto' },
      ],
    });

    return {
      url: result.secure_url,
      publicId: result.public_id,
      width: result.width,
      height: result.height,
    };
  }

  async uploadFile(
    buffer: Buffer,
    originalName: string,
    folder: UploadFolder = 'digital',
  ): Promise<{ url: string; publicId: string; bytes: number; format: string }> {
    const result = await this.uploadBuffer(buffer, folder, {
      resource_type: 'raw',
      use_filename: true,
      unique_filename: true,
      public_id: originalName.replace(/\.[^/.]+$/, ''), // remove extension
    });

    return {
      url: result.secure_url,
      publicId: result.public_id,
      bytes: result.bytes,
      format: result.format,
    };
  }

  async deleteFile(publicId: string, resourceType: 'image' | 'raw' | 'video' = 'image') {
    try {
      await cloudinary.uploader.destroy(publicId, { resource_type: resourceType });
      return true;
    } catch (err) {
      this.logger.error(`Failed to delete file ${publicId}:`, err);
      return false;
    }
  }

  generateSignedUrl(publicId: string, expiresInSeconds = 3600): string {
    const timestamp = Math.round(Date.now() / 1000) + expiresInSeconds;
    return cloudinary.url(publicId, {
      resource_type: 'raw',
      type: 'authenticated',
      expires_at: timestamp,
      sign_url: true,
    });
  }
}
