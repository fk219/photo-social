import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import "../style/form.scss";
import { submitAppeal } from "../services/auth.api";
import { getErrorMessage } from "../../shared/utils/error";

const Appeal = () => {
  const location = useLocation();
  const [form, setForm] = useState({
    email: location.state?.email || "",
    password: "",
    reason: "",
  });
  const [submitting, setSubmitting] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");

  const updateField = (field) => (event) => {
    setForm((current) => ({ ...current, [field]: event.target.value }));
    setError("");
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    setStatus("");

    if (form.reason.trim().length < 20) {
      setError("Explain the appeal in at least 20 characters.");
      return;
    }

    setSubmitting(true);
    try {
      const data = await submitAppeal({
        email: form.email.trim(),
        password: form.password,
        reason: form.reason.trim(),
      });
      setStatus(data?.message || "Appeal received. A moderator will review it.");
    } catch (err) {
      setError(
        getErrorMessage(
          err,
          "The appeal could not be submitted. Check your email and password."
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

        <section className="auth-card" aria-labelledby="appeal-title">
          <p className="eyebrow">Account review</p>
          <h1 id="appeal-title">Appeal a suspension.</h1>
          <p className="auth-lede">
            Sign in with the suspended account, then explain what happened. A moderator
            reviews the case and records the decision.
          </p>

          {status ? (
            <div className="form-notice" role="status">
              <p>{status}</p>
              <Link to="/login" className="button primary-button auth-submit">
                Back to sign in
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="auth-form">
              <label>
                Email
                <input
                  type="email"
                  autoComplete="email"
                  value={form.email}
                  onChange={updateField("email")}
                  required
                />
              </label>

              <label>
                Password
                <input
                  type="password"
                  autoComplete="current-password"
                  value={form.password}
                  onChange={updateField("password")}
                  required
                />
              </label>

              <label>
                What should the moderator know?
                <textarea
                  rows={5}
                  minLength={20}
                  maxLength={1000}
                  value={form.reason}
                  onChange={updateField("reason")}
                  required
                />
              </label>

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
                {submitting ? "Submitting the appeal…" : "Submit appeal"}
              </button>
            </form>
          )}

          <p className="auth-switch">
            Remembered your details? <Link to="/login">Back to sign in</Link>
          </p>
        </section>
      </div>
    </main>
  );
};

export default Appeal;
