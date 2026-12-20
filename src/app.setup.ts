import { INestApplication } from '@nestjs/common';
import { TracedValidationPipe } from './common/pipes/traced-validation.pipe';

/**
 * Application-wide HTTP settings. main.ts and the integration tests both call this,
 * so the tests run with exactly the same prefix and validation as the real server.
 */
export function configureApp(app: INestApplication): void {
  app.setGlobalPrefix('api');
  app.useGlobalPipes(
    new TracedValidationPipe({
      transform: true, // convert plain JSON/query objects into DTO class instances
      whitelist: true, // strip unknown properties ...
      forbidNonWhitelisted: true, // ... and reject the request instead (400)
    }),
  );
}
