import { afterAll } from 'vitest';
import { prisma } from '../config/database';

// Use a fixed 32-byte encryption key for testing (so encrypted messages persist across test runs)
const testEncryptionKey = Buffer.from('0123456789abcdef0123456789abcdef', 'utf-8').toString('base64');

// Setup environment variables for testing
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL || 'postgresql://postgres:password@localhost:5432/messaging_test?schema=public';
process.env.REDIS_URL = process.env.TEST_REDIS_URL || 'redis://localhost:6379/1';
process.env.JWT_SECRET = 'test-jwt-secret-key-for-testing-only-not-secure';
process.env.MASTER_ENCRYPTION_KEY = testEncryptionKey;
process.env.CORS_ORIGIN = 'http://localhost:5173';
process.env.LOG_LEVEL = 'silent';

afterAll(async () => {
  // Clean up database connections
  await prisma.$disconnect();
});
