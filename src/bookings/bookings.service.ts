import { Injectable } from '@nestjs/common';
import { randomInt } from 'node:crypto';
import { DateTime } from 'luxon';
import { FlightsService } from '../flights/flights.service';
import { Flight } from '../flights/flight.entity';
import { NotFoundError } from '../common/errors/not-found.error';
import { BusinessRuleError } from '../common/errors/business-rule.error';
import { Booking } from './booking.entity';
import { CreateBookingDto } from './dto/create-booking.dto';
import {
  BookingRefTakenError,
  BookingsRepository,
} from './bookings.repository';

// No 0/O or 1/I, so a reference is easy to read out on the phone
const BOOKING_REF_CHARACTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const BOOKING_REF_LENGTH = 6;
const MAX_BOOKING_REF_ATTEMPTS = 3;

@Injectable()
export class BookingsService {
  constructor(
    private readonly flightsService: FlightsService,
    private readonly bookingsRepository: BookingsRepository,
  ) {}

  public async createBooking(dto: CreateBookingDto): Promise<Booking> {
    let flight: Flight;
    try {
      flight = await this.flightsService.findFlight(
        dto.flightNumber,
        dto.departureDate,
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

    // A new reference is tried if the random one is already taken. This is very rare
    for (let attempt = 1; attempt <= MAX_BOOKING_REF_ATTEMPTS; attempt++) {
      const booking: Booking = {
        bookingRef: this.generateBookingRef(),
        flightNumber: flight.flightNumber,
        departureDate: flight.departureDate,
        passengerFirstName: dto.passengerFirstName,
        passengerLastName: dto.passengerLastName,
        contactEmail: dto.contactEmail,
        status: 'PENDING_PAYMENT',
        priceCents: flight.priceCents,
        currency: flight.currency,
        createdAt: new Date().toISOString(),
      };

      try {
        await this.bookingsRepository.createBooking(booking);
        return booking;
      } catch (error) {
        if (!(error instanceof BookingRefTakenError)) {
          throw error;
        }
      }
    }

    throw new Error('Could not generate a unique booking reference');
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
