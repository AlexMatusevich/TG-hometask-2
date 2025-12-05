import 'dotenv/config';
import { createApp } from './app';
import { env, logger } from './shared';

const app = createApp();

app.listen(env.PORT, () => {
  logger.info('Address Validation API started', {
    environment: env.NODE_ENV,
    port: env.PORT,
    url: `http://localhost:${env.PORT}`,
    docs: `http://localhost:${env.PORT}/api-docs`,
  });

  if (env.isDevelopment) {
    console.log('╔════════════════════════════════════════════════════╗');
    console.log('║         Address Validation API Started             ║');
    console.log('╠════════════════════════════════════════════════════╣');
    console.log(`║  Environment: ${env.NODE_ENV.padEnd(37)}║`);
    console.log(`║  Port: ${String(env.PORT).padEnd(44)}║`);
    console.log(`║  URL: http://localhost:${env.PORT}${' '.repeat(28 - String(env.PORT).length)}║`);
    console.log('╠════════════════════════════════════════════════════╣');
    console.log('║  Endpoints:                                        ║');
    console.log('║    POST /validate-address  - Validate an address   ║');
    console.log('║    GET  /health            - Health check          ║');
    console.log('╚════════════════════════════════════════════════════╝');
  }
});

process.on('SIGTERM', () => {
  logger.info('SIGTERM received. Shutting down gracefully...');
  process.exit(0);
});

process.on('SIGINT', () => {
  logger.info('SIGINT received. Shutting down gracefully...');
  process.exit(0);
});
