import { useEffect, useState } from "react";
import { apiRequest } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { formatDateTime } from "../utils/formatters";

export default function AuditPage({ onToast }) {
  const { session, logoutSession } = useAuth();
  const [audits, setAudits] = useState([]);

  const loadAudits = async () => {
    try {
      const data = await apiRequest("/api/tenant/audit-records", {
        token: session.token,
        onUnauthorized: logoutSession,
      });
      setAudits(data || []);
    } catch (err) {
      onToast("Could not load this page", err.message, true);
    }
  };

  useEffect(() => {
    loadAudits();
  }, []);

  return (
    <section className="page-section">
      <div className="section-heading">
        <div>
          <p className="eyebrow">OPERATOR HISTORY</p>
          <h1>Audit records</h1>
          <p className="muted">A chronological record of control-plane changes.</p>
        </div>
        <button className="button button-quiet" type="button" onClick={loadAudits}>
          Refresh
        </button>
      </div>

      <div className="table-card">
        {audits.length > 0 ? (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Action</th>
                  <th>Resource</th>
                  <th>Actor</th>
                  <th>Result</th>
                  <th>Correlation ID</th>
                  <th>Time</th>
                </tr>
              </thead>
              <tbody>
                {audits.map((audit, idx) => (
                  <tr key={audit.id || `${audit.correlationId}-${idx}`}>
                    <td>
                      <div className="cell-primary">
                        <strong>{audit.action}</strong>
                        <small>{audit.durationMs} ms</small>
                      </div>
                    </td>
                    <td>
                      <div className="cell-primary">
                        <strong>{audit.resourceType}</strong>
                        <small>{audit.resourceId}</small>
                      </div>
                    </td>
                    <td>{audit.actor}</td>
                    <td>
                      <span className="status status-active">{audit.result}</span>
                    </td>
                    <td className="cell-secondary">{audit.correlationId || "—"}</td>
                    <td className="cell-secondary">{formatDateTime(audit.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty-state">
            <strong>No audit records</strong>
            <span>Changes made from this panel will appear here.</span>
          </div>
        )}
      </div>
    </section>
  );
}