
import {
  Injectable,
  Logger,
  OnModuleInit,
} from '@nestjs/common';

import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';

export const CONTENT_QUEUE = 'content-publishing';
export const SCAN_JOB = 'scan-due-content';

@Injectable()
export class PublishingSchedulerService
  implements OnModuleInit
{
  private readonly logger = new Logger(
    PublishingSchedulerService.name,
  );

  constructor(
    @InjectQueue(CONTENT_QUEUE)
    private readonly queue: Queue,
  ) {}

  async onModuleInit() {
    await this.queue.upsertJobScheduler(
      'content-scan-every-15-seconds',
      {
        every: 15_000,
      },
      {
        name: SCAN_JOB,
        data: {},
        opts: {
          attempts: 3,
          backoff: {
            type: 'exponential',
            delay: 2_000,
          },
          removeOnComplete: 100,
          removeOnFail: 100,
        },
      },
    );

    this.logger.log(
      'Content publishing scheduler registered',
    );
  }
}
