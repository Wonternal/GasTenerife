import { colorForPrice, formatPrice, formatPriceShort } from "./domain.js";

const ISLAND = [
  [27.99, -16.95],
  [28.61, -16.12],
];

const ATTRIBUTION = "Imágenes &copy; Esri, Maxar, Earthstar Geographics";

export function createMap(container, { onSelect }) {
  if (!window.L?.markerClusterGroup) {
    throw new Error("Leaflet no está disponible");
  }
  const phoneQuery = window.matchMedia("(max-width: 1040px)");
  const map = L.map(container, {
    zoomControl: false,
    minZoom: 9,
    maxZoom: 17,
    maxBounds: L.latLngBounds([27.55, -17.45], [28.95, -15.65]),
    maxBoundsViscosity: 0.65,
    tapTolerance: 20,
  });
  const tiles = {
    dark: L.layerGroup([
      L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", {
        attribution: ATTRIBUTION,
        maxZoom: 18,
      }),
      L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}", {
        maxZoom: 18,
        opacity: 0.85,
      }),
    ]),
    light: L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}", {
      attribution: ATTRIBUTION,
      maxZoom: 18,
    }),
  };
  let theme = document.documentElement.dataset.theme === "light" ? "light" : "dark";
  tiles[theme].addTo(map);
  const zoom = L.control.zoom({ position: phoneQuery.matches ? "topright" : "bottomleft" });
  zoom.addTo(map);
  const onPhoneChange = () => {
    zoom.setPosition(phoneQuery.matches ? "topright" : "bottomleft");
    map.invalidateSize();
  };
  if (phoneQuery.addEventListener) phoneQuery.addEventListener("change", onPhoneChange);
  else phoneQuery.addListener(onPhoneChange);

  let min = 0;
  let max = 1;
  let selectedId = null;
  let cheapIds = [];
  let signature = "";
  const markers = new Map();

  const cluster = L.markerClusterGroup({
    showCoverageOnHover: false,
    maxClusterRadius: window.matchMedia("(pointer: coarse)").matches ? 58 : 46,
    disableClusteringAtZoom: 13,
    spiderfyOnMaxZoom: true,
    iconCreateFunction: (group) => {
      const children = group.getAllChildMarkers();
      const prices = children.map((marker) => marker._price).filter((price) => price != null);
      const avg = prices.length ? prices.reduce((sum, price) => sum + price, 0) / prices.length : min;
      const color = colorForPrice(avg, min, max);
      return L.divIcon({
        className: "cluster-icon",
        html: `<div class="cluster" style="--c:${color}"><strong>${children.length}</strong><em>${formatPriceShort(avg)}</em></div>`,
        iconSize: [58, 58],
        iconAnchor: [29, 29],
      });
    },
  });
  map.addLayer(cluster);
  const labels = L.layerGroup().addTo(map);
  const overlay = L.layerGroup().addTo(map);
  let userLayer = null;

  function circleStyle(price, selected, cheap) {
    const base = window.matchMedia("(pointer: coarse)").matches ? 11 : 6.5;
    return {
      radius: selected ? base + 4 : cheap ? base + 2 : base,
      color: theme === "light" ? "#1c2430" : "#f7fbfc",
      weight: selected ? 2.5 : 1.2,
      fillColor: colorForPrice(price, min, max),
      fillOpacity: 0.95,
    };
  }

  function drawLabels(stations) {
    labels.clearLayers();
    cheapIds.forEach((id, index) => {
      const station = stations.find((item) => item.id === id);
      if (!station) return;
      const price = station._listedPrice;
      const icon = L.divIcon({
        className: "price-pin-wrap",
        html: `<div class="price-pin"><b>${index + 1}</b><span>${formatPriceShort(price)}</span></div>`,
        iconSize: [96, 36],
        iconAnchor: [48, 40],
      });
      const marker = L.marker([station.lat, station.lng], { icon, zIndexOffset: 1200, keyboard: false });
      marker.on("click", () => onSelect(id));
      labels.addLayer(marker);
    });
  }

  function drawHighlight() {
    overlay.clearLayers();
    if (!selectedId || !markers.has(selectedId)) return;
    const latlng = markers.get(selectedId).getLatLng();
    const icon = L.divIcon({
      className: "pulse-icon",
      html: '<div class="pulse-ring"></div>',
      iconSize: [28, 28],
      iconAnchor: [14, 14],
    });
    overlay.addLayer(L.marker(latlng, { icon, interactive: false, keyboard: false, zIndexOffset: 800 }));
  }

  function restyle() {
    for (const marker of markers.values()) {
      marker.setStyle(circleStyle(marker._price, marker._sid === selectedId, cheapIds.includes(marker._sid)));
    }
    drawHighlight();
  }

  function draw(stations) {
    cluster.clearLayers();
    markers.clear();
    for (const station of stations) {
      const price = station._listedPrice;
      if (price == null) continue;
      const marker = L.circleMarker([station.lat, station.lng], circleStyle(price, station.id === selectedId, false));
      marker._sid = station.id;
      marker._price = price;
      const tip = document.createElement("div");
      tip.className = "map-tip";
      tip.textContent = `${station.name} · ${formatPrice(price)}`;
      marker.bindTooltip(tip, { direction: "top", offset: [0, -8], opacity: 1 });
      marker.on("click", () => onSelect(station.id));
      markers.set(station.id, marker);
      cluster.addLayer(marker);
    }
    drawLabels(stations);
    drawHighlight();
  }

  function padding() {
    const wide = window.innerWidth > 1040;
    if (wide) {
      return {
        paddingTopLeft: L.point(460, 108),
        paddingBottomRight: L.point(48, 48),
      };
    }
    const mapH = container.clientHeight || 400;
    const drawer = document.getElementById("drawer");
    const dock = document.getElementById("dock");
    let cover = 0;
    if (document.body.classList.contains("detail-open") && drawer && !drawer.hidden) {
      cover = drawer.getBoundingClientRect().height;
    } else if (dock) {
      cover = dock.getBoundingClientRect().height;
    }
    cover = Math.min(Math.max(cover, 0), Math.max(0, mapH - 96));
    return {
      paddingTopLeft: L.point(28, 16),
      paddingBottomRight: L.point(56, cover + 12),
    };
  }

  map.fitBounds(ISLAND, padding());

  return {
    setData(stations, ctx) {
      min = ctx.min;
      max = ctx.max;
      selectedId = ctx.selectedId;
      cheapIds = ctx.cheapIds || [];
      const nextTheme = ctx.theme === "light" ? "light" : "dark";
      if (nextTheme !== theme) {
        map.removeLayer(tiles[theme]);
        theme = nextTheme;
        tiles[theme].addTo(map);
      }
      const signatureNext = `${ctx.fuel}|${stations.map((station) => station.id).join(",")}|${min}|${max}`;
      if (signatureNext !== signature) {
        signature = signatureNext;
        draw(stations);
      } else {
        drawLabels(stations);
        restyle();
      }
    },
    focus(id) {
      const marker = markers.get(id);
      if (!marker) return;
      const zoom = Math.max(map.getZoom(), 14);
      const pad = padding();
      map.fitBounds(marker.getLatLng().toBounds(120), { ...pad, maxZoom: zoom, animate: true });
    },
    setUser(pos) {
      if (userLayer) {
        map.removeLayer(userLayer);
        userLayer = null;
      }
      if (!pos) return;
      userLayer = L.layerGroup().addTo(map);
      L.circle([pos.lat, pos.lng], {
        radius: 5000,
        color: "#8fe3f0",
        weight: 1.2,
        dashArray: "4 7",
        fillColor: "#8fe3f0",
        fillOpacity: 0.05,
        interactive: false,
      }).addTo(userLayer);
      L.circleMarker([pos.lat, pos.lng], {
        radius: 7,
        color: theme === "light" ? "#1c2430" : "#ffffff",
        weight: 2,
        fillColor: "#3aa0ff",
        fillOpacity: 1,
        interactive: false,
      }).addTo(userLayer);
    },
    fit(stations) {
      const pad = padding();
      if (!stations?.length) {
        map.fitBounds(ISLAND, pad);
        return;
      }
      if (stations.length === 1) {
        map.fitBounds(L.latLng(stations[0].lat, stations[0].lng).toBounds(400), { ...pad, maxZoom: 15, animate: true });
        return;
      }
      const bounds = L.latLngBounds(stations.map((station) => [station.lat, station.lng]));
      map.fitBounds(bounds.pad(0.12), pad);
    },
    invalidate() {
      map.invalidateSize();
    },
  };
}
