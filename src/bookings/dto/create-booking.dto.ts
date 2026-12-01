import { IsEmail, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { IsDateOnly } from '../../common/validators/is-date-only.decorator';
import { ToUpperCase } from '../../common/transformers/to-upper-case.decorator';

export class CreateBookingDto {
  @ToUpperCase()
  @IsString()
  @IsNotEmpty()
  flightNumber: string;

  @IsDateOnly()
  departureDate: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  passengerFirstName: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  passengerLastName: string;

  @IsEmail()
  contactEmail: string;
}
