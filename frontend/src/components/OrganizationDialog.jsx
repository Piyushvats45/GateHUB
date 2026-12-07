import { useEffect, useRef, useState } from "react";
import { apiRequest } from "../api/client";
import { useAuth } from "../context/AuthContext";

export default function OrganizationDialog({ open, organization, onClose, onSaved, onToast }) {
  const { session, logoutSession } = useAuth();
  const dialogRef = useRef(null);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      setName(organization?.name || "");
      setSlug(organization?.slug || "");
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open, organization]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const id = organization?.id;
      await apiRequest(`/api/platform/organizations${id ? `/${id}` : ""}`, {
        method: id ? "PUT" : "POST",
        token: session.token,
        onUnauthorized: logoutSession,
        body: { name: name.trim(), slug: slug.trim() },
      });
      onToast(id ? "Organization updated" : "Organization created", `${name.trim()} has been saved.`);
      onSaved();
      onClose();
    } catch (err) {
      onToast("Could not save organization", err.message, true);
    } finally {
      setSaving(false);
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
            <p className="eyebrow">PLATFORM OPERATION</p>
            <h2>{organization ? "Edit organization" : "New organization"}</h2>
          </div>
          <button className="icon-button" type="button" aria-label="Close" onClick={onClose}>×</button>
        </div>

        <div className="form-grid">
          <label className="field form-span">
            <span>Name</span>
            <input
              maxLength={150}
              placeholder="FoodFast"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </label>
          <label className="field form-span">
            <span>Slug</span>
            <input
              maxLength={100}
              pattern="[a-z0-9]+(?:-[a-z0-9]+)*"
              placeholder="foodfast"
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              required
            />
            <small>Lowercase letters, numbers and hyphens.</small>
          </label>
        </div>

        <div className="modal-actions">
          <button className="button button-quiet" type="button" onClick={onClose}>Cancel</button>
          <button className="button button-primary" type="submit" disabled={saving}>
            {saving ? "Saving..." : "Save organization"}
          </button>
        </div>
      </form>
    </dialog>
  );
}