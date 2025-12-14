import { User } from './user.types';

export interface RegisterRequest {
  username: string;
  password: string;
}

export interface RegisterResponse {
  user: User;
  accessToken: string;
}

export interface LoginRequest {
  username: string;
  password: string;
}

export interface LoginResponse {
  user: User;
  accessToken: string;
}

export interface RefreshResponse {
  accessToken: string;
}

export interface JWTPayload {
  userId: string;
  username: string;
  iat: number;
  exp: number;
  type: 'access' | 'refresh';
}
