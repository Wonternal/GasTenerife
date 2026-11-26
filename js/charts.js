function linePath(values, x, y) {
  let path = "";
  let drawing = false;
  values.forEach((value, index) => {
    if (value == null || Number.isNaN(value)) {
      drawing = false;
      return;
    }
    path += `${drawing ? "L" : "M"}${x(index).toFixed(2)} ${y(value).toFixed(2)} `;
    drawing = true;
  });
  return path;
}

function ribbonPath(minValues, maxValues, x, y) {
  const forward = [];
  const backward = [];
  minValues.forEach((min, index) => {
    const max = maxValues[index];
    if (min == null || max == null) return;
    forward.push([x(index), y(max)]);
    backward.push([x(index), y(min)]);
  });
  if (forward.length < 2) return "";
  const go = forward.map((point, index) => `${index ? "L" : "M"}${point[0].toFixed(2)} ${point[1].toFixed(2)}`);
  const back = backward.reverse().map((point) => `L${point[0].toFixed(2)} ${point[1].toFixed(2)}`);
  return `${go.join(" ")} ${back.join(" ")} Z`;
}

export function mountLineChart(container, { labels, series, valueFormat }) {
  container.replaceChildren();
  container.classList.add("chart-host");
  const width = 720;
  const height = 286;
  const pad = { l: 54, r: 16, t: 16, b: 36 };
  const values = series.flatMap((item) => item.values.filter((value) => value != null && !Number.isNaN(value)));
  if (values.length < 2) {
    const empty = document.createElement("p");
    empty.className = "empty";
    empty.textContent = "Todavía no hay suficiente histórico para esta serie.";
    container.append(empty);
    return;
  }

  let min = Math.min(...values);
  let max = Math.max(...values);
  const span = max - min || 0.01;
  min -= span * 0.16;
  max += span * 0.16;
  const count = labels.length;
  const x = (index) => pad.l + (count === 1 ? 0 : (index / (count - 1)) * (width - pad.l - pad.r));
  const y = (value) => pad.t + ((max - value) / (max - min)) * (height - pad.t - pad.b);
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  svg.setAttribute("role", "img");
  svg.classList.add("line-chart");

  for (let tick = 0; tick <= 4; tick += 1) {
    const value = min + ((max - min) * tick) / 4;
    const yPos = y(value);
    const grid = document.createElementNS(ns, "line");
    grid.setAttribute("x1", String(pad.l));
    grid.setAttribute("x2", String(width - pad.r));
    grid.setAttribute("y1", String(yPos));
    grid.setAttribute("y2", String(yPos));
    grid.setAttribute("class", "grid");
    svg.append(grid);
    const label = document.createElementNS(ns, "text");
    label.setAttribute("x", String(pad.l - 8));
    label.setAttribute("y", String(yPos + 4));
    label.setAttribute("class", "y-label");
    label.textContent = valueFormat(value);
    svg.append(label);
  }

  const step = Math.max(1, Math.ceil(count / 6));
  labels.forEach((label, index) => {
    if (index % step !== 0 && index !== count - 1) return;
    const text = document.createElementNS(ns, "text");
    text.setAttribute("x", String(x(index)));
    text.setAttribute("y", String(height - 10));
    text.setAttribute("class", "x-label");
    text.textContent = label;
    svg.append(text);
  });

  const minSeries = series.find((item) => item.role === "min");
  const maxSeries = series.find((item) => item.role === "max");
  if (minSeries && maxSeries) {
    const ribbon = document.createElementNS(ns, "path");
    ribbon.setAttribute("d", ribbonPath(minSeries.values, maxSeries.values, x, y));
    ribbon.setAttribute("class", "ribbon");
    ribbon.setAttribute("fill", maxSeries.color || "#ff8a3d");
    svg.append(ribbon);
  }

  const guide = document.createElementNS(ns, "line");
  guide.setAttribute("class", "guide");
  guide.setAttribute("y1", String(pad.t));
  guide.setAttribute("y2", String(height - pad.b));
  guide.setAttribute("visibility", "hidden");
  svg.append(guide);

  for (const item of series) {
    if (item.role === "min" || item.role === "max") continue;
    const path = document.createElementNS(ns, "path");
    path.setAttribute("d", linePath(item.values, x, y));
    path.setAttribute("fill", "none");
    path.setAttribute("stroke", item.color);
    path.setAttribute("stroke-width", String(item.width || 2.5));
    path.setAttribute("stroke-linejoin", "round");
    path.setAttribute("stroke-linecap", "round");
    svg.append(path);
  }

  for (const item of series) {
    if (item.role === "min" || item.role === "max") continue;
    for (let index = item.values.length - 1; index >= 0; index -= 1) {
      const value = item.values[index];
      if (value == null) continue;
      const dot = document.createElementNS(ns, "circle");
      dot.setAttribute("cx", String(x(index)));
      dot.setAttribute("cy", String(y(value)));
      dot.setAttribute("r", "3.5");
      dot.setAttribute("fill", item.color);
      svg.append(dot);
      break;
    }
  }

  const tip = document.createElement("div");
  tip.className = "chart-tip";
  tip.hidden = true;
  container.append(svg, tip);

  const hide = () => {
    tip.hidden = true;
    guide.setAttribute("visibility", "hidden");
  };
  svg.addEventListener("pointerleave", hide);
  svg.addEventListener("pointermove", (event) => {
    const rect = svg.getBoundingClientRect();
    const pointer = ((event.clientX - rect.left) / rect.width) * width;
    let nearest = 0;
    let best = Infinity;
    for (let index = 0; index < count; index += 1) {
      const distance = Math.abs(x(index) - pointer);
      if (distance < best) {
        best = distance;
        nearest = index;
      }
    }
    guide.setAttribute("x1", String(x(nearest)));
    guide.setAttribute("x2", String(x(nearest)));
    guide.setAttribute("visibility", "visible");
    tip.replaceChildren();
    const title = document.createElement("strong");
    title.textContent = labels[nearest];
    tip.append(title);
    for (const item of series) {
      const value = item.values[nearest];
      if (value == null) continue;
      const row = document.createElement("span");
      const swatch = document.createElement("i");
      swatch.style.background = item.color;
      const name = document.createElement("em");
      name.textContent = item.name;
      const number = document.createElement("b");
      number.textContent = valueFormat(value);
      row.append(swatch, name, number);
      tip.append(row);
    }
    tip.hidden = false;
    const host = container.getBoundingClientRect();
    const left = event.clientX - host.left + 14;
    tip.style.left = `${Math.max(8, Math.min(left, host.width - tip.offsetWidth - 8))}px`;
    tip.style.top = `${Math.max(8, event.clientY - host.top - tip.offsetHeight - 12)}px`;
  });
}

export function sparkline(values, color) {
  const present = values.filter((value) => value != null);
  if (present.length < 2) return "";
  const min = Math.min(...present);
  const max = Math.max(...present);
  const width = 132;
  const height = 36;
  const step = (width - 4) / (values.length - 1);
  let path = "";
  let drawing = false;
  values.forEach((value, index) => {
    if (value == null) {
      drawing = false;
      return;
    }
    const x = 2 + index * step;
    const y = height - 3 - ((value - min) / (max - min || 1)) * (height - 8);
    path += `${drawing ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)} `;
    drawing = true;
  });
  const safe = /^#[0-9a-fA-F]{3,8}$|^hsl\([0-9. %]+\)$/.test(color) ? color : "#ff8a3d";
  return `<svg class="spark" viewBox="0 0 ${width} ${height}" aria-hidden="true"><path d="${path}" fill="none" stroke="${safe}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
}
