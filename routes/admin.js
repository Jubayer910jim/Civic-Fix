"use strict";

const express = require("express");
const db = require("../config/db");
const {
    ensureReportStatisticsSchema,
    initializeReportStatistics,
    incrementFixedOnce
} = require("../scripts/reportStatistics");
const { analyzeReport, enqueueReportAnalysis } = require("../services/reportAiAnalysis");
const { ensureCitizenPointAwards, awardCitizenPointsForReport } = require("../services/citizenPointAwards");

const router = express.Router();
const priorities = ["low", "medium", "high"];
const userId = req => Number(req.session.user.user_id);
const duplicateStopWords = new Set(["the", "and", "for", "with", "from", "near", "this", "that", "there", "here", "issue", "problem", "report", "road", "area", "nearby", "এবং", "এই", "সেই", "সমস্যা", "এলাকা"]);
const analyticsStatuses = new Set(["pending", "submitted", "under_review", "forwarded", "in_progress", "resolved", "reopened", "on_hold", "rejected", "closed"]);
const analyticsRanges = new Set(["today", "7d", "30d", "90d", "year", "all", "custom"]);
let analyticsScheduleAvailabilityPromise;

function validAnalyticsDate(value) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const date = new Date(value + "T00:00:00.000Z");
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function shiftAnalyticsDate(value, days) {
    const date = new Date(value + "T00:00:00.000Z");
    date.setUTCDate(date.getUTCDate() + days);
    return date.toISOString().slice(0, 10);
}

async function resolveAnalyticsWindow(range, startInput, endInput) {
    const [[clock]] = await db.query("SELECT DATE_FORMAT(CURRENT_DATE, '%Y-%m-%d') AS today");
    const today = String(clock.today);
    let startDate = null, endDate = today;
    if (range === "today") startDate = today;
    else if (range === "7d") startDate = shiftAnalyticsDate(today, -6);
    else if (range === "30d") startDate = shiftAnalyticsDate(today, -29);
    else if (range === "90d") startDate = shiftAnalyticsDate(today, -89);
    else if (range === "year") startDate = today.slice(0, 4) + "-01-01";
    else if (range === "custom") {
        if (!validAnalyticsDate(startInput) || !validAnalyticsDate(endInput) || startInput > endInput || endInput > today) {
            const error = new Error("Choose a valid custom date range that does not end in the future.");
            error.statusCode = 400;
            throw error;
        }
        const length = Math.round((Date.parse(endInput + "T00:00:00.000Z") - Date.parse(startInput + "T00:00:00.000Z")) / 86400000) + 1;
        if (length > 3660) {
            const error = new Error("Custom date ranges cannot exceed 10 years.");
            error.statusCode = 400;
            throw error;
        }
        startDate = startInput;
        endDate = endInput;
    } else if (range !== "all") {
        const error = new Error("Choose a valid analytics date range.");
        error.statusCode = 400;
        throw error;
    }

    if (!startDate) return { range, startDate: null, endDate: null, previousStart: null, previousEnd: null, today };
    const dayCount = Math.round((Date.parse(endDate + "T00:00:00.000Z") - Date.parse(startDate + "T00:00:00.000Z")) / 86400000) + 1;
    return {
        range, startDate, endDate,
        previousStart: shiftAnalyticsDate(startDate, -dayCount),
        previousEnd: shiftAnalyticsDate(startDate, -1),
        today
    };
}

function normalizeAnalyticsFilters(query = {}) {
    const range = String(query.range || "30d").toLowerCase();
    const category = String(query.category || "").trim().slice(0, 100);
    const locationSearch = String(query.locationSearch || "").trim().slice(0, 80);
    const locationValue = String(query.location || "");
    let locationBucket = null;
    if (locationValue) {
        const coordinateParts = locationValue.split("|");
        const latitude = Number(coordinateParts[0]);
        const longitude = Number(coordinateParts[1]);
        if (coordinateParts.length !== 2 || !Number.isFinite(latitude) || !Number.isFinite(longitude) || latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
            throw Object.assign(new Error("Choose a valid approximate area."), { statusCode: 400 });
        }
        locationBucket = [Math.round(latitude * 100) / 100, Math.round(longitude * 100) / 100];
    }
    const institutionValue = String(query.institution || "");
    const status = String(query.status || "").toLowerCase();
    const priority = String(query.priority || "").toLowerCase();
    const granularity = String(query.granularity || "daily").toLowerCase();
    const search = String(query.search || "").trim().slice(0, 80);
    const sort = String(query.sort || "newest").toLowerCase();
    const pageValue = Number.parseInt(query.page, 10);
    const page = Number.isSafeInteger(pageValue) && pageValue > 0 ? Math.min(pageValue, 100000) : 1;
    const institutionId = institutionValue ? Number(institutionValue) : null;

    if (!analyticsRanges.has(range)) throw Object.assign(new Error("Choose a valid analytics date range."), { statusCode: 400 });
    if (status && !analyticsStatuses.has(status)) throw Object.assign(new Error("Choose a valid report status."), { statusCode: 400 });
    if (priority && !priorities.includes(priority)) throw Object.assign(new Error("Choose a valid report priority."), { statusCode: 400 });
    if (institutionValue && (!Number.isSafeInteger(institutionId) || institutionId < 1)) throw Object.assign(new Error("Choose a valid institution."), { statusCode: 400 });
    if (!["daily", "weekly", "monthly"].includes(granularity)) throw Object.assign(new Error("Choose a valid chart interval."), { statusCode: 400 });
    if (!["newest", "oldest", "resolution", "priority", "status"].includes(sort)) throw Object.assign(new Error("Choose a valid report table sort."), { statusCode: 400 });

    return { range, category, locationSearch, locationBucket, institutionId, status, priority, granularity, search, sort, page, startInput: query.startDate, endInput: query.endDate };
}

function analyticsReportScope(filters, window, { includeDate = true, includeSearch = true, dateColumn = "r.created_at" } = {}) {
    const clauses = [];
    const params = [];
    if (includeDate && window.startDate) {
        clauses.push(dateColumn + " >= ? AND " + dateColumn + " < DATE_ADD(?, INTERVAL 1 DAY)");
        params.push(window.startDate, window.endDate);
    }
    if (filters.category) { clauses.push("r.category = ?"); params.push(filters.category); }
    if (filters.institutionId) { clauses.push("a.institution_id = ?"); params.push(filters.institutionId); }
    if (filters.status) { clauses.push("LOWER(r.status) = ?"); params.push(filters.status); }
    if (filters.priority) { clauses.push("LOWER(a.priority) = ?"); params.push(filters.priority); }
    if (filters.locationBucket) {
        clauses.push("ROUND(r.latitude, 2) = ? AND ROUND(r.longitude, 2) = ? AND r.latitude IS NOT NULL AND r.longitude IS NOT NULL");
        params.push(...filters.locationBucket);
    }
    if (filters.locationSearch) {
        const pattern = "%" + filters.locationSearch.replace(/[\\%_]/g, "\\$&") + "%";
        clauses.push("(r.location LIKE ? OR CONCAT(ROUND(r.latitude, 2), '|', ROUND(r.longitude, 2)) LIKE ?)");
        params.push(pattern, pattern);
    }
    if (includeSearch && filters.search) {
        const pattern = "%" + filters.search.replace(/[\\%_]/g, "\\$&") + "%";
        clauses.push("(CAST(r.report_id AS CHAR) LIKE ? OR r.title LIKE ? OR r.category LIKE ?)");
        params.push(pattern, pattern, pattern);
    }
    return { sql: clauses.length ? "WHERE " + clauses.join(" AND ") : "", clauses, params };
}

function analyticsPercentChange(currentValue, previousValue) {
    const current = Number(currentValue || 0), previous = Number(previousValue || 0);
    if (!previous) return null;
    return Math.round(((current - previous) / previous) * 1000) / 10;
}

function csvCell(value) {
    let text = String(value ?? "");
    if (/^[=+@-]/.test(text)) text = "'" + text;
    return '"' + text.replace(/"/g, '""') + '"';
}

async function buildAnalyticsData(filters, window, options = {}) {
    const errors = {};
    const scope = analyticsReportScope(filters, window);
    const allRangeScope = analyticsReportScope(filters, window, { includeDate: false });
    const assignmentJoin = " FROM reports r LEFT JOIN admin_report_assignments a ON a.report_id = r.report_id ";
    if (!analyticsScheduleAvailabilityPromise) {
        analyticsScheduleAvailabilityPromise = db.query(
            "SELECT COUNT(*) AS found FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = ?",
            ["institution_report_schedules"]
        ).then(([rows]) => Number(rows[0]?.found || 0) > 0).catch(() => false);
    }
    const hasSchedules = await analyticsScheduleAvailabilityPromise;
    const safe = async (key, query, fallback) => {
        try {
            const [rows] = await query();
            return rows;
        } catch (error) {
            console.error("Admin analytics component error:", key, error.message);
            errors[key] = "This analytics component could not be loaded.";
            return fallback;
        }
    };
    const summarySql = "SELECT COUNT(*) AS total_complaints, " +
        "SUM(LOWER(r.status) IN ('pending','submitted')) AS pending_complaints, " +
        "SUM(LOWER(r.status) = 'under_review') AS under_review_complaints, " +
        "SUM(LOWER(r.status) IN ('resolved','closed')) AS resolved_complaints, " +
        "SUM(LOWER(r.status) = 'rejected') AS rejected_complaints, " +
        "SUM(LOWER(r.status) = 'in_progress') AS in_progress_complaints, " +
        "SUM(LOWER(r.status) = 'forwarded') AS forwarded_complaints, " +
        "SUM(LOWER(a.priority) = 'high' AND LOWER(r.status) NOT IN ('resolved','closed','rejected')) AS high_priority_unresolved, " +
        "COUNT(DISTINCT r.user_id) AS participating_citizens, " +
        "SUM(r.latitude IS NULL OR r.longitude IS NULL) AS reports_without_coordinates, " +
        "AVG(CASE WHEN LOWER(r.status) IN ('resolved','closed') THEN TIMESTAMPDIFF(SECOND, r.created_at, r.updated_at) END) AS avg_resolution_seconds, " +
        "MIN(CASE WHEN LOWER(r.status) IN ('resolved','closed') THEN TIMESTAMPDIFF(SECOND, r.created_at, r.updated_at) END) AS fastest_resolution_seconds, " +
        "MAX(CASE WHEN LOWER(r.status) NOT IN ('resolved','closed','rejected') THEN TIMESTAMPDIFF(SECOND, r.created_at, CURRENT_TIMESTAMP) END) AS longest_unresolved_seconds, " +
        "SUM(CASE WHEN LOWER(r.status) NOT IN ('resolved','closed','rejected') AND TIMESTAMPDIFF(HOUR, r.created_at, CURRENT_TIMESTAMP) < 24 THEN 1 ELSE 0 END) AS age_lt_24h, " +
        "SUM(CASE WHEN LOWER(r.status) NOT IN ('resolved','closed','rejected') AND TIMESTAMPDIFF(HOUR, r.created_at, CURRENT_TIMESTAMP) >= 24 AND TIMESTAMPDIFF(HOUR, r.created_at, CURRENT_TIMESTAMP) < 72 THEN 1 ELSE 0 END) AS age_1_3d, " +
        "SUM(CASE WHEN LOWER(r.status) NOT IN ('resolved','closed','rejected') AND TIMESTAMPDIFF(HOUR, r.created_at, CURRENT_TIMESTAMP) >= 72 AND TIMESTAMPDIFF(HOUR, r.created_at, CURRENT_TIMESTAMP) < 168 THEN 1 ELSE 0 END) AS age_4_7d, " +
        "SUM(CASE WHEN LOWER(r.status) NOT IN ('resolved','closed','rejected') AND TIMESTAMPDIFF(HOUR, r.created_at, CURRENT_TIMESTAMP) >= 168 AND TIMESTAMPDIFF(HOUR, r.created_at, CURRENT_TIMESTAMP) < 336 THEN 1 ELSE 0 END) AS age_8_14d, " +
        "SUM(CASE WHEN LOWER(r.status) NOT IN ('resolved','closed','rejected') AND TIMESTAMPDIFF(HOUR, r.created_at, CURRENT_TIMESTAMP) >= 336 THEN 1 ELSE 0 END) AS age_gt_14d" +
        (hasSchedules ? ", SUM(CASE WHEN LOWER(r.status) NOT IN ('resolved','closed','rejected') AND EXISTS (SELECT 1 FROM institution_report_schedules s WHERE s.report_id = r.report_id AND s.end_date < CURRENT_DATE) THEN 1 ELSE 0 END) AS overdue_complaints, " +
            "SUM(CASE WHEN LOWER(r.status) IN ('resolved','closed') AND EXISTS (SELECT 1 FROM institution_report_schedules s WHERE s.report_id = r.report_id AND DATE(r.updated_at) <= s.end_date) THEN 1 ELSE 0 END) AS resolved_within_target" : "") +
        assignmentJoin + scope.sql;
    const previousWindow = window.previousStart
        ? { ...window, startDate: window.previousStart, endDate: window.previousEnd }
        : null;
    const userRangeClause = (targetWindow, column) => targetWindow?.startDate
        ? { sql: " AND " + column + " >= ? AND " + column + " < DATE_ADD(?, INTERVAL 1 DAY)", params: [targetWindow.startDate, targetWindow.endDate] }
        : { sql: "", params: [] };
    const registrationRange = userRangeClause(window, "u.created_at");
    const previousRegistrationRange = userRangeClause(previousWindow, "u.created_at");
    const repeatSql = "SELECT COUNT(*) AS repeat_citizens FROM (SELECT r.user_id" + assignmentJoin +
        scope.sql + (scope.sql ? " AND " : " WHERE ") + "r.user_id IS NOT NULL GROUP BY r.user_id HAVING COUNT(*) > 1) repeated";
    const durationScope = analyticsReportScope(filters, window);
    const [summaryRows, previousSummaryRows, registrationRows, previousRegistrationRows, repeatRows, medianRows] = await Promise.all([
        safe("summary", () => db.query(summarySql, scope.params), []),
        previousWindow
            ? safe("comparison", () => {
                const previousScope = analyticsReportScope(filters, previousWindow);
                return db.query(summarySql.replace(scope.sql, previousScope.sql), previousScope.params);
            }, [])
            : Promise.resolve([]),
        safe("citizens", () => db.query(
            "SELECT COUNT(*) AS registered_citizens FROM users u WHERE LOWER(u.role) = 'citizen'" + registrationRange.sql,
            registrationRange.params
        ), [{ registered_citizens: 0 }]),
        previousWindow
            ? safe("citizenComparison", () => db.query(
                "SELECT COUNT(*) AS registered_citizens FROM users u WHERE LOWER(u.role) = 'citizen'" + previousRegistrationRange.sql,
                previousRegistrationRange.params
            ), [{ registered_citizens: 0 }])
            : Promise.resolve([]),
        safe("citizenEngagement", () => db.query(repeatSql, scope.params), [{ repeat_citizens: 0 }]),
        safe("resolutionMedian", () => db.query(
        "SELECT AVG(ranked.duration_seconds) AS median_resolution_seconds FROM (" +
        "SELECT duration_rows.duration_seconds, ROW_NUMBER() OVER (ORDER BY duration_rows.duration_seconds) AS row_number_value, " +
        "COUNT(*) OVER () AS row_count FROM (SELECT TIMESTAMPDIFF(SECOND, r.created_at, r.updated_at) AS duration_seconds " +
        assignmentJoin + durationScope.sql + (durationScope.sql ? " AND " : " WHERE ") + "LOWER(r.status) IN ('resolved','closed')) duration_rows) ranked " +
        "WHERE ranked.row_number_value IN (FLOOR((ranked.row_count + 1) / 2), FLOOR((ranked.row_count + 2) / 2))",
        durationScope.params
        ), [{ median_resolution_seconds: null }])
    ]);
    if (errors.summary) throw Object.assign(new Error("Unable to calculate core analytics. Check the Admin analytics database schema."), { statusCode: 500 });
    const summary = summaryRows[0] || {};
    const previousSummary = previousSummaryRows[0] || null;

    const statusesPromise = safe("statuses", () => db.query(
        "SELECT LOWER(r.status) AS status, COUNT(*) AS total" + assignmentJoin + scope.sql +
        (scope.sql ? " AND " : " WHERE ") + "r.status IS NOT NULL GROUP BY LOWER(r.status) ORDER BY total DESC",
        scope.params
    ), []);
    const categoriesPromise = safe("categories", () => db.query(
        "SELECT COALESCE(NULLIF(TRIM(r.category), ''), 'Uncategorized') AS category, COUNT(*) AS total, " +
        "SUM(LOWER(r.status) IN ('resolved','closed')) AS resolved, " +
        "SUM(LOWER(r.status) IN ('pending','submitted')) AS pending, " +
        "SUM(LOWER(r.status) = 'in_progress') AS in_progress, " +
        "SUM(LOWER(r.status) NOT IN ('resolved','closed','rejected')) AS unresolved, " +
        "ROUND(100 * SUM(LOWER(r.status) IN ('resolved','closed')) / NULLIF(COUNT(*), 0), 1) AS resolution_rate" +
        assignmentJoin + scope.sql + " GROUP BY COALESCE(NULLIF(TRIM(r.category), ''), 'Uncategorized') ORDER BY total DESC LIMIT 500",
        scope.params
    ), []);
    const previousCategoryPromise = window.previousStart ? safe("previousCategories", () => {
        const previousScope = analyticsReportScope(filters, { ...window, startDate: window.previousStart, endDate: window.previousEnd });
        return db.query(
            "SELECT COALESCE(NULLIF(TRIM(r.category), ''), 'Uncategorized') AS category, COUNT(*) AS total " +
            assignmentJoin + previousScope.sql + " GROUP BY COALESCE(NULLIF(TRIM(r.category), ''), 'Uncategorized')",
            previousScope.params
        );
    }, []) : Promise.resolve([]);
    const prioritiesPromise = safe("priorities", () => db.query(
        "SELECT LOWER(a.priority) AS priority, COUNT(*) AS total, " +
        "SUM(LOWER(r.status) NOT IN ('resolved','closed','rejected')) AS unresolved" +
        assignmentJoin + scope.sql + (scope.sql ? " AND " : " WHERE ") + "a.priority IS NOT NULL GROUP BY LOWER(a.priority) ORDER BY total DESC",
        scope.params
    ), []);
    let effectiveGranularity = filters.granularity;
    if (window.range === "all" && effectiveGranularity === "daily") effectiveGranularity = "monthly";
    if (window.startDate && effectiveGranularity === "daily") {
        const spanDays = Math.round((Date.parse(window.endDate + "T00:00:00Z") - Date.parse(window.startDate + "T00:00:00Z")) / 86400000);
        if (spanDays > 730) effectiveGranularity = "monthly";
    }
    const bucket = effectiveGranularity === "weekly"
        ? "DATE_SUB(DATE(r.created_at), INTERVAL WEEKDAY(r.created_at) DAY)"
        : effectiveGranularity === "monthly"
            ? "DATE_FORMAT(r.created_at, '%Y-%m-01')"
            : "DATE(r.created_at)";
    const resolvedBucket = effectiveGranularity === "weekly"
        ? "DATE_SUB(DATE(r.updated_at), INTERVAL WEEKDAY(r.updated_at) DAY)"
        : effectiveGranularity === "monthly"
            ? "DATE_FORMAT(r.updated_at, '%Y-%m-01')"
            : "DATE(r.updated_at)";
    const noDateScope = analyticsReportScope(filters, window, { includeDate: false });
    let submittedEventSql = noDateScope.sql;
    let submittedParams = [...noDateScope.params];
    if (window.startDate) {
        submittedEventSql += (submittedEventSql ? " AND " : " WHERE ") + "r.created_at >= ? AND r.created_at < DATE_ADD(?, INTERVAL 1 DAY)";
        submittedParams.push(window.startDate, window.endDate);
    }
    let resolvedEventSql = noDateScope.sql;
    let resolvedParams = [...noDateScope.params];
    resolvedEventSql += (resolvedEventSql ? " AND " : " WHERE ") + "LOWER(r.status) IN ('resolved','closed')";
    if (window.startDate) {
        resolvedEventSql += " AND r.updated_at >= ? AND r.updated_at < DATE_ADD(?, INTERVAL 1 DAY)";
        resolvedParams.push(window.startDate, window.endDate);
    }
    const seriesPromise = safe("complaintTrend", () => db.query(
        "SELECT event_period AS period, SUM(submitted) AS submitted, SUM(resolved) AS resolved FROM (" +
        "SELECT " + bucket + " AS event_period, 1 AS submitted, 0 AS resolved" + assignmentJoin + submittedEventSql +
        " UNION ALL SELECT " + resolvedBucket + " AS event_period, 0 AS submitted, 1 AS resolved" + assignmentJoin + resolvedEventSql +
        ") events GROUP BY event_period ORDER BY event_period ASC LIMIT 1200",
        [...submittedParams, ...resolvedParams]
    ), []);
    const registrationTrendSql = window.startDate
        ? "SELECT DATE_FORMAT(u.created_at, '%Y-%m-01') AS period, COUNT(*) AS total FROM users u WHERE LOWER(u.role) = 'citizen' AND u.created_at >= ? AND u.created_at < DATE_ADD(?, INTERVAL 1 DAY) GROUP BY period ORDER BY period LIMIT 1200"
        : "SELECT DATE_FORMAT(u.created_at, '%Y-%m-01') AS period, COUNT(*) AS total FROM users u WHERE LOWER(u.role) = 'citizen' GROUP BY period ORDER BY period LIMIT 1200";
    const citizenTrendPromise = safe("citizenTrend", () => db.query(registrationTrendSql, window.startDate ? [window.startDate, window.endDate] : []), []);
    const institutionScope = analyticsReportScope(filters, window);
    const scheduleExpr = hasSchedules
        ? ", SUM(CASE WHEN LOWER(r.status) NOT IN ('resolved','closed','rejected') AND EXISTS (SELECT 1 FROM institution_report_schedules s WHERE s.report_id = r.report_id AND s.end_date < CURRENT_DATE) THEN 1 ELSE 0 END) AS overdue"
        : ", NULL AS overdue";
    const institutionPromise = safe("institutionPerformance", () => db.query(
        "SELECT i.institution_id, i.institution_name, COALESCE(performance.total,0) AS total, " +
        "COALESCE(performance.resolved,0) AS resolved, COALESCE(performance.pending,0) AS pending, " +
        "COALESCE(performance.in_progress,0) AS in_progress, COALESCE(performance.rejected,0) AS rejected, " +
        "COALESCE(performance.forwarded,0) AS forwarded, performance.average_resolution_hours, " +
        "ROUND(100 * performance.resolved / NULLIF(performance.total,0),1) AS resolution_rate, COALESCE(performance.overdue,0) AS overdue " +
        "FROM institutions i LEFT JOIN (SELECT a.institution_id, COUNT(*) AS total, " +
        "SUM(LOWER(r.status) IN ('resolved','closed')) AS resolved, " +
        "SUM(LOWER(r.status) IN ('pending','submitted','under_review')) AS pending, " +
        "SUM(LOWER(r.status) = 'in_progress') AS in_progress, SUM(LOWER(r.status) = 'rejected') AS rejected, " +
        "SUM(LOWER(r.status) = 'forwarded') AS forwarded, " +
        "AVG(CASE WHEN LOWER(r.status) IN ('resolved','closed') THEN TIMESTAMPDIFF(SECOND,r.created_at,r.updated_at)/3600 END) AS average_resolution_hours" +
        scheduleExpr + " FROM reports r JOIN admin_report_assignments a ON a.report_id = r.report_id " +
        institutionScope.sql + " GROUP BY a.institution_id) performance ON performance.institution_id = i.institution_id " +
        "WHERE (? IS NULL OR i.institution_id = ?) ORDER BY i.institution_name LIMIT 100",
        [...institutionScope.params, filters.institutionId, filters.institutionId]
    ), []);

    const locationsPromise = safe("locations", () => db.query(
        "SELECT ROUND(r.latitude,2) AS latitude_approx, ROUND(r.longitude,2) AS longitude_approx, COUNT(*) AS total, " +
        "SUM(LOWER(r.status) IN ('resolved','closed')) AS resolved, " +
        "SUM(LOWER(r.status) IN ('pending','submitted')) AS pending, " +
        "SUM(LOWER(r.status) = 'in_progress') AS in_progress, " +
        "SUM(LOWER(r.status) NOT IN ('resolved','closed','rejected')) AS unresolved " +
        assignmentJoin + scope.sql + (scope.sql ? " AND " : " WHERE ") +
        "r.latitude IS NOT NULL AND r.longitude IS NOT NULL GROUP BY ROUND(r.latitude,2), ROUND(r.longitude,2) ORDER BY total DESC",
        scope.params
    ), []);
    const mapReportsPromise = safe("mapReports", () => db.query(
        "SELECT r.report_id, CONCAT('CF-',r.report_id) AS tracking_code, r.title, r.category, r.location, " +
        "r.latitude, r.longitude, r.status, r.created_at " +
        assignmentJoin + scope.sql + (scope.sql ? " AND " : " WHERE ") +
        "r.latitude IS NOT NULL AND r.longitude IS NOT NULL " +
        "AND r.latitude BETWEEN -90 AND 90 AND r.longitude BETWEEN -180 AND 180 " +
        "ORDER BY r.created_at DESC, r.report_id DESC LIMIT 1000",
        scope.params
    ), []);
    const reviewScope = analyticsReportScope(filters, window);
    const latestAiPromise = safe("reviewPatterns", () => db.query(
        "SELECT COUNT(DISTINCT CASE WHEN ai.is_suspicious = 1 THEN r.report_id END) AS suspicious_flagged, " +
        "COUNT(DISTINCT CASE WHEN ai.is_possible_duplicate = 1 THEN r.report_id END) AS duplicate_pending " +
        "FROM reports r LEFT JOIN admin_report_assignments a ON a.report_id = r.report_id " +
        "LEFT JOIN admin_ai_suggestions ai ON ai.suggestion_id = (SELECT MAX(latest.suggestion_id) FROM admin_ai_suggestions latest WHERE latest.report_id = r.report_id) " +
        reviewScope.sql,
        reviewScope.params
    ), [{ suspicious_flagged: 0, duplicate_pending: 0 }]);
    const confirmedDuplicatesPromise = safe("confirmedDuplicates", () => db.query(
        "SELECT COUNT(*) AS total FROM admin_report_duplicates d JOIN reports r ON r.report_id = d.report_id " +
        "LEFT JOIN admin_report_assignments a ON a.report_id = r.report_id " + reviewScope.sql,
        reviewScope.params
    ), [{ total: 0 }]);
    const dismissedDuplicatesPromise = safe("dismissedDuplicates", () => db.query(
        "SELECT COUNT(*) AS total FROM admin_report_actions act JOIN reports r ON r.report_id = act.report_id " +
        "LEFT JOIN admin_report_assignments a ON a.report_id = r.report_id " +
        (reviewScope.sql ? reviewScope.sql + " AND " : "WHERE ") + "act.action_type = 'dismiss_duplicate'",
        reviewScope.params
    ), [{ total: 0 }]);
    const [statuses, categories, previousCategoryRows, prioritiesByCount, seriesRows, citizenTrendRows,
        institutionRows, locationRows, mapReportRows, latestAiRows, confirmedDuplicateRows, dismissedDuplicateRows] = await Promise.all([
        statusesPromise, categoriesPromise, previousCategoryPromise, prioritiesPromise, seriesPromise, citizenTrendPromise,
        institutionPromise, locationsPromise, mapReportsPromise, latestAiPromise, confirmedDuplicatesPromise, dismissedDuplicatesPromise
    ]);
    const topLocationConditions = locationRows.slice(0, 10).map(() => "(ROUND(r.latitude,2) = ? AND ROUND(r.longitude,2) = ?)").join(" OR ");
    const topLocationParams = locationRows.slice(0, 10).flatMap(row => [Number(row.latitude_approx), Number(row.longitude_approx)]);
    const locationCategoryPromise = topLocationConditions ? safe("locationCategories", () => db.query(
        "SELECT ROUND(r.latitude,2) AS latitude_approx, ROUND(r.longitude,2) AS longitude_approx, " +
        "COALESCE(NULLIF(TRIM(r.category), ''), 'Uncategorized') AS category, COUNT(*) AS total " +
        assignmentJoin + scope.sql + (scope.sql ? " AND " : " WHERE ") +
        "r.latitude IS NOT NULL AND r.longitude IS NOT NULL AND (" + topLocationConditions + ") " +
        "GROUP BY ROUND(r.latitude,2), ROUND(r.longitude,2), COALESCE(NULLIF(TRIM(r.category), ''), 'Uncategorized') ORDER BY total DESC",
        [...scope.params, ...topLocationParams]
    ), []) : Promise.resolve([]);
    const previousLocationPromise = window.previousStart ? safe("previousLocations", () => {
        const previousScope = analyticsReportScope(filters, { ...window, startDate: window.previousStart, endDate: window.previousEnd });
        return db.query(
            "SELECT ROUND(r.latitude,2) AS latitude_approx, ROUND(r.longitude,2) AS longitude_approx, COUNT(*) AS total " +
            assignmentJoin + previousScope.sql + (previousScope.sql ? " AND " : " WHERE ") +
            "r.latitude IS NOT NULL AND r.longitude IS NOT NULL GROUP BY ROUND(r.latitude,2), ROUND(r.longitude,2) HAVING COUNT(*) >= 2",
            previousScope.params
        );
    }, []) : Promise.resolve([]);

    const activeInstitutionsPromise = safe("activeInstitutions", () => db.query(
        "SELECT COUNT(DISTINCT i.institution_id) AS total FROM institutions i " +
        "JOIN institution_user_accounts ua ON ua.institution_id = i.institution_id " +
        "JOIN users u ON u.user_id = ua.user_id AND u.account_status = 'active' AND LOWER(u.role) = 'institution' " +
        (filters.institutionId ? "WHERE i.institution_id = ?" : ""),
        filters.institutionId ? [filters.institutionId] : []
    ), [{ total: 0 }]);
    const reportOrder = {
        newest: "r.created_at DESC, r.report_id DESC",
        oldest: "r.created_at ASC, r.report_id ASC",
        resolution: "CASE WHEN LOWER(r.status) IN ('resolved','closed') THEN TIMESTAMPDIFF(SECOND,r.created_at,r.updated_at) ELSE NULL END DESC, r.created_at DESC",
        priority: "FIELD(LOWER(a.priority),'high','medium','low'), r.created_at DESC",
        status: "LOWER(r.status) ASC, r.created_at DESC"
    }[filters.sort];
    const reportsPromise = safe("complaintTable", () => db.query(
        "SELECT r.report_id, CONCAT('CF-',r.report_id) AS tracking_code, r.title, r.category, r.status, " +
        "r.created_at, r.updated_at, a.priority, i.institution_name, " +
        "CASE WHEN LOWER(r.status) IN ('resolved','closed') THEN ROUND(TIMESTAMPDIFF(SECOND,r.created_at,r.updated_at)/3600,1) ELSE NULL END AS resolution_hours " +
        "FROM reports r LEFT JOIN admin_report_assignments a ON a.report_id=r.report_id " +
        "LEFT JOIN institutions i ON i.institution_id=a.institution_id " + scope.sql +
        " ORDER BY " + reportOrder + " LIMIT ? OFFSET ?",
        [...scope.params, options.pageSize || 25, (filters.page - 1) * (options.pageSize || 25)]
    ), []);
    const categoryOptionsPromise = safe("categoryOptions", () => db.query(
        "SELECT DISTINCT TRIM(category) AS category FROM reports WHERE category IS NOT NULL AND TRIM(category) <> '' ORDER BY category LIMIT 200"
    ), []);
    const institutionOptionsPromise = safe("institutionOptions", () => db.query(
        "SELECT institution_id, institution_name FROM institutions ORDER BY institution_name"
    ), []);
    const [locationCategoryRows, previousLocationRows, activeInstitutionRows, reports, categoryOptionRows, institutionOptionRows] = await Promise.all([
        locationCategoryPromise, previousLocationPromise, activeInstitutionsPromise,
        reportsPromise, categoryOptionsPromise, institutionOptionsPromise
    ]);


    const reportTotal = Number(summary.total_complaints || 0);
    const resolvedTotal = Number(summary.resolved_complaints || 0);
    const registeredCitizens = Number(registrationRows[0]?.registered_citizens || 0);
    const activeCitizens = Number(summary.participating_citizens || 0);
    const repeatCitizens = Number(repeatRows[0]?.repeat_citizens || 0);
    const activeInstitutionCount = Number(activeInstitutionRows[0]?.total || 0);
    const total = value => Number(value || 0);
    const metrics = {
        total_registered_citizens: registeredCitizens,
        total_complaints: reportTotal,
        resolved_complaints: total(summary.resolved_complaints),
        pending_complaints: total(summary.pending_complaints),
        under_review_complaints: total(summary.under_review_complaints),
        rejected_complaints: total(summary.rejected_complaints),
        in_progress_complaints: total(summary.in_progress_complaints),
        forwarded_complaints: total(summary.forwarded_complaints),
        resolution_rate: reportTotal ? Math.round(resolvedTotal / reportTotal * 1000) / 10 : 0,
        average_resolution_hours: summary.avg_resolution_seconds == null ? null : Math.round(Number(summary.avg_resolution_seconds) / 3600 * 10) / 10,
        median_resolution_hours: medianRows[0]?.median_resolution_seconds == null ? null : Math.round(Number(medianRows[0].median_resolution_seconds) / 3600 * 10) / 10,
        fastest_resolution_hours: summary.fastest_resolution_seconds == null ? null : Math.round(Number(summary.fastest_resolution_seconds) / 3600 * 10) / 10,
        longest_unresolved_days: summary.longest_unresolved_seconds == null ? null : Math.round(Number(summary.longest_unresolved_seconds) / 86400 * 10) / 10,
        participating_citizens: activeCitizens,
        repeat_citizens: repeatCitizens,
        average_complaints_per_active_citizen: activeCitizens ? Math.round(reportTotal / activeCitizens * 100) / 100 : 0,
        active_institutions: activeInstitutionCount,
        reports_without_coordinates: total(summary.reports_without_coordinates),
        high_priority_unresolved: total(summary.high_priority_unresolved),
        overdue_complaints: hasSchedules ? total(summary.overdue_complaints) : null,
        resolved_within_target: hasSchedules ? total(summary.resolved_within_target) : null
    };
    const previousMetrics = previousSummary ? {
        total_registered_citizens: Number(previousRegistrationRows[0]?.registered_citizens || 0),
        total_complaints: total(previousSummary.total_complaints),
        resolved_complaints: total(previousSummary.resolved_complaints),
        pending_complaints: total(previousSummary.pending_complaints),
        resolution_rate: Number(previousSummary.total_complaints) ? Math.round(Number(previousSummary.resolved_complaints) / Number(previousSummary.total_complaints) * 1000) / 10 : 0,
        average_resolution_hours: previousSummary.avg_resolution_seconds == null ? null : Math.round(Number(previousSummary.avg_resolution_seconds) / 3600 * 10) / 10
    } : null;
    const comparisons = {};
    if (previousMetrics) for (const key of Object.keys(previousMetrics)) {
        comparisons[key] = analyticsPercentChange(metrics[key], previousMetrics[key]);
    }

    const pageSize = options.pageSize || 25;
    const previousCategoryCounts = new Map(previousCategoryRows.map(row => [String(row.category), Number(row.total || 0)]));
    const locationCategoryTotals = new Map();
    for (const row of locationCategoryRows) {
        const key = `${Number(row.latitude_approx).toFixed(2)}|${Number(row.longitude_approx).toFixed(2)}`;
        if (!locationCategoryTotals.has(key)) locationCategoryTotals.set(key, []);
        locationCategoryTotals.get(key).push({ category: row.category, total: Number(row.total || 0) });
    }
    const previousLocationCounts = new Map(previousLocationRows.map(row => [
        `${Number(row.latitude_approx).toFixed(2)}|${Number(row.longitude_approx).toFixed(2)}`,
        Number(row.total || 0)
    ]));
    const locationInsights = locationRows.map(row => {
        const latitude = Number(row.latitude_approx), longitude = Number(row.longitude_approx);
        const key = `${latitude.toFixed(2)}|${longitude.toFixed(2)}`;
        const previous = previousLocationCounts.get(key) || 0;
        const common = locationCategoryTotals.get(key)?.[0] || null;
        const count = total(row.total);
        return {
            key, latitude, longitude, label: `Approx. area ${latitude.toFixed(2)}, ${longitude.toFixed(2)}`,
            total: count, percentage: reportTotal ? Math.round(count / reportTotal * 1000) / 10 : 0,
            resolved: total(row.resolved), pending: total(row.pending), in_progress: total(row.in_progress),
            unresolved: total(row.unresolved),
            resolution_rate: count ? Math.round(total(row.resolved) / count * 1000) / 10 : 0,
            common_category: common?.category || "Uncategorized", common_category_total: common?.total || 0,
            previous_total: previous, trend_percent: previous ? analyticsPercentChange(count, previous) : null,
            new_in_period: Boolean(window.previousStart && count > 0 && previous === 0),
            has_comparison: Boolean(window.previousStart)
        };
    });
    const categoryInsights = categories.map(row => {
        const current = total(row.total), previous = previousCategoryCounts.get(String(row.category)) || 0;
        return {
            category: row.category, total: current,
            percentage: reportTotal ? Math.round(current / reportTotal * 1000) / 10 : 0,
            resolved: total(row.resolved), pending: total(row.pending), in_progress: total(row.in_progress),
            unresolved: total(row.unresolved), resolution_rate: Number(row.resolution_rate || 0),
            previous_total: previous, trend_percent: previous ? analyticsPercentChange(current, previous) : null,
            new_in_period: Boolean(window.previousStart && current > 0 && previous === 0),
            has_comparison: Boolean(window.previousStart)
        };
    });
    return {
        success: true,
        range: { key: window.range, start_date: window.startDate, end_date: window.endDate, previous_start_date: window.previousStart, previous_end_date: window.previousEnd },
        metrics, previous_metrics: previousMetrics, comparisons,
        statuses: statuses.map(row => ({ status: row.status, total: total(row.total) })),
        categories: categoryInsights,
        priorities: prioritiesByCount.map(row => ({ priority: row.priority, total: total(row.total), unresolved: total(row.unresolved) })),
        series: seriesRows.map(row => ({ period: String(row.period).slice(0, 10), submitted: total(row.submitted), resolved: total(row.resolved) })),
        series_granularity: effectiveGranularity,
        citizen_registration_series: citizenTrendRows.map(row => ({ period: String(row.period).slice(0, 10), total: total(row.total) })),
        institutions: institutionRows.map(row => ({
            institution_id: Number(row.institution_id), institution_name: row.institution_name,
            total: total(row.total), resolved: total(row.resolved), pending: total(row.pending),
            in_progress: total(row.in_progress), rejected: total(row.rejected), forwarded: total(row.forwarded),
            resolution_rate: Number(row.resolution_rate || 0),
            average_resolution_hours: row.average_resolution_hours == null ? null : Math.round(Number(row.average_resolution_hours) * 10) / 10,
            overdue: hasSchedules ? total(row.overdue) : null
        })),
        locations: locationInsights,
        map_locations: locationInsights.slice(0, 250),
        map_reports: mapReportRows.map(row => ({
            report_id: Number(row.report_id), tracking_code: row.tracking_code,
            title: row.title || "Untitled report", category: row.category || "Other",
            location: row.location || "Location not provided",
            latitude: Number(row.latitude), longitude: Number(row.longitude),
            status: row.status || "unknown", created_at: row.created_at
        })),
        location_categories: locationCategoryRows.map(row => ({
            location_key: `${Number(row.latitude_approx).toFixed(2)}|${Number(row.longitude_approx).toFixed(2)}`,
            category: row.category, total: total(row.total)
        })),
        aging: [
            { key: "lt_24h", total: total(summary.age_lt_24h) },
            { key: "1_3d", total: total(summary.age_1_3d) },
            { key: "4_7d", total: total(summary.age_4_7d) },
            { key: "8_14d", total: total(summary.age_8_14d) },
            { key: "gt_14d", total: total(summary.age_gt_14d) }
        ],
        integrity: {
            suspicious_flagged_unconfirmed: total(latestAiRows[0]?.suspicious_flagged),
            duplicate_suggestions_pending: total(latestAiRows[0]?.duplicate_pending),
            duplicate_links_confirmed: total(confirmedDuplicateRows[0]?.total),
            duplicate_suggestions_dismissed: total(dismissedDuplicateRows[0]?.total),
            suspicious_decisions_tracked: false
        },
        reports: reports.map(row => ({
            ...row, report_id: Number(row.report_id), priority: row.priority || null,
            resolution_hours: row.resolution_hours == null ? null : Number(row.resolution_hours)
        })),
        pagination: { page: filters.page, page_size: pageSize, total: reportTotal, pages: Math.max(1, Math.ceil(reportTotal / pageSize)) },
        options: { categories: categoryOptionRows.map(row => row.category),
            institutions: institutionOptionRows.map(row => ({ institution_id: Number(row.institution_id), institution_name: row.institution_name })),
            locations: locationInsights.slice(0, 100).map(item => ({ key: item.key, label: item.label, total: item.total })) },
        has_schedules: hasSchedules,
        updated_at: new Date().toISOString(),
        component_errors: errors
    };
}

function reportTokens(value) {
    return new Set(String(value || "").toLowerCase().normalize("NFKC")
        .split(/[^\p{L}\p{N}]+/u).filter(token => token.length > 1 && !duplicateStopWords.has(token)));
}

function tokenSimilarity(left, right) {
    const a = reportTokens(left), b = reportTokens(right);
    if (!a.size || !b.size) return 0;
    let common = 0;
    for (const token of a) if (b.has(token)) common++;
    return (0.65 * common / (a.size + b.size - common)) + (0.35 * common / Math.min(a.size, b.size));
}

function normalizedLocation(value) {
    return String(value || "").toLowerCase().normalize("NFKC").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

function distanceKm(a, b) {
    const values = [a.latitude, a.longitude, b.latitude, b.longitude].map(Number);
    if (values.some(value => !Number.isFinite(value)) || [a.latitude, a.longitude, b.latitude, b.longitude].some(value => value === null || value === undefined || value === "")) return null;
    const [lat1, lon1, lat2, lon2] = values.map(value => value * Math.PI / 180);
    const dLat = lat2 - lat1, dLon = lon2 - lon1;
    const haversine = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
    return 6371 * 2 * Math.atan2(Math.sqrt(haversine), Math.sqrt(1 - haversine));
}

function rankDuplicateCandidates(report, candidates) {
    return candidates.map(candidate => {
        const titleSimilarity = tokenSimilarity(report.title, candidate.title);
        const descriptionSimilarity = tokenSimilarity(report.description, candidate.description);
        const categoryMatch = normalizedLocation(report.category) && normalizedLocation(report.category) === normalizedLocation(candidate.category);
        const distance = distanceKm(report, candidate);
        const sameLocation = normalizedLocation(report.location) && normalizedLocation(report.location) === normalizedLocation(candidate.location);
        const sameArea = Boolean(sameLocation || (distance !== null && distance <= 0.5));
        const currentTime = new Date(report.created_at).getTime();
        const candidateTime = new Date(candidate.created_at).getTime();
        const daysApart = Number.isFinite(currentTime) && Number.isFinite(candidateTime)
            ? Math.round(Math.abs(currentTime - candidateTime) / 86400000) : null;
        const recentSameArea = sameArea && daysApart !== null && daysApart <= 60;
        const score = (titleSimilarity * 0.34) + (descriptionSimilarity * 0.46) + (categoryMatch ? 0.08 : 0) + (sameArea ? 0.08 : 0) + (recentSameArea ? 0.08 : 0);
        return {
            reportId: Number(candidate.report_id), title: String(candidate.title || "").slice(0, 240),
            category: String(candidate.category || "").slice(0, 100), description: String(candidate.description || "").slice(0, 1600),
            sameArea, daysApart, retrievalSimilarity: Math.round(Math.min(1, score) * 100)
        };
    }).filter(candidate => candidate.retrievalSimilarity >= 12)
        .sort((a, b) => b.retrievalSimilarity - a.retrievalSimilarity)
        .slice(0, 20);
}

async function getReport(id) {
        const [rows] = await db.query(
        `SELECT r.report_id, CONCAT('CF-', r.report_id) AS tracking_code, r.title, r.description, r.category,
                r.location, r.latitude, r.longitude, r.status, r.created_at,
                r.user_id, u.full_name AS citizen_name, u.username AS citizen_username,
                a.institution_id, a.priority, i.institution_name,
                r.category AS category_name, r.location AS location_address,
                ai.suggested_priority, ai.confidence_score,
                ai.is_suspicious, ai.is_possible_duplicate, ai.possible_duplicate_report_id,
                ai.suspicion_score, ai.suspicion_category, ai.description_quality_score,
                ai.is_meaningful, ai.is_relevant, ai.missing_information, ai.recommendation,
                ai.image_analysis_summary, ai.image_overall_relevance_score, ai.image_match_score, ai.image_issue_visible,
                ai.explanation AS ai_explanation,
                ai_institution.institution_name AS ai_suggested_institution_name,
                resolution_note.resolution_note,
                resolution_institution.institution_name AS resolution_institution_name,
                IF(ai.suggestion_id IS NULL, 'not_analyzed', 'complete') AS ai_analysis_status
         FROM reports r
         LEFT JOIN users u ON u.user_id = r.user_id
         LEFT JOIN admin_report_assignments a ON a.report_id = r.report_id
         LEFT JOIN institutions i ON i.institution_id = a.institution_id
         LEFT JOIN admin_ai_suggestions ai ON ai.suggestion_id = (
             SELECT MAX(suggestion_id) FROM admin_ai_suggestions WHERE report_id = r.report_id
         )
         LEFT JOIN institutions ai_institution ON ai_institution.institution_id = ai.suggested_institution_id
         LEFT JOIN institution_report_resolution_notes resolution_note ON resolution_note.report_id = r.report_id
         LEFT JOIN institutions resolution_institution ON resolution_institution.institution_id = resolution_note.institution_id
         WHERE r.report_id = ? LIMIT 1`, [id]
    );
    return rows[0] || null;
}

router.get("/reports", async (req, res) => {
    try {
        const [reports] = await db.query(
            `SELECT r.report_id, CONCAT('CF-', r.report_id) AS tracking_code, r.title, r.description, r.category,
                    r.location, r.latitude, r.longitude, r.status, r.created_at,
                    DATE_ADD(r.created_at, INTERVAL 5 DAY) AS admin_forward_deadline,
                    CASE WHEN a.report_id IS NULL AND LOWER(r.status) IN ('submitted','under_review','pending')
                              AND TIMESTAMPDIFF(HOUR, r.created_at, CURRENT_TIMESTAMP) >= 120
                         THEN 1 ELSE 0 END AS admin_forward_sla_breached,
                    a.report_id AS assignment_id,
                    r.user_id, u.full_name AS citizen_name, u.username AS citizen_username,
                    a.institution_id, a.priority, i.institution_name,
                    r.category AS category_name, r.location AS location_address,
                    ai.suggested_priority, ai.confidence_score,
                    ai.is_suspicious, ai.is_possible_duplicate, ai.possible_duplicate_report_id,
                    ai.suspicion_score, ai.suspicion_category, ai.description_quality_score,
                    ai.is_meaningful, ai.is_relevant, ai.missing_information, ai.recommendation,
                    ai.image_analysis_summary, ai.image_overall_relevance_score, ai.image_match_score, ai.image_issue_visible,
                    ai.explanation AS ai_explanation,
                    ai_institution.institution_name AS ai_suggested_institution_name,
                    resolution_note.resolution_note,
                    resolution_institution.institution_name AS resolution_institution_name,
                    IF(ai.suggestion_id IS NULL, 'not_analyzed', 'complete') AS ai_analysis_status
             FROM reports r LEFT JOIN users u ON u.user_id = r.user_id
             LEFT JOIN admin_report_assignments a ON a.report_id = r.report_id
             LEFT JOIN institutions i ON i.institution_id = a.institution_id
             LEFT JOIN admin_ai_suggestions ai ON ai.suggestion_id = (
                 SELECT MAX(suggestion_id) FROM admin_ai_suggestions WHERE report_id = r.report_id
             ) LEFT JOIN institutions ai_institution ON ai_institution.institution_id = ai.suggested_institution_id
             LEFT JOIN institution_report_resolution_notes resolution_note ON resolution_note.report_id = r.report_id
             LEFT JOIN institutions resolution_institution ON resolution_institution.institution_id = resolution_note.institution_id
             ORDER BY r.created_at DESC, r.report_id DESC LIMIT 500`
        );
        if (reports.length) {
            const ids = reports.map(report => report.report_id);
            const [images] = await db.query(
                `SELECT report_id, image_path AS image_url FROM report_images
                 WHERE report_id IN (${ids.map(() => "?").join(",")}) ORDER BY report_id, image_order`, ids
            );
            const grouped = new Map();
            for (const image of images) grouped.set(Number(image.report_id), [...(grouped.get(Number(image.report_id)) || []), image]);
            for (const report of reports) report.images = grouped.get(Number(report.report_id)) || [];
        }
        res.json({ success: true, reports, count: reports.length });
    } catch (error) {
        console.error("Admin reports error:", error.message);
        res.status(500).json({ success: false, message: "Unable to load reports. Apply the admin portal migration and verify the database schema." });
    }
});

router.get("/reports/:reportId", async (req, res) => {
    const reportId = Number.parseInt(req.params.reportId, 10);
    if (!Number.isSafeInteger(reportId) || reportId < 1) return res.status(400).json({ success: false, message: "Invalid report ID." });
    try {
        const report = await getReport(reportId);
        if (!report) return res.status(404).json({ success: false, message: "Report not found." });
        const [images] = await db.query("SELECT report_id, image_path AS image_url FROM report_images WHERE report_id = ? ORDER BY image_order", [reportId]);
        report.images = images;
        return res.json({ success: true, report });
    } catch (error) {
        console.error("Admin report detail error:", error.message);
        return res.status(500).json({ success: false, message: "Unable to load report details." });
    }
});

router.get("/stats", async (_req, res) => {
    let connection;
    try {
        await ensureReportStatisticsSchema(db);
        connection = await db.getConnection();
        await connection.beginTransaction();
        await initializeReportStatistics(connection);
        const [[live]] = await connection.query(
            `SELECT COUNT(*) AS total_reports,
                    SUM(status IN ('pending','submitted','under_review')) AS pending_reports,
                    SUM(status IN ('forwarded','in_progress')) AS forwarded_reports,
                    (SELECT COUNT(DISTINCT report_id) FROM admin_ai_suggestions
                     WHERE is_suspicious = 1 OR is_possible_duplicate = 1) AS flagged_reports
             FROM reports`
        );
        await connection.commit();
        // Admin totals represent reports that currently exist. Citizen totals
        // remain historical through report_submission_idempotency.
        const stats = { ...live, total_reports: Number(live?.total_reports || 0) };
        res.json({ success: true, stats });
    } catch (error) {
        if (connection) await connection.rollback().catch(() => {});
        console.error("Admin stats error:", error.message);
        res.status(500).json({ success: false, message: "Unable to load dashboard statistics." });
    } finally {
        if (connection) connection.release();
    }
});

router.patch("/institutions/:institutionId/logo", async (req, res) => {
    const institutionId = Number(req.params.institutionId);
    const rawLogoUrl = String(req.body?.logo_url || "").trim();
    if (!Number.isSafeInteger(institutionId) || institutionId < 1) {
        return res.status(400).json({ success: false, message: "Invalid institution." });
    }
    if (rawLogoUrl && rawLogoUrl.length > 500) {
        return res.status(400).json({ success: false, message: "Logo URL is too long." });
    }
    if (rawLogoUrl) {
        try {
            const parsed = new URL(rawLogoUrl);
            if (parsed.protocol !== "https:") throw new Error("HTTPS required");
        } catch {
            return res.status(400).json({ success: false, message: "Enter a valid HTTPS logo URL." });
        }
    }
    try {
        const [result] = await db.query(
            "UPDATE institutions SET logo_url = ? WHERE institution_id = ?",
            [rawLogoUrl || null, institutionId]
        );
        if (!result.affectedRows) return res.status(404).json({ success: false, message: "Institution not found." });
        return res.json({ success: true, institution_id: institutionId, logo_url: rawLogoUrl || null });
    } catch (error) {
        console.error("Update institution logo error:", error.message);
        return res.status(500).json({ success: false, message: "Unable to update institution logo. Apply the sender identity migration first." });
    }
});

router.get("/institutions", async (_req, res) => {
    try {
        const [institutions] = await db.query(
            `SELECT i.institution_id, i.institution_name, i.logo_url, ua.user_id AS account_user_id,
                    u.full_name AS account_name, u.username AS account_username,
                    COALESCE(report_counts.reports_forwarded, 0) AS reports_forwarded,
                    COALESCE(report_counts.reports_completed, 0) AS reports_completed
             FROM institutions i
             LEFT JOIN institution_user_accounts ua ON ua.institution_id = i.institution_id
             LEFT JOIN users u ON u.user_id = ua.user_id
             LEFT JOIN (
                 SELECT a.institution_id,
                        SUM(CASE WHEN LOWER(r.status) <> 'rejected' THEN 1 ELSE 0 END) AS reports_forwarded,
                        SUM(CASE WHEN LOWER(r.status) IN ('resolved', 'closed') THEN 1 ELSE 0 END) AS reports_completed
                 FROM admin_report_assignments a JOIN reports r ON r.report_id = a.report_id
                 GROUP BY a.institution_id
             ) report_counts ON report_counts.institution_id = i.institution_id
             ORDER BY i.institution_name`
        );
        const [assignedReports] = await db.query(
            `SELECT a.institution_id, r.report_id, CONCAT('CF-', r.report_id) AS tracking_code,
                    r.title, r.status, a.priority, r.created_at
             FROM admin_report_assignments a
             JOIN reports r ON r.report_id = a.report_id
             ORDER BY a.institution_id, r.created_at DESC, r.report_id DESC`
        );
        const institutionById = new Map(institutions.map(institution => {
            institution.forwarded_reports = [];
            institution.completed_reports = [];
            return [Number(institution.institution_id), institution];
        }));
        for (const report of assignedReports) {
            const institution = institutionById.get(Number(report.institution_id));
            if (!institution) continue;
            const status = String(report.status || "").toLowerCase();
            if (["resolved", "closed"].includes(status)) {
                institution.completed_reports.push(report);
            } else if (["forwarded", "in_progress"].includes(status)) {
                // Keep institution-assigned reports in the forwarded list while work is underway.
                institution.forwarded_reports.push(report);
            } else if (status !== "rejected") {
                institution.forwarded_reports.push(report);
            }
        }
        res.json({ success: true, institutions });
    } catch (error) {
        console.error("Admin institutions error:", error.message);
        res.status(500).json({ success: false, message: "Unable to load institutions." });
    }
});

router.get("/analytics", async (req, res) => {
    try {
        const filters = normalizeAnalyticsFilters(req.query);
        const window = await resolveAnalyticsWindow(filters.range, filters.startInput, filters.endInput);
        const data = await buildAnalyticsData(filters, window);
        return res.json(data);
    } catch (error) {
        console.error("Admin analytics endpoint error:", error.message);
        return res.status(error.statusCode || 500).json({ success: false, message: error.message || "Unable to load analytics." });
    }
});

router.get("/analytics/export", async (req, res) => {
    try {
        const filters = normalizeAnalyticsFilters(req.query);
        const window = await resolveAnalyticsWindow(filters.range, filters.startInput, filters.endInput);
        const type = String(req.query.type || "complaints").toLowerCase();
        if (!["complaints", "institutions", "categories", "statuses", "issues", "locations", "matrix", "hotspots"].includes(type)) {
            return res.status(400).json({ success: false, message: "Choose a supported CSV report type." });
        }
        const scope = analyticsReportScope(filters, window);
        let headers = [];
        let rows = [];
        if (type === "complaints") {
            headers = ["Report ID", "Issue", "Category", "Institution", "Submitted", "Status", "Priority", "Resolution hours"];
            const order = filters.sort === "oldest" ? "r.created_at ASC, r.report_id ASC" : "r.created_at DESC, r.report_id DESC";
            const [records] = await db.query(
                "SELECT CONCAT('CF-',r.report_id) AS report_id, r.title, r.category, i.institution_name, r.created_at, r.status, a.priority, " +
                "CASE WHEN LOWER(r.status) IN ('resolved','closed') THEN ROUND(TIMESTAMPDIFF(SECOND,r.created_at,r.updated_at)/3600,1) ELSE NULL END AS resolution_hours " +
                "FROM reports r LEFT JOIN admin_report_assignments a ON a.report_id=r.report_id " +
                "LEFT JOIN institutions i ON i.institution_id=a.institution_id " + scope.sql +
                " ORDER BY " + order + " LIMIT 20000", scope.params
            );
            rows = records.map(row => [row.report_id, row.title, row.category, row.institution_name, row.created_at, row.status, row.priority, row.resolution_hours]);
        } else if (type === "institutions") {
            const data = await buildAnalyticsData(filters, window, { pageSize: 1 });
            headers = ["Institution", "Assigned", "Resolved", "Pending", "In progress", "Rejected", "Resolution rate percent", "Average resolution hours", "Overdue"];
            rows = data.institutions.map(row => [row.institution_name, row.total, row.resolved, row.pending, row.in_progress, row.rejected, row.resolution_rate, row.average_resolution_hours, row.overdue]);
        } else if (type === "categories") {
            headers = ["Category", "Complaints", "Resolved", "Unresolved", "Resolution rate percent"];
            const [records] = await db.query(
                "SELECT COALESCE(NULLIF(TRIM(r.category),''),'Uncategorized') AS category, COUNT(*) AS total, " +
                "SUM(LOWER(r.status) IN ('resolved','closed')) AS resolved, " +
                "SUM(LOWER(r.status) NOT IN ('resolved','closed','rejected')) AS unresolved, " +
                "ROUND(100*SUM(LOWER(r.status) IN ('resolved','closed'))/NULLIF(COUNT(*),0),1) AS resolution_rate " +
                "FROM reports r LEFT JOIN admin_report_assignments a ON a.report_id=r.report_id " +
                scope.sql + " GROUP BY COALESCE(NULLIF(TRIM(r.category),''),'Uncategorized') ORDER BY total DESC LIMIT 500",
                scope.params
            );
            rows = records.map(row => [row.category, row.total, row.resolved, row.unresolved, row.resolution_rate]);
        } else if (["issues", "locations", "matrix", "hotspots"].includes(type)) {
            const data = await buildAnalyticsData(filters, window, { pageSize: 1 });
            if (type === "issues") {
                headers = ["Category", "Complaints", "Percent of filtered complaints", "Resolved", "Pending", "In progress", "Previous period", "Change percent"];
                rows = data.categories.map(row => [row.category, row.total, row.percentage, row.resolved, row.pending, row.in_progress, row.previous_total, row.trend_percent ?? (row.new_in_period ? "New" : "Unavailable")]);
            } else if (type === "locations" || type === "hotspots") {
                headers = ["Approximate area", "Complaints", "Most common issue", "Resolved", "Pending", "In progress", "Unresolved", "Resolution rate percent", "Previous period", "Change percent"];
                rows = data.locations.map(row => [row.label, row.total, row.common_category, row.resolved, row.pending, row.in_progress, row.unresolved, row.resolution_rate, row.previous_total, row.trend_percent ?? (row.new_in_period ? "New" : "Unavailable")]);
            } else {
                headers = ["Issue category", "Approximate area", "Complaints"];
                const names = new Map(data.locations.map(location => [location.key, location.label]));
                rows = data.location_categories.map(row => [row.category, names.get(row.location_key) || row.location_key, row.total]);
            }
        } else {
            headers = ["Status", "Complaints"];
            const [records] = await db.query(
                "SELECT LOWER(r.status) AS status, COUNT(*) AS total FROM reports r " +
                "LEFT JOIN admin_report_assignments a ON a.report_id=r.report_id " + scope.sql +
                " GROUP BY LOWER(r.status) ORDER BY total DESC", scope.params
            );
            rows = records.map(row => [row.status, row.total]);
        }
        const period = window.startDate ? window.startDate + " to " + window.endDate : "All time";
        const definitions = "Resolution rate = resolved/closed complaints divided by filtered complaint total. Resolution time uses reports.updated_at as the available status-change timestamp.";
        const csv = [
            ["Civic Fix Analytics Report"],
            ["Report", type],
            ["Date range", period],
            ["Generated at", new Date().toISOString()],
            ["Metric definitions", definitions],
            [],
            headers,
            ...rows
        ].map(row => row.map(csvCell).join(",")).join("\r\n");
        const filePeriod = (window.startDate ? window.startDate + "-" + window.endDate : "all-time").replace(/[^\dA-Za-z-]/g, "");
        res.setHeader("Content-Type", "text/csv; charset=utf-8");
        res.setHeader("Content-Disposition", "attachment; filename=civic-fix-" + type + "-" + filePeriod + ".csv");
        return res.send("\uFEFF" + csv);
    } catch (error) {
        console.error("Admin analytics export error:", error.message);
        return res.status(error.statusCode || 500).json({ success: false, message: error.message || "Unable to export analytics." });
    }
});

router.post("/analytics/insights", async (req, res) => {
    if (!process.env.GROQ_API_KEY) return res.status(503).json({ success: false, message: "AI analytics insights are unavailable because GROQ_API_KEY is not configured." });
    try {
        const filters = normalizeAnalyticsFilters(req.body || {});
        const window = await resolveAnalyticsWindow(filters.range, filters.startInput, filters.endInput);
        const data = await buildAnalyticsData(filters, window, { pageSize: 1 });
        const previousCategories = window.previousStart ? await db.query(
            "SELECT COALESCE(NULLIF(TRIM(r.category),''),'Uncategorized') AS category, COUNT(*) AS total " +
            "FROM reports r LEFT JOIN admin_report_assignments a ON a.report_id=r.report_id " +
            analyticsReportScope(filters, { ...window, startDate: window.previousStart, endDate: window.previousEnd }).sql +
            " GROUP BY COALESCE(NULLIF(TRIM(r.category),''),'Uncategorized') ORDER BY total DESC LIMIT 12",
            analyticsReportScope(filters, { ...window, startDate: window.previousStart, endDate: window.previousEnd }).params
        ) : [[]];
        const safeSummary = {
            range: data.range,
            metrics: data.metrics,
            previousMetrics: data.previous_metrics,
            categoryCounts: data.categories.slice(0, 12).map(item => ({
                category: item.category, total: item.total, percentOfFilteredComplaints: item.percentage,
                resolved: item.resolved, pending: item.pending, inProgress: item.in_progress,
                previousPeriodTotal: item.previous_total, changePercent: item.trend_percent, newInPeriod: item.new_in_period
            })),
            previousCategoryCounts: (previousCategories[0] || []).map(item => ({ category: item.category, total: Number(item.total || 0) })),
            institutionPerformance: data.institutions.slice(0, 12).map(item => ({
                institution: item.institution_name, assigned: item.total, resolved: item.resolved,
                unresolved: item.pending + item.in_progress + item.forwarded, overdue: item.overdue,
                resolutionRate: item.resolution_rate, averageResolutionHours: item.average_resolution_hours
            })),
            weeklyOrMonthlyTrend: data.series.slice(-18).map(item => item),
            locationHotspots: data.locations.slice(0, 12).map(item => ({
                approximateArea: item.label, complaints: item.total, topIssue: item.common_category,
                resolved: item.resolved, pending: item.pending, unresolved: item.unresolved,
                resolutionRate: item.resolution_rate, previousPeriodTotal: item.previous_total,
                changePercent: item.trend_percent, newInPeriod: item.new_in_period
            })),
            reportsWithoutCoordinates: data.metrics.reports_without_coordinates,
            aging: data.aging,
            aiReviewCounts: data.integrity
        };
        const model = process.env.GROQ_MODEL || "qwen/qwen3.8-27b";
        const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
            method: "POST",
            headers: { Authorization: "Bearer " + process.env.GROQ_API_KEY, "Content-Type": "application/json" },
            signal: AbortSignal.timeout(25000),
            body: JSON.stringify({
                model,
                messages: [
                    { role: "system", content: "You are an analytical assistant for a civic complaints platform. Interpret only the aggregated JSON supplied by the server. Separate direct statistical facts from cautious interpretations. Never invent a percentage, location, trend, deadline, cause, or allegation. Do not identify or blame citizens or institutions. If a comparison is unavailable or the data is too small, say so. Return 3 to 6 concise bullets with evidence and practical administrative follow-up." },
                    { role: "user", content: JSON.stringify(safeSummary) }
                ],
                temperature: 0.2,
                max_completion_tokens: 700
            })
        });
        const body = await response.json().catch(() => ({}));
        if (!response.ok) return res.status(502).json({ success: false, message: body.error?.message || "AI analytics service could not analyze the aggregate data." });
        const insights = String(body.choices?.[0]?.message?.content || "").trim();
        if (!insights) return res.status(502).json({ success: false, message: "AI analytics returned no insights." });
        return res.json({ success: true, model, generated_at: new Date().toISOString(), insights });
    } catch (error) {
        console.error("Admin analytics insights error:", error.message);
        return res.status(error.statusCode || 502).json({ success: false, message: error.message || "Unable to generate AI analytics insights." });
    }
});

router.get("/users", async (req, res) => {
    const query = typeof req.query.q === "string" ? req.query.q.trim().slice(0, 80) : "";
    const role = String(req.query.role || "").toLowerCase();
    const status = String(req.query.status || "").toLowerCase();
    const institutionValue = String(req.query.institution || "");
    const sort = String(req.query.sort || "newest").toLowerCase();
    const offsetValue = Number.parseInt(req.query.offset, 10);
    const offset = Number.isSafeInteger(offsetValue) && offsetValue > 0 ? Math.min(offsetValue, 1000000) : 0;
    const limit = 50;
    const numericIdSearch = /^\d+$/.test(query);
    const allowedRoles = ["citizen", "institution", "authority", "admin"];
    const allowedStatuses = ["active", "blocked", "inactive", "pending"];
    if (role && !allowedRoles.includes(role)) return res.status(400).json({ success: false, message: "Choose a valid user role." });
    if (status && !allowedStatuses.includes(status)) return res.status(400).json({ success: false, message: "Choose a valid account status." });
    if (sort !== "newest" && sort !== "oldest") return res.status(400).json({ success: false, message: "Choose a valid registration-date order." });
    const institutionId = institutionValue ? Number(institutionValue) : null;
    if (institutionValue && (!Number.isSafeInteger(institutionId) || institutionId < 1)) return res.status(400).json({ success: false, message: "Choose a valid institution." });
    try {
        const currentAdminId = Number(req.session.user.user_id);
        // Keep the base scope keyed and non-empty even when no optional filters were supplied.
        // Without this, an empty search/filter request generated `WHERE ORDER BY`.
        const clauses = ["u.user_id > 0"];
        const params = [currentAdminId, currentAdminId];
        if (query) {
            const pattern = "%" + query.replace(/[\\%_]/g, "\\$&") + "%";
            clauses.push("(u.full_name LIKE ? OR u.username LIKE ? OR u.email LIKE ? OR CAST(u.user_id AS CHAR) " + (numericIdSearch ? "= ?" : "LIKE ?") + ")");
            params.push(pattern, pattern, pattern, numericIdSearch ? query : pattern);
        }
        if (role) { clauses.push("u.role = ?"); params.push(role); }
        if (status) { clauses.push("u.account_status = ?"); params.push(status); }
        if (institutionId) { clauses.push("ua.institution_id = ?"); params.push(institutionId); }
        params.push(limit + 1, offset);
        const [users] = await db.query(
            "SELECT u.user_id, u.full_name, u.username, u.email, u.phone, u.role, u.account_status, u.profile_image, u.created_at, " +
            "i.institution_name, b.blocked_at, b.block_reason, " +
            "(u.account_status = 'active' AND u.user_id <> ?) AS can_message, " +
            "(u.user_id <> ? AND (LOWER(u.role) <> 'admin' OR u.account_status = 'blocked')) AS can_manage_account " +
            "FROM users u LEFT JOIN admin_blocked_accounts b ON b.user_id = u.user_id " +
            "LEFT JOIN institution_user_accounts ua ON ua.user_id = u.user_id " +
            "LEFT JOIN institutions i ON i.institution_id = ua.institution_id " +
            "WHERE " + clauses.join(" AND ") +
            " ORDER BY u.created_at " + (sort === "oldest" ? "ASC" : "DESC") + ", u.user_id DESC LIMIT ? OFFSET ?",
            params
        );
        const hasMore = users.length > limit;
        if (hasMore) users.pop();
        res.json({ success: true, users, hasMore, nextOffset: hasMore ? offset + users.length : null });
    } catch (error) {
        console.error("Admin user search error:", error.message);
        res.status(500).json({ success: false, message: "Unable to search registered accounts." });
    }
});

router.get("/users/institutions", async (_req, res) => {
    try {
        const [institutions] = await db.query("SELECT institution_id, institution_name FROM institutions ORDER BY institution_name");
        return res.json({ success: true, institutions });
    } catch (error) {
        console.error("Admin user institution filters error:", error.message);
        return res.status(500).json({ success: false, message: "Unable to load institution filters." });
    }
});

router.get("/users/:userId", async (req, res) => {
    const targetId = Number(req.params.userId);
    if (!Number.isSafeInteger(targetId) || targetId < 1) return res.status(400).json({ success: false, message: "Choose a valid account." });
    try {
        const [users] = await db.query(
            `SELECT u.user_id, u.full_name, u.username, u.email, u.phone, u.role, u.account_status, u.created_at, u.profile_image, u.city, i.institution_name
             FROM users u
             LEFT JOIN institution_user_accounts ua ON ua.user_id = u.user_id
             LEFT JOIN institutions i ON i.institution_id = ua.institution_id
             WHERE u.user_id = ? LIMIT 1`, [targetId]
        );
        if (!users.length) return res.status(404).json({ success: false, message: "Account not found." });
        const [counts] = await db.query("SELECT COUNT(*) AS report_count FROM reports WHERE user_id = ?", [targetId]);
        const [reports] = await db.query(
            `SELECT report_id, CONCAT('CF-', report_id) AS tracking_code, title, category, status, created_at
             FROM reports WHERE user_id = ? ORDER BY created_at DESC, report_id DESC LIMIT 20`, [targetId]
        );
        const [accountActions] = await db.query(
            `SELECT a.action_type, a.reason, a.created_at, admin.full_name AS admin_name
             FROM admin_user_account_actions a LEFT JOIN users admin ON admin.user_id = a.admin_user_id
             WHERE a.target_user_id = ? ORDER BY a.created_at DESC, a.action_id DESC LIMIT 20`, [targetId]
        );
        const self = targetId === Number(req.session.user.user_id);
        const protectedRole = String(users[0].role || "").toLowerCase() === "admin";
        const canManage = !self && (!protectedRole || users[0].account_status === "blocked");
        return res.json({ success: true, profile: {
            ...users[0], report_count: Number(counts[0]?.report_count || 0), reports, account_actions: accountActions,
            can_manage_account: canManage, can_deactivate_account: !self && !protectedRole,
            can_message: users[0].account_status === "active" && !self
        } });
    } catch (error) {
        console.error("Admin user profile error:", error.message);
        return res.status(500).json({ success: false, message: "Unable to load this account profile." });
    }
});

router.patch("/users/:userId/block", async (req, res) => {
    const targetId = Number(req.params.userId);
    if (typeof req.body?.blocked !== "boolean") return res.status(400).json({ success: false, message: "Choose whether this account should be blocked or unblocked." });
    const shouldBlock = req.body?.blocked === true;
    const reason = String(req.body?.reason || "").trim().slice(0, 1000);
    if (!Number.isSafeInteger(targetId) || targetId < 1 || targetId === Number(req.session.user.user_id)) return res.status(400).json({ success: false, message: "Choose another valid account. You cannot block your own admin account." });
    if (shouldBlock && !reason) return res.status(400).json({ success: false, message: "Provide a reason before blocking this account." });
    const connection = await db.getConnection();
    try {
        await connection.beginTransaction();
        const [rows] = await connection.query("SELECT user_id, role, account_status FROM users WHERE user_id = ? FOR UPDATE", [targetId]);
        if (!rows.length) { await connection.rollback(); return res.status(404).json({ success: false, message: "Account not found." }); }
        if (shouldBlock) {
            if (String(rows[0].role || "").toLowerCase() === "admin") { await connection.rollback(); return res.status(403).json({ success: false, message: "Administrator accounts are protected from blocking." }); }
            if (rows[0].account_status !== "active") { await connection.rollback(); return res.status(409).json({ success: false, message: "Only active accounts can be blocked." }); }
            await connection.query("INSERT INTO admin_blocked_accounts (user_id, blocked_by_user_id, block_reason) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE blocked_by_user_id = VALUES(blocked_by_user_id), block_reason = VALUES(block_reason), blocked_at = CURRENT_TIMESTAMP", [targetId, Number(req.session.user.user_id), reason]);
            await connection.query("UPDATE users SET account_status = 'blocked' WHERE user_id = ?", [targetId]);
            await connection.query("INSERT INTO admin_user_account_actions (admin_user_id, target_user_id, action_type, reason) VALUES (?, ?, 'block', ?)", [Number(req.session.user.user_id), targetId, reason]);
        } else {
            if (rows[0].account_status !== "blocked") { await connection.rollback(); return res.status(409).json({ success: false, message: "This account is not blocked." }); }
            await connection.query("UPDATE users SET account_status = 'active' WHERE user_id = ?", [targetId]);
            await connection.query("DELETE FROM admin_blocked_accounts WHERE user_id = ?", [targetId]);
            await connection.query("INSERT INTO admin_user_account_actions (admin_user_id, target_user_id, action_type, reason) VALUES (?, ?, 'unblock', ?)", [Number(req.session.user.user_id), targetId, reason || null]);
        }
        await connection.commit();
        res.json({ success: true, message: shouldBlock ? "Account blocked. Active sessions will be rejected on their next request." : "Account unblocked and reactivated." });
    } catch (error) {
        await connection.rollback().catch(() => {});
        console.error("Admin account block error:", error.message);
        res.status(500).json({ success: false, message: "Unable to update this account." });
    } finally { connection.release(); }
});

router.delete("/users/:userId", async (req, res) => {
    const targetId = Number(req.params.userId);
    const reason = String(req.body?.reason || "").trim().slice(0, 1000);
    if (!Number.isSafeInteger(targetId) || targetId < 1 || targetId === Number(req.session.user.user_id)) {
        return res.status(400).json({ success: false, message: "Choose another valid account. You cannot deactivate your own admin account." });
    }
    if (!reason) return res.status(400).json({ success: false, message: "Provide a reason before deactivating this account." });
    const connection = await db.getConnection();
    try {
        await connection.beginTransaction();
        const [rows] = await connection.query("SELECT user_id, role, account_status FROM users WHERE user_id = ? FOR UPDATE", [targetId]);
        if (!rows.length) { await connection.rollback(); return res.status(404).json({ success: false, message: "Account not found." }); }
        if (String(rows[0].role || "").toLowerCase() === "admin") { await connection.rollback(); return res.status(403).json({ success: false, message: "Administrator accounts are protected from deactivation." }); }
        if (rows[0].account_status === "inactive") { await connection.rollback(); return res.status(409).json({ success: false, message: "This account is already inactive." }); }
        await connection.query("UPDATE users SET account_status = 'inactive' WHERE user_id = ?", [targetId]);
        await connection.query("INSERT INTO admin_user_account_actions (admin_user_id, target_user_id, action_type, reason) VALUES (?, ?, 'deactivate', ?)", [Number(req.session.user.user_id), targetId, reason]);
        await connection.commit();
        return res.json({ success: true, message: "Account deactivated. Reports and message history were retained." });
    } catch (error) {
        await connection.rollback().catch(() => {});
        console.error("Admin account deactivation error:", error.message);
        return res.status(500).json({ success: false, message: "Unable to deactivate this account." });
    } finally { connection.release(); }
});

router.delete("/reports/:reportId", async (req, res) => {
    const id = Number(req.params.reportId);
    const kind = String(req.body?.kind || "").toLowerCase();
    const reason = String(req.body?.reason || "").trim().slice(0, 2000);
    if (!Number.isSafeInteger(id) || id < 1 || !["completed", "fake", "duplicate"].includes(kind)) return res.status(400).json({ success: false, message: "Choose a valid report cleanup reason." });
    if (kind !== "completed" && !reason) return res.status(400).json({ success: false, message: "Add a reason before deleting a fake or duplicate report." });
    const connection = await db.getConnection();
    try {
        await ensureReportStatisticsSchema(db);
        await ensureCitizenPointAwards(db);
        await connection.beginTransaction();
        await initializeReportStatistics(connection);
        const [rows] = await connection.query("SELECT report_id, status FROM reports WHERE report_id = ? FOR UPDATE", [id]);
        if (!rows.length) { await connection.rollback(); return res.status(404).json({ success: false, message: "Report not found." }); }
        const status = String(rows[0].status || "").toLowerCase();
        if (kind === "completed" && !["resolved", "closed"].includes(status)) {
            await connection.rollback();
            return res.status(409).json({ success: false, message: "Only resolved or closed cases can be deleted as completed." });
        }
        if (kind === "duplicate") {
            const [[link]] = await connection.query("SELECT COUNT(*) AS total FROM admin_report_duplicates WHERE report_id = ? OR duplicate_report_id = ?", [id, id]);
            const [[suggestion]] = await connection.query("SELECT COUNT(*) AS total FROM admin_ai_suggestions WHERE report_id = ? AND is_possible_duplicate = 1", [id]);
            if (!Number(link?.total || 0) && !Number(suggestion?.total || 0)) {
                await connection.rollback();
                return res.status(409).json({ success: false, message: "Confirm or mark this report as a duplicate before deleting it as a duplicate." });
            }
        }
        await connection.query("INSERT INTO admin_report_actions (report_id, admin_user_id, action_type, reason) VALUES (?, ?, ?, ?)", [id, Number(req.session.user.user_id), `delete_${kind}`, reason || `Deleted completed report #${id}`]);
        const [[legacyAiTable]] = await connection.query("SELECT COUNT(*) AS present FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = 'ai_analyses'");
        if (Number(legacyAiTable?.present || 0)) await connection.query("DELETE FROM ai_analyses WHERE report_id = ?", [id]);
        await connection.query("DELETE FROM report_comments WHERE report_id = ?", [id]);
        await connection.query("DELETE FROM report_images WHERE report_id = ?", [id]);
        await connection.query("DELETE FROM admin_report_assignments WHERE report_id = ?", [id]);
        await connection.query("DELETE FROM admin_report_duplicates WHERE report_id = ? OR duplicate_report_id = ?", [id, id]);
        await connection.query("DELETE FROM admin_ai_suggestions WHERE report_id = ? OR possible_duplicate_report_id = ?", [id, id]);
        await connection.query("UPDATE admin_announcements SET report_id = NULL WHERE report_id = ?", [id]);
        await connection.query("DELETE FROM reports WHERE report_id = ?", [id]);
        await connection.commit();
        res.json({ success: true, message: `${kind[0].toUpperCase()}${kind.slice(1)} report and its database attachments deleted.` });
    } catch (error) {
        await connection.rollback().catch(() => {});
        console.error("Admin report cleanup error:", error.message);
        res.status(500).json({ success: false, message: "Unable to delete this report and its linked database records." });
    } finally { connection.release(); }
});

router.post("/reports/:reportId/ai-suggestions", async (req, res) => {
    if (!process.env.GROQ_API_KEY) return res.status(503).json({ success: false, message: "AI suggestions are not configured. Set GROQ_API_KEY in the server environment." });
    const id = Number(req.params.reportId);
    if (!Number.isSafeInteger(id) || id < 1) return res.status(400).json({ success: false, message: "Invalid report." });
    try {
        const report = await getReport(id);
        if (!report) return res.status(404).json({ success: false, message: "Report not found." });
        const [institutions] = await db.query(
            `SELECT i.institution_id, i.institution_name FROM institutions i
             WHERE EXISTS (
                 SELECT 1 FROM institution_user_accounts ua JOIN users u ON u.user_id = ua.user_id
                 WHERE ua.institution_id = i.institution_id AND u.role = 'institution' AND u.account_status = 'active'
             ) ORDER BY i.institution_name`
        );
        const [candidateRows] = await db.query(
            `SELECT report_id, title, category, description, location, latitude, longitude, created_at
             FROM reports WHERE report_id <> ? ORDER BY created_at DESC, report_id DESC LIMIT 1000`, [id]
        );
        const comparisonReports = rankDuplicateCandidates(report, candidateRows);
        const suggestion = await analyzeReport(id, userId(req), { comparisonReports });
        res.json({ success: true, suggestion, message: "AI analysis is ready for admin review." });
    } catch (error) {
        console.error("Admin AI review error:", error.message);
        res.status(error.message === "Report not found." ? 404 : 502).json({ success: false, message: error.message || "Unable to analyze this report." });
    }
});

router.post("/reports/analyze-unprocessed", async (_req, res) => {
    try {
        const [rows] = await db.query(
            `SELECT r.report_id FROM reports r
             LEFT JOIN admin_ai_suggestions ai ON ai.suggestion_id = (
                 SELECT MAX(latest.suggestion_id) FROM admin_ai_suggestions latest WHERE latest.report_id = r.report_id
             )
             WHERE ai.suggestion_id IS NULL ORDER BY r.created_at DESC LIMIT 100`
        );
        rows.forEach(row => enqueueReportAnalysis(row.report_id));
        return res.json({ success: true, queued: rows.length, message: `${rows.length} unreviewed report(s) queued for AI analysis.` });
    } catch (error) {
        console.error("Queue unprocessed AI reports error:", error.message);
        return res.status(500).json({ success: false, message: "Unable to queue unreviewed reports." });
    }
});

router.post("/reports/:reportId/decision", async (req, res) => {
    const id = Number(req.params.reportId);
    const action = String(req.body?.action || "").toLowerCase();
    const reason = String(req.body?.reason || "").trim().slice(0, 2000);
    if (!Number.isSafeInteger(id) || id < 1 || !["approve", "reject"].includes(action)) return res.status(400).json({ success: false, message: "Choose approve or reject for a valid report." });
    if (action === "reject" && !reason) return res.status(400).json({ success: false, message: "Enter a reason before rejecting the report." });
    const institutionId = Number(req.body?.institutionId);
    const priority = String(req.body?.priority || "medium").toLowerCase();
    if (action === "approve" && (!Number.isSafeInteger(institutionId) || institutionId < 1 || !priorities.includes(priority))) return res.status(400).json({ success: false, message: "Choose an institution and priority before approving." });
    const connection = await db.getConnection();
    try {
        await connection.beginTransaction();
        const [rows] = await connection.query("SELECT report_id, user_id, status FROM reports WHERE report_id = ? FOR UPDATE", [id]);
        if (!rows.length) { await connection.rollback(); return res.status(404).json({ success: false, message: "Report not found." }); }
        const report = rows[0];
        const nextStatus = action === "approve" ? "forwarded" : "rejected";
        if (String(report.status || "").toLowerCase() !== nextStatus) {
            await connection.query(
                `INSERT INTO report_status_history
                 (report_id, old_status, new_status, actor_user_id, actor_role, action_label, remarks)
                 VALUES (?, ?, ?, ?, 'admin', ?, ?)`,
                [id, report.status || null, nextStatus, userId(req),
                 action === "approve" ? "Approved and forwarded to institution" : "Complaint rejected",
                 reason || (action === "approve" ? "Administrator approved and forwarded the complaint." : "The administrator rejected this complaint.")]
            );
        }
        if (action === "approve") {
            const [inst] = await connection.query("SELECT institution_id FROM institutions WHERE institution_id = ? LIMIT 1", [institutionId]);
            if (!inst.length) { await connection.rollback(); return res.status(400).json({ success: false, message: "Selected institution was not found." }); }
            await connection.query("UPDATE reports SET status = 'forwarded', updated_at = CURRENT_TIMESTAMP WHERE report_id = ?", [id]);
            await connection.query(
                `INSERT INTO admin_report_assignments (report_id, institution_id, priority, assigned_by_user_id)
                 VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE institution_id = VALUES(institution_id), priority = VALUES(priority), assigned_by_user_id = VALUES(assigned_by_user_id), assigned_at = CURRENT_TIMESTAMP`,
                [id, institutionId, priority, userId(req)]
            );
        } else {
            await connection.query("UPDATE reports SET status = 'rejected', updated_at = CURRENT_TIMESTAMP WHERE report_id = ?", [id]);
        }
        await connection.query("INSERT INTO admin_report_actions (report_id, admin_user_id, action_type, reason) VALUES (?, ?, ?, ?)", [id, userId(req), action, reason || null]);
        if (report.user_id) {
            await connection.query("INSERT INTO admin_announcements (title, message, audience, recipient_user_id, report_id, created_by_user_id) VALUES (?, ?, 'user', ?, ?, ?)",
                [action === "approve" ? "Your report was approved" : "Update on your report", action === "approve" ? "Your report was approved and sent to the responsible institution." : `Your report was rejected: ${reason}`, report.user_id, id, userId(req)]);
        }
        await connection.commit();
        res.json({ success: true, message: action === "approve" ? "Report approved and assigned." : "Report rejected and citizen notified." });
    } catch (error) {
        await connection.rollback().catch(() => {});
        console.error("Admin report decision error:", error.message);
        res.status(500).json({ success: false, message: "Unable to save this report decision." });
    } finally { connection.release(); }
});

router.post("/reports/:reportId/evidence", async (req, res) => {
    const id = Number(req.params.reportId), reason = String(req.body?.reason || "").trim().slice(0, 2000);
    if (!Number.isSafeInteger(id) || id < 1 || !reason) return res.status(400).json({ success: false, message: "Enter what evidence the citizen should provide." });
    try {
        const [reports] = await db.query("SELECT user_id FROM reports WHERE report_id = ? LIMIT 1", [id]);
        if (!reports.length) return res.status(404).json({ success: false, message: "Report not found." });
        const connection = await db.getConnection();
        try {
            await connection.beginTransaction();
            const [[currentReport]] = await connection.query("SELECT status FROM reports WHERE report_id = ? FOR UPDATE", [id]);
            await connection.query("INSERT INTO admin_report_actions (report_id, admin_user_id, action_type, reason) VALUES (?, ?, 'request_evidence', ?)", [id, userId(req), reason]);
            await connection.query(
                `INSERT INTO report_status_history
                 (report_id, old_status, new_status, actor_user_id, actor_role, action_label, remarks)
                 VALUES (?, ?, ?, ?, 'admin', 'Additional evidence requested', ?)`,
                [id, currentReport?.status || "pending", currentReport?.status || "pending", userId(req), reason]
            );
            if (reports[0].user_id) await connection.query("INSERT INTO admin_announcements (title, message, audience, recipient_user_id, report_id, created_by_user_id) VALUES ('Evidence requested', ?, 'user', ?, ?, ?)", [reason, reports[0].user_id, id, userId(req)]);
            await connection.commit();
        } catch (error) { await connection.rollback(); throw error; } finally { connection.release(); }
        res.json({ success: true, message: "Evidence request sent to the citizen." });
    } catch (error) {
        console.error("Evidence request error:", error.message);
        res.status(500).json({ success: false, message: "Unable to send an evidence request." });
    }
});

router.post("/reports/:reportId/duplicates", async (req, res) => {
    const id = Number(req.params.reportId), duplicateId = Number(req.body?.duplicateReportId);
    if (!Number.isSafeInteger(id) || !Number.isSafeInteger(duplicateId) || id < 1 || duplicateId < 1 || id === duplicateId) return res.status(400).json({ success: false, message: "Select a different valid report to link." });
    try {
        const [rows] = await db.query("SELECT report_id FROM reports WHERE report_id IN (?, ?)", [id, duplicateId]);
        if (rows.length !== 2) return res.status(404).json({ success: false, message: "One of the reports could not be found." });
        await db.query("INSERT IGNORE INTO admin_report_duplicates (report_id, duplicate_report_id, linked_by_user_id) VALUES (?, ?, ?)", [id, duplicateId, userId(req)]);
        await db.query("INSERT INTO admin_report_actions (report_id, admin_user_id, action_type, reason) VALUES (?, ?, 'link_duplicate', ?)", [id, userId(req), `Linked to report #${duplicateId}`]);
        res.json({ success: true, message: `Linked with report #${duplicateId}.` });
    } catch (error) {
        console.error("Link duplicate error:", error.message);
        res.status(500).json({ success: false, message: "Unable to link duplicate reports." });
    }
});

router.patch("/reports/:reportId", async (req, res) => {
    const id = Number(req.params.reportId);
    const status = String(req.body?.status || "").toLowerCase();
    const allowed = ["pending", "under_review", "forwarded", "in_progress", "resolved", "reopened", "on_hold", "rejected", "closed"];
    let reason = String(req.body?.reason || "").trim().slice(0, 2000);
    if (!Number.isSafeInteger(id) || id < 1 || !allowed.includes(status)) return res.status(400).json({ success: false, message: "Choose a valid report status." });
    if (status === "rejected" && !reason) return res.status(400).json({ success: false, message: "A rejection reason is required." });
    const connection = await db.getConnection();
    try {
        await ensureReportStatisticsSchema(db);
        await ensureCitizenPointAwards(db);
        await connection.beginTransaction();
        await initializeReportStatistics(connection);
        const [rows] = await connection.query("SELECT report_id, user_id, status FROM reports WHERE report_id = ? FOR UPDATE", [id]);
        if (!rows.length) { await connection.rollback(); return res.status(404).json({ success: false, message: "Report not found." }); }
        const report = rows[0];
        const previousStatus = String(report.status || "pending").toLowerCase();
        if (status === "forwarded") {
            const institution = String(req.body?.institution || "").trim();
            const priority = priorities.includes(String(req.body?.priority).toLowerCase()) ? String(req.body.priority).toLowerCase() : "medium";
            const [matches] = await connection.query("SELECT institution_id FROM institutions WHERE institution_id = ? OR LOWER(institution_name) = LOWER(?) LIMIT 1", [Number(institution) || 0, institution]);
            if (!matches.length) { await connection.rollback(); return res.status(400).json({ success: false, message: "Choose an institution before forwarding this report." }); }
            await connection.query("INSERT INTO admin_report_assignments (report_id, institution_id, priority, assigned_by_user_id) VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE institution_id = VALUES(institution_id), priority = VALUES(priority), assigned_by_user_id = VALUES(assigned_by_user_id), assigned_at = CURRENT_TIMESTAMP", [id, matches[0].institution_id, priority, userId(req)]);
        }
        await connection.query("UPDATE reports SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE report_id = ?", [status, id]);
        if (previousStatus !== status) {
            const labels = {
                pending: "Complaint returned to pending", under_review: "Complaint under review",
                forwarded: "Approved and forwarded to institution", in_progress: "Work started",
                resolved: "Complaint marked as resolved", reopened: "Complaint reopened",
                on_hold: "Complaint placed on hold", rejected: "Complaint rejected", closed: "Complaint closed"
            };
            await connection.query(
                `INSERT INTO report_status_history
                 (report_id, old_status, new_status, actor_user_id, actor_role, action_label, remarks)
                 VALUES (?, ?, ?, ?, 'admin', ?, ?)`,
                [id, previousStatus, status, userId(req), labels[status] || `Status changed to ${status.replace(/_/g, " ")}`,
                 reason || null]
            );
        }
        await awardCitizenPointsForReport(connection, id);
        if (["resolved", "closed"].includes(status)) await incrementFixedOnce(connection, id);
        await connection.query("INSERT INTO admin_report_actions (report_id, admin_user_id, action_type, reason) VALUES (?, ?, ?, ?)", [id, userId(req), status === "forwarded" ? "approve" : status, reason || null]);
        if (report.user_id) {
            const title = status === "rejected" ? "Update on your report" : status === "forwarded" ? "Your report was approved" : "Your report status changed";
            const message = status === "rejected" ? `Your report was rejected: ${reason}` : status === "forwarded" ? "Your report was approved and sent to the responsible institution." : `Your report status is now ${status.replace(/_/g, " ")}.`;
            await connection.query("INSERT INTO admin_announcements (title, message, audience, recipient_user_id, report_id, created_by_user_id) VALUES (?, ?, 'user', ?, ?, ?)", [title, message, report.user_id, id, userId(req)]);
        }
        await connection.commit();
        res.json({ success: true, message: status === "forwarded" ? "Report forwarded to the selected institution." : `Report status updated to ${status.replace(/_/g, " ")}.` });
    } catch (error) {
        await connection.rollback().catch(() => {});
        console.error("Admin legacy report update error:", error.message);
        res.status(500).json({ success: false, message: "Unable to update this report." });
    } finally { connection.release(); }
});

router.get("/duplicate-suggestions", async (_req, res) => {
    try {
        const [suggestions] = await db.query(
            `SELECT s.report_id, s.possible_duplicate_report_id AS candidate_report_id,
                    s.confidence_score, s.explanation, CONCAT('CF-', r.report_id) AS tracking_code, r.title, r.category, r.location, r.description, r.status, r.created_at,
                    CONCAT('CF-', d.report_id) AS candidate_tracking_code, d.title AS candidate_title,
                    d.category AS candidate_category, d.location AS candidate_location, d.description AS candidate_description,
                    d.status AS candidate_status, d.created_at AS candidate_created_at
             FROM admin_ai_suggestions s JOIN reports r ON r.report_id = s.report_id
             JOIN reports d ON d.report_id = s.possible_duplicate_report_id
             WHERE s.is_possible_duplicate = 1 AND s.suggestion_id = (SELECT MAX(latest.suggestion_id) FROM admin_ai_suggestions latest WHERE latest.report_id = s.report_id)
             ORDER BY s.created_at DESC LIMIT 100`
        );
        const [links] = await db.query("SELECT report_id, duplicate_report_id FROM admin_report_duplicates ORDER BY created_at DESC LIMIT 200");
        const groups = await Promise.all(links.map(async link => {
            const [pair] = await db.query("SELECT report_id, CONCAT('CF-', report_id) AS tracking_code, title, category, location, description, status, created_at FROM reports WHERE report_id IN (?, ?)", [link.report_id, link.duplicate_report_id]);
            return { reports: pair };
        }));
        res.json({ success: true, suggestions, groups });
    } catch (error) {
        console.error("Duplicate dashboard error:", error.message);
        res.status(500).json({ success: false, message: "Unable to load duplicate reports." });
    }
});

router.post("/duplicate-suggestions/:reportId/:action", async (req, res) => {
    const id = Number(req.params.reportId), candidateId = Number(req.body?.candidateReportId);
    const action = String(req.params.action || "");
    if (!Number.isSafeInteger(id) || !Number.isSafeInteger(candidateId) || id < 1 || candidateId < 1 || id === candidateId || !["confirm", "dismiss"].includes(action)) return res.status(400).json({ success: false, message: "Invalid duplicate review." });
    try {
        if (action === "confirm") {
            await db.query("INSERT IGNORE INTO admin_report_duplicates (report_id, duplicate_report_id, linked_by_user_id) VALUES (?, ?, ?)", [id, candidateId, userId(req)]);
        }
        await db.query("UPDATE admin_ai_suggestions SET is_possible_duplicate = 0 WHERE report_id = ? AND possible_duplicate_report_id = ?", [id, candidateId]);
        await db.query("INSERT INTO admin_report_actions (report_id, admin_user_id, action_type, reason) VALUES (?, ?, ?, ?)", [id, userId(req), action === "confirm" ? "confirm_duplicate" : "dismiss_duplicate", `Related report #${candidateId}`]);
        res.json({ success: true, message: action === "confirm" ? "Duplicate reports linked." : "Duplicate suggestion dismissed." });
    } catch (error) {
        console.error("Duplicate review error:", error.message);
        res.status(500).json({ success: false, message: "Unable to save duplicate review." });
    }
});

router.get("/activity", async (_req, res) => {
    try {
        const [activity] = await db.query(
            `SELECT a.action_id, a.report_id, a.action_type, a.reason, a.created_at, u.full_name AS admin_name, r.title AS report_title
             FROM admin_report_actions a LEFT JOIN users u ON u.user_id = a.admin_user_id
             LEFT JOIN reports r ON r.report_id = a.report_id ORDER BY a.created_at DESC LIMIT 100`
        );
        const activities = activity.map(item => ({ ...item, action: item.action_type, title: item.action_type.replace(/_/g, " "), description: item.reason || item.report_title || "Report action", time: item.created_at }));
        res.json({ success: true, activity, activities });
    } catch (error) { console.error("Admin activity error:", error.message); res.status(500).json({ success: false, message: "Unable to load activity." }); }
});

router.get("/announcements", async (_req, res) => {
    try {
        const [announcements] = await db.query("SELECT a.announcement_id, a.title, a.message, a.audience, a.recipient_user_id, a.created_at, recipient.full_name AS recipient_name, recipient.username AS recipient_username, publisher.full_name AS publisher_name, publisher.username AS publisher_username, publisher.profile_image AS publisher_profile_image, publisher.role AS publisher_role FROM admin_announcements a INNER JOIN users publisher ON publisher.user_id = a.created_by_user_id AND publisher.role = 'admin' LEFT JOIN users recipient ON recipient.user_id = a.recipient_user_id WHERE a.is_manual = 1 AND TRIM(COALESCE(a.message, '')) <> '' ORDER BY a.created_at DESC LIMIT 100");
        res.json({ success: true, announcements });
    } catch (error) { console.error("Announcements load error:", error.message); res.status(500).json({ success: false, message: "Unable to load announcements." }); }
});

router.post("/announcements", async (req, res) => {
    const title = String(req.body?.title || "").trim().slice(0, 200);
    const message = String(req.body?.message || "").trim().slice(0, 10000);
    const audience = String(req.body?.audience || "");
    const recipientId = Number(req.body?.recipientUserId) || null;
    if (!title || !message || !["all", "citizen", "institution", "authority", "admin", "user"].includes(audience)) return res.status(400).json({ success: false, message: "Provide a title, message, and valid audience." });
    if (audience === "user" && (!recipientId || recipientId < 1)) return res.status(400).json({ success: false, message: "Choose the account that should receive this notification." });
    try {
        if (audience === "user") {
            const [recipients] = await db.query("SELECT user_id, role FROM users WHERE user_id = ? AND account_status = 'active' LIMIT 1", [recipientId]);
            if (!recipients.length) return res.status(404).json({ success: false, message: "The selected notification recipient is not active." });
            if (req.body?.recipientRole && String(req.body.recipientRole) !== recipients[0].role) return res.status(400).json({ success: false, message: "Selected recipient does not match the chosen role." });
        }
        const [result] = await db.query("INSERT INTO admin_announcements (title, message, audience, recipient_user_id, created_by_user_id, is_manual) VALUES (?, ?, ?, ?, ?, 1)", [title, message, audience, recipientId, userId(req)]);
        res.status(201).json({ success: true, announcement: { announcement_id: result.insertId, title, message, audience, recipient_user_id: recipientId, created_at: new Date() } });
    } catch (error) { console.error("Announcement send error:", error.message); res.status(500).json({ success: false, message: "Unable to publish announcement." }); }
});

module.exports = router;
