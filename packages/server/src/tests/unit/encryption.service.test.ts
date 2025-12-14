import { describe, it, expect, beforeAll } from 'vitest';
import { EncryptionService } from '../../services/encryption.service';
import crypto from 'crypto';

describe('EncryptionService', () => {
  let encryptionService: EncryptionService;
  const testEncryptionKey = crypto.randomBytes(32);

  beforeAll(() => {
    encryptionService = new EncryptionService(testEncryptionKey);
  });

  describe('encryptMessage and decryptMessage', () => {
    it('should encrypt and decrypt text successfully', () => {
      const plaintext = 'Hello, World!';

      const { encrypted, iv, authTag } = encryptionService.encryptMessage(plaintext);
      expect(encrypted).toBeDefined();
      expect(encrypted).not.toBe(plaintext);
      expect(encrypted.length).toBeGreaterThan(0);
      expect(iv).toBeDefined();
      expect(authTag).toBeDefined();

      const decrypted = encryptionService.decryptMessage(encrypted, iv, authTag);
      expect(decrypted).toBe(plaintext);
    });

    it('should encrypt the same text differently each time (due to unique IV)', () => {
      const plaintext = 'Test message';

      const result1 = encryptionService.encryptMessage(plaintext);
      const result2 = encryptionService.encryptMessage(plaintext);

      expect(result1.encrypted).not.toBe(result2.encrypted);
      expect(result1.iv).not.toBe(result2.iv);

      // But both should decrypt to the same plaintext
      expect(encryptionService.decryptMessage(result1.encrypted, result1.iv, result1.authTag)).toBe(plaintext);
      expect(encryptionService.decryptMessage(result2.encrypted, result2.iv, result2.authTag)).toBe(plaintext);
    });

    it('should handle empty strings', () => {
      const plaintext = '';

      const { encrypted, iv, authTag } = encryptionService.encryptMessage(plaintext);
      const decrypted = encryptionService.decryptMessage(encrypted, iv, authTag);

      expect(decrypted).toBe(plaintext);
    });

    it('should handle special characters and emojis', () => {
      const plaintext = 'Hello 👋 with special chars: @#$%^&*()';

      const { encrypted, iv, authTag } = encryptionService.encryptMessage(plaintext);
      const decrypted = encryptionService.decryptMessage(encrypted, iv, authTag);

      expect(decrypted).toBe(plaintext);
    });

    it('should handle long text', () => {
      const plaintext = 'a'.repeat(10000);

      const { encrypted, iv, authTag } = encryptionService.encryptMessage(plaintext);
      const decrypted = encryptionService.decryptMessage(encrypted, iv, authTag);

      expect(decrypted).toBe(plaintext);
      expect(decrypted.length).toBe(10000);
    });

    it('should throw error when decrypting invalid ciphertext', () => {
      expect(() => {
        encryptionService.decryptMessage('invalid-ciphertext', 'invalid-iv', 'invalid-tag');
      }).toThrow();
    });

    it('should throw error when decrypting with tampered data', () => {
      const { encrypted, iv } = encryptionService.encryptMessage('test');
      const wrongAuthTag = 'dGFtcGVyZWQ='; // tampered auth tag

      expect(() => {
        encryptionService.decryptMessage(encrypted, iv, wrongAuthTag);
      }).toThrow();
    });
  });

  describe('key derivation', () => {
    it('should create consistent encryption keys from same master key', () => {
      const service1 = new EncryptionService(testEncryptionKey);
      const service2 = new EncryptionService(testEncryptionKey);

      const plaintext = 'Test message';
      const { encrypted, iv, authTag } = service1.encryptMessage(plaintext);

      // Service2 should be able to decrypt service1's encryption
      const decrypted = service2.decryptMessage(encrypted, iv, authTag);
      expect(decrypted).toBe(plaintext);
    });

    it('should fail to decrypt with different master key', () => {
      const service1 = new EncryptionService(testEncryptionKey);
      const service2 = new EncryptionService(crypto.randomBytes(32));

      const plaintext = 'Test message';
      const { encrypted, iv, authTag } = service1.encryptMessage(plaintext);

      // Service2 with different key should fail to decrypt
      expect(() => {
        service2.decryptMessage(encrypted, iv, authTag);
      }).toThrow();
    });
  });

  describe('encryption format', () => {
    it('should produce base64 encoded output with correct format', () => {
      const plaintext = 'Test';
      const { encrypted, iv, authTag } = encryptionService.encryptMessage(plaintext);

      // All parts should be valid base64
      expect(() => Buffer.from(encrypted, 'base64')).not.toThrow();
      expect(() => Buffer.from(iv, 'base64')).not.toThrow();
      expect(() => Buffer.from(authTag, 'base64')).not.toThrow();
    });

    it('should use 16-byte IV', () => {
      const plaintext = 'Test';
      const { iv } = encryptionService.encryptMessage(plaintext);

      const ivBuffer = Buffer.from(iv, 'base64');
      expect(ivBuffer.length).toBe(16);
    });

    it('should use 16-byte authentication tag', () => {
      const plaintext = 'Test';
      const { authTag } = encryptionService.encryptMessage(plaintext);

      const authTagBuffer = Buffer.from(authTag, 'base64');
      expect(authTagBuffer.length).toBe(16);
    });
  });
});
