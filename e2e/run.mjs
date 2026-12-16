import { randomUUID } from 'node:crypto';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { resolve } from 'node:path';
import { readFileSync, writeFileSync, unlinkSync } from 'node:fs';
import { PrismaClient } from '@prisma/client';
import { config } from 'dotenv';
import { createServer } from 'vite';

config();
const url = new URL(process.env.DATABASE_URL);
if (!['localhost', '127.0.0.1'].includes(url.hostname) || !['postgresql:', 'postgres:'].includes(url.protocol)) {
  throw new Error('Las pruebas requieren PostgreSQL local.');
}
const schema = 'mf_test_' + randomUUID().replaceAll('-', '');
url.searchParams.set('schema', schema);
Object.assign(process.env, {
  DATABASE_URL: url.href, NODE_ENV: 'test', CORS_ORIGIN: 'http://127.0.0.1:5284',
  VITE_API_URL: 'http://127.0.0.1:3284', JWT_SECRET: randomUUID(), AUTH_RATE_LIMIT_MAX: '100'
});
const admin = new PrismaClient({datasourceUrl: url.href});
const run = (...args) => execFileSync(process.execPath, args, { stdio: ['ignore','ignore','inherit'] });
let server, vite, prisma;
await admin.$executeRawUnsafe('CREATE SCHEMA "' + schema + '"');
try {
  const [current] = await admin.$queryRaw`SELECT current_schema() AS name`;
  if (current.name !== schema) throw new Error('No se pudo aislar el esquema de pruebas.');
  // La extensión pg_trgm de las migraciones locales reside en public.
  const model = readFileSync('apps/api/prisma/schema.prisma', 'utf8');
  const file = resolve('node_modules', schema + '.prisma');
  writeFileSync(file, model.replace('gin_trgm_ops', 'public.gin_trgm_ops'), {flag:'wx'});
  try {
    run('node_modules/prisma/build/index.js', 'db', 'push', '--skip-generate', '--schema', file);
  } finally { unlinkSync(file); }
  run('--import', 'tsx', 'apps/api/prisma/seed.ts');
  run('--import', 'tsx', 'apps/api/prisma/seed-demo-users.ts');
  const { createApp } = await import('../apps/api/src/app.ts');
  ({ prisma } = await import('../apps/api/src/lib/prisma.ts'));
  server = createApp().listen(3284, '127.0.0.1');
  await once(server, 'listening');
  vite = await createServer({root: resolve('apps/web'), cacheDir: resolve('node_modules/.vite-e2e'),
    server: {host:'127.0.0.1', port:5284, strictPort:true}});
  await vite.listen();
  const child = spawn(process.execPath, ['node_modules/@playwright/test/cli.js', 'test', '--config=e2e/playwright.config.mjs', ...process.argv.slice(2)], {stdio:'inherit'});
  const [code] = await once(child, 'exit');
  process.exitCode = code ?? 1;
} finally {
  server?.close();
  server?.closeAllConnections();
  await vite?.close();
  await prisma?.$disconnect();
  await admin.$executeRawUnsafe('DROP SCHEMA "' + schema + '" CASCADE');
  await admin.$disconnect();
  console.log('Esquema temporal eliminado.');
}
