import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import "../style/form.scss";
import { resetPassword, validateResetToken } from "../services/auth.api";
import { getErrorMessage } from "../../shared/utils/error";

const PASSWORD_MIN = 8;
const PASSWORD_MAX = 72;

const ResetPassword = () => {
  const [params] = useSearchParams();
  const token = params.get("token") || "";

  const [status, setStatus] = useState(token ? "checking" : "invalid");
  const [form, setForm] = useState({ password: "", confirm: "" });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!token) return;

    let active = true;
    validateResetToken(token)
      .then(() => {
        if (active) setStatus("ready");
      })
      .catch((err) => {
        if (!active) return;
        setStatus("invalid");
        setError(
          getErrorMessage(err, "This reset link is invalid or has expired.")
        );
      });

    return () => {
      active = false;
    };
  }, [token]);

  const updateField = (field) => (event) => {
    setForm((current) => ({ ...current, [field]: event.target.value }));
    setError("");
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");

    if (form.password.length < PASSWORD_MIN) {
      setError(`Use at least ${PASSWORD_MIN} characters.`);
      return;
    }

    if (form.password.length > PASSWORD_MAX) {
      setError(`Use at most ${PASSWORD_MAX} characters.`);
      return;
    }

    if (form.password !== form.confirm) {
      setError("The two passwords do not match.");
      return;
    }

    setSubmitting(true);
    try {
      await resetPassword(token, form.password);
      setStatus("done");
    } catch (err) {
      setError(
        getErrorMessage(
          err,
          "The password could not be reset. Request a new link."
        )
      );
    } finally {
      setSubmitting(false);
    }
  };

  const invalid = status === "invalid";

  return (
    <main className="auth-page" id="main-content">
      <div className="auth-shell">
        <Link to="/" className="auth-brand" aria-label="PhotoSocial home">
          PhotoSocial
        </Link>

        <section className="auth-card" aria-labelledby="reset-title">
          <p className="eyebrow">Account recovery</p>
          <h1 id="reset-title">
            {status === "done" ? "The room is yours again." : "Choose a new password."}
          </h1>
          <p className="auth-lede">
            {status === "done"
              ? "Your old sessions have been signed out."
              : "Use 8 to 72 characters. The link works once."}
          </p>

          {status === "checking" && (
            <p className="form-notice" role="status">
              Checking the link...
            </p>
          )}

          {invalid && (
            <div className="form-notice">
              <p>{error || "This reset link is missing, invalid or expired."}</p>
              <Link
                to="/forgot-password"
                className="button primary-button auth-submit"
              >
                Request a new link
              </Link>
            </div>
          )}

          {status === "done" && (
            <div className="form-notice" role="status">
              <p>Your password is updated. Sign in with the new one.</p>
              <Link to="/login" className="button primary-button auth-submit">
                Sign in
              </Link>
            </div>
          )}

          {status === "ready" && (
            <form className="auth-form" onSubmit={handleSubmit} noValidate>
              <div className="field">
                <label htmlFor="new-password">New password</label>
                <input
                  id="new-password"
                  name="newPassword"
                  type="password"
                  autoComplete="new-password"
                  value={form.password}
                  onChange={updateField("password")}
                  minLength={PASSWORD_MIN}
                  maxLength={PASSWORD_MAX}
                  disabled={submitting}
                  required
                />
              </div>

              <div className="field">
                <label htmlFor="confirm-password">Confirm password</label>
                <input
                  id="confirm-password"
                  name="confirmPassword"
                  type="password"
                  autoComplete="new-password"
                  value={form.confirm}
                  onChange={updateField("confirm")}
                  minLength={PASSWORD_MIN}
                  maxLength={PASSWORD_MAX}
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
                disabled={submitting}
              >
                {submitting ? "Saving..." : "Set new password"}
              </button>
            </form>
          )}

          <p className="auth-switch">
            <Link to="/login">Back to sign in</Link>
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

export default ResetPassword;
