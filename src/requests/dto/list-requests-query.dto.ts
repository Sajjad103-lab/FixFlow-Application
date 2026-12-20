import { IsEnum, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { ToStrictInteger, Trim } from '../../common/decorators/transform.decorators';
import { Priority } from '../../common/enums/priority.enum';
import { RequestStatus } from '../../common/enums/request-status.enum';

export class ListRequestsQueryDto {
  /** Case-insensitive search inside the request title. */
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(100, { message: 'search must be at most 100 characters' })
  search?: string;

  @IsOptional()
  @ToStrictInteger()
  @IsInt({ message: 'categoryId must be a positive integer' })
  @Min(1, { message: 'categoryId must be a positive integer' })
  categoryId?: number;

  @IsOptional()
  @IsEnum(RequestStatus, { message: 'status must be one of: OPEN, ASSIGNED, IN_PROGRESS, RESOLVED, CLOSED, CANCELLED' })
  status?: RequestStatus;

  @IsOptional()
  @IsEnum(Priority, { message: 'priority must be one of: LOW, MEDIUM, HIGH' })
  priority?: Priority;

  @IsOptional()
  @ToStrictInteger()
  @IsInt({ message: 'page must be a whole number' })
  @Min(1, { message: 'page must be at least 1' })
  page?: number = 1;

  @IsOptional()
  @ToStrictInteger()
  @IsInt({ message: 'limit must be a whole number' })
  @Min(1, { message: 'limit must be between 1 and 50' })
  @Max(50, { message: 'limit must be between 1 and 50' })
  limit?: number = 10;
}
