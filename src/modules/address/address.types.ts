/**
 * Address module types
 * All address-related type definitions
 */

/**
 * Represents the validation status of an address
 */
export enum ValidationStatus {
  /** Address is valid and matches a known format */
  VALID = 'valid',
  /** Address was corrected (typos fixed, standardized) */
  CORRECTED = 'corrected',
  /** Address could not be verified */
  UNVERIFIABLE = 'unverifiable',
}

/**
 * Represents a structured US address
 */
export interface StructuredAddress {
  /** Street number (e.g., "123") */
  streetNumber: string | null;
  /** Street name (e.g., "Main Street") */
  streetName: string | null;
  /** Unit/Apartment number if present (e.g., "Apt 4B") */
  unit: string | null;
  /** City name */
  city: string | null;
  /** State abbreviation (e.g., "CA", "NY") */
  state: string | null;
  /** ZIP code (5-digit or ZIP+4 format) */
  zipCode: string | null;
}

/**
 * Details about corrections made to the address
 */
export interface CorrectionDetails {
  /** Original value before correction */
  original: string;
  /** Corrected value */
  corrected: string;
  /** Field that was corrected */
  field: string;
  /** Description of the correction */
  reason: string;
}

/**
 * Request body for address validation endpoint
 */
export interface AddressValidationRequest {
  /** Free-form address text to validate */
  address: string;
}

/**
 * Response from address validation endpoint
 */
export interface AddressValidationResponse {
  /** Whether the request was successful */
  success: boolean;
  /** Original input address */
  originalAddress: string;
  /** Parsed and structured address */
  structuredAddress: StructuredAddress;
  /** Formatted standardized address string */
  formattedAddress: string | null;
  /** Validation status */
  status: ValidationStatus;
  /** Confidence score (0-100) */
  confidence: number;
  /** List of corrections made */
  corrections: CorrectionDetails[];
  /** Additional messages or warnings */
  messages: string[];
}

/**
 * Error response format
 */
export interface ErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
    details?: string[];
  };
}

/**
 * Metadata about the validation process
 */
export interface ValidationMetadata {
  cached: boolean;
  externalApiUsed: boolean;
  externalApiSource?: 'census' | 'fallback';
  coordinates?: {
    latitude: number;
    longitude: number;
  };
}

/**
 * Extended response that includes cache and API metadata
 */
export interface AddressValidationResponseWithMeta extends AddressValidationResponse {
  _meta?: ValidationMetadata;
}

/**
 * US State mapping (abbreviation to full name)
 */
export const US_STATES: Record<string, string> = {
  AL: 'Alabama',
  AK: 'Alaska',
  AZ: 'Arizona',
  AR: 'Arkansas',
  CA: 'California',
  CO: 'Colorado',
  CT: 'Connecticut',
  DE: 'Delaware',
  FL: 'Florida',
  GA: 'Georgia',
  HI: 'Hawaii',
  ID: 'Idaho',
  IL: 'Illinois',
  IN: 'Indiana',
  IA: 'Iowa',
  KS: 'Kansas',
  KY: 'Kentucky',
  LA: 'Louisiana',
  ME: 'Maine',
  MD: 'Maryland',
  MA: 'Massachusetts',
  MI: 'Michigan',
  MN: 'Minnesota',
  MS: 'Mississippi',
  MO: 'Missouri',
  MT: 'Montana',
  NE: 'Nebraska',
  NV: 'Nevada',
  NH: 'New Hampshire',
  NJ: 'New Jersey',
  NM: 'New Mexico',
  NY: 'New York',
  NC: 'North Carolina',
  ND: 'North Dakota',
  OH: 'Ohio',
  OK: 'Oklahoma',
  OR: 'Oregon',
  PA: 'Pennsylvania',
  RI: 'Rhode Island',
  SC: 'South Carolina',
  SD: 'South Dakota',
  TN: 'Tennessee',
  TX: 'Texas',
  UT: 'Utah',
  VT: 'Vermont',
  VA: 'Virginia',
  WA: 'Washington',
  WV: 'West Virginia',
  WI: 'Wisconsin',
  WY: 'Wyoming',
  DC: 'District of Columbia',
};

/**
 * Reverse mapping: full state name to abbreviation
 */
export const STATE_ABBREVIATIONS: Record<string, string> = Object.entries(
  US_STATES
).reduce(
  (acc, [abbr, name]) => {
    acc[name.toLowerCase()] = abbr;
    return acc;
  },
  {} as Record<string, string>
);

/**
 * Common street type abbreviations and their standard forms
 */
export const STREET_TYPES: Record<string, string> = {
  st: 'St',
  str: 'St',
  street: 'St',
  ave: 'Ave',
  avenue: 'Ave',
  av: 'Ave',
  blvd: 'Blvd',
  boulevard: 'Blvd',
  rd: 'Rd',
  road: 'Rd',
  dr: 'Dr',
  drive: 'Dr',
  ln: 'Ln',
  lane: 'Ln',
  ct: 'Ct',
  court: 'Ct',
  pl: 'Pl',
  place: 'Pl',
  cir: 'Cir',
  circle: 'Cir',
  way: 'Way',
  pkwy: 'Pkwy',
  parkway: 'Pkwy',
  hwy: 'Hwy',
  highway: 'Hwy',
  trl: 'Trl',
  trail: 'Trl',
  ter: 'Ter',
  terrace: 'Ter',
  sq: 'Sq',
  square: 'Sq',
};

/**
 * Directional abbreviations
 */
export const DIRECTIONALS: Record<string, string> = {
  n: 'N',
  north: 'N',
  s: 'S',
  south: 'S',
  e: 'E',
  east: 'E',
  w: 'W',
  west: 'W',
  ne: 'NE',
  northeast: 'NE',
  nw: 'NW',
  northwest: 'NW',
  se: 'SE',
  southeast: 'SE',
  sw: 'SW',
  southwest: 'SW',
};

/**
 * Unit type abbreviations
 */
export const UNIT_TYPES: Record<string, string> = {
  apt: 'Apt',
  apartment: 'Apt',
  suite: 'Ste',
  ste: 'Ste',
  unit: 'Unit',
  '#': '#',
  no: '#',
  number: '#',
  floor: 'Fl',
  fl: 'Fl',
  room: 'Rm',
  rm: 'Rm',
  building: 'Bldg',
  bldg: 'Bldg',
};
