import { ArgumentMetadata, ValidationPipe } from '@nestjs/common';
import { lifecycleTrace } from '../context/lifecycle-trace';

/**
 * The normal global ValidationPipe (configured in app.setup.ts) with extra lifecycle trace lines.
 * Behaviour is identical to ValidationPipe; it only reports when it runs on the instrumented route.
 */
export class TracedValidationPipe extends ValidationPipe {
  async transform(value: unknown, metadata: ArgumentMetadata): Promise<unknown> {
    const shouldTrace = metadata.type === 'body' || metadata.type === 'query';
    if (shouldTrace) {
      lifecycleTrace(`PIPE         ValidationPipe: validating ${metadata.type} DTO`);
    }
    try {
      const result = await super.transform(value, metadata);
      if (shouldTrace) {
        lifecycleTrace(`PIPE         ValidationPipe: ${metadata.type} is valid`);
      }
      return result;
    } catch (error) {
      if (shouldTrace) {
        lifecycleTrace(`PIPE         ValidationPipe: ${metadata.type} rejected (400)`);
      }
      throw error;
    }
  }
}
