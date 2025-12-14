import { prisma } from '../../config/database';
import { AuthService } from '../../services/auth.service';
import { MessageService } from '../../services/message.service';
import { env } from '../../config/env';

const authService = new AuthService();
const messageService = new MessageService();

const sampleMessages = [
  'Hello everyone! Welcome to the secure messaging app.',
  'How is everyone doing today?',
  'This messaging system uses end-to-end encryption.',
  'Messages are encrypted at rest in the database.',
  'Real-time updates via Server-Sent Events!',
  'The system can handle 10,000 concurrent connections.',
  'Built with TypeScript, React, and Fastify.',
  'Security is our top priority.',
  'All passwords are hashed with Argon2.',
  'JWT tokens are used for authentication.',
  'Looking forward to chatting with you all!',
  'This is a production-ready messaging platform.',
  'Feel free to send messages and test the system.',
  'The UI is built with React and styled-components.',
  'Server uses Redis for pub/sub messaging.',
  'PostgreSQL stores all encrypted messages.',
  'PM2 cluster mode enables horizontal scaling.',
  'Rate limiting protects against abuse.',
  'Audit logs track all important events.',
  'Have a great day!',
];

async function seed() {
  console.log('🌱 Starting database seeding...\n');

  try {
    // Clear existing data
    console.log('Clearing existing data...');
    await prisma.auditLog.deleteMany();
    await prisma.message.deleteMany();
    await prisma.user.deleteMany();
    await prisma.encryptionKey.deleteMany();
    console.log('✅ Cleared existing data\n');

    // Create demo users
    console.log('Creating demo users...');
    const demoUsers = [];
    const demoUsernames = [
      'alice',
      'bob',
      'charlie',
      'david',
      'eve',
      'frank',
      'grace',
      'henry',
      'isabel',
      'jack',
    ];

    for (const username of demoUsernames) {
      const { user } = await authService.register(username, 'Test123456');
      demoUsers.push(user);
      console.log(`  ✅ Created demo user: ${user.username}`);
    }
    console.log(`\n✅ Created ${demoUsers.length} demo users\n`);

    // Create load test users
    console.log('Creating load test users...');
    const loadTestBatchSize = 50;
    const totalLoadTestUsers = 1000;

    for (let i = 1; i <= totalLoadTestUsers; i += loadTestBatchSize) {
      const batch = [];
      for (
        let j = i;
        j < Math.min(i + loadTestBatchSize, totalLoadTestUsers + 1);
        j++
      ) {
        batch.push(authService.register(`loadtest${j}`, 'Test123456'));
      }
      await Promise.all(batch);
      console.log(`  ✅ Created users ${i} to ${Math.min(i + loadTestBatchSize - 1, totalLoadTestUsers)}`);
    }
    console.log(`\n✅ Created ${totalLoadTestUsers} load test users\n`);

    // Create sample messages
    console.log('Creating sample messages...');
    const messageCount = 100;
    for (let i = 0; i < messageCount; i++) {
      const randomUser = demoUsers[Math.floor(Math.random() * demoUsers.length)];
      const randomMessage =
        sampleMessages[Math.floor(Math.random() * sampleMessages.length)];

      await messageService.createMessage(
        randomUser.id,
        `${randomMessage} (Message #${i + 1})`
      );

      if ((i + 1) % 25 === 0) {
        console.log(`  ✅ Created ${i + 1}/${messageCount} messages`);
      }
    }
    console.log(`\n✅ Created ${messageCount} sample messages\n`);

    // Create encryption key record
    console.log('Creating encryption key record...');
    await prisma.encryptionKey.create({
      data: {
        keyName: 'master_key_v1',
        encryptedKey: env.masterEncryptionKey.toString('base64'),
        isActive: true,
      },
    });
    console.log('✅ Created encryption key record\n');

    // Summary
    console.log('═══════════════════════════════════════');
    console.log('🎉 Database seeding completed successfully!\n');
    console.log('Summary:');
    console.log(`  • Demo users: ${demoUsers.length}`);
    console.log(`  • Load test users: ${totalLoadTestUsers}`);
    console.log(`  • Sample messages: ${messageCount}`);
    console.log(`  • Total users: ${demoUsers.length + totalLoadTestUsers}`);
    console.log('\nDemo user credentials:');
    console.log('  Username: alice, bob, charlie, etc.');
    console.log('  Password: Test123456');
    console.log('\nLoad test credentials:');
    console.log('  Username: loadtest1, loadtest2, ..., loadtest1000');
    console.log('  Password: Test123456');
    console.log('═══════════════════════════════════════\n');
  } catch (error) {
    console.error('❌ Seeding failed:', error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

// Run the seed function
seed();
