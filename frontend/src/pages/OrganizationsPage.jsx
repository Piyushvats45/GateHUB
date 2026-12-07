import { useEffect, useState } from "react";
import { apiRequest } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { formatDate } from "../utils/formatters";
import OrganizationDialog from "../components/OrganizationDialog";
import TenantAdminDialog from "../components/TenantAdminDialog";

export default function OrganizationsPage({ onToast }) {
  const { session, logoutSession } = useAuth();
  const [organizations, setOrganizations] = useState([]);
  const [search, setSearch] = useState("");
  const [orgModal, setOrgModal] = useState({ open: false, org: null });
  const [adminModal, setAdminModal] = useState({ open: false, org: null });

  const loadOrganizations = async () => {
    try {
      const data = await apiRequest("/api/platform/organizations", {
        token: session.token,
        onUnauthorized: logoutSession,
      });
      setOrganizations(data || []);
    } catch (err) {
      onToast("Could not load this page", err.message, true);
    }
  };

  useEffect(() => {
    loadOrganizations();
  }, []);

  const handleStatusChange = async (org, newStatus) => {
    const oldStatus = org.status;
    setOrganizations((prev) =>
      prev.map((item) => (item.id === org.id ? { ...item, status: newStatus } : item))
    );
    try {
      await apiRequest(`/api/platform/organizations/${org.id}/status`, {
        method: "PATCH",
        token: session.token,
        onUnauthorized: logoutSession,
        body: { status: newStatus },
      });
      onToast("Status updated", `${org.name} is now ${newStatus.toLowerCase()}.`);
    } catch (err) {
      setOrganizations((prev) =>
        prev.map((item) => (item.id === org.id ? { ...item, status: oldStatus } : item))
      );
      onToast("Could not update status", err.message, true);
    }
  };

  const handleDelete = async (org) => {
    if (!window.confirm(`Soft-delete ${org.name}? Its tenant administrator will no longer be able to log in.`)) {
      return;
    }
    try {
      await apiRequest(`/api/platform/organizations/${org.id}`, {
        method: "DELETE",
        token: session.token,
        onUnauthorized: logoutSession,
      });
      await loadOrganizations();
      onToast("Organization deleted", `${org.name} was soft-deleted.`);
    } catch (err) {
      onToast("Could not delete organization", err.message, true);
    }
  };

  const query = search.trim().toLowerCase();
  const filtered = organizations.filter(
    (org) =>
      !query ||
      org.name.toLowerCase().includes(query) ||
      org.slug.toLowerCase().includes(query)
  );

  return (
    <section className="page-section">
      <div className="section-heading">
        <div>
          <p className="eyebrow">TENANT DIRECTORY</p>
          <h1>Organizations</h1>
          <p className="muted">Provision tenants, control status and manage their administrator.</p>
        </div>
        <button
          className="button button-primary"
          type="button"
          onClick={() => setOrgModal({ open: true, org: null })}
        >
          + New organization
        </button>
      </div>

      <div className="table-card">
        <div className="table-toolbar">
          <label className="search-field">
            <span aria-hidden="true">⌕</span>
            <input
              placeholder="Search name or slug"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
          <button className="button button-quiet" type="button" onClick={loadOrganizations}>
            Refresh
          </button>
        </div>

        {filtered.length > 0 ? (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Organization</th>
                  <th>Slug</th>
                  <th>Status</th>
                  <th>Created</th>
                  <th className="align-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((org) => (
                  <tr key={org.id}>
                    <td>
                      <div className="cell-primary">
                        <strong>{org.name}</strong>
                        <small>ID {org.id}</small>
                      </div>
                    </td>
                    <td>
                      <span className="path-code">/{org.slug}</span>
                    </td>
                    <td>
                      <select
                        className="status-select"
                        aria-label={`Status for ${org.name}`}
                        value={org.status}
                        onChange={(e) => handleStatusChange(org, e.target.value)}
                      >
                        <option value="PENDING">PENDING</option>
                        <option value="ACTIVE">ACTIVE</option>
                        <option value="SUSPENDED">SUSPENDED</option>
                      </select>
                    </td>
                    <td className="cell-secondary">{formatDate(org.createdAt)}</td>
                    <td className="align-right">
                      <div className="row-actions">
                        <button
                          className="row-action"
                          type="button"
                          onClick={() => setAdminModal({ open: true, org })}
                        >
                          Admin
                        </button>
                        <button
                          className="row-action"
                          type="button"
                          onClick={() => setOrgModal({ open: true, org })}
                        >
                          Edit
                        </button>
                        <button
                          className="row-action danger"
                          type="button"
                          onClick={() => handleDelete(org)}
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty-state">
            <strong>No organizations yet</strong>
            <span>Create FoodFast or QuickShop to begin.</span>
          </div>
        )}
      </div>

      <OrganizationDialog
        open={orgModal.open}
        organization={orgModal.org}
        onClose={() => setOrgModal({ open: false, org: null })}
        onSaved={loadOrganizations}
        onToast={onToast}
      />

      <TenantAdminDialog
        open={adminModal.open}
        organization={adminModal.org}
        onClose={() => setAdminModal({ open: false, org: null })}
        onToast={onToast}
      />
    </section>
  );
}