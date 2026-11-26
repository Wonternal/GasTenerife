import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { HISTORY_FUELS, ZONES, average, normalizePayload, parseSchedule } from "../js/domain.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outDir = path.join(root, "data");
const base = "https://sedeaplicaciones.minetur.gob.es/ServiciosRESTCarburantes/PreciosCarburantes";
const daysBack = 27;

function formatApi(date) {
  const dd = String(date.getDate()).padStart(2, "0");
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  return `${dd}-${mm}-${date.getFullYear()}`;
}

function formatIso(date) {
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${mm}-${dd}`;
}

function toMilli(value) {
  return value == null || Number.isNaN(value) ? null : Math.round(value * 1000);
}

async function getJson(url) {
  let lastError;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const response = await fetch(url, {
        signal: AbortSignal.timeout(40000),
        headers: {
          Accept: "application/json,text/plain,*/*",
          "User-Agent": "GasTenerife/1.0 (observatorio de precios de Tenerife)",
        },
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const text = (await response.text()).replace(/^\uFEFF/, "");
      return JSON.parse(text);
    } catch (error) {
      lastError = error;
      await new Promise((resolve) => setTimeout(resolve, 400 * attempt));
    }
  }
  throw lastError;
}

async function mapPool(items, limit, task) {
  const output = new Array(items.length);
  let cursor = 0;
  async function worker() {
    while (cursor < items.length) {
      const index = cursor;
      cursor += 1;
      output[index] = await task(items[index], index);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, () => worker()));
  return output;
}

function blankSeries() {
  return { avg: [], min: [], max: [], n: [] };
}

function pushAligned(node, prices) {
  while (node.avg.length < dates.length - 1) {
    node.avg.push(null);
    node.min.push(null);
    node.max.push(null);
    node.n.push(0);
  }
  pushStats(node, prices);
}

function pushStats(node, prices) {
  if (!prices.length) {
    node.avg.push(null);
    node.min.push(null);
    node.max.push(null);
    node.n.push(0);
    return;
  }
  node.avg.push(toMilli(average(prices)));
  node.min.push(toMilli(Math.min(...prices)));
  node.max.push(toMilli(Math.max(...prices)));
  node.n.push(prices.length);
}

function ensureNode(bucket, key, fuel) {
  if (!bucket[key]) bucket[key] = {};
  if (!bucket[key][fuel]) bucket[key][fuel] = blankSeries();
  return bucket[key][fuel];
}

const samples = [
  "L-D: 24H",
  "L-D: 06:00-22:00",
  "L-V: 07:30-19:30; S-D: 07:30-14:00 y 15:00-19:30",
  "L-D: 06:00-00:00",
  "L: 24H",
];
for (const sample of samples) {
  const parsed = parseSchedule(sample);
  if (!parsed.known) throw new Error(`Horario no interpretado: ${sample}`);
}

const today = new Date();
today.setHours(12, 0, 0, 0);
const past = [];
for (let offset = daysBack; offset >= 1; offset -= 1) {
  const date = new Date(today);
  date.setDate(today.getDate() - offset);
  past.push(date);
}

console.log("Descargando precios actuales de la provincia…");
const currentJson = await getJson(`${base}/EstacionesTerrestres/FiltroProvincia/38`);
const current = normalizePayload(currentJson);
if (!current.stations.length) throw new Error("La respuesta actual no trae estaciones de Tenerife");
console.log(`${current.stations.length} estaciones en Tenerife · ${current.updatedLabel}`);
console.log(current.stations.slice(0, 6).map((station) => `${station.name} · ${station.municipalityPretty}`).join("\n"));

const unknown = current.stations.filter((station) => !station.schedule.known);
console.log(`Horarios interpretados: ${current.stations.length - unknown.length}/${current.stations.length}`);
if (unknown.length) console.log(unknown.slice(0, 8).map((station) => station.schedule.raw).join(" | "));

console.log(`Descargando histórico de ${past.length} días…`);
const fetched = await mapPool(past, 4, async (date) => {
  const stamp = formatApi(date);
  try {
    const json = await getJson(`${base}/EstacionesTerrestresHist/FiltroProvincia/${stamp}/38`);
    const pack = normalizePayload(json);
    if (!pack.stations.length) throw new Error("vacío");
    process.stdout.write(`  ${stamp} ${pack.stations.length}\n`);
    return { iso: formatIso(date), stations: pack.stations };
  } catch (error) {
    console.warn(`  Día omitido ${stamp}: ${error.message}`);
    return null;
  }
});

const timeline = fetched.filter(Boolean);
timeline.push({ iso: formatIso(today), stations: current.stations });
timeline.sort((a, b) => a.iso.localeCompare(b.iso));
if (timeline.length < 2) throw new Error("No hay suficiente histórico para construir la serie");

const dates = [];
const island = Object.fromEntries(HISTORY_FUELS.map((fuel) => [fuel, blankSeries()]));
const zones = {};
const municipalities = {};
const leaders = Object.fromEntries(HISTORY_FUELS.map((fuel) => [fuel, []]));
const stationSeries = new Map();

for (const day of timeline) {
  dates.push(day.iso);
  for (const [id, record] of stationSeries) {
    for (const fuel of HISTORY_FUELS) record[fuel].push(null);
  }
  const grouped = Object.fromEntries(HISTORY_FUELS.map((fuel) => [fuel, { all: [], zone: {}, muni: {}, leader: null }]));
  for (const station of day.stations) {
    if (!stationSeries.has(station.id)) {
      const record = {};
      for (const fuel of HISTORY_FUELS) record[fuel] = Array(dates.length).fill(null);
      stationSeries.set(station.id, record);
    }
    const record = stationSeries.get(station.id);
    for (const fuel of HISTORY_FUELS) {
      const price = station.prices[fuel];
      record[fuel][dates.length - 1] = toMilli(price);
      if (price == null) continue;
      const bag = grouped[fuel];
      bag.all.push(price);
      (bag.zone[station.zone] ||= []).push(price);
      (bag.muni[station.municipality] ||= []).push(price);
      if (!bag.leader || price < bag.leader.price) {
        bag.leader = { price, id: station.id, name: station.name, municipality: station.municipalityPretty };
      }
    }
  }
  for (const fuel of HISTORY_FUELS) {
    const bag = grouped[fuel];
    pushStats(island[fuel], bag.all);
    leaders[fuel].push(
      bag.leader
        ? { id: bag.leader.id, name: bag.leader.name, municipality: bag.leader.municipality, price: toMilli(bag.leader.price) }
        : null,
    );
    for (const zone of ZONES) pushStats(ensureNode(zones, zone.id, fuel), bag.zone[zone.id] || []);
    for (const [municipality, prices] of Object.entries(bag.muni)) {
        pushAligned(ensureNode(municipalities, municipality, fuel), prices);
      }
  }
}

for (const bucket of [zones, municipalities]) {
  for (const key of Object.keys(bucket)) {
    for (const fuel of HISTORY_FUELS) {
      const node = bucket[key][fuel];
      if (!node) continue;
      while (node.avg.length < dates.length) pushStats(node, []);
    }
  }
}

fs.mkdirSync(outDir, { recursive: true });
const snapshot = {
  updatedLabel: current.updatedLabel,
  updatedAt: new Date().toISOString(),
  stationCount: current.stations.length,
  stations: current.stations,
};
const stationsOut = {};
for (const [id, record] of stationSeries) stationsOut[id] = record;
const history = {
  generated: new Date().toISOString(),
  dates,
  fuels: HISTORY_FUELS,
  island,
  zones,
  municipalities,
  leaders,
  stations: stationsOut,
};
fs.writeFileSync(path.join(outDir, "snapshot.json"), JSON.stringify(snapshot));
fs.writeFileSync(path.join(outDir, "history.json"), JSON.stringify(history));
console.log(`Listo: ${dates.length} días, ${Object.keys(stationsOut).length} estaciones en el histórico.`);
console.log(`snapshot ${fs.statSync(path.join(outDir, "snapshot.json")).size} bytes`);
console.log(`history ${fs.statSync(path.join(outDir, "history.json")).size} bytes`);
