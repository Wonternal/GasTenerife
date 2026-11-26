const KEY = "gastenerife-prefs-v1";

const DEFAULTS = {
  theme: "dark",
  fuel: "g95",
  favorites: [],
  watches: {},
  calc: {
    liters: 50,
    kmWeek: 200,
    consumption: null,
    reference: "media",
    stationId: "",
  },
};

export function loadPrefs() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || "null");
    if (!saved || typeof saved !== "object") return structuredClone(DEFAULTS);
    return {
      ...DEFAULTS,
      ...saved,
      favorites: Array.isArray(saved.favorites) ? saved.favorites : [],
      watches: saved.watches && typeof saved.watches === "object" ? saved.watches : {},
      calc: { ...DEFAULTS.calc, ...(saved.calc || {}) },
    };
  } catch {
    return structuredClone(DEFAULTS);
  }
}

export function savePrefs(prefs) {
  try {
    localStorage.setItem(KEY, JSON.stringify(prefs));
  } catch {
    /* preferencias no persistidas */
  }
}
