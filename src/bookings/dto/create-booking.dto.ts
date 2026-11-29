import { Transform } from 'class-transformer';
import { IsEmail, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { IsDateOnly } from '../../common/validators/is-date-only.decorator';

const toUpperCase = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.toUpperCase() : value;

export class CreateBookingDto {
  @Transform(toUpperCase)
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
