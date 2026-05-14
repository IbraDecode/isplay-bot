module.exports = {
  apps: [
    {
      name: 'backend-api',
      script: 'src/index.js',
      cwd: '/root/isplay-bot/backend',
      instances: 1,
      exec_mode: 'fork',
      watch: false,
      env: {
        NODE_ENV: 'production',
        PORT: 3000,
      },
      error_file: '/root/isplay-bot/logs/backend-error.log',
      out_file: '/root/isplay-bot/logs/backend-out.log',
      merge_logs: true,
      log_date_format: 'YYYY-MM-DD HH:mm:ss',
      max_restarts: 10,
      restart_delay: 5000,
      max_memory_restart: '500M',
    },
  ],
};
