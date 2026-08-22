export const provinces = [
  { label: "Azuay", value: "azuay" },
  { label: "Bolívar", value: "bolivar" },
  { label: "Cañar", value: "canar" },
  { label: "Carchi", value: "carchi" },
  { label: "Chimborazo", value: "chimborazo" },
  { label: "Cotopaxi", value: "cotopaxi" },
  { label: "El Oro", value: "el_oro" },
  { label: "Esmeraldas", value: "esmeraldas" },
  { label: "Galápagos", value: "galapagos" },
  { label: "Guayas", value: "guayas" },
  { label: "Imbabura", value: "imbabura" },
  { label: "Loja", value: "loja" },
  { label: "Los Ríos", value: "los_rios" },
  { label: "Manabí", value: "manabi" },
  { label: "Morona Santiago", value: "morona_santiago" },
  { label: "Napo", value: "napo" },
  { label: "Orellana", value: "orellana" },
  { label: "Pastaza", value: "pastaza" },
  { label: "Pichincha", value: "pichincha" },
  { label: "Santa Elena", value: "santa_elena" },
  { label: "Santo Domingo de los Tsáchilas", value: "santo_domingo" },
  { label: "Sucumbíos", value: "sucumbios" },
  { label: "Tungurahua", value: "tungurahua" },
  { label: "Zamora Chinchipe", value: "zamora_chinchipe" },
];
export const languages = [
  { code: "en", label: "🇬🇧 English" },
  { code: "es", label: "🇪🇸 Español" },
];

export const countrys = [{ label: "🇪🇨 Ecuador", value: "ecuador" }];

// medicalSpecialties now lives in the central platform config (S21).
// Re-exported here so existing `constants/vars` imports keep working.
export { medicalSpecialties } from "./config";

export const bloodTypes = [
  { label: "A+", value: "A+" },
  { label: "A-", value: "A-" },
  { label: "B+", value: "B+" },
  { label: "B-", value: "B-" },
  { label: "AB+", value: "AB+" },
  { label: "AB-", value: "AB-" },
  { label: "O+", value: "O+" },
  { label: "O-", value: "O-" },
];
