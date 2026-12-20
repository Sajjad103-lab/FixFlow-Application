import { IsString, Length } from 'class-validator';
import { Trim } from '../../common/decorators/transform.decorators';

export class ReopenRequestDto {
  @Trim()
  @IsString()
  @Length(10, 500, { message: 'reason must be between 10 and 500 characters' })
  reason: string;
}
