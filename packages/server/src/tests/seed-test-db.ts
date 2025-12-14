import { prisma } from '../config/database';
import { AuthService } from '../services/auth.service';

/**
 * Seed test database with minimal data needed for tests
 */
async function seedTestDatabase() {
  try {
    // Clear existing test data
    console.log('  Clearing existing data...');
    await prisma.auditLog.deleteMany();
    await prisma.message.deleteMany();
    await prisma.user.deleteMany();
    await prisma.encryptionKey.deleteMany();

    // Create minimal test users
    console.log('  Creating test users...');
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

    console.log('  ✅ Test data seeded');
  } catch (error) {
    console.error('  ❌ Failed to seed test database:', error);
    throw error;
  } finally {
    await prisma.$disconnect();
  }
}

seedTestDatabase();
