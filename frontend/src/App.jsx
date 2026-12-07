import { useState } from "react";
import { AuthProvider, useAuth } from "./context/AuthContext";
import LoginPage from "./pages/LoginPage";
import OverviewPage from "./pages/OverviewPage";
import OrganizationsPage from "./pages/OrganizationsPage";
import RoutesPage from "./pages/RoutesPage";
import OrganizationProfilePage from "./pages/OrganizationProfilePage";
import AuditPage from "./pages/AuditPage";
import "./styles.css";

function Dashboard() {
  const { session, logoutSession } = useAuth();
  const [section, setSection] = useState("overview");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [toasts, setToasts] = useState([]);

  const addToast = (title, message, error = false) => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, title, message, error }]);
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 4200);
  };

  if (!session) return <LoginPage />;

  const isPlatform = session.role === "PLATFORM_ADMIN";
  const navItems = isPlatform
    ? [
        { id: "overview", label: "Overview" },
        { id: "organizations", label: "Organizations" },
      ]
    : [
        { id: "overview", label: "Overview" },
        { id: "routes", label: "Routes" },
        { id: "organizationProfile", label: "My organization" },
        { id: "audit", label: "Audit records" },
      ];

  const titles = {
    overview: "Overview",
    organizations: "Organizations",
    routes: "Routes",
    organizationProfile: "My organization",
    audit: "Audit records",
  };

  const initials = (session.username || "GK")
    .split(/[-_.\s]+/)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <>
      <div className="toast-container" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.error ? "error" : ""}`}>
            <div>
              <strong>{t.title}</strong>
              <span>{t.message}</span>
            </div>
          </div>
        ))}
      </div>

      <div className="app-shell">
        <aside className={`sidebar ${mobileMenuOpen ? "open" : ""}`}>
          <a className="brand" href="#overview" onClick={(e) => { e.preventDefault(); setSection("overview"); }}>
            <span className="brand-mark" aria-hidden="true">GK</span>
            <span>GateKeeper</span>
          </a>

          <nav className="navigation" aria-label="Main navigation">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                className={section === item.id ? "active" : ""}
                onClick={() => { setSection(item.id); setMobileMenuOpen(false); }}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <div className="sidebar-user">
            <div className="avatar">{initials}</div>
            <div>
              <strong>{session.username}</strong>
              <span>{isPlatform ? "Platform admin" : "Tenant admin"}</span>
            </div>
            <button
              className="icon-button"
              type="button"
              title="Sign out"
              onClick={() => { logoutSession(); addToast("Signed out", "Your browser session has been cleared."); }}
            >
              ↗
            </button>
          </div>
        </aside>

        <div className="workspace">
          <header className="topbar">
            <button className="icon-button mobile-menu" type="button" onClick={() => setMobileMenuOpen((o) => !o)}>☰</button>
            <div>
              <p className="eyebrow">GATEKEEPER / <span>{isPlatform ? "PLATFORM" : "TENANT"}</span></p>
              <h2>{titles[section]}</h2>
            </div>
            <div className="topbar-meta">
              <span className="live-indicator"><i /> API connected</span>
              <span className="role-badge">{session.role}</span>
            </div>
          </header>

          <div className="page-content">
            {section === "overview" && <OverviewPage onNavigate={setSection} onToast={addToast} />}
            {section === "organizations" && <OrganizationsPage onToast={addToast} />}
            {section === "routes" && <RoutesPage onToast={addToast} />}
            {section === "organizationProfile" && <OrganizationProfilePage onToast={addToast} />}
            {section === "audit" && <AuditPage onToast={addToast} />}
          </div>
        </div>
      </div>
    </>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <Dashboard />
    </AuthProvider>
  );
}