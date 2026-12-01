import { expect, test } from "@playwright/test";

test.describe("SwarnaBhumi End-to-End Brokerage Journeys", () => {
  test("Homepage, Swarna, Bhumi, and Compare render responsively without horizontal overflow", async ({
    page,
  }) => {
    for (const path of ["/", "/swarna", "/bhumi", "/compare"]) {
      await page.goto(path);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 1
      );
      expect(overflow, `Horizontal overflow on ${path}`).toBe(false);
    }
    await page.goto("/");
    await expect(page.getByText("Today's Gold Reference Rates")).toBeVisible();
    await expect(page.getByRole("link", { name: /Explore Swarna/i })).toBeVisible();
    await expect(page.getByRole("link", { name: /Explore Bhumi/i })).toBeVisible();
  });

  test("Customer Journey (Swarna & Bhumi): Browse, Compare, Submit Enquiry, Booking Request & Track", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.getByLabel("Email Address").fill("customer@swarnabhumi.dev");
    await page.getByLabel("Password").fill("SwarnaBhumi@Dev2026");
    await page.getByRole("button", { name: "Sign In" }).click();
    await page.waitForURL(/\/dashboard\/customer/);

    // Swarna Browse & Product Detail
    await page.goto("/swarna");
    await expect(page.getByText("Konark Temple Bridal Haram (22K)")).toBeVisible();
    await page.goto("/swarna/konark-temple-bridal-haram-22k");
    await expect(page.getByText("Indicative Price Breakdown")).toBeVisible();

    // Submit Swarna showroom enquiry
    await page.getByLabel("Questions / Requirements").fill("Playwright E2E Swarna enquiry test");
    await page.getByRole("button", { name: "Submit Request" }).click();
    await expect(page.getByText(/Enquiry Submitted \(SB-SW-/)).toBeVisible();

    // Bhumi Browse & RERA/Document separation verification
    await page.goto("/bhumi");
    await expect(page.getByText("Handidhua Highway Residential Plot")).toBeVisible();
    await page.goto("/bhumi/mahanadi-heights-3bhk-patia-bhubaneswar");
    await expect(page.getByText("Verification, RERA & Property Document Transparency")).toBeVisible();
    await expect(page.getByText("RP/19/2025/01142")).toBeVisible();

    // Compare page
    await page.goto("/compare?tab=swarna");
    await expect(page.getByText("Swarna Jewellery & Jeweller Comparison")).toBeVisible();

    // Customer Dashboard verifies lead tracking, submits booking request, and hides confidential internal notes
    await page.goto("/dashboard/customer");
    await expect(page.getByText("SB-SW-2026-1001")).toBeVisible();
    await expect(page.getByText("CONFIDENTIAL INTERNAL NOTE")).toHaveCount(0);

    // Submit booking request from customer dashboard on first eligible lead
    const reqBtns = page.getByRole("button", { name: "Request Booking" });
    await expect(reqBtns.first()).toBeVisible();
    await reqBtns.first().click();
    await page.getByPlaceholder("e.g. 2600000").fill("315000");
    await page
      .getByPlaceholder(/Specify negotiated rate/)
      .fill("E2E Customer Booking Request Terms");
    await page.getByRole("button", { name: "Submit Booking Request" }).click();
    await expect(page.getByText(/Booking Request BR-/)).toBeVisible();
  });

  test("Partner Journey: Gold Partner inspects Partner Hub, confirms booking, logs demo payment & completes sale", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.getByLabel("Email Address").fill("partner.gold@swarnabhumi.dev");
    await page.getByLabel("Password").fill("SwarnaBhumi@Dev2026");
    await page.getByRole("button", { name: "Sign In" }).click();
    await page.waitForURL(/\/dashboard\/partner/);

    await expect(
      page.getByRole("heading", { name: /Kalinga Heritage Jewellers/i })
    ).toBeVisible();
    await expect(page.getByText("Approval: approved")).toBeVisible();

    const confirmBtns = page.getByRole("button", { name: "Confirm Booking" });
    if ((await confirmBtns.count()) > 0) {
      await confirmBtns.first().click();
      await expect(page.getByText("Booking updated (partner_confirm).")).toBeVisible();
      await page.getByRole("button", { name: "Log Demo Payment" }).first().click();
      await expect(page.getByText("Booking updated (record_mock_payment).")).toBeVisible();
      await page.getByRole("button", { name: "Complete Sale" }).first().click();
      await expect(page.getByText("Booking updated (complete_transaction).")).toBeVisible();
    }
  });

  test("Sales Rep Journey: View assigned leads, update stage, and record call outcome", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.getByLabel("Email Address").fill("rep.talcher@swarnabhumi.dev");
    await page.getByLabel("Password").fill("SwarnaBhumi@Dev2026");
    await page.getByRole("button", { name: "Sign In" }).click();
    await page.waitForURL(/\/dashboard\/sales/);

    await expect(page.getByText("SB-SW-2026-1001")).toBeVisible();
    await page
      .getByPlaceholder(/Record private internal sales/)
      .fill("Called customer from Playwright E2E; showroom visit confirmed.");
    await page.getByRole("button", { name: "Save Call Outcome & Stage" }).click();
    await expect(page.getByText("CRM lead updated & activity logged.")).toBeVisible();
  });

  test("Admin Journey: Inspect CRM Overview, Gold Rates, Commissions & Audit Logs", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.getByLabel("Email Address").fill("admin@swarnabhumi.dev");
    await page.getByLabel("Password").fill("SwarnaBhumi@Dev2026");
    await page.getByRole("button", { name: "Sign In" }).click();
    await page.waitForURL(/\/dashboard\/admin/);

    await expect(page.getByText("SwarnaBhumi Admin Console")).toBeVisible();
    await page.getByRole("button", { name: "Gold Rates" }).click();
    await expect(page.getByText("Publish Odisha Gold Market Reference Rates")).toBeVisible();
    await page.getByRole("button", { name: "Bookings & Revenue" }).click();
    await expect(page.getByText(/Commission Ledger/)).toBeVisible();
    await page.getByRole("button", { name: "Users, Support & Audit" }).click();
    await expect(page.getByText("Security Audit Logs")).toBeVisible();
  });

  test("Vertical Admins Journey: Swarna-Admin publishes gold product to catalogue; Bhumi-Admin publishes property; cross-vertical access blocked", async ({
    page,
  }) => {
    // 1. Login as Swarna-Admin
    await page.goto("/login");
    await page.getByLabel("Email Address").fill("swarna.admin@swarnabhumi.dev");
    await page.getByLabel("Password").fill("SwarnaBhumi@Dev2026");
    await page.getByRole("button", { name: "Sign In" }).click();
    await page.waitForURL(/\/dashboard\/swarna-admin/);
    await expect(page.getByText("Swarna-Admin Console")).toBeVisible();

    // Create & publish a jewellery product
    await page.getByPlaceholder(/Puri Rath 22K Bridal Necklace/).fill("E2E Temple Kundan Necklace (22K)");
    await page.getByRole("button", { name: "Create Product" }).click();
    await expect(page.getByText(/Created "E2E Temple Kundan Necklace/)).toBeVisible();

    // Swarna-Admin CANNOT access Bhumi-Admin console
    await page.goto("/dashboard/bhumi-admin");
    await expect(page.getByText(/Only Bhumi-Admin may manage Bhumi/i)).toBeVisible();

    // Verify published jewellery appears in customer Swarna catalogue
    await page.goto("/swarna");
    await expect(page.getByText("E2E Temple Kundan Necklace (22K)").first()).toBeVisible();

    // Sign out via header control (desktop or mobile menu) and sign in as Bhumi-Admin
    const desktopSignOut = page.getByTitle("Sign out");
    if (await desktopSignOut.isVisible()) {
      await desktopSignOut.click();
    } else {
      await page.getByLabel("Toggle Menu").click();
      await page.getByRole("button", { name: /Sign Out/i }).click();
    }
    await page.goto("/login");
    await page.getByLabel("Email Address").fill("bhumi.admin@swarnabhumi.dev");
    await page.getByLabel("Password").fill("SwarnaBhumi@Dev2026");
    await page.getByRole("button", { name: "Sign In" }).click();
    await page.waitForURL(/\/dashboard\/bhumi-admin/);
    await expect(page.getByText("Bhumi-Admin Console")).toBeVisible();

    // Create & publish a Bhumi property
    await page.getByPlaceholder(/Amalapada East-Facing Plot/).fill("E2E Patia Signature Corner Plot");
    await page.getByPlaceholder(/Plot \/ Lane \/ Landmark/).fill("Plot 99, Patia Extension");
    await page
      .getByPlaceholder(/Road width, Gharabari conversion/)
      .fill("Clear East-facing 2400 sq.ft homestead plot ready for registration.");
    await page.getByRole("button", { name: "Create Property" }).click();
    await expect(page.getByText(/Created property "E2E Patia Signature Corner Plot"/)).toBeVisible();

    // Bhumi-Admin CANNOT access Swarna-Admin console
    await page.goto("/dashboard/swarna-admin");
    await expect(page.getByText(/Only Swarna-Admin may manage Swarna/i)).toBeVisible();

    // Verify published property appears in customer Bhumi catalogue
    await page.goto("/bhumi");
    await expect(page.getByText("E2E Patia Signature Corner Plot").first()).toBeVisible();
  });
});
