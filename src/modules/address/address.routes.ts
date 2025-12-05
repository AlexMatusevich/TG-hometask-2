import { Router } from 'express';
import { addressController } from './address.controller';
import { validateRequest } from '../../shared/middleware';
import { addressValidationSchema } from './address.schema';
import { validationRateLimiter, burstRateLimiter } from '../../shared/middleware';

const router = Router();

/**
 * @swagger
 * /validate-address:
 *   post:
 *     summary: Validate and standardize a US property address
 *     description: |
 *       Validates a free-form address against the USPS database via the US Census Bureau Geocoding API.
 *
 *       **Flow:**
 *       1. Check cache for existing result (avoids external API call)
 *       2. If not cached, call US Census Bureau Geocoding API
 *       3. Apply standardization and typo correction
 *       4. Cache the result for future requests
 *
 *       **Rate Limits:**
 *       - 30 requests per minute per IP
 *       - 10 requests per 10 seconds (burst protection)
 *     tags: [Address Validation]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/AddressValidationRequest'
 *           examples:
 *             valid_address:
 *               summary: Valid US address
 *               value:
 *                 address: "1600 Pennsylvania Avenue NW, Washington, DC 20500"
 *             address_with_typos:
 *               summary: Address with typos
 *               value:
 *                 address: "123 Main Steet, Los Angelas, CA 90001"
 *             address_with_unit:
 *               summary: Address with unit number
 *               value:
 *                 address: "350 5th Ave Suite 4000 New York NY 10118"
 *     responses:
 *       200:
 *         description: Address validation result
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/AddressValidationResponse'
 *             examples:
 *               verified_address:
 *                 summary: Address verified by USPS
 *                 value:
 *                   success: true
 *                   originalAddress: "1600 Pennsylvania Avenue NW, Washington, DC 20500"
 *                   structuredAddress:
 *                     streetNumber: "1600"
 *                     streetName: "PENNSYLVANIA AVE NW"
 *                     unit: null
 *                     city: "WASHINGTON"
 *                     state: "DC"
 *                     zipCode: "20500"
 *                   formattedAddress: "1600 PENNSYLVANIA AVE NW, WASHINGTON, DC, 20500"
 *                   status: "valid"
 *                   confidence: 95
 *                   corrections: []
 *                   messages:
 *                     - "Address verified against USPS database via Census Geocoding API"
 *                   _meta:
 *                     cached: false
 *                     externalApiUsed: true
 *                     externalApiSource: "census"
 *                     coordinates:
 *                       latitude: 38.89869893252
 *                       longitude: -77.03518753691
 *               cached_response:
 *                 summary: Response served from cache
 *                 value:
 *                   success: true
 *                   originalAddress: "1600 Pennsylvania Avenue NW, Washington, DC 20500"
 *                   structuredAddress:
 *                     streetNumber: "1600"
 *                     streetName: "PENNSYLVANIA AVE NW"
 *                     unit: null
 *                     city: "WASHINGTON"
 *                     state: "DC"
 *                     zipCode: "20500"
 *                   formattedAddress: "1600 PENNSYLVANIA AVE NW, WASHINGTON, DC, 20500"
 *                   status: "valid"
 *                   confidence: 95
 *                   corrections: []
 *                   messages:
 *                     - "Address verified against USPS database via Census Geocoding API"
 *                   _meta:
 *                     cached: true
 *                     externalApiUsed: false
 *       400:
 *         description: Invalid request data
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *             example:
 *               success: false
 *               error:
 *                 code: "VALIDATION_ERROR"
 *                 message: "Invalid request data"
 *                 details:
 *                   - "address: Address cannot be empty"
 *       429:
 *         description: Rate limit exceeded
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/RateLimitError'
 *       500:
 *         description: Internal server error
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.post(
  '/validate-address',
  validationRateLimiter,
  burstRateLimiter,
  validateRequest(addressValidationSchema),
  addressController.validateAddress.bind(addressController)
);

export default router;
