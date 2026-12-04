
import { Module } from '@nestjs/common';

import { AuthModule } from '../auth/auth.module.js';
import { PrismaModule } from '../prisma/prisma.module.js';

import { SocialAccountsController } from './social-accounts.controller.js';
import { SocialAccountsService } from './social-accounts.service.js';
import { GoogleOAuthService } from './google-oauth.service.js';

@Module({
  imports: [
    PrismaModule,
    AuthModule,
  ],

  controllers: [
    SocialAccountsController,
  ],

  providers: [
    SocialAccountsService,
    GoogleOAuthService,
  ],
})
export class SocialAccountsModule {}
