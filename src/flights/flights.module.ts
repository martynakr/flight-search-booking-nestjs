import { Module } from '@nestjs/common';
import { ElasticsearchModule } from '@nestjs/elasticsearch';
import { FlightsController } from './flights.controller';
import { FlightsService } from './flights.service';
import { FlightsSearchRepository } from './search/flights-search.repository';
import { FlightsRepository } from './flights.repository';
import { AirportsModule } from '../airports/airports.module';
import { DynamoDBModule } from '../dynamodb/dynamodb.module';

@Module({
  imports: [
    ElasticsearchModule.register({
      node: process.env.ELASTICSEARCH_NODE ?? 'http://localhost:9200',
    }),
    AirportsModule,
    DynamoDBModule,
  ],
  controllers: [FlightsController],
  providers: [FlightsService, FlightsSearchRepository, FlightsRepository],
  exports: [FlightsService],
})
export class FlightsModule {}
