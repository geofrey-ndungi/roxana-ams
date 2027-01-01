import { useState } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import api from "../../api/axios";
import { startSession } from "../../utils/session";
import logo from "../../assets/logo.png";
import "./Login.css";
import AppFooter from "../../layout/AppFooter";
import Header from "../../layout/Header";

// Why the server ended the session. Anything else was a timeout.
const SIGNED_OUT = {
  password_changed: "Your password was changed.",
  session_ended: "This device was signed out.",
};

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
      startSession(response.data);
      navigate("/");
    } catch (err) {
      const status = err.response?.status;
      if (status === 429) setError(`${err.response.data.detail}.`);
      else if (status === 400 || status === 401)
        setError("Invalid username or password.");
      else setError("Unable to sign in. Check your connection and try again.");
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
        <div className="login-card">
          <img className="login-crest" src={logo} alt="" />
          <h1>Sign in</h1>
          <p className="login-subtitle">Academic Management System</p>

          {sessionExpired && (
            <p className="login-notice" role="status">
              {SIGNED_OUT[location.state?.reason] ?? "Your session has timed out."}{" "}
              Please sign in again.
            </p>
          )}

          <form onSubmit={handleSubmit}>
            <div className={`login-fields ${error ? "has-error" : ""}`}>
              <div className="login-row">
                <div className="login-field">
                  <input
                    id="login-username"
                    name="username"
                    type="text"
                    autoComplete="username"
                    autoCapitalize="none"
                    spellCheck={false}
                    placeholder=" "
                    required
                    aria-invalid={Boolean(error)}
                    aria-describedby={error ? "login-error" : undefined}
                    value={username}
                    onChange={(e) => {
                      setUsername(e.target.value);
                      setError("");
                    }}
                  />
                  <label htmlFor="login-username">Username</label>
                </div>
              </div>
              <div className="login-row">
                <div className="login-field">
                  <input
                    id="login-password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    autoCapitalize="none"
                    spellCheck={false}
                    // The label rests here until there is text, so this stays blank
                    placeholder=" "
                    required
                    aria-invalid={Boolean(error)}
                    aria-describedby={error ? "login-error" : undefined}
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      setError("");
                    }}
                  />
                  <label htmlFor="login-password">Password</label>
                </div>
                <button
                  type="button"
                  className="login-show"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? "Hide" : "Show"}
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

          <Link className="login-forgot" to="/help#forgot-password">
            Forgot password?
          </Link>
        </div>
      </main>
      <AppFooter />
    </div>
  );
}

export default Login;
