require('dotenv').config();
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
if (!testDatabaseUrl) {
  console.error('Set TEST_DATABASE_URL in .env before running the test suite.');
  process.exit(1);
}

const env = { ...process.env, NODE_ENV: 'test', DATABASE_URL: testDatabaseUrl };
const run = (script, args) => spawnSync(process.execPath, [path.join(__dirname, '..', 'node_modules', script), ...args], { stdio: 'inherit', env });

const migration = run('prisma/build/index.js', ['migrate', 'deploy']);
if (migration.error) throw migration.error;
if (migration.status !== 0) process.exit(migration.status || 1);

const tests = run('jest/bin/jest.js', ['--runInBand']);
if (tests.error) throw tests.error;
process.exit(tests.status === null ? 1 : tests.status);
