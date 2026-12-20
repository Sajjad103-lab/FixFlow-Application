import { BadRequestException, Injectable, PipeTransform } from '@nestjs/common';

/** Used on PATCH bodies: rejects an empty update body such as {}. Runs after the global ValidationPipe. */
@Injectable()
export class RequireAtLeastOneFieldPipe implements PipeTransform {
  transform(value: unknown): unknown {
    const hasField =
      typeof value === 'object' &&
      value !== null &&
      Object.values(value as Record<string, unknown>).some((fieldValue) => fieldValue !== undefined);
    if (!hasField) {
      throw new BadRequestException('The request body must contain at least one field to update');
    }
    return value;
  }
}
