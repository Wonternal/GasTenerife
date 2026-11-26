import { fetchLive, loadHistory, loadSnapshot, peekCache } from "./api.js";
import { createMap } from "./map.js";
import { loadPrefs, savePrefs } from "./storage.js";
import {
  analysisModel,
  esc,
  renderAnalysis,
  renderCompare,
  renderDrawer as drawerHtml,
  renderFavorites,
  renderKpis,
  renderLegend,
  renderList,
  renderListMeta,
  renderSavings,
} from "./views.js";
import {
  ALL_FUELS,
  brandMeta,
  canaryDateISO,
  canaryNow,
  filterStations,
  formatDay,
  formatPrice,
  fromMilli,
  FUELS,
  fuelById,
  haversine,
  historyMatchesFilters,
  mapsUrl,
  orderStations,
  PLACES,
  resolveScope,
  seriesFromHistory,
  stationsInScope,
  summarize,
  trendDelta,
  ZONES,
  zoneOf,
} from "./domain.js";

const prefs = loadPrefs();
const state = {
  stations: [],
  byId: new Map(),
  history: null,
  updatedLabel: "",
  source: "",
  fuel: FUELS.some((fuel) => fuel.id === prefs.fuel) ? prefs.fuel : "g95",
  zone: "todas",
  municipality: "todas",
  brand: "todas",
  only24h: false,
  onlyOpen: false,
  query: "",
  priceCap: null,
  sort: "precio",
  pos: null,
  selectedId: null,
  compareIds: [],
  view: "mapa",
  favorites: prefs.favorites.slice(),
  watches: { ...prefs.watches },
  days: 28,
  calcTouched: prefs.calc.consumption != null,
};

let mapApi = null;
let listedOnce = false;
let didFit = false;
let toastTimer = 0;
let analysisSig = "";
let posSig = "";
let sheetDrag = false;
const $ = (id) => document.getElementById(id);

const els = {};

function cacheElements() {
  const ids = [
    "topbar", "fuels", "status", "refresh", "theme", "map", "search", "zone", "muni", "brand",
    "only24", "onlyOpen", "cap", "cap-label", "place", "kpis", "legend", "list-meta", "lista",
    "filters", "drawer", "compare", "sheet-analisis", "analysis", "sheet-ahorro", "calc-form",
    "liters", "liters-out", "km", "km-out", "consumption", "calc-ref", "calc-station-label",
    "calc-station", "calc-out", "sheet-favoritos", "fav-root", "toast", "boot", "boot-msg",
  ];
  for (const id of ids) els[id.replace(/-([a-z])/g, (_, letter) => letter.toUpperCase())] = $(id);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function toast(message) {
  els.toast.textContent = message;
  els.toast.classList.add("is-on");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => els.toast.classList.remove("is-on"), 3200);
}

function persist() {
  savePrefs({
    theme: document.documentElement.dataset.theme || "dark",
    fuel: state.fuel,
    favorites: state.favorites,
    watches: state.watches,
    calc: {
      liters: Number(els.liters.value) || 50,
      kmWeek: Number(els.km.value) || 0,
      consumption: state.calcTouched ? Number(els.consumption.value) : null,
      reference: els.calcRef.value,
      stationId: els.calcStation.value,
    },
  });
}

function queryState() {
  return {
    fuel: state.fuel,
    zone: state.zone,
    municipality: state.municipality,
    brand: state.brand,
    only24h: state.only24h,
    onlyOpen: state.onlyOpen,
    query: state.query,
    priceCap: state.priceCap,
    sort: state.sort,
    pos: state.pos,
  };
}

function currentModel() {
  const filtered = orderStations(filterStations(state.stations, queryState()), queryState());
  return {
    filtered,
    stats: summarize(filtered, state.fuel),
    fuel: fuelById(state.fuel),
    now: canaryNow(),
  };
}

function applyHash() {
  const raw = location.hash.replace(/^#/, "");
  if (!raw) return;
  const [path, qs] = raw.split("?");
  if (["mapa", "analisis", "ahorro", "guardadas"].includes(path)) state.view = path;
  if (!qs) return;
  const params = new URLSearchParams(qs);
  const fuel = params.get("fuel");
  if (FUELS.some((item) => item.id === fuel)) state.fuel = fuel;
  const zone = params.get("zona");
  if (!zone || zone === "todas" || ZONES.some((item) => item.id === zone) || zone === "resto") state.zone = zone || state.zone;
  if (params.has("muni")) state.municipality = params.get("muni") || "todas";
  if (params.has("marca")) state.brand = params.get("marca") || "todas";
  if (params.has("q")) state.query = params.get("q") || "";
  if (params.has("estacion")) state.selectedId = params.get("estacion") || null;
  const sort = params.get("orden");
  if (sort === "precio" || sort === "distancia" || sort === "nombre") state.sort = sort;
}

function writeHash() {
  const params = new URLSearchParams();
  if (state.fuel !== "g95") params.set("fuel", state.fuel);
  if (state.zone !== "todas") params.set("zona", state.zone);
  if (state.municipality !== "todas") params.set("muni", state.municipality);
  if (state.brand !== "todas") params.set("marca", state.brand);
  if (state.query) params.set("q", state.query);
  if (state.sort !== "precio") params.set("orden", state.sort);
  if (state.selectedId && state.view === "mapa") params.set("estacion", state.selectedId);
  const qs = params.toString();
  const next = `#${state.view}${qs ? `?${qs}` : ""}`;
  if (location.hash !== next) history.replaceState(null, "", next);
}

function buildFuelSwitch() {
  els.fuels.innerHTML = FUELS.map(
    (fuel) =>
      `<button type="button" class="fuel" data-act="fuel" data-fuel="${fuel.id}" title="${esc(fuel.label)}" style="--fuel:${fuel.color}"><i></i>${esc(fuel.short)}</button>`,
  ).join("");
}

function fillMunicipalities() {
  const zones = state.zone === "todas" ? ZONES : ZONES.filter((zone) => zone.id === state.zone);
  const present = new Map();
  for (const station of state.stations) present.set(station.municipality, station.municipalityPretty);
  let html = `<option value="todas">Todos los municipios</option>`;
  for (const zone of zones) {
    const names = zone.municipalities
      .filter((name) => present.has(name))
      .sort((a, b) => present.get(a).localeCompare(present.get(b), "es"));
    if (!names.length) continue;
    html += `<optgroup label="${esc(zone.label)}">`;
    for (const name of names) html += `<option value="${esc(name)}">${esc(present.get(name))}</option>`;
    html += `</optgroup>`;
  }
  const known = new Set(ZONES.flatMap((zone) => zone.municipalities));
  const resto = [...present.keys()].filter((name) => !known.has(name));
  if (resto.length && (state.zone === "todas" || state.zone === "resto")) {
    html += `<optgroup label="Otras">`;
    for (const name of resto.sort((a, b) => present.get(a).localeCompare(present.get(b), "es"))) {
      html += `<option value="${esc(name)}">${esc(present.get(name))}</option>`;
    }
    html += `</optgroup>`;
  }
  els.muni.innerHTML = html;
  const wanted = state.municipality;
  const valid = [...els.muni.options].some((option) => option.value === wanted);
  state.municipality = valid ? wanted : "todas";
  els.muni.value = state.municipality;
}

function fillBrands() {
  const counts = new Map();
  for (const station of state.stations) counts.set(station.brandFamily, (counts.get(station.brandFamily) || 0) + 1);
  const ids = [...counts.keys()].sort((a, b) => counts.get(b) - counts.get(a) || a.localeCompare(b, "es"));
  let html = `<option value="todas">Todas las enseñas</option>`;
  for (const id of ids) html += `<option value="${esc(id)}">${esc(brandMeta(id).label)} (${counts.get(id)})</option>`;
  els.brand.innerHTML = html;
  state.brand = ids.includes(state.brand) || state.brand === "todas" ? state.brand : "todas";
  els.brand.value = state.brand;
}

function fillCalcStations() {
  const current = els.calcStation.value || prefs.calc.stationId;
  const options = state.stations
    .slice()
    .sort((a, b) => a.municipalityPretty.localeCompare(b.municipalityPretty, "es") || a.name.localeCompare(b.name, "es"));
  els.calcStation.innerHTML =
    `<option value="">Elige una estación</option>` +
    options.map((station) => `<option value="${esc(station.id)}">${esc(station.municipalityPretty)} · ${esc(station.name)}</option>`).join("");
  if (current && state.byId.has(current)) els.calcStation.value = current;
}

function ensureRestoZone() {
  if (!state.stations.some((station) => station.zone === "resto")) return;
  if ([...els.zone.options].some((option) => option.value === "resto")) return;
  const option = document.createElement("option");
  option.value = "resto";
  option.textContent = "Resto de la isla";
  els.zone.append(option);
}

function syncTopSpace() {
  const bottom = els.topbar.getBoundingClientRect().bottom;
  document.documentElement.style.setProperty("--top-space", `${Math.ceil(bottom + 10)}px`);
}

function syncSlider() {
  const stats = summarize(state.stations, state.fuel);
  if (!stats) return;
  const min = Math.round(stats.min * 1000);
  const max = Math.max(min + 1, Math.round(stats.max * 1000));
  els.cap.min = String(min);
  els.cap.max = String(max);
  const value = state.priceCap == null ? max : Math.round(state.priceCap * 1000);
  els.cap.value = String(Math.min(max, Math.max(min, value)));
  els.capLabel.textContent = state.priceCap == null ? "Sin tope de precio" : `Hasta ${formatPrice(state.priceCap)}`;
}

function updateChromeState() {
  if (document.activeElement !== els.search) els.search.value = state.query;
  if ([...els.zone.options].some((option) => option.value === state.zone)) els.zone.value = state.zone;
  if ([...els.muni.options].some((option) => option.value === state.municipality)) els.muni.value = state.municipality;
  if ([...els.brand.options].some((option) => option.value === state.brand)) els.brand.value = state.brand;
  els.only24.checked = state.only24h;
  els.onlyOpen.checked = state.onlyOpen;
  document.querySelectorAll("[data-act='sort']").forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.sort === state.sort));
  });
  document.querySelectorAll("[data-act='fuel']").forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.fuel === state.fuel));
  });
  document.querySelectorAll("[data-nav]").forEach((button) => {
    button.setAttribute("aria-current", button.dataset.nav === state.view ? "page" : "false");
  });
  document.body.dataset.view = state.view;
  const locate = document.querySelector("[data-act='locate']");
  if (locate) {
    const on = Boolean(state.pos);
    locate.setAttribute("aria-pressed", String(on));
    locate.setAttribute("aria-label", on ? "Quitar ubicación" : "Usar mi ubicación");
    const label = locate.querySelector("span");
    if (label) label.textContent = on ? state.pos.label || "Ubicación activa" : "Mi ubicación";
  }
  els.sheetAnalisis.hidden = state.view !== "analisis";
  els.sheetAhorro.hidden = state.view !== "ahorro";
  els.sheetFavoritos.hidden = state.view !== "guardadas";
  syncSlider();
  const drops = countDrops();
  document.querySelectorAll("[data-badge]").forEach((badge) => {
    badge.hidden = drops === 0;
    badge.textContent = String(drops);
  });
}

function countDrops() {
  let total = 0;
  for (const id of state.favorites) {
    const then = state.watches[id]?.prices?.[state.fuel];
    const now = state.byId.get(id)?.prices?.[state.fuel];
    if (then != null && now != null && now < then - 0.0005) total += 1;
  }
  return total;
}

function dockTrend() {
  if (!state.history) return null;
  const exact = historyMatchesFilters(state);
  const scope = exact ? resolveScope(state) : { type: "island", id: "isla", label: "La isla" };
  const today = exact ? summarize(stationsInScope(state.stations, scope), state.fuel) : null;
  const series = seriesFromHistory(state.history, state.fuel, scope, today);
  const trend = series ? trendDelta(series.avg) : null;
  return trend ? { ...trend, scope: scope.label } : null;
}

function syncMap(model) {
  if (!mapApi) return;
  for (const station of model.filtered) station._listedPrice = station.prices[state.fuel];
  mapApi.setData(model.filtered, {
    fuel: state.fuel,
    min: model.stats?.min ?? 0,
    max: model.stats?.max ?? 1,
    cheapIds: model.filtered
      .slice()
      .sort((a, b) => a.prices[state.fuel] - b.prices[state.fuel])
      .slice(0, 3)
      .map((station) => station.id),
    selectedId: state.selectedId,
    theme: document.documentElement.dataset.theme || "dark",
  });
  const signature = state.pos ? `${state.pos.lat.toFixed(5)},${state.pos.lng.toFixed(5)}` : "";
  if (signature !== posSig) {
    posSig = signature;
    mapApi.setUser(state.pos);
  }
}

function renderDrawer(model) {
  const listed = model.filtered.find((station) => station.id === state.selectedId);
  const station = listed || (state.selectedId ? state.byId.get(state.selectedId) : null);
  document.body.classList.toggle("detail-open", Boolean(station) && state.view === "mapa");
  if (!station || state.view !== "mapa") {
    els.drawer.hidden = true;
    els.drawer.innerHTML = "";
    return;
  }
  const islandStats = {};
  for (const fuel of ALL_FUELS) islandStats[fuel.id] = summarize(state.stations, fuel.id);
  const rank = model.filtered.findIndex((item) => item.id === station.id) + 1;
  const previous = els.drawer.querySelector(".drawer-body")?.scrollTop || 0;
  els.drawer.hidden = false;
  els.drawer.innerHTML = drawerHtml(station, {
    fuel: model.fuel,
    now: model.now,
    rank: rank || null,
    compared: model.filtered,
    history: state.history,
    allFuels: ALL_FUELS,
    islandStats,
    favorites: state.favorites,
    compareIds: state.compareIds,
    hiddenByFilter: rank === 0,
    pos: state.pos,
    watch: state.watches[station.id],
    maps: mapsUrl(station.lat, station.lng),
  });
  const body = els.drawer.querySelector(".drawer-body");
  if (body) body.scrollTop = previous;
}

function renderCompareBar() {
  const stations = state.compareIds.map((id) => state.byId.get(id)).filter(Boolean);
  els.compare.hidden = stations.length === 0;
  els.compare.innerHTML = stations.length ? renderCompare(stations, state.fuel) : "";
}

function buildZoneSeries() {
  if (!state.history?.dates || state.zone !== "todas" || state.municipality !== "todas") return null;
  const today = canaryDateISO();
  const append = state.history.dates.at(-1) !== today;
  const labels = state.history.dates.map(formatDay);
  if (append) labels.push(formatDay(today));
  const palette = { metro: "#ff8a3d", norte: "#2bb8c9", sur: "#b48cff", este: "#7ddea5", resto: "#93a4b8" };
  const series = [];
  for (const zone of ZONES) {
    const node = state.history.zones?.[zone.id]?.[state.fuel];
    if (!node?.avg) continue;
    const values = node.avg.map(fromMilli);
    if (append) values.push(summarize(state.stations.filter((station) => station.zone === zone.id), state.fuel)?.avg ?? null);
    series.push({ name: zone.label, color: palette[zone.id] || "#93a4b8", values, width: 2.2 });
  }
  if (series.length < 2) return null;
  const start = Math.max(0, labels.length - state.days);
  return {
    labels: labels.slice(start),
    series: series.map((item) => ({ ...item, values: item.values.slice(start) })),
  };
}

function renderAnalysisView(model) {
  const signature = [
    state.fuel,
    state.zone,
    state.municipality,
    state.brand,
    state.only24h,
    state.onlyOpen,
    state.query,
    state.priceCap,
    state.days,
    state.updatedLabel,
    state.history?.dates?.length || 0,
    model.filtered.length,
  ].join("|");
  if (signature === analysisSig && els.analysis.childElementCount) return;
  analysisSig = signature;
  const exact = historyMatchesFilters(state);
  const visible = resolveScope(state);
  const historyScope = exact ? visible : { type: "island", id: "isla", label: "Tenerife" };
  const today = exact ? summarize(stationsInScope(state.stations, historyScope), state.fuel) : null;
  const series = seriesFromHistory(state.history, state.fuel, historyScope, today);
  let label = visible.label;
  if (state.brand !== "todas") label += ` · ${brandMeta(state.brand).label}`;
  const note = exact
    ? "La serie histórica sigue esa misma selección."
    : "La serie histórica muestra Tenerife completa, porque un filtro de enseña, horario o texto no se puede reconstruir día a día.";
  const built = analysisModel({ stations: model.filtered, allStations: state.stations, fuel: model.fuel });
  renderAnalysis(els.analysis, {
    stations: model.filtered,
    fuel: model.fuel,
    scope: { ...visible, label },
    historyNote: note,
    series,
    zoneSeries: buildZoneSeries(),
    days: state.days,
    ...built,
  });
}

function renderSavingsView(model) {
  const liters = Number(els.liters.value) || 50;
  const kmWeek = Number(els.km.value) || 0;
  const consumption = Number(els.consumption.value) || model.fuel.consumption || 6.5;
  const byPrice = model.filtered.slice().sort((a, b) => a.prices[state.fuel] - b.prices[state.fuel]);
  const cheap = byPrice[0] || null;
  const expensive = byPrice.at(-1) || null;
  let reference = { price: model.stats?.avg ?? null, label: "la media", caption: "La media", detail: "Media de la lista actual" };
  if (els.calcRef.value === "cara") {
    reference = { price: model.stats?.max ?? null, label: "la más cara", caption: "La más cara", detail: expensive?.name || "Tope de la lista" };
  } else if (els.calcRef.value === "estacion") {
    const station = state.byId.get(els.calcStation.value);
    reference = {
      price: station?.prices?.[state.fuel] ?? null,
      label: station?.name || "esa estación",
      caption: "Tu estación",
      detail: station ? `${station.name} · ${station.municipalityPretty}` : "Elige una estación",
    };
  }
  let monthly = null;
  let yearly = null;
  if (kmWeek > 0 && cheap && reference.price != null) {
    const monthLiters = ((kmWeek * 52) / 12) * (consumption / 100);
    const amount = (reference.price - cheap.prices[state.fuel]) * monthLiters;
    if (amount > 0.01) {
      monthly = amount;
      yearly = amount * 12;
    }
  }
  els.litersOut.textContent = `${liters} L`;
  els.kmOut.textContent = `${kmWeek} km`;
  els.calcStationLabel.hidden = els.calcRef.value !== "estacion";
  els.calcOut.innerHTML = renderSavings({
    stats: model.stats,
    fuel: model.fuel,
    liters,
    cheap: cheap ? { station: cheap, price: cheap.prices[state.fuel] } : null,
    reference,
    monthly,
    yearly,
    nearby: state.pos ? [5, 8, 15].map((km) => ({ km, best: bestWithinSafe(km) })) : null,
    posLabel: state.pos ? state.pos.label || "tu ubicación" : "",
  });
}

function bestWithinSafe(km) {
  const found = stationsNear(km);
  return found;
}

function stationsNear(km) {
  if (!state.pos) return null;
  let best = null;
  for (const station of state.stations) {
    const price = station.prices[state.fuel];
    if (price == null) continue;
    const distance = haversine(state.pos.lat, state.pos.lng, station.lat, station.lng);
    if (distance > km) continue;
    if (!best || price < best.price || (price === best.price && distance < best.distance)) best = { station, price, distance };
  }
  return best;
}

function renderStatus() {
  const prefix = state.source === "live" ? "En directo" : state.source === "cache" ? "Copia del navegador" : "Copia de reserva";
  els.status.textContent = state.updatedLabel ? `${prefix} · ${state.updatedLabel}` : prefix;
}

function renderAll({ focus = false } = {}) {
  if (!state.stations.length) return;
  const model = currentModel();
  updateChromeState();
  renderStatus();
  els.kpis.innerHTML = renderKpis(model, dockTrend());
  els.legend.innerHTML = renderLegend(model);
  els.listMeta.innerHTML = renderListMeta(model, state);
  const scroll = els.lista.scrollTop;
  els.lista.innerHTML = renderList(model, state);
  els.lista.scrollTop = scroll;
  if (!listedOnce && model.filtered.length) {
    listedOnce = true;
    els.lista.classList.add("is-first");
    setTimeout(() => els.lista.classList.remove("is-first"), 900);
  }
  renderDrawer(model);
  renderCompareBar();
  if (state.view === "analisis") renderAnalysisView(model);
  if (state.view === "ahorro") renderSavingsView(model);
  if (state.view === "guardadas") els.favRoot.innerHTML = renderFavorites(state.favorites.map((id) => state.byId.get(id)).filter(Boolean), state);
  syncMap(model);
  writeHash();
  syncTopSpace();
  syncSheet();
  if (focus && state.selectedId) {
    mapApi?.focus(state.selectedId);
    revealListSelection();
  }
}

function ensureMap() {
  if (mapApi || !window.L) return;
  try {
    mapApi = createMap(els.map, { onSelect: (id) => selectStation(id, true) });
  } catch (error) {
    console.warn(error);
    toast("El mapa no se ha podido iniciar. El listado sigue disponible.");
  }
}

function publish(pack, source) {
  state.stations = pack.stations;
  state.byId = new Map(pack.stations.map((station) => [station.id, station]));
  state.updatedLabel = pack.updatedLabel || "";
  state.source = source;
  if (state.selectedId && !state.byId.has(state.selectedId)) state.selectedId = null;
  state.compareIds = state.compareIds.filter((id) => state.byId.has(id));
  ensureRestoZone();
  fillMunicipalities();
  fillBrands();
  if (els.calcStation.options.length <= 1) fillCalcStations();
  ensureMap();
  renderAll();
  if (!didFit && mapApi) {
    mapApi.fit(state.stations);
    didFit = true;
  }
}

function selectStation(id, pan = true) {
  if (!state.byId.has(id)) return;
  state.selectedId = id;
  state.view = "mapa";
  analysisSig = "";
  renderAll({ focus: pan });
}

function setFuel(id) {
  if (!FUELS.some((fuel) => fuel.id === id) || id === state.fuel) return;
  state.fuel = id;
  state.priceCap = null;
  analysisSig = "";
  if (!state.calcTouched) els.consumption.value = String(fuelById(id).consumption ?? 6.5);
  persist();
  renderAll();
}

function setSort(sort) {
  if (sort === "distancia" && !state.pos) {
    toast("Elige una ubicación para ordenar por cercanía");
    return;
  }
  state.sort = sort;
  renderAll();
}

function setView(view) {
  state.view = view;
  if (view !== "analisis") analysisSig = "";
  renderAll();
  if (view === "mapa") mapApi?.invalidate();
}

function clearFilters() {
  state.zone = "todas";
  state.municipality = "todas";
  state.brand = "todas";
  state.only24h = false;
  state.onlyOpen = false;
  state.query = "";
  state.priceCap = null;
  state.sort = state.pos ? state.sort : "precio";
  fillMunicipalities();
  analysisSig = "";
  renderAll();
  mapApi?.fit(state.stations);
}

function toggleFav(id) {
  const index = state.favorites.indexOf(id);
  if (index >= 0) {
    state.favorites.splice(index, 1);
    delete state.watches[id];
  } else {
    const station = state.byId.get(id);
    if (!station) return;
    state.favorites.push(id);
    state.watches[id] = { at: Date.now(), prices: { ...station.prices } };
    toast("Guardada. La próxima vez verás si el precio ha cambiado.");
  }
  persist();
  analysisSig = "";
  renderAll();
}

function toggleCompare(id) {
  const index = state.compareIds.indexOf(id);
  if (index >= 0) state.compareIds.splice(index, 1);
  else if (state.compareIds.length >= 3) toast("Puedes comparar hasta 3 estaciones");
  else state.compareIds.push(id);
  renderAll();
}

function resetWatch(id) {
  const station = state.byId.get(id);
  if (!station) return;
  state.watches[id] = { at: Date.now(), prices: { ...station.prices } };
  persist();
  toast("Referencia actualizada con el precio de hoy");
  renderAll();
}

function setPos(pos) {
  state.pos = pos;
  if (pos && state.sort === "precio") state.sort = "distancia";
  if (!pos && state.sort === "distancia") state.sort = "precio";
  renderAll();
  if (!mapApi) return;
  if (!pos) return;
  const nearest = orderStations(filterStations(state.stations, { ...queryState(), priceCap: null, query: "" }), {
    ...queryState(),
    sort: "distancia",
    pos,
  }).slice(0, 10);
  mapApi.fit(nearest.length ? nearest : state.stations);
}

function locateGps() {
  if (!navigator.geolocation) {
    toast("Este navegador no facilita la ubicación");
    return;
  }
  toast("Buscando tu ubicación…");
  navigator.geolocation.getCurrentPosition(
    (position) => {
      const pos = { lat: position.coords.latitude, lng: position.coords.longitude, label: "" };
      const far = haversine(pos.lat, pos.lng, 28.29, -16.55) > 80;
      setPos(pos);
      toast(far ? "Estás lejos de Tenerife. Las distancias se calculan igual." : "Ubicación lista");
    },
    () => toast("No se ha podido usar el GPS"),
    { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
  );
}

async function shareStation(id) {
  state.selectedId = id;
  writeHash();
  const station = state.byId.get(id);
  const url = location.href;
  const text = station ? `${station.name} · ${formatPrice(station.prices[state.fuel])}` : "GasTenerife";
  if (navigator.share) {
    try {
      await navigator.share({ title: "GasTenerife", text, url });
      return;
    } catch {
      /* el usuario puede cancelar */
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    toast("Enlace copiado");
  } catch {
    toast("No se pudo copiar el enlace");
  }
}

function csvCell(value) {
  const text = String(value ?? "");
  if (/[;"\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

function exportCsv() {
  const model = currentModel();
  const headers = ["Nombre", "Enseña", "Municipio", "Zona", "Dirección", "CP", "Horario", ...FUELS.map((fuel) => fuel.label), "Latitud", "Longitud"];
  const lines = [headers.join(";")];
  for (const station of model.filtered) {
    const row = [
      station.name,
      brandMeta(station.brandFamily).label,
      station.municipalityPretty,
      station.zoneLabel,
      station.address,
      station.cp,
      station.schedule.raw,
      ...FUELS.map((fuel) => (station.prices[fuel.id] == null ? "" : String(station.prices[fuel.id]).replace(".", ","))),
      String(station.lat).replace(".", ","),
      String(station.lng).replace(".", ","),
    ];
    lines.push(row.map(csvCell).join(";"));
  }
  const blob = new Blob([`\uFEFF${lines.join("\r\n")}`], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `gastenerife-${state.fuel}-${canaryDateISO()}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

function toggleTheme() {
  const next = document.documentElement.dataset.theme === "light" ? "dark" : "light";
  document.documentElement.dataset.theme = next;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = next === "light" ? "#f3efe7" : "#071016";
  persist();
  renderAll();
}

async function refresh() {
  els.refresh.disabled = true;
  const live = await fetchLive();
  els.refresh.disabled = false;
  if (!live) {
    toast("No se ha podido actualizar");
    return;
  }
  const changed = live.updatedLabel !== state.updatedLabel;
  publish(live, "live");
  toast(changed ? "Precios actualizados" : "Ya tenías la última publicación del Ministerio");
}

function onClick(event) {
  const target = event.target.closest("[data-act], [data-nav]");
  if (!target) return;
  if (target.dataset.nav) {
    event.preventDefault();
    setView(target.dataset.nav);
    return;
  }
  const act = target.dataset.act;
  if (act === "fuel") setFuel(target.dataset.fuel);
  else if (act === "select") selectStation(target.dataset.id, true);
  else if (act === "fav") toggleFav(target.dataset.id);
  else if (act === "compare") toggleCompare(target.dataset.id);
  else if (act === "compare-clear") {
    state.compareIds = [];
    renderAll();
  } else if (act === "close") {
    state.selectedId = null;
    renderAll();
  } else if (act === "clear") clearFilters();
  else if (act === "sort") setSort(target.dataset.sort);
  else if (act === "days") {
    state.days = Number(target.dataset.days) || 28;
    analysisSig = "";
    renderAll();
  } else if (act === "zone") {
    state.zone = target.dataset.zone;
    state.municipality = "todas";
    state.view = "mapa";
    fillMunicipalities();
    analysisSig = "";
    renderAll();
    mapApi?.fit(currentModel().filtered);
  } else if (act === "muni") {
    state.municipality = target.dataset.muni;
    state.zone = zoneOf(state.municipality).id === "resto" ? "todas" : zoneOf(state.municipality).id;
    state.view = "mapa";
    fillMunicipalities();
    analysisSig = "";
    renderAll();
    mapApi?.fit(currentModel().filtered);
  } else if (act === "brand") {
    state.brand = target.dataset.brand;
    state.view = "mapa";
    analysisSig = "";
    renderAll();
    mapApi?.fit(currentModel().filtered.length ? currentModel().filtered : state.stations);
  } else if (act === "share") shareStation(target.dataset.id);
  else if (act === "fit") mapApi?.fit(currentModel().filtered.length ? currentModel().filtered : state.stations);
  else if (act === "refresh") refresh();
  else if (act === "theme") toggleTheme();
  else if (act === "locate") {
    if (state.pos) setPos(null);
    else locateGps();
  }
  else if (act === "export") exportCsv();
  else if (act === "watch-reset") resetWatch(target.dataset.id);
}

function phoneLayout() {
  return window.matchMedia("(max-width: 1040px)").matches;
}

function peekNatural() {
  const handle = document.getElementById("sheet-handle");
  const tools = document.querySelector(".dock-tools");
  const dock = document.getElementById("dock");
  const style = dock ? getComputedStyle(dock) : null;
  const pad = style ? parseFloat(style.paddingTop) + parseFloat(style.paddingBottom) : 20;
  const gap = style ? parseFloat(style.rowGap) || 0 : 8;
  const border = style ? (parseFloat(style.borderTopWidth) || 0) + (parseFloat(style.borderBottomWidth) || 0) : 0;
  return Math.ceil((handle?.offsetHeight || 32) + (tools?.offsetHeight || 140) + pad + gap + border);
}

function syncSheet(mode) {
  if (sheetDrag) return;
  const root = document.documentElement;
  if (!phoneLayout()) {
    root.style.setProperty("--sheet", "0px");
    return;
  }
  const stage = document.getElementById("contenido");
  const stageH = stage?.clientHeight || 0;
  if (!stageH) return;
  const next = mode || document.body.dataset.sheet || "mid";
  if (!document.body.classList.contains("detail-open")) document.body.dataset.sheet = next;
  const full = Math.max(160, stageH - 8);
  const peek = Math.min(peekNatural(), Math.round(stageH * 0.5));
  const mid = Math.min(full, Math.max(peek + 8, Math.round(stageH * (stageH < 500 ? 0.74 : 0.64))));
  const height = document.body.classList.contains("detail-open")
    ? Math.max(0, stageH - 96)
    : next === "peek"
      ? peek
      : next === "full"
        ? full
        : mid;
  const px = `${Math.round(height)}px`;
  if (root.style.getPropertyValue("--sheet").trim() === px) return;
  root.style.setProperty("--sheet", px);
}

function revealListSelection() {
  const current = els.lista.querySelector("[aria-current='true']");
  const scroller = phoneLayout() ? document.querySelector(".dock-body") : els.lista;
  if (!current || !scroller) return;
  const frame = scroller.getBoundingClientRect();
  const rect = current.getBoundingClientRect();
  if (rect.top < frame.top) scroller.scrollTop -= frame.top - rect.top + 8;
  else if (rect.bottom > frame.bottom) scroller.scrollTop += rect.bottom - frame.bottom + 8;
}

function bindSheet() {
  const handle = document.getElementById("sheet-handle");
  const dock = document.getElementById("dock");
  const stage = document.getElementById("contenido");
  if (!handle || !dock || !stage) return;
  let drag = null;
  handle.addEventListener("pointerdown", (event) => {
    if (!phoneLayout() || event.button > 0) return;
    drag = { y: event.clientY, h: dock.getBoundingClientRect().height, moved: false };
    sheetDrag = true;
    dock.classList.add("is-dragging");
    handle.setPointerCapture(event.pointerId);
  });
  handle.addEventListener("pointermove", (event) => {
    if (!drag) return;
    const delta = drag.y - event.clientY;
    if (Math.abs(delta) > 6) drag.moved = true;
    const next = Math.min(stage.clientHeight - 8, Math.max(112, drag.h + delta));
    document.documentElement.style.setProperty("--sheet", `${Math.round(next)}px`);
  });
  const finish = () => {
    if (!drag) return;
    const moved = drag.moved;
    drag = null;
    sheetDrag = false;
    dock.classList.remove("is-dragging");
    if (!phoneLayout()) return;
    if (!moved) {
      const order = ["peek", "mid", "full"];
      const index = order.indexOf(document.body.dataset.sheet || "mid");
      syncSheet(order[(index + 1) % order.length]);
      mapApi?.invalidate();
      return;
    }
    const height = dock.getBoundingClientRect().height;
    const stageH = stage.clientHeight;
    const stops = [
      ["peek", Math.min(peekNatural(), Math.round(stageH * 0.5))],
      ["mid", Math.round(stageH * (stageH < 500 ? 0.74 : 0.64))],
      ["full", Math.max(160, stageH - 8)],
    ];
    let best = "mid";
    let bestDist = Infinity;
    for (const [name, value] of stops) {
      const dist = Math.abs(value - height);
      if (dist < bestDist) {
        bestDist = dist;
        best = name;
      }
    }
    syncSheet(best);
    mapApi?.invalidate();
  };
  handle.addEventListener("pointerup", finish);
  handle.addEventListener("pointercancel", finish);
}

function bindKeyboard() {
  const viewport = window.visualViewport;
  if (!viewport) return;
  const apply = () => {
    const typing = ["INPUT", "TEXTAREA"].includes(document.activeElement?.tagName);
    const raw = Math.max(0, Math.round(window.innerHeight - viewport.height - viewport.offsetTop));
    document.documentElement.style.setProperty("--keyboard", `${typing ? raw : 0}px`);
    if (!sheetDrag) requestAnimationFrame(() => syncSheet());
  };
  viewport.addEventListener("resize", apply);
  viewport.addEventListener("scroll", apply);
  document.addEventListener("focusout", () => requestAnimationFrame(apply));
}

function bind() {
  document.addEventListener("click", onClick);
  els.search.addEventListener("input", () => {
    state.query = els.search.value;
    clearTimeout(bind.searchTimer);
    bind.searchTimer = setTimeout(() => renderAll(), 80);
  });
  els.search.addEventListener("focus", () => {
    if (phoneLayout() && document.body.dataset.sheet === "peek") syncSheet("mid");
  });
  els.zone.addEventListener("change", () => {
    state.zone = els.zone.value;
    fillMunicipalities();
    analysisSig = "";
    renderAll();
    mapApi?.fit(currentModel().filtered.length ? currentModel().filtered : state.stations);
  });
  els.muni.addEventListener("change", () => {
    state.municipality = els.muni.value;
    analysisSig = "";
    renderAll();
    mapApi?.fit(currentModel().filtered.length ? currentModel().filtered : state.stations);
  });
  els.brand.addEventListener("change", () => {
    state.brand = els.brand.value;
    analysisSig = "";
    renderAll();
  });
  els.only24.addEventListener("change", () => {
    state.only24h = els.only24.checked;
    analysisSig = "";
    renderAll();
  });
  els.onlyOpen.addEventListener("change", () => {
    state.onlyOpen = els.onlyOpen.checked;
    analysisSig = "";
    renderAll();
  });
  els.cap.addEventListener("input", () => {
    const max = Number(els.cap.max);
    const value = Number(els.cap.value);
    state.priceCap = value >= max ? null : value / 1000;
    analysisSig = "";
    renderAll();
  });
  els.place.addEventListener("change", () => {
    const value = els.place.value;
    els.place.value = "";
    if (value === "gps") locateGps();
    else if (value === "clear") setPos(null);
    else {
      const place = PLACES.find((item) => item.id === value);
      if (place) setPos({ lat: place.lat, lng: place.lng, label: place.label });
    }
  });
  els.calcForm.addEventListener("submit", (event) => event.preventDefault());
  const onCalc = () => {
    state.calcTouched = document.activeElement === els.consumption ? true : state.calcTouched;
    persist();
    if (state.view === "ahorro") renderSavingsView(currentModel());
  };
  els.liters.addEventListener("input", onCalc);
  els.km.addEventListener("input", onCalc);
  els.consumption.addEventListener("input", () => {
    state.calcTouched = true;
    onCalc();
  });
  els.calcRef.addEventListener("change", onCalc);
  els.calcStation.addEventListener("change", onCalc);
  document.addEventListener("keydown", (event) => {
    const typing = ["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName);
    if (event.key === "/" && !typing) {
      event.preventDefault();
      state.view = "mapa";
      renderAll();
      els.search.focus();
    }
    if (event.key === "Escape" && state.selectedId) {
      state.selectedId = null;
      renderAll();
    }
    if (event.key === "Enter" && event.target.classList?.contains("station")) {
      selectStation(event.target.dataset.id, true);
    }
    if ((event.key === "ArrowDown" || event.key === "ArrowUp") && event.target.closest?.("#lista")) {
      const ids = [...els.lista.querySelectorAll(".station")].map((node) => node.dataset.id);
      if (!ids.length) return;
      event.preventDefault();
      let index = ids.indexOf(state.selectedId);
      index = event.key === "ArrowDown" ? Math.min(ids.length - 1, index + 1) : Math.max(0, index <= 0 ? 0 : index - 1);
      selectStation(ids[index], true);
    }
  });
  window.addEventListener("hashchange", () => {
    applyHash();
    fillMunicipalities();
    analysisSig = "";
    renderAll();
  });
  window.addEventListener("resize", () => {
    syncTopSpace();
    syncSheet();
    mapApi?.invalidate();
  });
  if (window.ResizeObserver) new ResizeObserver(syncTopSpace).observe(els.topbar);
  bindSheet();
  bindKeyboard();
}

function reveal() {
  els.boot.hidden = true;
  requestAnimationFrame(() => mapApi?.invalidate());
}

function fail(message) {
  els.bootMsg.textContent = message;
  els.boot.classList.add("is-error");
  if (!els.boot.querySelector("[data-reload]")) {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.reload = "1";
    button.textContent = "Reintentar";
    button.addEventListener("click", () => location.reload());
    els.boot.querySelector(".boot-card").append(button);
  }
}

async function boot() {
  cacheElements();
  applyHash();
  if (prefs.theme === "light" || prefs.theme === "dark") document.documentElement.dataset.theme = prefs.theme;
  buildFuelSwitch();
  els.liters.value = String(prefs.calc.liters ?? 50);
  els.km.value = String(prefs.calc.kmWeek ?? 200);
  els.consumption.value = String(prefs.calc.consumption ?? fuelById(state.fuel).consumption ?? 6.5);
  els.calcRef.value = prefs.calc.reference || "media";
  els.calcStationLabel.hidden = els.calcRef.value !== "estacion";
  bind();
  syncTopSpace();

  const cached = peekCache();
  const liveTask = fetchLive();
  const historyTask = loadHistory();

  if (cached?.stations?.length) {
    publish(cached, "cache");
    reveal();
  } else {
    const raced = await Promise.race([
      liveTask.then((pack) => ({ kind: "live", pack })),
      sleep(900).then(() => ({ kind: "wait" })),
    ]);
    if (raced.kind === "live" && raced.pack) {
      publish(raced.pack, "live");
      reveal();
    } else {
      const snap = await loadSnapshot();
      if (snap) {
        publish(snap, "snapshot");
        reveal();
      }
    }
  }

  if (!state.stations.length) {
    const live = await liveTask;
    const snap = live ? null : await loadSnapshot();
    const pack = live || snap;
    if (pack) {
      publish(pack, live ? "live" : "snapshot");
      reveal();
    }
  }

  if (!state.stations.length) {
    fail("No se han podido cargar los precios. Revisa la conexión y vuelve a intentarlo.");
    return;
  }

  const live = await liveTask;
  if (live && state.source !== "live") {
    publish(live, "live");
    toast("Precios en directo del Ministerio");
  } else if (!live && state.source === "cache") {
    toast("Sin conexión con el Ministerio: se muestra la última copia de este navegador");
  } else if (!live && state.source === "snapshot") {
    toast("Sin conexión con el Ministerio: se muestra la copia incluida en la aplicación");
  }

  state.history = await historyTask;
  analysisSig = "";
  renderAll();
  if (state.selectedId) mapApi?.focus(state.selectedId);
}

boot().catch((error) => {
  console.error(error);
  const message = document.getElementById("boot-msg");
  if (message) message.textContent = "La aplicación ha encontrado un error al arrancar.";
});
