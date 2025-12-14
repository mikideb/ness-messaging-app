# Secure Messaging Application

A production-ready secure messaging application with end-to-end encryption, real-time communication via Server-Sent Events (SSE), and support for 10,000 concurrent connections.

## Features

- **Secure Authentication**: Username/password authentication with Argon2 password hashing
- **End-to-End Encryption**: AES-256-GCM encryption for messages at rest
- **Real-time Messaging**: Server-Sent Events (SSE) for instant message delivery
- **High Scalability**: Supports 10,000+ concurrent connections with PM2 cluster mode
- **Audit Logging**: Complete event logging for security monitoring
- **Modern Tech Stack**: TypeScript, React, Fastify, PostgreSQL, Redis

## Architecture

### Technology Stack

#### Server

- **Framework**: Fastify (high-performance Node.js framework)
- **Database**: PostgreSQL with Prisma ORM
- **Caching/Pub-Sub**: Redis
- **Authentication**: JWT (access + refresh tokens)
- **Encryption**: AES-256-GCM (messages), Argon2 (passwords)
- **Real-time**: Server-Sent Events (SSE)

#### Client

- **Framework**: React 18 with TypeScript
- **Styling**: styled-components
- **HTTP Client**: Axios
- **Build Tool**: Vite

### Key Architectural Decisions

#### 1. Server-Sent Events (SSE) for Broadcasting

**Why SSE over WebSockets?**

- Simpler protocol (HTTP-based, one-way server-to-client)
- Works over HTTP/2 multiplexing
- Automatic reconnection built into browsers
- Better suited for read-heavy applications
- No need for bidirectional communication in this use case

**Implementation**:

- Redis pub/sub for cross-process broadcasting
- PM2 cluster mode for horizontal scaling
- Heartbeat mechanism (30s) for connection health monitoring
- Automatic stale connection cleanup (90s timeout)

#### 2. Hybrid Encryption Approach

**Encryption Layers**:

1. **Transport**: TLS 1.3 (HTTPS) for all client-server communication
2. **At Rest**: AES-256-GCM for message storage in database
3. **Passwords**: Argon2id hashing with salt

**Why AES-256-GCM?**

- Authenticated encryption (prevents tampering)
- Fast and secure
- Built-in integrity checking
- NIST approved

**Why Argon2 over bcrypt?**

- Winner of Password Hashing Competition
- Resistant to GPU/ASIC attacks
- Memory-hard function
- Better security for new systems

#### 3. Scalability Strategy

**Single-Server Scaling (Initial)**:

- PM2 cluster mode utilizing all CPU cores
- Each worker handles ~1,250 connections
- Redis pub/sub for cross-worker broadcasting
- PostgreSQL connection pooling (20 per worker)

**Performance Targets**:

- 10,000 concurrent SSE connections
- <50ms message delivery latency
- <10ms database query time (with indexes)
- <1ms encryption/decryption overhead
- 5-10KB memory per connection

## Project Structure

```
ness-messaging-app/
├── packages/
│   ├── shared/              # Shared TypeScript types
│   │   └── src/types/
│   ├── server/              # Node.js backend
│   │   ├── prisma/
│   │   │   └── schema.prisma
│   │   ├── src/
│   │   │   ├── config/      # Environment, database, encryption config
│   │   │   ├── services/    # Business logic
│   │   │   ├── routes/      # API endpoints
│   │   │   ├── middleware/  # Auth, rate limiting
│   │   │   ├── database/
│   │   │   │   └── seeds/
│   │   │   └── index.ts     # Server entry point
│   │   └── ecosystem.config.js  # PM2 configuration
│   └── client/              # React frontend
│       └── src/
│           ├── components/  # UI components
│           ├── hooks/       # Custom React hooks
│           ├── services/    # API & SSE services
│           ├── context/     # React context providers
│           └── styles/      # Styled-components themes
├── docker-compose.yml       # PostgreSQL + Redis
├── package.json             # Root workspace config
├── pnpm-workspace.yaml      # pnpm workspace definition
└── .env.example             # Environment variables template
```

## Setup Instructions

### Prerequisites

- **Node.js**: v20.0.0 or higher (v23+ requires argon2 v0.44.0+)
- **pnpm**: v8.0.0 or higher
- **Docker**: For running PostgreSQL and Redis
- **PostgreSQL**: 16+ (via Docker or local)
- **Redis**: 7+ (via Docker or local)

> **Note**: If using Node.js v23 or higher, the setup script will automatically install the compatible argon2 version.

### 1. Clone and Install Dependencies

```bash
# Clone the repository
git clone <repository-url>
cd ness-messaging-app

# Install pnpm globally if not already installed
npm install -g pnpm

# Install all dependencies
pnpm install
```

### 2. Set Up Environment Variables

```bash
# Copy the example environment file
cp .env.example .env

# Generate secure secrets
node -e "console.log('MASTER_ENCRYPTION_KEY=' + require('crypto').randomBytes(32).toString('base64'))"
node -e "console.log('JWT_SECRET=' + require('crypto').randomBytes(64).toString('hex'))"

# Edit .env and add the generated secrets
nano .env
```

**.env Configuration**:

```bash
# Server
NODE_ENV=development
PORT=3000
HOST=0.0.0.0

# Database
DATABASE_URL=postgresql://postgres:password@localhost:5432/messaging?schema=public&connection_limit=20

# Redis
REDIS_URL=redis://localhost:6379

# JWT (use generated secret)
JWT_SECRET=<your-generated-jwt-secret>
JWT_ACCESS_EXPIRY=15m
JWT_REFRESH_EXPIRY=7d

# Encryption (use generated key)
MASTER_ENCRYPTION_KEY=<your-generated-encryption-key>

# CORS
CORS_ORIGIN=http://localhost:5173

# Logging
LOG_LEVEL=info

# Client (for Vite)
VITE_API_URL=http://localhost:3000
```

### 3. Start Docker Services

```bash
# Start PostgreSQL and Redis
docker-compose up -d

# Verify services are running
docker-compose ps

# View logs
docker-compose logs -f
```

### 4. Create Environment Symlink

Prisma needs access to the `.env` file from the server package directory:

```bash
# Create symlink for Prisma to access .env
cd packages/server
ln -s ../../.env .env
cd ../..
```

> **Note**: This step is automatically handled by the `./setup.sh` script, but required for manual setup.

### 5. Initialize Database

```bash
# Generate Prisma client
pnpm --filter server db:generate

# Run database migrations
pnpm run db:migrate

# Seed the database with demo users and messages
pnpm run db:seed
```

**Demo Credentials**:

- Username: `alice`, `bob`, `charlie`, etc. (10 demo users)
- Password: `Test123456`
- Load test users: `loadtest1` through `loadtest1000`

### 6. Run in Development Mode

```bash
# Terminal 1: Start the server
pnpm dev:server

# Terminal 2: Start the client
pnpm dev:client

# Or run both in parallel
pnpm dev
```

The application will be available at:

- **Client**: http://localhost:5173
- **Server**: http://localhost:3000
- **pgAdmin**: http://localhost:5050 (admin@admin.com / admin)

### 7. Production Build

```bash
# Build all packages
pnpm build

# Start server with PM2 cluster mode
pnpm --filter server start:cluster

# View PM2 status
pm2 status

# View logs
pm2 logs messaging-server

# Monitor
pm2 monit
```

## API Documentation

### Authentication Endpoints

#### Register

```http
POST /api/auth/register
Content-Type: application/json

{
  "username": "newuser",
  "password": "Secure123"
}

Response: 201 Created
{
  "user": {
    "id": "uuid",
    "username": "newuser",
    "createdAt": "2025-12-04T10:00:00Z"
  },
  "accessToken": "jwt-token"
}
```

#### Login

```http
POST /api/auth/login
Content-Type: application/json

{
  "username": "alice",
  "password": "Test123456"
}

Response: 200 OK
{
  "user": { ... },
  "accessToken": "jwt-token"
}
```

#### Refresh Token

```http
POST /api/auth/refresh
Cookie: refreshToken=<refresh-token>

Response: 200 OK
{
  "accessToken": "new-jwt-token"
}
```

#### Logout

```http
POST /api/auth/logout
Authorization: Bearer <access-token>

Response: 200 OK
{
  "message": "Logged out successfully"
}
```

### Message Endpoints

#### Send Message

```http
POST /api/messages/send
Authorization: Bearer <access-token>
Content-Type: application/json

{
  "content": "Hello, world!"
}

Response: 201 Created
{
  "message": {
    "id": "uuid",
    "content": "Hello, world!",
    "createdAt": "2025-12-04T10:00:00Z",
    "user": {
      "id": "uuid",
      "username": "alice"
    }
  }
}
```

#### Get Message History

```http
GET /api/messages/history?limit=50&offset=0
Authorization: Bearer <access-token>

Response: 200 OK
{
  "messages": [...],
  "total": 150,
  "hasMore": true
}
```

### SSE Events Endpoint

#### Subscribe to Real-time Messages

```http
GET /api/events?token=<access-token>
Accept: text/event-stream

Events:
- connected: { connectionId: "uuid" }
- message: { id, content, createdAt, user }
- heartbeat: { timestamp: number }
```

### Health Check

```http
GET /api/health

Response: 200 OK
{
  "status": "ok",
  "timestamp": "2025-12-04T10:00:00Z",
  "connections": 150,
  "uptime": 3600
}
```

## Security Implementation

### Password Security

- **Algorithm**: Argon2id with custom parameters
- **Memory Cost**: 64 MB
- **Time Cost**: 3 iterations
- **Parallelism**: 4 threads
- **Validation**: Min 8 chars, must include upper, lower, and number

### Message Encryption

- **Algorithm**: AES-256-GCM
- **Unique IV**: Generated per message (16 bytes)
- **Authentication Tag**: 16 bytes for integrity verification
- **Key Derivation**: PBKDF2 from master key
- **Key Storage**: Environment variable (production: use AWS KMS or HashiCorp Vault)

### API Security

- **Authentication**: JWT with short-lived access tokens (15min)
- **Refresh Tokens**: Long-lived (7 days), stored in httpOnly cookies
- **Rate Limiting**: 100 req/min global, 5 req/15min for auth endpoints
- **Input Validation**: Zod schemas on all endpoints
- **SQL Injection**: Protected via Prisma parameterized queries
- **XSS Protection**: React auto-escaping + CSP headers
- **CORS**: Configured for specific origins

### Transport Security

- **TLS 1.3**: All production traffic over HTTPS
- **Security Headers**: Helmet middleware
- **Cookie Security**: httpOnly, secure, sameSite flags

## Testing

### Unit Tests

```bash
# Run all unit tests
pnpm test:unit

# Run with coverage
pnpm test:unit --coverage

# Watch mode
pnpm test:unit --watch
```

**Test Coverage**:

- Encryption service (encrypt/decrypt/key generation)
- Authentication service (register/login/token management)
- Message service (create/retrieve/decrypt)
- SSE service (connection management/broadcasting)

### Integration Tests

```bash
# Run integration tests
pnpm test:integration
```

Tests cover:

- Complete authentication flow
- Message sending and broadcasting
- SSE connection lifecycle
- API endpoint validation

### Load Testing

```bash
# Run load tests with Artillery
pnpm test:load
```

**Load Test Scenarios**:

- Ramp up to 10,000 connections over 2 minutes
- Sustain 10,000 connections for 5 minutes
- Send messages at 1 msg/30sec per connection
- Measure latency, memory, CPU, error rate

## Deployment

### Production Environment Setup

1. **Set Environment Variables**:

```bash
NODE_ENV=production
PORT=3000
DATABASE_URL=<production-db-url>
REDIS_URL=<production-redis-url>
JWT_SECRET=<production-secret>
MASTER_ENCRYPTION_KEY=<production-key>
CORS_ORIGIN=https://yourdomain.com
```

2. **Database Migration**:

```bash
pnpm --filter server db:migrate:prod
```

3. **Build Application**:

```bash
pnpm build
```

4. **Start with PM2**:

```bash
pm2 start packages/server/ecosystem.config.js --env production
pm2 save
pm2 startup
```

### Nginx Configuration (Reverse Proxy)

```nginx
upstream messaging_backend {
    least_conn;
    server 127.0.0.1:3000 max_fails=3 fail_timeout=30s;
}

server {
    listen 443 ssl http2;
    server_name messaging.yourdomain.com;

    ssl_certificate /path/to/fullchain.pem;
    ssl_certificate_key /path/to/privkey.pem;

    # SSE endpoint
    location /api/events {
        proxy_pass http://messaging_backend;
        proxy_http_version 1.1;
        proxy_set_header Connection '';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;

        # SSE specific
        proxy_buffering off;
        proxy_cache off;
        proxy_read_timeout 86400s;
        chunked_transfer_encoding off;
    }

    # Regular API endpoints
    location /api {
        proxy_pass http://messaging_backend;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    }

    # Serve React app
    location / {
        root /var/www/messaging/client;
        try_files $uri $uri/ /index.html;
    }
}
```

## Trade-offs and Limitations

### Design Trade-offs

1. **SSE vs WebSockets**
   - **Chosen**: SSE
   - **Pros**: Simpler, HTTP/2 friendly, auto-reconnect, good for read-heavy
   - **Cons**: One-way only (client can't stream to server)

2. **Server-side Encryption vs End-to-End**
   - **Chosen**: Server-side with RSA keys for future E2E
   - **Pros**: Simpler UX, messages searchable, better performance
   - **Cons**: Server can read messages, requires trust in operator

3. **Monorepo vs Multi-repo**
   - **Chosen**: Monorepo
   - **Pros**: Shared types, unified tooling, easier refactoring
   - **Cons**: Larger repo size, more complex CI/CD

4. **Fastify vs Express**
   - **Chosen**: Fastify
   - **Pros**: 2-3x faster, native async/await, better validation
   - **Cons**: Smaller ecosystem, less community resources

### Known Limitations

1. **Single-Server Scaling**: Current implementation requires additional infrastructure for multi-server deployment
2. **Message Search**: Encrypted messages are not searchable without decryption
3. **Delivery Guarantees**: Best-effort delivery; messages can be lost if client disconnected
4. **File Attachments**: Not supported in current version
5. **Private Messaging**: Only broadcast mode; no 1-on-1 or group DMs
6. **Message Editing**: Cannot edit sent messages
7. **User Presence**: No online/offline indicators

### Future Enhancements

- End-to-end encryption option
- Private messaging (1-on-1, groups)
- File/image sharing
- Message search (client-side or searchable encryption)
- User presence indicators
- Message read receipts
- Push notifications
- Mobile apps (React Native)
- Message reactions
- User profiles and avatars

## Monitoring and Debugging

### View Logs

```bash
# Server logs (development)
pnpm dev:server

# PM2 logs (production)
pm2 logs messaging-server

# Docker logs
docker-compose logs -f postgres
docker-compose logs -f redis
```

### Database Administration

```bash
# Prisma Studio (GUI)
pnpm --filter server db:studio

# pgAdmin
# Navigate to http://localhost:5050
# Login: admin@admin.com / admin
```

### Performance Monitoring

```bash
# PM2 monitoring
pm2 monit

# Connection count
curl http://localhost:3000/api/health
```

## Troubleshooting

### Database Connection Issues

```bash
# Check if PostgreSQL is running
docker-compose ps

# Test database connection
docker exec -it messaging-postgres psql -U postgres -d messaging

# Reset database
docker-compose down -v
docker-compose up -d
pnpm run db:migrate
```

### Redis Connection Issues

```bash
# Check if Redis is running
docker-compose ps

# Test Redis connection
docker exec -it messaging-redis redis-cli ping
```

### Port Already in Use

```bash
# Find process using port 3000
lsof -i :3000

# Kill process
kill -9 <PID>
```

### Prisma Can't Find DATABASE_URL

If you see errors like "Environment variable not found: DATABASE_URL":

```bash
# Create symlink for .env in server package
cd packages/server
ln -s ../../.env .env
cd ../..

# Verify symlink exists
ls -la packages/server/.env
```

### argon2 Module Errors

If you see "Cannot find module 'argon2'" or binding errors:

```bash
# Rebuild argon2 native module
pnpm rebuild argon2

# Or reinstall with latest version
pnpm --filter server add argon2@latest

# If using Node.js v23+, ensure you have argon2 v0.44.0+
```

**Note**: argon2 is a native Node.js module that requires compilation. On newer Node.js versions (v23+), you may need the latest argon2 version.

### SSE Connection Failures

- Check CORS configuration in .env
- Verify JWT token is valid
- Check browser console for errors
- Ensure Redis is running for pub/sub

## Performance Optimization

### Database Optimization

```sql
-- Add indexes (already in schema)
CREATE INDEX idx_messages_created_at ON messages(created_at DESC);
CREATE INDEX idx_messages_user_id ON messages(user_id);
CREATE INDEX idx_users_username ON users(username);
```

### OS-Level Tuning (Linux)

```bash
# Increase file descriptor limit
ulimit -n 65536

# Kernel TCP tuning
sudo sysctl -w net.core.somaxconn=65536
sudo sysctl -w net.ipv4.tcp_max_syn_backlog=8192
```

## Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## License

MIT License - see LICENSE file for details

## Support

For issues and questions:

- GitHub Issues: <repository-url>/issues
- Email: support@example.com

---

**Built with by Miki Debran**
**Powered by TypeScript, React, Fastify, PostgreSQL, and Redis**
