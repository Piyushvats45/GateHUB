import { useEffect, useState } from "react";
import { apiRequest } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { formatDate } from "../utils/formatters";

export default function OrganizationProfilePage({ onToast }) {
  const { session, logoutSession } = useAuth();
  const [organization, setOrganization] = useState(null);
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);

  const loadOrganization = async () => {
    try {
      const org = await apiRequest("/api/tenant/organization", {
        token: session.token,
        onUnauthorized: logoutSession,
      });
      setOrganization(org);
      setName(org?.name || "");
    } catch (err) {
      onToast("Could not load this page", err.message, true);
    }
  };

  useEffect(() => {
    loadOrganization();
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest("/api/tenant/organization", {
        method: "PUT",
        token: session.token,
        onUnauthorized: logoutSession,
        body: { name: name.trim() },
      });
      await loadOrganization();
      onToast("Organization updated", `The display name is now ${name.trim()}.`);
    } catch (err) {
      onToast("Could not update organization", err.message, true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="page-section">
      <div className="section-heading">
        <div>
          <p className="eyebrow">TENANT PROFILE</p>
          <h1>My organization</h1>
          <p className="muted">View tenant identity and update the display name.</p>
        </div>
      </div>

      {organization && (
        <div className="profile-grid">
          <article className="profile-card">
            <p className="eyebrow">TENANT IDENTITY</p>
            <h2>{organization.name}</h2>
            <p className="muted">/{organization.slug}</p>
            <div className="profile-details">
              <div><span>ORGANIZATION ID</span><strong>{organization.id}</strong></div>
              <div><span>STATUS</span><strong>{organization.status}</strong></div>
              <div><span>CREATED</span><strong>{formatDate(organization.createdAt)}</strong></div>
              <div><span>LAST UPDATED</span><strong>{formatDate(organization.updatedAt)}</strong></div>
            </div>
          </article>

          <form className="profile-card profile-edit" onSubmit={handleSave}>
            <div>
              <h3>Update display name</h3>
              <p>The URL slug and lifecycle status remain platform-controlled.</p>
            </div>
            <label className="field">
              <span>Organization name</span>
              <input
                maxLength={150}
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </label>
            <button className="button" type="submit" disabled={saving}>
              {saving ? "Saving..." : "Save name"}
            </button>
          </form>
        </div>
      )}
    </section>
  );
}