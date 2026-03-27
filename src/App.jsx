import { useEffect, useMemo, useState } from "react";

const API = {
  events: "/api/observability/events",
  metrics: "/api/observability/metrics",
  policies: "/api/observability/policies",
  policyDefault: "/api/observability/policies/default",
  policyRoute: "/api/observability/policies/route",
  policyProfile: "/api/observability/policies/profile",
  policyAudit: "/api/observability/policies/audit",
};

const POLICY_PRESETS = {
  strict: {
    enableStaticRules: true,
    enableBehaviorGate: true,
    enableAI: true,
    failOpen: false,
    aiBlockRisks: ["low", "medium", "high"],
    rateLimit: { windowMs: 60000, max: 40 },
    botThresholds: { ipReqPerMin: 30, routeReqPerMin: 20, uniquePathsPerMin: 8 },
  },
  balanced: {
    enableStaticRules: true,
    enableBehaviorGate: true,
    enableAI: true,
    failOpen: true,
    aiBlockRisks: ["medium", "high"],
    rateLimit: { windowMs: 60000, max: 120 },
    botThresholds: { ipReqPerMin: 90, routeReqPerMin: 60, uniquePathsPerMin: 30 },
  },
  observe_only: {
    enableStaticRules: true,
    enableBehaviorGate: false,
    enableAI: true,
    failOpen: true,
    aiBlockRisks: ["high"],
    rateLimit: { windowMs: 60000, max: 500 },
    botThresholds: { ipReqPerMin: 500, routeReqPerMin: 500, uniquePathsPerMin: 500 },
  },
};

function fmtDateTime(iso) {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString();
}

function fmtMinuteLabel(minuteText) {
  if (!minuteText) return "-";
  const isoLike = minuteText.replace(" ", "T") + ":00";
  const d = new Date(isoLike);
  if (Number.isNaN(d.getTime())) return minuteText;
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function Header({ apiStatus, onSwitchWorkspace }) {
  const cls = apiStatus === "up" ? "pill up" : apiStatus === "down" ? "pill down" : "pill pending";
  const label = apiStatus === "up" ? "API Connected" : apiStatus === "down" ? "API Error" : "Checking API";

  return (
    <header className="topbar card reveal">
      <div>
        <p className="eyebrow">MicroShield</p>
        <h1>SOC Console</h1>
        <p className="sub">Live attack telemetry for active workspace</p>
      </div>
      <div className="header-actions">
        <span className={cls}>{label}</span>
        <button type="button" className="ghost-btn" onClick={onSwitchWorkspace}>Switch Workspace</button>
      </div>
    </header>
  );
}

function MetricCard({ label, value }) {
  return (
    <article className="metric card">
      <p>{label}</p>
      <h2>{value}</h2>
    </article>
  );
}

function TopList({ title, items, keyField }) {
  return (
    <section>
      <h3>{title}</h3>
      <ul className="list">
        {!items.length && <li className="empty">No data</li>}
        {items.map((item, idx) => (
          <li key={`${title}-${idx}`}>
            <span>{item[keyField] || "unknown"}</span>
            <span className="badge">{item.count || 0}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function TimelineChart({ points }) {
  const ordered = [...points].sort((a, b) => String(a.minute).localeCompare(String(b.minute)));
  const max = Math.max(1, ...ordered.map((p) => Number(p.count || 0)));

  return (
    <article className="card panel chart-panel">
      <h3>Attack Timeline (Last 60 min)</h3>
      {!ordered.length ? (
        <p className="empty">No blocked events in this window.</p>
      ) : (
        <div className="barline-wrap">
          {ordered.map((p) => {
            const count = Number(p.count || 0);
            const heightPct = Math.max(4, Math.round((count / max) * 100));
            return (
              <div key={`${p.minute}-${count}`} className="bar-col" title={`${fmtMinuteLabel(p.minute)}: ${count}`}>
                <div className="bar" style={{ height: `${heightPct}%` }} />
                <span>{fmtMinuteLabel(p.minute)}</span>
              </div>
            );
          })}
        </div>
      )}
    </article>
  );
}

function TrendChart({ history }) {
  const points = history.slice(-24);
  const width = 480;
  const height = 120;

  const polyline = points
    .map((value, idx) => {
      const x = points.length <= 1 ? 0 : (idx / (points.length - 1)) * width;
      const y = height - (Math.max(0, Math.min(100, value)) / 100) * height;
      return `${x},${y}`;
    })
    .join(" ");

  const latest = points.length ? `${points[points.length - 1].toFixed(1)}%` : "-";

  return (
    <article className="card panel chart-panel">
      <div className="panel-head">
        <h3>Block Rate Trend</h3>
        <span className="badge-inline">Now: {latest}</span>
      </div>
      {!points.length ? (
        <p className="empty">Waiting for trend samples...</p>
      ) : (
        <svg viewBox={`0 0 ${width} ${height}`} className="trend-svg" role="img" aria-label="Block rate trend">
          <polyline points={polyline} fill="none" stroke="#0f7f7a" strokeWidth="3" />
        </svg>
      )}
    </article>
  );
}

function AccessPage({ onContinue }) {
  const [tenantId, setTenantId] = useState(import.meta.env.VITE_DEFAULT_TENANT_ID || "tenantA");
  const [userId, setUserId] = useState(import.meta.env.VITE_DEFAULT_USER_ID || "analyst-1");
  const [adminToken, setAdminToken] = useState("");

  return (
    <main className="access-wrap">
      <section className="access-card card reveal">
        <p className="eyebrow">MicroShield</p>
        <h1>User Dashboard Access</h1>
        <p className="sub">Choose your workspace profile to continue.</p>

        <label>
          Tenant ID
          <input value={tenantId} onChange={(e) => setTenantId(e.target.value)} />
        </label>
        <label>
          User ID
          <input value={userId} onChange={(e) => setUserId(e.target.value)} />
        </label>
        <label>
          Admin Token (optional)
          <input value={adminToken} onChange={(e) => setAdminToken(e.target.value)} />
        </label>
        <button
          type="button"
          onClick={() => onContinue({
            tenantId: tenantId.trim() || "tenantA",
            userId: userId.trim() || "analyst-1",
            adminToken: adminToken.trim(),
          })}
        >
          Continue to Dashboard
        </button>
      </section>
    </main>
  );
}

function jsonSafeParse(text, fallback) {
  try {
    return JSON.parse(text);
  } catch {
    return fallback;
  }
}

function pretty(obj) {
  return JSON.stringify(obj, null, 2);
}

function PolicyEditor({
  snapshot,
  routePattern,
  setRoutePattern,
  routeMethod,
  setRouteMethod,
  routePolicyText,
  setRoutePolicyText,
  profileName,
  setProfileName,
  profilePattern,
  setProfilePattern,
  profileMethod,
  setProfileMethod,
  defaultPolicyText,
  setDefaultPolicyText,
  onReload,
  onSaveDefault,
  onUpsertRoute,
  onDeleteRoute,
  onApplyProfile,
  onApplyPreset,
  onEnableAiDemo,
  onDisableAiDemo,
  policyMsg,
}) {
  return (
    <section className="policies-grid reveal">
      <article className="card panel">
        <div className="panel-head">
          <h3>Current Policy Snapshot</h3>
          <button type="button" onClick={onReload}>Reload</button>
        </div>
        <pre className="json-box">{pretty(snapshot)}</pre>
      </article>

      <article className="card panel">
        <h3>Default Policy</h3>
        <textarea
          className="json-input"
          value={defaultPolicyText}
          onChange={(e) => setDefaultPolicyText(e.target.value)}
          rows={12}
        />
        <button type="button" onClick={onSaveDefault}>Save Default Policy</button>
      </article>

      <article className="card panel">
        <h3>Quick Presets</h3>
        <div className="inline-actions">
          <button type="button" onClick={() => onApplyPreset("strict")}>Strict</button>
          <button type="button" onClick={() => onApplyPreset("balanced")}>Balanced</button>
          <button type="button" onClick={() => onApplyPreset("observe_only")}>Observe Only</button>
        </div>
      </article>

      <article className="card panel">
        <h3>One-Click AI Demo</h3>
        <p className="hint">
          Enables AI-only blocking on <strong>GET /api/search</strong> by disabling static and behavior gates for that route.
        </p>
        <div className="inline-actions">
          <button type="button" onClick={onEnableAiDemo}>Enable AI Demo Mode</button>
          <button type="button" className="ghost-btn" onClick={onDisableAiDemo}>Disable AI Demo Mode</button>
        </div>
      </article>

      <article className="card panel">
        <h3>Route Policy</h3>
        <div className="inline-fields">
          <label>
            Pattern
            <input value={routePattern} onChange={(e) => setRoutePattern(e.target.value)} placeholder="/api/comment" />
          </label>
          <label>
            Method
            <input value={routeMethod} onChange={(e) => setRouteMethod(e.target.value)} placeholder="POST" />
          </label>
        </div>
        <textarea
          className="json-input"
          value={routePolicyText}
          onChange={(e) => setRoutePolicyText(e.target.value)}
          rows={10}
        />
        <div className="inline-actions">
          <button type="button" onClick={onUpsertRoute}>Create/Update Route Policy</button>
          <button type="button" className="danger-btn" onClick={onDeleteRoute}>Delete Route Policy</button>
        </div>
      </article>

      <article className="card panel">
        <h3>Apply Profile</h3>
        <label>
          Profile Name
          <input value={profileName} onChange={(e) => setProfileName(e.target.value)} placeholder="strict" />
        </label>
        <p className="hint">Leave pattern blank to apply on default policy. Provide pattern+method for route level profile.</p>
        <div className="inline-fields">
          <label>
            Pattern (optional)
            <input value={profilePattern} onChange={(e) => setProfilePattern(e.target.value)} placeholder="/api/login" />
          </label>
          <label>
            Method (optional)
            <input value={profileMethod} onChange={(e) => setProfileMethod(e.target.value)} placeholder="POST" />
          </label>
        </div>
        <button type="button" onClick={onApplyProfile}>Apply Profile</button>
      </article>

      {policyMsg && <p className="policy-msg">{policyMsg}</p>}
    </section>
  );
}

function PolicyAuditTable({ items, onReload }) {
  return (
    <section className="card panel reveal">
      <div className="panel-head">
        <h3>Policy Audit Log</h3>
        <button type="button" onClick={onReload}>Reload Audit</button>
      </div>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>ID</th>
              <th>Time</th>
              <th>Actor</th>
              <th>Action</th>
              <th>Target</th>
              <th>Key</th>
            </tr>
          </thead>
          <tbody>
            {!items.length && (
              <tr>
                <td className="empty" colSpan="6">No audit records.</td>
              </tr>
            )}
            {items.map((row) => (
              <tr key={row.id}>
                <td>{row.id}</td>
                <td>{fmtDateTime(row.timestamp)}</td>
                <td>{row.actor || "-"}</td>
                <td>{row.action || "-"}</td>
                <td>{row.target_type || "-"}</td>
                <td>{row.target_key || "-"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export default function App() {
  const [session, setSession] = useState(() => {
    try {
      const raw = sessionStorage.getItem("ms_dashboard_session");
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });

  const [refreshSec, setRefreshSec] = useState(5);
  const [events, setEvents] = useState([]);
  const [metrics, setMetrics] = useState({ topRuleIds: [], topAttackerIps: [] });
  const [blockRateHistory, setBlockRateHistory] = useState([]);
  const [apiStatus, setApiStatus] = useState("pending");
  const [lastUpdate, setLastUpdate] = useState("-");
  const [errorText, setErrorText] = useState("");
  const [view, setView] = useState("monitor");

  const [policySnapshot, setPolicySnapshot] = useState({ defaultPolicy: {}, routePolicies: [] });
  const [defaultPolicyText, setDefaultPolicyText] = useState("{}");
  const [routePattern, setRoutePattern] = useState("/api/comment");
  const [routeMethod, setRouteMethod] = useState("POST");
  const [routePolicyText, setRoutePolicyText] = useState(pretty({ enableAI: false, enableStaticRules: true }));
  const [profileName, setProfileName] = useState("strict");
  const [profilePattern, setProfilePattern] = useState("");
  const [profileMethod, setProfileMethod] = useState("POST");
  const [policyMsg, setPolicyMsg] = useState("");
  const [policyAuditItems, setPolicyAuditItems] = useState([]);

  const tenantId = session?.tenantId || "";
  const userId = session?.userId || "";
  const adminToken = session?.adminToken || "";

  const blockedCount = useMemo(() => events.filter((e) => Number(e.blocked) === 1).length, [events]);

  const topRule = useMemo(() => {
    const counts = new Map();
    events.forEach((e) => {
      if (Number(e.blocked) !== 1) return;
      const key = e.rule_id || e.ruleId || "unknown";
      counts.set(key, (counts.get(key) || 0) + 1);
    });

    let best = "-";
    let max = 0;
    counts.forEach((count, key) => {
      if (count > max) {
        max = count;
        best = `${key} (${count})`;
      }
    });
    return best;
  }, [events]);

  async function fetchJSON(url, options = {}) {
    const headers = {
      "x-tenant-id": tenantId,
      "x-user-id": userId,
      ...(options.headers || {}),
    };

    if (options.useAdmin && adminToken) {
      headers["x-admin-token"] = adminToken;
    }

    const res = await fetch(url, {
      method: options.method || "GET",
      headers,
      body: options.body ? JSON.stringify(options.body) : undefined,
    });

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

  async function loadPolicies() {
    const data = await fetchJSON(API.policies);
    setPolicySnapshot(data || { defaultPolicy: {}, routePolicies: [] });
    const dp = data?.defaultPolicy || {};
    setDefaultPolicyText(pretty(dp));
  }

  async function loadPolicyAudit() {
    const data = await fetchJSON(`${API.policyAudit}?limit=100`);
    setPolicyAuditItems(Array.isArray(data.items) ? data.items : []);
  }

  async function saveDefaultPolicy() {
    try {
      const parsed = jsonSafeParse(defaultPolicyText, null);
      if (!parsed || typeof parsed !== "object") {
        throw new Error("Default policy JSON is invalid");
      }
      await fetchJSON(API.policyDefault, {
        method: "PUT",
        useAdmin: true,
        headers: { "content-type": "application/json" },
        body: parsed,
      });
      setPolicyMsg("Default policy updated.");
      await Promise.all([loadPolicies(), loadPolicyAudit()]);
    } catch (err) {
      setPolicyMsg(err.message || "Failed to update default policy");
    }
  }

  async function upsertRoutePolicy() {
    try {
      const parsed = jsonSafeParse(routePolicyText, null);
      if (!parsed || typeof parsed !== "object") {
        throw new Error("Route policy JSON is invalid");
      }
      const payload = {
        pattern: routePattern.trim(),
        method: (routeMethod || "*").trim().toUpperCase(),
        policy: parsed,
      };
      if (!payload.pattern) throw new Error("Route pattern is required");

      await fetchJSON(API.policyRoute, {
        method: "PUT",
        useAdmin: true,
        headers: { "content-type": "application/json" },
        body: payload,
      });
      setPolicyMsg("Route policy saved.");
      await Promise.all([loadPolicies(), loadPolicyAudit()]);
    } catch (err) {
      setPolicyMsg(err.message || "Failed to save route policy");
    }
  }

  async function deleteRoutePolicy() {
    try {
      const payload = {
        pattern: routePattern.trim(),
        method: (routeMethod || "*").trim().toUpperCase(),
      };
      if (!payload.pattern) throw new Error("Route pattern is required");
      await fetchJSON(API.policyRoute, {
        method: "DELETE",
        useAdmin: true,
        headers: { "content-type": "application/json" },
        body: payload,
      });
      setPolicyMsg("Route policy deleted.");
      await Promise.all([loadPolicies(), loadPolicyAudit()]);
    } catch (err) {
      setPolicyMsg(err.message || "Failed to delete route policy");
    }
  }

  async function applyProfile() {
    try {
      const payload = {
        profile: profileName.trim().toLowerCase(),
      };
      if (!payload.profile) throw new Error("Profile name is required");

      if (profilePattern.trim()) {
        payload.pattern = profilePattern.trim();
        payload.method = (profileMethod || "*").trim().toUpperCase();
      }

      await fetchJSON(API.policyProfile, {
        method: "POST",
        useAdmin: true,
        headers: { "content-type": "application/json" },
        body: payload,
      });
      setPolicyMsg("Profile applied.");
      await Promise.all([loadPolicies(), loadPolicyAudit()]);
    } catch (err) {
      setPolicyMsg(err.message || "Failed to apply profile");
    }
  }

  async function applyPreset(presetName) {
    try {
      const preset = POLICY_PRESETS[presetName];
      if (!preset) throw new Error("Unknown preset");
      await fetchJSON(API.policyDefault, {
        method: "PUT",
        useAdmin: true,
        headers: { "content-type": "application/json" },
        body: preset,
      });
      setPolicyMsg(`Preset applied: ${presetName}`);
      await Promise.all([loadPolicies(), loadPolicyAudit()]);
    } catch (err) {
      setPolicyMsg(err.message || "Failed to apply preset");
    }
  }

  async function enableAiDemoMode() {
    try {
      const payload = {
        pattern: "/api/search",
        method: "GET",
        policy: {
          enableStaticRules: false,
          enableBehaviorGate: false,
          enableAI: true,
          failOpen: false,
          aiBlockRisks: ["low", "medium", "high"],
          rateLimit: { windowMs: 60000, max: 500 },
        },
      };

      await fetchJSON(API.policyRoute, {
        method: "PUT",
        useAdmin: true,
        headers: { "content-type": "application/json" },
        body: payload,
      });

      setPolicyMsg("AI Demo Mode enabled on GET /api/search.");
      await Promise.all([loadPolicies(), loadPolicyAudit()]);
    } catch (err) {
      setPolicyMsg(err.message || "Failed to enable AI Demo Mode");
    }
  }

  async function disableAiDemoMode() {
    try {
      await fetchJSON(API.policyRoute, {
        method: "DELETE",
        useAdmin: true,
        headers: { "content-type": "application/json" },
        body: { pattern: "/api/search", method: "GET" },
      });

      setPolicyMsg("AI Demo Mode disabled. Route override removed.");
      await Promise.all([loadPolicies(), loadPolicyAudit()]);
    } catch (err) {
      setPolicyMsg(err.message || "Failed to disable AI Demo Mode");
    }
  }

  async function loadData() {
    try {
      setApiStatus("pending");
      setErrorText("");

      const [eventsData, metricsData] = await Promise.all([
        fetchJSON(`${API.events}?limit=50&tenantId=${encodeURIComponent(tenantId)}`),
        fetchJSON(`${API.metrics}?windowMinutes=60`),
      ]);

      const currentEvents = Array.isArray(eventsData.items) ? eventsData.items : [];
      const currentBlocked = currentEvents.filter((x) => Number(x.blocked) === 1).length;
      const currentRate = currentEvents.length ? (currentBlocked / currentEvents.length) * 100 : 0;

      setEvents(currentEvents);
      setMetrics(metricsData || { topRuleIds: [], topAttackerIps: [] });
      setBlockRateHistory((prev) => [...prev.slice(-59), currentRate]);
      setLastUpdate(new Date().toLocaleTimeString());
      setApiStatus("up");
    } catch (err) {
      setApiStatus("down");
      setErrorText(err.message || "Failed loading data");
      setEvents([]);
    }
  }

  useEffect(() => {
    if (!session) return undefined;
    loadData();
    const ms = Math.max(2000, Number(refreshSec || 5) * 1000);
    const t = setInterval(loadData, ms);
    return () => clearInterval(t);
  }, [tenantId, userId, refreshSec, session]);

  useEffect(() => {
    if (!session) return;
    if (view === "policies") {
      loadPolicies().catch(() => {});
    }
    if (view === "audit") {
      loadPolicyAudit().catch(() => {});
    }
  }, [view, session]);

  function startSession(nextSession) {
    setSession(nextSession);
    sessionStorage.setItem("ms_dashboard_session", JSON.stringify(nextSession));
  }

  function endSession() {
    setSession(null);
    sessionStorage.removeItem("ms_dashboard_session");
    setEvents([]);
    setMetrics({ topRuleIds: [], topAttackerIps: [] });
    setBlockRateHistory([]);
    setErrorText("");
    setApiStatus("pending");
  }

  if (!session) {
    return <AccessPage onContinue={startSession} />;
  }

  return (
    <>
      <div className="bg-orb orb-a" />
      <div className="bg-orb orb-b" />

      <main className="shell">
        <Header apiStatus={apiStatus} onSwitchWorkspace={endSession} />

        <section className="tabs card reveal">
          <button type="button" className={view === "monitor" ? "tab-btn active" : "tab-btn"} onClick={() => setView("monitor")}>Monitor</button>
          <button type="button" className={view === "policies" ? "tab-btn active" : "tab-btn"} onClick={() => setView("policies")}>Policies</button>
          <button type="button" className={view === "audit" ? "tab-btn active" : "tab-btn"} onClick={() => setView("audit")}>Policy Audit</button>
        </section>

        <section className="controls card reveal">
          <p className="session-text">Session active for user: <strong>{userId}</strong></p>
          <label>
            Admin Token (for policy writes)
            <input
              value={session?.adminToken || ""}
              onChange={(e) => {
                const next = Object.assign({}, session, { adminToken: e.target.value });
                setSession(next);
                sessionStorage.setItem("ms_dashboard_session", JSON.stringify(next));
              }}
            />
          </label>
          <label>
            Refresh (sec)
            <input
              type="number"
              min="2"
              step="1"
              value={refreshSec}
              onChange={(e) => setRefreshSec(e.target.value)}
            />
          </label>
          <button type="button" onClick={loadData}>Reload</button>
        </section>

        {view === "monitor" && (
          <>
            <section className="metrics reveal">
              <MetricCard label="Total Events" value={events.length} />
              <MetricCard label="Blocked Events" value={blockedCount} />
              <MetricCard label="Top Rule" value={topRule} />
              <MetricCard label="Last Update" value={lastUpdate} />
            </section>

            <section className="grid reveal">
              <article className="card panel">
                <div className="panel-head">
                  <h3>Recent Events</h3>
                </div>
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>ID</th>
                        <th>Time</th>
                        <th>Route</th>
                        <th>Source</th>
                        <th>Rule</th>
                        <th>Status</th>
                        <th>User</th>
                      </tr>
                    </thead>
                    <tbody>
                      {!events.length && (
                        <tr>
                          <td className="empty" colSpan="7">{errorText || "No events for this session."}</td>
                        </tr>
                      )}
                      {events.map((e) => {
                        const blocked = Number(e.blocked) === 1;
                        return (
                          <tr key={e.id} className={blocked ? "blocked" : "allowed"}>
                            <td>{e.id ?? "-"}</td>
                            <td>{fmtDateTime(e.timestamp)}</td>
                            <td>{e.route || "-"}</td>
                            <td>{e.source || "-"}</td>
                            <td>{e.rule_id || e.ruleId || "-"}</td>
                            <td>{e.status_code || e.statusCode || "-"}</td>
                            <td>{e.userId || e.user_id || "-"}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </article>

              <article className="card panel">
                <TopList title="Top Attack Rules" items={metrics.topRuleIds || []} keyField="rule_id" />
                <TopList title="Top Attacker IPs" items={metrics.topAttackerIps || []} keyField="ip" />
              </article>
            </section>

            <section className="charts reveal">
              <TimelineChart points={metrics.attacksPerMinute || []} />
              <TrendChart history={blockRateHistory} />
            </section>
          </>
        )}

        {view === "policies" && (
          <PolicyEditor
            snapshot={policySnapshot}
            routePattern={routePattern}
            setRoutePattern={setRoutePattern}
            routeMethod={routeMethod}
            setRouteMethod={setRouteMethod}
            routePolicyText={routePolicyText}
            setRoutePolicyText={setRoutePolicyText}
            profileName={profileName}
            setProfileName={setProfileName}
            profilePattern={profilePattern}
            setProfilePattern={setProfilePattern}
            profileMethod={profileMethod}
            setProfileMethod={setProfileMethod}
            defaultPolicyText={defaultPolicyText}
            setDefaultPolicyText={setDefaultPolicyText}
            onReload={loadPolicies}
            onSaveDefault={saveDefaultPolicy}
            onUpsertRoute={upsertRoutePolicy}
            onDeleteRoute={deleteRoutePolicy}
            onApplyProfile={applyProfile}
            onApplyPreset={applyPreset}
            onEnableAiDemo={enableAiDemoMode}
            onDisableAiDemo={disableAiDemoMode}
            policyMsg={policyMsg}
          />
        )}

        {view === "audit" && (
          <PolicyAuditTable items={policyAuditItems} onReload={loadPolicyAudit} />
        )}
      </main>
    </>
  );
}
