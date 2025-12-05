import { z } from 'zod';

/**
 * Schema for address validation request
 */
export const addressValidationSchema = z.object({
  address: z
    .string({ error: 'Address field is required and must be a string' })
    .trim()
    .min(5, 'Address must be at least 5 characters')
    .max(500, 'Address must not exceed 500 characters'),
});

/**
 * Inferred type for address validation request
 */
export type AddressValidationInput = z.infer<typeof addressValidationSchema>;

/**
 * Schema for batch address validation (future use)
 */
export const batchAddressValidationSchema = z.object({
  addresses: z
    .array(addressValidationSchema.shape.address)
    .min(1, 'At least one address is required')
    .max(100, 'Maximum 100 addresses per batch'),
});

export type BatchAddressValidationInput = z.infer<typeof batchAddressValidationSchema>;
