import { Injectable } from '@nestjs/common';
import {
  AttributeValue,
  TransactionCanceledException,
} from '@aws-sdk/client-dynamodb';
import {
  DynamoDBDocumentClient,
  TransactWriteCommand,
} from '@aws-sdk/lib-dynamodb';
import { unmarshall } from '@aws-sdk/util-dynamodb';
import { Booking } from './booking.entity';
import { Flight } from '../flights/flight.entity';
import { ConflictError } from '../common/errors/conflict.error';

export class BookingRefTakenError extends Error {
  constructor(bookingRef: string) {
    super(`Booking reference ${bookingRef} is already taken`);
    this.name = 'BookingRefTakenError';
  }
}

export class PriceChangedError extends Error {
  constructor(public readonly currentPriceCents: number) {
    super(`The flight price changed to ${currentPriceCents} cents`);
    this.name = 'PriceChangedError';
  }
}

@Injectable()
export class BookingsRepository {
  constructor(private readonly client: DynamoDBDocumentClient) {}

  // booking.priceCents is the quoted price. The seat is taken only if the flight still has that price
  async save(booking: Booking): Promise<void> {
    try {
      await this.client.send(
        new TransactWriteCommand({
          TransactItems: [
            {
              Update: {
                TableName: 'flights',
                Key: {
                  flightNumber: booking.flightNumber,
                  departureDate: booking.departureDate,
                },
                UpdateExpression: 'SET seatsAvailable = seatsAvailable - :one',
                ConditionExpression:
                  'seatsAvailable > :zero AND priceCents = :price',
                ExpressionAttributeValues: {
                  ':one': 1,
                  ':zero': 0,
                  ':price': booking.priceCents,
                },
                // If the condition fails, return the flight as it is now, to find out which part failed
                ReturnValuesOnConditionCheckFailure: 'ALL_OLD',
              },
            },
            {
              Put: {
                TableName: 'bookings',
                Item: booking,
                ConditionExpression: 'attribute_not_exists(bookingRef)',
              },
            },
          ],
        }),
      );
    } catch (error) {
      if (error instanceof TransactionCanceledException) {
        // One reason per item in TransactItems, in the same order
        const [seatUpdate, bookingPut] = error.CancellationReasons ?? [];

        if (seatUpdate?.Code === 'ConditionalCheckFailed') {
          this.throwSeatUpdateError(seatUpdate.Item);
        }
        if (bookingPut?.Code === 'ConditionalCheckFailed') {
          throw new BookingRefTakenError(booking.bookingRef);
        }
      }
      throw error;
    }
  }

  private throwSeatUpdateError(
    item: Record<string, AttributeValue> | undefined,
  ): never {
    // The item comes back in raw DynamoDB format, like { seatsAvailable: { N: '0' } }
    const flight = item ? (unmarshall(item) as Flight) : undefined;

    if (!flight || flight.seatsAvailable <= 0) {
      throw new ConflictError('No seats left on this flight', 'SOLD_OUT');
    }
    throw new PriceChangedError(flight.priceCents);
  }
}
