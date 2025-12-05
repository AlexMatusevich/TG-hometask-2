/**
 * Configuration for address validation scoring.
 * Extracted to allow easy adjustments without modifying service logic.
 */
export const SCORING_CONFIG = {
  /**
   * Points awarded for each address component present
   */
  components: {
    streetNumber: 15,
    streetName: 25,
    city: 20,
    state: 20,
    zipCode: 20,
  },

  /**
   * Penalties applied for corrections
   */
  penalties: {
    /** Penalty per correction when external API verifies address */
    externalApiCorrectionPenaltyPerItem: 3,
    maxExternalApiCorrectionPenalty: 10,

    /** Penalty per correction for local parsing */
    localCorrectionPenaltyPerItem: 5,
    maxLocalCorrectionPenalty: 15,
  },

  /**
   * Confidence thresholds for validation status
   */
  thresholds: {
    /** Minimum confidence for VALID status (external API verified) */
    valid: 90,
    /** Minimum confidence for CORRECTED status */
    corrected: 50,
    /** Minimum confidence for external API verified addresses */
    minExternalApiConfidence: 70,
  },

  /**
   * Bonus points for optional components
   */
  bonuses: {
    /** Bonus for having a unit/apartment number */
    unitPresent: 5,
  },
} as const;

/**
 * Type for the scoring configuration
 */
export type ScoringConfig = typeof SCORING_CONFIG;
