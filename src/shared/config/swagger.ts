import swaggerJsdoc from 'swagger-jsdoc';

const options: swaggerJsdoc.Options = {
  definition: {
    openapi: '3.0.0',
    info: {
      title: 'Address Validation API',
      version: '1.0.0',
      description: `
A backend API service for validating and standardizing US property addresses.

## Features
- **External API Integration**: Validates addresses against the USPS database via US Census Bureau Geocoding API
- **Caching**: In-memory caching to reduce external API calls for repeated addresses
- **Rate Limiting**: Multi-tier rate limiting (global, per-endpoint, burst protection)
- **Geocoordinates**: Returns latitude/longitude for verified addresses

## How It Works
1. Address is checked against the cache first
2. If not cached, it's validated against the US Census Bureau Geocoding API (USPS database)
3. Results are cached for 1 hour to reduce external API calls
4. Falls back to local parsing if external API is unavailable
      `,
      contact: {
        name: 'API Support',
      },
      license: {
        name: 'MIT',
        url: 'https://opensource.org/licenses/MIT',
      },
    },
    servers: [
      {
        url: 'http://localhost:3000',
        description: 'Development server',
      },
    ],
    tags: [
      {
        name: 'Address Validation',
        description: 'Endpoints for validating and standardizing US addresses',
      },
      {
        name: 'Health',
        description: 'Health check endpoint',
      },
    ],
    components: {
      schemas: {
        AddressValidationRequest: {
          type: 'object',
          required: ['address'],
          properties: {
            address: {
              type: 'string',
              description: 'Free-form US address text to validate',
              example: '1600 Pennsylvania Avenue NW, Washington, DC 20500',
              minLength: 5,
              maxLength: 500,
            },
          },
        },
        StructuredAddress: {
          type: 'object',
          properties: {
            streetNumber: {
              type: 'string',
              nullable: true,
              description: 'Street number',
              example: '1600',
            },
            streetName: {
              type: 'string',
              nullable: true,
              description: 'Street name with type',
              example: 'PENNSYLVANIA AVE NW',
            },
            unit: {
              type: 'string',
              nullable: true,
              description: 'Unit/apartment number if present',
              example: 'Apt 4B',
            },
            city: {
              type: 'string',
              nullable: true,
              description: 'City name',
              example: 'WASHINGTON',
            },
            state: {
              type: 'string',
              nullable: true,
              description: 'State abbreviation',
              example: 'DC',
            },
            zipCode: {
              type: 'string',
              nullable: true,
              description: 'ZIP code (5-digit or ZIP+4)',
              example: '20500',
            },
          },
        },
        CorrectionDetails: {
          type: 'object',
          properties: {
            original: {
              type: 'string',
              description: 'Original value before correction',
            },
            corrected: {
              type: 'string',
              description: 'Corrected value',
            },
            field: {
              type: 'string',
              description: 'Field that was corrected',
            },
            reason: {
              type: 'string',
              description: 'Reason for the correction',
            },
          },
        },
        Coordinates: {
          type: 'object',
          properties: {
            latitude: {
              type: 'number',
              description: 'Latitude coordinate',
              example: 38.89869893252,
            },
            longitude: {
              type: 'number',
              description: 'Longitude coordinate',
              example: -77.03518753691,
            },
          },
        },
        AddressValidationResponse: {
          type: 'object',
          properties: {
            success: {
              type: 'boolean',
              description: 'Whether the request was processed successfully',
              example: true,
            },
            originalAddress: {
              type: 'string',
              description: 'The input address as provided',
              example: '1600 Pennsylvania Avenue NW, Washington, DC 20500',
            },
            structuredAddress: {
              $ref: '#/components/schemas/StructuredAddress',
            },
            formattedAddress: {
              type: 'string',
              nullable: true,
              description: 'Standardized full address string',
              example: '1600 PENNSYLVANIA AVE NW, WASHINGTON, DC, 20500',
            },
            status: {
              type: 'string',
              enum: ['valid', 'corrected', 'unverifiable'],
              description: 'Validation status',
              example: 'valid',
            },
            confidence: {
              type: 'integer',
              minimum: 0,
              maximum: 100,
              description: 'Confidence score (0-100)',
              example: 95,
            },
            corrections: {
              type: 'array',
              items: {
                $ref: '#/components/schemas/CorrectionDetails',
              },
              description: 'List of corrections applied',
            },
            messages: {
              type: 'array',
              items: {
                type: 'string',
              },
              description: 'Informational messages or warnings',
              example: ['Address verified against USPS database via Census Geocoding API'],
            },
            _meta: {
              type: 'object',
              properties: {
                cached: {
                  type: 'boolean',
                  description: 'Whether the result was served from cache',
                  example: false,
                },
                externalApiUsed: {
                  type: 'boolean',
                  description: 'Whether external API was called',
                  example: true,
                },
                externalApiSource: {
                  type: 'string',
                  description: 'Source of external validation',
                  example: 'census',
                },
                coordinates: {
                  $ref: '#/components/schemas/Coordinates',
                },
              },
            },
          },
        },
        HealthResponse: {
          type: 'object',
          properties: {
            status: {
              type: 'string',
              example: 'healthy',
            },
            service: {
              type: 'string',
              example: 'address-validation-api',
            },
            timestamp: {
              type: 'string',
              format: 'date-time',
              example: '2024-01-15T10:30:00.000Z',
            },
          },
        },
        ErrorResponse: {
          type: 'object',
          properties: {
            success: {
              type: 'boolean',
              example: false,
            },
            error: {
              type: 'object',
              properties: {
                code: {
                  type: 'string',
                  example: 'VALIDATION_ERROR',
                },
                message: {
                  type: 'string',
                  example: 'Invalid request data',
                },
                details: {
                  type: 'array',
                  items: {
                    type: 'string',
                  },
                  example: ['address: Address cannot be empty'],
                },
              },
            },
          },
        },
        RateLimitError: {
          type: 'object',
          properties: {
            success: {
              type: 'boolean',
              example: false,
            },
            error: {
              type: 'object',
              properties: {
                code: {
                  type: 'string',
                  example: 'RATE_LIMIT_EXCEEDED',
                },
                message: {
                  type: 'string',
                  example: 'Too many requests. Please try again later.',
                },
                details: {
                  type: 'array',
                  items: {
                    type: 'string',
                  },
                  example: ['Rate limit: 30 requests per 60 seconds'],
                },
              },
            },
          },
        },
      },
    },
  },
  apis: ['./src/modules/**/*.routes.ts'],
};

export const swaggerSpec = swaggerJsdoc(options);
