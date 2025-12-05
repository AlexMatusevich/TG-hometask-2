import { distance as levenshteinDistance } from 'fastest-levenshtein';
import {
  STREET_TYPES,
  DIRECTIONALS,
  UNIT_TYPES,
  US_STATES,
  STATE_ABBREVIATIONS,
  StructuredAddress,
} from '../../modules/address/address.types';

export { levenshteinDistance };

/**
 * Normalizes text by trimming and reducing multiple spaces
 */
export function normalizeText(text: string): string {
  return text.trim().replace(/\s+/g, ' ');
}

/**
 * Cleans special characters while preserving essential ones
 */
export function cleanAddress(address: string): string {
  return address
    .replace(/[^\w\s\-\.\,\#\/]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Standardizes street type abbreviations
 */
export function standardizeStreetType(streetType: string): string {
  const lower = streetType.toLowerCase();
  return STREET_TYPES[lower] || streetType;
}

/**
 * Standardizes directional abbreviations
 */
export function standardizeDirectional(directional: string): string {
  const lower = directional.toLowerCase();
  return DIRECTIONALS[lower] || directional.toUpperCase();
}

/**
 * Standardizes unit type abbreviations
 */
export function standardizeUnitType(unitType: string): string {
  const lower = unitType.toLowerCase();
  return UNIT_TYPES[lower] || unitType;
}

/**
 * Validates and standardizes state to 2-letter abbreviation
 */
export function standardizeState(state: string): string | null {
  const cleaned = state.trim().toUpperCase();

  if (US_STATES[cleaned]) {
    return cleaned;
  }

  const lowerState = state.toLowerCase().trim();
  if (STATE_ABBREVIATIONS[lowerState]) {
    return STATE_ABBREVIATIONS[lowerState];
  }

  const partialMatch = Object.entries(US_STATES).find(([abbr, name]) => {
    return (
      name.toLowerCase().startsWith(lowerState) ||
      abbr.toLowerCase() === lowerState
    );
  });

  return partialMatch ? partialMatch[0] : null;
}

/**
 * Validates ZIP code format
 */
export function validateZipCode(zip: string): {
  valid: boolean;
  standardized: string | null;
} {
  const cleaned = zip.replace(/[^\d]/g, '');

  if (/^\d{5}$/.test(cleaned)) {
    return { valid: true, standardized: cleaned };
  }

  if (/^\d{9}$/.test(cleaned)) {
    return {
      valid: true,
      standardized: `${cleaned.slice(0, 5)}-${cleaned.slice(5)}`,
    };
  }

  if (/^\d{5}-\d{4}$/.test(zip)) {
    return { valid: true, standardized: zip };
  }

  return { valid: false, standardized: null };
}

/**
 * Extracts ZIP code from address string
 */
export function extractZipCode(address: string): {
  zipCode: string | null;
  remaining: string;
} {
  const zipPattern = /\b(\d{5}(?:-\d{4})?)\s*$/;
  const match = address.match(zipPattern);

  if (match) {
    return {
      zipCode: match[1],
      remaining: address.slice(0, match.index).trim(),
    };
  }

  return { zipCode: null, remaining: address };
}

/**
 * Extracts state from address string
 */
export function extractState(address: string): {
  state: string | null;
  remaining: string;
} {
  for (const [abbr, fullName] of Object.entries(US_STATES)) {
    const pattern = new RegExp(`(?:,|\\s)\\s*(${fullName})\\s*$`, 'i');
    const match = address.match(pattern);
    if (match) {
      return {
        state: abbr,
        remaining: address.slice(0, match.index).trim(),
      };
    }
  }

  const stateAbbrPattern = /(?:,|\s)\s*([A-Za-z]{2})\s*$/;
  const match = address.match(stateAbbrPattern);

  if (match) {
    const potentialState = match[1].toUpperCase();
    if (US_STATES[potentialState]) {
      return {
        state: potentialState,
        remaining: address.slice(0, match.index).trim(),
      };
    }
  }

  return { state: null, remaining: address };
}

/**
 * Extracts city from address string
 */
export function extractCity(address: string): {
  city: string | null;
  remaining: string;
} {
  const parts = address.split(',');

  if (parts.length >= 2) {
    const city = parts[parts.length - 1].trim();
    const remaining = parts.slice(0, -1).join(',').trim();

    if (/^[A-Za-z\s\-\.]+$/.test(city) && city.length > 0) {
      return {
        city: capitalizeWords(city),
        remaining,
      };
    }
  }

  const words = address.split(/\s+/);
  if (words.length > 2) {
    for (let i = 1; i <= Math.min(3, words.length - 2); i++) {
      const potentialCity = words.slice(-i).join(' ');
      if (/^[A-Za-z\s\-]+$/.test(potentialCity)) {
        return {
          city: capitalizeWords(potentialCity),
          remaining: words.slice(0, -i).join(' '),
        };
      }
    }
  }

  return { city: null, remaining: address };
}

/**
 * Extracts unit/apartment from address string
 */
export function extractUnit(address: string): {
  unit: string | null;
  remaining: string;
} {
  const unitPatterns = [
    /,?\s*(?:apt|apartment|suite|ste|unit|#|no\.?|number|floor|fl|room|rm|bldg|building)\.?\s*#?\s*([A-Za-z0-9\-]+)/i,
    /,?\s*#\s*([A-Za-z0-9\-]+)/i,
  ];

  for (const pattern of unitPatterns) {
    const match = address.match(pattern);
    if (match) {
      const unitType = match[0].match(
        /apt|apartment|suite|ste|unit|#|no|number|floor|fl|room|rm|bldg|building/i
      );
      const standardizedType = unitType
        ? standardizeUnitType(unitType[0])
        : '#';

      return {
        unit: `${standardizedType} ${match[1]}`.trim(),
        remaining: address.replace(match[0], ' ').replace(/\s+/g, ' ').trim(),
      };
    }
  }

  return { unit: null, remaining: address };
}

/**
 * Extracts street number and name from address string
 */
export function extractStreetInfo(address: string): {
  streetNumber: string | null;
  streetName: string | null;
} {
  const streetNumberPattern = /^(\d+[A-Za-z]?(?:\s*[-\/]\s*\d+[A-Za-z]?)?)\s+/;
  const numberMatch = address.match(streetNumberPattern);

  let streetNumber: string | null = null;
  let streetPart = address;

  if (numberMatch) {
    streetNumber = numberMatch[1].replace(/\s+/g, '');
    streetPart = address.slice(numberMatch[0].length);
  }

  const streetName = standardizeStreetName(streetPart);

  return { streetNumber, streetName };
}

/**
 * Standardizes a street name (abbreviations, capitalization)
 */
export function standardizeStreetName(street: string): string | null {
  if (!street || !street.trim()) return null;

  const words = street.trim().split(/\s+/);
  const standardized: string[] = [];

  for (const word of words) {
    const lower = word.toLowerCase();

    if (DIRECTIONALS[lower]) {
      standardized.push(DIRECTIONALS[lower]);
    } else if (STREET_TYPES[lower]) {
      standardized.push(STREET_TYPES[lower]);
    } else {
      standardized.push(capitalizeWord(word));
    }
  }

  return standardized.join(' ') || null;
}

/**
 * Capitalizes the first letter of a word
 */
export function capitalizeWord(word: string): string {
  if (!word) return word;
  return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
}

/**
 * Capitalizes all words in a string
 */
export function capitalizeWords(text: string): string {
  return text
    .split(/\s+/)
    .map((word) => capitalizeWord(word))
    .join(' ');
}

/**
 * Formats a structured address into a single-line string
 */
export function formatAddress(address: StructuredAddress): string | null {
  const parts: string[] = [];

  const streetParts: string[] = [];
  if (address.streetNumber) streetParts.push(address.streetNumber);
  if (address.streetName) streetParts.push(address.streetName);
  if (streetParts.length > 0) {
    let streetLine = streetParts.join(' ');
    if (address.unit) streetLine += `, ${address.unit}`;
    parts.push(streetLine);
  }

  const locationParts: string[] = [];
  if (address.city) locationParts.push(address.city);

  if (locationParts.length > 0 || address.state || address.zipCode) {
    let locationLine = locationParts.join(', ');
    if (address.state) {
      locationLine += locationLine ? `, ${address.state}` : address.state;
    }
    if (address.zipCode) {
      locationLine += locationLine ? ` ${address.zipCode}` : address.zipCode;
    }
    parts.push(locationLine);
  }

  return parts.length > 0 ? parts.join(', ') : null;
}

/**
 * Attempts to fix common typos in addresses
 */
export function fixCommonTypos(address: string): {
  fixed: string;
  corrections: Array<{ original: string; corrected: string; reason: string }>;
} {
  let fixed = address;
  const corrections: Array<{
    original: string;
    corrected: string;
    reason: string;
  }> = [];

  const typoPatterns: Array<{
    pattern: RegExp;
    replacement: string;
    reason: string;
  }> = [
    { pattern: /\bsteet\b/gi, replacement: 'Street', reason: 'Fixed "steet" typo' },
    { pattern: /\bstret\b/gi, replacement: 'Street', reason: 'Fixed "stret" typo' },
    { pattern: /\bavneue\b/gi, replacement: 'Avenue', reason: 'Fixed "avneue" typo' },
    { pattern: /\bavnue\b/gi, replacement: 'Avenue', reason: 'Fixed "avnue" typo' },
    { pattern: /\baveneu\b/gi, replacement: 'Avenue', reason: 'Fixed "aveneu" typo' },
    { pattern: /\bboulvard\b/gi, replacement: 'Boulevard', reason: 'Fixed "boulvard" typo' },
    { pattern: /\bboulevrd\b/gi, replacement: 'Boulevard', reason: 'Fixed "boulevrd" typo' },
    { pattern: /\bdrvie\b/gi, replacement: 'Drive', reason: 'Fixed "drvie" typo' },
    { pattern: /\bdarive\b/gi, replacement: 'Drive', reason: 'Fixed "darive" typo' },
    { pattern: /\bcourt\s+house\b/gi, replacement: 'Courthouse', reason: 'Combined "court house"' },
    { pattern: /\bnew\s+york\s+city\b/gi, replacement: 'New York', reason: 'Standardized city name' },
    { pattern: /\blos\s+angelas\b/gi, replacement: 'Los Angeles', reason: 'Fixed "Los Angelas" typo' },
    { pattern: /\bsan\s+fransisco\b/gi, replacement: 'San Francisco', reason: 'Fixed "San Fransisco" typo' },
    { pattern: /\bphiledelphia\b/gi, replacement: 'Philadelphia', reason: 'Fixed "Philedelphia" typo' },
  ];

  for (const { pattern, replacement, reason } of typoPatterns) {
    const match = fixed.match(pattern);
    if (match) {
      corrections.push({
        original: match[0],
        corrected: replacement,
        reason,
      });
      fixed = fixed.replace(pattern, replacement);
    }
  }

  return { fixed, corrections };
}

/**
 * Finds the closest matching state for a potentially misspelled input
 */
export function findClosestState(
  input: string,
  maxDistance: number = 2
): string | null {
  const cleanInput = input.toLowerCase().trim();

  const exact = standardizeState(input);
  if (exact) return exact;

  let closestMatch: string | null = null;
  let closestDistance = Infinity;

  for (const [abbr, fullName] of Object.entries(US_STATES)) {
    const distanceAbbr = levenshteinDistance(cleanInput, abbr.toLowerCase());
    const distanceFull = levenshteinDistance(cleanInput, fullName.toLowerCase());
    const minDistance = Math.min(distanceAbbr, distanceFull);

    if (minDistance < closestDistance && minDistance <= maxDistance) {
      closestDistance = minDistance;
      closestMatch = abbr;
    }
  }

  return closestMatch;
}
