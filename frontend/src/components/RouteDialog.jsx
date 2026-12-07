import { useEffect, useRef, useState } from "react";
import { apiRequest } from "../api/client";
import { useAuth } from "../context/AuthContext";

export default function RouteDialog({ open, route, defaultPath, onClose, onSaved, onToast }) {
  const { session, logoutSession } = useAuth();
  const dialogRef = useRef(null);

  const [routeId, setRouteId] = useState("");
  const [name, setName] = useState("");
  const [pathPattern, setPathPattern] = useState("/");
  const [targetBaseUrl, setTargetBaseUrl] = useState("");
  const [targetPathPrefix, setTargetPathPrefix] = useState("/");
  const [requestsPerMinute, setRequestsPerMinute] = useState("");
  const [responseTimeoutMs, setResponseTimeoutMs] = useState(3000);
  const [allowedMethods, setAllowedMethods] = useState("GET");
  const [idempotencyEnabled, setIdempotencyEnabled] = useState(false);
  const [active, setActive] = useState(false);
  const [headerRules, setHeaderRules] = useState([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      setRouteId(route?.routeId || "");
      setName(route?.name || "");
      setPathPattern(route?.pathPattern || defaultPath || "/");
      setTargetBaseUrl(route?.targetBaseUrl || "");
      setTargetPathPrefix(route?.targetPathPrefix || "/");
      setRequestsPerMinute(route?.requestsPerMinute ? String(route.requestsPerMinute) : "");
      setResponseTimeoutMs(route?.responseTimeoutMs || 3000);
      setAllowedMethods(route?.allowedMethods?.join(", ") || "GET");
      setIdempotencyEnabled(Boolean(route?.idempotencyEnabled));
      setActive(Boolean(route?.active));
      setHeaderRules(
        route?.headerRules
          ? route.headerRules.map((r) => ({ ...r, _key: Math.random() }))
          : []
      );
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open, route, defaultPath]);

  const addHeaderRule = () => {
    setHeaderRules((prev) => [
      ...prev,
      { _key: Math.random(), direction: "REQUEST", action: "ADD", headerName: "", headerValue: "" },
    ]);
  };

  const updateRule = (key, field, value) => {
    setHeaderRules((prev) =>
      prev.map((rule) => (rule._key === key ? { ...rule, [field]: value } : rule))
    );
  };

  const removeRule = (key) => {
    setHeaderRules((prev) => prev.filter((rule) => rule._key !== key));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);

    const methods = allowedMethods
      .split(",")
      .map((m) => m.trim().toUpperCase())
      .filter(Boolean);

    const rulesPayload = headerRules.map((rule) => ({
      direction: rule.direction,
      action: rule.action,
      headerName: rule.headerName.trim(),
      headerValue: rule.action === "REMOVE" ? null : rule.headerValue.trim(),
    }));

    const body = {
      routeId: routeId.trim(),
      name: name.trim(),
      pathPattern: pathPattern.trim(),
      targetBaseUrl: targetBaseUrl.trim(),
      targetPathPrefix: targetPathPrefix.trim(),
      requestsPerMinute: requestsPerMinute ? Number(requestsPerMinute) : null,
      responseTimeoutMs: Number(responseTimeoutMs),
      idempotencyEnabled,
      active,
      allowedMethods: methods,
      headerRules: rulesPayload,
    };

    try {
      const id = route?.id;
      await apiRequest(`/api/tenant/routes${id ? `/${id}` : ""}`, {
        method: id ? "PUT" : "POST",
        token: session.token,
        onUnauthorized: logoutSession,
        body,
      });
      onToast(
        id ? "Route updated" : "Route created",
        `${body.routeId} was saved as a new configuration version.`
      );
      onSaved();
      onClose();
    } catch (err) {
      onToast("Could not save route", err.message, true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      className="modal modal-wide"
      onClose={onClose}
      onClick={(e) => { if (e.target === dialogRef.current) onClose(); }}
    >
      <form className="modal-card" onSubmit={handleSubmit}>
        <div className="modal-header">
          <div>
            <p className="eyebrow">GATEWAY CONFIGURATION</p>
            <h2>{route ? "Edit route" : "New route"}</h2>
          </div>
          <button className="icon-button" type="button" aria-label="Close" onClick={onClose}>×</button>
        </div>

        <div className="form-section">
          <h3>Route identity</h3>
          <div className="form-grid">
            <label className="field">
              <span>Route ID</span>
              <input
                maxLength={100}
                placeholder="orders"
                value={routeId}
                disabled={Boolean(route)}
                onChange={(e) => setRouteId(e.target.value)}
                required
              />
            </label>
            <label className="field">
              <span>Display name</span>
              <input
                maxLength={200}
                placeholder="FoodFast Orders"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </label>
            <label className="field form-span">
              <span>Public path pattern</span>
              <input
                maxLength={500}
                placeholder="/foodfast/orders/**"
                value={pathPattern}
                onChange={(e) => setPathPattern(e.target.value)}
                required
              />
            </label>
            <label className="field">
              <span>Target base URL</span>
              <input
                type="url"
                maxLength={1000}
                placeholder="http://localhost:8093"
                value={targetBaseUrl}
                onChange={(e) => setTargetBaseUrl(e.target.value)}
                required
              />
            </label>
            <label className="field">
              <span>Target path prefix</span>
              <input
                maxLength={500}
                placeholder="/orders"
                value={targetPathPrefix}
                onChange={(e) => setTargetPathPrefix(e.target.value)}
                required
              />
            </label>
          </div>
        </div>

        <div className="form-section">
          <h3>Policies</h3>
          <div className="form-grid form-grid-three">
            <label className="field">
              <span>Requests / minute</span>
              <input
                type="number"
                min={1}
                placeholder="100"
                value={requestsPerMinute}
                onChange={(e) => setRequestsPerMinute(e.target.value)}
              />
            </label>
            <label className="field">
              <span>Timeout (ms)</span>
              <input
                type="number"
                min={1}
                value={responseTimeoutMs}
                onChange={(e) => setResponseTimeoutMs(e.target.value)}
                required
              />
            </label>
            <label className="field">
              <span>Allowed methods</span>
              <input
                placeholder="GET, POST"
                value={allowedMethods}
                onChange={(e) => setAllowedMethods(e.target.value)}
                required
              />
              <small>Comma-separated.</small>
            </label>
            <label className="switch-row">
              <span>
                <strong>Idempotency</strong>
                <small>Protect duplicate operations.</small>
              </span>
              <input
                type="checkbox"
                checked={idempotencyEnabled}
                onChange={(e) => setIdempotencyEnabled(e.target.checked)}
              />
            </label>
            <label className="switch-row">
              <span>
                <strong>Active</strong>
                <small>Expose after saving.</small>
              </span>
              <input
                type="checkbox"
                checked={active}
                onChange={(e) => setActive(e.target.checked)}
              />
            </label>
          </div>
        </div>

        <div className="form-section">
          <div className="inline-heading">
            <div>
              <h3>Header rules</h3>
              <p className="muted">Add or remove request and response headers.</p>
            </div>
            <button className="button button-quiet" type="button" onClick={addHeaderRule}>
              + Add rule
            </button>
          </div>
          <div className="rules-list">
            {headerRules.map((rule) => (
              <div className="rule-row" key={rule._key}>
                <select
                  aria-label="Header direction"
                  value={rule.direction}
                  onChange={(e) => updateRule(rule._key, "direction", e.target.value)}
                >
                  <option value="REQUEST">Request</option>
                  <option value="RESPONSE">Response</option>
                </select>
                <select
                  aria-label="Header action"
                  value={rule.action}
                  onChange={(e) => updateRule(rule._key, "action", e.target.value)}
                >
                  <option value="ADD">Add</option>
                  <option value="REMOVE">Remove</option>
                </select>
                <input
                  placeholder="Header name"
                  maxLength={200}
                  aria-label="Header name"
                  value={rule.headerName}
                  onChange={(e) => updateRule(rule._key, "headerName", e.target.value)}
                  required
                />
                <input
                  placeholder="Header value"
                  maxLength={2000}
                  aria-label="Header value"
                  value={rule.headerValue || ""}
                  disabled={rule.action === "REMOVE"}
                  onChange={(e) => updateRule(rule._key, "headerValue", e.target.value)}
                />
                <button
                  className="icon-button"
                  type="button"
                  aria-label="Remove header rule"
                  onClick={() => removeRule(rule._key)}
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="modal-actions">
          <button className="button button-quiet" type="button" onClick={onClose}>Cancel</button>
          <button className="button button-primary" type="submit" disabled={saving}>
            {saving ? "Saving..." : "Save route"}
          </button>
        </div>
      </form>
    </dialog>
  );
}