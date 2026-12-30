
import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { BullModule } from '@nestjs/bullmq';
import { Redis } from 'ioredis';

import { AuthModule } from '../auth/auth.module.js';
import { PrismaModule } from '../prisma/prisma.module.js';

import { ContentController } from './content.controller.js';
import { ContentService } from './content.service.js';

import {
  CONTENT_QUEUE,
  PublishingSchedulerService,
} from './publishing-scheduler.service.js';

import {
  PublishingDispatchService,
} from './publishing-dispatch.service.js';

import {
  PublishingProcessor,
} from './publishing.processor.js';

// ---------------------------------------------
// REDIS CONNECTION
// ---------------------------------------------

function createRedisConnection(
  config: ConfigService,
): Redis {
  const redisUrl =
    config.get<string>('REDIS_URL');

  const commonOptions = {
    maxRetriesPerRequest: null,
    retryStrategy: (attempt: number) =>
      Math.min(attempt * 500, 5000),
  };

  // Production: use the complete Redis URL.
  // Supports credentials and TLS when provided.
  if (redisUrl) {
    const url = new URL(redisUrl);

    if (
      url.protocol !== 'redis:' &&
      url.protocol !== 'rediss:'
    ) {
      throw new Error(
        'REDIS_URL must use redis:// or rediss://',
      );
    }

    return new Redis(
      redisUrl,
      commonOptions,
    );
  }

  // Local development: preserve existing
  // host and port configuration.
  const host =
    config.get<string>('REDIS_HOST') ??
    '127.0.0.1';

  const port = Number(
    config.get<string>('REDIS_PORT') ??
    '6380',
  );

  if (
    !Number.isInteger(port) ||
    port < 1 ||
    port > 65535
  ) {
    throw new Error(
      'Invalid Redis port',
    );
  }

  const password =
    config.get<string>('REDIS_PASSWORD');

  return new Redis({
    host,
    port,
    ...(password
      ? { password }
      : {}),
    ...commonOptions,
  });
}

// ---------------------------------------------
// CONTENT MODULE
// ---------------------------------------------

@Module({
  imports: [
    AuthModule,
    PrismaModule,

    BullModule.forRootAsync({
      inject: [ConfigService],

      useFactory: (
        config: ConfigService,
      ) => ({
        connection:
          createRedisConnection(config),
      }),
    }),

    BullModule.registerQueue({
      name: CONTENT_QUEUE,
    }),
  ],

  controllers: [
    ContentController,
  ],

  providers: [
    ContentService,
    PublishingSchedulerService,
    PublishingDispatchService,
    PublishingProcessor,
  ],
})
export class ContentModule {}
