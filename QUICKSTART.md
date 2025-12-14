# Quick Start Guide

Get the secure messaging app running in 5 minutes!

## Prerequisites

- Node.js 20+ ([Download](https://nodejs.org/))
- pnpm (`npm install -g pnpm`)
- Docker ([Download](https://www.docker.com/))

## Automated Setup

```bash
# Run the setup script
./setup.sh
```

This will:
1. Install all dependencies
2. Generate encryption keys and secrets
3. Start PostgreSQL and Redis in Docker
4. Initialize the database
5. Seed with demo users and messages

## Manual Setup (if script fails)

### 1. Install Dependencies
```bash
pnpm install
```

### 2. Create .env File
```bash
cp .env.example .env

# Generate secrets
node -e "console.log('MASTER_ENCRYPTION_KEY=' + require('crypto').randomBytes(32).toString('base64'))"
node -e "console.log('JWT_SECRET=' + require('crypto').randomBytes(64).toString('hex'))"

# Add the generated secrets to .env
```

### 3. Start Docker Services
```bash
docker-compose up -d
```

### 4. Create Environment Symlink
```bash
# Prisma needs access to .env from server package
cd packages/server
ln -s ../../.env .env
cd ../..
```

### 5. Initialize Database
```bash
pnpm --filter server db:generate
pnpm run db:migrate
pnpm run db:seed
```

## Start the Application

### Option 1: Both Client and Server Together
```bash
pnpm dev
```

### Option 2: Separate Terminals
```bash
# Terminal 1: Server
pnpm dev:server

# Terminal 2: Client
pnpm dev:client
```

## Access the Application

- **Client**: http://localhost:5173
- **Server API**: http://localhost:3000
- **pgAdmin**: http://localhost:5050 (admin@admin.com / admin)

## Demo Credentials

- **Username**: alice, bob, charlie, david, eve, frank, grace, henry, isabel, jack
- **Password**: Test123456

## Test the Application

1. Open http://localhost:5173
2. Login with `alice` / `Test123456`
3. Open another browser window (incognito)
4. Login with `bob` / `Test123456`
5. Send messages from either account
6. Watch real-time message delivery!

## Common Issues

### Port Already in Use
```bash
# Find and kill process on port 3000
lsof -i :3000
kill -9 <PID>

# Or change PORT in .env
```

### Database Connection Failed
```bash
# Restart Docker services
docker-compose down
docker-compose up -d

# Wait a few seconds, then retry
```

### Cannot Generate Prisma Client
```bash
# Create .env symlink if missing
cd packages/server
ln -s ../../.env .env
cd ../..

# Make sure DATABASE_URL in .env is correct
# Then run:
pnpm --filter server db:generate
```

### argon2 Module Errors
```bash
# If you see "Cannot find module 'argon2'" errors:
pnpm rebuild argon2

# Or reinstall with latest (needed for Node.js v23+)
pnpm --filter server add argon2@latest
```

## Next Steps

- Read the full [README.md](./README.md) for detailed documentation
- Explore the API endpoints at http://localhost:3000/api
- Check the code architecture in the README
- Run tests: `pnpm test:unit`
- Try load testing: `pnpm test:load`

## Production Deployment

```bash
# Build for production
pnpm build

# Start with PM2 cluster mode
pnpm --filter server start:cluster

# Monitor
pm2 monit
```

## Need Help?

- Check the [README.md](./README.md) for comprehensive documentation
- Review the [Troubleshooting section](./README.md#troubleshooting)
- Check Docker logs: `docker-compose logs -f`
- Check server logs: `pnpm dev:server`

---

**Happy messaging! 🚀**
