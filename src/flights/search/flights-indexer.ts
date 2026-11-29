import { AttributeValue } from '@aws-sdk/client-dynamodb';
import { _Record } from '@aws-sdk/client-dynamodb-streams';
import { unmarshall } from '@aws-sdk/util-dynamodb';
import { Client } from '@elastic/elasticsearch';
import { Flight } from '../flight.entity';
import { FLIGHTS_INDEX } from './flights-index';

export const indexFlightChanges = async (
  elasticsearch: Client,
  records: _Record[],
) => {
  for (const record of records) {
    if (record.eventName === 'REMOVE') {
      // Turns { flightNumber: { S: 'QF401' } } into { flightNumber: 'QF401' }
      const keys = unmarshall(
        record.dynamodb!.Keys as Record<string, AttributeValue>,
      );

      await elasticsearch.delete(
        {
          index: FLIGHTS_INDEX,
          id: `${keys.flightNumber}#${keys.departureDate}`,
        },
        // A flight that is not in Elasticsearch is already gone, so that is fine
        { ignore: [404] },
      );
      continue;
    }

    // INSERT or MODIFY: save the whole new version, replacing the old one
    const flight = unmarshall(
      record.dynamodb!.NewImage as Record<string, AttributeValue>,
    ) as Flight;

    await elasticsearch.index({
      index: FLIGHTS_INDEX,
      // Must match the id used by search:reindex, so the same document is replaced
      id: `${flight.flightNumber}#${flight.departureDate}`,
      document: flight,
    });
  }
};
