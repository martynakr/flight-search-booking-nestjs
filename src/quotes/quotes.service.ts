import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { DateTime } from 'luxon';
import { FlightsService } from '../flights/flights.service';
import { Flight } from '../flights/flight.entity';
import { NotFoundError } from '../common/errors/not-found.error';
import { BusinessRuleError } from '../common/errors/business-rule.error';
import { Quote } from './quote.entity';
import { QuotesRepository } from './quotes.repository';

const QUOTE_VALID_FOR_MINUTES = 15;

@Injectable()
export class QuotesService {
  constructor(
    private readonly flightsService: FlightsService,
    private readonly quotesRepository: QuotesRepository,
  ) {}

  public async createQuote(
    flightNumber: string,
    departureDate: string,
  ): Promise<Quote> {
    let flight: Flight;
    try {
      // Read from DynamoDB, not Elasticsearch, so the price is the live one
      flight = await this.flightsService.findFlight(
        flightNumber,
        departureDate,
      );
    } catch (error) {
      if (error instanceof NotFoundError) {
        throw new BusinessRuleError(error.message);
      }
      throw error;
    }

    if (DateTime.fromISO(flight.departureAtUtc) <= DateTime.now()) {
      throw new BusinessRuleError('Flight has already departed');
    }

    const quote: Quote = {
      quoteId: randomUUID(),
      flightNumber: flight.flightNumber,
      departureDate: flight.departureDate,
      priceCents: flight.priceCents,
      currency: flight.currency,
      // Seconds, because DynamoDB TTL ignores milliseconds
      expiresAt: Math.floor(
        DateTime.now().plus({ minutes: QUOTE_VALID_FOR_MINUTES }).toSeconds(),
      ),
    };

    await this.quotesRepository.save(quote);
    return quote;
  }

  // An expired quote can still be in the table, because TTL deletes it later. So expiry is checked by the caller
  public async findQuote(quoteId: string): Promise<Quote> {
    const quote = await this.quotesRepository.findById(quoteId);

    if (!quote) {
      throw new NotFoundError(`Quote ${quoteId} not found`);
    }
    return quote;
  }

  public isExpired(quote: Quote): boolean {
    return quote.expiresAt <= DateTime.now().toSeconds();
  }
}
