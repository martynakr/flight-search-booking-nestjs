import {
  CreateTableCommand,
  CreateTableCommandInput,
  DescribeTableCommand,
  DynamoDBClient,
  ListTablesCommand,
  waitUntilTableExists,
  UpdateTableCommand,
} from '@aws-sdk/client-dynamodb';

const client = new DynamoDBClient({
  endpoint: process.env.DYNAMODB_ENDPOINT ?? 'http://localhost:8000',
  region: process.env.AWS_REGION ?? 'ap-southeast-2',
  credentials: { accessKeyId: 'local', secretAccessKey: 'local' },
});

const tables: CreateTableCommandInput[] = [
  {
    TableName: 'flights',
    BillingMode: 'PAY_PER_REQUEST',
    AttributeDefinitions: [
      { AttributeName: 'flightNumber', AttributeType: 'S' },
      { AttributeName: 'departureDate', AttributeType: 'S' },
    ],
    KeySchema: [
      { AttributeName: 'flightNumber', KeyType: 'HASH' },
      { AttributeName: 'departureDate', KeyType: 'RANGE' },
    ],
    StreamSpecification: { StreamEnabled: true, StreamViewType: 'NEW_IMAGE' },
  },
  {
    TableName: 'bookings',
    BillingMode: 'PAY_PER_REQUEST',
    AttributeDefinitions: [{ AttributeName: 'bookingRef', AttributeType: 'S' }],
    KeySchema: [{ AttributeName: 'bookingRef', KeyType: 'HASH' }],
  },
];

async function main(): Promise<void> {
  const { TableNames: existing = [] } = await client.send(
    new ListTablesCommand({}),
  );

  for (const table of tables) {
    const name = table.TableName!;

    if (existing.includes(name)) {
      const { Table: current } = await client.send(
        new DescribeTableCommand({ TableName: name }),
      );

      if (
        table.StreamSpecification &&
        !current?.StreamSpecification?.StreamEnabled
      ) {
        await client.send(
          new UpdateTableCommand({
            TableName: name,
            StreamSpecification: table.StreamSpecification,
          }),
        );
      }

      console.log(`Table "${name}" already exists, skipping`);

      continue;
    }

    await client.send(new CreateTableCommand(table));
    await waitUntilTableExists(
      { client, maxWaitTime: 30 },
      { TableName: name },
    );
    console.log(`Table "${name}" created`);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
