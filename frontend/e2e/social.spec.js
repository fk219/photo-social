import { expect, test } from "@playwright/test";

test("demo member signs in, publishes a photo, likes it and finds it in search", async ({
  page,
}) => {
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  await page.goto("/login");
  await page.getByRole("button", { name: /use demo account/i }).click();
  await page.getByRole("button", { name: /^sign in$/i }).click();

  await expect(page.getByText("A quiet morning by the water")).toBeVisible();
  await expect(page.getByText("Demo desk first frame")).toBeVisible();

  await page.goto("/create-post");
  await expect(page.getByRole("heading", { name: /new post/i })).toBeVisible();
  await page.setInputFiles("#post-image", "e2e/fixtures/photo.png");
  await page.getByLabel("Caption").fill("E2E published photo #test");
  await page.getByRole("button", { name: /share post/i }).click();

  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByText("E2E published photo #test")).toBeVisible();

  const likeButton = page
    .getByRole("button", { name: /like this post/i })
    .first();
  await likeButton.click();
  await expect(
    page.getByRole("button", { name: /unlike this post/i }).first()
  ).toBeVisible();

  await page.getByRole("button", { name: /save this post/i }).first().click();
  await expect(
    page.getByRole("button", { name: /remove from saved/i }).first()
  ).toBeVisible();

  await page.goto("/search?q=E2E%20published%20photo");
  await expect(
    page.getByRole("img", { name: /E2E published photo/i }).first()
  ).toBeVisible();

  expect(pageErrors).toEqual([]);
});
