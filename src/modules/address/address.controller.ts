import { Request, Response } from 'express';
import { addressValidationService } from './address.service';
import { AddressValidationRequest, ErrorResponse } from './address.types';
import { logger } from '../../shared/utils';

/**
 * Controller for address validation endpoints
 */
export class AddressController {
  /**
   * POST /validate-address
   * Validates and standardizes a property address
   */
  public async validateAddress(req: Request, res: Response): Promise<void> {
    try {
      const { address } = req.body as AddressValidationRequest;
      const result = await addressValidationService.validate(address);
      res.status(200).json(result);
    } catch (error) {
      logger.error('Error validating address', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
      });

      const errorResponse: ErrorResponse = {
        success: false,
        error: {
          code: 'VALIDATION_FAILED',
          message: 'Failed to validate address',
          details:
            error instanceof Error ? [error.message] : ['Unknown error occurred'],
        },
      };

      res.status(500).json(errorResponse);
    }
  }
}

export const addressController = new AddressController();
