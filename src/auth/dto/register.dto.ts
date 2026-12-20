import { IsEmail, IsString, Length, Matches } from 'class-validator';
import { NormalizeEmail, Trim } from '../../common/decorators/transform.decorators';

export class RegisterDto {
  @Trim()
  @IsString()
  @Length(3, 80, { message: 'fullName must be between 3 and 80 characters' })
  fullName: string;

  @NormalizeEmail()
  @IsEmail({}, { message: 'email must be a valid email address' })
  email: string;

  // The password is never trimmed or changed.
  @IsString()
  @Length(8, 72, { message: 'password must be between 8 and 72 characters' })
  @Matches(/[A-Za-z]/, { message: 'password must contain at least one letter' })
  @Matches(/\d/, { message: 'password must contain at least one digit' })
  password: string;
}
