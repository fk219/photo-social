import { expect, test } from "@playwright/test";

const API = "http://localhost:3006";

test("forgot password resets a member password and the new one signs in", async ({
  page,
  request,
}) => {
  const stamp = Date.now();
  const username = `recovery_${stamp}`;
  const email = `recovery_${stamp}@example.com`;
  const originalPassword = "original123";
  const newPassword = "replacement456";

  const register = await request.post(`${API}/api/auth/register`, {
    data: { username, email, password: originalPassword, name: "Recovery Test" },
  });
  expect(register.status()).toBe(201);

  await page.goto("/forgot-password");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: /send reset link/i }).click();
  await expect(
    page.getByText(/if that email belongs to an account/i)
  ).toBeVisible();

  // The API exposes the raw token only under NODE_ENV=test.
  const forgot = await request.post(`${API}/api/auth/forgot-password`, {
    data: { email },
  });
  expect(forgot.status()).toBe(202);
  const token = (await forgot.json()).devResetToken;
  expect(token).toBeTruthy();

  await page.goto(`/reset-password?token=${encodeURIComponent(token)}`);
  await expect(
    page.getByRole("heading", { name: /choose a new password/i })
  ).toBeVisible();

  await page.getByLabel("New password", { exact: true }).fill(newPassword);
  await page.getByLabel("Confirm password", { exact: true }).fill(newPassword);
  await page.getByRole("button", { name: /set new password/i }).click();
  await expect(page.getByText(/the room is yours again/i)).toBeVisible();

  await page.getByRole("link", { name: /^sign in$/i }).click();
  await page.getByLabel("Username or email").fill(username);
  await page.getByLabel("Password", { exact: true }).fill(newPassword);
  await page.getByRole("button", { name: /^sign in$/i }).click();
  await expect(page).toHaveURL(/\/$/);
});
