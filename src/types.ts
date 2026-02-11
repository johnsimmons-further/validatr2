export interface ValidatrConfig {
  adobeClientId: string;
  adobeClientSecret: string;
  adobeOrgId: string;
  rsid: string;
  dvid: string;
  dateStart: string; // YYYY-MM-DD
  dateEnd: string; // YYYY-MM-DD
  maxVariance: number;
  clientName: string;
  colors: ColorPalette;
}

export interface ColorPalette {
  navy: string;
  blue: string;
  teal: string;
  green: string;
  red: string;
  pink: string;
  white: string;
}

export interface PlatformItem {
  id: string;
  name: string;
}

export interface MetricMapping {
  aa_id: string;
  aa_name: string;
  cja_id: string;
  cja_name: string;
}

export interface DimensionMapping {
  aa_id: string;
  aa_name: string;
  cja_id: string;
  cja_name: string;
}

export interface MetricValidationRow {
  aa_id: string;
  cja_id: string;
  aa_name: string;
  cja_name: string;
  aa_value: number;
  cja_value: number;
  delta: number;
  exceededThreshold: number; // 1 or 0
}

export interface DimensionValidationRow {
  aa_id: string;
  cja_id: string;
  aa_name: string;
  cja_name: string;
  dimensionValue: string;
  aa_uniqueVisitors: number;
  cja_people: number;
  peopleDelta: number;
  aa_instances: number;
  cja_events: number;
  eventsDelta: number;
  exceededEventsThreshold: number; // 1 or 0
  exceededPeopleThreshold: number; // 1 or 0
}
