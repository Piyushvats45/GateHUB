import { createContext, useContext, useState } from "react";

const SESSION_KEY = "gatekeeper-control-plane-session";
const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(SESSION_KEY));
      return saved?.token && saved?.role ? saved : null;
    } catch {
      sessionStorage.removeItem(SESSION_KEY);
      return null;
    }
  });

  const loginSession = (data) => {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(data));
    setSession(data);
  };

  const logoutSession = () => {
    sessionStorage.removeItem(SESSION_KEY);
    setSession(null);
  };

  return (
    <AuthContext.Provider value={{ session, loginSession, logoutSession }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);