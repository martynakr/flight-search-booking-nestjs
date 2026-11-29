import {
  DescribeStreamCommand,
  DynamoDBStreamsClient,
  GetRecordsCommand,
  GetShardIteratorCommand,
  ShardIteratorType,
} from '@aws-sdk/client-dynamodb-streams';
import { DescribeTableCommand, DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { Client } from '@elastic/elasticsearch';
import { indexFlightChanges } from '../src/flights/search/flights-indexer';

// Local stand-in for the Lambda: on AWS, the stream calls the Lambda and none of this polling code is needed

const streams = new DynamoDBStreamsClient({
  endpoint: process.env.DYNAMODB_ENDPOINT ?? 'http://localhost:8000',
  region: process.env.AWS_REGION ?? 'ap-southeast-2',
  credentials: { accessKeyId: 'local', secretAccessKey: 'local' },
});

const dynamo = new DynamoDBClient({
  endpoint: process.env.DYNAMODB_ENDPOINT ?? 'http://localhost:8000',
  region: process.env.AWS_REGION ?? 'ap-southeast-2',
  credentials: { accessKeyId: 'local', secretAccessKey: 'local' },
});

const elasticsearch = new Client({
  node: process.env.ELASTICSEARCH_NODE ?? 'http://localhost:9200',
});

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const findOpenShardId = async (streamArn: string) => {
  const { StreamDescription } = await streams.send(
    new DescribeStreamCommand({ StreamArn: streamArn }),
  );

  return StreamDescription!.Shards!.find(
    (shard) => !shard.SequenceNumberRange?.EndingSequenceNumber,
  )?.ShardId;
};

const main = async () => {
  const { Table } = await dynamo.send(
    new DescribeTableCommand({ TableName: 'flights' }),
  );
  const streamArn = Table!.LatestStreamArn!;

  // The first shard is read from now. Shards opened later are read from their start, so no change is missed
  let iteratorType: ShardIteratorType = 'LATEST';

  console.log('Listening for flight changes...');

  while (true) {
    const shardId = await findOpenShardId(streamArn);
    if (!shardId) {
      await wait(1000);
      continue;
    }

    const { ShardIterator } = await streams.send(
      new GetShardIteratorCommand({
        StreamArn: streamArn,
        ShardId: shardId,
        ShardIteratorType: iteratorType,
      }),
    );
    let iterator = ShardIterator;

    // Read this shard until it is closed. Then go back and find the next open one
    while (iterator) {
      const { Records, NextShardIterator } = await streams.send(
        new GetRecordsCommand({ ShardIterator: iterator }),
      );

      if (Records && Records.length > 0) {
        await indexFlightChanges(elasticsearch, Records);
        console.log(`Synced ${Records.length} flight changes`);
      }

      iterator = NextShardIterator;
      await wait(1000);
    }

    iteratorType = 'TRIM_HORIZON';
  }
};

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
