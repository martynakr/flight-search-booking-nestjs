import { Injectable } from '@nestjs/common';
import {
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
} from '@aws-sdk/lib-dynamodb';
import { Quote } from './quote.entity';

@Injectable()
export class QuotesRepository {
  constructor(private readonly client: DynamoDBDocumentClient) {}

  async save(quote: Quote): Promise<void> {
    await this.client.send(
      new PutCommand({
        TableName: 'quotes',
        Item: quote,
      }),
    );
  }

  async findById(quoteId: string): Promise<Quote | undefined> {
    const result = await this.client.send(
      new GetCommand({
        TableName: 'quotes',
        Key: { quoteId },
      }),
    );

    return result.Item as Quote | undefined;
  }
}
