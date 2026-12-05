import { useState } from "react";
import { Link } from "react-router-dom";
import "../style/form.scss";
import { forgotPassword } from "../services/auth.api";
import { getErrorMessage } from "../../shared/utils/error";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const ForgotPassword = () => {
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");

    const cleanEmail = email.trim();
    if (!EMAIL_PATTERN.test(cleanEmail)) {
      setError("Use a valid email address.");
      return;
    }

    setSubmitting(true);
    try {
      const data = await forgotPassword(cleanEmail);
      setStatus(
        data?.message ||
          "If that email belongs to an account, a reset link is on its way."
      );
    } catch (err) {
      setError(
        getErrorMessage(
          err,
          "The reset request could not be sent. Try again shortly."
        )
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="auth-page" id="main-content">
      <div className="auth-shell">
        <Link to="/" className="auth-brand" aria-label="PhotoSocial home">
          PhotoSocial
        </Link>

        <section className="auth-card" aria-labelledby="forgot-title">
          <p className="eyebrow">Account recovery</p>
          <h1 id="forgot-title">Find your way back.</h1>
          <p className="auth-lede">
            Enter the email on your account. If it belongs to a member, a reset
            link is on its way.
          </p>

          {status ? (
            <div className="form-notice" role="status">
              <p>{status} The link expires soon and works once.</p>
              <Link to="/login" className="button primary-button auth-submit">
                Back to sign in
              </Link>
            </div>
          ) : (
            <form className="auth-form" onSubmit={handleSubmit} noValidate>
              <div className="field">
                <label htmlFor="recovery-email">Email</label>
                <input
                  id="recovery-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(event) => {
                    setEmail(event.target.value);
                    setError("");
                  }}
                  placeholder="you@example.com"
                  disabled={submitting}
                  required
                />
              </div>

              {error && (
                <p className="form-error" role="alert">
                  {error}
                </p>
              )}

              <button
                type="submit"
                className="button primary-button auth-submit"
                disabled={submitting || !email.trim()}
              >
                {submitting ? "Sending the link..." : "Send reset link"}
              </button>
            </form>
          )}

          <p className="auth-switch">
            Remembered it? <Link to="/login">Return to sign in</Link>
          </p>
        </section>

        <nav className="auth-legal" aria-label="Legal">
          <Link to="/privacy">Privacy</Link>
          <Link to="/terms">Terms</Link>
        </nav>
      </div>
    </main>
  );
};

export default ForgotPassword;
