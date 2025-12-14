import axios, { AxiosInstance } from 'axios';
import type {
  RegisterRequest,
  RegisterResponse,
  LoginRequest,
  LoginResponse,
  SendMessageRequest,
  SendMessageResponse,
  MessageHistoryResponse,
} from 'shared';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000';

class ApiService {
  private client: AxiosInstance;
  private accessToken: string | null = null;

  constructor() {
    this.client = axios.create({
      baseURL: API_URL,
      withCredentials: true, // Send cookies
      headers: {
        'Content-Type': 'application/json',
      },
    });

    // Request interceptor to add auth token
    this.client.interceptors.request.use(
      (config) => {
        if (this.accessToken && config.headers) {
          config.headers.Authorization = `Bearer ${this.accessToken}`;
        }
        return config;
      },
      (error) => Promise.reject(error)
    );

    // Response interceptor to handle token refresh
    this.client.interceptors.response.use(
      (response) => response,
      async (error) => {
        const originalRequest = error.config;

        // If 403 and not already retried, try to refresh token
        if (
          error.response?.status === 403 &&
          !originalRequest._retry &&
          originalRequest.url !== '/api/auth/refresh'
        ) {
          originalRequest._retry = true;

          try {
            const { data } = await this.client.post<{ accessToken: string }>(
              '/api/auth/refresh'
            );
            this.setAccessToken(data.accessToken);
            originalRequest.headers.Authorization = `Bearer ${data.accessToken}`;
            return this.client(originalRequest);
          } catch (refreshError) {
            // Refresh failed, clear token and reject
            this.clearAccessToken();
            return Promise.reject(refreshError);
          }
        }

        return Promise.reject(error);
      }
    );
  }

  setAccessToken(token: string) {
    this.accessToken = token;
  }

  clearAccessToken() {
    this.accessToken = null;
  }

  getAccessToken(): string | null {
    return this.accessToken;
  }

  // Auth endpoints
  async register(data: RegisterRequest): Promise<RegisterResponse> {
    const response = await this.client.post<RegisterResponse>('/api/auth/register', data);
    this.setAccessToken(response.data.accessToken);
    return response.data;
  }

  async login(data: LoginRequest): Promise<LoginResponse> {
    const response = await this.client.post<LoginResponse>('/api/auth/login', data);
    this.setAccessToken(response.data.accessToken);
    return response.data;
  }

  async logout(): Promise<void> {
    await this.client.post('/api/auth/logout');
    this.clearAccessToken();
  }

  async refreshToken(): Promise<string> {
    const response = await this.client.post<{ accessToken: string }>('/api/auth/refresh');
    this.setAccessToken(response.data.accessToken);
    return response.data.accessToken;
  }

  async getMe(): Promise<{ user: { id: string; username: string; createdAt: string } }> {
    const response = await this.client.get<{ user: { id: string; username: string; createdAt: string } }>('/api/auth/me');
    return response.data;
  }

  // Message endpoints
  async sendMessage(data: SendMessageRequest): Promise<SendMessageResponse> {
    const response = await this.client.post<SendMessageResponse>('/api/messages/send', data);
    return response.data;
  }

  async getMessageHistory(params: {
    limit?: number;
    offset?: number;
    before?: string;
  }): Promise<MessageHistoryResponse> {
    const response = await this.client.get<MessageHistoryResponse>(
      '/api/messages/history',
      { params }
    );
    return response.data;
  }

  // Health check
  async healthCheck(): Promise<any> {
    const response = await this.client.get('/api/health');
    return response.data;
  }
}

export const apiService = new ApiService();
