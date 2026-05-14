module.exports = {
  apps: [
    {
      name: 'telegram-bot',
      script: 'src/index.js',
      cwd: '/root/isplay-bot/bot',
      instances: 1,
      exec_mode: 'fork',
      watch: false,
      env: {
        NODE_ENV: 'production',
      },
      error_file: '/root/isplay-bot/logs/bot-error.log',
      out_file: '/root/isplay-bot/logs/bot-out.log',
      merge_logs: true,
      log_date_format: 'YYYY-MM-DD HH:mm:ss',
      max_restarts: 10,
      restart_delay: 5000,
    },
  ],
};
