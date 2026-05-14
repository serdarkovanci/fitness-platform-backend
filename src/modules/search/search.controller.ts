import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { SearchService } from './search.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { Public } from '../../common/decorators';

@ApiTags('Search')
@Controller('search')
@UseGuards(JwtAuthGuard)
export class SearchController {
  constructor(private readonly searchService: SearchService) {}

  @Get()
  @Public()
  @ApiOperation({ summary: 'Full-text search across products and categories' })
  search(@Query('q') query: string, @Query('limit') limit?: number) {
    return this.searchService.search(query, limit);
  }

  @Get('suggestions')
  @Public()
  @ApiOperation({ summary: 'Autocomplete suggestions' })
  getSuggestions(@Query('q') query: string) {
    return this.searchService.getSuggestions(query);
  }
}
