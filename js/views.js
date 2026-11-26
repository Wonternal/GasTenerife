import { mountLineChart, sparkline } from "./charts.js";
import {
  brandMeta,
  buildInsights,
  colorForPrice,
  formatCents,
  formatDay,
  formatDistance,
  formatMoney,
  formatPrice,
  formatPriceShort,
  FUELS,
  groupPrices,
  histogram,
  openingInfo,
  percentileCheaper,
  prettyMuni,
  stationHistory,
  summarize,
  ZONES,
} from "./domain.js";

export function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
}

function star(on) {
  if (on) {
    return '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 3.2 14.7 9l6.3.6-4.8 4.1 1.5 6.1L12 16.8 6.3 19.8l1.5-6.1L3 9.6 9.3 9 12 3.2Z"/></svg>';
  }
  return '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.7" d="M12 3.6 14.5 9l5.8.5-4.4 3.8 1.4 5.6L12 16.2 6.7 18.9l1.4-5.6L3.7 9.5 9.5 9 12 3.6Z"/></svg>';
}

function placeLine(station) {
  const same =
    station.locality &&
    (station.locality.toLowerCase() === station.municipalityPretty.toLowerCase() ||
      station.locality.toLowerCase() === station.municipality.toLowerCase());
  return same || !station.locality ? station.municipalityPretty : `${station.locality} · ${station.municipalityPretty}`;
}

export function renderKpis(model, trend) {
  if (!model.stats) {
    return `<div class="kpis kpis-empty"><p>Ninguna estación de esta selección vende ${esc(model.fuel.label.toLowerCase())}.</p></div>`;
  }
  const cheap = model.filtered.reduce((best, station) =>
    station.prices[model.fuel.id] < best.prices[model.fuel.id] ? station : best,
  );
  const trendClass = !trend ? "" : trend.delta < 0 ? "good" : trend.delta > 0 ? "bad" : "";
  const trendLabel = trend ? `${trend.scope} · 7 días` : "Mediana";
  const trendValue = trend ? formatCents(trend.delta) : formatPrice(model.stats.median);
  return `<div class="kpis">
    <button type="button" class="kpi kpi-link" data-act="select" data-id="${esc(cheap.id)}">
      <span>Más barata</span>
      <strong class="num">${formatPrice(model.stats.min)}</strong>
      <small>${esc(cheap.name)}</small>
    </button>
    <div class="kpi">
      <span>Media</span>
      <strong class="num">${formatPrice(model.stats.avg)}</strong>
      <small>${model.stats.count} estaciones</small>
    </div>
    <div class="kpi">
      <span>Brecha</span>
      <strong class="num">${formatCents(model.stats.spread)}</strong>
      <small>${formatMoney(model.stats.spread * 50)} / 50 L</small>
    </div>
    <div class="kpi ${trendClass}">
      <span>${esc(trendLabel)}</span>
      <strong class="num">${trendValue}</strong>
      <small>${trend ? (trend.delta < 0 ? "La media ha bajado" : trend.delta > 0 ? "La media ha subido" : "Sin cambio") : "Precio central"}</small>
    </div>
  </div>`;
}

export function renderLegend(model) {
  if (!model.stats) return "";
  return `<div class="legend-card">
    <div class="legend-scale"><span>Barata</span><i></i><span>Cara</span></div>
    <p>${formatPrice(model.stats.min)} – ${formatPrice(model.stats.max)} · ${esc(model.fuel.short)}</p>
  </div>`;
}

export function renderList(model, state) {
  if (!model.filtered.length) {
    return `<div class="empty-block"><p>Ninguna estación encaja con estos filtros.</p><button type="button" data-act="clear">Limpiar filtros</button></div>`;
  }
  const min = model.stats.min;
  const max = model.stats.max;
  const now = model.now;
  return model.filtered
    .map((station, index) => {
      const price = station.prices[state.fuel];
      const ratio = max === min ? 0.5 : (price - min) / (max - min);
      const delta = price - model.stats.avg;
      const open = openingInfo(station.schedule, now);
      const bits = [placeLine(station)];
      if (station.distance != null) bits.push(formatDistance(station.distance));
      bits.push(open.label);
      return `<article class="station ${open.state === "closed" ? "is-closed" : ""}" data-act="select" data-id="${esc(station.id)}" tabindex="0" role="button" ${station.id === state.selectedId ? 'aria-current="true"' : ""}>
        <span class="rank ${index < 3 ? "top" : ""}">${index + 1}</span>
        <span class="station-copy">
          <span class="station-name"><i style="background:${station.brandColor}"></i>${esc(station.name)}</span>
          <span class="station-meta">${esc(bits.join(" · "))}</span>
        </span>
        <span class="station-price">
          <strong class="num">${formatPrice(price)}</strong>
          <em class="${delta < -0.0005 ? "down" : delta > 0.0005 ? "up" : ""}">${formatCents(delta)}</em>
          <span class="track"><span style="width:${Math.max(6, ratio * 100)}%;background:${colorForPrice(price, min, max)}"></span></span>
        </span>
        <button type="button" class="icon-btn ${state.favorites.includes(station.id) ? "is-on" : ""}" data-act="fav" data-id="${esc(station.id)}" aria-label="${state.favorites.includes(station.id) ? "Quitar de guardadas" : "Guardar estación"}">${star(state.favorites.includes(station.id))}</button>
      </article>`;
    })
    .join("");
}

export function renderListMeta(model, state) {
  const sortLabel = state.sort === "distancia" && state.pos ? "distancia" : state.sort === "nombre" ? "nombre" : "precio";
  const where = state.pos ? (state.pos.label ? `desde ${state.pos.label}` : "desde tu ubicación") : "";
  return `${model.filtered.length} con ${esc(model.fuel.label.toLowerCase())} · por ${sortLabel}${where ? ` · ${esc(where)}` : ""}`;
}

export function renderDrawer(station, ctx) {
  if (!station) return "";
  const open = openingInfo(station.schedule, ctx.now);
  const price = station.prices[ctx.fuel.id];
  const rank = ctx.rank;
  const percent = percentileCheaper(ctx.compared, ctx.fuel.id, price);
  const history = stationHistory(ctx.history, station, ctx.fuel.id);
  const spark = history ? sparkline(history.values, ctx.fuel.color) : "";
  const fuels = ctx.allFuels
    .filter((fuel) => station.prices[fuel.id] != null)
    .map((fuel) => {
      const delta = ctx.islandStats[fuel.id] ? station.prices[fuel.id] - ctx.islandStats[fuel.id].avg : null;
      return `<div class="price-cell ${fuel.id === ctx.fuel.id ? "is-current" : ""}">
        <span>${esc(fuel.label)}</span>
        <strong class="num">${formatPrice(station.prices[fuel.id])}</strong>
        <em class="${delta < -0.0005 ? "down" : delta > 0.0005 ? "up" : ""}">${delta == null ? "" : formatCents(delta)}</em>
      </div>`;
    })
    .join("");
  const saved = ctx.favorites.includes(station.id);
  const compared = ctx.compareIds.includes(station.id);
  const watch = ctx.watch;
  let watchLine = "";
  if (watch && price != null && watch.prices?.[ctx.fuel.id] != null) {
    const delta = price - watch.prices[ctx.fuel.id];
    watchLine = `<p class="watch-line">Desde que la guardaste, este carburante está ${esc(formatCents(delta))}.</p>`;
  }
  return `<div class="drawer-card">
    <header class="drawer-top">
      <div>
        <p class="eyebrow"><i style="background:${station.brandColor}"></i>${esc(brandMeta(station.brandFamily).label)} · ${esc(station.zoneLabel)}</p>
        <h2>${esc(station.name)}</h2>
        <p class="drawer-address">${esc(station.address)}${station.cp ? ` · ${esc(station.cp)}` : ""}<br>${esc(station.municipalityPretty)}</p>
      </div>
      <button type="button" class="icon-btn" data-act="close" aria-label="Cerrar ficha">${closeIcon()}</button>
    </header>
    <div class="drawer-body">
      <div class="open-row ${open.state}">
        <strong>${esc(open.label)}</strong>
        <span>${esc(open.detail)}</span>
      </div>
      ${ctx.hiddenByFilter ? '<p class="note">Esta estación no entra en el filtro actual. Sigue en el mapa de la isla, pero no en la lista.</p>' : ""}
      <div class="hero-price">
        <div>
          <span>${esc(ctx.fuel.label)} ahora</span>
          <strong class="num">${formatPrice(price)}</strong>
        </div>
        <div class="hero-side">
          ${rank ? `<b>#${rank}</b><span>de ${ctx.compared.length} en la lista</span>` : ""}
          ${percent != null ? `<small>Más barata que el ${percent}%</small>` : ""}
        </div>
      </div>
      ${spark ? `<div class="spark-row"><span>Evolución reciente</span>${spark}</div>` : ""}
      ${watchLine}
      <div class="price-grid">${fuels}</div>
      <ul class="facts">
        ${station.marginLabel ? `<li>${esc(station.marginLabel)}</li>` : ""}
        ${station.distance != null ? `<li>A ${esc(formatDistance(station.distance))}${ctx.pos?.label ? ` de ${esc(ctx.pos.label)}` : ""}</li>` : ""}
        <li>${esc(station.zoneLabel)}</li>
      </ul>
      <div class="drawer-actions">
        <a class="btn primary" href="${esc(ctx.maps)}" target="_blank" rel="noopener">Cómo llegar</a>
        <button type="button" class="btn ${saved ? "is-on" : ""}" data-act="fav" data-id="${esc(station.id)}">${saved ? "Guardada" : "Guardar"}</button>
        <button type="button" class="btn ${compared ? "is-on" : ""}" data-act="compare" data-id="${esc(station.id)}">${compared ? "En la comparación" : "Comparar"}</button>
        <button type="button" class="btn" data-act="share" data-id="${esc(station.id)}">Compartir</button>
      </div>
    </div>
  </div>`;
}

function closeIcon() {
  return '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" d="M6 6l12 12M18 6 6 18"/></svg>';
}

export function renderCompare(stations, fuelId) {
  if (!stations.length) return "";
  const rows = FUELS.map((fuel) => {
    const prices = stations.map((station) => station.prices[fuel.id]).filter((price) => price != null);
    const min = prices.length ? Math.min(...prices) : null;
    const cells = stations
      .map((station) => {
        const price = station.prices[fuel.id];
        const best = price != null && min != null && Math.abs(price - min) < 1e-9;
        return `<td class="${best ? "is-best" : ""}">${price == null ? "—" : formatPrice(price)}</td>`;
      })
      .join("");
    return `<tr class="${fuel.id === fuelId ? "is-current" : ""}"><th>${esc(fuel.short)}</th>${cells}</tr>`;
  }).join("");
  const head = stations
    .map(
      (station) =>
        `<th><button type="button" data-act="select" data-id="${esc(station.id)}">${esc(station.name)}</button><small>${esc(station.municipalityPretty)}</small><button type="button" class="text-btn" data-act="compare" data-id="${esc(station.id)}">Quitar</button></th>`,
    )
    .join("");
  return `<div class="compare-card">
    <div class="compare-head"><strong>Comparación</strong><button type="button" class="text-btn" data-act="compare-clear">Vaciar</button></div>
    ${stations.length < 2 ? "<p>Añade otra estación para verlas juntas.</p>" : ""}
    <div class="compare-table-wrap">
      <table>
        <thead><tr><th></th>${head}</tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
  </div>`;
}

export function renderSavings(ctx) {
  const { stats, fuel, liters, cheap, reference, yearly, monthly, nearby, posLabel } = ctx;
  if (!stats || !cheap || reference.price == null) {
    return `<div class="empty-block"><p>No hay precios de ${esc(fuel.label.toLowerCase())} con el filtro actual.</p></div>`;
  }
  const diff = (reference.price - cheap.price) * liters;
  let headline = "El precio coincide";
  let lede = "La referencia y la estación más barata están en el mismo precio.";
  if (diff > 0.009) {
    headline = `Ahorras ${formatMoney(diff)}`;
    lede = `En ${liters} litros de ${fuel.label.toLowerCase()}, eligiendo ${cheap.station.name} en lugar de ${reference.label}.`;
  } else if (diff < -0.009) {
    headline = `${reference.label} sale más barata`;
    lede = `Esa referencia está ${formatMoney(Math.abs(diff))} por debajo del mínimo de la lista, para ${liters} litros.`;
  }
  const radii = (nearby || [])
    .map((item) => {
      if (!item.best) return `<article class="near"><span>En ${item.km} km</span><strong>No hay estaciones</strong></article>`;
      const save = (stats.avg - item.best.price) * liters;
      return `<article class="near">
        <span>Mejor en ${item.km} km</span>
        <strong>${esc(item.best.station.name)}</strong>
        <em>${formatPrice(item.best.price)} · ${esc(formatDistance(item.best.distance))}</em>
        <small>${save > 0.01 ? `${formatMoney(save)} bajo la media` : "En la media o por encima"}</small>
      </article>`;
    })
    .join("");
  return `<div class="savings-hero">
      <p class="kicker">Un depósito de ${liters} L</p>
      <h3>${esc(headline)}</h3>
      <p>${esc(lede)}</p>
    </div>
    <div class="save-grid">
      <article><span>Más barata</span><strong class="num">${formatPrice(cheap.price)}</strong><small>${esc(cheap.station.name)} · ${esc(cheap.station.municipalityPretty)}</small><b>${formatMoney(cheap.price * liters)}</b></article>
      <article><span>${esc(reference.caption)}</span><strong class="num">${formatPrice(reference.price)}</strong><small>${esc(reference.detail)}</small><b>${formatMoney(reference.price * liters)}</b></article>
      <article><span>Más cara</span><strong class="num">${formatPrice(stats.max)}</strong><small>Tope de esta lista</small><b>${formatMoney(stats.max * liters)}</b></article>
    </div>
    ${monthly != null ? `<article class="year-card"><span>Si repites el hábito</span><strong>${formatMoney(monthly)} al mes</strong><p>${formatMoney(yearly)} al año, con el kilometraje y el consumo que has puesto, siempre frente a ${esc(reference.label)}.</p></article>` : ""}
    ${posLabel ? `<h3 class="block-title">Alrededor de ${esc(posLabel)}</h3><div class="near-grid">${radii}</div>` : `<p class="note">Activa una ubicación en el mapa para ver la mejor estación a 5, 8 y 15 km.</p>`}`;
}

export function renderFavorites(stations, state) {
  if (!stations.length) {
    return `<div class="empty-block tall"><p>Todavía no has guardado ninguna estación.</p><p>Abre una ficha en el mapa y pulsa Guardar. La próxima vez verás si el precio ha bajado desde ese momento.</p></div>`;
  }
  return `<div class="fav-grid">${stations
    .map((station) => {
      const price = station.prices[state.fuel];
      const watch = state.watches[station.id];
      const then = watch?.prices?.[state.fuel];
      const delta = price != null && then != null ? price - then : null;
      return `<article class="fav-card">
        <button type="button" class="fav-main" data-act="select" data-id="${esc(station.id)}">
          <span class="station-name"><i style="background:${station.brandColor}"></i>${esc(station.name)}</span>
          <span class="station-meta">${esc(station.municipalityPretty)} · ${esc(station.address)}</span>
          <strong class="num">${formatPrice(price)}</strong>
          ${delta == null ? "" : `<em class="${delta < -0.0005 ? "down" : delta > 0.0005 ? "up" : ""}">${esc(formatCents(delta))} desde que la guardaste</em>`}
        </button>
        <div class="fav-actions">
          <button type="button" data-act="watch-reset" data-id="${esc(station.id)}">Tomar precio actual</button>
          <button type="button" data-act="fav" data-id="${esc(station.id)}">Quitar</button>
        </div>
      </article>`;
    })
    .join("")}</div>`;
}

export function renderAnalysis(root, ctx) {
  const { stations, fuel, scope, stats, historyNote, series, zoneSeries, zoneRows, brandRows, muniRows, bins, hours, days } = ctx;
  if (!stats) {
    root.innerHTML = `<div class="empty-block tall"><p>No hay datos de ${esc(fuel.label.toLowerCase())} para esta selección.</p></div>`;
    return;
  }
  const insights = buildInsights(stations, fuel, scope.label);
  const maxBin = Math.max(...bins.map((bin) => bin.count), 1);
  const zoneMax = Math.max(...zoneRows.map((row) => row.avg), 0.01);
  const zoneMin = Math.min(...zoneRows.map((row) => row.avg), zoneMax);
  root.innerHTML = `<header class="page-head">
      <p class="kicker">Observatorio</p>
      <h2>${esc(fuel.label)} en ${esc(scope.label)}</h2>
      <p class="lede">${stats.count} estaciones en la selección. Las zonas agrupan municipios para comparar; no son un límite oficial. ${esc(historyNote)}</p>
    </header>
    <section class="insight-list">${insights.map((line) => `<p>${esc(line)}</p>`).join("")}</section>
    <section class="card chart-card">
      <div class="card-head">
        <h3>Cómo se ha movido el precio</h3>
        <div class="segment" role="group" aria-label="Ventana del histórico">
          ${[7, 14, 28].map((size) => `<button type="button" data-act="days" data-days="${size}" aria-pressed="${days === size}">${size} días</button>`).join("")}
        </div>
      </div>
      <div data-chart="scope"></div>
    </section>
    ${zoneSeries ? '<section class="card chart-card"><div class="card-head"><h3>Las cuatro zonas</h3></div><div data-chart="zones"></div></section>' : ""}
    <div class="split">
      <section class="card">
        <h3>Zonas, hoy</h3>
        <div class="rank-list">${zoneRows
          .map((row) => {
            const width = 18 + ((row.avg - zoneMin) / (zoneMax - zoneMin || 1)) * 82;
            return `<button type="button" class="rank-row" data-act="zone" data-zone="${esc(row.key)}">
              <span>${esc(row.label)}</span>
              <span class="rank-bar"><i style="width:${width}%;background:${row.color}"></i></span>
              <strong>${formatPrice(row.avg)}</strong>
              <small>${row.count} · mín. ${formatPriceShort(row.min)}</small>
            </button>`;
          })
          .join("")}</div>
      </section>
      <section class="card">
        <h3>Enseñas</h3>
        <div class="rank-list">${brandRows
          .map((row) => {
            return `<button type="button" class="rank-row" data-act="brand" data-brand="${esc(row.key)}">
              <span><i class="dot" style="background:${row.color}"></i>${esc(row.label)}</span>
              <strong>${formatPrice(row.avg)}</strong>
              <small>${row.count} estaciones · mín. ${formatPriceShort(row.min)}</small>
            </button>`;
          })
          .join("")}</div>
      </section>
    </div>
    <section class="card">
      <h3>Municipios</h3>
      <div class="muni-table">${muniRows
        .map((row) => {
          const width = 12 + ((row.avg - stats.min) / (stats.max - stats.min || 1)) * 88;
          return `<button type="button" class="muni-row" data-act="muni" data-muni="${esc(row.key)}">
            <span>${esc(row.label)}</span>
            <span class="rank-bar"><i style="width:${Math.max(8, Math.min(100, width))}%;background:${colorForPrice(row.avg, stats.min, stats.max)}"></i></span>
            <strong>${formatPrice(row.avg)}</strong>
            <em class="${row.delta < 0 ? "down" : "up"}">${formatCents(row.delta)}</em>
            <small>${row.count}</small>
          </button>`;
        })
        .join("")}</div>
    </section>
    <div class="split">
      <section class="card">
        <h3>Dónde se concentran los precios</h3>
        <div class="hist">${bins
          .map((bin, index) => {
            const show = bins.length <= 12 || index % 2 === 0;
            return `<div class="hist-col" title="${esc(bin.label)} € · ${bin.count}"><span style="height:${Math.max(4, (bin.count / maxBin) * 100)}%"></span>${show ? `<small>${esc(bin.label)}</small>` : "<small></small>"}</div>`;
          })
          .join("")}</div>
      </section>
      <section class="card">
        <h3>Abiertas todo el día</h3>
        ${hoursText(hours, fuel)}
      </section>
    </div>
    <footer class="source">
      <p>Precios comunicados por las estaciones al registro público del Ministerio para la Transición Ecológica y el Reto Demográfico. GasTenerife no modifica las tarifas: ordena, compara y sitúa las de Tenerife. <a href="https://sedeaplicaciones.minetur.gob.es/ServiciosRESTCarburantes/PreciosCarburantes/EstacionesTerrestres/FiltroProvincia/38" target="_blank" rel="noopener">Ver el registro</a></p>
    </footer>`;

  const scopeHost = root.querySelector('[data-chart="scope"]');
  if (scopeHost && series) {
    const sliced = sliceSeries(series, days);
    mountLineChart(scopeHost, {
      labels: sliced.dates.map(formatDay),
      valueFormat: (value) => formatPriceShort(value),
      series: [
        { name: "Mínimo", color: fuel.color, role: "min", values: sliced.min },
        { name: "Máximo", color: fuel.color, role: "max", values: sliced.max },
        { name: "Media", color: fuel.color, role: "avg", values: sliced.avg, width: 2.8 },
      ],
    });
  } else if (scopeHost) {
    scopeHost.innerHTML = `<p class="empty">El histórico todavía no está disponible.</p>`;
  }
  const zoneHost = root.querySelector('[data-chart="zones"]');
  if (zoneHost && zoneSeries) {
    mountLineChart(zoneHost, {
      labels: zoneSeries.labels,
      valueFormat: (value) => formatPriceShort(value),
      series: zoneSeries.series,
    });
  }
}

function sliceSeries(series, days) {
  const start = Math.max(0, series.dates.length - days);
  return {
    dates: series.dates.slice(start),
    avg: series.avg.slice(start),
    min: series.min.slice(start),
    max: series.max.slice(start),
  };
}

function hoursText(hours, fuel) {
  if (!hours.allDay || !hours.limited) {
    return `<p class="note">No hay suficientes estaciones de los dos horarios para compararlas.</p>`;
  }
  const delta = hours.allDay.avg - hours.limited.avg;
  const phrase =
    Math.abs(delta) < 0.001
      ? `Las estaciones 24 h y las de horario limitado están prácticamente en el mismo precio de ${fuel.label.toLowerCase()}.`
      : delta > 0
        ? `Las estaciones abiertas 24 h están, de media, ${formatCents(delta)} por encima de las que cierran.`
        : `Las estaciones abiertas 24 h están, de media, ${formatCents(delta)} respecto a las de horario limitado.`;
  return `<p>${esc(phrase)}</p>
    <div class="hour-pills">
      <article><span>24 h · ${hours.allDayCount}</span><strong>${formatPrice(hours.allDay.avg)}</strong></article>
      <article><span>Horario limitado · ${hours.limitedCount}</span><strong>${formatPrice(hours.limited.avg)}</strong></article>
    </div>`;
}

export function analysisModel(ctx) {
  const stats = summarize(ctx.stations, ctx.fuel.id);
  const zoneRows = ZONES.map((zone) => {
    const group = summarize(ctx.allStations.filter((station) => station.zone === zone.id), ctx.fuel.id);
    return group ? { key: zone.id, label: zone.label, ...group, color: colorForPrice(group.avg, 0, 1) } : null;
  }).filter(Boolean);
  if (zoneRows.length) {
    const low = Math.min(...zoneRows.map((row) => row.avg));
    const high = Math.max(...zoneRows.map((row) => row.avg));
    zoneRows.forEach((row) => {
      row.color = colorForPrice(row.avg, low, high);
    });
  }
  const brandRows = groupPrices(ctx.stations, ctx.fuel.id, (station) => station.brandFamily).map((row) => ({
    ...row,
    label: brandMeta(row.key).label,
    color: brandMeta(row.key).color,
  }));
  const islandAvg = summarize(ctx.allStations, ctx.fuel.id)?.avg;
  const muniRows = groupPrices(ctx.stations, ctx.fuel.id, (station) => station.municipality).map((row) => ({
    ...row,
    label: prettyMuni(row.key),
    delta: islandAvg == null ? 0 : row.avg - islandAvg,
  }));
  const allDay = ctx.stations.filter((station) => station.schedule.is24h);
  const limited = ctx.stations.filter((station) => station.schedule.known && !station.schedule.is24h);
  return {
    stats,
    zoneRows,
    brandRows,
    muniRows,
    bins: histogram(ctx.stations, ctx.fuel.id),
    hours: {
      allDay: summarize(allDay, ctx.fuel.id),
      limited: summarize(limited, ctx.fuel.id),
      allDayCount: allDay.length,
      limitedCount: limited.length,
    },
  };
}
