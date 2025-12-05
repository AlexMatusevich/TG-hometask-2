# Address Validation API

A backend API service for validating and standardizing US property addresses. The API accepts free-form address text, verifies it against the **US Census Bureau Geocoding API** (which uses the USPS database), and returns a structured, validated version including street number, street name, city, state, and ZIP code.

## Thought Process Summary

When approaching this task, my key considerations were:

1. **Real Address Verification**: Instead of just parsing addresses locally, I integrated with the US Census Bureau Geocoding API to actually verify addresses exist in the USPS database. This provides real-world validation rather than just format checking.

2. **Protecting External Resources**: Since we're calling an external API, I implemented:
   - **Caching** (checked BEFORE external calls) to avoid redundant requests
   - **Multi-tier rate limiting** to prevent abuse of both our API and the external service

3. **Graceful Degradation**: If the external API is unavailable or doesn't recognize an address, the service falls back to local parsing rather than failing completely.

4. **Developer Experience**: Added Swagger documentation, comprehensive error messages, and metadata in responses (cache status, coordinates) to make the API easy to use and debug.

5. **Code Quality**: TypeScript for type safety, layered architecture (controllers → services → external APIs), and comprehensive test coverage (113 tests).

## Quick Start

```bash
npm install && npm run dev
# API: http://localhost:3000
# Docs: http://localhost:3000/api-docs
```

## Table of Contents

- [Features](#features)
- [Architecture](#architecture)
- [Getting Started](#getting-started)
- [API Documentation](#api-documentation)
- [Design Decisions](#design-decisions)
- [Trade-offs](#trade-offs)
- [AI Tools Used](#ai-tools-used)

## Features

- **External API Integration**: Validates addresses against the USPS database via US Census Bureau Geocoding API
- **Address Parsing**: Extracts address components from free-form text
- **Validation**: Returns `valid`, `corrected`, or `unverifiable` status with confidence scoring
- **Standardization**: Normalizes street types, directionals, and state abbreviations
- **Typo Correction**: Fixes common spelling mistakes before validation
- **Rate Limiting**: Multi-tier rate limiting (global, per-endpoint, burst protection)
- **Caching**: In-memory caching to reduce external API calls for repeated addresses
- **Geocoordinates**: Returns latitude/longitude for verified addresses
- **Graceful Fallback**: Falls back to local parsing when external API is unavailable
- **Swagger Documentation**: Interactive API documentation with try-it-out functionality

## Architecture

```
src/
├── index.ts                      # Application entry point
├── app.ts                        # Express app configuration
├── config/
│   ├── env.ts                    # Environment configuration & validation
│   └── swagger.ts                # Swagger/OpenAPI configuration
├── types/
│   └── address.types.ts          # TypeScript interfaces and constants
├── routes/
│   ├── address.routes.ts         # Address validation routes
│   └── health.routes.ts          # Health check endpoint
├── controllers/
│   └── address.controller.ts     # Request handlers
├── services/
│   ├── address.service.ts        # Core validation orchestration
│   ├── geocoding.service.ts      # External API integration (Census Bureau)
│   └── cache.service.ts          # In-memory caching service
├── middleware/
│   ├── validation.ts             # Input validation & error handling
│   └── rateLimiter.ts            # Rate limiting middleware
└── utils/
    └── parser.ts                 # Address parsing utilities (fallback)
```

### Request Flow

```
HTTP Request
    ↓
Rate Limiting (Global → Validation → Burst)
    ↓
Input Validation
    ↓
AddressController.validateAddress()
    ↓
AddressValidationService.validate()
    ├─→ CacheService.get() → Return if cached (avoids external API call)
    └─→ GeocodingService.validateAddress() → US Census Bureau API
        ├─→ Address found → Use verified components
        └─→ Address not found → Fallback to local parsing
    ↓
CacheService.set() → Store result
    ↓
Return Response
```

### Component Responsibilities

| Component | Responsibility |
|-----------|----------------|
| **GeocodingService** | Communicates with US Census Bureau Geocoding API to verify addresses |
| **CacheService** | Caches validation results to reduce external API calls |
| **AddressValidationService** | Orchestrates validation flow, integrates caching and external API |
| **Rate Limiters** | Protects API and external service from abuse |
| **Parser Utils** | Local parsing fallback when external API fails |

## Getting Started

### Prerequisites

- Node.js 18+
- npm or yarn

### Installation

```bash
# Clone the repository
git clone <repository-url>
cd address-validation-api

# Install dependencies
npm install

# Start development server
npm run dev
```

The server will start at `http://localhost:3000`.

### Interactive API Documentation

Once the server is running, visit **http://localhost:3000/api-docs** for interactive Swagger documentation where you can:
- View all API endpoints and their schemas
- Try out API requests directly in the browser
- See example requests and responses

### Available Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Start development server with hot reload |
| `npm run build` | Compile TypeScript to JavaScript |
| `npm start` | Run compiled production build |
| `npm test` | Run all tests |
| `npm run test:watch` | Run tests in watch mode |
| `npm run test:coverage` | Run tests with coverage report |
| `npm run test:unit` | Run only unit tests |
| `npm run test:integration` | Run only integration tests |

## API Documentation

### POST /validate-address

Validates and standardizes a US property address by verifying it against the USPS database.

**Request Body:**

```json
{
  "address": "1600 Pennsylvania Avenue NW, Washington, DC 20500"
}
```

**Response (200 OK) - Verified Address:**

```json
{
  "success": true,
  "originalAddress": "1600 Pennsylvania Avenue NW, Washington, DC 20500",
  "structuredAddress": {
    "streetNumber": "1600",
    "streetName": "PENNSYLVANIA AVE NW",
    "unit": null,
    "city": "WASHINGTON",
    "state": "DC",
    "zipCode": "20500"
  },
  "formattedAddress": "1600 PENNSYLVANIA AVE NW, WASHINGTON, DC, 20500",
  "status": "valid",
  "confidence": 95,
  "corrections": [],
  "messages": [
    "Address verified against USPS database via Census Geocoding API"
  ],
  "_meta": {
    "cached": false,
    "externalApiUsed": true,
    "externalApiSource": "census",
    "coordinates": {
      "latitude": 38.897676,
      "longitude": -77.036529
    }
  }
}
```

**Response Fields:**

| Field | Type | Description |
|-------|------|-------------|
| `success` | boolean | Whether the request was processed successfully |
| `originalAddress` | string | The input address as provided |
| `structuredAddress` | object | Parsed address components |
| `formattedAddress` | string | Standardized full address |
| `status` | enum | `valid`, `corrected`, or `unverifiable` |
| `confidence` | number | Score from 0-100 indicating validation confidence |
| `corrections` | array | List of corrections applied |
| `messages` | array | Warnings or informational messages |
| `_meta.cached` | boolean | Whether result was served from cache |
| `_meta.externalApiUsed` | boolean | Whether external API was called |
| `_meta.coordinates` | object | Latitude/longitude (if address verified) |

**Status Values:**

| Status | Description |
|--------|-------------|
| `valid` | Address verified in USPS database with high confidence |
| `corrected` | Address was standardized or verified with corrections |
| `unverifiable` | Address could not be verified (may not exist or is incomplete) |

### GET /health

Health check endpoint.

**Response (200 OK):**

```json
{
  "status": "healthy",
  "service": "address-validation-api",
  "timestamp": "2024-01-15T10:30:00.000Z"
}
```

### Error Responses

**429 Too Many Requests - Rate Limit Exceeded:**

```json
{
  "success": false,
  "error": {
    "code": "RATE_LIMIT_EXCEEDED",
    "message": "Too many requests. Please try again later.",
    "details": ["Rate limit: 100 requests per 60 seconds"]
  }
}
```

**400 Bad Request - Validation Error:**

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Invalid request data",
    "details": ["address: Address cannot be empty"]
  }
}
```

## Design Decisions

### 1. External API Integration (US Census Bureau Geocoding API)

I chose the US Census Bureau Geocoding API for address verification because:

- **Free & No API Key Required**: Works out of the box without configuration
- **USPS Database**: Uses the official USPS address database for verification
- **Geocoordinates**: Returns latitude/longitude for matched addresses
- **Standardization**: Returns USPS-standardized address format

**Trade-off**: The Census API may be slower than paid services and doesn't provide deliverability status.

### 2. Caching Strategy (Reduces External API Calls)

In-memory caching using `node-cache` is implemented **before** the external API call:

```
Request → Check Cache → [Hit: Return cached]
                      → [Miss: Call External API → Cache Result → Return]
```

**Benefits:**
- Prevents redundant external API calls for repeated addresses
- Reduces latency from ~500ms to <1ms for cache hits
- Protects external API from excessive requests

**Configuration:**
- TTL: 1 hour (addresses don't change frequently)
- Max Keys: 10,000 (prevents memory bloat)
- Key Normalization: Lowercased, whitespace-normalized for better hit rates

### 3. Multi-Tier Rate Limiting

Rate limiting protects both our API and the external Census API:

| Tier | Scope | Default Limit | Purpose |
|------|-------|---------------|---------|
| Global | All endpoints | 100 req/min | Overall API protection |
| Validation | POST /validate-address | 30 req/min | Protect CPU-intensive endpoint & external API |
| Burst | POST /validate-address | 10 req/10s | Prevent rapid-fire attacks |

### 4. Graceful Fallback

When the external API fails or doesn't find an address:
1. Log the warning
2. Fall back to local parsing
3. Return structured result with lower confidence
4. Include message explaining the fallback

This ensures the API always returns useful data even when external services are unavailable.

### 5. Confidence Scoring

- **External API verified (70-100)**: High confidence, address exists in USPS database
- **Local parsing only (0-85)**: Lower confidence, format may be correct but unverified
- Status can never be `valid` without external API verification

## Trade-offs

### External API Dependency vs Accuracy

| Approach | Pros | Cons |
|----------|------|------|
| **Current (External API)** | Verifies address actually exists | Adds latency, external dependency |
| **Local-only parsing** | Fast, no dependencies | Can't verify address existence |

**Mitigation**: Caching reduces external API calls; fallback ensures service continuity.

### In-Memory vs Distributed Caching

| Approach | Pros | Cons |
|----------|------|------|
| **Current (In-memory)** | Simple, fast, no infrastructure | Not shared across instances |
| **Redis** | Shared cache, persistence | Additional infrastructure |

**Future Enhancement**: Add Redis support for multi-instance deployments.

### US-Only Support

- **Current approach**: Optimized for US addresses only
- **Trade-off**: International addresses will be marked as unverifiable
- **Mitigation**: Clear documentation; can be extended for international support

## AI Tools Used

This project was developed with assistance from **Claude (Anthropic)** through **Claude Code CLI**. The AI was instrumental in accelerating development while I maintained oversight on architecture decisions.

### How AI Was Used

| Task | AI Contribution | My Contribution |
|------|-----------------|-----------------|
| **Architecture** | Suggested layered structure, caching strategy | Decided on Census API over alternatives, approved design |
| **External API Selection** | Researched free geocoding options | Chose Census Bureau API for USPS data access |
| **Code Generation** | Generated boilerplate, service classes | Reviewed, tested, and refined the code |
| **Test Writing** | Generated test cases and structure | Verified tests cover edge cases |
| **Documentation** | Generated README sections | Edited for clarity and accuracy |

### AI Prompts Used

**Initial prompt:**
> "You are a senior backend engineer. Design and implement a production-ready REST API for validating and standardizing US property addresses.
>
> Requirements:
> - Single endpoint: POST /validate-address accepting free-form address text
> - Return structured response with: street number, street name, city, state, ZIP code
> - Handle edge cases gracefully: partial addresses, typos, abbreviations
> - Return validation status: valid, corrected, or unverifiable
> - US addresses only"

**Enhancement prompt (after initial review feedback):**
> "Integrate with a third-party public API to verify that addresses actually exist in the USPS database. Implement caching before external API calls to reduce redundant requests, and add multi-tier rate limiting to protect both our API and the external service from abuse."

**Testing prompt:**
> "Add comprehensive test coverage including unit tests for all services (cache, geocoding, address validation) and integration tests for API endpoints. Use Jest with mocking for external dependencies. Co-locate unit tests with source files for better maintainability."

**Documentation prompt:**
> "Add interactive API documentation using Swagger/OpenAPI. Include request/response schemas, example payloads, and error responses. Make it accessible at /api-docs endpoint."

## Testing Examples

```bash
# Valid address (will be verified by external API)
curl -X POST http://localhost:3000/validate-address \
  -H "Content-Type: application/json" \
  -d '{"address": "1600 Pennsylvania Avenue NW, Washington, DC 20500"}'

# Address with typos (will be corrected and verified)
curl -X POST http://localhost:3000/validate-address \
  -H "Content-Type: application/json" \
  -d '{"address": "123 Main Steet, Los Angelas, CA 90001"}'

# Partial address (may fall back to local parsing)
curl -X POST http://localhost:3000/validate-address \
  -H "Content-Type: application/json" \
  -d '{"address": "somewhere in california"}'

# Second request for same address (should be cached)
curl -X POST http://localhost:3000/validate-address \
  -H "Content-Type: application/json" \
  -d '{"address": "1600 Pennsylvania Avenue NW, Washington, DC 20500"}'
# Note: _meta.cached should be true, externalApiUsed should be false
```

## Configuration

### Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | 3000 | Server port |
| `NODE_ENV` | development | Environment mode |
| `CORS_ORIGIN` | * | Allowed CORS origins |
| `RATE_LIMIT_WINDOW_MS` | 60000 | Global rate limit window (ms) |
| `RATE_LIMIT_MAX` | 100 | Global max requests per window |
| `VALIDATION_RATE_LIMIT_WINDOW_MS` | 60000 | Validation endpoint window (ms) |
| `VALIDATION_RATE_LIMIT_MAX` | 30 | Validation max requests per window |
| `BURST_RATE_LIMIT_WINDOW_MS` | 10000 | Burst protection window (ms) |
| `BURST_RATE_LIMIT_MAX` | 10 | Burst max requests per window |
| `CACHE_TTL_SECONDS` | 3600 | Cache time-to-live (seconds) |
| `CACHE_MAX_KEYS` | 10000 | Maximum cached addresses |

## External API Information

### US Census Bureau Geocoding API

- **Documentation**: https://geocoding.geo.census.gov/geocoder/Geocoding_Services_API.html
- **No API Key Required**: Free to use
- **Data Source**: USPS address database
- **Rate Limits**: No documented rate limits, but we implement our own to be respectful

## Testing

The project includes comprehensive tests using Jest and Supertest:

```bash
# Run all tests
npm test

# Run tests with coverage
npm run test:coverage

# Run only unit tests
npm run test:unit

# Run only integration tests
npm run test:integration
```

### Test Structure

```
src/
├── services/
│   ├── address.service.test.ts   # Address validation service tests
│   ├── cache.service.test.ts     # Cache service tests
│   └── geocoding.service.test.ts # External API service tests
└── utils/
    └── parser.test.ts            # Address parsing utility tests

tests/
├── setup.ts                      # Jest setup and configuration
└── integration/
    └── api.test.ts               # API endpoint integration tests
```

### Test Coverage (113 tests)

- **Unit Tests**: Co-located with source files for better maintainability
  - Parser utilities (54 tests)
  - Cache service (15 tests)
  - Geocoding service (8 tests)
  - Address validation service (17 tests)
- **Integration Tests**: Full API endpoint testing (19 tests)

## License

MIT
