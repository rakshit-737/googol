import { expect, test } from "@playwright/test";

test.describe("Googol end-to-end flows", () => {
  test("home -> full 7-prompt daily run -> Flight Log -> Atlas -> Dispute retroactive award", async ({
    page,
    request,
  }) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });

    await page.goto("/");
    await expect(
      page.getByRole("heading", { name: /Go deeper than the crowd/i }),
    ).toBeVisible();
    await page.screenshot({
      path: "/home/rakshit-737/.gemini/antigravity-cli/brain/4c1bc0dd-c5b4-4a9c-9df2-29c8c4a0ee8e/shot-home.png",
      fullPage: true,
    });

    // Launch Daily
    await page.getByRole("button", { name: /Launch Daily/i }).click();
    await page.waitForURL(/\/play\/run_/);

    const runUrl = page.url();
    const runId = runUrl.split("/play/")[1];
    expect(runId).toBeTruthy();

    // Grab prompt 1 ID & confirm Atlas spoiler guard blocks access mid-run
    const runRes = await page.request.get(`/api/runs/${runId}`);
    const runData = await runRes.json();
    const firstPromptId = runData.prompts[0].id;
    const guardRes = await page.request.get(
      `/api/prompts/${firstPromptId}/atlas`,
    );
    expect(guardRes.status()).toBe(403);

    // On Q1, test a bogus guess to trigger inline rejection + Dispute modal
    const input = page.getByLabel("Your answer");
    await input.fill("qqqnotrealentityzzz");
    await page.getByRole("button", { name: /Launch/i }).click();
    await expect(
      page.getByRole("button", { name: /Challenge with Source/i }),
    ).toBeVisible();
    await page.screenshot({
      path: "/home/rakshit-737/.gemini/antigravity-cli/brain/4c1bc0dd-c5b4-4a9c-9df2-29c8c4a0ee8e/shot-play-reject.png",
      fullPage: false,
    });

    // Open Dispute modal & submit a source URL
    await page.getByRole("button", { name: /Challenge with Source/i }).click();
    await page
      .getByPlaceholder("https://en.wikipedia.org/wiki/...")
      .fill("https://en.wikipedia.org/wiki/Example");
    await page.getByRole("button", { name: /Submit Challenge/i }).click();
    await expect(page.getByText("Challenge Logged")).toBeVisible();
    await page.getByRole("button", { name: "Done" }).click();

    // Complete all 7 prompts via Skip button so flow stays fast and deterministic
    for (let i = 0; i < 7; i++) {
      await page.getByRole("button", { name: /Skip/i }).click();
      const nextBtn =
        i === 6
          ? page.getByRole("button", { name: /View Flight Log & Atlas/i })
          : page.getByRole("button", { name: /Next Prompt/i });
      await expect(nextBtn).toBeVisible();
      await nextBtn.click();
    }

    await page.waitForURL(new RegExp(`/results/${runId}`));
    await expect(page.getByText("Prompt-by-Prompt Telemetry")).toBeVisible();
    await expect(
      page.getByRole("button", { name: /Copy Spoiler-Free Share/i }),
    ).toBeVisible();

    // Open Atlas Explorer on Q1 and verify spoiler guard is now lifted + sort works
    await page.getByRole("button", { name: /Explore Atlas/i }).first().click();
    await expect(
      page.getByText(/The Atlas Explorer · Full Transparency/i),
    ).toBeVisible();
    await page.waitForTimeout(300);
    await page.screenshot({
      path: "/home/rakshit-737/.gemini/antigravity-cli/brain/4c1bc0dd-c5b4-4a9c-9df2-29c8c4a0ee8e/shot-atlas.png",
      fullPage: false,
    });
    await page.getByRole("button", { name: "Rarest" }).click();
    await page.getByRole("button", { name: "A–Z" }).click();
    await page.getByLabel("Close Atlas").click();

    // Approve our earlier dispute retroactively via admin API and verify score jumps!
    const disputesRes = await page.request.get("/api/disputes");
    const disputesJson = await disputesRes.json();
    expect(disputesJson.disputes.length).toBeGreaterThanOrEqual(1);
    const dspId = disputesJson.disputes[0].id;

    const approveRes = await request.patch(`/api/admin/disputes/${dspId}`, {
      headers: {
        Authorization: "Bearer googol-admin-dev-token",
      },
      data: {
        status: "approved",
        canonicalLabel: "Verified Test Gem",
        reviewerNote: "Verified for E2E test",
      },
    });
    expect(approveRes.ok()).toBe(true);
    const approveJson = await approveRes.json();
    expect(approveJson.retroactiveDelta).toBeGreaterThan(0);

    // Reload Flight Log and confirm retroactive points show up
    await page.reload();
    await expect(page.getByText("Verified Test Gem")).toBeVisible();
    await page.screenshot({
      path: "/home/rakshit-737/.gemini/antigravity-cli/brain/4c1bc0dd-c5b4-4a9c-9df2-29c8c4a0ee8e/shot-results.png",
      fullPage: true,
    });

    // Check secondary routes & theme toggle
    await page.goto("/packs");
    await expect(page.getByText("Asia Spotlight")).toBeVisible();
    await page.goto("/stats");
    await expect(page.getByText("Cosmic Probe Hangar")).toBeVisible();
    await page.goto("/disputes");
    await expect(page.getByText("approved", { exact: true })).toBeVisible();
    await page.goto("/how-it-works");
    await expect(page.getByText(/Empirical Bayes Rarity Formula/i)).toBeVisible();

    await page.getByLabel("Toggle color theme").click();
    const theme = await page.evaluate(() =>
      document.documentElement.getAttribute("data-theme"),
    );
    expect(theme).toBe("light");

    expect(consoleErrors).toEqual([]);
  });

  test("mobile viewport has zero horizontal overflow", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1,
    );
    expect(overflow).toBe(false);
  });
});
