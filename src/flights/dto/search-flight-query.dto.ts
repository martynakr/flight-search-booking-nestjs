import { Matches } from 'class-validator';
import { IsDateOnly } from '../../common/validators/is-date-only.decorator';
import { ToUpperCase } from '../../common/transformers/to-upper-case.decorator';

export class SearchFlightQuery {
  @ToUpperCase()
  @Matches(/^[A-Z]{3}$/, { message: 'origin must be a 3-letter airport code' })
  origin: string;

  @ToUpperCase()
  @Matches(/^[A-Z]{3}$/, {
    message: 'destination must be a 3-letter airport code',
  })
  destination: string;

  @IsDateOnly()
  date: string;
}
