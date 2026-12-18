import { useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import api from "../api/axios";
import "./Login.css";
import AppFooter from "../components/AppFooter";
import Header from "../components/Header";


function Login() {
  const navigate = useNavigate();
  const location = useLocation();

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [sessionExpired, setSessionExpired] = useState(
    Boolean(location.state?.sessionExpired),
  );
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSessionExpired(false);
    setIsSubmitting(true);

    try {
      const response = await api.post("/token/", { username, password });
      localStorage.setItem("access_token", response.data.access);
      localStorage.setItem("refresh_token", response.data.refresh);
      navigate("/");
    } catch (err) {
      setError(
        err.response?.status === 400 || err.response?.status === 401
          ? "Invalid username or password."
          : "Unable to sign in. Check your connection and try again.",
      );
      setPassword("");
      console.error(err);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="login-layout">
      <Header isLoggedIn={false} />

      <main className="login-container">
        <section className="login-box" aria-labelledby="login-title">
          <div className="login-heading">
            <h1 id="login-title">
              Roxana School
              <span>Academic Management System</span>
            </h1>
          </div>

          {sessionExpired && (
            <p className="login-notice" role="status">
              Your session has timed out. Please log in again.
            </p>
          )}

          <form onSubmit={handleSubmit}>
            <div className="input-group">
              <input
                id="username"
                name="username"
                type="text"
                placeholder=" "
                autoComplete="username"
                required
                aria-invalid={Boolean(error)}
                aria-describedby={error ? "login-error" : undefined}
                value={username}
                onChange={(e) => {
                  setUsername(e.target.value);
                  setError("");
                }}
              />
              <label htmlFor="username">Username</label>
            </div>

            <div className="input-group">
              <input
                id="password"
                name="password"
                type="password"
                placeholder=" "
                autoComplete="current-password"
                required
                aria-invalid={Boolean(error)}
                aria-describedby={error ? "login-error" : undefined}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setError("");
                }}
              />
              <label htmlFor="password">Password</label>
            </div>

            {error && (
              <p className="login-error" id="login-error" role="alert">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              aria-busy={isSubmitting}
            >
              {isSubmitting ? (
                <>
                  <span className="login-spinner" aria-hidden="true" />
                  <span>Signing in…</span>
                </>
              ) : (
                "Log In"
              )}
            </button>
          </form>
        </section>
      </main>
      <AppFooter />
    </div>
  );
}

export default Login;