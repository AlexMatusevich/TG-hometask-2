# CLAUDE.md

This file provides guidance for Claude Code when working on this project.

## Project Overview

Address Validation API - A Node.js/TypeScript REST API for validating and standardizing US property addresses using the US Census Bureau Geocoding API with Redis caching.

## Tech Stack

- **Runtime:** Node.js with TypeScript
- **Framework:** Express.js
- **Validation:** Zod schemas
- **Caching:** Redis (ioredis)
- **External API:** US Census Bureau Geocoding API
- **Testing:** Jest with supertest
- **Documentation:** Swagger/OpenAPI

## Project Structure

```
src/
├── modules/           # Feature modules
│   ├── address/       # Address validation (controller, service, routes, types)
│   ├── cache/         # Redis caching layer
│   ├── geocoding/     # Census API integration with circuit breaker
│   └── health/        # Health check endpoint
├── shared/            # Shared utilities
│   ├── config/        # Environment, scoring, swagger config
│   ├── middleware/    # Error handling, rate limiting, validation
│   └── utils/         # Logger, address parser utilities
├── app.ts             # Express app configuration
└── index.ts           # Application entry point
```

## Commands

```bash
npm install          # Install dependencies
npm run dev          # Start development server with hot reload
npm run build        # Compile TypeScript to JavaScript
npm start            # Run production build
npm test             # Run all tests
npm run test:watch   # Run tests in watch mode
npm run lint         # Run ESLint
npm run lint:fix     # Fix ESLint issues
```

## Environment Variables

Copy `.env.example` to `.env` and configure:
- `PORT` - Server port (default: 3000)
- `REDIS_URL` - Redis connection string
- `CENSUS_API_URL` - Census Bureau API endpoint
- Rate limiting settings (see .env.example)

## Code Conventions

- Use TypeScript strict mode
- Export singleton instances for services (e.g., `export const addressValidationService = new AddressValidationService()`)
- Use Zod for request validation
- Keep JSDoc comments for public APIs, avoid unnecessary inline comments
- Follow modular architecture - each feature in its own module folder
- Use dependency injection for testability (services accept optional dependencies)

## Testing

- Unit tests are co-located with source files (`*.test.ts`)
- Integration tests are in `tests/integration/`
- Mock external dependencies (Redis, Census API) in tests
- Run `npm test` before committing

## API Endpoints

- `POST /api/v1/validate-address` - Validate an address (versioned)
- `POST /validate-address` - Validate an address (legacy)
- `GET /health` - Health check
- `GET /api-docs` - Swagger documentation
