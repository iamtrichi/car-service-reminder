export enum ServiceType {
  OIL_CHANGE = 'oil_change',
  OIL_FILTER = 'oil_filter',
  AIR_FILTER = 'air_filter',
  CABIN_FILTER = 'cabin_filter',
  FUEL_FILTER = 'fuel_filter',
  BRAKE_FLUID = 'brake_fluid',
  COOLANT = 'coolant',
  SPARK_PLUGS = 'spark_plugs',
  TIMING_BELT = 'timing_belt',
  WATER_PUMP = 'water_pump',
  BRAKE_PADS = 'brake_pads',
  BRAKE_DISCS = 'brake_discs',
  TIRE_ROTATION = 'tire_rotation',
  BATTERY = 'battery',
  TRANSMISSION_FLUID = 'transmission_fluid',
  CLUTCH = 'clutch',
  SHOCK_ABSORBERS = 'shock_absorbers',
  AC_SERVICE = 'ac_service',
  DPF_FILTER = 'dpf_filter',
  EGR_CLEANING = 'egr_cleaning',
  GLOW_PLUGS = 'glow_plugs',
  MULTI_POINT_INSPECTION = 'multi_point_inspection',
  BATTERY_COOLANT = 'battery_coolant',
  TWELVE_VOLT_BATTERY = 'twelve_volt_battery',
  WIPER_BLADES = 'wiper_blades',
  OTHER = 'other',
}

export interface Vehicle {
  id: string;
  name: string;
  make: string;
  model: string;
  year: number;
  licensePlate?: string;
  vin?: string;
  engineCode?: string;
  engineName?: string;
  hp?: number;
  engineDisplacement?: string;
  fuelType?: string;
  isTurbo?: boolean;
  currentMileage: number;
  purchaseDate?: string;
  createdAt: string;
  imageUrl?: string;
  oilNorm?: string;
  brakeFluidType?: string;
  coolantType?: string;
  gearboxOilType?: string;
  gearboxOilCapacity?: string;
  bluetoothDeviceAddress?: string;
  bluetoothDeviceName?: string;
  lastParkedAt?: string;
  lastParkedLat?: number;
  lastParkedLng?: number;
}

export type TripStatus = 'needs_review' | 'verified';

export interface Trip {
  id: string;
  vehicleId: string;
  startedAt: string; // ISO timestamp
  endedAt: string; // ISO timestamp
  distanceKm: number; // GPS-estimated distance of the trip
  status: TripStatus;
  parkedAt?: string; // reverse-geocoded place / address (or "lat, lng" fallback)
  parkedLat?: number;
  parkedLng?: number;
  appliedAt?: string; // set when the trip is verified (mileage added)
  source: 'auto' | 'manual';
}

export interface ServiceInterval {
  id: string;
  vehicleId: string;
  serviceType: ServiceType;
  name: string;
  intervalMileage: number | null;
  intervalMonths: number | null;
  lastPerformedMileage: number | null;
  lastPerformedDate: string | null;
  isRecurring: boolean;
  notes?: string;
}

export interface ServiceRecord {
  id: string;
  vehicleId: string;
  serviceIntervalId?: string;
  serviceType: ServiceType;
  name: string;
  performedAtMileage: number;
  performedAtDate: string;
  cost?: number;
  notes?: string;
  workshop?: string;
}

export interface VinDecodeResult {
  make: string;
  model: string;
  year: number;
  engineCode?: string;
  engineName?: string;
  hp?: number;
  engineDisplacement?: string;
  fuelType?: string;
  isTurbo?: boolean;
  cylinders?: string;
}

export type EnergyType = 'fuel' | 'electric';

export interface FuelRecord {
  id: string;
  vehicleId: string;
  date: string; // YYYY-MM-DD
  odometer: number; // km at refuel/charge
  liters: number; // liters (fuel) or kWh (electric) — see energyType
  cost: number; // in the selected currency
  isFullTank: boolean; // tank full (fuel) / battery full (electric) after refuel -> enables per-100km calculation
  energyType?: EnergyType; // undefined = 'fuel' (back-compat); 'electric' = charging record (kWh)
  station?: string; // gas station or charging station
  notes?: string;
}

export enum DocumentType {
  REGISTRATION = 'registration', // Carte Grise / License — typically lifetime (user decides)
  INSURANCE = 'insurance', // yearly / semi-yearly renewal
  VIGNETTE = 'vignette', // annual circulation/road tax
  TECHNICAL_INSPECTION = 'technical_inspection', // Visite technique / MOT
  OTHER = 'other', // any country-specific document
}

export interface DocumentRenewal {
  issueDate?: string; // YYYY-MM-DD of the previous issuance
  cost?: number; // cost paid for that previous issuance
  notes?: string;
}

export interface VehicleDocument {
  id: string;
  vehicleId: string;
  documentType: DocumentType;
  name: string; // display name (autofilled from type, editable); required for OTHER
  expiryDate: string | null; // YYYY-MM-DD; null = lifetime/no renewal (e.g. Carte Grise)
  issueDate?: string; // YYYY-MM-DD optional; auto-set to today when a cost is saved
  cost?: number; // price of the document (issued/renewed)
  notes?: string;
  renewals?: DocumentRenewal[]; // archive of previous paid issuances
}

export interface EngineSpec {
  engineCode: string;
  engineName?: string;
  fuelType?: string;
  isTurbo?: boolean;
  displacement?: string;
  oilCapacity?: string;
  oilNorm?: string;
  brakeFluidType?: string;
  coolantType?: string;
  gearboxOilType?: string;
  gearboxOilCapacity?: string;
}

// New interfaces for the cascading make/model/engine data
export interface EngineVariant {
  engineCode: string;
  engineName: string;
  hp: number;
  displacement?: string;
  fuelType?: string;
  isTurbo?: boolean;
  oilNorm?: string;
  brakeFluidType?: string;
  coolantType?: string;
  gearboxOilType?: string;
  gearboxOilCapacity?: string;
}

export interface ModelData {
  name: string;
  years?: string;
  imageUrl?: string;
  engineVariants?: EngineVariant[];
  engines?: EngineVariant[];
}

export interface MakeData {
  name: string;
  imageUrl?: string;
  models: ModelData[];
}

export interface ServiceConfig {
  version: number;
  generic: Record<string, { mileage: number; months: number }>;
  services: ServiceDefinition[];
  rules: RuleGroup[];
  engineSpecs: EngineSpec[];
  makes: MakeData[];
}

interface ServiceDefinition {
  type: ServiceType;
  name: string;
  defaultMileage: number;
  defaultMonths: number;
  description?: string;
}

interface RuleGroup {
  condition: RuleCondition;
  adjustments?: Record<string, Adjustment>;
  add_services?: string[];
  remove_services?: string[];
}

interface RuleCondition {
  fuelType?: string;
  turbo?: boolean;
  engineCode?: string;
  engineDisplacementMin?: number;
  engineDisplacementMax?: number;
  make?: string;
  model?: string;
  yearMin?: number;
  yearMax?: number;
}

interface Adjustment {
  mileage?: number;
  months?: number;
}

export type PagePath = '/dashboard' | '/add-vehicle' | '/vehicle' | '/reminders' | '/settings' | '/widgets';

export const SERVICE_TYPE_LABELS: Record<ServiceType, string> = {
  [ServiceType.OIL_CHANGE]: 'Oil Change',
  [ServiceType.OIL_FILTER]: 'Oil Filter',
  [ServiceType.AIR_FILTER]: 'Air Filter',
  [ServiceType.CABIN_FILTER]: 'Cabin Filter',
  [ServiceType.FUEL_FILTER]: 'Fuel Filter',
  [ServiceType.BRAKE_FLUID]: 'Brake Fluid',
  [ServiceType.COOLANT]: 'Coolant',
  [ServiceType.SPARK_PLUGS]: 'Spark Plugs',
  [ServiceType.TIMING_BELT]: 'Timing Belt',
  [ServiceType.WATER_PUMP]: 'Water Pump',
  [ServiceType.BRAKE_PADS]: 'Brake Pads',
  [ServiceType.BRAKE_DISCS]: 'Brake Discs',
  [ServiceType.TIRE_ROTATION]: 'Tire Rotation',
  [ServiceType.BATTERY]: 'Battery',
  [ServiceType.TRANSMISSION_FLUID]: 'Transmission Fluid',
  [ServiceType.CLUTCH]: 'Clutch',
  [ServiceType.SHOCK_ABSORBERS]: 'Shock Absorbers',
  [ServiceType.AC_SERVICE]: 'AC Service',
  [ServiceType.DPF_FILTER]: 'DPF Filter',
  [ServiceType.EGR_CLEANING]: 'EGR Cleaning',
  [ServiceType.GLOW_PLUGS]: 'Glow Plugs',
  [ServiceType.MULTI_POINT_INSPECTION]: 'Multi-Point Inspection',
  [ServiceType.BATTERY_COOLANT]: 'Battery Coolant',
  [ServiceType.TWELVE_VOLT_BATTERY]: '12-Volt Battery',
  [ServiceType.WIPER_BLADES]: 'Wiper Blades',
  [ServiceType.OTHER]: 'Other',
};

