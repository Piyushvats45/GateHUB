import { useEffect, useState } from "react";
import { apiRequest } from "../api/client";
import { useAuth } from "../context/AuthContext";

export default function OverviewPage({ onNavigate, onToast }) {
  const { session, logoutSession } = useAuth();
  const [loading, setLoading] = useState(true);
  const [organizations, setOrganizations] = useState([]);
  const [routes, setRoutes] = useState([]);
  const [organization, setOrganization] = useState(null);
  const [audits, setAudits] = useState([]);

  const isPlatform = session.role === "PLATFORM_ADMIN";

  useEffect(() => {
    let active = true;
    async function fetchOverview() {
      setLoading(true);
      try {
        if (isPlatform) {
          const orgs = await apiRequest("/api/platform/organizations", {
            token: session.token,
            onUnauthorized: logoutSession,
          });
          if (active) setOrganizations(orgs || []);
        } else {
          const [rts, org, aud] = await Promise.all([
            apiRequest("/api/tenant/routes", { token: session.token, onUnauthorized: logoutSession }),
            apiRequest("/api/tenant/organization", { token: session.token, onUnauthorized: logoutSession }),
            apiRequest("/api/tenant/audit-records", { token: session.token, onUnauthorized: logoutSession }),
          ]);
          if (active) {
            setRoutes(rts || []);
            setOrganization(org);
            setAudits(aud || []);
          }
        }
      } catch (err) {
        onToast("Could not load this page", err.message, true);
      } finally {
        if (active) setLoading(false);
      }
    }
    fetchOverview();
    return () => { active = false; };
  }, [isPlatform, session.token]);

  if (loading) {
    return (
      <section className="page-section">
        <div className="empty-state">
          <strong>Loading</strong>
          <span>Loading control-plane summary...</span>
        </div>
      </section>
    );
  }

  if (isPlatform) {
    const active = organizations.filter((o) => o.status === "ACTIVE").length;
    const pending = organizations.filter((o) => o.status === "PENDING").length;
    const suspended = organizations.filter((o) => o.status === "SUSPENDED").length;

    return (
      <section className="page-section">
        <div className="section-heading">
          <div>
            <p className="eyebrow">PLATFORM OPERATIONS</p>
            <h1>Control plane overview</h1>
            <p className="muted">Tenant provisioning and platform-level access at a glance.</p>
          </div>
        </div>

        <div className="stats-grid">
          <article className="stat-card">
            <span>Organizations</span>
            <strong>{organizations.length}</strong>
            <small>TOTAL TENANTS</small>
          </article>
          <article className="stat-card">
            <span>Active</span>
            <strong>{active}</strong>
            <small>READY TO CONFIGURE</small>
          </article>
          <article className="stat-card">
            <span>Awaiting action</span>
            <strong>{pending + suspended}</strong>
            <small>{pending} PENDING · {suspended} SUSPENDED</small>
          </article>
        </div>

        <div className="spotlight-card">
          <div>
            <p className="eyebrow" style={{ color: "var(--lime)" }}>NEXT PLATFORM ACTION</p>
            <h2>Provision a tenant without crossing its boundary.</h2>
            <p>Create an organization, assign exactly one tenant administrator, then activate it. The tenant receives its own JWT-scoped workspace.</p>
          </div>
          <button className="button" type="button" onClick={() => onNavigate("organizations")}>
            Manage organizations →
          </button>
        </div>
      </section>
    );
  }

  const activeRoutes = routes.filter((r) => r.active).length;
  const policies = routes.filter(
    (r) => r.requestsPerMinute || r.idempotencyEnabled || r.headerRules?.length
  ).length;

  return (
    <section className="page-section">
      <div className="section-heading">
        <div>
          <p className="eyebrow">TENANT CONTROL PLANE</p>
          <h1>{organization?.name || "Your tenant"}</h1>
          <p className="muted">Your organization's gateway configuration, isolated by the JWT tenant claim.</p>
        </div>
      </div>

      <div className="stats-grid">
        <article className="stat-card">
          <span>Routes</span>
          <strong>{routes.length}</strong>
          <small>TOTAL CONFIGURED</small>
        </article>
        <article className="stat-card">
          <span>Active</span>
          <strong>{activeRoutes}</strong>
          <small>AVAILABLE TO GATEWAY</small>
        </article>
        <article className="stat-card">
          <span>Policy-enabled</span>
          <strong>{policies}</strong>
          <small>{audits.length} AUDIT RECORDS</small>
        </article>
      </div>

      <div className="spotlight-card">
        <div>
          <p className="eyebrow" style={{ color: "var(--lime)" }}>GATEWAY CONFIGURATION</p>
          <h2>Shape traffic before it reaches your services.</h2>
          <p>Define paths, destinations, methods, rate limits, idempotency and header transformations. Every mutation receives a durable version.</p>
        </div>
        <button className="button" type="button" onClick={() => onNavigate("routes")}>
          Manage routes →
        </button>
      </div>
    </section>
  );
}