import { useState } from "react";
import { apiRequest } from "../api/client";
import { useAuth } from "../context/AuthContext";

export default function LoginPage() {
  const { loginSession } = useAuth();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const res = await apiRequest("/api/auth/login", {
        method: "POST",
        body: { username: username.trim(), password },
        publicRequest: true,
      });
      if (res.role !== "PLATFORM_ADMIN" && res.role !== "TENANT_ADMIN") {
        throw new Error("This panel supports platform and tenant administrators only.");
      }
      loginSession({
        token: res.token,
        username: username.trim(),
        role: res.role,
        organizationId: res.organizationId,
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const fillDemo = (user, pass) => {
    setUsername(user);
    setPassword(pass);
  };

  return (
    <main className="login-shell">
      <section className="login-story">
        <a className="brand brand-large" href="/">
          <span className="brand-mark" aria-hidden="true">GK</span>
          <span>GateKeeper</span>
        </a>
        <div className="story-copy">
          <p className="eyebrow">API MANAGEMENT SERVICE</p>
          <h1>One control plane.<br />Every tenant in its lane.</h1>
          <p className="story-lead">Provision organizations, configure gateway routes and keep every tenant boundary explicit.</p>
          <div className="architecture-strip" aria-label="GateKeeper architecture">
            <div><span>01</span><strong>Manage</strong><small>Control plane</small></div>
            <i />
            <div><span>02</span><strong>Route</strong><small>Data plane</small></div>
            <i />
            <div><span>03</span><strong>Observe</strong><small>Analytics</small></div>
          </div>
        </div>
        <p className="story-footer">GateKeeper · Spring Boot API Gateway</p>
      </section>

      <section className="login-panel">
        <form className="login-card" onSubmit={handleSubmit}>
          <div>
            <p className="eyebrow">CONTROL PLANE ACCESS</p>
            <h2>Welcome back</h2>
            <p className="muted">Sign in with a management account.</p>
          </div>

          <label className="field">
            <span>Username</span>
            <input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="platform-admin" required />
          </label>

          <label className="field">
            <span>Password</span>
            <span className="password-wrap">
              <input
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                required
              />
              <button className="text-button" type="button" onClick={() => setShowPassword((s) => !s)}>
                {showPassword ? "Hide" : "Show"}
              </button>
            </span>
          </label>

          {error && <p className="form-error">{error}</p>}

          <button className="button button-primary button-wide" type="submit" disabled={loading}>
            <span>{loading ? "Signing in..." : "Sign in"}</span>
            <span aria-hidden="true">→</span>
          </button>

          <div className="demo-access">
            <span>Demo shortcuts</span>
            <div>
              <button type="button" className="chip" onClick={() => fillDemo("platform-admin", "platform123")}>Platform</button>
              <button type="button" className="chip" onClick={() => fillDemo("foodfast-admin", "foodfast123")}>FoodFast</button>
              <button type="button" className="chip" onClick={() => fillDemo("quickshop-admin", "quickshop123")}>QuickShop</button>
            </div>
          </div>
        </form>
      </section>
    </main>
  );
}