import crypto from 'crypto';

export interface EncryptedData {
  encrypted: string;
  iv: string;
  authTag: string;
}

export class EncryptionService {
  private algorithm = 'aes-256-gcm';
  private keyLength = 32; // 256 bits
  private ivLength = 16; // 128 bits
  private tagLength = 16; // 128 bits

  constructor(private encryptionKey: Buffer) {
    if (encryptionKey.length !== this.keyLength) {
      throw new Error(`Encryption key must be ${this.keyLength} bytes`);
    }
  }

  /**
   * Encrypt a message using AES-256-GCM
   * Returns encrypted data with IV and authentication tag
   */
  encryptMessage(plaintext: string): EncryptedData {
    // Generate random IV (must be unique per message)
    const iv = crypto.randomBytes(this.ivLength);

    // Create cipher
    const cipher = crypto.createCipheriv(
      this.algorithm,
      this.encryptionKey,
      iv
    );

    // Encrypt
    let encrypted = cipher.update(plaintext, 'utf8', 'base64');
    encrypted += cipher.final('base64');

    // Get authentication tag
    const authTag = (cipher as any).getAuthTag();

    return {
      encrypted,
      iv: iv.toString('base64'),
      authTag: authTag.toString('base64'),
    };
  }

  /**
   * Decrypt a message using AES-256-GCM
   * Throws error if authentication fails (message tampered)
   */
  decryptMessage(encrypted: string, iv: string, authTag: string): string {
    try {
      const decipher = crypto.createDecipheriv(
        this.algorithm,
        this.encryptionKey,
        Buffer.from(iv, 'base64')
      );

      (decipher as any).setAuthTag(Buffer.from(authTag, 'base64'));

      let decrypted = decipher.update(encrypted, 'base64', 'utf8');
      decrypted += decipher.final('utf8');

      return decrypted;
    } catch (error) {
      throw new Error('Decryption failed: message may be corrupted or tampered with');
    }
  }

  /**
   * Generate RSA key pair for future end-to-end encryption
   * Returns PEM-formatted public and private keys
   */
  generateKeyPair(): { publicKey: string; privateKey: string } {
    const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
      modulusLength: 4096,
      publicKeyEncoding: {
        type: 'spki',
        format: 'pem',
      },
      privateKeyEncoding: {
        type: 'pkcs8',
        format: 'pem',
      },
    });

    return { publicKey, privateKey };
  }

  /**
   * Encrypt private key with a separate encryption key
   * Used to store user private keys securely
   */
  encryptPrivateKey(privateKey: string, userKey: Buffer): string {
    const iv = crypto.randomBytes(this.ivLength);
    const cipher = crypto.createCipheriv(this.algorithm, userKey, iv);

    let encrypted = cipher.update(privateKey, 'utf8', 'base64');
    encrypted += cipher.final('base64');

    const authTag = (cipher as any).getAuthTag();

    // Combine IV, auth tag, and encrypted data
    return JSON.stringify({
      encrypted,
      iv: iv.toString('base64'),
      authTag: authTag.toString('base64'),
    });
  }

  /**
   * Decrypt private key
   */
  decryptPrivateKey(encryptedData: string, userKey: Buffer): string {
    const { encrypted, iv, authTag } = JSON.parse(encryptedData);

    const decipher = crypto.createDecipheriv(
      this.algorithm,
      userKey,
      Buffer.from(iv, 'base64')
    );

    (decipher as any).setAuthTag(Buffer.from(authTag, 'base64'));

    let decrypted = decipher.update(encrypted, 'base64', 'utf8');
    decrypted += decipher.final('utf8');

    return decrypted;
  }
}

/**
 * Derive a key from the master key for specific purposes
 * Uses PBKDF2 for key derivation
 */
export function deriveKey(masterKey: Buffer, purpose: string): Buffer {
  return crypto.pbkdf2Sync(masterKey, purpose, 100000, 32, 'sha256');
}

/**
 * Generate a random encryption key
 * Returns base64-encoded 32-byte key
 */
export function generateEncryptionKey(): string {
  return crypto.randomBytes(32).toString('base64');
}

/**
 * Generate a random JWT secret
 * Returns hex-encoded 64-byte secret
 */
export function generateJWTSecret(): string {
  return crypto.randomBytes(64).toString('hex');
}
