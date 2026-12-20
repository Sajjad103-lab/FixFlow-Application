import { IsEnum, IsInt, IsOptional, IsString, Length, Min } from 'class-validator';
import { Trim } from '../../common/decorators/transform.decorators';
import { Priority } from '../../common/enums/priority.enum';

/**
 * Same rules as creation, but every field is optional.
 * status, requesterId, assignedTechnicianId, timestamps and history are not declared here,
 * so forbidNonWhitelisted rejects them with 400.
 */
export class UpdateRequestDto {
  @IsOptional()
  @Trim()
  @IsString()
  @Length(5, 100, { message: 'title must be between 5 and 100 characters' })
  title?: string;

  @IsOptional()
  @Trim()
  @IsString()
  @Length(20, 1000, { message: 'description must be between 20 and 1000 characters' })
  description?: string;

  @IsOptional()
  @IsInt({ message: 'categoryId must be a positive integer' })
  @Min(1, { message: 'categoryId must be a positive integer' })
  categoryId?: number;

  @IsOptional()
  @Trim()
  @IsString()
  @Length(2, 80, { message: 'building must be between 2 and 80 characters' })
  building?: string;

  @IsOptional()
  @Trim()
  @IsString()
  @Length(1, 30, { message: 'room must be between 1 and 30 characters' })
  room?: string;

  @IsOptional()
  @IsEnum(Priority, { message: 'priority must be one of: LOW, MEDIUM, HIGH' })
  priority?: Priority;
}
