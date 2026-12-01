import { Controller, Post } from '@nestjs/common';

@Controller('quotes')
export class QuotesController {
  @Post()
  async createQuote() {}
}
