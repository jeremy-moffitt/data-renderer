const status = document.querySelector("#status");
const chartGrid = document.querySelector("#chart-grid");
const layoutButtons = document.querySelectorAll(".layout-button");
const themeButtons = document.querySelectorAll(".theme-button");
const chartCards = [...document.querySelectorAll(".chart-card")];
const charts = chartCards.map((card) => ({
  card,
  visualizationSelect: card.querySelector(".visualization-select"),
  filterControls: card.querySelector(".filter-controls"),
  description: card.querySelector(".dataset-description"),
  status: card.querySelector(".chart-status"),
  chartArea: card.querySelector(".chart-area"),
  chartTitle: card.querySelector(".chart-title"),
  tableArea: card.querySelector(".table-area"),
  tableTitle: card.querySelector(".table-title"),
  tableControls: card.querySelector(".table-controls"),
  tableScroll: card.querySelector(".table-scroll"),
  tableRowCount: card.querySelector(".table-row-count"),
  cryptoPricesArea: card.querySelector(".crypto-prices-area"),
  cryptoPricesTitle: card.querySelector(".crypto-prices-title"),
  cryptoPriceGrid: card.querySelector(".crypto-price-grid"),
  cryptoHistoryChart: card.querySelector(".crypto-history-chart"),
  cryptoPricesUpdated: card.querySelector(".crypto-prices-updated"),
  svg: card.querySelector(".line-chart"),
  currentFilters: [],
  requestSequence: 0,
  cryptoRefreshTimer: null,
}));

const svgNamespace = "http://www.w3.org/2000/svg";
const chartPointsBySvg = new WeakMap();
const pacmanPieId = "pacman-pie";
const electionPieId = "election-pie";
const cryptoPricesId = "crypto-prices";
const cryptoHistorySeries = [
  { id: "bitcoin", name: "Bitcoin", color: "#f7931a" },
  { id: "ethereum", name: "Ethereum", color: "#627eea" },
  { id: "usd-coin", name: "USD Coin", color: "#2775ca" },
  { id: "tether", name: "Tether", color: "#26a17b" },
];

function setTheme(theme) {
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]').content =
    theme === "dark" ? "#111827" : "#f5f7fb";
  themeButtons.forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.theme === theme));
  });
}

const chartTooltip = document.createElement("div");
chartTooltip.className = "chart-tooltip";
chartTooltip.setAttribute("role", "tooltip");
chartTooltip.hidden = true;
document.body.append(chartTooltip);

function moveChartTooltip(event) {
  chartTooltip.hidden = false;
  const tooltipRect = chartTooltip.getBoundingClientRect();
  const left = event.clientX + 12 + tooltipRect.width <= window.innerWidth
    ? event.clientX + 12
    : event.clientX - tooltipRect.width - 12;
  const top = event.clientY + 12 + tooltipRect.height <= window.innerHeight
    ? event.clientY + 12
    : event.clientY - tooltipRect.height - 12;
  chartTooltip.style.left = `${Math.max(8, left)}px`;
  chartTooltip.style.top = `${Math.max(8, top)}px`;
}

for (const chart of charts) {
  chart.svg.addEventListener("pointermove", (event) => {
    const chartPoints = chartPointsBySvg.get(chart.svg) || [];
    if (!chartPoints.length) return;
    const transform = chart.svg.getScreenCTM();
    if (!transform) return;

    const pointer = chart.svg.createSVGPoint();
    pointer.x = event.clientX;
    pointer.y = event.clientY;
    const position = pointer.matrixTransform(transform.inverse());
    const nearest = chartPoints.reduce((best, point) => {
      const distance = (point.x - position.x) ** 2 + (point.y - position.y) ** 2;
      return distance < best.distance ? { point, distance } : best;
    }, { point: null, distance: 18 ** 2 });

    if (!nearest.point) {
      chartTooltip.hidden = true;
      return;
    }
    chartTooltip.textContent = nearest.point.tooltip;
    moveChartTooltip(event);
  });
  chart.svg.addEventListener("pointerleave", () => {
    chartTooltip.hidden = true;
  });
  chart.cryptoHistoryChart.addEventListener("pointermove", (event) => {
    const point = event.target instanceof Element
      ? event.target.closest(".crypto-history-point")
      : null;
    if (!point) {
      chartTooltip.hidden = true;
      return;
    }
    chartTooltip.textContent = point.dataset.tooltip;
    moveChartTooltip(event);
  });
  chart.cryptoHistoryChart.addEventListener("pointerleave", () => {
    chartTooltip.hidden = true;
  });
}

function appendSvgElement(parent, name, attributes = {}, text = "") {
  const element = document.createElementNS(svgNamespace, name);
  for (const [key, value] of Object.entries(attributes)) {
    element.setAttribute(key, value);
  }
  if (text) element.textContent = text;
  parent.append(element);
  return element;
}

function renderLineChart(svg, chart) {
  const width = 960;
  const height = 490;
  const left = 72;
  const right = 930;
  const top = 24;
  const bottom = 390;
  const yMin = chart.yAxis.min;
  const yMax = chart.yAxis.max;
  const yRange = yMax - yMin;
  const x = (index) => left + (chart.labels.length < 2
    ? 0
    : index * (right - left) / (chart.labels.length - 1));
  const y = (value) => bottom - ((value - yMin) / yRange) * (bottom - top);
  const formatY = (value) => chart.yAxis.format === "percent"
    ? `${Math.round(value * 100)}%`
    : `${Number(value.toFixed(2))}`;
  const formatPointValue = (value) => {
    if (chart.yAxis.format === "percent") {
      return `${Number((value * 100).toFixed(2))}%`;
    }
    const unitMatch = chart.yAxis.label.match(/\(([^)]+)\)/);
    const unit = unitMatch ? unitMatch[1] : chart.yAxis.label;
    return `${Number(value.toFixed(3))} ${unit}`;
  };

  const chartPoints = [];
  svg.replaceChildren();
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  svg.setAttribute("aria-label", `${chart.title} line chart`);

  appendSvgElement(svg, "text", {
    x: 18,
    y: (top + bottom) / 2,
    transform: `rotate(-90 18 ${(top + bottom) / 2})`,
    class: "axis-label",
    "text-anchor": "middle",
  }, chart.yAxis.label);

  for (let tick = 0; tick <= 5; tick += 1) {
    const value = yMin + yRange * tick / 5;
    const lineY = y(value);
    appendSvgElement(svg, "line", {
      x1: left,
      x2: right,
      y1: lineY,
      y2: lineY,
      class: "grid-line",
    });
    appendSvgElement(svg, "text", {
      x: left - 12,
      y: lineY + 4,
      class: "tick-label",
      "text-anchor": "end",
    }, formatY(value));
  }

  appendSvgElement(svg, "line", {
    x1: left,
    x2: right,
    y1: bottom,
    y2: bottom,
    class: "axis-line",
  });

  const labelStep = Math.max(1, Math.ceil(chart.labels.length / 12));
  chart.labels.forEach((label, index) => {
    if (index % labelStep !== 0 && index !== chart.labels.length - 1) return;
    appendSvgElement(svg, "text", {
      x: x(index),
      y: bottom + 22,
      class: "tick-label",
      "text-anchor": "middle",
    }, label);
  });

  appendSvgElement(svg, "text", {
    x: (left + right) / 2,
    y: bottom + 53,
    class: "axis-label",
    "text-anchor": "middle",
  }, chart.xAxis.label);

  chart.series.forEach((series) => {
    let points = [];
    const drawSegment = () => {
      if (!points.length) return;
      appendSvgElement(svg, "polyline", {
        points: points.join(" "),
        fill: "none",
        stroke: series.color,
        class: "series-line",
      });
      points = [];
    };
    series.values.forEach((value, index) => {
      if (value === null) {
        drawSegment();
        return;
      }
      points.push(`${x(index)},${y(value)}`);
    });
    drawSegment();

    series.values.forEach((value, index) => {
      if (value === null) return;
      const point = appendSvgElement(svg, "circle", {
        cx: x(index),
        cy: y(value),
        r: 3.5,
        fill: series.color,
        class: "series-point",
      });
      const tooltip = series.pointLabels && series.pointLabels[index]
        ? series.pointLabels[index]
        : `${chart.labels[index]} — ${series.name}: ${formatPointValue(value)}`;
      appendSvgElement(point, "title", {}, tooltip);
      chartPoints.push({ x: x(index), y: y(value), tooltip });
    });
  });

  const legendY = 470;
  let legendX = left;
  chart.series.forEach((series) => {
    appendSvgElement(svg, "line", {
      x1: legendX,
      x2: legendX + 20,
      y1: legendY,
      y2: legendY,
      stroke: series.color,
      class: "legend-line",
    });
    appendSvgElement(svg, "text", {
      x: legendX + 27,
      y: legendY + 4,
      class: "legend-label",
    }, series.name);
    legendX += 27 + series.name.length * 8 + 34;
  });
  chartPointsBySvg.set(svg, chartPoints);
}

function renderPacmanPie(svg) {
  const width = 960;
  const height = 490;
  const centerX = 480;
  const centerY = 225;
  const radius = 175;
  const startAngle = -30 * Math.PI / 180;
  const endAngle = 30 * Math.PI / 180;
  const startX = centerX + radius * Math.cos(startAngle);
  const startY = centerY + radius * Math.sin(startAngle);
  const endX = centerX + radius * Math.cos(endAngle);
  const endY = centerY + radius * Math.sin(endAngle);

  svg.replaceChildren();
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  svg.setAttribute("aria-label", "Pie chart: Pac-Man 83.3 percent, Not Pac-Man 16.7 percent");
  appendSvgElement(svg, "circle", {
    cx: centerX,
    cy: centerY,
    r: radius,
    fill: "#ffd43b",
  });
  appendSvgElement(svg, "path", {
    d: `M ${centerX} ${centerY} L ${startX} ${startY} A ${radius} ${radius} 0 0 1 ${endX} ${endY} Z`,
    fill: "#111111",
    class: "pacman-not-slice",
  });

  appendSvgElement(svg, "rect", {
    x: 345,
    y: 440,
    width: 14,
    height: 14,
    fill: "#ffd43b",
  });
  appendSvgElement(svg, "text", {
    x: 367,
    y: 452,
    class: "legend-label",
  }, "Pac-Man — 83.3%");
  appendSvgElement(svg, "rect", {
    x: 540,
    y: 440,
    width: 14,
    height: 14,
    fill: "#111111",
    class: "pacman-not-slice",
  });
  appendSvgElement(svg, "text", {
    x: 562,
    y: 452,
    class: "legend-label",
  }, "Not Pac-Man — 16.7%");
  chartPointsBySvg.set(svg, []);
}

function renderElectionPie(svg, chart, year) {
  const width = 960;
  const height = 490;
  const centerX = 480;
  const centerY = 215;
  const radius = 165;
  const yearIndex = chart.labels.indexOf(year);
  const shares = chart.series.map((series) => ({
    name: series.name,
    color: series.color,
    value: Math.max(0, series.values[yearIndex] || 0),
  }));
  const total = shares.reduce((sum, party) => sum + party.value, 0);
  const formatPercent = (value) => `${((total ? value / total : 0) * 100).toFixed(1)}%`;

  svg.replaceChildren();
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  svg.setAttribute(
    "aria-label",
    `Pie chart: ${shares.map((party) => `${party.name} ${formatPercent(party.value)}`).join(", ")}`,
  );

  let startAngle = -Math.PI / 2;
  shares.forEach((party) => {
    if (!party.value || !total) return;
    const share = party.value / total;
    const endAngle = startAngle + share * 2 * Math.PI;
    if (share === 1) {
      const circle = appendSvgElement(svg, "circle", {
        cx: centerX,
        cy: centerY,
        r: radius,
        fill: party.color,
        class: "election-pie-slice",
      });
      appendSvgElement(circle, "title", {}, `${party.name}: 100%`);
    } else {
      const startX = centerX + radius * Math.cos(startAngle);
      const startY = centerY + radius * Math.sin(startAngle);
      const endX = centerX + radius * Math.cos(endAngle);
      const endY = centerY + radius * Math.sin(endAngle);
      const slice = appendSvgElement(svg, "path", {
        d: `M ${centerX} ${centerY} L ${startX} ${startY} A ${radius} ${radius} 0 ${share > 0.5 ? 1 : 0} 1 ${endX} ${endY} Z`,
        fill: party.color,
        class: "election-pie-slice",
      });
      appendSvgElement(
        slice,
        "title",
        {},
        `${party.name}: ${formatPercent(party.value)}`,
      );
    }
    startAngle = endAngle;
  });

  const columnWidth = width / shares.length;
  shares.forEach((party, index) => {
    const x = index * columnWidth + (columnWidth - 150) / 2;
    appendSvgElement(svg, "rect", {
      x,
      y: 430,
      width: 14,
      height: 14,
      fill: party.color,
    });
    appendSvgElement(svg, "text", {
      x: x + 21,
      y: 442,
      class: "legend-label",
    }, `${party.name} — ${formatPercent(party.value)}`);
  });
  chartPointsBySvg.set(svg, []);
}

async function loadElectionPie(chart) {
  const sequence = ++chart.requestSequence;
  chart.status.textContent = "Loading chart…";
  chart.chartArea.hidden = true;

  try {
    const response = await fetch("/api/datasets/us_presidential_elections");
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error || "Unable to load election data.");
    if (sequence !== chart.requestSequence) return;

    const electionChart = payload.chart;
    const yearSelect = document.createElement("select");
    yearSelect.setAttribute("aria-label", "Election year");
    yearSelect.replaceChildren(...electionChart.labels.map((year) => {
      const option = document.createElement("option");
      option.value = year;
      option.textContent = year;
      return option;
    }));
    yearSelect.value = electionChart.labels[electionChart.labels.length - 1];
    yearSelect.addEventListener("change", () => {
      chart.chartTitle.textContent = `Presidential vote share — United States, ${yearSelect.value}`;
      renderElectionPie(chart.svg, electionChart, yearSelect.value);
    });
    const label = document.createElement("label");
    label.className = "control";
    const labelText = document.createElement("span");
    labelText.textContent = "Election year";
    label.append(labelText, yearSelect);
    chart.filterControls.replaceChildren(label);

    chart.description.textContent = "National party vote share for the selected U.S. presidential election.";
    chart.chartTitle.textContent = `Presidential vote share — United States, ${yearSelect.value}`;
    renderElectionPie(chart.svg, electionChart, yearSelect.value);
    chart.chartArea.hidden = false;
    chart.status.textContent = "";
    chart.hasLoaded = true;
  } catch (error) {
    if (sequence !== chart.requestSequence) return;
    chart.status.textContent = error.message;
  }
}

async function loadCryptoPrices(chart) {
  const sequence = ++chart.requestSequence;
  chart.description.textContent =
    "Live USD prices for Bitcoin, Ethereum, USD Coin, and Tether. Values update once per minute.";
  chart.cryptoPricesTitle.textContent = "Cryptocurrency prices";
  chart.status.textContent = "Loading prices…";
  chart.cryptoPricesArea.hidden = true;
  chart.chartArea.hidden = true;
  chart.tableArea.hidden = true;
  chart.cryptoPriceGrid.replaceChildren();

  let requestInFlight = false;
  const refresh = async () => {
    if (requestInFlight || sequence !== chart.requestSequence) return;
    requestInFlight = true;
    try {
      const response = await fetch("/api/renderers/crypto-prices");
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Unable to load cryptocurrency prices.");
      if (sequence !== chart.requestSequence) return;

      const priceCards = payload.prices.map((price) => {
        const item = document.createElement("div");
        item.className = "crypto-price";
        const name = document.createElement("dt");
        name.textContent = price.name;
        const value = document.createElement("dd");
        value.textContent = new Intl.NumberFormat(undefined, {
          style: "currency",
          currency: "USD",
          maximumFractionDigits: 2,
        }).format(price.usd);
        item.append(name, value);
        return item;
      });
      chart.cryptoPriceGrid.replaceChildren(...priceCards);
      renderCryptoHistory(chart.cryptoHistoryChart, payload.history);
      chart.cryptoPricesUpdated.textContent =
        `Updated ${new Date(payload.updatedAt).toLocaleTimeString()} · Values update once per minute.`;
      chart.cryptoPricesArea.hidden = false;
      chart.status.textContent = "";
      chart.hasLoaded = true;
    } catch (error) {
      if (sequence !== chart.requestSequence) return;
      chart.status.textContent = error.message;
    } finally {
      requestInFlight = false;
    }
  };

  await refresh();
  if (sequence === chart.requestSequence) {
    chart.cryptoRefreshTimer = window.setInterval(refresh, 60_000);
  }
}

function renderCryptoHistory(svg, history) {
  const width = 960;
  const height = 432;
  const left = 150;
  const right = 940;
  const top = 18;
  const laneHeight = 96;
  const x = (index) => left + (history.length < 2
    ? (right - left) / 2
    : index * (right - left) / (history.length - 1));

  svg.replaceChildren();
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  svg.setAttribute("aria-label", "USD price history for four cryptocurrencies — recent values");

  cryptoHistorySeries.forEach((series, seriesIndex) => {
    const laneTop = top + seriesIndex * laneHeight;
    const laneBottom = laneTop + laneHeight - 22;
    const values = history
      .map((point) => point.prices[series.id])
      .filter((value) => Number.isFinite(value));
    if (!values.length) return;

    const minimum = Math.min(...values);
    const maximum = Math.max(...values);
    const padding = maximum === minimum
      ? Math.max(Math.abs(minimum) * 0.001, 0.000001)
      : (maximum - minimum) * 0.12;
    const y = (value) => laneBottom
      - ((value - (minimum - padding)) / (maximum - minimum + 2 * padding))
        * (laneBottom - laneTop);
    const formatPrice = (value) => new Intl.NumberFormat(undefined, {
      style: "currency",
      currency: "USD",
      maximumFractionDigits: value < 2 ? 4 : 2,
    }).format(value);

    appendSvgElement(svg, "text", {
      x: 8,
      y: laneTop + 16,
      class: "crypto-history-label",
    }, series.name);
    appendSvgElement(svg, "text", {
      x: 8,
      y: laneTop + 34,
      class: "crypto-history-axis",
    }, formatPrice(maximum));
    appendSvgElement(svg, "text", {
      x: 8,
      y: laneBottom,
      class: "crypto-history-axis",
    }, formatPrice(minimum));
    appendSvgElement(svg, "line", {
      x1: left,
      y1: laneTop,
      x2: right,
      y2: laneTop,
      class: "crypto-history-grid",
    });

    const points = history
      .map((point, index) => ({
        index,
        value: point.prices[series.id],
        timestamp: point.timestamp,
      }))
      .filter((point) => Number.isFinite(point.value));
    const path = points
      .map((point, index) =>
        `${index === 0 ? "M" : "L"} ${x(point.index)} ${y(point.value)}`)
      .join(" ");
    appendSvgElement(svg, "path", {
      d: path,
      class: "crypto-history-line",
      stroke: series.color,
    });
    points.forEach((point) => {
      const circle = appendSvgElement(svg, "circle", {
        cx: x(point.index),
        cy: y(point.value),
        r: 4,
        fill: series.color,
        class: "crypto-history-point",
        "data-tooltip": `${series.name}: ${formatPrice(point.value)} at ${new Date(point.timestamp).toLocaleTimeString()}`,
      });
      appendSvgElement(
        circle,
        "title",
        {},
        `${series.name}: ${formatPrice(point.value)} at ${new Date(point.timestamp).toLocaleTimeString()}`,
      );
    });
  });

  const firstTimestamp = history[0]?.timestamp;
  const lastTimestamp = history[history.length - 1]?.timestamp;
  if (firstTimestamp && lastTimestamp) {
    appendSvgElement(svg, "text", {
      x: left,
      y: height - 3,
      class: "crypto-history-axis",
    }, new Date(firstTimestamp).toLocaleTimeString());
    appendSvgElement(svg, "text", {
      x: right,
      y: height - 3,
      "text-anchor": "end",
      class: "crypto-history-axis",
    }, new Date(lastTimestamp).toLocaleTimeString());
  }
}

async function loadDataset(chart) {
  const sequence = ++chart.requestSequence;
  const datasetId = chart.visualizationSelect.value;
  if (!datasetId) return;

  chart.hasLoaded = false;
  const query = new URLSearchParams();
  for (const filter of chart.currentFilters) {
    query.set(filter.id, filter.select.value);
  }
  const suffix = query.size ? `?${query}` : "";
  chart.status.textContent = "Loading visualization…";
  chart.chartArea.hidden = true;
  chart.tableArea.hidden = true;

  try {
    const response = await fetch(`/api/datasets/${encodeURIComponent(datasetId)}${suffix}`);
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error || "Unable to load this dataset.");
    if (sequence !== chart.requestSequence) return;

    chart.description.textContent = payload.description;
    if (payload.table) {
      renderTable(chart, payload.table);
      chart.status.textContent = "";
      chart.hasLoaded = true;
      return;
    }

    chart.currentFilters = payload.filters.map((filter) => {
      const label = document.createElement("label");
      label.className = "control";
      const labelText = document.createElement("span");
      labelText.textContent = filter.label;
      const select = document.createElement("select");
      select.setAttribute("aria-label", filter.label);
      select.replaceChildren(...filter.options.map((option) => {
        const element = document.createElement("option");
        element.value = option.value;
        element.textContent = option.label;
        element.selected = option.value === filter.value;
        return element;
      }));
      select.addEventListener("change", () => loadDataset(chart));
      label.append(labelText, select);
      return { id: filter.id, select, label };
    });
    chart.filterControls.replaceChildren(...chart.currentFilters.map((filter) => filter.label));

    chart.chartTitle.textContent = payload.chart.title;
    renderLineChart(chart.svg, payload.chart);
    chart.chartArea.hidden = false;
    chart.status.textContent = "";
    chart.hasLoaded = true;
  } catch (error) {
    if (sequence !== chart.requestSequence) return;
    chart.status.textContent = error.message;
  }
}

function renderTable(chart, tableData) {
  const { columns, rows } = tableData;
  const visibleColumns = new Set(
    columns.filter((column) => column.key !== "index").map((column) => column.key),
  );
  let sortColumn = null;
  let sortDirection = 1;
  let searchTerm = "";

  chart.tableTitle.textContent = tableData.title;
  chart.tableControls.replaceChildren();

  const searchLabel = document.createElement("label");
  searchLabel.className = "control";
  const searchLabelText = document.createElement("span");
  searchLabelText.textContent = "Filter rows";
  const searchInput = document.createElement("input");
  searchInput.type = "search";
  searchInput.setAttribute("aria-label", "Filter book sales rows");
  searchLabel.append(searchLabelText, searchInput);

  const columnPicker = document.createElement("details");
  columnPicker.className = "column-picker";
  const columnSummary = document.createElement("summary");
  columnSummary.textContent = "Show/hide columns";
  columnPicker.append(columnSummary);
  const columnOptions = document.createElement("div");
  columnOptions.className = "column-options";
  columnPicker.append(columnOptions);

  const table = document.createElement("table");
  table.className = "data-table";
  const caption = document.createElement("caption");
  caption.className = "visually-hidden";
  caption.textContent = tableData.title;
  const head = document.createElement("thead");
  const headerRow = document.createElement("tr");
  const body = document.createElement("tbody");
  const headers = new Map();
  columns.forEach((column) => {
    const header = document.createElement("th");
    header.scope = "col";
    header.hidden = !visibleColumns.has(column.key);
    header.setAttribute("aria-sort", "none");
    const sortButton = document.createElement("button");
    sortButton.type = "button";
    sortButton.className = "table-sort";
    sortButton.textContent = column.label;
    sortButton.addEventListener("click", () => {
      if (sortColumn === column.key) {
        sortDirection *= -1;
      } else {
        sortColumn = column.key;
        sortDirection = 1;
      }
      updateRows();
    });
    header.append(sortButton);
    headerRow.append(header);
    headers.set(column.key, header);

    const optionLabel = document.createElement("label");
    optionLabel.className = "column-option";
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = visibleColumns.has(column.key);
    checkbox.addEventListener("change", () => {
      if (checkbox.checked) {
        visibleColumns.add(column.key);
      } else {
        visibleColumns.delete(column.key);
      }
      updateColumnVisibility();
    });
    optionLabel.append(checkbox, document.createTextNode(column.label));
    columnOptions.append(optionLabel);
  });
  head.append(headerRow);
  table.append(caption, head, body);

  function updateColumnVisibility() {
    columns.forEach((column, index) => {
      const visible = visibleColumns.has(column.key);
      headers.get(column.key).hidden = !visible;
      for (const row of body.rows) {
        row.cells[index].hidden = !visible;
      }
    });
  }

  function updateRows() {
    const filteredRows = rows.filter((row) => searchTerm === ""
      || columns.some((column) => String(row[column.key] ?? "")
        .toLocaleLowerCase()
        .includes(searchTerm)));
    if (sortColumn) {
      const column = columns.find((item) => item.key === sortColumn);
      filteredRows.sort((left, right) => {
        const leftValue = left[sortColumn] ?? "";
        const rightValue = right[sortColumn] ?? "";
        if (!leftValue || !rightValue) {
          return leftValue ? -1 : rightValue ? 1 : 0;
        }
        const comparison = column.type === "number"
          ? Number(leftValue) - Number(rightValue)
          : String(leftValue).localeCompare(String(rightValue), undefined, {
            numeric: true,
            sensitivity: "base",
          });
        return comparison * sortDirection;
      });
    }

    body.replaceChildren();
    filteredRows.forEach((row) => {
      const tableRow = document.createElement("tr");
      columns.forEach((column) => {
        const cell = document.createElement("td");
        const value = row[column.key] ?? "";
        if (["Book Name", "Author"].includes(column.key) && value.length > 50) {
          cell.className = "data-cell-compact";
          cell.title = value;
          cell.textContent = `${value.slice(0, 47)}...`;
        } else {
          cell.textContent = value;
        }
        cell.hidden = !visibleColumns.has(column.key);
        tableRow.append(cell);
      });
      body.append(tableRow);
    });
    columns.forEach((column) => {
      const header = headers.get(column.key);
      header.setAttribute(
        "aria-sort",
        column.key !== sortColumn
          ? "none"
          : sortDirection === 1 ? "ascending" : "descending",
      );
    });
    chart.tableRowCount.textContent =
      `Showing ${filteredRows.length} of ${rows.length} rows`;
  }

  searchInput.addEventListener("input", () => {
    searchTerm = searchInput.value.trim().toLocaleLowerCase();
    updateRows();
  });
  chart.tableControls.append(searchLabel, columnPicker);
  chart.tableScroll.replaceChildren(table);
  chart.tableArea.hidden = false;
  updateRows();
}

function selectVisualization(chart) {
  if (chart.cryptoRefreshTimer !== null) {
    window.clearInterval(chart.cryptoRefreshTimer);
    chart.cryptoRefreshTimer = null;
  }
  chart.currentFilters = [];
  chart.filterControls.replaceChildren();
  chart.tableArea.hidden = true;
  chart.cryptoPricesArea.hidden = true;
  chart.hasLoaded = false;
  if (chart.visualizationSelect.value === pacmanPieId) {
    chart.requestSequence += 1;
    chart.description.textContent = "Pac-Man makes up five-sixths of the pie; Not Pac-Man is the 60° wedge on the right.";
    chart.chartTitle.textContent = "Pac-Man";
    chart.status.textContent = "";
    renderPacmanPie(chart.svg);
    chart.chartArea.hidden = false;
    chart.hasLoaded = true;
    return;
  }

  if (chart.visualizationSelect.value === electionPieId) {
    loadElectionPie(chart);
    return;
  }

  if (chart.visualizationSelect.value === cryptoPricesId) {
    loadCryptoPrices(chart);
    return;
  }

  chart.description.textContent = "";
  loadDataset(chart);
}

function setLayout(layout) {
  chartGrid.className = `chart-grid layout-${layout}`;
  layoutButtons.forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.layout === layout));
  });

  const visibleCount = layout === "single" ? 1 : charts.length;
  charts.forEach((chart, index) => {
    chart.card.hidden = index >= visibleCount;
    if (index < visibleCount && !chart.hasLoaded) selectVisualization(chart);
  });
}

async function initialize() {
  try {
    const response = await fetch("/api/datasets");
    const datasets = await response.json();
    if (!response.ok) throw new Error("Unable to load available datasets.");
    charts.forEach((chart) => {
      const datasetGroup = document.createElement("optgroup");
      datasetGroup.label = "Datasets";
      datasetGroup.append(...datasets.map((dataset) => {
        const option = document.createElement("option");
        option.value = dataset.id;
        option.textContent = dataset.name;
        return option;
      }));
      const rendererGroup = document.createElement("optgroup");
      rendererGroup.label = "Renderers";
      const pacmanOption = document.createElement("option");
      pacmanOption.value = pacmanPieId;
      pacmanOption.textContent = "Pac-Man pie chart";
      rendererGroup.append(pacmanOption);
      const electionPieOption = document.createElement("option");
      electionPieOption.value = electionPieId;
      electionPieOption.textContent = "U.S. Presidential Election pie chart";
      const cryptoPricesOption = document.createElement("option");
      cryptoPricesOption.value = cryptoPricesId;
      cryptoPricesOption.textContent = "Live cryptocurrency prices";
      rendererGroup.append(electionPieOption, cryptoPricesOption);
      chart.visualizationSelect.replaceChildren(datasetGroup, rendererGroup);
      chart.visualizationSelect.addEventListener("change", () => selectVisualization(chart));
    });
    layoutButtons.forEach((button) => {
      button.addEventListener("click", () => setLayout(button.dataset.layout));
    });
    themeButtons.forEach((button) => {
      button.addEventListener("click", () => setTheme(button.dataset.theme));
    });
    setLayout("single");
  } catch (error) {
    status.textContent = error.message;
  }
}

initialize();
