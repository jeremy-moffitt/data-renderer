const status = document.querySelector("#status");
const chartGrid = document.querySelector("#chart-grid");
const layoutButtons = document.querySelectorAll(".layout-button");
const chartCards = [...document.querySelectorAll(".chart-card")];
const charts = chartCards.map((card) => ({
  card,
  visualizationSelect: card.querySelector(".visualization-select"),
  filterControls: card.querySelector(".filter-controls"),
  description: card.querySelector(".dataset-description"),
  status: card.querySelector(".chart-status"),
  chartArea: card.querySelector(".chart-area"),
  chartTitle: card.querySelector(".chart-title"),
  svg: card.querySelector(".line-chart"),
  currentFilters: [],
  requestSequence: 0,
}));

const svgNamespace = "http://www.w3.org/2000/svg";
const chartPointsBySvg = new WeakMap();
const pacmanPieId = "pacman-pie";
const electionPieId = "election-pie";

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
  chart.status.textContent = "Loading chart…";
  chart.chartArea.hidden = true;

  try {
    const response = await fetch(`/api/datasets/${encodeURIComponent(datasetId)}${suffix}`);
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error || "Unable to load this dataset.");
    if (sequence !== chart.requestSequence) return;

    chart.description.textContent = payload.description;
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

function selectVisualization(chart) {
  chart.currentFilters = [];
  chart.filterControls.replaceChildren();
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
      rendererGroup.append(electionPieOption);
      chart.visualizationSelect.replaceChildren(datasetGroup, rendererGroup);
      chart.visualizationSelect.addEventListener("change", () => selectVisualization(chart));
    });
    layoutButtons.forEach((button) => {
      button.addEventListener("click", () => setLayout(button.dataset.layout));
    });
    setLayout("single");
  } catch (error) {
    status.textContent = error.message;
  }
}

initialize();
