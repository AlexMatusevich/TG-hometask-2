import express, { Application, Router } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import swaggerUi from 'swagger-ui-express';
import { addressRoutes } from './modules/address';
import { healthRoutes } from './modules/health';
import { errorHandler, notFoundHandler, apiRateLimiter } from './shared/middleware';
import { swaggerSpec, env } from './shared/config';
import { logger } from './shared/utils';

const API_VERSION = 'v1';

/**
 * Creates and configures the Express application
 */
export function createApp(): Application {
  const app = express();

  app.set('trust proxy', 1);

  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        scriptSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", "data:", "https:"],
      },
    },
  }));

  app.use(
    cors({
      origin: env.CORS_ORIGIN,
      methods: ['GET', 'POST'],
      allowedHeaders: ['Content-Type', 'Authorization'],
    })
  );

  app.use(apiRateLimiter);

  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true, limit: '1mb' }));

  if (env.isDevelopment) {
    app.use((req, _res, next) => {
      logger.debug('Incoming request', { method: req.method, path: req.path });
      next();
    });
  }

  app.use(
    '/api-docs',
    swaggerUi.serve,
    swaggerUi.setup(swaggerSpec, {
      customCss: '.swagger-ui .topbar { display: none }',
      customSiteTitle: 'Address Validation API - Documentation',
      swaggerOptions: {
        persistAuthorization: true,
        displayRequestDuration: true,
        tryItOutEnabled: true,
      },
    })
  );

  app.get('/api-docs.json', (_req, res) => {
    res.setHeader('Content-Type', 'application/json');
    res.send(swaggerSpec);
  });

  const apiV1Router = Router();
  apiV1Router.use('/', addressRoutes);
  app.use(`/api/${API_VERSION}`, apiV1Router);

  app.use('/', healthRoutes);
  app.use('/', addressRoutes);

  app.get('/', (_req, res) => {
    res.json({
      name: 'Address Validation API',
      version: '1.0.0',
      description: 'API for validating and standardizing US property addresses',
      documentation: '/api-docs',
      apiVersions: {
        current: API_VERSION,
        supported: [API_VERSION],
      },
      endpoints: {
        [`POST /api/${API_VERSION}/validate-address`]: 'Validate and standardize an address (versioned)',
        'POST /validate-address': 'Validate and standardize an address (legacy)',
        'GET /health': 'Health check endpoint',
        'GET /api-docs': 'Swagger UI documentation',
      },
    });
  });

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
