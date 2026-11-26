/** Dominio de GasTenerife: datos del Ministerio, zonas de Tenerife y cálculos. */

export const API_URL =
  "https://sedeaplicaciones.minetur.gob.es/ServiciosRESTCarburantes/PreciosCarburantes/EstacionesTerrestres/FiltroProvincia/38";

export const FUELS = [
  { id: "g95", api: "Precio Gasolina 95 E5", label: "Gasolina 95", short: "95", hint: "E5", color: "#ff8a3d", consumption: 6.8 },
  { id: "goa", api: "Precio Gasoleo A", label: "Diésel A", short: "Diésel", hint: "GOA", color: "#2bb8c9", consumption: 5.6 },
  { id: "g98", api: "Precio Gasolina 98 E5", label: "Gasolina 98", short: "98", hint: "E5", color: "#b48cff", consumption: 7.2 },
  { id: "goap", api: "Precio Gasoleo Premium", label: "Diésel premium", short: "Diésel+", hint: "GOA+", color: "#6aa7ff", consumption: 5.6 },
  { id: "dren", api: "Precio Diésel Renovable", label: "Diésel renovable", short: "Renovable", hint: "HVO", color: "#7ddea5", consumption: 5.8 },
  { id: "glp", api: "Precio Gases licuados del petróleo", label: "GLP / autogás", short: "GLP", hint: "GLP", color: "#ff8d9a", consumption: 8.6 },
];

export const EXTRA_FUELS = [
  { id: "g95p", api: "Precio Gasolina 95 E5 Premium", label: "Gasolina 95 premium", short: "95+", color: "#ffb067" },
  { id: "adblue", api: "Precio Adblue", label: "AdBlue", short: "AdBlue", color: "#7fd4ff" },
  { id: "gnc", api: "Precio Gas Natural Comprimido", label: "Gas natural comprimido", short: "GNC", color: "#d5d0c6" },
];

export const ALL_FUELS = [...FUELS, ...EXTRA_FUELS];
export const HISTORY_FUELS = ["g95", "goa", "g98", "goap", "dren", "glp"];

export const ZONES = [
  {
    id: "metro",
    label: "Área metropolitana",
    municipalities: ["Santa Cruz de Tenerife", "San Cristóbal de La Laguna", "Tegueste", "Rosario (El)"],
  },
  {
    id: "norte",
    label: "Norte",
    municipalities: [
      "Tacoronte",
      "Sauzal (El)",
      "Matanza de Acentejo (La)",
      "Victoria de Acentejo (La)",
      "Santa Úrsula",
      "Orotava (La)",
      "Puerto de la Cruz",
      "Realejos (Los)",
      "San Juan de la Rambla",
      "Guancha (La)",
      "Icod de los Vinos",
      "Garachico",
      "Tanque (El)",
      "Silos (Los)",
      "Buenavista del Norte",
    ],
  },
  {
    id: "sur",
    label: "Sur",
    municipalities: [
      "Adeje",
      "Arona",
      "San Miguel de Abona",
      "Granadilla de Abona",
      "Vilaflor",
      "Guía de Isora",
      "Santiago del Teide",
    ],
  },
  {
    id: "este",
    label: "Este",
    municipalities: ["Candelaria", "Arafo", "Güímar", "Fasnia", "Arico"],
  },
];

export const BRAND_META = {
  DISA: { label: "DISA", color: "#ef5350" },
  REPSOL: { label: "Repsol", color: "#ff8a3d" },
  BP: { label: "BP", color: "#43a047" },
  SHELL: { label: "Shell", color: "#e3b30c" },
  MOEVE: { label: "Moeve / Cepsa", color: "#14b8a6" },
  TGAS: { label: "TGAS", color: "#8b7cff" },
  PLENERGY: { label: "Plenergy", color: "#f43f8a" },
  PETROPRIX: { label: "Petroprix", color: "#fb7185" },
  "OCÉANO": { label: "Océano", color: "#22b8cf" },
  PCAN: { label: "PCAN", color: "#4aa3ff" },
  BALLENOIL: { label: "Ballenoil", color: "#38bdf8" },
  GMOIL: { label: "GM Oil", color: "#a3e635" },
  OTRAS: { label: "Otras enseñas", color: "#93a4b8" },
};

export const PLACES = [
  { id: "sc", label: "Santa Cruz", lat: 28.4636, lng: -16.2518 },
  { id: "lag", label: "La Laguna", lat: 28.4853, lng: -16.3201 },
  { id: "pdc", label: "Puerto de la Cruz", lat: 28.4186, lng: -16.5487 },
  { id: "crist", label: "Los Cristianos", lat: 28.0497, lng: -16.7168 },
  { id: "adeje", label: "Costa Adeje", lat: 28.0789, lng: -16.7317 },
];

const ZONE_BY_MUNI = new Map();
for (const zone of ZONES) {
  for (const name of zone.municipalities) ZONE_BY_MUNI.set(name, zone);
}

const WEEK = ["L", "M", "X", "J", "V", "S", "D"];
const TO_JS = { L: 1, M: 2, X: 3, J: 4, V: 5, S: 6, D: 0 };
const ACRONYMS = new Set(["BP", "DISA", "TGAS", "PCAN", "GLP", "GNC", "GMOIL", "SL", "SA", "ES", "HVO", "II", "III", "KM"]);
const MINOR_WORDS = new Set(["de", "del", "y", "en", "a", "al"]);
const ARTICLES = new Set(["la", "el", "los", "las"]);

export function fuelById(id) {
  return ALL_FUELS.find((fuel) => fuel.id === id) || FUELS[0];
}

export function prettyMuni(name) {
  const text = String(name || "").trim();
  const match = text.match(/^(.*)\s+\((La|El|Los|Las)\)$/);
  return match ? `${match[2]} ${match[1]}` : text;
}

export function prettyPlace(value) {
  const titled = cleanLabel(value);
  const match = titled.match(/^(.*?)\s*\((la|el|los|las)\)$/i);
  if (!match || !match[1].trim()) return titled;
  const article = match[2].charAt(0).toUpperCase() + match[2].slice(1).toLowerCase();
  return `${article} ${match[1].trim()}`;
}

export function cleanSpace(value) {
  return String(value || "").replace(/\s+/g, " ").trim();
}

export function cleanLabel(value) {
  let text = cleanSpace(value);
  let previous;
  do {
    previous = text;
    text = text.replace(/([A-Za-z])\.([A-Za-z])/g, "$1. $2");
  } while (text !== previous);

  return text
    .split(" ")
    .map((token, index) => {
      const comma = token.endsWith(",");
      const core = comma ? token.slice(0, -1) : token;
      const bare = core.replace(/[^A-Za-zÁÉÍÓÚÜÑáéíóúüñ]/g, "");
      const upper = bare.toUpperCase();
      const lower = core.toLowerCase();
      let out = core;
      if (!bare) out = core;
      else if (index > 0 && MINOR_WORDS.has(lower)) out = lower;
      else if (/\d/.test(core) && core === core.toUpperCase()) out = core;
      else if (ACRONYMS.has(upper) || (bare.length <= 2 && core === core.toUpperCase() && !ARTICLES.has(lower))) out = core.toUpperCase();
      else out = core.charAt(0).toUpperCase() + core.slice(1).toLowerCase();
      return comma ? `${out},` : out;
    })
    .join(" ");
}

export function fold(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase();
}

export function brandFamily(name) {
  const text = fold(name);
  const rules = [
    ["DISA", "DISA"],
    ["REPSOL", "REPSOL"],
    ["SHELL", "SHELL"],
    ["MOEVE", "MOEVE"],
    ["CEPSA", "MOEVE"],
    ["TGAS", "TGAS"],
    ["TREBOL", "TGAS"],
    ["PLENERGY", "PLENERGY"],
    ["PETROPRIX", "PETROPRIX"],
    ["OCEANO", "OCÉANO"],
    ["PCAN", "PCAN"],
    ["CANARIO", "PCAN"],
    ["BALLENOIL", "BALLENOIL"],
    ["GMOIL", "GMOIL"],
  ];
  for (const [needle, id] of rules) {
    if (text.includes(needle)) return id;
  }
  if (/(^|[^A-Z])BP([^A-Z]|$)/.test(text)) return "BP";
  return "OTRAS";
}

export function brandMeta(id) {
  return BRAND_META[id] || BRAND_META.OTRAS;
}

export function parseNumber(value) {
  if (value == null) return null;
  const text = String(value).trim();
  if (!text) return null;
  const number = Number(text.replace(/\s/g, "").replace(",", "."));
  return Number.isFinite(number) ? number : null;
}

export function parsePrice(value) {
  const number = parseNumber(value);
  if (number == null || number <= 0 || number > 30) return null;
  return Math.round(number * 1000) / 1000;
}

export function inTenerifeBox(lat, lng) {
  return lat >= 27.95 && lat <= 28.65 && lng >= -17.02 && lng <= -16.08;
}

export function isTenerifeRaw(raw) {
  if (ZONE_BY_MUNI.has(raw?.Municipio)) return true;
  const lat = parseNumber(raw?.Latitud);
  const lng = parseNumber(raw?.["Longitud (WGS84)"]);
  return lat != null && lng != null && inTenerifeBox(lat, lng);
}

export function zoneOf(municipality) {
  return ZONE_BY_MUNI.get(municipality) || { id: "resto", label: "Resto de la isla" };
}

function expandDays(spec) {
  const days = new Set();
  for (const part of spec.toUpperCase().split(",")) {
    const token = part.trim();
    if (!token) continue;
    const range = token.match(/^([LMXJVSD])\s*-\s*([LMXJVSD])$/);
    if (range) {
      let start = WEEK.indexOf(range[1]);
      const end = WEEK.indexOf(range[2]);
      if (start < 0 || end < 0) continue;
      if (start <= end) {
        for (let index = start; index <= end; index += 1) days.add(WEEK[index]);
      } else {
        for (let index = start; index < WEEK.length; index += 1) days.add(WEEK[index]);
        for (let index = 0; index <= end; index += 1) days.add(WEEK[index]);
      }
      continue;
    }
    if (TO_JS[token]) days.add(token);
  }
  return [...days];
}

function parseClock(value) {
  const match = String(value).match(/(\d{1,2})[:.](\d{2})/);
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour === 24 && minute === 0) return 1440;
  if (hour > 23 || minute > 59) return null;
  return hour * 60 + minute;
}

function parseRanges(text) {
  if (/24\s*H/.test(text)) return [[0, 1440]];
  const ranges = [];
  const matcher = /(\d{1,2}[:.]\d{2})\s*-\s*(\d{1,2}[:.]\d{2})/g;
  let match;
  while ((match = matcher.exec(text))) {
    let start = parseClock(match[1]);
    let end = parseClock(match[2]);
    if (start == null || end == null) continue;
    if (end === 0 && start > 0) end = 1440;
    if (end <= start) ranges.push([start, 1440], [0, end]);
    else ranges.push([start, end]);
  }
  return ranges;
}

export function parseSchedule(raw) {
  const original = cleanSpace(raw);
  const intervals = { 0: [], 1: [], 2: [], 3: [], 4: [], 5: [], 6: [] };
  let parsed = 0;
  for (const segment of original.toUpperCase().split(/[;|]/)) {
    const piece = segment.trim();
    if (!piece) continue;
    const match = piece.match(/^([LMXJVSD](?:\s*(?:,|-)\s*[LMXJVSD])*)\s*:\s*(.+)$/);
    if (!match) continue;
    const days = expandDays(match[1]);
    const ranges = parseRanges(match[2]);
    if (!days.length || !ranges.length) continue;
    parsed += 1;
    for (const day of days) intervals[TO_JS[day]].push(...ranges);
  }
  const is24h = [0, 1, 2, 3, 4, 5, 6].every((day) =>
    intervals[day].some(([start, end]) => start <= 0 && end >= 1440),
  );
  return { raw: original, known: parsed > 0, is24h, intervals };
}

export function canaryNow(date = new Date()) {
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Atlantic/Canary",
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(date);
    const read = (type) => parts.find((part) => part.type === type)?.value;
    const days = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
    const day = days[read("weekday")];
    const minutes = Number(read("hour")) * 60 + Number(read("minute"));
    if (day == null || !Number.isFinite(minutes)) throw new Error("fecha");
    return { day, minutes };
  } catch {
    return { day: date.getDay(), minutes: date.getHours() * 60 + date.getMinutes() };
  }
}

export function canaryDateISO(date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Atlantic/Canary",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function formatMinutes(total) {
  const hour = Math.floor(total / 60);
  const minute = total % 60;
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

export function openingInfo(schedule, now = canaryNow()) {
  if (!schedule?.known) {
    return { state: "unknown", label: "Horario sin interpretar", detail: schedule?.raw || "Sin horario" };
  }
  if (schedule.is24h) return { state: "open", label: "Abierta 24 h", detail: schedule.raw };
  const today = schedule.intervals[now.day] || [];
  const current = today.find(([start, end]) => now.minutes >= start && now.minutes < end);
  if (current) {
    const end = current[1];
    const label = end >= 1440 ? "Abierta hasta medianoche" : `Abierta · cierra a las ${formatMinutes(end)}`;
    return { state: "open", label, detail: schedule.raw };
  }
  const later = today.filter(([start]) => start > now.minutes).sort((a, b) => a[0] - b[0])[0];
  if (later) return { state: "closed", label: `Cerrada · abre a las ${formatMinutes(later[0])}`, detail: schedule.raw };
  return { state: "closed", label: "Cerrada ahora", detail: schedule.raw };
}

function marginLabel(code) {
  const value = String(code || "").trim().toUpperCase();
  if (value === "D") return "Margen derecho";
  if (value === "I") return "Margen izquierdo";
  return "";
}

export function normalizeStation(raw) {
  const municipality = cleanSpace(raw.Municipio);
  const zone = zoneOf(municipality);
  const family = brandFamily(raw["Rótulo"]);
  const prices = {};
  for (const fuel of ALL_FUELS) prices[fuel.id] = parsePrice(raw[fuel.api]);
  const lat = parseNumber(raw.Latitud);
  const lng = parseNumber(raw["Longitud (WGS84)"]);
  return {
    id: String(raw.IDEESS || "").trim(),
    name: cleanLabel(raw["Rótulo"] || "Estación"),
    address: cleanLabel(raw["Dirección"] || ""),
    locality: prettyPlace(raw.Localidad || ""),
    municipality,
    municipalityPretty: prettyMuni(municipality),
    cp: cleanSpace(raw["C.P."] || ""),
    lat,
    lng,
    marginLabel: marginLabel(raw.Margen),
    schedule: parseSchedule(raw.Horario),
    sale: cleanSpace(raw["Tipo Venta"] || ""),
    brandFamily: family,
    brandColor: brandMeta(family).color,
    zone: zone.id,
    zoneLabel: zone.label,
    prices,
  };
}

export function normalizePayload(json) {
  const list = Array.isArray(json?.ListaEESSPrecio) ? json.ListaEESSPrecio : [];
  const byId = new Map();
  for (const raw of list) {
    if (!isTenerifeRaw(raw)) continue;
    const station = normalizeStation(raw);
    if (!station.id || station.lat == null || station.lng == null) continue;
    if (!inTenerifeBox(station.lat, station.lng)) continue;
    byId.set(station.id, station);
  }
  const stations = [...byId.values()].sort(
    (a, b) => a.municipalityPretty.localeCompare(b.municipalityPretty, "es") || a.name.localeCompare(b.name, "es"),
  );
  return {
    updatedLabel: cleanSpace(json?.Fecha || ""),
    updatedAt: Date.now(),
    stations,
  };
}

export function haversine(latA, lngA, latB, lngB) {
  const radius = 6371;
  const dLat = ((latB - latA) * Math.PI) / 180;
  const dLng = ((lngB - lngA) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((latA * Math.PI) / 180) * Math.cos((latB * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * radius * Math.asin(Math.min(1, Math.sqrt(a)));
}

export function filterStations(stations, query) {
  const text = query.query.trim().toLowerCase();
  const now = canaryNow();
  return stations.filter((station) => {
    if (query.zone !== "todas" && station.zone !== query.zone) return false;
    if (query.municipality !== "todas" && station.municipality !== query.municipality) return false;
    if (query.brand !== "todas" && station.brandFamily !== query.brand) return false;
    if (query.only24h && !station.schedule.is24h) return false;
    if (query.onlyOpen && openingInfo(station.schedule, now).state !== "open") return false;
    const price = station.prices[query.fuel];
    if (price == null) return false;
    if (query.priceCap != null && price > query.priceCap + 1e-9) return false;
    if (text) {
      const blob = [
        station.name,
        station.address,
        station.locality,
        station.municipality,
        station.municipalityPretty,
        station.brandFamily,
        brandMeta(station.brandFamily).label,
        station.zoneLabel,
      ]
        .join(" ")
        .toLowerCase();
      if (!blob.includes(text)) return false;
    }
    return true;
  });
}

export function orderStations(stations, query) {
  const list = stations.map((station) => ({
    ...station,
    distance:
      query.pos && station.lat != null
        ? haversine(query.pos.lat, query.pos.lng, station.lat, station.lng)
        : null,
  }));
  list.sort((a, b) => {
    if (query.sort === "nombre") return a.name.localeCompare(b.name, "es");
    if (query.sort === "distancia" && query.pos) {
      return a.distance - b.distance || a.prices[query.fuel] - b.prices[query.fuel];
    }
    return a.prices[query.fuel] - b.prices[query.fuel] || a.name.localeCompare(b.name, "es");
  });
  return list;
}

export function average(values) {
  const numbers = values.filter((value) => value != null && !Number.isNaN(value));
  if (!numbers.length) return null;
  return numbers.reduce((sum, value) => sum + value, 0) / numbers.length;
}

export function summarize(stations, fuelId) {
  const prices = stations
    .map((station) => station.prices[fuelId])
    .filter((price) => price != null)
    .sort((a, b) => a - b);
  if (!prices.length) return null;
  const mid = Math.floor(prices.length / 2);
  const median = prices.length % 2 ? prices[mid] : (prices[mid - 1] + prices[mid]) / 2;
  const min = prices[0];
  const max = prices[prices.length - 1];
  return {
    count: prices.length,
    min,
    max,
    avg: average(prices),
    median,
    spread: max - min,
  };
}

export function groupPrices(stations, fuelId, keyFn) {
  const groups = new Map();
  for (const station of stations) {
    const price = station.prices[fuelId];
    if (price == null) continue;
    const key = keyFn(station);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(price);
  }
  return [...groups.entries()]
    .map(([key, prices]) => ({
      key,
      count: prices.length,
      avg: average(prices),
      min: Math.min(...prices),
    }))
    .sort((a, b) => a.avg - b.avg);
}

export function modePrice(stations, fuelId) {
  const counts = new Map();
  for (const station of stations) {
    const price = station.prices[fuelId];
    if (price == null) continue;
    const key = Math.round(price * 1000);
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  let best = null;
  let count = 0;
  for (const [key, total] of counts) {
    if (total > count) {
      best = key / 1000;
      count = total;
    }
  }
  return { price: best, count };
}

export function percentileCheaper(stations, fuelId, price) {
  const prices = stations.map((station) => station.prices[fuelId]).filter((value) => value != null);
  if (!prices.length || price == null) return null;
  const higher = prices.filter((value) => value > price + 1e-9).length;
  return Math.round((higher / prices.length) * 100);
}

export function colorForPrice(price, min, max) {
  if (price == null || min == null || max == null || max === min) return "hsl(174 62% 46%)";
  const ratio = Math.min(1, Math.max(0, (price - min) / (max - min)));
  const hue = 164 + (14 - 164) * ratio;
  return `hsl(${hue.toFixed(1)} 72% ${48 - ratio * 6}%)`;
}

export function formatPrice(value) {
  if (value == null || Number.isNaN(value)) return "—";
  return `${new Intl.NumberFormat("es-ES", { minimumFractionDigits: 3, maximumFractionDigits: 3 }).format(value)} €`;
}

export function formatPriceShort(value) {
  if (value == null || Number.isNaN(value)) return "—";
  return new Intl.NumberFormat("es-ES", { minimumFractionDigits: 3, maximumFractionDigits: 3 }).format(value);
}

export function formatMoney(value) {
  if (value == null || Number.isNaN(value)) return "—";
  return new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" }).format(value);
}

export function formatCents(delta) {
  if (delta == null || Number.isNaN(delta)) return "—";
  const cents = delta * 100;
  if (Math.abs(cents) < 0.05) return "igual";
  const body = Math.abs(cents).toFixed(1).replace(".", ",");
  return `${cents > 0 ? "+" : "−"}${body} cént.`;
}

export function formatDistance(km) {
  if (km == null || Number.isNaN(km)) return "";
  if (km < 1) return `${Math.round(km * 1000)} m`;
  const digits = km < 10 ? 1 : 0;
  return `${km.toFixed(digits).replace(".", ",")} km`;
}

export function formatDay(iso) {
  const [year, month, day] = iso.split("-").map(Number);
  return new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short" }).format(new Date(year, month - 1, day));
}

export function mapsUrl(lat, lng) {
  return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
}

export function resolveScope(state) {
  if (state.municipality !== "todas") {
    return { type: "muni", id: state.municipality, label: prettyMuni(state.municipality) };
  }
  if (state.zone !== "todas") {
    const zone = ZONES.find((item) => item.id === state.zone);
    return { type: "zone", id: state.zone, label: zone?.label || "Zona" };
  }
  return { type: "island", id: "isla", label: "Tenerife" };
}

export function historyMatchesFilters(state) {
  return state.brand === "todas" && !state.only24h && !state.onlyOpen && !state.query.trim() && state.priceCap == null;
}

export function fromMilli(value) {
  return value == null ? null : value / 1000;
}

function historyNode(history, fuelId, scope) {
  if (!history) return null;
  if (scope.type === "island") return history.island?.[fuelId] || null;
  if (scope.type === "zone") return history.zones?.[scope.id]?.[fuelId] || null;
  if (scope.type === "muni") return history.municipalities?.[scope.id]?.[fuelId] || null;
  return null;
}

export function seriesFromHistory(history, fuelId, scope, todayPoint = null) {
  const node = historyNode(history, fuelId, scope);
  if (!node?.avg?.length || !history?.dates?.length) return null;
  const dates = history.dates.slice();
  const avg = node.avg.map(fromMilli);
  const min = node.min.map(fromMilli);
  const max = node.max.map(fromMilli);
  const today = canaryDateISO();
  if (todayPoint && dates.at(-1) !== today) {
    dates.push(today);
    avg.push(todayPoint.avg);
    min.push(todayPoint.min);
    max.push(todayPoint.max);
  }
  return { dates, avg, min, max };
}

export function stationsInScope(stations, scope) {
  if (scope.type === "zone") return stations.filter((station) => station.zone === scope.id);
  if (scope.type === "muni") return stations.filter((station) => station.municipality === scope.id);
  return stations;
}

export function trendDelta(values, windowSize = 7) {
  const recent = [];
  values.forEach((value, index) => {
    if (value != null) recent.push({ value, index });
  });
  if (recent.length < windowSize + 3) return null;
  const last = recent.slice(-windowSize);
  const previous = recent.slice(-(windowSize * 2), -windowSize);
  if (previous.length < 4 || last.length < 4) return null;
  const before = average(previous.map((item) => item.value));
  const current = average(last.map((item) => item.value));
  return { previous: before, current, delta: current - before };
}

export function stationHistory(history, station, fuelId) {
  const values = history?.stations?.[station.id]?.[fuelId];
  if (!values || !history?.dates) return null;
  const dates = history.dates.slice();
  const series = values.map(fromMilli);
  const today = canaryDateISO();
  const live = station.prices[fuelId];
  if (live == null) return { dates, values: series };
  if (dates.at(-1) !== today) {
    dates.push(today);
    series.push(live);
  } else {
    series[series.length - 1] = live;
  }
  return { dates, values: series };
}

export function bestWithin(stations, fuelId, pos, radiusKm) {
  if (!pos) return null;
  let best = null;
  for (const station of stations) {
    const price = station.prices[fuelId];
    if (price == null) continue;
    const distance = haversine(pos.lat, pos.lng, station.lat, station.lng);
    if (distance > radiusKm) continue;
    if (!best || price < best.price || (price === best.price && distance < best.distance)) {
      best = { station, price, distance };
    }
  }
  return best;
}

export function histogram(stations, fuelId) {
  const prices = stations.map((station) => station.prices[fuelId]).filter((price) => price != null);
  if (!prices.length) return [];
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const span = Math.max(1, Math.round((max - min) * 100));
  const size = span > 18 ? 2 : 1;
  const start = Math.floor((min * 100) / size) * size;
  const end = Math.max(start + size, Math.ceil((max * 100) / size) * size);
  const bins = [];
  for (let cents = start; cents < end; cents += size) {
    bins.push({
      label: (cents / 100).toLocaleString("es-ES", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
      count: 0,
    });
  }
  for (const price of prices) {
    let index = Math.floor((price * 100 - start) / size);
    index = Math.min(bins.length - 1, Math.max(0, index));
    bins[index].count += 1;
  }
  return bins;
}

export function buildInsights(stations, fuel, scopeLabel) {
  const stats = summarize(stations, fuel.id);
  if (!stats) return [];
  const cheapest = stations.filter((station) => station.prices[fuel.id] === stats.min);
  const names = cheapest
    .slice(0, 2)
    .map((station) => `${station.name} (${station.municipalityPretty})`)
    .join(" y ");
  const lines = [];
  if (cheapest.length === 1) {
    lines.push(
      `${names} marca el mínimo de ${fuel.label.toLowerCase()} en ${scopeLabel}: ${formatPrice(stats.min)}. Está ${formatCents(stats.min - stats.avg)} respecto a la media (${formatPrice(stats.avg)}).`,
    );
  } else {
    lines.push(
      `Hay ${cheapest.length} estaciones empatadas en el mínimo de ${fuel.label.toLowerCase()} (${formatPrice(stats.min)}): ${names}.`,
    );
  }
  lines.push(
    `Entre la más barata y la más cara hay ${formatCents(stats.spread).replace(/\.$/, "")}. En un depósito de 50 litros son ${formatMoney(stats.spread * 50)}.`,
  );
  const repeated = modePrice(stations, fuel.id);
  if (repeated.price != null && repeated.count >= 4) {
    lines.push(`El precio que más se repite es ${formatPrice(repeated.price)}, en ${repeated.count} estaciones.`);
  }
  const close = stations.filter((station) => station.prices[fuel.id] != null && station.prices[fuel.id] - stats.min <= 0.01).length;
  if (close > 1) {
    lines.push(`${close} estaciones están a un céntimo o menos del mínimo.`);
  }
  return lines.slice(0, 4);
}
