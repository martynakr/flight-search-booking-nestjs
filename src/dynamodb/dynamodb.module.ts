import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import { Module } from '@nestjs/common';

@Module({
  providers: [
    {
      provide: DynamoDBDocumentClient,
      useFactory: () =>
        DynamoDBDocumentClient.from(
          new DynamoDBClient({
            endpoint: process.env.DYNAMODB_ENDPOINT ?? 'http://localhost:8000',
            region: process.env.AWS_REGION ?? 'ap-southeast-2',
            credentials: { accessKeyId: 'local', secretAccessKey: 'local' },
          }),
        ),
    },
  ],
  exports: [DynamoDBDocumentClient],
})
export class DynamoDBModule {}
