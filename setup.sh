#!/bin/bash

echo "🚀 Setting up Ness Messaging App..."
echo ""

# Check prerequisites
echo "📋 Checking prerequisites..."

command -v node >/dev/null 2>&1 || { echo "❌ Node.js is required but not installed."; exit 1; }
echo "✅ Node.js installed: $(node --version)"

command -v pnpm >/dev/null 2>&1 || { echo "❌ pnpm is required. Install with: npm install -g pnpm"; exit 1; }
echo "✅ pnpm installed: $(pnpm --version)"

command -v docker >/dev/null 2>&1 || { echo "❌ Docker is required but not installed."; exit 1; }
echo "✅ Docker installed"

echo ""

# Install dependencies
echo "📦 Installing dependencies..."
pnpm install

echo ""

# Generate secrets if .env doesn't exist
if [ ! -f .env ]; then
    echo "🔐 Generating encryption keys and secrets..."

    # Generate encryption key
    ENCRYPTION_KEY=$(node -e "console.log(require('crypto').randomBytes(32).toString('base64'))")

    # Generate JWT secret
    JWT_SECRET=$(node -e "console.log(require('crypto').randomBytes(64).toString('hex'))")

    # Create .env file
    cat > .env << EOF
# Server Configuration
NODE_ENV=development
PORT=3000
HOST=0.0.0.0

# Database Configuration
DATABASE_URL=postgresql://postgres:password@localhost:5432/messaging?schema=public&connection_limit=20&pool_timeout=20&connect_timeout=10

# Redis Configuration
REDIS_URL=redis://localhost:6379

# JWT Configuration
JWT_SECRET=$JWT_SECRET
JWT_ACCESS_EXPIRY=15m
JWT_REFRESH_EXPIRY=7d

# Encryption Configuration
MASTER_ENCRYPTION_KEY=$ENCRYPTION_KEY

# CORS Configuration
CORS_ORIGIN=http://localhost:5173

# Logging Configuration
LOG_LEVEL=info

# Rate Limiting
RATE_LIMIT_MAX=100
RATE_LIMIT_WINDOW=1m

# Client Configuration (for Vite)
VITE_API_URL=http://localhost:3000
EOF

    echo "✅ .env file created with generated secrets"
else
    echo "ℹ️  .env file already exists, skipping generation"
fi

echo ""

# Start Docker services
echo "🐳 Starting PostgreSQL and Redis..."
docker-compose up -d

echo "⏳ Waiting for PostgreSQL to be ready..."
sleep 5

echo ""

# Create symlink for .env in server package
echo "🔗 Creating .env symlink for Prisma..."
cd packages/server
if [ ! -f .env ]; then
    ln -s ../../.env .env
    echo "✅ Created .env symlink"
else
    echo "ℹ️  .env symlink already exists"
fi
cd ../..

# Generate Prisma client
echo "🔧 Generating Prisma client..."
pnpm --filter server db:generate

echo ""

# Run migrations
echo "🗄️  Running database migrations..."
pnpm run db:migrate

echo ""

# Seed database
echo "🌱 Seeding database..."
pnpm run db:seed

echo ""
echo "═══════════════════════════════════════"
echo "✅ Setup complete!"
echo ""
echo "To start the application:"
echo "  pnpm dev          # Start both client and server"
echo "  pnpm dev:server   # Start server only"
echo "  pnpm dev:client   # Start client only"
echo ""
echo "The application will be available at:"
echo "  Client: http://localhost:5173"
echo "  Server: http://localhost:3000"
echo "  pgAdmin: http://localhost:5050"
echo ""
echo "Demo credentials:"
echo "  Username: alice, bob, charlie, etc."
echo "  Password: Test123456"
echo "═══════════════════════════════════════"
