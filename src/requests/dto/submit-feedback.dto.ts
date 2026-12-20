import { IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';
import { Trim } from '../../common/decorators/transform.decorators';

export class SubmitFeedbackDto {
  @IsInt({ message: 'rating must be a whole number from 1 to 5' })
  @Min(1, { message: 'rating must be a whole number from 1 to 5' })
  @Max(5, { message: 'rating must be a whole number from 1 to 5' })
  rating: number;

  @IsOptional()
  @Trim()
  @IsString()
  @MinLength(1, { message: 'comment must not be empty or only spaces (leave it out instead)' })
  @MaxLength(500, { message: 'comment must be at most 500 characters' })
  comment?: string;
}
