import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, UpdateCommand } from '@aws-sdk/lib-dynamodb';

const client = DynamoDBDocumentClient.from(
  new DynamoDBClient({
    endpoint: process.env.DYNAMODB_ENDPOINT ?? 'http://localhost:8000',
    region: process.env.AWS_REGION ?? 'ap-southeast-2',
    credentials: { accessKeyId: 'local', secretAccessKey: 'local' },
  }),
);

// Usage: npm run flights:set-price -- <flightNumber> <departureDate> <priceCents>
// Example: npm run flights:set-price -- QF401 2026-11-30 17900
const [flightNumber, departureDate, priceCents] = process.argv.slice(2);
console.log(flightNumber, departureDate, priceCents);

const main = async () => {
  await client.send(
    new UpdateCommand({
      TableName: 'flights',
      Key: { flightNumber, departureDate },
      UpdateExpression: 'SET priceCents = :price',
      ConditionExpression: 'attribute_exists(flightNumber)',
      ExpressionAttributeValues: { ':price': Number(priceCents) },
    }),
  );
  console.log(
    `${flightNumber} on ${departureDate} now costs ${priceCents} cents`,
  );
};

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
