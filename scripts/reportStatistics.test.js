"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { initializeReportStatistics, incrementFixedOnce, incrementSubmitted } = require("./reportStatistics");

function fakeStatsConnection() {
    const resolvedIds = new Set();
    const state = { totalSubmitted: 0, totalFixed: 0, updates: [] };
    return {
        state,
        async query(sql, params = []) {
            state.updates.push({ sql, params });
            if (sql.startsWith("INSERT IGNORE INTO public_report_statistics_resolutions")) {
                const id = Number(params[0]);
                if (resolvedIds.has(id)) return [{ affectedRows: 0 }];
                resolvedIds.add(id);
                return [{ affectedRows: 1 }];
            }
            if (sql.includes("SET total_fixed = total_fixed + 1")) {
                state.totalFixed += 1;
                return [{ affectedRows: 1 }];
            }
            if (sql.includes("SET total_submitted = total_submitted + 1")) {
                state.totalSubmitted += 1;
                return [{ affectedRows: 1 }];
            }
            throw new Error(`Unexpected statistics SQL: ${sql}`);
        }
    };
}

test("a report resolution is counted only once, including concurrent requests", async () => {
    const connection = fakeStatsConnection();
    const results = await Promise.all(Array.from({ length: 12 }, () => incrementFixedOnce(connection, 42)));
    assert.equal(results.filter(Boolean).length, 1);
    assert.equal(connection.state.totalFixed, 1);
});

test("submitted totals use a database-side atomic increment", async () => {
    const connection = fakeStatsConnection();
    await Promise.all(Array.from({ length: 20 }, () => incrementSubmitted(connection)));
    assert.equal(connection.state.totalSubmitted, 20);
    assert.ok(connection.state.updates.every(({ sql }) => sql.includes("total_submitted = total_submitted + 1")));
});

test("existing report totals are seeded once from legacy report rows", async () => {
    const state = { initializedAt: null, totalSubmitted: 0, totalFixed: 0, historicalQueries: 0 };
    const connection = {
        async query(sql, params = []) {
            if (sql.startsWith("INSERT IGNORE INTO public_report_statistics ")) return [{ affectedRows: 0 }];
            if (sql.startsWith("SELECT initialized_at")) return [[{ initialized_at: state.initializedAt }]];
            if (sql.includes("COUNT(*) AS total_submitted")) {
                state.historicalQueries += 1;
                return [[{ total_submitted: 17, total_fixed: 6 }]];
            }
            if (sql.startsWith("INSERT IGNORE INTO public_report_statistics_resolutions")) return [{ affectedRows: 6 }];
            if (sql.includes("SET total_submitted = ?, total_fixed = ?")) {
                [state.totalSubmitted, state.totalFixed] = params;
                state.initializedAt = new Date();
                return [{ affectedRows: 1 }];
            }
            if (sql.includes("INSERT IGNORE INTO report_submission_idempotency")) {
                return [{ affectedRows: 0 }];
            }
            throw new Error(`Unexpected statistics SQL: ${sql}`);
        }
    };
    await initializeReportStatistics(connection);
    await initializeReportStatistics(connection);
    assert.equal(state.totalSubmitted, 17);
    assert.equal(state.totalFixed, 6);
    assert.equal(state.historicalQueries, 1);
});
