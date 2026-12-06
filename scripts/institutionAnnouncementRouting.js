"use strict";

const institutionMatchers = Object.freeze({
    wasa: name => name.includes("wasa"),
    "city-corporation": name => name.includes("citycorporation"),
    pollibiddut: name => name.includes("pollibiddut") || name.includes("pallibidyut")
});

function normalizeInstitutionName(value) {
    return String(value || "").toLowerCase().replace(/[^a-z]/g, "");
}

function hasInstitutionKey(key) {
    return Object.prototype.hasOwnProperty.call(institutionMatchers, key);
}

function selectInstitutionRecipients(accounts, key) {
    if (!hasInstitutionKey(key)) return [];
    const matches = institutionMatchers[key];
    return accounts.filter(account => matches(normalizeInstitutionName(account.institution_name)));
}

module.exports = { normalizeInstitutionName, hasInstitutionKey, selectInstitutionRecipients };
