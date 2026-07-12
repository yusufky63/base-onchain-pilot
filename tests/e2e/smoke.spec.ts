import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const overview = {
  protocolStatus: {
    asset: true,
    stablecoin: true,
    blockNumber: "25000000",
  },
  recentTokens: [
    {
      address: "0xB200000000000000000000000000000000000001",
      variant: "asset",
      name: "Pilot Asset",
      symbol: "PLT",
      decimals: 18,
      blockNumber: "24999999",
      transactionHash:
        "0x0000000000000000000000000000000000000000000000000000000000000001",
    },
  ],
  fromBlock: "24998001",
  fetchedAt: "2026-01-01T00:00:00.000Z",
};

async function expectAccessible(page: Page) {
  const results = await new AxeBuilder({ page }).analyze();
  const violations = results.violations.map((violation) => ({
    id: violation.id,
    targets: violation.nodes.flatMap((node) => node.target),
  }));
  expect(violations).toEqual([]);
}

test.beforeEach(async ({ page }) => {
  await page.route("**/api/b20/overview", (route) =>
    route.fulfill({
      body: JSON.stringify(overview),
      contentType: "application/json",
      status: 200,
    }),
  );
});

test("renders the deterministic dashboard without overflow", async ({ page }) => {
  await page.goto("/");

  await expect(
    page.getByRole("heading", { name: "Base execution workspace" }),
  ).toBeVisible();
  await expect(page.getByText("Pilot Asset")).toBeVisible();
  await expect(
    page.locator(".overview-status-band").getByText("Active", { exact: true }),
  ).toHaveCount(2);

  const hasHorizontalOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth + 1,
  );
  expect(hasHorizontalOverflow).toBe(false);
});

test("navigates to the protocol guide without a page reload", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "How it works" }).click();
  await expect(
    page.getByRole("heading", { name: /How Onchain Pilot works/i }),
  ).toBeVisible();
  await expect(page).toHaveURL("/");
});

test("combines portfolio and B20 holdings in the wallet workspace", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Wallet", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Wallet center" })).toBeVisible();

  await page.getByRole("tab", { name: "B20 tokens" }).click();
  await expect(page.getByRole("heading", { name: "My tokens" })).toBeVisible();
  await expect(
    page.getByRole("tab", { name: "B20 tokens" }),
  ).toHaveAttribute("aria-selected", "true");

  await page.getByRole("tab", { name: "B20 tokens" }).press("ArrowLeft");
  await expect(
    page.getByRole("tab", { name: "Core assets" }),
  ).toHaveAttribute("aria-selected", "true");
});

test("has no automatically detectable accessibility violations", async ({
  page,
}) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      "onchain-pilot:b20-tokens",
      JSON.stringify([
        {
          address: "0xB200000000000000000000000000000000000001",
          source: "imported",
          addedAt: 1,
        },
      ]),
    );
  });
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Base execution workspace" }),
  ).toBeVisible();
  await expectAccessible(page);

  await page.getByRole("button", { name: "How it works" }).click();
  await expect(
    page.getByRole("heading", { name: "How Onchain Pilot works" }),
  ).toBeVisible();
  await expectAccessible(page);

  await page.getByRole("button", { name: "Wallet", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Wallet center" })).toBeVisible();
  await expectAccessible(page);

  await page.getByRole("tab", { name: "B20 tokens" }).click();
  await expect(page.getByRole("table", { name: "My B20 tokens" })).toBeVisible();
  await expectAccessible(page);
});

test("serves security headers and a branded not-found state", async ({
  page,
  request,
}) => {
  const response = await request.get("/");
  expect(response.headers()["x-content-type-options"]).toBe("nosniff");
  expect(response.headers()["x-frame-options"]).toBe("DENY");
  expect(response.headers()["referrer-policy"]).toBe(
    "strict-origin-when-cross-origin",
  );
  expect(response.headers()["x-powered-by"]).toBeUndefined();

  await page.goto("/missing-route");
  await expect(
    page.getByRole("heading", {
      name: "This Onchain Pilot view does not exist.",
    }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Back to console" })).toBeVisible();
});
