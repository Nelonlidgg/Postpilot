
import { config } from 'dotenv';
import { resolve } from 'node:path';
import {
  defineConfig,
  env,
} from 'prisma/config';

// Preserve the local development configuration.
// Hosting platforms provide environment
// variables directly.
config({
  path: resolve(
    process.cwd(),
    '../../.env',
  ),
});

export default defineConfig({
  schema: 'prisma/schema.prisma',

  migrations: {
    path: 'prisma/migrations',
  },

  datasource: {
    // Prefer a direct PostgreSQL connection
    // for migrations. Local development can
    // continue using DATABASE_URL.
    url: process.env.DIRECT_URL
      ? env('DIRECT_URL')
      : env('DATABASE_URL'),
  },
});
