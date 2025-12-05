// Address module - feature-based organization
// Re-exports all address-related functionality

// Types
export * from './address.types';

// Schema
export { addressValidationSchema, AddressValidationInput } from './address.schema';

// Service
export {
  AddressValidationService,
  addressValidationService,
  AddressValidationServiceOptions,
} from './address.service';

// Controller
export { AddressController, addressController } from './address.controller';

// Routes
export { default as addressRoutes } from './address.routes';
