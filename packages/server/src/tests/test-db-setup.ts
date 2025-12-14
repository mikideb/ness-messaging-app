import { execSync } from 'child_process';
import { prisma } from '../config/database';
import { AuthService } from '../services/auth.service';

/**
 * Initialize test database
 * - Creates database if it doesn't exist
 * - Runs migrations
 * - Seeds with minimal test data
 */
export async function initTestDatabase() {
  const dbUrl = process.env.DATABASE_URL!;

  try {
    console.log('Setting up test database...');

    // Create database if it doesn't exist
    // Extract database name from URL
    const dbNameMatch = dbUrl.match(/\/([^/?]+)(\?|$)/);
    const dbName = dbNameMatch ? dbNameMatch[1] : 'messaging_test';

    // Extract connection string without database name
    const baseUrl = dbUrl.replace(/\/[^/?]+(\?|$)/, '/postgres$1');

    try {
      // Try to create the database using psql
      execSync(
        `psql "${baseUrl}" -c "CREATE DATABASE ${dbName};" 2>/dev/null || true`,
        { stdio: 'ignore' }
      );
    } catch (error) {
      // Database might already exist, that's fine
    }

    // Run migrations
    console.log('Running migrations...');
    execSync('pnpm prisma migrate deploy', {
      cwd: process.cwd(),
      env: { ...process.env, DATABASE_URL: dbUrl },
      stdio: 'ignore',
    });

    // Clear existing test data
    console.log('Clearing existing test data...');
    await prisma.auditLog.deleteMany();
    await prisma.message.deleteMany();
    await prisma.user.deleteMany();
    await prisma.encryptionKey.deleteMany();

    // Create minimal test users
    console.log('Creating test users...');
    const authService = new AuthService();

    const testUsers = ['alice', 'bob', 'charlie'];
    for (const username of testUsers) {
      await authService.register(username, 'Test123456');
    }

    // Create encryption key record
    await prisma.encryptionKey.create({
      data: {
        keyName: 'test_master_key',
        encryptedKey: process.env.MASTER_ENCRYPTION_KEY!,
        isActive: true,
      },
    });

    console.log('✅ Test database initialized successfully');
  } catch (error) {
    console.error('❌ Failed to initialize test database:', error);
    throw error;
  }
}

/**
 * Clean up test database after all tests
 */
export async function cleanupTestDatabase() {
  try {
    await prisma.$disconnect();
  } catch (error) {
    console.error('Error disconnecting from database:', error);
  }
}
