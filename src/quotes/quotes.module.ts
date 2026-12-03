import { Module } from '@nestjs/common';
import { QuotesController } from './quotes.controller';
import { QuotesService } from './quotes.service';
import { QuotesRepository } from './quotes.repository';
import { DynamoDBModule } from '../dynamodb/dynamodb.module';
import { FlightsModule } from '../flights/flights.module';

@Module({
  imports: [DynamoDBModule, FlightsModule],
  controllers: [QuotesController],
  providers: [QuotesService, QuotesRepository],
  exports: [QuotesService],
})
export class QuotesModule {}
