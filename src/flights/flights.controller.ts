import { Controller, Get, Query } from '@nestjs/common';
import { SearchFlightQuery } from './dto/search-flight-query.dto';
import { FlightsService } from './flights.service';

@Controller('flights')
export class FlightsController {
  constructor(private readonly flightsService: FlightsService) {}

  @Get('search')
  async searchFlights(@Query() query: SearchFlightQuery) {
    return this.flightsService.searchFlights(query);
  }
}
