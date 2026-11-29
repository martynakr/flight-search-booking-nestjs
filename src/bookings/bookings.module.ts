import { Module } from '@nestjs/common';
import { BookingsController } from './bookings.controller';
import { BookingsService } from './bookings.service';
import { BookingsRepository } from './bookings.repository';
import { FlightsModule } from '../flights/flights.module';
import { DynamoDBModule } from '../dynamodb/dynamodb.module';

@Module({
  imports: [FlightsModule, DynamoDBModule],
  controllers: [BookingsController],
  providers: [BookingsService, BookingsRepository],
})
export class BookingsModule {}
