import { useEffect, useRef, useState } from "react";
import { apiRequest } from "../api/client";
import { useAuth } from "../context/AuthContext";

export default function TenantAdminDialog({ open, organization, onClose, onToast }) {
  const { session, logoutSession } = useAuth();
  const dialogRef = useRef(null);
  const [exists, setExists] = useState(false);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [enabled, setEnabled] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (!open || !organization) {
      if (dialog.open) dialog.close();
      return;
    }

    setExists(false);
    setUsername("");
    setPassword("");
    setEnabled(true);
    if (!dialog.open) dialog.showModal();

    let active = true;
    apiRequest(`/api/platform/organizations/${organization.id}/tenant-admin`, {
      token: session.token,
      allow404: true,
      onUnauthorized: logoutSession,
    })
      .then((admin) => {
        if (!active) return;
        if (admin) {
          setExists(true);
          setUsername(admin.username);
          setEnabled(admin.enabled);
        }
      })
      .catch((err) => {
        if (!active) return;
        onClose();
        onToast("Could not load administrator", err.message, true);
      });

    return () => { active = false; };
  }, [open, organization, session.token]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest(`/api/platform/organizations/${organization.id}/tenant-admin`, {
        method: exists ? "PUT" : "POST",
        token: session.token,
        onUnauthorized: logoutSession,
        body: {
          username: username.trim(),
          password,
          enabled,
        },
      });
      onToast(
        exists ? "Administrator updated" : "Administrator created",
        `${username.trim()} can use the tenant panel.`
      );
      onClose();
    } catch (err) {
      onToast("Could not save administrator", err.message, true);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!window.confirm("Delete this tenant administrator? This cannot be undone.")) return;
    try {
      await apiRequest(`/api/platform/organizations/${organization.id}/tenant-admin`, {
        method: "DELETE",
        token: session.token,
        onUnauthorized: logoutSession,
      });
      onToast("Administrator deleted", "The management account has been removed.");
      onClose();
    } catch (err) {
      onToast("Could not delete administrator", err.message, true);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      className="modal"
      onClose={onClose}
      onClick={(e) => { if (e.target === dialogRef.current) onClose(); }}
    >
      <form className="modal-card" onSubmit={handleSubmit}>
        <div className="modal-header">
          <div>
            <p className="eyebrow">TENANT ACCESS</p>
            <h2>Tenant administrator</h2>
            {organization && <p className="muted">{organization.name} · /{organization.slug}</p>}
          </div>
          <button className="icon-button" type="button" aria-label="Close" onClick={onClose}>×</button>
        </div>

        <div className="form-grid">
          <label className="field form-span">
            <span>Username</span>
            <input
              maxLength={100}
              placeholder="foodfast-admin"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
            />
          </label>
          <label className="field form-span">
            <span>Password</span>
            <input
              type="password"
              minLength={8}
              maxLength={100}
              placeholder={exists ? "Enter a new password" : "Minimum 8 characters"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </label>
          <label className="switch-row form-span">
            <span>
              <strong>Account enabled</strong>
              <small>Disabled users cannot log in.</small>
            </span>
            <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
          </label>
        </div>

        <div className="modal-actions split-actions">
          <button
            className={`button button-danger ${exists ? "" : "hidden"}`}
            type="button"
            onClick={handleDelete}
          >
            Delete administrator
          </button>
          <span />
          <button className="button button-quiet" type="button" onClick={onClose}>Cancel</button>
          <button className="button button-primary" type="submit" disabled={saving}>
            {saving ? "Saving..." : "Save administrator"}
          </button>
        </div>
      </form>
    </dialog>
  );
}