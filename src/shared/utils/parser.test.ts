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
  standardizeStreetType,
  standardizeDirectional,
  standardizeUnitType,
  standardizeState,
  findClosestState,
  levenshteinDistance,
} from './parser';
import { StructuredAddress } from '../../modules/address/address.types';

describe('Parser Utilities', () => {
  describe('normalizeText', () => {
    it('should trim whitespace', () => {
      expect(normalizeText('  hello  ')).toBe('hello');
    });

    it('should collapse multiple spaces', () => {
      expect(normalizeText('hello   world')).toBe('hello world');
    });

    it('should handle tabs and newlines', () => {
      expect(normalizeText('hello\t\nworld')).toBe('hello world');
    });
  });

  describe('cleanAddress', () => {
    it('should remove special characters except address-related ones', () => {
      expect(cleanAddress('123 Main St! @#$%')).toBe('123 Main St #');
    });

    it('should keep commas, hyphens, and hash symbols', () => {
      expect(cleanAddress('123 Main St, Apt #4-B')).toBe('123 Main St, Apt #4-B');
    });

    it('should keep periods for abbreviations', () => {
      expect(cleanAddress('123 N. Main St.')).toBe('123 N. Main St.');
    });
  });

  describe('extractZipCode', () => {
    it('should extract 5-digit ZIP code', () => {
      const result = extractZipCode('123 Main St, City, CA 94102');
      expect(result.zipCode).toBe('94102');
      expect(result.remaining).toBe('123 Main St, City, CA');
    });

    it('should extract ZIP+4 code', () => {
      const result = extractZipCode('123 Main St 94102-1234');
      expect(result.zipCode).toBe('94102-1234');
    });

    it('should return null for addresses without ZIP', () => {
      const result = extractZipCode('123 Main St, City, CA');
      expect(result.zipCode).toBeNull();
    });

    it('should handle ZIP at the end of string', () => {
      const result = extractZipCode('94102');
      expect(result.zipCode).toBe('94102');
    });
  });

  describe('extractState', () => {
    it('should extract state abbreviation', () => {
      const result = extractState('123 Main St, City, CA');
      expect(result.state).toBe('CA');
    });

    it('should extract full state name', () => {
      const result = extractState('123 Main St, City, California');
      expect(result.state).toBe('CA');
    });

    it('should handle District of Columbia', () => {
      const result = extractState('1600 Pennsylvania Ave, Washington, DC');
      expect(result.state).toBe('DC');
    });

    it('should be case insensitive', () => {
      const result = extractState('123 Main St, City, ca');
      expect(result.state).toBe('CA');
    });

    it('should return null for invalid state', () => {
      const result = extractState('123 Main St, City, XX');
      expect(result.state).toBeNull();
    });
  });

  describe('extractCity', () => {
    it('should extract city from comma-separated address', () => {
      const result = extractCity('123 Main St, San Francisco');
      expect(result.city).toBe('San Francisco');
    });

    it('should handle multi-word cities', () => {
      const result = extractCity('123 Main St, New York');
      expect(result.city).toBe('New York');
    });

    it('should handle single word cities', () => {
      const result = extractCity('123 Main St, Boston');
      expect(result.city).toBe('Boston');
    });
  });

  describe('extractUnit', () => {
    it('should extract apartment number', () => {
      const result = extractUnit('123 Main St Apt 4B');
      expect(result.unit).toBe('Apt 4B');
    });

    it('should extract suite number', () => {
      const result = extractUnit('123 Main St Suite 100');
      expect(result.unit).toBe('Ste 100');
    });

    it('should extract unit with hash symbol', () => {
      const result = extractUnit('123 Main St #4B');
      expect(result.unit).toBe('# 4B');
    });

    it('should return null when no unit', () => {
      const result = extractUnit('123 Main St');
      expect(result.unit).toBeNull();
    });
  });

  describe('extractStreetInfo', () => {
    it('should extract street number and name', () => {
      const result = extractStreetInfo('123 Main Street');
      expect(result.streetNumber).toBe('123');
      expect(result.streetName).toBe('Main St');
    });

    it('should standardize street type', () => {
      const result = extractStreetInfo('456 Oak Avenue');
      expect(result.streetName).toBe('Oak Ave');
    });

    it('should handle directionals', () => {
      const result = extractStreetInfo('789 North Broadway');
      expect(result.streetName).toBe('N Broadway');
    });

    it('should handle addresses without street number', () => {
      const result = extractStreetInfo('Main Street');
      expect(result.streetNumber).toBeNull();
      expect(result.streetName).toBe('Main St');
    });
  });

  describe('validateZipCode', () => {
    it('should validate 5-digit ZIP', () => {
      const result = validateZipCode('94102');
      expect(result.valid).toBe(true);
      expect(result.standardized).toBe('94102');
    });

    it('should validate ZIP+4', () => {
      const result = validateZipCode('94102-1234');
      expect(result.valid).toBe(true);
      expect(result.standardized).toBe('94102-1234');
    });

    it('should reject invalid ZIP', () => {
      const result = validateZipCode('1234');
      expect(result.valid).toBe(false);
    });

    it('should standardize ZIP+4 without hyphen', () => {
      const result = validateZipCode('941021234');
      expect(result.valid).toBe(true);
      expect(result.standardized).toBe('94102-1234');
    });
  });

  describe('formatAddress', () => {
    it('should format complete address', () => {
      const address: StructuredAddress = {
        streetNumber: '123',
        streetName: 'Main St',
        unit: 'Apt 4B',
        city: 'San Francisco',
        state: 'CA',
        zipCode: '94102',
      };
      expect(formatAddress(address)).toBe('123 Main St, Apt 4B, San Francisco, CA 94102');
    });

    it('should format address without unit', () => {
      const address: StructuredAddress = {
        streetNumber: '123',
        streetName: 'Main St',
        unit: null,
        city: 'San Francisco',
        state: 'CA',
        zipCode: '94102',
      };
      expect(formatAddress(address)).toBe('123 Main St, San Francisco, CA 94102');
    });

    it('should return null for empty address', () => {
      const address: StructuredAddress = {
        streetNumber: null,
        streetName: null,
        unit: null,
        city: null,
        state: null,
        zipCode: null,
      };
      expect(formatAddress(address)).toBeNull();
    });
  });

  describe('fixCommonTypos', () => {
    it('should fix "steet" to "street"', () => {
      const result = fixCommonTypos('123 Main Steet');
      expect(result.fixed).toBe('123 Main Street');
      expect(result.corrections.length).toBe(1);
    });

    it('should fix "avnue" to "avenue"', () => {
      const result = fixCommonTypos('456 Oak Avnue');
      expect(result.fixed).toBe('456 Oak Avenue');
    });

    it('should return original if no typos', () => {
      const result = fixCommonTypos('123 Main Street');
      expect(result.fixed).toBe('123 Main Street');
      expect(result.corrections.length).toBe(0);
    });
  });

  describe('standardizeStreetType', () => {
    it('should standardize "street" to "St"', () => {
      expect(standardizeStreetType('street')).toBe('St');
    });

    it('should standardize "avenue" to "Ave"', () => {
      expect(standardizeStreetType('avenue')).toBe('Ave');
    });

    it('should standardize "boulevard" to "Blvd"', () => {
      expect(standardizeStreetType('boulevard')).toBe('Blvd');
    });

    it('should return original if not found', () => {
      expect(standardizeStreetType('unknown')).toBe('unknown');
    });
  });

  describe('standardizeDirectional', () => {
    it('should standardize "north" to "N"', () => {
      expect(standardizeDirectional('north')).toBe('N');
    });

    it('should standardize "northeast" to "NE"', () => {
      expect(standardizeDirectional('northeast')).toBe('NE');
    });

    it('should return original (uppercased) if not found', () => {
      expect(standardizeDirectional('unknown')).toBe('UNKNOWN');
    });
  });

  describe('standardizeUnitType', () => {
    it('should standardize "apartment" to "Apt"', () => {
      expect(standardizeUnitType('apartment')).toBe('Apt');
    });

    it('should standardize "suite" to "Ste"', () => {
      expect(standardizeUnitType('suite')).toBe('Ste');
    });
  });

  describe('standardizeState', () => {
    it('should return abbreviation for full name', () => {
      expect(standardizeState('California')).toBe('CA');
    });

    it('should return uppercase abbreviation', () => {
      expect(standardizeState('ca')).toBe('CA');
    });

    it('should return null for invalid state', () => {
      expect(standardizeState('Invalid')).toBeNull();
    });
  });

  describe('findClosestState', () => {
    it('should find close match for misspelled state', () => {
      expect(findClosestState('Califronia')).toBe('CA');
    });

    it('should find close match for abbreviated state', () => {
      expect(findClosestState('CA')).toBe('CA');
    });

    it('should return null if no close match', () => {
      expect(findClosestState('XXXX')).toBeNull();
    });
  });

  describe('levenshteinDistance', () => {
    it('should return 0 for identical strings', () => {
      expect(levenshteinDistance('hello', 'hello')).toBe(0);
    });

    it('should return correct distance for similar strings', () => {
      expect(levenshteinDistance('kitten', 'sitting')).toBe(3);
    });

    it('should return length of non-empty string when other is empty', () => {
      expect(levenshteinDistance('hello', '')).toBe(5);
    });
  });
});
