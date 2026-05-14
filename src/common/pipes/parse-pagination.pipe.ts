import { PipeTransform, Injectable } from '@nestjs/common';

export interface PaginationParams {
  page: number;
  limit: number;
  skip: number;
}

@Injectable()
export class ParsePaginationPipe implements PipeTransform {
  transform(value: { page?: string; limit?: string }): PaginationParams {
    const page = Math.max(parseInt(value?.page as string) || 1, 1);
    const limit = Math.min(Math.max(parseInt(value?.limit as string) || 20, 1), 100);
    return { page, limit, skip: (page - 1) * limit };
  }
}
