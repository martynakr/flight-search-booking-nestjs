import { Injectable } from '@nestjs/common';
import { randomInt } from 'node:crypto';
import { ConflictError } from '../common/errors/conflict.error';
import { QuotesService } from '../quotes/quotes.service';
import { Quote } from '../quotes/quote.entity';
import { Booking } from './booking.entity';
import { CreateBookingDto } from './dto/create-booking.dto';
import {
  BookingRefTakenError,
  BookingsRepository,
  PriceChangedError,
} from './bookings.repository';

// No 0/O or 1/I, so a reference is easy to read out on the phone
const BOOKING_REF_CHARACTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const BOOKING_REF_LENGTH = 6;
const MAX_BOOKING_REF_ATTEMPTS = 3;

@Injectable()
export class BookingsService {
  constructor(
    private readonly quotesService: QuotesService,
    private readonly bookingsRepository: BookingsRepository,
  ) {}

  public async createBooking(dto: CreateBookingDto): Promise<Booking> {
    const quote = await this.quotesService.findQuote(dto.quoteId);

    if (this.quotesService.isExpired(quote)) {
      throw await this.quoteNoLongerValid(
        quote,
        'QUOTE_EXPIRED',
        'The quote has expired',
      );
    }

    // A new reference is tried if the random one is already taken. This is very rare
    for (let attempt = 1; attempt <= MAX_BOOKING_REF_ATTEMPTS; attempt++) {
      const booking: Booking = {
        bookingRef: this.generateBookingRef(),
        flightNumber: quote.flightNumber,
        departureDate: quote.departureDate,
        passengerFirstName: dto.passengerFirstName,
        passengerLastName: dto.passengerLastName,
        contactEmail: dto.contactEmail,
        status: 'PENDING_PAYMENT',
        priceCents: quote.priceCents,
        currency: quote.currency,
        createdAt: new Date().toISOString(),
      };

      try {
        await this.bookingsRepository.save(booking);
        return booking;
      } catch (error) {
        if (error instanceof PriceChangedError) {
          throw await this.quoteNoLongerValid(
            quote,
            'PRICE_CHANGED',
            'The price of this flight has changed',
          );
        }
        if (!(error instanceof BookingRefTakenError)) {
          throw error;
        }
      }
    }

    throw new Error('Could not generate a unique booking reference');
  }

  // The user never pays a price they did not see. So a new quote is made and sent back for them to accept
  private async quoteNoLongerValid(
    oldQuote: Quote,
    code: 'QUOTE_EXPIRED' | 'PRICE_CHANGED',
    message: string,
  ): Promise<ConflictError> {
    const newQuote = await this.quotesService.createQuote(
      oldQuote.flightNumber,
      oldQuote.departureDate,
    );

    return new ConflictError(message, code, {
      oldPriceCents: oldQuote.priceCents,
      newQuote,
    });
  }

  private generateBookingRef(): string {
    let bookingRef = '';
    for (let i = 0; i < BOOKING_REF_LENGTH; i++) {
      bookingRef +=
        BOOKING_REF_CHARACTERS[randomInt(BOOKING_REF_CHARACTERS.length)];
    }
    return bookingRef;
  }
}
