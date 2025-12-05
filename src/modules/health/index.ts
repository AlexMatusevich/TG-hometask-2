// Health module - feature-based organization
import { Router, Request, Response } from 'express';
import { getCacheService } from '../cache';

/**
 * Health check response interface
 */
export interface HealthCheckResponse {
  status: 'healthy' | 'degraded' | 'unhealthy';
  timestamp: string;
  uptime: number;
  services: {
    cache: {
      status: 'healthy' | 'unhealthy';
      stats: {
        keys: number;
        hits: number;
        misses: number;
        hitRate: string;
      };
    };
  };
}

/**
 * Check health status of all services
 */
export async function checkHealth(): Promise<HealthCheckResponse> {
  const cache = getCacheService();
  const cacheStats = cache.getStats();
  const cacheHealthy = await cache.isHealthy();

  return {
    status: cacheHealthy ? 'healthy' : 'degraded',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    services: {
      cache: {
        status: cacheHealthy ? 'healthy' : 'unhealthy',
        stats: cacheStats,
      },
    },
  };
}

/**
 * Health routes
 */
export const healthRoutes = Router();

healthRoutes.get('/health', async (_req: Request, res: Response) => {
  const health = await checkHealth();
  const statusCode = health.status === 'healthy' ? 200 : 503;

  // Return response in expected format for backward compatibility
  res.status(statusCode).json({
    status: health.status,
    service: 'address-validation-api',
    version: '1.0.0',
    timestamp: health.timestamp,
    uptime: health.uptime,
    services: health.services,
  });
});

export default healthRoutes;
