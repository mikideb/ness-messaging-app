import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AuthService } from '../../services/auth.service';
import jwt from 'jsonwebtoken';

// Mock Prisma
vi.mock('../../config/database', () => ({
  prisma: {
    user: {
      create: vi.fn(),
      findUnique: vi.fn(),
    },
  },
}));

// Mock encryption service
vi.mock('../../config/encryption', () => ({
  privateKeyEncryptionService: {
    generateKeyPair: vi.fn(() => ({
      publicKey: 'mock-public-key',
      privateKey: 'mock-private-key',
    })),
    encryptPrivateKey: vi.fn((privateKey: string) => `encrypted-${privateKey}`),
  },
  privateKeyEncryptionKey: 'mock-key',
}));

describe('AuthService', () => {
  let authService: AuthService;

  beforeEach(() => {
    authService = new AuthService();
    vi.clearAllMocks();
  });

  describe('generateTokens', () => {
    it('should generate access and refresh tokens', () => {
      const payload = {
        userId: 'user-123',
        username: 'testuser',
      };

      const tokens = (authService as any).generateTokens(payload);

      expect(tokens).toHaveProperty('accessToken');
      expect(tokens).toHaveProperty('refreshToken');
      expect(typeof tokens.accessToken).toBe('string');
      expect(typeof tokens.refreshToken).toBe('string');
    });

    it('should generate valid JWT tokens', () => {
      const payload = {
        userId: 'user-123',
        username: 'testuser',
      };

      const tokens = (authService as any).generateTokens(payload);

      // Verify access token
      const accessPayload = jwt.decode(tokens.accessToken) as any;
      expect(accessPayload.userId).toBe(payload.userId);
      expect(accessPayload.username).toBe(payload.username);
      expect(accessPayload.type).toBe('access');

      // Verify refresh token
      const refreshPayload = jwt.decode(tokens.refreshToken) as any;
      expect(refreshPayload.userId).toBe(payload.userId);
      expect(refreshPayload.username).toBe(payload.username);
      expect(refreshPayload.type).toBe('refresh');
    });
  });

  describe('verifyToken', () => {
    it('should verify and decode a valid token', () => {
      const payload = {
        userId: 'user-123',
        username: 'testuser',
      };

      const tokens = (authService as any).generateTokens(payload);
      const decoded = authService.verifyToken(tokens.accessToken);

      expect(decoded.userId).toBe(payload.userId);
      expect(decoded.username).toBe(payload.username);
      expect(decoded.type).toBe('access');
    });

    it('should throw error for invalid token', () => {
      expect(() => {
        authService.verifyToken('invalid-token');
      }).toThrow('Invalid token');
    });

    it('should throw error for expired token', () => {
      const expiredToken = jwt.sign(
        { userId: 'user-123', username: 'testuser', type: 'access' },
        process.env.JWT_SECRET!,
        { expiresIn: '-1s' } // Already expired
      );

      expect(() => {
        authService.verifyToken(expiredToken);
      }).toThrow('Invalid token');
    });

    it('should throw error for token with wrong secret', () => {
      const wrongSecretToken = jwt.sign(
        { userId: 'user-123', username: 'testuser', type: 'access' },
        'wrong-secret',
        { expiresIn: '15m' }
      );

      expect(() => {
        authService.verifyToken(wrongSecretToken);
      }).toThrow('Invalid token');
    });
  });

  describe('token types', () => {
    it('should create access tokens with correct type', () => {
      const payload = { userId: 'user-123', username: 'testuser' };
      const token = (authService as any).generateAccessToken(payload);
      const decoded = jwt.decode(token) as any;

      expect(decoded.type).toBe('access');
    });

    it('should create refresh tokens with correct type', () => {
      const payload = { userId: 'user-123', username: 'testuser' };
      const token = (authService as any).generateRefreshToken(payload);
      const decoded = jwt.decode(token) as any;

      expect(decoded.type).toBe('refresh');
    });

    it('should set different expiration times for access and refresh tokens', () => {
      const payload = { userId: 'user-123', username: 'testuser' };
      const tokens = (authService as any).generateTokens(payload);

      const accessDecoded = jwt.decode(tokens.accessToken) as any;
      const refreshDecoded = jwt.decode(tokens.refreshToken) as any;

      // Refresh token should expire after access token
      expect(refreshDecoded.exp).toBeGreaterThan(accessDecoded.exp);
    });
  });

  describe('token payload structure', () => {
    it('should include all required fields in token payload', () => {
      const payload = {
        userId: 'user-123',
        username: 'testuser',
      };

      const tokens = (authService as any).generateTokens(payload);
      const decoded = jwt.decode(tokens.accessToken) as any;

      expect(decoded).toHaveProperty('userId');
      expect(decoded).toHaveProperty('username');
      expect(decoded).toHaveProperty('type');
      expect(decoded).toHaveProperty('iat'); // Issued at
      expect(decoded).toHaveProperty('exp'); // Expiration
    });

    it('should not include sensitive data in token payload', () => {
      const payload = {
        userId: 'user-123',
        username: 'testuser',
      };

      const tokens = (authService as any).generateTokens(payload);
      const decoded = jwt.decode(tokens.accessToken) as any;

      // Should not contain password or other sensitive fields
      expect(decoded).not.toHaveProperty('password');
      expect(decoded).not.toHaveProperty('passwordHash');
      expect(decoded).not.toHaveProperty('privateKey');
    });
  });
});
