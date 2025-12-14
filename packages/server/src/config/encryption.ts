import { EncryptionService, deriveKey } from '../services/encryption.service';
import { env } from './env';

// Derive specific keys for different purposes from the master key
const messageEncryptionKey = deriveKey(env.masterEncryptionKey, 'messages');
const privateKeyEncryptionKey = deriveKey(env.masterEncryptionKey, 'private-keys');

// Export encryption service instances
export const messageEncryptionService = new EncryptionService(messageEncryptionKey);
export const privateKeyEncryptionService = new EncryptionService(privateKeyEncryptionKey);

// Export the key for private key encryption (used in auth service)
export { privateKeyEncryptionKey };
