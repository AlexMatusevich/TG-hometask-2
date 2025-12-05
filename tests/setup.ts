// Jest setup file
// Set test environment
process.env.NODE_ENV = 'test';
// Set Redis URL for tests (will be mocked)
process.env.REDIS_URL = 'redis://localhost:6379';

// Extend timeout for integration tests that call external APIs
jest.setTimeout(30000);

// Mock Redis for all tests
const mockRedisCache = new Map<string, string>();

jest.mock('ioredis', () => {
  return jest.fn().mockImplementation(() => ({
    get: jest.fn((key: string) => Promise.resolve(mockRedisCache.get(key) || null)),
    setex: jest.fn((key: string, _ttl: number, value: string) => {
      mockRedisCache.set(key, value);
      return Promise.resolve('OK');
    }),
    del: jest.fn((key: string) => {
      const existed = mockRedisCache.has(key);
      mockRedisCache.delete(key);
      return Promise.resolve(existed ? 1 : 0);
    }),
    keys: jest.fn((pattern: string) => {
      const prefix = pattern.replace('*', '');
      const matchingKeys = Array.from(mockRedisCache.keys()).filter(k => k.startsWith(prefix));
      return Promise.resolve(matchingKeys);
    }),
    ping: jest.fn(() => Promise.resolve('PONG')),
    quit: jest.fn(() => Promise.resolve('OK')),
    on: jest.fn(),
    connect: jest.fn(() => Promise.resolve()),
  }));
});

// Clear Redis mock cache before each test
beforeEach(() => {
  mockRedisCache.clear();
});

// Suppress console logs during tests unless debugging
if (process.env.DEBUG !== 'true') {
  global.console = {
    ...console,
    log: jest.fn(),
    debug: jest.fn(),
    info: jest.fn(),
    // Keep error and warn for debugging failed tests
    error: console.error,
    warn: console.warn,
  };
}
