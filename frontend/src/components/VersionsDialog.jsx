import { useEffect, useRef, useState } from "react";
import { apiRequest } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { formatDateTime, prettyJson } from "../utils/formatters";

export default function VersionsDialog({ open, route, onClose, onToast }) {
  const { session, logoutSession } = useAuth();
  const dialogRef = useRef(null);
  const [versions, setVersions] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (!open || !route) {
      if (dialog.open) dialog.close();
      return;
    }

    if (!dialog.open) dialog.showModal();
    setLoading(true);
    let active = true;

    apiRequest(`/api/tenant/route-versions/${encodeURIComponent(route.routeId)}`, {
      token: session.token,
      onUnauthorized: logoutSession,
    })
      .then((data) => {
        if (active) setVersions(data || []);
      })
      .catch((err) => {
        if (!active) return;
        onClose();
        onToast("Could not load versions", err.message, true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => { active = false; };
  }, [open, route, session.token]);

  return (
    <dialog
      ref={dialogRef}
      className="modal modal-wide"
      onClose={onClose}
      onClick={(e) => { if (e.target === dialogRef.current) onClose(); }}
    >
      <div className="modal-card">
        <div className="modal-header">
          <div>
            <p className="eyebrow">CONFIGURATION HISTORY</p>
            <h2>{route ? `${route.routeId} versions` : "Route versions"}</h2>
          </div>
          <button className="icon-button" type="button" aria-label="Close" onClick={onClose}>×</button>
        </div>

        <div className="timeline">
          {loading ? (
            <div className="empty-state">
              <strong>Loading</strong>
              <span>Loading route history...</span>
            </div>
          ) : versions.length === 0 ? (
            <div className="empty-state">
              <strong>No versions found</strong>
              <span>This route has no history yet.</span>
            </div>
          ) : (
            versions.map((v) => (
              <article className="timeline-item" key={v.versionNumber}>
                <div>
                  <h3>Version {v.versionNumber} · {v.changeType}</h3>
                  <p>{formatDateTime(v.createdAt)}</p>
                  <details>
                    <summary>View JSON snapshot</summary>
                    <pre>{prettyJson(v.configurationSnapshot)}</pre>
                  </details>
                </div>
                <span className="status status-active">v{v.versionNumber}</span>
              </article>
            ))
          )}
        </div>

        <div className="modal-actions">
          <button className="button button-primary" type="button" onClick={onClose}>Done</button>
        </div>
      </div>
    </dialog>
  );
}