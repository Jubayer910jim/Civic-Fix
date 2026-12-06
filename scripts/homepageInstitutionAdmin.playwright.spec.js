"use strict";

const { test, expect } = require("@playwright/test");

test("homepage shows the Dhaka service notice and live database totals responsively", async ({ page }) => {
    await page.route("**/api/public/statistics", route => route.fulfill({
        json: { success: true, statistics: { total_submitted: 1250, total_fixed: 807 } }
    }));
    await page.goto("/");
    await expect(page.getByText("Our services are currently available in Dhaka City only.")).toBeVisible();
    await expect(page.locator("#totalReportsSubmitted")).toHaveText("1,250");
    await expect(page.locator("#totalReportsFixed")).toHaveText("807");

    await page.setViewportSize({ width: 390, height: 844 });
    const submitted = await page.locator("#totalReportsSubmitted").boundingBox();
    const fixed = await page.locator("#totalReportsFixed").boundingBox();
    expect(fixed.y).toBeGreaterThan(submitted.y);
});

test("institution workspace refresh reloads reports, inbox and notifications", async ({ page }) => {
    const requests = { reports: 0, conversations: 0, notifications: 0 };
    await page.route("**/api/**", async route => {
        const path = new URL(route.request().url()).pathname;
        if (path === "/api/institution/profile") {
            return route.fulfill({ json: { success: true, profile: { user_id: 31, full_name: "WASA", email: "wasa@example.test", institution_name: "WASA" } } });
        }
        if (path === "/api/institution/reports") {
            requests.reports += 1;
            return route.fulfill({ json: { success: true, reports: [], stats: { total: 0, pending: 0, in_progress: 0, resolved: 0 } } });
        }
        if (path === "/api/messages/conversations") {
            requests.conversations += 1;
            return route.fulfill({ json: { success: true, conversations: [] } });
        }
        if (path === "/api/notifications") {
            requests.notifications += 1;
            return route.fulfill({ json: { success: true, notifications: [] } });
        }
        if (path === "/api/institution/announcements") return route.fulfill({ json: { success: true, announcements: [] } });
        return route.fulfill({ json: { success: true } });
    });

    await page.goto("/institution.html");
    await expect(page.locator("#refreshButton")).toBeEnabled();
    const before = { ...requests };
    await page.locator("#refreshButton").click();
    await expect.poll(() => requests.reports).toBeGreaterThan(before.reports);
    await expect.poll(() => requests.conversations).toBeGreaterThan(before.conversations);
    await expect.poll(() => requests.notifications).toBeGreaterThan(before.notifications);
    await expect(page.getByText("Workspace data refreshed.")).toBeVisible();
});

test("admin Bangla toggle translates labels across dashboard sections", async ({ page }) => {
    await page.route("**/api/**", async route => {
        const path = new URL(route.request().url()).pathname;
        if (path === "/api/auth/me") return route.fulfill({ json: { success: true, user: { user_id: 1, role: "admin", full_name: "Test Admin" } } });
        return route.fulfill({ json: { success: true, reports: [], stats: {}, activities: [], institutions: [], suggestions: [], groups: [], announcements: [], notifications: [], conversations: [] } });
    });
    await page.goto("/admin.html");
    await page.locator("#adminLanguageToggle").click();
    await expect(page.locator("body")).toContainText("কমিউনিটির প্রভাব");
    await expect(page.locator("body")).toContainText("ডুপ্লিকেট ড্যাশবোর্ড");
    await expect(page.locator("body")).toContainText("ঘোষণা প্রকাশ করুন");
    await expect(page.locator("body")).toContainText("প্রতিষ্ঠান তালিকা");
    await expect(page.locator("#adminLanguageToggle")).toHaveText("English");
});
