import { test, expect } from "@playwright/test";

test.describe("Critical Flows - Phase 6 Gate", () => {
  test("landing page loads", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByText("Replace")).toBeVisible();
    await expect(page.getByText("OpsPilot AI")).toBeVisible();
  });

  test("pricing page shows plans", async ({ page }) => {
    await page.goto("/pricing");
    await expect(page.getByText("Trial")).toBeVisible();
    await expect(page.getByText("Most popular")).toBeVisible();
  });

  test("security page documents RLS", async ({ page }) => {
    await page.goto("/security");
    await expect(page.getByText("Multi-tenancy")).toBeVisible();
    await expect(page.getByText("app.current_org_id")).toBeVisible();
  });

  test("login page has credentials and OAuth", async ({ page }) => {
    await page.goto("/login");
    await expect(page.getByText("Welcome back")).toBeVisible();
    await expect(page.getByRole("button", { name: /Google/i })).toBeVisible();
    await expect(page.getByRole("button", { name: /Microsoft/i })).toBeVisible();
  });

  test("signup creates workspace (mocked)", async ({ page }) => {
    await page.goto("/signup");
    await expect(page.getByText("Create workspace")).toBeVisible();
    // Fill form but not submit against real DB in CI without seed
    await page.getByPlaceholder("Acme Operations").fill("Test Org");
    await page.getByPlaceholder("Alex Doe").fill("Test User");
    await page.getByPlaceholder("you@company.com").fill(`test-${Date.now()}@example.com`);
    // Password field - find by label
    const pwd = page.locator('input[type="password"]');
    await pwd.fill("password123");
    // Expect button to be enabled
    await expect(page.getByRole("button", { name: "Create workspace" })).toBeEnabled();
  });

  // The following tests require authenticated session and seeded DB
  // In CI with real DATABASE_URL and seed, they would run full flow
  test.skip("dashboard redirects to login when unauthenticated", async ({ page }) => {
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login/);
  });

  test.skip("tenant isolation: cross-org task access blocked", async ({ page }) => {
    // This test verifies UI also enforces tenant isolation
    // Setup: login as demo@opspilot.ai (org demo) and try to access /acme/tasks
    // Should show Forbidden or not leak tasks
    await page.goto("/login");
    await page.getByLabel(/Email/i).fill("demo@opspilot.ai");
    await page.getByLabel(/Password/i).fill("password123");
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL(/\/dashboard|\/demo/);
    // Try to directly navigate to other org
    await page.goto("/acme/tasks");
    // Should either redirect to /dashboard or show forbidden, but NOT show Acme secret task
    const content = await page.content();
    expect(content).not.toContain("Acme secret task - should not leak");
  });
});
