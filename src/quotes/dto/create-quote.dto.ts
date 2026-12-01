import { IsNotEmpty, IsString } from 'class-validator';
import { IsDateOnly } from '../../common/validators/is-date-only.decorator';
import { ToUpperCase } from '../../common/transformers/to-upper-case.decorator';

export class CreateQuoteDto {
  @ToUpperCase()
  @IsString()
  @IsNotEmpty()
  flightNumber: string;

  @IsDateOnly()
  departureDate: string;
}
