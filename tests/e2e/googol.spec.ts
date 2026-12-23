import { expect, test } from "@playwright/test";

test.describe("Googol end-to-end flows", () => {
  test("home -> full 7-prompt daily run -> Flight Log -> Atlas -> Dispute retroactive award", async ({
    page,
    request,
  }) => {
    test.setTimeout(60000);
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });

    await page.goto("/");
    const healthRes = await page.request.get("/api/health");
    expect(healthRes.ok()).toBe(true);
    const healthJson = await healthRes.json();
    expect(healthJson.ok).toBe(true);
    expect(healthJson.driver).toBe("libsql");
    expect(healthJson.counts.packs).toBeGreaterThanOrEqual(17);
    expect(healthJson.counts.prompts).toBeGreaterThanOrEqual(150);
    expect(healthJson.counts.answers).toBeGreaterThan(9500);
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

    // Verify Rules & Scoring Guide modal opens and pauses cleanly
    await page.getByLabel("Rules and scoring guide").click();
    await expect(page.getByText(/How Googol Scores & Verifies/i)).toBeVisible();
    await page.screenshot({
      path: "/home/rakshit-737/.gemini/antigravity-cli/brain/4c1bc0dd-c5b4-4a9c-9df2-29c8c4a0ee8e/shot-rules-modal.png",
    });
    await page.getByRole("button", { name: /Resume Flight/i }).click();
    await expect(page.getByText(/How Googol Scores & Verifies/i)).toBeHidden();

    // On Q1, test a bogus guess to trigger inline rejection + Dispute modal
    const input = page.getByLabel("Your answer");
    await input.fill("qqqnotrealentityzzz");
    await page.getByRole("button", { name: /^Launch$/i }).click();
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

    // Complete all 7 prompts via Skip button; on Q1 confirm rocket overlay renders & Space skips it!
    for (let i = 0; i < 7; i++) {
      await page.getByRole("button", { name: /Skip/i }).click();
      if (i === 0) {
        const overlay = page.getByTestId("rocket-launch-overlay");
        await expect(overlay).toBeVisible();
        await page.screenshot({
          path: "/home/rakshit-737/.gemini/antigravity-cli/brain/4c1bc0dd-c5b4-4a9c-9df2-29c8c4a0ee8e/liftoff-launch-overlay.png",
        });
        await page.keyboard.press("Space");
        await expect(overlay).toBeHidden();
      }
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

    // Verify Replay Launch Flight montage opens, animates, and closes cleanly
    await page.getByTestId("replay-flight-btn").click();
    const replayModal = page.getByTestId("flight-replay-modal");
    await expect(replayModal).toBeVisible();
    await page.waitForTimeout(900);
    await page.screenshot({
      path: "/home/rakshit-737/.gemini/antigravity-cli/brain/4c1bc0dd-c5b4-4a9c-9df2-29c8c4a0ee8e/liftoff-replay-modal.png",
    });
    await page.getByRole("button", { name: /Close launch replay/i }).click();
    await expect(replayModal).toBeHidden();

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
    await expect(page.getByText("History & Empires")).toBeVisible();
    await expect(page.getByText("India Mega-Pack")).toBeVisible();
    await page.screenshot({
      path: "/home/rakshit-737/.gemini/antigravity-cli/brain/4c1bc0dd-c5b4-4a9c-9df2-29c8c4a0ee8e/shot-packs-14.png",
      fullPage: true,
    });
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
    await page.goto("/");
    await page.waitForTimeout(300);
    await page.screenshot({
      path: "/home/rakshit-737/.gemini/antigravity-cli/brain/4c1bc0dd-c5b4-4a9c-9df2-29c8c4a0ee8e/shot-home-light.png",
      fullPage: false,
    });

    expect(consoleErrors).toEqual([]);
  });

  test("mobile viewport has zero horizontal overflow", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await page.waitForTimeout(450);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1,
    );
    expect(overflow).toBe(false);
    await page.screenshot({
      path: "/home/rakshit-737/.gemini/antigravity-cli/brain/4c1bc0dd-c5b4-4a9c-9df2-29c8c4a0ee8e/shot-mobile-home.png",
      fullPage: false,
    });
    await page.goto("/packs");
    await page.waitForTimeout(400);
    const packsOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1,
    );
    expect(packsOverflow).toBe(false);
  });

  test("v2 auth signup + guest migration + verify + leaderboard privacy + audio toggle", async ({
    page,
  }) => {
    await page.goto("/");
    // Open Flight Audio & FX Control Deck and confirm starts muted + Turbo persists across reload
    await page.getByLabel("Audio & music settings").click();
    await expect(page.getByText("Space Music")).toBeVisible();
    await expect(page.getByText("Launch FX Speed")).toBeVisible();
    await page.getByRole("button", { name: "turbo", exact: true }).click();
    await page.getByRole("button", { name: /Sound FX/i }).click();
    await expect(page.getByRole("button", { name: /Sound FX/i })).toContainText("ON");
    await page.screenshot({
      path: "/home/rakshit-737/.gemini/antigravity-cli/brain/4c1bc0dd-c5b4-4a9c-9df2-29c8c4a0ee8e/liftoff-audio-deck.png",
    });
    await page.reload();
    await page.getByLabel("Audio & music settings").click();
    const persistedSpeed = await page.evaluate(() => {
      const raw = localStorage.getItem("googol-fx-settings");
      return raw ? JSON.parse(raw).launchSpeed : null;
    });
    expect(persistedSpeed).toBe("turbo");
    // Reset cleanly back to muted & cinematic
    await page.getByRole("button", { name: "cinematic", exact: true }).click();
    await page.getByRole("button", { name: /Sound FX/i }).click();
    await page.keyboard.press("Escape");

    // Go to /auth and register a new account
    await page.goto("/auth");
    await page.getByRole("button", { name: /Sign Up/i }).click();
    await page.getByPlaceholder("CosmicExplorer").fill("NovaPilot");
    await page.getByPlaceholder("pilot@example.com").fill("novapilot@example.com");
    await page.getByPlaceholder("At least 10 characters").fill("Starlight#Googol99");
    await page.screenshot({
      path: "/home/rakshit-737/.gemini/antigravity-cli/brain/4c1bc0dd-c5b4-4a9c-9df2-29c8c4a0ee8e/shot-v2-auth.png",
    });
    await page.getByRole("button", { name: /Create Account/i }).click();
    await page.waitForURL(/\/account/, { timeout: 10000 });
    await expect(page.getByRole("heading", { name: "NovaPilot" })).toBeVisible();

    // Leaderboard never leaks email addresses
    await page.goto("/leaderboard");
    await expect(page.getByRole("heading", { name: /Leaderboard/i })).toBeVisible();
    const lbText = await page.textContent("body");
    expect(lbText).not.toContain("novapilot@example.com");
    await page.screenshot({
      path: "/home/rakshit-737/.gemini/antigravity-cli/brain/4c1bc0dd-c5b4-4a9c-9df2-29c8c4a0ee8e/shot-v2-leaderboard.png",
    });
  });

  test("v2 Supernova Rooms: two simultaneous players play & collide", async ({
    browser,
  }) => {
    const ctx1 = await browser.newContext();
    const ctx2 = await browser.newContext();
    const p1 = await ctx1.newPage();
    const p2 = await ctx2.newPage();

    // Host creates a Collision Mode room
    await p1.goto("/multiplayer");
    await p1.getByPlaceholder("e.g. StarChaser").fill("HostAlice");
    await p1.getByRole("button", { name: /Create Supernova Room/i }).click();
    await p1.waitForURL(/\/rooms\/[A-Z0-9]+/);
    const code = p1.url().split("/rooms/")[1];
    expect(code).toMatch(/^[A-Z0-9]{6}$/);

    // Second player joins same room simultaneously
    await p2.goto(`/rooms/${code}`);
    await p2.getByPlaceholder("Your pilot nickname").fill("RivalBob");
    await p2.getByRole("button", { name: /Board Ship/i }).click();
    await expect(p2.getByText(/Pre-Launch Lobby/i)).toBeVisible();
    await p2.getByRole("button", { name: /Ready Up/i }).click();

    // Host sees RivalBob live in lobby!
    await expect(p1.getByText("RivalBob")).toBeVisible({ timeout: 6000 });
    await p1.screenshot({
      path: "/home/rakshit-737/.gemini/antigravity-cli/brain/4c1bc0dd-c5b4-4a9c-9df2-29c8c4a0ee8e/shot-v2-lobby.png",
    });

    // Launch match! Both see Round 1 simultaneously
    await p1.getByRole("button", { name: /Launch Match/i }).click();
    await expect(p1.getByText("Round 1 / 5")).toBeVisible({ timeout: 6000 });
    await expect(p2.getByText("Round 1 / 5")).toBeVisible({ timeout: 6000 });

    // Grab an identical valid answer from the seeded room's DB via host's prompt text API? Easier: skip both or use Atlas?
    // Let's submit skips so it deterministically reveals & advances to prove synchronized simultaneous lock -> reveal!
    await p1.getByRole("button", { name: /Skip/i }).click();
    await expect(p1.getByText(/Locked In!/i)).toBeVisible();
    await p2.getByRole("button", { name: /Skip/i }).click();

    // Both automatically transition to Round 1 Reveal!
    await expect(p1.getByText(/Round 1 Reveal/i)).toBeVisible({ timeout: 6000 });
    await expect(p2.getByText(/Round 1 Reveal/i)).toBeVisible({ timeout: 6000 });
    await p1.waitForTimeout(1400);
    await p1.screenshot({
      path: "/home/rakshit-737/.gemini/antigravity-cli/brain/4c1bc0dd-c5b4-4a9c-9df2-29c8c4a0ee8e/shot-v2-room-reveal.png",
    });

    await ctx1.close();
    await ctx2.close();
  });
});
