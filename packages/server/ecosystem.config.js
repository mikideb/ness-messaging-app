module.exports = {
  apps: [
    {
      name: 'messaging-server',
      script: './dist/index.js',
      instances: 'max', // Use all CPU cores
      exec_mode: 'cluster',
      env_production: {
        NODE_ENV: 'production',
        PORT: 3000,
      },
      env_development: {
        NODE_ENV: 'development',
        PORT: 3000,
      },
      // Memory management
      max_memory_restart: '1G',

      // Logging
      error_file: './logs/error.log',
      out_file: './logs/out.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
      merge_logs: true,

      // Graceful shutdown
      kill_timeout: 5000,
      listen_timeout: 10000,
      wait_ready: true,

      // Auto restart settings
      min_uptime: '10s',
      max_restarts: 10,
      autorestart: true,
      restart_delay: 4000,

      // Watch mode (disabled in production)
      watch: false,
      ignore_watch: ['node_modules', 'logs'],

      // Node.js options
      node_args: '--max-old-space-size=1024',

      // Environment
      env_file: '../../.env',
    },
  ],
};
