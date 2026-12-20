import { IsBoolean, IsOptional, IsString, Length } from 'class-validator';
import { Trim } from '../../common/decorators/transform.decorators';

/** Every field is optional, but the controller rejects a body that contains none of them. */
export class UpdateCategoryDto {
  @IsOptional()
  @Trim()
  @IsString()
  @Length(3, 50, { message: 'name must be between 3 and 50 characters' })
  name?: string;

  @IsOptional()
  @Trim()
  @IsString()
  @Length(10, 300, { message: 'description must be between 10 and 300 characters' })
  description?: string;

  @IsOptional()
  @IsBoolean({ message: 'active must be a real boolean (true or false)' })
  active?: boolean;
}
