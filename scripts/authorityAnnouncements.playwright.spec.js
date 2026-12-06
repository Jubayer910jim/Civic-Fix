"use strict";

const { test, expect } = require("@playwright/test");

async function mockAuthorityApi(page, capturedPosts) {
    await page.route("**/api/**", async route => {
        const request = route.request();
        const url = new URL(request.url());
        if (url.pathname === "/api/authority/dashboard") {
            return route.fulfill({ json: { success: true, stats: {}, cases: [], feedback: [], repeated_delays: [] } });
        }
        if (url.pathname === "/api/notifications") {
            return route.fulfill({ json: { success: true, notifications: [] } });
        }
        if (url.pathname === "/api/authority/announcements" && request.method() === "GET") {
            return route.fulfill({ json: { success: true, announcements: [] } });
        }
        if (url.pathname === "/api/authority/announcements" && request.method() === "POST") {
            capturedPosts.push(request.postDataJSON());
            return route.fulfill({ status: 201, json: { success: true, message: "Announcement published." } });
        }
        return route.fulfill({ status: 404, json: { success: false, message: "Unexpected test request." } });
    });
}

test("authority announcement dropdown selects and submits one institution", async ({ page }) => {
    const capturedPosts = [];
    await mockAuthorityApi(page, capturedPosts);
    await page.goto("/authority.html");

    await expect(page.locator("#dashboardPage")).toBeVisible();
    await page.getByRole("link", { name: /Announcements/ }).click();
    await expect(page.locator("#announcementsPage")).toBeVisible();
    await expect(page.locator("#authorityInstitutionPickerWrap")).toBeHidden();

    await page.getByRole("checkbox", { name: "Institutions" }).check();
    const selector = page.getByRole("combobox", { name: "Choose institution" });
    await expect(selector).toBeVisible();
    await expect(selector.locator("option")).toHaveCount(4);
    await selector.selectOption("city-corporation");
    await page.getByLabel("Title").fill("Water service update");
    await page.getByLabel("Message").fill("Scheduled water service update for the affected area.");
    await page.getByRole("button", { name: "Publish announcement" }).click();

    await expect.poll(() => capturedPosts.length).toBe(1);
    expect(capturedPosts[0]).toMatchObject({ audiences: ["institution"], institution_key: "city-corporation" });
});

test("@a11y authority navigation and announcement controls have accessible labels on mobile", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await mockAuthorityApi(page, []);
    await page.goto("/authority.html");
    await expect(page.getByRole("navigation", { name: "Authority navigation" })).toBeAttached();
    await expect(page.getByRole("button", { name: "Open navigation" })).toBeVisible();
    await page.getByRole("button", { name: "Open navigation" }).click();
    await page.getByRole("link", { name: /Announcements/ }).click();
    await expect(page.locator("#announcementsPage")).toBeVisible();
    await expect(page.getByLabel("Title")).toBeVisible();
    await expect(page.getByLabel("Message")).toBeVisible();
    await expect(page.getByRole("button", { name: "Publish announcement" })).toBeVisible();
});
