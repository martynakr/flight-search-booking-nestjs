import { Injectable } from '@nestjs/common';
import { TransactionCanceledException } from '@aws-sdk/client-dynamodb';
import {
  DynamoDBDocumentClient,
  TransactWriteCommand,
} from '@aws-sdk/lib-dynamodb';
import { Booking } from './booking.entity';
import { ConflictError } from '../common/errors/conflict.error';

export class BookingRefTakenError extends Error {
  constructor(bookingRef: string) {
    super(`Booking reference ${bookingRef} is already taken`);
    this.name = 'BookingRefTakenError';
  }
}

@Injectable()
export class BookingsRepository {
  constructor(private readonly client: DynamoDBDocumentClient) {}

  async createBooking(booking: Booking): Promise<void> {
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
                ConditionExpression: 'seatsAvailable > :zero',
                ExpressionAttributeValues: { ':one': 1, ':zero': 0 },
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
          throw new ConflictError('No seats left on this flight');
        }
        if (bookingPut?.Code === 'ConditionalCheckFailed') {
          throw new BookingRefTakenError(booking.bookingRef);
        }
      }
      throw error;
    }
  }
}
