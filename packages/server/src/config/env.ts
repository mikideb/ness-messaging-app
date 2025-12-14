import dotenv from 'dotenv';
import path from 'path';

// Load environment variables from .env file
dotenv.config({ path: path.resolve(process.cwd(), '../../.env') });

export interface EnvConfig {
  nodeEnv: string;
  port: number;
  host: string;
  databaseUrl: string;
  redisUrl: string;
  jwtSecret: string;
  jwtAccessExpiry: string;
  jwtRefreshExpiry: string;
  masterEncryptionKey: Buffer;
  corsOrigin: string;
  logLevel: string;
  rateLimitMax: number;
  rateLimitWindow: string;
}

function getEnv(key: string, defaultValue?: string): string {
  const value = process.env[key] || defaultValue;
  if (!value) {
    throw new Error(`Environment variable ${key} is required but not set`);
  }
  return value;
}

function getEnvNumber(key: string, defaultValue?: number): number {
  const value = process.env[key];
  if (!value && defaultValue !== undefined) {
    return defaultValue;
  }
  const num = parseInt(value || '', 10);
  if (isNaN(num)) {
    throw new Error(`Environment variable ${key} must be a valid number`);
  }
  return num;
}

function getMasterKey(): Buffer {
  const key = getEnv('MASTER_ENCRYPTION_KEY');
  const keyBuffer = Buffer.from(key, 'base64');

  if (keyBuffer.length !== 32) {
    throw new Error('MASTER_ENCRYPTION_KEY must be a base64-encoded 32-byte key');
  }

  return keyBuffer;
}

export const env: EnvConfig = {
  nodeEnv: getEnv('NODE_ENV', 'development'),
  port: getEnvNumber('PORT', 3000),
  host: getEnv('HOST', '0.0.0.0'),
  databaseUrl: getEnv('DATABASE_URL'),
  redisUrl: getEnv('REDIS_URL', 'redis://localhost:6379'),
  jwtSecret: getEnv('JWT_SECRET'),
  jwtAccessExpiry: getEnv('JWT_ACCESS_EXPIRY', '15m'),
  jwtRefreshExpiry: getEnv('JWT_REFRESH_EXPIRY', '7d'),
  masterEncryptionKey: getMasterKey(),
  corsOrigin: getEnv('CORS_ORIGIN', 'http://localhost:5173'),
  logLevel: getEnv('LOG_LEVEL', 'info'),
  rateLimitMax: getEnvNumber('RATE_LIMIT_MAX', 100),
  rateLimitWindow: getEnv('RATE_LIMIT_WINDOW', '1m'),
};

export function validateEnv(): void {
  const requiredVars = [
    'DATABASE_URL',
    'JWT_SECRET',
    'MASTER_ENCRYPTION_KEY',
  ];

  const missing = requiredVars.filter((key) => !process.env[key]);

  if (missing.length > 0) {
    throw new Error(
      `Missing required environment variables: ${missing.join(', ')}\n` +
      'Please copy .env.example to .env and fill in the values.'
    );
  }

  // Validate JWT secret length
  if (env.jwtSecret.length < 32) {
    throw new Error('JWT_SECRET must be at least 32 characters long');
  }

  console.log('Environment validation passed');
}
