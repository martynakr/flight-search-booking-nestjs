import { Test } from '@nestjs/testing';
import { QuotesService } from './quotes.service';
import { QuotesRepository } from './quotes.repository';
import { FlightsService } from '../flights/flights.service';

describe('QuotesService', () => {
  let service: QuotesService;

  beforeEach(async () => {
    const module = await Test.createTestingModule({
      providers: [
        QuotesService,
        { provide: FlightsService, useValue: { findFlight: jest.fn() } },
        { provide: QuotesRepository, useValue: { save: jest.fn() } },
      ],
    }).compile();

    service = module.get(QuotesService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
