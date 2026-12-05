# Auth feature

Sign-in, registration, suspension appeals, password recovery, and the session context shared by the app.

## Files

- `auth.context.jsx` — restores the cookie session on load and exposes user/loading state.
- `hooks/useAuth.js` — login, registration, logout and user-update actions.
- `services/auth.api.js` — `/api/auth` calls, including forgot/validate/reset password.
- `pages/Login.jsx` — username-or-email sign-in, demo-fill and the recovery entry point.
- `pages/Register.jsx` — account creation form.
- `pages/ForgotPassword.jsx` — requests a single-use reset link.
- `pages/ResetPassword.jsx` — validates the link, sets a new password and returns to sign-in.
- `pages/Appeal.jsx` — suspension appeal form.
- `style/form.scss` — shared auth card, form and recovery styles.
