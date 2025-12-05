import {
  StructuredAddress,
  ValidationStatus,
  AddressValidationResponse,
  CorrectionDetails,
  ValidationMetadata,
  AddressValidationResponseWithMeta,
} from './address.types';

export { ValidationMetadata, AddressValidationResponseWithMeta } from './address.types';
import {
  normalizeText,
  cleanAddress,
  extractZipCode,
  extractState,
  extractCity,
  extractUnit,
  extractStreetInfo,
  validateZipCode,
  formatAddress,
  fixCommonTypos,
  findClosestState,
} from '../../shared/utils';
import { getCacheService, CacheStats, ICache } from '../cache';
import { geocodingService, GeocodingResult, GeocodingService } from '../geocoding';
import { SCORING_CONFIG } from '../../shared/config';

/**
 * Internal validation result type
 */
interface ValidationResult {
  response: AddressValidationResponse;
  metadata: ValidationMetadata;
}

/**
 * Evaluation result from scoring
 */
interface EvaluationResult {
  status: ValidationStatus;
  confidence: number;
  messages: string[];
}

/**
 * Options for AddressValidationService
 */
export interface AddressValidationServiceOptions {
  cacheEnabled?: boolean;
  externalApiEnabled?: boolean;
  cache?: ICache;
  geocodingService?: GeocodingService;
}

/**
 * AddressValidationService handles parsing, validation, and standardization
 * of US property addresses.
 *
 * Features:
 * - Integration with US Census Bureau Geocoding API for real address verification
 * - Redis caching to reduce external API calls
 * - Fallback to local parsing when external API fails
 * - Typo correction and standardization
 * - Confidence scoring based on external API verification
 */
export class AddressValidationService {
  private readonly cacheEnabled: boolean;
  private readonly externalApiEnabled: boolean;
  private readonly cache: ICache;
  private readonly geocoding: GeocodingService;

  constructor(options?: AddressValidationServiceOptions) {
    this.cacheEnabled = options?.cacheEnabled ?? true;
    this.externalApiEnabled = options?.externalApiEnabled ?? true;
    this.cache = options?.cache ?? getCacheService();
    this.geocoding = options?.geocodingService ?? geocodingService;
  }

  /**
   * Validates and standardizes a free-form address string
   */
  public async validate(
    rawAddress: string,
    skipCache = false
  ): Promise<AddressValidationResponseWithMeta> {
    const originalAddress = rawAddress.trim();

    if (this.cacheEnabled && !skipCache) {
      const cached = await this.cache.get(originalAddress);
      if (cached) {
        return {
          ...cached,
          _meta: {
            cached: true,
            externalApiUsed: false,
          },
        };
      }
    }

    const result = await this.performValidation(originalAddress);

    if (this.cacheEnabled) {
      await this.cache.set(originalAddress, result.response);
    }

    return {
      ...result.response,
      _meta: result.metadata,
    };
  }

  public getCacheStats(): CacheStats {
    return this.cache.getStats();
  }

  public getExternalApiStats(): { requestCount: number } {
    return this.geocoding.getStats();
  }

  public async clearCache(): Promise<void> {
    await this.cache.clear();
  }

  private async performValidation(originalAddress: string): Promise<ValidationResult> {
    if (!originalAddress) {
      return this.createEmptyAddressResult(originalAddress);
    }

    const { normalizedAddress, corrections } = this.normalizeAndCorrect(originalAddress);
    const { externalResult, externalApiUsed, apiMessages } = await this.validateWithExternalApi(
      normalizedAddress
    );
    const { structuredAddress, formattedAddress, structureMessages, structureCorrections } =
      this.buildStructuredAddress(normalizedAddress, externalResult);

    const allCorrections = [...corrections, ...structureCorrections];
    const evaluation = this.evaluateAddress(structuredAddress, allCorrections, externalResult);
    const allMessages = [...apiMessages, ...structureMessages, ...evaluation.messages];

    return {
      response: {
        success: true,
        originalAddress,
        structuredAddress,
        formattedAddress,
        status: evaluation.status,
        confidence: evaluation.confidence,
        corrections: allCorrections,
        messages: allMessages,
      },
      metadata: {
        cached: false,
        externalApiUsed,
        externalApiSource: externalResult?.source,
        coordinates: externalResult?.coordinates ?? undefined,
      },
    };
  }

  private normalizeAndCorrect(address: string): {
    normalizedAddress: string;
    corrections: CorrectionDetails[];
  } {
    const corrections: CorrectionDetails[] = [];
    let workingAddress = normalizeText(address);
    workingAddress = cleanAddress(workingAddress);

    const typoResult = fixCommonTypos(workingAddress);
    workingAddress = typoResult.fixed;

    for (const correction of typoResult.corrections) {
      corrections.push({
        original: correction.original,
        corrected: correction.corrected,
        field: 'general',
        reason: correction.reason,
      });
    }

    return { normalizedAddress: workingAddress, corrections };
  }

  private async validateWithExternalApi(address: string): Promise<{
    externalResult: GeocodingResult | null;
    externalApiUsed: boolean;
    apiMessages: string[];
  }> {
    const messages: string[] = [];

    if (!this.externalApiEnabled) {
      return { externalResult: null, externalApiUsed: false, apiMessages: messages };
    }

    const result = await this.geocoding.validateAddress(address);

    if (result.error) {
      messages.push(`External validation warning: ${result.error}`);
    }

    return { externalResult: result, externalApiUsed: true, apiMessages: messages };
  }

  private buildStructuredAddress(
    address: string,
    externalResult: GeocodingResult | null
  ): {
    structuredAddress: StructuredAddress;
    formattedAddress: string | null;
    structureMessages: string[];
    structureCorrections: CorrectionDetails[];
  } {
    const messages: string[] = [];
    const corrections: CorrectionDetails[] = [];

    if (externalResult?.found && externalResult.components) {
      const extComponents = externalResult.components;
      const unitResult = extractUnit(address);

      const structuredAddress: StructuredAddress = {
        streetNumber: extComponents.streetNumber,
        streetName: extComponents.streetName,
        unit: unitResult.unit,
        city: extComponents.city,
        state: extComponents.state,
        zipCode: extComponents.zipCode,
      };

      if (
        externalResult.matchedAddress &&
        externalResult.matchedAddress.toLowerCase() !== address.toLowerCase()
      ) {
        corrections.push({
          original: address,
          corrected: externalResult.matchedAddress,
          field: 'address',
          reason: 'Standardized by USPS database',
        });
      }

      const formattedAddress = externalResult.matchedAddress || formatAddress(structuredAddress);
      messages.push('Address verified against USPS database via Census Geocoding API');

      return { structuredAddress, formattedAddress, structureMessages: messages, structureCorrections: corrections };
    }

    const structuredAddress = this.parseAddressLocally(address, corrections);
    const formattedAddress = formatAddress(structuredAddress);

    if (externalResult && !externalResult.found) {
      messages.push(
        'Address could not be verified in USPS database. Using local parsing as fallback.'
      );
    }

    return { structuredAddress, formattedAddress, structureMessages: messages, structureCorrections: corrections };
  }

  private parseAddressLocally(
    address: string,
    corrections: CorrectionDetails[]
  ): StructuredAddress {
    let remaining = address;

    const zipResult = extractZipCode(remaining);
    let zipCode: string | null = null;
    if (zipResult.zipCode) {
      const validation = validateZipCode(zipResult.zipCode);
      if (validation.valid) {
        zipCode = validation.standardized;
        if (zipResult.zipCode !== validation.standardized) {
          corrections.push({
            original: zipResult.zipCode,
            corrected: validation.standardized!,
            field: 'zipCode',
            reason: 'Standardized ZIP code format',
          });
        }
      }
      remaining = zipResult.remaining;
    }

    let state: string | null = null;
    const stateResult = extractState(remaining);
    if (stateResult.state) {
      state = stateResult.state;
      remaining = stateResult.remaining;
    } else {
      const words = remaining.split(/[\s,]+/);
      for (let i = words.length - 1; i >= 0; i--) {
        const potentialState = words[i];
        if (potentialState.length >= 2 && potentialState.length <= 15) {
          const closestState = findClosestState(potentialState, 2);
          if (closestState) {
            state = closestState;
            corrections.push({
              original: potentialState,
              corrected: closestState,
              field: 'state',
              reason: 'Corrected state spelling/format',
            });
            remaining = words.slice(0, i).join(' ');
            break;
          }
        }
      }
    }

    const cityResult = extractCity(remaining);
    const city = cityResult.city;
    remaining = cityResult.remaining;

    const unitResult = extractUnit(remaining);
    const unit = unitResult.unit;
    remaining = unitResult.remaining;

    const streetInfo = extractStreetInfo(remaining);

    return {
      streetNumber: streetInfo.streetNumber,
      streetName: streetInfo.streetName,
      unit,
      city,
      state,
      zipCode,
    };
  }

  private evaluateAddress(
    address: StructuredAddress,
    corrections: CorrectionDetails[],
    externalResult: GeocodingResult | null
  ): EvaluationResult {
    if (externalResult?.found) {
      return this.evaluateExternallyVerifiedAddress(corrections, externalResult);
    }
    return this.evaluateLocallyParsedAddress(address, corrections);
  }

  private evaluateExternallyVerifiedAddress(
    corrections: CorrectionDetails[],
    externalResult: GeocodingResult
  ): EvaluationResult {
    const messages: string[] = [];
    const { penalties, thresholds } = SCORING_CONFIG;

    let confidence = externalResult.confidence;
    const correctionPenalty = Math.min(
      corrections.length * penalties.externalApiCorrectionPenaltyPerItem,
      penalties.maxExternalApiCorrectionPenalty
    );
    confidence = Math.max(thresholds.minExternalApiConfidence, confidence - correctionPenalty);

    let status: ValidationStatus;
    if (corrections.length === 0 && confidence >= thresholds.valid) {
      status = ValidationStatus.VALID;
    } else {
      status = ValidationStatus.CORRECTED;
      if (corrections.length > 0) {
        messages.push(`Applied ${corrections.length} correction(s) to standardize the address`);
      }
    }

    return { status, confidence, messages };
  }

  private evaluateLocallyParsedAddress(
    address: StructuredAddress,
    corrections: CorrectionDetails[]
  ): EvaluationResult {
    const messages: string[] = [];
    const { components, penalties, thresholds, bonuses } = SCORING_CONFIG;

    let confidence = 0;

    if (address.streetNumber) confidence += components.streetNumber;
    else messages.push('Missing street number');

    if (address.streetName) confidence += components.streetName;
    else messages.push('Missing street name');

    if (address.city) confidence += components.city;
    else messages.push('Missing city');

    if (address.state) confidence += components.state;
    else messages.push('Missing or invalid state');

    if (address.zipCode) confidence += components.zipCode;
    else messages.push('Missing or invalid ZIP code');

    const correctionPenalty = Math.min(
      corrections.length * penalties.localCorrectionPenaltyPerItem,
      penalties.maxLocalCorrectionPenalty
    );
    confidence = Math.max(0, confidence - correctionPenalty);

    if (address.unit) {
      confidence = Math.min(100, confidence + bonuses.unitPresent);
    }

    let status: ValidationStatus;

    if (confidence >= 80 && corrections.length === 0) {
      status = ValidationStatus.CORRECTED;
      messages.push('Address format appears correct but could not be verified externally');
    } else if (confidence >= thresholds.corrected) {
      status = ValidationStatus.CORRECTED;
      if (corrections.length > 0) {
        messages.push(`Applied ${corrections.length} correction(s) to standardize the address`);
      }
    } else {
      status = ValidationStatus.UNVERIFIABLE;
      messages.push('Address could not be verified. Please check for completeness.');
    }

    return { status, confidence, messages };
  }

  private createEmptyAddressResult(originalAddress: string): ValidationResult {
    return {
      response: {
        success: true,
        originalAddress,
        structuredAddress: {
          streetNumber: null,
          streetName: null,
          unit: null,
          city: null,
          state: null,
          zipCode: null,
        },
        formattedAddress: null,
        status: ValidationStatus.UNVERIFIABLE,
        confidence: 0,
        corrections: [],
        messages: ['Address cannot be empty'],
      },
      metadata: {
        cached: false,
        externalApiUsed: false,
      },
    };
  }
}

export const addressValidationService = new AddressValidationService();
