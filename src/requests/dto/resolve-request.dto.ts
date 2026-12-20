import { IsString, Length } from 'class-validator';
import { Trim } from '../../common/decorators/transform.decorators';

export class ResolveRequestDto {
  @Trim()
  @IsString()
  @Length(20, 1000, { message: 'resolutionNote must be between 20 and 1000 characters' })
  resolutionNote: string;
}
