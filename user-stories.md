# User stories: booking flow

The stories follow one user from search to e-ticket.
Each story has acceptance criteria, and the API calls behind it.

The user is a **guest**. No account is needed.

The status is for the API only. The frontend is not built yet.

| #   | Story                     | Status        |
| --- | ------------------------- | ------------- |
| 1   | Search flights            | Built         |
| 2   | See the price of a flight | Built         |
| 3   | Book a flight             | Partly built  |
| 4   | The price changed         | Built         |
| 5   | The quote expired         | Built         |
| 6   | The flight is sold out    | Built         |
| 7   | Do not book twice         | Not built yet |
| 8   | Pay for a booking         | Not built yet |
| 9   | Payment is declined       | Not built yet |
| 10  | Payment provider is slow  | Not built yet |
| 11  | The user does not pay     | Not built yet |
| 12  | Get the e-ticket          | Not built yet |
| 13  | Find a booking            | Not built yet |
| 14  | Find an airport by name   | Not built yet |

## 1. Search flights

**As a** traveller, **I want to** see all flights on a route on one day, **so that** I can pick one.

- The user enters origin, destination and date.
- Flights are shown sorted by departure time, earliest first.
- Each flight shows the times in local time, the price and the seats left.
- The date is a day at the departure airport, not in UTC.
- A past date, an unknown airport, or the same origin and destination shows an error.
- No flights shows "No flights found", not an error.

API: `GET /flights/search?origin=MEL&destination=SYD&date=2026-12-01`

Note: the price in search comes from Elasticsearch, so it can be a little old.

## 2. See the price of a flight

**As a** traveller, **I want to** see the real price before I enter my details, **so that** I know what I will pay.

- The user picks a flight and goes to the booking summary page.
- The page shows the live price from DynamoDB, which may differ from search.
- Each time the page loads, a new quote is made.
- The price is not locked. It is checked again when the user books (story 4).
- A booking can use the quote for 15 minutes. After that, the price is checked again (story 5).
- A flight that does not exist or has departed shows an error (`422`).
- An invalid flight number or date shows an error (`400`).

API: `POST /quotes` with `flightNumber` and `departureDate`. It returns `quoteId`, `priceCents`, `currency` and `expiresAt`.

`expiresAt` is a Unix time in seconds.

## 3. Book a flight

**As a** traveller, **I want to** book a seat at the price I saw, **so that** the seat is mine.

- The user enters first name, last name and email, and clicks Book.
- A seat is taken and a booking is created, in one transaction.
- The booking has status `PENDING_PAYMENT`. The seat is held, but not paid for yet.
- The price is locked in the booking. It does not change while the user pays.
- The seat is held for 15 minutes. After that, the booking is cancelled if it is not paid (story 11).
- The user sees the booking reference, for example `ABC123`, and the time the hold ends.
- Missing or invalid details show an error next to the field.

API: `POST /bookings` with `quoteId` and the passenger details.

An unknown `quoteId` returns `404`. The frontend then makes a new quote.

## 4. The price changed

**As a** traveller, **I want to** be told if the price changed, **so that** I am never charged a price I did not agree to.

- The price in DynamoDB is different from the quote. This can happen at any time, also before the quote expires.
- No booking is made and no seat is taken.
- The user sees: "The price changed from $159 to $179. Continue?"
- If they say yes, the booking is made at the new price. The details they entered are kept.
- If they say no, they go back to search.

API: `POST /bookings` returns `409 Conflict` with `PRICE_CHANGED` and a new quote.

## 5. The quote expired

**As a** traveller, **I want to** still be able to book after 15 minutes, **so that** I do not have to start again.

- The user clicks Book after the quote expired.
- No booking is made and no seat is taken.
- If the price is the same, the booking is made with the new quote, without asking.
- If the price changed, the user is asked, as in story 4.

API: `POST /bookings` returns `409 Conflict` with `QUOTE_EXPIRED` and a new quote.

## 6. The flight is sold out

**As a** traveller, **I want to** know right away if no seats are left, **so that** I can pick another flight.

- The last seat was taken by someone else.
- No booking is made.
- The user sees "This flight is sold out" and a link back to search.
- Two people can never get the last seat.

API: `POST /bookings` returns `409 Conflict` with `SOLD_OUT`, without a new quote.

## 7. Do not book twice

**As a** traveller, **I want** a double click on Book to make one booking, **so that** I do not pay twice.

- Clicking Book twice, or a retry after a network error, makes one booking.
- The second request returns the same booking as the first.

API: `POST /bookings` with an idempotency key.

## 8. Pay for a booking

**As a** traveller, **I want to** pay for my booking, **so that** it is confirmed.

- The user enters card details and pays.
- Payment works: the booking becomes `CONFIRMED`.
- The user sees "Booking confirmed" and the booking reference.

## 9. Payment is declined

**As a** traveller, **I want to** know if my card was declined, **so that** I can try another way.

- The booking becomes `CANCELLED` and the seat is given back.
- The user sees "Your card was declined" and is not charged.

## 10. Payment provider is slow

**As a** traveller, **I want to** get a clear answer even if payment is slow, **so that** I do not pay twice or lose my seat.

- After a timeout, the booking stays `PENDING_PAYMENT`. It is not cancelled, because the payment may have worked.
- The user sees "Payment is being checked" instead of an error.
- The app checks the real result later, and then confirms or cancels.
- The card is never charged twice.
- If the provider is down, the user sees "Payment is not available right now, try again soon" (`503`).

## 11. The user does not pay

**As an** airline, **I want** unpaid bookings to end, **so that** seats are not held forever.

- A `PENDING_PAYMENT` booking that is not paid within 15 minutes becomes `EXPIRED`.
- The seat is given back, so other users can book it.
- If a payment was started, the app checks its result first. A paid booking is never expired (story 10).
- Paying after the hold ended shows "Your booking expired" and a link back to search. The card is not charged.
- The seat is given back within about a minute after the hold ends.

Note: DynamoDB TTL can delete items hours or days late. It is not enough on its own for a 15-minute hold.

This is like the ticketing time limit that airlines use.

## 12. Get the e-ticket

**As a** traveller, **I want** a confirmation PDF, **so that** I have proof of my booking.

- The PDF is made only after the booking is `CONFIRMED`.
- It is saved to S3. The user gets a link that works for a short time.
- If S3 is down, the booking still counts. The PDF is made later.
- The PDF is sent to the contact email.

## 13. Find a booking

**As a** traveller, **I want to** find my booking without an account, **so that** I can check it later.

- The user enters the booking reference and last name.
- The booking is shown with its status and flight details.
- A wrong reference and a wrong last name show the same "Booking not found" message.

API: `GET /bookings/:ref?lastName=Smith`

## 14. Find an airport by name

**As a** traveller, **I want to** type a city or airport name, even with a typo, **so that** I do not need to know airport codes.

- The user types in the origin or destination box. Matches are shown after 2 letters.
- A match can be on the city, the airport name or the code: `melb`, `Tullamarine` and `MEL` all find Melbourne.
- Small typos still match: `Melbourn` and `Sydeny` work.
- A city with more than one airport shows all of them: `Melbourne` shows MEL and AVV.
- An exact code match is shown first, then the closest matches. At most 10 are shown.
- Upper and lower case do not matter.
- No match shows "No airports found", not an error.
- Picking a match fills in the airport code for the search in story 1.

API: `GET /airports/search?q=melb`

Note: Elasticsearch does the fuzzy match with `fuzziness: AUTO`. This allows 1 typo in words of 3 to 5 letters, and 2 typos in longer words. Words of 1 or 2 letters must match exactly.
