const state = {
  tenantId: "tenantA",
  userId: "analyst-1",
  refreshMs: 5000,
  timer: null,
};

function $(id) {
  return document.getElementById(id);
}

function fmtTime(iso) {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString();
}

function setApiStatus(text, mode) {
  const el = $("apiStatus");
  el.textContent = text;
  el.className = `pill ${mode}`;
}

function eventRowHtml(e) {
  const blocked = Number(e.blocked) === 1;
  const rowClass = blocked ? "blocked" : "allowed";
  return `
    <tr class="${rowClass}">
      <td>${e.id ?? "-"}</td>
      <td>${fmtTime(e.timestamp)}</td>
      <td>${e.route || "-"}</td>
      <td>${e.source || "-"}</td>
      <td>${e.rule_id || e.ruleId || "-"}</td>
      <td>${e.status_code || e.statusCode || "-"}</td>
      <td>${e.tenantId || e.tenant_id || "-"}</td>
      <td>${e.userId || e.user_id || "-"}</td>
    </tr>
  `;
}

function renderEvents(items) {
  const body = $("eventsTable");
  if (!items.length) {
    body.innerHTML = '<tr><td colspan="8" class="empty">No events for this tenant.</td></tr>';
    return;
  }
  body.innerHTML = items.map(eventRowHtml).join("");
}

function renderTopList(elementId, rows, keyName) {
  const list = $(elementId);
  if (!rows || !rows.length) {
    list.innerHTML = '<li class="empty">No data</li>';
    return;
  }

  list.innerHTML = rows
    .map((row) => {
      const key = row[keyName] || "unknown";
      const count = row.count || 0;
      return `<li><span>${key}</span><span class="badge">${count}</span></li>`;
    })
    .join("");
}

async function fetchJSON(path, options = {}) {
  const headers = Object.assign({}, options.headers || {}, {
    "x-tenant-id": state.tenantId,
    "x-user-id": state.userId,
  });

  const res = await fetch(path, Object.assign({}, options, { headers }));
  const text = await res.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = { raw: text };
  }
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

function calcTopRule(items) {
  const map = new Map();
  items.forEach((it) => {
    if (Number(it.blocked) !== 1) return;
    const key = it.rule_id || it.ruleId || "unknown";
    map.set(key, (map.get(key) || 0) + 1);
  });

  let best = "-";
  let max = 0;
  map.forEach((value, key) => {
    if (value > max) {
      max = value;
      best = `${key} (${value})`;
    }
  });
  return best;
}

async function loadData() {
  try {
    setApiStatus("Syncing...", "pending");

    const [events, metrics] = await Promise.all([
      fetchJSON(`/api/observability/events?limit=50&tenantId=${encodeURIComponent(state.tenantId)}`),
      fetchJSON(`/api/observability/metrics?windowMinutes=60`),
    ]);

    const items = Array.isArray(events.items) ? events.items : [];
    const blockedCount = items.filter((x) => Number(x.blocked) === 1).length;

    renderEvents(items);
    renderTopList("rulesList", metrics.topRuleIds || [], "rule_id");
    renderTopList("ipList", metrics.topAttackerIps || [], "ip");

    $("totalEvents").textContent = String(items.length);
    $("blockedEvents").textContent = String(blockedCount);
    $("topRule").textContent = calcTopRule(items);
    $("lastUpdate").textContent = new Date().toLocaleTimeString();

    setApiStatus("API Connected", "up");
  } catch (err) {
    setApiStatus("API Error", "down");
    $("lastUpdate").textContent = "Error";
    $("eventsTable").innerHTML = `<tr><td colspan="8" class="empty">${err.message}</td></tr>`;
  }
}

function restartPolling() {
  if (state.timer) clearInterval(state.timer);
  state.timer = setInterval(loadData, state.refreshMs);
}

function applyControls() {
  state.tenantId = $("tenantInput").value.trim() || "tenantA";
  state.userId = $("userInput").value.trim() || "analyst-1";
  const seconds = Number($("refreshInput").value || 5);
  state.refreshMs = Math.max(2000, seconds * 1000);
  loadData();
  restartPolling();
}

$("applyBtn").addEventListener("click", applyControls);
$("reloadBtn").addEventListener("click", loadData);

applyControls();
