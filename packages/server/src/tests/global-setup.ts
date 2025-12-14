import { execSync } from 'child_process';

/**
 * Global setup for vitest - runs once before all tests
 * Initializes the test database
 */
export default async function setup() {
  console.log('\n🔧 Setting up test environment...\n');

  // Setup environment variables
  const testEncryptionKey = Buffer.from(
    '0123456789abcdef0123456789abcdef',
    'utf-8'
  ).toString('base64');

  process.env.NODE_ENV = 'test';
  process.env.DATABASE_URL =
    process.env.TEST_DATABASE_URL ||
    'postgresql://postgres:password@localhost:5432/messaging_test?schema=public';
  process.env.REDIS_URL = process.env.TEST_REDIS_URL || 'redis://localhost:6379/1';
  process.env.JWT_SECRET = 'test-jwt-secret-key-for-testing-only-not-secure';
  process.env.MASTER_ENCRYPTION_KEY = testEncryptionKey;
  process.env.CORS_ORIGIN = 'http://localhost:5173';
  process.env.LOG_LEVEL = 'silent';

  const dbUrl = process.env.DATABASE_URL;

  try {
    // Extract database name from URL
    const dbNameMatch = dbUrl.match(/\/([^/?]+)(\?|$)/);
    const dbName = dbNameMatch ? dbNameMatch[1] : 'messaging_test';

    // Extract connection string without database name
    const baseUrl = dbUrl.replace(/\/[^/?]+(\?|$)/, '/postgres$1');

    console.log(`📦 Creating database: ${dbName}`);

    // Try to create the database using psql
    try {
      execSync(`psql "${baseUrl}" -c "CREATE DATABASE ${dbName};"`, {
        stdio: 'ignore',
      });
      console.log('✅ Database created');
    } catch (error) {
      console.log('ℹ️  Database already exists');
    }

    // Run migrations
    console.log('🔄 Running migrations...');
    execSync('pnpm prisma migrate deploy', {
      cwd: process.cwd(),
      env: { ...process.env, DATABASE_URL: dbUrl },
      stdio: 'inherit',
    });
    console.log('✅ Migrations complete');

    // Seed database
    console.log('🌱 Seeding test database...');
    execSync('tsx src/tests/seed-test-db.ts', {
      cwd: process.cwd(),
      env: { ...process.env, DATABASE_URL: dbUrl },
      stdio: 'inherit',
    });
    console.log('✅ Database seeded');

    console.log('\n✅ Test environment ready!\n');
  } catch (error) {
    console.error('\n❌ Failed to setup test environment:', error);
    throw error;
  }
}
