import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import api from "../../api/axios";
import "./Login.css";
import AppFooter from "../../layout/AppFooter";
import Header from "../../layout/Header";

function Login() {
  const navigate = useNavigate();
  const location = useLocation();

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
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
    <div className="login">
      <Header isLoggedIn={false} />

      <main className="login-main">
        <h1 className="ui-title">Academic Management System</h1>

        {sessionExpired && (
          <p className="login-notice" role="status">
            Your session has timed out. Please sign in again.
          </p>
        )}

        <form className="ui-card" onSubmit={handleSubmit}>
          <label className="ui-label">
            Username
            <input
              className="ui-field"
              name="username"
              type="text"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              required
              aria-invalid={Boolean(error)}
              aria-describedby={error ? "login-error" : undefined}
              value={username}
              onChange={(e) => {
                setUsername(e.target.value);
                setError("");
              }}
            />
          </label>

          <div className="ui-label">
            <label htmlFor="password">Password</label>
            <div className="login-password">
              <input
                id="password"
                className="ui-field"
                name="password"
                type={showPassword ? "text" : "password"}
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
              <button
                type="button"
                className="ui-icon-button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? (
                  <EyeOff size={20} strokeWidth={1.75} aria-hidden="true" />
                ) : (
                  <Eye size={20} strokeWidth={1.75} aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          {error && (
            <p className="ui-error" id="login-error" role="alert">
              {error}
            </p>
          )}

          <button
            type="submit"
            className="ui-button is-primary"
            disabled={isSubmitting}
            aria-busy={isSubmitting}
          >
            {isSubmitting ? "Signing in…" : "Sign in"}
          </button>
        </form>

        <Link className="ui-link" to="/forgot-password">
          Forgot password?
        </Link>
      </main>
      <AppFooter />
    </div>
  );
}

export default Login;
