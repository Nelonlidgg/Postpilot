
import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import {
  Logger,
  ValidationPipe,
} from '@nestjs/common';

import { AppModule } from './app.module.js';

async function bootstrap() {
  const logger = new Logger('Bootstrap');

  const app =
    await NestFactory.create(AppModule);

  app.enableShutdownHooks();

  const config = app.get(ConfigService);

  const port = Number(
    config.get<string>('API_PORT') ??
    config.get<string>('PORT') ??
    '4000',
  );

  const frontendUrl =
    config.getOrThrow<string>(
      'FRONTEND_URL',
    );

  if (
    !Number.isInteger(port) ||
    port < 1 ||
    port > 65535
  ) {
    throw new Error(
      'Invalid API port configuration',
    );
  }

  // -------------------------------------------
  // API ROUTES
  // -------------------------------------------

  app.setGlobalPrefix('api/v1');

  // -------------------------------------------
  // CORS
  // -------------------------------------------

  app.enableCors({
    origin: frontendUrl,
    credentials: true,
    methods: [
      'GET',
      'POST',
      'PATCH',
      'DELETE',
      'OPTIONS',
    ],
  });

  // -------------------------------------------
  // REQUEST VALIDATION
  // -------------------------------------------

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  // -------------------------------------------
  // START SERVER
  // -------------------------------------------

  // 0.0.0.0 permits the hosting platform
  // to reach the service inside its container.
  await app.listen(
    port,
    '0.0.0.0',
  );

  logger.log(
    `PostPilot API listening on port ${port}`,
  );
}

void bootstrap();
