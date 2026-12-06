"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { normalizeInstitutionName, hasInstitutionKey, selectInstitutionRecipients } = require("./institutionAnnouncementRouting");

test("normalizes institution display names for account matching", () => {
    assert.equal(normalizeInstitutionName("Palli Bidyut"), "pallibidyut");
    assert.equal(normalizeInstitutionName("City Corporation"), "citycorporation");
});

test("accepts only the three supported institution keys", () => {
    assert.equal(hasInstitutionKey("wasa"), true);
    assert.equal(hasInstitutionKey("city-corporation"), true);
    assert.equal(hasInstitutionKey("pollibiddut"), true);
    assert.equal(hasInstitutionKey("all"), false);
});

test("selects recipients for only the requested institution, including Palli Bidyut alias", () => {
    const accounts = [
        { user_id: 1, institution_name: "WASA" },
        { user_id: 2, institution_name: "City Corporation" },
        { user_id: 3, institution_name: "Palli Bidyut" }
    ];
    assert.deepEqual(selectInstitutionRecipients(accounts, "wasa").map(item => item.user_id), [1]);
    assert.deepEqual(selectInstitutionRecipients(accounts, "city-corporation").map(item => item.user_id), [2]);
    assert.deepEqual(selectInstitutionRecipients(accounts, "pollibiddut").map(item => item.user_id), [3]);
    assert.deepEqual(selectInstitutionRecipients(accounts, "unknown"), []);
});
