const el = id => document.getElementById(id);
const num = new Intl.NumberFormat("en-US");
const pct = n => n == null ? "Unknown" : n.toFixed(2) + "%";
const ms = n => n == null ? "Unknown" : num.format(n) + " ms";
let bounds, current = "home", latest = 0, data;
let sortKey = "name", sortDirection = 1, lastParams = new URLSearchParams();
const titles = { overview: "Dashboard", trends: "Trends", services: "Services", quality: "Data quality" };
const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
const themeButton = el("theme-toggle");
function setTheme(theme) {
  document.body.dataset.theme = theme;
  const next = theme === "dark" ? "light" : "dark";
  themeButton.querySelector("span").textContent = next === "light" ? "Light mode" : "Dark mode";
  themeButton.setAttribute("aria-label", "Switch to " + next + " mode");
  try { localStorage.setItem("pulseboard-theme", theme); } catch {}
}
let savedTheme;
try { savedTheme = localStorage.getItem("pulseboard-theme"); } catch {}
setTheme(savedTheme === "light" ? "light" : "dark");
themeButton.addEventListener("click", () => {
  setTheme(document.body.dataset.theme === "dark" ? "light" : "dark");
});
const video = document.querySelector(".bg-video");
video.addEventListener("loadeddata", () => video.parentElement.classList.add("video-ready"));
video.addEventListener("error", () => video.parentElement.classList.remove("video-ready"));
motion.addEventListener("change", () => {
  if (motion.matches) video.pause();
  else if (current === "home") video.play().catch(() => {});
});
function closeMenu() {
  el("menu-overlay").hidden = true;
  el("menu-toggle").setAttribute("aria-expanded", "false");
  el("menu-toggle").setAttribute("aria-label", "Open menu");
  document.body.classList.remove("menu-open");
}
el("menu-toggle").addEventListener("click", () => {
  if (!el("menu-overlay").hidden) return closeMenu();
  el("menu-overlay").hidden = false;
  el("menu-toggle").setAttribute("aria-expanded", "true");
  el("menu-toggle").setAttribute("aria-label", "Close menu");
  document.body.classList.add("menu-open");
});
el("menu-overlay").addEventListener("click", event => {
  if (event.target === el("menu-overlay") || event.target.closest("a")) closeMenu();
});
window.addEventListener("keydown", event => {
  if (event.key === "Escape" && !el("menu-overlay").hidden) {
    closeMenu();
    el("menu-toggle").focus();
  }
});
window.addEventListener("resize", () => { if (window.innerWidth > 720) closeMenu(); });

function navigate() {
  const route = location.hash.slice(1) || "home";
  current = Object.hasOwn(titles, route) ? route : "home";
  document.body.classList.toggle("home-mode", current === "home");
  el("home").hidden = current !== "home";
  el("workspace").hidden = current === "home";
  if (current === "home" && !motion.matches) video.play().catch(() => {});
  else video.pause();
  showView();
  document.querySelectorAll("nav a:not(.menu-action)").forEach(link => {
    if (link.hash === "#" + current) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
  if (current !== "home") el("page-title").textContent = titles[current];
  closeMenu();
  window.scrollTo(0, 0);
}
function showView() {
  document.querySelectorAll("[data-view]").forEach(view => {
    view.hidden = view.dataset.view !== current || !data?.summary;
  });
}
function landingStats(result) {
  const s = result.summary;
  if (!s) return;
  el("home-trust").textContent = result.services.length + " services · " +
    (Math.round((Date.parse(result.bounds.end) - Date.parse(result.bounds.start)) / 86400000) + 1) + " days";
  el("stat-latency-name").textContent = s.slow?.name || "Unknown service";
  const c = result.cleaning;
  el("landing-quality").textContent = "Data quality · " + c.input + " rows in · " +
    c.duplicates + (c.duplicates === 1 ? " duplicate removed · " : " duplicates removed · ") +
    c.held + (c.held === 1 ? " record held back" : " records held back");
  const values = [
    ["stat-requests", s.requests / 1000000, 1, "M"],
    ["stat-rate", s.rate, 2, "%"],
    ["stat-latency", s.slow?.latency, 0, "ms"],
    ["stat-services", result.services.length, 0, ""]
  ];
  function count() {
    values.forEach(([id, value, decimals, suffix], i) => {
      if (value == null) { el(id).textContent = "Unknown"; return; }
      const show = n => { el(id).textContent = n.toFixed(decimals) + suffix; };
      if (motion.matches) return show(value);
      setTimeout(() => {
        const start = performance.now(), duration = 1500 + i * 80;
        function frame(now) {
          const t = Math.min(1, (now - start) / duration);
          show(value * (1 - (1 - t) ** 3));
          if (t < 1) requestAnimationFrame(frame);
        }
        requestAnimationFrame(frame);
      }, 480 + i * 90);
    });
  }
  const observer = new IntersectionObserver(entries => {
    if (entries.some(entry => entry.isIntersecting)) { count(); observer.disconnect(); }
  }, { threshold: .25 });
  observer.observe(document.querySelector(".landing-stats"));
}
function change(a, b, unit) {
  if (a == null || b == null) return "Week comparison unavailable";
  const d = a - b;
  const value = unit === "pp" ? Math.abs(d).toFixed(2) : num.format(Math.abs(d));
  return (d > 0 ? "+" : d < 0 ? "−" : "") + value + " " + unit + " vs prior 7 days";
}
function chart(days, target) {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 800 235");
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", "Daily error rate over the selected period");
  function shape(tag, attrs, label) {
    const node = document.createElementNS(ns, tag);
    for (const [key, val] of Object.entries(attrs)) node.setAttribute(key, val);
    if (label) node.textContent = label;
    svg.append(node);
  }
  const max = Math.max(.1, ...days.map(d => d.rate || 0)) * 1.15;
  const x = i => 62 + i * 715 / Math.max(1, days.length - 1);
  const y = v => 195 - v / max * 175;
  for (let i = 0; i <= 4; i++) {
    const v = max * i / 4;
    shape("line", { x1: 62, x2: 777, y1: y(v), y2: y(v), stroke: "#ffffff20" });
    shape("text", { x: 51, y: y(v) + 4, "text-anchor": "end", fill: "#aaa", "font-size": 12 }, v.toFixed(2) + "%");
  }
  let line = "";
  days.forEach((day, i) => {
    if (day.rate == null) return;
    const connected = i > 0 && days[i - 1].rate != null;
    line += (connected ? " L" : " M") + x(i) + " " + y(day.rate);
  });
  shape("path", { d: line, fill: "none", stroke: "#fff", "stroke-width": 3, "stroke-linejoin": "round" });
  days.forEach((day, i) => {
    if (day.rate != null) shape("circle", { cx: x(i), cy: y(day.rate), r: 3, fill: "#bbb" });
  });
  for (const i of [...new Set([0, Math.floor((days.length - 1) / 2), days.length - 1])]) {
    shape("text", { x: x(i), y: 222, "text-anchor": i === 0 ? "start" : "end", fill: "#aaa", "font-size": 12 }, days[i].date);
  }
  el(target).replaceChildren(svg);
}
function render(result) {
  const s = result.summary;
  const c = result.cleaning;
  el("period").textContent = s ? s.start + " – " + s.end + " · Daily aggregates" : "No records in this selection";
  document.querySelectorAll(".counts").forEach(node => {
    node.textContent = c.input + " rows in · " + c.output + " cleaned · " + result.rows.length + " in view · " +
      c.duplicates + (c.duplicates === 1 ? " duplicate removed · " : " duplicates removed · ") +
      c.normalized + (c.normalized === 1 ? " name normalized · " : " names normalized · ") +
      c.held + " held back · " + c.unknown + " values unknown";
  });
  document.querySelectorAll(".warning").forEach(node => node.textContent = result.warnings.join(" "));
  el("quality-details").textContent = result.held.map(item =>
    item.row.date + " · " + item.row.service + " · " + item.reason
  ).join(" | ");
  if (!s) return;
  el("rate").textContent = pct(s.rate);
  el("rate-trend").textContent = change(s.recentRate, s.priorRate, "pp");
  el("worst").textContent = s.worst ? s.worst.name + " · " + pct(s.worst.rate) : "Unknown";
  el("worst-trend").textContent = s.worst ? change(s.worst.recentRate, s.worst.priorRate, "pp") : "";
  el("slow").textContent = s.slow ? s.slow.name + " · " + ms(s.slow.latency) : "Unknown";
  el("slow-trend").textContent = s.slow ? change(s.slow.recentLatency, s.slow.priorLatency, "ms") : "";
  el("insights").hidden = !s.insights.length;
  el("insight-list").replaceChildren(...s.insights.map(item => {
    const li = document.createElement("li");
    li.textContent = item.text;
    return li;
  }));
  document.querySelectorAll(".requests").forEach(node => node.textContent = num.format(s.requests) + " requests");
  chart(s.daily, "overview-chart");
  chart(s.daily, "trend-chart");
  el("weekly").textContent = "Last 7 days " + pct(s.recentRate) + " · Previous 7 days " + pct(s.priorRate);
  renderTable();
}
function visibleServices() {
  const query = el("table-search").value.trim().toLowerCase();
  return (data?.summary?.services || []).filter(s => s.name.toLowerCase().includes(query))
    .sort((a, b) => {
      const x = a[sortKey], y = b[sortKey];
      if (x == null) return y == null ? 0 : 1;
      if (y == null) return -1;
      return sortDirection * (typeof x === "string" ? x.localeCompare(y) : x - y);
    });
}
function renderTable() {
  const services = visibleServices();
  el("table-empty").hidden = services.length > 0;
  el("export").disabled = services.length === 0;
  document.querySelectorAll("[data-sort]").forEach(button => {
    const th = button.parentElement;
    if (button.dataset.sort === sortKey) th.setAttribute("aria-sort", sortDirection === 1 ? "ascending" : "descending");
    else th.removeAttribute("aria-sort");
  });
  el("service-rows").replaceChildren(...services.map(service => {
    const tr = document.createElement("tr");
    const cost = service.costPerThousand == null ? "Unknown" : "$" + service.costPerThousand.toFixed(2);
    for (const value of [service.name, null, num.format(service.requests), pct(service.rate), ms(service.latency), cost]) {
      const td = document.createElement("td");
      if (value === null) {
        const badge = document.createElement("span");
        badge.className = "health-badge " + service.health.label.toLowerCase().replace(" ", "-");
        badge.textContent = service.health.label;
        badge.title = service.health.reason;
        td.append(badge);
      } else td.textContent = value;
      tr.append(td);
    }
    return tr;
  }));
}
el("table-search").addEventListener("input", renderTable);
document.querySelectorAll("[data-sort]").forEach(button => button.addEventListener("click", () => {
  const key = button.dataset.sort;
  sortDirection = key === sortKey ? -sortDirection : key === "name" ? 1 : -1;
  sortKey = key;
  renderTable();
}));
el("export").addEventListener("click", () => {
  const names = new Set(visibleServices().map(s => s.name));
  const rows = (data?.rows || []).filter(r => names.has(r.service));
  const fields = ["date", "service", "region", "requests", "errors", "p95_ms", "cost_usd"];
  const quote = value => '"' + String(value ?? "").replaceAll('"', '""') + '"';
  const csv = [fields.join(","), ...rows.map(row => fields.map(key => quote(row[key])).join(","))].join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "pulseboard-usage.csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
async function load(params = new URLSearchParams()) {
  const id = ++latest;
  lastParams = new URLSearchParams(params);
  el("loading").hidden = false;
  el("loading").textContent = "Loading...";
  el("error-box").hidden = true;
  el("workspace").setAttribute("aria-busy", "true");
  try {
    const response = await fetch("/api/usage?" + params);
    if (!response.ok) throw new Error("Request failed");
    const result = await response.json();
    if (id !== latest) return;
    data = result;
    bounds = result.bounds;
    if (el("service").options.length === 1) {
      landingStats(result);
      for (const name of result.services) el("service").add(new Option(name, name));
      for (const input of [el("from"), el("to")]) {
        input.min = bounds.start;
        input.max = bounds.end;
      }
      el("from").value = bounds.start;
      el("to").value = bounds.end;
    }
    render(result);
    if (!result.summary) {
      el("error").textContent = "No records in this selection. Choose another period or service.";
      el("error-box").hidden = false;
      el("retry").hidden = true;
    }
    showView();
  } catch (error) {
    if (id === latest) {
      data = null;
      showView();
      el("error").textContent = "We couldn’t load usage data. Please try again.";
      el("error-box").hidden = false;
      el("retry").hidden = false;
    }
  } finally {
    if (id === latest) {
      el("loading").hidden = true;
      el("workspace").setAttribute("aria-busy", "false");
    }
  }
}
el("retry").addEventListener("click", () => load(lastParams));
function applyFilters() {
  if (!bounds) return;
  const params = new URLSearchParams();
  if (el("service").value) params.set("service", el("service").value);
  const range = el("range").value;
  if (range === "custom") {
    const start = el("from").value, end = el("to").value;
    if (!start || !end || start > end) {
      el("error").textContent = "Choose a start date on or before the end date.";
      el("error-box").hidden = false;
      el("retry").hidden = true;
      return;
    }
    params.set("from", start);
    params.set("to", end);
  } else if (range !== "all") {
    const start = new Date(Date.parse(bounds.end) - (Number(range) - 1) * 86400000).toISOString().slice(0, 10);
    params.set("from", start < bounds.start ? bounds.start : start);
    params.set("to", bounds.end);
  }
  load(params);
}
el("service").addEventListener("change", applyFilters);
el("range").addEventListener("change", () => {
  el("custom-range").hidden = el("range").value !== "custom";
  if (el("range").value !== "custom") applyFilters();
});
el("custom-range").addEventListener("submit", event => { event.preventDefault(); applyFilters(); });
window.addEventListener("hashchange", navigate);
navigate();
load();
