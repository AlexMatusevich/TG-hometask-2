/**
 * Response from US Census Bureau Geocoding API
 */
export interface CensusGeocodingResponse {
  result: {
    input: {
      address: {
        address: string;
      };
      benchmark: {
        benchmarkName: string;
        id: string;
      };
    };
    addressMatches: CensusAddressMatch[];
  };
}

export interface CensusAddressMatch {
  matchedAddress: string;
  coordinates: {
    x: number; // longitude
    y: number; // latitude
  };
  tigerLine: {
    tigerLineId: string;
    side: string;
  };
  addressComponents: {
    zip: string;
    streetName: string;
    preType: string;
    city: string;
    preDirection: string;
    suffixDirection: string;
    fromAddress: string;
    state: string;
    suffixType: string;
    toAddress: string;
    suffixQualifier: string;
    preQualifier: string;
  };
}

/**
 * Standardized response from geocoding service
 */
export interface GeocodingResult {
  found: boolean;
  matchedAddress: string | null;
  confidence: number;
  coordinates: {
    latitude: number;
    longitude: number;
  } | null;
  components: {
    streetNumber: string | null;
    streetName: string | null;
    city: string | null;
    state: string | null;
    zipCode: string | null;
  } | null;
  source: 'census' | 'fallback';
  error?: string;
}

/**
 * Census API address components
 */
export type CensusAddressComponents = CensusAddressMatch['addressComponents'];
