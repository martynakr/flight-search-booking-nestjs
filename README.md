# Flight Search & Booking

[![Backend](https://github.com/martynakr/flight-search-booking-nestjs/actions/workflows/backend.yml/badge.svg?branch=main)](https://github.com/martynakr/flight-search-booking-nestjs/actions/workflows/backend.yml)
[![Frontend](https://github.com/martynakr/flight-search-booking-nestjs/actions/workflows/frontend.yml/badge.svg?branch=main)](https://github.com/martynakr/flight-search-booking-nestjs/actions/workflows/frontend.yml)

A flight search and booking API built with NestJS and TypeScript.
DynamoDB stores flights and bookings. Elasticsearch searches flights.

## Running locally

```
docker compose up -d          # DynamoDB and Elasticsearch
npm run db:create-tables      # create the tables
npm run db:seed               # write flights to DynamoDB
npm run search:create-index   # create the Elasticsearch index
npm run search:reindex        # copy all flights to Elasticsearch
npm run search:sync           # keep Elasticsearch up to date (leave it running)
npm run start:dev             # the API, on http://localhost:3000
```

- All setup scripts are safe to run again. Existing tables and indexes are skipped, and a flight with the same key is replaced, not added twice.
- `docker compose down -v` empties both databases.
- `npm run flights:set-price -- QF401 2026-12-01 17900` changes the price of one flight.

## DynamoDB and Elasticsearch

**DynamoDB is the source of truth. Elasticsearch is a read model.**

|          | DynamoDB                               | Elasticsearch                        |
| -------- | -------------------------------------- | ------------------------------------ |
| Job      | Stores flights and bookings            | Searches flights                     |
| Holds    | The real data                          | A copy of flights, shaped for search |
| Good at  | Safe writes, like taking the last seat | Filters, sorting and pages           |
| Bookings | Yes                                    | No, bookings are never searched      |

### How Elasticsearch stays up to date

All writes go to DynamoDB only. Nothing writes to Elasticsearch directly.

```
flights table -> DynamoDB Streams -> indexer -> Elasticsearch
```

1. A flight changes in DynamoDB, for example a seat is booked.
2. DynamoDB Streams records the change, with the new version of the flight.
3. The indexer (`src/flights/search/flights-indexer.ts`) writes that version to Elasticsearch.

If Elasticsearch is down, the changes wait in the stream and are applied later.

On AWS, the stream would call a Lambda with the indexer.
Locally, `npm run search:sync` does that job: it reads the stream every second and calls the same indexer.

`search:reindex` is still useful. It rebuilds Elasticsearch from DynamoDB at any time, for example after seeding.

### Why not write to both

If the app wrote to DynamoDB and then to Elasticsearch, the second write could fail.
The two would then show different data, and nothing would fix it.

## Data model

DynamoDB tables have a partition key and can have a sort key.

- The **partition key** decides where an item is stored. It is always needed to find an item.
- The **sort key** keeps items in order inside one partition key. This allows range queries, like "all of December".
- The two **together** must be unique.

| Table      | Partition key  | Sort key        | Status |
| ---------- | -------------- | --------------- | ------ |
| `flights`  | `flightNumber` | `departureDate` | Built  |
| `bookings` | `bookingRef`   | none            | Built  |
| `quotes`   | `quoteId`      | none            | Built  |

### `flights` table

| #   | Access pattern                 | How                                                        |
| --- | ------------------------------ | ---------------------------------------------------------- |
| 1   | Get one flight                 | `flightNumber = QF1` and `departureDate = 2026-12-01`      |
| 2   | All dates for a flight number  | `flightNumber = QF1` and `departureDate` between two dates |
| 3   | Take a seat when someone books | Update by key, only if `seatsAvailable > 0`                |

`departureDate` is the local date at the departure airport.

Searching by route, like Melbourne to Sydney on 1 Dec, is done by Elasticsearch, not DynamoDB.

#### Why the flight number is the key, not the route

A booking says "book QF1 on 1 December". That is exactly the key, so taking a seat is one direct update.

With the route as the key:

- The key would need the route plus the exact time. That is harder to pass around than "QF1 on 1 Dec".
- If the departure time changes, the key changes. A key cannot be changed, so the item would have to be deleted and created again.
- Busy routes like Melbourne to Sydney would put all their writes on one partition.

So the pattern that **changes** data decides the key.

#### No secondary index

A GSI (global secondary index) would let DynamoDB search by route too. The table does not have one:

- Every write to a table is also written to each GSI, so it costs more.
- Two ways to search means twice the code and tests.
- If Elasticsearch is down, search fails, but booking still works. Booking only uses DynamoDB.

### `bookings` table

The booking reference, like `ABC123`, is the partition key. It is unique, so no sort key is needed.

- A reference has 6 characters, without `0`, `O`, `1` or `I`, so it is easy to read out on the phone.
- It is random. If it is already taken, a new one is tried, up to 3 times.

#### Guest bookings

No account is needed to book. Like airlines, a booking is found with the **booking reference + passenger last name**.
The reference alone is not enough, because it is short and could be guessed.

- A wrong reference and a wrong last name return the same "not found" error, so nobody can tell which part was right.
- The confirmation is sent to `contactEmail`.

### `quotes` table

A quote records the live price of one flight that the user saw. It is used by the booking for 15 minutes. See [Price changes and quotes](#2-price-changes-and-quotes).

A quote is a price **check**, not a price **lock**. If the flight price changes, even within the 15 minutes, the booking fails and the user is asked again.

| Field           | Example        | Notes                                          |
| --------------- | -------------- | ---------------------------------------------- |
| `quoteId`       | `0b6f1c2e-...` | Partition key. A random UUID                   |
| `flightNumber`  | `QF401`        |                                                |
| `departureDate` | `2026-12-01`   |                                                |
| `priceCents`    | `15900`        | The price in `flights` when the quote was made |
| `currency`      | `USD`          |                                                |
| `expiresAt`     | `1796083200`   | Unix time in **seconds**. Used by TTL          |

#### Expiry and TTL

TTL (Time To Live) is a DynamoDB table setting. It points to one attribute that holds a Unix time in seconds.
After that time, DynamoDB deletes the item by itself, for free.

- TTL only works with a number in seconds. An ISO string or milliseconds is ignored.
- TTL does not delete right away. An expired quote can stay in the table for a day or two.
- So the code checks `expiresAt <= now` itself. TTL is only for cleanup.
- There is no `isExpired` field. Nothing would update it when the time passes, so it would go stale.

### Booking a seat safely

A booking changes two tables at once, in one DynamoDB transaction (`TransactWriteItems`):

1. `flights`: take one seat, only if `seatsAvailable > 0` and `priceCents` is still the quoted price
2. `bookings`: create the booking with status `PENDING_PAYMENT`, only if `bookingRef` does not exist yet

Either both happen or neither does. Two people cannot get the last seat, and nobody books at a price they did not see.

If the flight condition fails, DynamoDB does not say which part failed.
So the update uses `ReturnValuesOnConditionCheckFailure: 'ALL_OLD'`, which returns the flight as it is now.
No seats left means `SOLD_OUT`. Otherwise the price changed.

A new booking holds the seat, but is not paid for yet. It becomes `CONFIRMED` after payment, or `CANCELLED` if payment fails. See [Payments](#4-payments).

### Times: local and UTC

Each flight stores its departure time twice:

| Field            | Example                     | Used for          |
| ---------------- | --------------------------- | ----------------- |
| `departureAt`    | `2026-12-01T06:00:00+11:00` | Showing to users  |
| `departureAtUtc` | `2026-11-30T19:00:00Z`      | Searching by time |

Times in different time zones are hard to compare, so searches always use UTC.

A search for 1 December from Melbourne means 1 December **in Melbourne**.
So the start and end of that local day are turned into UTC before searching:

|              | Melbourne time (UTC+11) | UTC (used in the search) |
| ------------ | ----------------------- | ------------------------ |
| Start of day | 1 Dec 00:00             | 30 Nov 13:00             |
| End of day   | 1 Dec 23:59             | 1 Dec 12:59              |

This needs each airport's time zone, for example `MEL` is `Australia/Melbourne`.

## Seed data

Flights are not written by hand. They are made from a schedule, like airlines do.

| File                          | What it holds                 | Example                               |
| ----------------------------- | ----------------------------- | ------------------------------------- |
| `scripts/data/airports.json`  | Airports and their time zones | `MEL` is in `Australia/Melbourne`     |
| `scripts/data/schedules.json` | Flights that repeat           | QF401, MEL to SYD, every day at 06:00 |

`generateFlights` (in `scripts/generate-flights.ts`) goes through each of the next 90 days, and each schedule that flies on that day.
It works out the local departure and arrival times and builds the flight. Schedules with an unknown airport are skipped.

That makes about 7,000 flights. Every flight starts with its base price and all seats free.

## Endpoints

Errors are returned as JSON with a status code:

| Status | When                                                 |
| ------ | ---------------------------------------------------- |
| `400`  | The request is not valid, for example a wrong date   |
| `404`  | Something that was asked for does not exist          |
| `409`  | A conflict with the current data, like no seats left |
| `422`  | The request is valid, but breaks a rule              |

Every response has an `X-Request-Id` header. The same id is in every log line for that request.

### `GET /flights/search`

Finds all flights on a route on one day.

```
GET /flights/search?origin=MEL&destination=SYD&date=2026-12-01
```

| Parameter     | Example      | Rules                                    |
| ------------- | ------------ | ---------------------------------------- |
| `origin`      | `MEL`        | 3-letter airport code. Lowercase is fine |
| `destination` | `SYD`        | 3-letter airport code. Lowercase is fine |
| `date`        | `2026-12-01` | `YYYY-MM-DD`. A local date at the origin |

All parameters are required. Results are sorted by departure time, and at most 100 flights are returned.

Example response:

```json
[
  {
    "flightNumber": "QF401",
    "departureDate": "2026-12-01",
    "airline": "Qantas",
    "origin": "MEL",
    "destination": "SYD",
    "departureAt": "2026-12-01T06:00:00+11:00",
    "departureAtUtc": "2026-11-30T19:00:00Z",
    "arrivalAt": "2026-12-01T07:25:00+11:00",
    "priceCents": 15900,
    "currency": "USD",
    "totalSeats": 174,
    "seatsAvailable": 174
  }
]
```

| Problem                             | Status | Message                                         |
| ----------------------------------- | ------ | ----------------------------------------------- |
| Airport code is not 3 letters       | `400`  | `origin must be a 3-letter airport code`        |
| Date is not a real `YYYY-MM-DD`     | `400`  | `date must be a real date in YYYY-MM-DD format` |
| Origin and destination are the same | `400`  | `origin and destination must be different`      |
| Airport is not known                | `400`  | `Unknown airport: XYZ`                          |
| Date is in the past at the origin   | `400`  | `date must not be in the past`                  |

### `POST /quotes`

Reads the live price of a flight from DynamoDB and saves it as a quote, which a booking can use for 15 minutes. The price is not locked. See [Price changes and quotes](#2-price-changes-and-quotes).

```json
{ "flightNumber": "QF401", "departureDate": "2026-12-05" }
```

Example response:

```json
{
  "quoteId": "a1bff2ef-f0e3-4ab0-bf9a-5920d7e8924e",
  "flightNumber": "QF401",
  "departureDate": "2026-12-05",
  "priceCents": 15900,
  "currency": "USD",
  "expiresAt": 1796089913
}
```

`expiresAt` is a Unix time in seconds.

| Problem                       | Status | Message                                |
| ----------------------------- | ------ | -------------------------------------- |
| A field is missing or invalid | `400`  | From validation                        |
| The flight does not exist     | `422`  | `Flight QF401 on 2026-12-05 not found` |
| The flight has departed       | `422`  | `Flight has already departed`          |

### `POST /bookings`

Takes one seat at the quoted price and creates a booking. See [Booking a seat safely](#booking-a-seat-safely).

```json
{
  "quoteId": "a1bff2ef-f0e3-4ab0-bf9a-5920d7e8924e",
  "passengerFirstName": "Anna",
  "passengerLastName": "Smith",
  "contactEmail": "anna@example.com"
}
```

The flight and the price come from the quote, so they are not sent again.

The response is the booking, with its `bookingRef`, `status`, `priceCents` and `currency`.
The status is always `PENDING_PAYMENT`. The booking is paid for in a separate step.

| Problem                       | Status | `error`         | New quote |
| ----------------------------- | ------ | --------------- | --------- |
| A field is missing or invalid | `400`  | `Bad Request`   | No        |
| The quote does not exist      | `404`  | `Not Found`     | No        |
| The quote has expired         | `409`  | `QUOTE_EXPIRED` | Yes       |
| The price has changed         | `409`  | `PRICE_CHANGED` | Yes       |
| No seats left                 | `409`  | `SOLD_OUT`      | No        |

A `409` with a new quote looks like this:

```json
{
  "statusCode": 409,
  "error": "PRICE_CHANGED",
  "message": "The price of this flight has changed",
  "oldPriceCents": 15900,
  "newQuote": {
    "quoteId": "5b7845f0-c2f4-4b28-b25a-bebc4cc24dfb",
    "flightNumber": "QF401",
    "departureDate": "2026-12-06",
    "priceCents": 17900,
    "currency": "USD",
    "expiresAt": 1796097039
  }
}
```

The frontend checks `error`, not `message`. The message is for people and can change.

A quote that is not found can also mean it expired and TTL already deleted it. The frontend then asks for a new quote with `POST /quotes`.

## Known issues

### A quote can be used more than once

The same `quoteId` can book several seats, for example after a double click.

**Future fix:** idempotency on `POST /bookings`. See [Retries must be safe](#retries-must-be-safe).

### Seeding is slow

`db:seed` writes one flight at a time. That is about 7,000 requests and takes around 30 seconds.
This is fine, because seeding only runs when the local database is set up or reset.

**Future fix:** `BatchWriteCommand`, which writes 25 flights in one request.

### One cabin per flight

Each flight has one price and one seat count. There is no economy, business or first class.

**Future fix:** a seat count and price per cabin. A booking would then take a seat from one cabin only.

```ts
cabins: {
  ECONOMY:  { totalSeats: 150, seatsAvailable: 12, priceCents: 19900 },
  BUSINESS: { totalSeats: 30,  seatsAvailable: 4,  priceCents: 89900 },
}
```

## Plan

The next parts follow what a real flight booking app does. Each part uses the one before it.

### 1. Booking

- Done: `POST /bookings`, in one transaction.
- Done: Elasticsearch is updated from DynamoDB Streams.
- To do: `GET /bookings/:ref?lastName=Smith`. See [Guest bookings](#guest-bookings).

### 2. Price changes and quotes

Prices in search come from Elasticsearch, so they can be a little old.
A **quote** checks the live price in DynamoDB before booking.

- Done: the `quotes` table with TTL, `POST /quotes`, and `POST /bookings` with a `quoteId`.

1. The user picks a flight. The frontend calls `POST /quotes` with the flight number and date.
2. The API reads the live price and saves a quote. A booking can use it for 15 minutes.
3. The frontend calls `POST /bookings` with the `quoteId` and the passenger details.
4. The API checks that the quote has not expired.
5. The transaction takes a seat only if `priceCents` in `flights` is still the quoted price.

The price check is part of the transaction, so the price cannot change between the check and taking the seat.

#### A price check, not a price lock

The quote does **not** promise the price for 15 minutes. If the flight price changes, the booking fails with `PRICE_CHANGED`, even one minute after the quote.

- The quote answers one question: "Is the user about to pay the price they saw?"
- The 15 minutes only limits how old that check can be. After that, the price is checked again.
- This is how most airlines and travel sites work. Fares change often, and a price is only final when the booking is made.

The other option is a price **lock**: the booking always uses the quoted price, and only seats are checked.
That is easier for the user, but the business sells the seat at the old price when the price goes up.
Airlines usually offer that only as a paid "fare hold".

#### When the quote has expired or the price changed

The API does **not** book at the new price by itself. The quote is what the user agreed to pay.

It also does not just return an error, because the user would have to start again.
Instead, it makes a **new quote** with the live price and returns it with `409 Conflict`:

```json
{
  "error": "QUOTE_EXPIRED",
  "oldPriceCents": 15900,
  "newQuote": {
    "quoteId": "7d2a9e41-...",
    "priceCents": 17900,
    "expiresAt": 1796084100
  }
}
```

The error is `PRICE_CHANGED` when the quote is still valid, but the price is different.

- The frontend asks: "The price changed from $159 to $179. Continue?"
- If yes, it calls `POST /bookings` again with the new `quoteId`. The passenger details stay in the form.
- If the price is the same, it can retry without asking.

If no seats are left, the API returns `409 Conflict` without a new quote, and the frontend shows "sold out".

### 3. Frontend

A small React app that shows what the backend can do so far:

1. Search flights
2. Pick a flight and see the quoted price
3. Enter passenger details and book
4. See the booking reference

It shows loading, errors, "price changed" and "sold out", so the failure handling is visible.
Payment and the confirmation PDF are added to it later.

### 4. Payments

A booking is paid for with a payment provider, like Stripe.
The project adds a fake one: a small separate app in Docker Compose.

| Endpoint                        | What it does                             |
| ------------------------------- | ---------------------------------------- |
| `POST /payments`                | Charges the card                         |
| `GET /payments/:idempotencyKey` | Returns the result of an earlier payment |

It can be made slow or fail on purpose, so the failure handling can be tested and shown:

```
PAYMENT_DELAY_MS=3000
PAYMENT_ERROR_RATE=0.3
```

#### How a booking is paid for

1. Take the seat and create the booking with status `PENDING_PAYMENT`, in one transaction.
2. Charge the card.
3. Payment works: the booking becomes `CONFIRMED`.
4. Payment is declined: the booking becomes `CANCELLED` and the seat is given back.

The seat is taken **before** the card is charged, so a card is never charged for a seat that is gone.

#### A timeout does not mean it failed

If the payment provider does not answer in time, the payment **may have worked**.
So the app must not cancel the booking or charge again.

- The booking stays `PENDING_PAYMENT`.
- The app asks `GET /payments/:idempotencyKey` for the real result, then confirms or cancels.
- If it still cannot find out, a job checks again later.

### 5. When the payment provider fails or is slow

| Problem                              | What the app does                                               |
| ------------------------------------ | --------------------------------------------------------------- |
| It is slow                           | Stop waiting after a timeout, for example 2 seconds             |
| It fails once (`500`, network error) | Retry up to 3 times, waiting longer each time plus a random bit |
| It keeps failing                     | Circuit breaker: stop calling it for 30 seconds and fail fast   |
| It says the request is wrong (`400`) | Do not retry. It will fail again                                |

The user gets a clear `503 Service Unavailable`, not a `500`.

The random bit (jitter) matters. Without it, every app that failed at the same moment retries at the same moment, and the slow service gets hit by all of them at once.

#### Retries must be safe

A retry is only safe if doing the same call twice has the same result.
Checking a payment is safe. Charging a card is not, because a retry could charge twice.

So each booking has an **idempotency key**, a random id made once per booking and sent with every try.
The payment provider remembers the key, and a repeat returns the first result instead of charging again.

`POST /bookings` works the same way, so a double click in the frontend does not book twice.

### 6. Confirmation PDF in S3

The confirmation PDF (the e-ticket) is made only when a booking is paid for.

```
bookings table -> DynamoDB Streams -> confirmation handler -> PDF in S3
```

1. A booking changes from `PENDING_PAYMENT` to `CONFIRMED`.
2. DynamoDB Streams records the change, with the old and the new version of the booking.
3. The handler makes the PDF only when the status **changed to** `CONFIRMED`. Other changes are skipped.
4. The PDF is saved to S3 (LocalStack locally). The user gets a link that works for a short time (a presigned URL).

This needs a stream on the `bookings` table with `NEW_AND_OLD_IMAGES`. The `flights` stream only keeps the new version.

The PDF is not made inside a request. If S3 is down, the booking and payment still work, and the PDF is made later.

### 7. Observability

- Done: JSON logs with [pino](https://github.com/pinojs/pino), with a request id in every line.
- The request id is also sent to the payment provider, so one booking can be followed from start to end.
- Every retry, timeout and circuit breaker change is logged.
- **Metrics** on `GET /metrics`: requests, errors, response times (p95), and payments by result.
- **Health check** on `GET /health`. It checks that DynamoDB and Elasticsearch can be reached.
- Later: tracing with OpenTelemetry.

### 8. Testing

| Type        | What is tested                                                                                       | Runs against                                     |
| ----------- | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| Unit        | Rules in services, retries and timeouts (with a fake clock)                                          | Fakes only                                       |
| Integration | Repositories with real queries                                                                       | DynamoDB and Elasticsearch in Docker, also in CI |
| Contract    | The app and the payment provider agree on requests and responses, with [Pact](https://docs.pact.io/) | No running services                              |
| End to end  | The whole API over HTTP                                                                              | Everything in Docker                             |

Done: unit tests for `FlightsService`.

### 9. Performance

Load test search and booking with [k6](https://k6.io/).
Write the results here, for example "search p95 is 80 ms at 100 requests per second", and run again after changes.

### Smaller changes to search

- **Pagination:** add `page` and `pageSize`, and return the total number of results.
- **Filter by price:** add an optional `maxPriceCents`.
