import {
  CreateTableCommand,
  CreateTableCommandInput,
  DescribeTableCommand,
  DescribeTimeToLiveCommand,
  DynamoDBClient,
  ListTablesCommand,
  waitUntilTableExists,
  UpdateTableCommand,
  UpdateTimeToLiveCommand,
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
  {
    TableName: 'quotes',
    BillingMode: 'PAY_PER_REQUEST',
    AttributeDefinitions: [{ AttributeName: 'quoteId', AttributeType: 'S' }],
    KeySchema: [{ AttributeName: 'quoteId', KeyType: 'HASH' }],
  },
];

// TTL is not part of CreateTable. It is turned on with a separate call, after the table exists
const ttlAttributes: Record<string, string> = {
  quotes: 'expiresAt',
};

async function enableTtl(tableName: string): Promise<void> {
  const attributeName = ttlAttributes[tableName];
  if (!attributeName) {
    return;
  }

  // Turning TTL on when it is already on is an error, so check first
  const { TimeToLiveDescription } = await client.send(
    new DescribeTimeToLiveCommand({ TableName: tableName }),
  );
  if (TimeToLiveDescription?.TimeToLiveStatus === 'ENABLED') {
    return;
  }

  await client.send(
    new UpdateTimeToLiveCommand({
      TableName: tableName,
      TimeToLiveSpecification: { Enabled: true, AttributeName: attributeName },
    }),
  );
  console.log(`TTL on "${tableName}.${attributeName}" enabled`);
}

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

      await enableTtl(name);
      continue;
    }

    await client.send(new CreateTableCommand(table));
    await waitUntilTableExists(
      { client, maxWaitTime: 30 },
      { TableName: name },
    );
    console.log(`Table "${name}" created`);

    await enableTtl(name);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
