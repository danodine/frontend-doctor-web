// Curated list of IANA timezones offered when creating/editing a clinic.
// Mirror of backend-dr-patient-app/constants/timezones.js — keep in sync.
// `value` is the IANA name stored on the clinic; `label` is shown in the picker.

export const TIMEZONES = [
  // South America
  { value: 'America/Guayaquil', label: 'Ecuador (Guayaquil/Quito)' },
  { value: 'America/Bogota', label: 'Colombia (Bogotá)' },
  { value: 'America/Lima', label: 'Perú (Lima)' },
  { value: 'America/Caracas', label: 'Venezuela (Caracas)' },
  { value: 'America/La_Paz', label: 'Bolivia (La Paz)' },
  { value: 'America/Santiago', label: 'Chile (Santiago)' },
  { value: 'America/Argentina/Buenos_Aires', label: 'Argentina (Buenos Aires)' },
  { value: 'America/Montevideo', label: 'Uruguay (Montevideo)' },
  { value: 'America/Asuncion', label: 'Paraguay (Asunción)' },
  { value: 'America/Sao_Paulo', label: 'Brasil (São Paulo)' },
  { value: 'America/Manaus', label: 'Brasil (Manaus)' },
  // Central America & Caribbean
  { value: 'America/Panama', label: 'Panamá' },
  { value: 'America/Costa_Rica', label: 'Costa Rica' },
  { value: 'America/Managua', label: 'Nicaragua' },
  { value: 'America/Tegucigalpa', label: 'Honduras' },
  { value: 'America/El_Salvador', label: 'El Salvador' },
  { value: 'America/Guatemala', label: 'Guatemala' },
  { value: 'America/Santo_Domingo', label: 'República Dominicana' },
  { value: 'America/Havana', label: 'Cuba (La Habana)' },
  // North America
  { value: 'America/Mexico_City', label: 'México (Ciudad de México)' },
  { value: 'America/Tijuana', label: 'México (Tijuana)' },
  { value: 'America/New_York', label: 'EE. UU. — Este (New York)' },
  { value: 'America/Chicago', label: 'EE. UU. — Central (Chicago)' },
  { value: 'America/Denver', label: 'EE. UU. — Montaña (Denver)' },
  { value: 'America/Phoenix', label: 'EE. UU. — Arizona (Phoenix)' },
  { value: 'America/Los_Angeles', label: 'EE. UU. — Pacífico (Los Angeles)' },
  { value: 'America/Toronto', label: 'Canadá (Toronto)' },
  { value: 'America/Vancouver', label: 'Canadá (Vancouver)' },
  // Europe
  { value: 'Europe/Madrid', label: 'España (Madrid)' },
  { value: 'Europe/Lisbon', label: 'Portugal (Lisboa)' },
  { value: 'Europe/London', label: 'Reino Unido (Londres)' },
  { value: 'Europe/Paris', label: 'Francia (París)' },
  { value: 'Europe/Berlin', label: 'Alemania (Berlín)' },
  { value: 'Europe/Rome', label: 'Italia (Roma)' },
  // Other
  { value: 'UTC', label: 'UTC' },
];

export const TIMEZONE_VALUES = TIMEZONES.map((t) => t.value);
