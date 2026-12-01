import { Currency } from '../flights/flight.entity';

export interface Quote {
  quoteId: string;
  flightNumber: string;
  departureDate: string;
  priceCents: number;
  currency: Currency;
  // Unix time in seconds, not milliseconds. DynamoDB TTL only works with seconds
  expiresAt: number;
}
