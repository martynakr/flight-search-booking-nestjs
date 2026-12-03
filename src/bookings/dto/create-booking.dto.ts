import {
  IsEmail,
  IsNotEmpty,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';

export class CreateBookingDto {
  // The quote holds the flight and the price, so they are not sent again
  @IsUUID()
  quoteId: string;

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
