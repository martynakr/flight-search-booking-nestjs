import { Injectable } from '@nestjs/common';
import { Flight } from './flight.entity';
import { DynamoDBDocumentClient, GetCommand } from '@aws-sdk/lib-dynamodb';

@Injectable()
export class FlightsRepository {
  constructor(private readonly client: DynamoDBDocumentClient) {}

  async findOne(
    flightNumber: string,
    departureDate: string,
  ): Promise<Flight | undefined> {
    const result = await this.client.send(
      new GetCommand({
        TableName: 'flights',
        Key: { flightNumber, departureDate },
      }),
    );

    return result.Item as Flight | undefined;
  }
}
