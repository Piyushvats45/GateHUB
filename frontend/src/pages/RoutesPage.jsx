import { useEffect, useState } from "react";
import { apiRequest } from "../api/client";
import { useAuth } from "../context/AuthContext";
import RouteDialog from "../components/RouteDialog";
import VersionsDialog from "../components/VersionsDialog";

export default function RoutesPage({ onToast }) {
  const { session, logoutSession } = useAuth();
  const [routes, setRoutes] = useState([]);
  const [organization, setOrganization] = useState(null);
  const [search, setSearch] = useState("");
  const [routeModal, setRouteModal] = useState({ open: false, route: null });
  const [versionsModal, setVersionsModal] = useState({ open: false, route: null });

  const loadData = async () => {
    try {
      const [rts, org] = await Promise.all([
        apiRequest("/api/tenant/routes", { token: session.token, onUnauthorized: logoutSession }),
        apiRequest("/api/tenant/organization", { token: session.token, onUnauthorized: logoutSession }),
      ]);
      setRoutes(rts || []);
      setOrganization(org);
    } catch (err) {
      onToast("Could not load this page", err.message, true);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleToggle = async (route) => {
    try {
      await apiRequest(`/api/tenant/routes/${route.id}/status`, {
        method: "PATCH",
        token: session.token,
        onUnauthorized: logoutSession,
        body: { active: !route.active },
      });
      await loadData();
      onToast(
        route.active ? "Route deactivated" : "Route activated",
        `${route.routeId} received a new configuration version.`
      );
    } catch (err) {
      onToast("Could not change route status", err.message, true);
    }
  };

  const handleDelete = async (route) => {
    if (!window.confirm(`Delete route ${route.routeId}? Its configuration history will remain available.`)) {
      return;
    }
    try {
      await apiRequest(`/api/tenant/routes/${route.id}`, {
        method: "DELETE",
        token: session.token,
        onUnauthorized: logoutSession,
      });
      await loadData();
      onToast("Route deleted", `${route.routeId} was removed; its version history was retained.`);
    } catch (err) {
      onToast("Could not delete route", err.message, true);
    }
  };

  const query = search.trim().toLowerCase();
  const filtered = routes.filter(
    (r) =>
      !query ||
      r.routeId.toLowerCase().includes(query) ||
      r.name.toLowerCase().includes(query) ||
      r.pathPattern.toLowerCase().includes(query)
  );

  const defaultPath = organization?.slug ? `/${organization.slug}/` : "/";

  return (
    <section className="page-section">
      <div className="section-heading">
        <div>
          <p className="eyebrow">GATEWAY CONFIGURATION</p>
          <h1>Routes</h1>
          <p className="muted">Routing, traffic controls and transformations for your organization.</p>
        </div>
        <button
          className="button button-primary"
          type="button"
          onClick={() => setRouteModal({ open: true, route: null })}
        >
          + New route
        </button>
      </div>

      <div className="table-card">
        <div className="table-toolbar">
          <label className="search-field">
            <span aria-hidden="true">⌕</span>
            <input
              placeholder="Search route ID, name or path"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
          <button className="button button-quiet" type="button" onClick={loadData}>
            Refresh
          </button>
        </div>

        {filtered.length > 0 ? (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Route</th>
                  <th>Public path</th>
                  <th>Policies</th>
                  <th>Status</th>
                  <th>Version</th>
                  <th className="align-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((route) => {
                  const tags = [];
                  if (route.requestsPerMinute) tags.push(`${route.requestsPerMinute}/min`);
                  if (route.idempotencyEnabled) tags.push("Idempotent");
                  if (route.headerRules?.length) tags.push(`${route.headerRules.length} headers`);
                  if (!tags.length) tags.push("Base routing");

                  return (
                    <tr key={route.id}>
                      <td>
                        <div className="cell-primary">
                          <strong>{route.name}</strong>
                          <small>{route.routeId} · {route.allowedMethods.join(", ")}</small>
                        </div>
                      </td>
                      <td>
                        <span className="path-code" title={route.pathPattern}>{route.pathPattern}</span>
                      </td>
                      <td>
                        <div className="policy-tags">
                          {tags.map((tag) => (
                            <span className="policy-tag" key={tag}>{tag}</span>
                          ))}
                        </div>
                      </td>
                      <td>
                        <span className={`status ${route.active ? "status-active" : "status-inactive"}`}>
                          {route.active ? "ACTIVE" : "INACTIVE"}
                        </span>
                      </td>
                      <td className="cell-secondary">v{route.configurationVersion}</td>
                      <td className="align-right">
                        <div className="row-actions">
                          <button
                            className="row-action"
                            type="button"
                            onClick={() => setVersionsModal({ open: true, route })}
                          >
                            Versions
                          </button>
                          <button
                            className="row-action"
                            type="button"
                            onClick={() => handleToggle(route)}
                          >
                            {route.active ? "Deactivate" : "Activate"}
                          </button>
                          <button
                            className="row-action"
                            type="button"
                            onClick={() => setRouteModal({ open: true, route })}
                          >
                            Edit
                          </button>
                          <button
                            className="row-action danger"
                            type="button"
                            onClick={() => handleDelete(route)}
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty-state">
            <strong>No routes configured</strong>
            <span>Create the first route for this tenant.</span>
          </div>
        )}
      </div>

      <RouteDialog
        open={routeModal.open}
        route={routeModal.route}
        defaultPath={defaultPath}
        onClose={() => setRouteModal({ open: false, route: null })}
        onSaved={loadData}
        onToast={onToast}
      />

      <VersionsDialog
        open={versionsModal.open}
        route={versionsModal.route}
        onClose={() => setVersionsModal({ open: false, route: null })}
        onToast={onToast}
      />
    </section>
  );
}