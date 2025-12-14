import argon2 from 'argon2';
import jwt from 'jsonwebtoken';
import { prisma } from '../config/database';
import { env } from '../config/env';
import { privateKeyEncryptionService, privateKeyEncryptionKey } from '../config/encryption';
import type { JWTPayload } from 'shared';

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

export interface AuthResult {
  user: {
    id: string;
    username: string;
    createdAt: Date;
  };
  accessToken: string;
  refreshToken: string;
}

export class AuthService {
  /**
   * Register a new user with username and password
   * Generates RSA key pair for future E2E encryption
   */
  async register(username: string, password: string): Promise<AuthResult> {
    // Hash password with Argon2
    const passwordHash = await argon2.hash(password, {
      type: argon2.argon2id,
      memoryCost: 65536, // 64 MB
      timeCost: 3,
      parallelism: 4,
    });

    // Generate RSA key pair for this user
    const { publicKey, privateKey } = privateKeyEncryptionService.generateKeyPair();

    // Encrypt private key with user-specific encryption key
    const privateKeyEncrypted = privateKeyEncryptionService.encryptPrivateKey(
      privateKey,
      privateKeyEncryptionKey
    );

    // Create user in database
    const user = await prisma.user.create({
      data: {
        username,
        passwordHash,
        publicKey,
        privateKeyEncrypted,
      },
    });

    // Generate JWT tokens
    const { accessToken, refreshToken } = this.generateTokens({
      userId: user.id,
      username: user.username,
    });

    return {
      user: {
        id: user.id,
        username: user.username,
        createdAt: user.createdAt,
      },
      accessToken,
      refreshToken,
    };
  }

  /**
   * Login with username and password
   * Verifies credentials and returns JWT tokens
   */
  async login(username: string, password: string): Promise<AuthResult> {
    // Find user by username
    const user = await prisma.user.findUnique({
      where: { username },
    });

    if (!user) {
      throw new Error('Invalid credentials');
    }

    // Verify password
    const valid = await argon2.verify(user.passwordHash, password);

    if (!valid) {
      throw new Error('Invalid credentials');
    }

    // Generate JWT tokens
    const { accessToken, refreshToken } = this.generateTokens({
      userId: user.id,
      username: user.username,
    });

    return {
      user: {
        id: user.id,
        username: user.username,
        createdAt: user.createdAt,
      },
      accessToken,
      refreshToken,
    };
  }

  /**
   * Refresh access token using refresh token
   */
  async refresh(refreshToken: string): Promise<{ accessToken: string }> {
    try {
      // Verify refresh token
      const payload = jwt.verify(refreshToken, env.jwtSecret) as JWTPayload;

      if (payload.type !== 'refresh') {
        throw new Error('Invalid token type');
      }

      // Verify user still exists
      const user = await prisma.user.findUnique({
        where: { id: payload.userId },
      });

      if (!user) {
        throw new Error('User not found');
      }

      // Generate new access token
      const accessToken = this.generateAccessToken({
        userId: user.id,
        username: user.username,
      });

      return { accessToken };
    } catch (error) {
      throw new Error('Invalid refresh token');
    }
  }

  /**
   * Verify JWT token and return payload
   */
  verifyToken(token: string): JWTPayload {
    try {
      return jwt.verify(token, env.jwtSecret) as JWTPayload;
    } catch (error) {
      throw new Error('Invalid token');
    }
  }

  /**
   * Generate both access and refresh tokens
   */
  private generateTokens(payload: {
    userId: string;
    username: string;
  }): AuthTokens {
    const accessToken = this.generateAccessToken(payload);
    const refreshToken = this.generateRefreshToken(payload);

    return { accessToken, refreshToken };
  }

  /**
   * Generate access token (short-lived)
   */
  private generateAccessToken(payload: {
    userId: string;
    username: string;
  }): string {
    return jwt.sign(
      {
        userId: payload.userId,
        username: payload.username,
        type: 'access',
      } as Omit<JWTPayload, 'iat' | 'exp'>,
      env.jwtSecret,
      {
        expiresIn: env.jwtAccessExpiry,
      } as jwt.SignOptions
    );
  }

  /**
   * Generate refresh token (long-lived)
   */
  private generateRefreshToken(payload: {
    userId: string;
    username: string;
  }): string {
    return jwt.sign(
      {
        userId: payload.userId,
        username: payload.username,
        type: 'refresh',
      } as Omit<JWTPayload, 'iat' | 'exp'>,
      env.jwtSecret,
      {
        expiresIn: env.jwtRefreshExpiry,
      } as jwt.SignOptions
    );
  }
}
