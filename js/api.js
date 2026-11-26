import { API_URL, normalizePayload } from "./domain.js";

const CACHE_KEY = "gastenerife-cache-v1";

export function peekCache() {
  try {
    const data = JSON.parse(localStorage.getItem(CACHE_KEY) || "null");
    if (!data || data.v !== 1 || !Array.isArray(data.stations) || !data.stations.length) return null;
    if (Date.now() - data.savedAt > 7 * 24 * 60 * 60 * 1000) return null;
    return data;
  } catch {
    return null;
  }
}

function remember(pack) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ v: 1, savedAt: Date.now(), ...pack }));
  } catch {
    /* el navegador puede rechazar el almacenamiento */
  }
}

export async function fetchLive() {
  try {
    const response = await fetch(API_URL, {
      cache: "no-store",
      signal: AbortSignal.timeout(20000),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const text = (await response.text()).replace(/^\uFEFF/, "");
    const pack = normalizePayload(JSON.parse(text));
    if (!pack.stations.length) throw new Error("Sin estaciones de Tenerife");
    remember(pack);
    return pack;
  } catch (error) {
    console.warn("No se pudo leer el registro en directo", error);
    return null;
  }
}

export async function loadSnapshot() {
  try {
    const response = await fetch("data/snapshot.json", { cache: "no-cache" });
    if (!response.ok) return null;
    const data = await response.json();
    return data?.stations?.length ? data : null;
  } catch {
    return null;
  }
}

export async function loadHistory() {
  try {
    const response = await fetch("data/history.json", { cache: "no-cache" });
    if (!response.ok) return null;
    const data = await response.json();
    return data?.dates?.length ? data : null;
  } catch {
    return null;
  }
}
