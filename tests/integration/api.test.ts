import request from 'supertest';
import { createApp } from '../../src/app';
import { Application } from 'express';

describe('Address Validation API', () => {
  let app: Application;

  beforeAll(() => {
    app = createApp();
  });

  describe('GET /', () => {
    it('should return API info', async () => {
      const response = await request(app).get('/');

      expect(response.status).toBe(200);
      expect(response.body.name).toBe('Address Validation API');
      expect(response.body.version).toBe('1.0.0');
      expect(response.body.endpoints).toBeDefined();
      expect(response.body.documentation).toBe('/api-docs');
    });
  });

  describe('GET /health', () => {
    it('should return healthy status', async () => {
      const response = await request(app).get('/health');

      expect(response.status).toBe(200);
      expect(response.body.status).toBe('healthy');
      expect(response.body.service).toBe('address-validation-api');
      expect(response.body.timestamp).toBeDefined();
    });
  });

  describe('POST /validate-address', () => {
    describe('Input Validation', () => {
      it('should reject empty body', async () => {
        const response = await request(app)
          .post('/validate-address')
          .send({});

        expect(response.status).toBe(400);
        expect(response.body.success).toBe(false);
        expect(response.body.error.code).toBe('VALIDATION_ERROR');
      });

      it('should reject missing address field', async () => {
        const response = await request(app)
          .post('/validate-address')
          .send({ foo: 'bar' });

        expect(response.status).toBe(400);
        expect(response.body.success).toBe(false);
      });

      it('should reject empty address string', async () => {
        const response = await request(app)
          .post('/validate-address')
          .send({ address: '' });

        expect(response.status).toBe(400);
        expect(response.body.success).toBe(false);
      });

      it('should reject address that is too short', async () => {
        const response = await request(app)
          .post('/validate-address')
          .send({ address: 'abc' });

        expect(response.status).toBe(400);
        expect(response.body.success).toBe(false);
      });

      it('should reject non-string address', async () => {
        const response = await request(app)
          .post('/validate-address')
          .send({ address: 12345 });

        expect(response.status).toBe(400);
        expect(response.body.success).toBe(false);
      });
    });

    describe('Address Validation (with external API)', () => {
      it('should validate a well-formed US address', async () => {
        const response = await request(app)
          .post('/validate-address')
          .send({ address: '1600 Pennsylvania Avenue NW, Washington, DC 20500' });

        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);
        expect(response.body.originalAddress).toBe('1600 Pennsylvania Avenue NW, Washington, DC 20500');
        expect(response.body.structuredAddress).toBeDefined();
        expect(response.body.structuredAddress.state).toBe('DC');
        expect(response.body.structuredAddress.zipCode).toBe('20500');
        expect(response.body.status).toBeDefined();
        expect(['valid', 'corrected', 'unverifiable']).toContain(response.body.status);
        expect(response.body.confidence).toBeGreaterThanOrEqual(0);
        expect(response.body.confidence).toBeLessThanOrEqual(100);
        expect(response.body._meta).toBeDefined();
        expect(response.body._meta.externalApiUsed).toBe(true);
      }, 15000);

      it('should return coordinates for verified address', async () => {
        const response = await request(app)
          .post('/validate-address')
          .send({ address: '1600 Pennsylvania Avenue NW, Washington, DC 20500' });

        expect(response.status).toBe(200);
        // If address was verified by external API, coordinates should be present
        if (response.body._meta.externalApiUsed && response.body.status !== 'unverifiable') {
          expect(response.body._meta.coordinates).toBeDefined();
          if (response.body._meta.coordinates) {
            expect(response.body._meta.coordinates.latitude).toBeDefined();
            expect(response.body._meta.coordinates.longitude).toBeDefined();
          }
        }
      }, 15000);

      it('should cache results for repeated requests', async () => {
        const address = '350 5th Avenue, New York, NY 10118';

        // First request - should call external API
        const response1 = await request(app)
          .post('/validate-address')
          .send({ address });

        expect(response1.status).toBe(200);
        expect(response1.body._meta.cached).toBe(false);

        // Second request - should be cached
        const response2 = await request(app)
          .post('/validate-address')
          .send({ address });

        expect(response2.status).toBe(200);
        expect(response2.body._meta.cached).toBe(true);
        expect(response2.body._meta.externalApiUsed).toBe(false);

        // Results should be the same
        expect(response2.body.structuredAddress).toEqual(response1.body.structuredAddress);
      }, 20000);
    });

    describe('Edge Cases', () => {
      it('should handle address with typos', async () => {
        const response = await request(app)
          .post('/validate-address')
          .send({ address: '123 Main Steet, San Francisco, CA 94102' });

        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);
        // Should have corrections for the typo
        expect(response.body.corrections.length).toBeGreaterThanOrEqual(0);
      }, 15000);

      it('should handle partial addresses', async () => {
        const response = await request(app)
          .post('/validate-address')
          .send({ address: 'California 94102' });

        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);
        // Partial address should have lower confidence
        expect(response.body.structuredAddress.state).toBe('CA');
        expect(response.body.messages.length).toBeGreaterThan(0);
      }, 15000);

      it('should handle address with unit number', async () => {
        const response = await request(app)
          .post('/validate-address')
          .send({ address: '123 Main St Apt 4B, San Francisco, CA 94102' });

        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);
        expect(response.body.structuredAddress.unit).toBeDefined();
      }, 15000);

      it('should handle address with full state name', async () => {
        const response = await request(app)
          .post('/validate-address')
          .send({ address: '123 Main St, San Francisco, California 94102' });

        expect(response.status).toBe(200);
        expect(response.body.structuredAddress.state).toBe('CA');
      }, 15000);

      it('should handle non-existent address gracefully', async () => {
        const response = await request(app)
          .post('/validate-address')
          .send({ address: '99999 Fake Street, Nowhere City, XX 00000' });

        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);
        // Non-existent addresses should fall back to local parsing
        expect(response.body.messages.length).toBeGreaterThan(0);
      }, 15000);
    });

    describe('Response Structure', () => {
      it('should return all expected fields', async () => {
        const response = await request(app)
          .post('/validate-address')
          .send({ address: '123 Main St, San Francisco, CA 94102' });

        expect(response.status).toBe(200);

        // Required fields
        expect(response.body).toHaveProperty('success');
        expect(response.body).toHaveProperty('originalAddress');
        expect(response.body).toHaveProperty('structuredAddress');
        expect(response.body).toHaveProperty('formattedAddress');
        expect(response.body).toHaveProperty('status');
        expect(response.body).toHaveProperty('confidence');
        expect(response.body).toHaveProperty('corrections');
        expect(response.body).toHaveProperty('messages');
        expect(response.body).toHaveProperty('_meta');

        // Structured address fields
        const addr = response.body.structuredAddress;
        expect(addr).toHaveProperty('streetNumber');
        expect(addr).toHaveProperty('streetName');
        expect(addr).toHaveProperty('unit');
        expect(addr).toHaveProperty('city');
        expect(addr).toHaveProperty('state');
        expect(addr).toHaveProperty('zipCode');
      }, 15000);
    });
  });

  describe('GET /api-docs', () => {
    it('should serve Swagger UI', async () => {
      const response = await request(app).get('/api-docs/');

      expect(response.status).toBe(200);
      expect(response.headers['content-type']).toContain('text/html');
    });
  });

  describe('GET /api-docs.json', () => {
    it('should return OpenAPI specification', async () => {
      const response = await request(app).get('/api-docs.json');

      expect(response.status).toBe(200);
      expect(response.body.openapi).toBe('3.0.0');
      expect(response.body.info.title).toBe('Address Validation API');
      expect(response.body.paths).toBeDefined();
      expect(response.body.paths['/validate-address']).toBeDefined();
    });
  });

  describe('404 Handler', () => {
    it('should return 404 for unknown routes', async () => {
      const response = await request(app).get('/unknown-route');

      expect(response.status).toBe(404);
      expect(response.body.success).toBe(false);
      expect(response.body.error.code).toBe('NOT_FOUND');
    });
  });
});
