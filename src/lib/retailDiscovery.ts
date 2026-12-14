export const RETAIL_DISCOVERY_TITLE = "Accesorios para celular en Honduras | TECPOINT";
export const RETAIL_DISCOVERY_DESCRIPTION = "Encontrá cargadores rápidos, cables USB-C, baterías portátiles, audífonos Bluetooth, fundas y protectores de pantalla para celular en Honduras.";
export const RETAIL_WATCH_CATEGORY = "relojes-inteligentes";
export const RETAIL_CATEGORY_GROUPS = [
  { title: "Celular y uso diario", categories: ["screen-protection", "smart-tech", RETAIL_WATCH_CATEGORY] },
  { title: "Carga y entretenimiento", categories: ["power-and-charge", "sound-essentials"] },
  { title: "Carro, viajes y aire libre", categories: ["smart-drive", "travel-and-carry", "outdoor-pro"] },
] as const;

export const RETAIL_CATEGORY_LABELS: Record<string, string> = {
  "power-and-charge": "Cargadores, cables y baterías portátiles",
  "screen-protection": "Protectores de pantalla y vidrios templados",
  "sound-essentials": "Audífonos Bluetooth y parlantes",
  "smart-tech": "Fundas para celular y relojes inteligentes",
  "travel-and-carry": "Bolsos, estuches y organizadores",
  "smart-drive": "Cargadores y soportes para carro",
  "outdoor-pro": "Accesorios para actividades al aire libre",
};
