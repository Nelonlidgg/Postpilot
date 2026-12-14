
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

import { PublishingProcessor } from './publishing.processor.js';

@Module({
  imports: [
    AuthModule,
    PrismaModule,

    BullModule.forRootAsync({
      inject: [ConfigService],

      useFactory: (config: ConfigService) => {
        const host =
          config.get<string>('REDIS_HOST') ??
          '127.0.0.1';

        const port = Number(
          config.get<string>('REDIS_PORT') ??
            '6380',
        );

        const redis = new Redis({
          host,
          port,

          // Required when sharing a Redis client
          // with BullMQ workers.
          maxRetriesPerRequest: null,

          // Back off between connection retries.
          retryStrategy: (attempt: number) =>
            Math.min(attempt * 500, 5000),
        });

        return {
          connection: redis,
        };
      },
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
    PublishingProcessor,
  ],
})
export class ContentModule {}
