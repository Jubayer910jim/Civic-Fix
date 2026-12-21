/* ==========================================
   CIVIC FIX - ADMIN DASHBOARD JAVASCRIPT
   Connected to MySQL Database
========================================== */


/* ==========================================
   1. REPORT DATA
========================================== */

// Reports will now come from the MySQL database.

let reports = [];
let historicalTotalReports = null;
let historicalTotalReportsLoading = false;

let activities = [];

let selectedReportId = null;
let aiAnalysisRefreshTimer = null;
let aiAnalysisPollAttempts = 0;
let aiAnalysisPollReportId = null;
let duplicateDashboard = { suggestions: [], groups: [] };
let adminUserSearchTimer = null;
let adminUserSearchRequestToken = 0;
let adminUserSearchNextOffset = 0;
let adminUserSearchHasMore = false;
let adminConversationUsers = [];
let pendingAdminDeleteUserId = null;
let announcementSearchTimer = null;
let adminAnnouncements = [];
let adminCurrentUserId = null;
let activeAdminConversationId = null;
let adminNotificationPollTimer = null;
let previousAdminUnreadCount = null;
let adminNotificationCountRequestActive = false;


/* ==========================================
   2. GET HTML ELEMENTS
========================================== */

const reportsTableBody = document.getElementById("reportsTableBody");

const recentReportsBody = document.getElementById("recentReportsList");

const searchInput = document.getElementById("searchInput");

const statusFilter = document.getElementById("statusFilter");

const priorityFilter = document.getElementById("priorityFilter");
const confidenceFilter = document.getElementById("confidenceFilter");
const sortFilter = document.getElementById("sortFilter");

const emptyState = document.getElementById("emptyState");

const reportModal = document.getElementById("reportModal");

const closeModal = document.getElementById("closeModal");

const institutionSelect = document.getElementById("institutionSelect");
const statusSelect = document.getElementById("statusSelect");
const saveStatusButton = document.getElementById("saveStatusBtn");
const adminToast = document.getElementById("adminToast");
const analyzeReportButton = document.getElementById("analyzeReportBtn");


/* ==========================================
   3. HELPER FUNCTIONS
========================================== */

// Convert database status into dashboard status.

function formatStatus(status) {

    const statusMap = {

        pending: "Pending Review",
        submitted: "Pending Review",

        under_review: "Under Review",

        forwarded: "Forwarded",

        in_progress: "In Progress",

        resolved: "Resolved",

        rejected: "Rejected",

        closed: "Closed",

        reopened: "Reopened",

        on_hold: "On Hold"

    };

    return statusMap[status] || status;

}


// Convert database priority into dashboard priority.

function formatPriority(priority) {

    if (!priority) {
        return "Not analyzed";
    }

    return priority.charAt(0).toUpperCase() +
           priority.slice(1).toLowerCase();

}


// Format database date.

function formatDate(dateValue) {

    if (!dateValue) {
        return "Not available";
    }

    const date = new Date(dateValue);

    if (isNaN(date.getTime())) {
        return "Not available";
    }

    const locale = localStorage.getItem("civicfix-admin-language") === "bn" ? "bn-BD" : "en-BD";
    return date.toLocaleDateString(locale, {

        day: "2-digit",

        month: "short",

        year: "numeric",
        timeZone: "Asia/Dhaka"

    });

}

function formatNotificationDateTime(dateValue) {
    if (!dateValue) return "";
    const date = new Date(dateValue);
    if (Number.isNaN(date.getTime())) return "";
    const locale = localStorage.getItem("civicfix-admin-language") === "bn" ? "bn-BD" : "en-BD";
    return `${date.toLocaleDateString(locale, { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Dhaka" })} · ${date.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit", hour12: true, timeZone: "Asia/Dhaka" })}`;
}


// Convert confidence score into percentage.

function formatConfidence(score) {

    if (score === null || score === undefined) {
        return 0;
    }

    let value = Number(score);

    // If the database stores 0.95 instead of 95.

    if (value > 0 && value <= 1) {
        value = value * 100;
    }

    return Math.round(value);

}


// Prevent database text from being interpreted as HTML.

function escapeHTML(value) {

    return String(value ?? "").replace(/[&<>"']/g, function (character) {

        const characters = {

            "&": "&amp;",

            "<": "&lt;",

            ">": "&gt;",

            '"': "&quot;",

            "'": "&#039;"

        };

        return characters[character];

    });

}

function showToast(message, type = "success") {
    if (!adminToast) return;
    adminToast.textContent = message;
    adminToast.className = `admin-toast ${type}`;
    adminToast.hidden = false;
    window.clearTimeout(showToast.timer);
    showToast.timer = window.setTimeout(() => { adminToast.hidden = true; }, 3600);
}


/* ==========================================
   4. CONVERT DATABASE REPORT
   INTO DASHBOARD REPORT
========================================== */

function convertDatabaseReport(databaseReport) {

    const flags = [];
    if (Number(databaseReport.is_suspicious) === 1) flags.push("Suspicious");
    if (Number(databaseReport.suspicion_score) >= 50) flags.push(`Suspicion ${Number(databaseReport.suspicion_score)}/100`);
    if (databaseReport.confirmed_duplicate_group_id) {
        flags.push(`Confirmed Duplicate Group ${databaseReport.confirmed_duplicate_group_id}`);
    } else if (Number(databaseReport.is_possible_duplicate) === 1) {
        flags.push("Possible Duplicate");
    }
    const confidenceScore = databaseReport.confidence_score === null || databaseReport.confidence_score === undefined || databaseReport.confidence_score === ""
        ? null : Number(databaseReport.confidence_score);
    const hasAIAnalysis = databaseReport.ai_analysis_status === "complete";
    const flag = !hasAIAnalysis ? "Not analyzed" : flags.length ? flags.join(" · ") : "None";
    let missingInformation = databaseReport.missing_information || [];
    if (typeof missingInformation === "string") {
        try { missingInformation = JSON.parse(missingInformation); } catch { missingInformation = []; }
    }
    if (!Array.isArray(missingInformation)) missingInformation = [];


    const priority = databaseReport.suggested_priority;


    return {

        // Use the tracking code as the visible report ID.

        id: databaseReport.tracking_code ||
            databaseReport.report_id,


        databaseId: databaseReport.report_id,


        citizen: databaseReport.citizen_name ||
                 "Unknown Citizen",


        issue: databaseReport.title ||
               "Untitled Report",


        category: databaseReport.category_name ||
                  "Uncategorized",


        priority: formatPriority(priority),


        flag: flag,
        aiExplanation: databaseReport.ai_explanation || "",
        resolutionNote: databaseReport.resolution_note || "",
        resolutionInstitution: databaseReport.resolution_institution_name || "",

        aiInstitution: hasAIAnalysis ? databaseReport.ai_suggested_institution_name || "No recommendation" : "Not analyzed",


        confidence: databaseReport.confidence_score === null || databaseReport.confidence_score === undefined || databaseReport.confidence_score === ""
            ? null
            : formatConfidence(databaseReport.confidence_score),


        status: formatStatus(databaseReport.status),
        statusValue: String(databaseReport.status || "pending").toLowerCase() === "submitted"
            ? "pending"
            : String(databaseReport.status || "pending").toLowerCase(),


        location: databaseReport.location_address ||
                  "Location not provided",


        date: formatDate(databaseReport.created_at),


        description: databaseReport.description ||
                     "No description provided.",


        aiError: databaseReport.ai_error_message || "",

        imageAnalysisSummary: databaseReport.image_analysis_summary || "",
        imageOverallRelevance: databaseReport.image_overall_relevance_score ?? databaseReport.image_overall_relevance,
        imageMatchScore: databaseReport.image_match_score,
        imageIssueVisible: databaseReport.image_issue_visible,
        suspicionScore: databaseReport.suspicion_score,
        suspicionCategory: databaseReport.suspicion_category,
        descriptionQuality: databaseReport.description_quality_score,
        isMeaningful: databaseReport.is_meaningful,
        isRelevant: databaseReport.is_relevant,
        recommendation: databaseReport.recommendation,
        missingInformation,

        analysisStatus: databaseReport.ai_analysis_status || databaseReport.analysis_status || "not_analyzed",


        institution: databaseReport.institution_name || "",
        suggestedInstitution: databaseReport.ai_suggested_institution_name || "",
        assignedPriority: databaseReport.priority || "",


        latitude: databaseReport.latitude,


        longitude: databaseReport.longitude,
        createdAt: databaseReport.created_at,
        adminForwardDeadline: databaseReport.admin_forward_deadline || null,
        adminForwardSlaBreached: Number(databaseReport.admin_forward_sla_breached) === 1,
        awaitingAdminForward: !databaseReport.assignment_id && ["submitted","under_review","pending"].includes(String(databaseReport.status || "").toLowerCase()),
        images: Array.isArray(databaseReport.images) ? databaseReport.images : []

    };

}


/* ==========================================
   5. LOAD REPORTS FROM MYSQL
========================================== */

async function loadReports() {

    try {

        const response = await fetch("/api/admin/reports", { headers: { Accept: "application/json" } });
        const data = await response.json().catch(() => ({}));
        if (!response.ok || !data.success) throw new Error(data.message || `Failed to retrieve reports (${response.status}).`);


        // Convert database reports.

        reports = data.reports.map(function (report) {

            return convertDatabaseReport(report);

        });


        console.log("Reports loaded from MySQL:", reports);


        refreshDashboard();
        return true;


    } catch (error) {

        console.error("Report loading error:", error);


        reports = [];


        refreshDashboard();


        if (emptyState) {

            emptyState.textContent = error instanceof Error
                ? error.message
                : "Unable to load reports. Please check your database connection.";

            emptyState.hidden = false;

        }
        return false;

    }

}

async function loadInstitutions() {
    const grid = document.getElementById("institutionGrid");
    try {
        const response = await fetch("/api/admin/institutions", { headers: { Accept: "application/json" } });
        const data = await response.json().catch(() => ({}));
        if (!response.ok || !data.success) throw new Error(data.message || "Unable to load institutions.");

        institutionSelect.innerHTML = '<option value="">Choose an institution</option>';
        grid.innerHTML = "";
        const directoryFilter = document.getElementById("institutionDirectoryFilter");
        const announcementInstitution = document.getElementById("announcementInstitutionSelect");
        if (directoryFilter) directoryFilter.innerHTML = '<option value="">All institutions</option>';
        if (announcementInstitution) announcementInstitution.innerHTML = '<option value="">All institution users</option>';
        const fallbackIcons = ["🏙️", "💧", "⚡", "🏢"];
        (data.institutions || []).forEach((institution, index) => {
            const option = document.createElement("option");
            option.value = institution.institution_name;
            option.textContent = institution.institution_name;
            institutionSelect.appendChild(option);
            for (const select of [directoryFilter, announcementInstitution]) {
                if (!select) continue;
                const choice = document.createElement("option");
                choice.value = String(select === announcementInstitution ? institution.account_user_id || "" : institution.institution_id);
                choice.textContent = institution.institution_name + (select === announcementInstitution && institution.account_user_id ? ` · ${institution.account_name || institution.account_username || "institution user"}` : select === announcementInstitution ? " · no linked account" : "");
                if (select === announcementInstitution && !institution.account_user_id) choice.disabled = true;
                select.appendChild(choice);
            }

            const item = document.createElement("div");
            item.className = "institution-item";
            item.dataset.institutionId = String(institution.institution_id);
            const logoUrl = institution.logo_url || "";
            const forwardedReports = Array.isArray(institution.forwarded_reports) ? institution.forwarded_reports : [];
            const completedReports = Array.isArray(institution.completed_reports) ? institution.completed_reports : [];
            const forwardedTotal = Math.max(0, Number(institution.reports_forwarded ?? forwardedReports.length) || 0);
            const completedTotal = Math.max(0, Number(institution.reports_completed ?? completedReports.length) || 0);
            const completionRate = forwardedTotal ? Math.min(100, Math.round(completedTotal / forwardedTotal * 100)) : 0;
            const accountLabel = institution.account_username
                ? `<p class="institution-card-subtitle">Institution account <strong>@${escapeHTML(institution.account_username)}</strong></p>`
                : `<p class="institution-card-subtitle">Available for report routing</p>`;
            const institutionType = institution.institution_type || institution.category;
            const typeBadge = institutionType ? `<span class="institution-type-badge">${escapeHTML(institutionType)}</span>` : "";
            const accountStatus = institution.status
                ? `<span class="institution-status-badge ${String(institution.status).toLowerCase() === "active" ? "is-active" : "is-inactive"}">${escapeHTML(institution.status)}</span>`
                : "";
            const reportCards = list => list.length
                ? list.map(report => {
                    const reportId = report.tracking_code || `CF-${report.report_id}`;
                    const priority = report.priority ? formatPriority(report.priority) : "Not analyzed";
                    return `<article class="institution-report-mini"><div class="institution-report-mini-heading"><strong>${escapeHTML(reportId)}</strong><span class="institution-priority-badge ${getPriorityClass(priority)}">${escapeHTML(priority)}</span></div><h4>${escapeHTML(report.title || "Untitled report")}</h4><div class="institution-report-mini-footer"><span class="institution-mini-status ${getStatusClass(formatStatus(report.status))}">${escapeHTML(formatStatus(report.status))}</span>${report.created_at ? `<time datetime="${escapeHTML(report.created_at)}">${escapeHTML(formatDate(report.created_at))}</time>` : ""}</div></article>`;
                }).join("")
                : `<p class="institution-list-empty">No reports in this list.</p>`;
            const forwardedPanelId = `institution-${institution.institution_id}-forwarded`;
            const completedPanelId = `institution-${institution.institution_id}-completed`;

            item.innerHTML = `
                <div class="institution-card-header">
                    <div class="institution-logo-wrap">
                        ${logoUrl ? `<img src="${logoUrl}" alt="${escapeHTML(institution.institution_name)} logo" loading="lazy" referrerpolicy="no-referrer">` : `<span aria-hidden="true">${fallbackIcons[index % fallbackIcons.length]}</span>`}
                    </div>
                    <div class="institution-card-heading">
                        <div class="institution-card-title-row"><h3>${escapeHTML(institution.institution_name)}</h3>${accountStatus}</div>
                        ${typeBadge || accountLabel}
                    </div>
                </div>
                <div class="institution-logo-editor">
                    <label for="institution-logo-${Number(institution.institution_id)}">Official logo URL</label>
                    <div><input id="institution-logo-${Number(institution.institution_id)}" type="url" inputmode="url" placeholder="https://… (official logo)" value="${escapeHTML(logoUrl)}" maxlength="500"><button type="button" class="institution-logo-save" data-save-institution-logo="${Number(institution.institution_id)}">Save logo</button></div>
                    <small>Use a verified HTTPS image URL. Leave blank to use the initials fallback.</small>
                </div>
                <div class="institution-card-stats">
                    <div class="institution-stat forwarded-stat"><span class="institution-stat-icon" aria-hidden="true">↗</span><div><strong>${forwardedTotal.toLocaleString()}</strong><small>Reports forwarded</small></div></div>
                    <div class="institution-stat completed-stat"><span class="institution-stat-icon" aria-hidden="true">✓</span><div><strong>${completedTotal.toLocaleString()}</strong><small>Completed reports</small></div></div>
                </div>
                <div class="institution-completion">
                    <div class="institution-completion-heading"><span>Completion rate</span><strong>${completionRate}%</strong></div>
                    <div class="institution-progress-track" role="progressbar" aria-label="${escapeHTML(institution.institution_name)} completion rate" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${completionRate}"><span style="width:${completionRate}%"></span></div>
                    <small>${completedTotal.toLocaleString()} of ${forwardedTotal.toLocaleString()} reports completed</small>
                </div>
                <div class="institution-report-accordions">
                    <div class="institution-report-accordion">
                        <button type="button" class="institution-accordion-trigger" aria-expanded="false" aria-controls="${forwardedPanelId}"><span class="institution-accordion-icon forwarded-icon" aria-hidden="true">↗</span><span>Forwarded reports</span><b>${forwardedReports.length.toLocaleString()}</b><span class="institution-chevron" aria-hidden="true">⌄</span></button>
                        <div class="institution-accordion-content" id="${forwardedPanelId}" inert aria-hidden="true"><div class="institution-mini-report-list">${reportCards(forwardedReports)}</div></div>
                    </div>
                    <div class="institution-report-accordion">
                        <button type="button" class="institution-accordion-trigger" aria-expanded="false" aria-controls="${completedPanelId}"><span class="institution-accordion-icon completed-icon" aria-hidden="true">✓</span><span>Completed reports</span><b>${completedReports.length.toLocaleString()}</b><span class="institution-chevron" aria-hidden="true">⌄</span></button>
                        <div class="institution-accordion-content" id="${completedPanelId}" inert aria-hidden="true"><div class="institution-mini-report-list">${reportCards(completedReports)}</div></div>
                    </div>
                </div>`;

            item.querySelectorAll(".institution-accordion-trigger").forEach(button => {
                button.addEventListener("click", () => {
                    const expanded = button.getAttribute("aria-expanded") !== "true";
                    const content = document.getElementById(button.getAttribute("aria-controls"));
                    button.setAttribute("aria-expanded", String(expanded));
                    content.inert = !expanded;
                    content.setAttribute("aria-hidden", String(!expanded));
                    content.classList.toggle("is-open", expanded);
                });
            });

            const logo = item.querySelector(".institution-logo-wrap img");
            logo?.addEventListener("error", () => { item.querySelector(".institution-logo-wrap").innerHTML = `<span aria-hidden="true">${fallbackIcons[index % fallbackIcons.length]}</span>`; }, { once: true });
            grid.appendChild(item);
        });
        if (!data.institutions?.length) grid.textContent = "No institutions have been added to the database yet.";
        grid.querySelectorAll("[data-save-institution-logo]").forEach(button => {
            button.addEventListener("click", async () => {
                const institutionId = Number(button.dataset.saveInstitutionLogo);
                const input = document.getElementById("institution-logo-" + institutionId);
                const logoUrl = String(input?.value || "").trim();
                button.disabled = true;
                const previousText = button.textContent;
                button.textContent = "Saving…";
                try {
                    const response = await fetch("/api/admin/institutions/" + institutionId + "/logo", {
                        method: "PATCH",
                        credentials: "same-origin",
                        headers: { "Content-Type": "application/json", Accept: "application/json" },
                        body: JSON.stringify({ logo_url: logoUrl })
                    });
                    const result = await response.json().catch(() => ({}));
                    if (!response.ok || !result.success) throw new Error(result.message || "Unable to save institution logo.");
                    await loadInstitutions();
                    showToast?.("Institution logo updated.", "success");
                } catch (error) {
                    showToast?.(error.message || "Unable to save institution logo.", "error");
                    button.disabled = false;
                    button.textContent = previousText;
                }
            });
        });
        updateInstitutionDirectoryCount();
        return true;
    } catch (error) {
        institutionSelect.innerHTML = '<option value="">Institutions unavailable</option>';
        grid.textContent = error instanceof Error ? error.message : "Unable to load institutions.";
        return false;
    }
}

async function loadActivities() {
    try {
        const response = await fetch("/api/admin/activity", { headers: { Accept: "application/json" } });
        const data = await response.json().catch(() => ({}));
        if (!response.ok || !data.success) throw new Error(data.message || "Unable to load activity history.");
        activities = data.activities || [];
        renderActivities();
        return true;
    } catch (error) {
        activities = [{ title: "Activity history unavailable", description: error instanceof Error ? error.message : "Apply the admin database migration.", time: "" }];
        renderActivities();
        return false;
    }
}


/* ==========================================
   6. UPDATE DASHBOARD STATISTICS
========================================== */

function updateStatistics() {

    const total = historicalTotalReports === null ? reports.length : historicalTotalReports;
    const totalReportsElement = document.getElementById("totalReports");
    if (totalReportsElement) totalReportsElement.textContent = Number(total).toLocaleString();
    if (!historicalTotalReportsLoading) {
        historicalTotalReportsLoading = true;
        fetch("/api/admin/stats", { headers: { Accept: "application/json" } })
            .then(response => response.json())
            .then(data => {
                if (data.success && data.stats) {
                    historicalTotalReports = Number(data.stats.total_reports || 0);
                    if (totalReportsElement) totalReportsElement.textContent = historicalTotalReports.toLocaleString();
                }
            })
            .catch(error => console.error("Historical report total unavailable:", error))
            .finally(() => { historicalTotalReportsLoading = false; });
    }


    const pending = reports.filter(function (report) {

        return report.status === "Pending Review";

    }).length;


    const forwarded = reports.filter(function (report) {

        return report.statusValue === "forwarded";

    }).length;


    const flagged = reports.filter(function (report) {

        return report.flag !== "None" &&
               report.flag !== "Not analyzed" &&
               report.status !== "Rejected" &&
               report.status !== "Closed";

    }).length;




    document.getElementById("pendingReports").textContent = pending;


    document.getElementById("forwardedReports").textContent = forwarded;


    document.getElementById("flaggedReports").textContent = flagged;


    document.getElementById("suspiciousCount").textContent = flagged;


    document.getElementById("aiPending").textContent =
        pending + " reports";


    document.getElementById("aiFlagged").textContent =
        flagged + " reports";

}


/* ==========================================
   7. PRIORITY BADGE
========================================== */

function getPriorityClass(priority) {

    if (priority === "Not analyzed") {
        return "priority-none";
    }

    if (priority === "High") {

        return "priority-high";

    }

    if (priority === "Medium") {

        return "priority-medium";

    }

    return "priority-low";

}

function getConfidenceClass(score) {
    if (score === null || score === undefined) return "confidence-none";
    if (score >= 80) return "confidence-high";
    if (score >= 60) return "confidence-medium";
    return "confidence-low";
}

function confidenceLabel(score) {
    if (score === null || score === undefined) return "Not analyzed";
    if (score >= 80) return "High AI confidence";
    if (score >= 60) return "Medium AI confidence";
    return "Low AI confidence";
}


/* ==========================================
   8. STATUS BADGE
========================================== */

function getStatusClass(status) {
    const normalized = String(status || "").toLowerCase().replace(/[\s-]+/g, "_");
    if (normalized === "resolved" || normalized === "approved") return "status-resolved";
    if (normalized === "rejected") return "status-rejected";
    if (normalized === "under_review") return "status-under-review";
    if (normalized === "in_progress" || normalized === "reopened") return "status-in-progress";
    if (normalized === "forwarded") return "status-forwarded";
    if (normalized === "closed") return "status-closed";
    return "status-pending";

}


/* ==========================================
   9. RENDER ALL REPORTS
========================================== */

function renderReports() {

    const searchText = searchInput.value.toLowerCase();

    const selectedStatus = statusFilter.value;

    const selectedPriority = priorityFilter.value;
    const selectedConfidence = confidenceFilter.value;


    const filteredReports = reports.filter(function (report) {

        const matchesSearch = [report.id, report.issue, report.citizen, report.category, report.location]
            .some(value => String(value || "").toLowerCase().includes(searchText));


        const matchesStatus = selectedStatus === "all" ||
            report.status === selectedStatus;


        const matchesPriority =

            selectedPriority === "all" ||

            report.priority === selectedPriority;

        const score = report.confidence;
        const matchesConfidence = selectedConfidence === "all" ||
            (selectedConfidence === "none" && score === null) ||
            (selectedConfidence === "low" && score !== null && score < 60) ||
            (selectedConfidence === "medium" && score !== null && score >= 60 && score < 80) ||
            (selectedConfidence === "high" && score !== null && score >= 80);


        return matchesSearch &&
               matchesStatus &&
               matchesPriority &&
               matchesConfidence;

    });

    const sortMode = sortFilter?.value || "newest";
    filteredReports.sort((a, b) => {
        if (sortMode === "priority") {
            const rank = { High: 3, Medium: 2, Low: 1 };
            return (rank[b.priority] || 0) - (rank[a.priority] || 0) || new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
        }
        if (sortMode === "low_confidence") {
            const scoreA = a.confidence === null ? 101 : a.confidence;
            const scoreB = b.confidence === null ? 101 : b.confidence;
            return scoreA - scoreB || new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
        }
        const direction = sortMode === "oldest" ? 1 : -1;
        return direction * (new Date(a.createdAt || 0) - new Date(b.createdAt || 0));
    });


    reportsTableBody.innerHTML = "";


    filteredReports.forEach(function (report) {

        const row = document.createElement("tr");


        const flagText = report.flag === "None"
            ? "—"
            : report.flag;


        row.innerHTML = `

            <td>
                <span class="report-id">
                    ${escapeHTML(report.id)}
                </span>
            </td>

            <td>${escapeHTML(report.citizen)}</td>

            <td>${escapeHTML(report.issue)}</td>

            <td>${escapeHTML(report.category)}</td>

            <td>
                <span class="priority ${getPriorityClass(report.priority)}">
                    ${escapeHTML(report.priority)}
                </span>
            </td>

            <td>${report.confidence === null ? '<span class="confidence confidence-none">—</span>' : `<span class="confidence ${getConfidenceClass(report.confidence)}" title="${confidenceLabel(report.confidence)}">${report.confidence}%</span>`}</td>

            <td>${escapeHTML(flagText)}</td>

            <td>${escapeHTML(report.aiInstitution)}</td>

            <td>${report.awaitingAdminForward ? `<span class="admin-forward-sla ${report.adminForwardSlaBreached ? "breached" : "pending"}">${report.adminForwardSlaBreached ? "SLA BREACHED" : "Due " + escapeHTML(new Date(report.adminForwardDeadline).toLocaleDateString("en-GB", {day:"2-digit",month:"short",year:"numeric"}))}</span>` : '<span class="admin-forward-sla assigned">Forwarded / assigned</span>'}</td>

            <td>
                <span class="status ${getStatusClass(report.status)}">
                    ${escapeHTML(report.status)}
                </span>
            </td>

            <td>
                <button class="view-btn"
                        data-report-id="${escapeHTML(report.id)}">
                    View Details
                </button>
            </td>

        `;


        reportsTableBody.appendChild(row);

    });


    if (filteredReports.length === 0) {

        emptyState.hidden = false;

        emptyState.textContent = reports.length === 0
            ? "No reports have been submitted yet."
            : "No reports match your search.";

    }

    else {

        emptyState.hidden = true;

    }

}


/* ==========================================
   10. RENDER RECENT REPORTS
========================================== */

function renderRecentReports() {
    if (!recentReportsBody) return;

    recentReportsBody.innerHTML = "";
    const recentReports = reports.slice(0, 5);

    if (!recentReports.length) {
        recentReportsBody.innerHTML = '<p class="recent-reports-empty">No reports have been submitted yet.</p>';
        return;
    }

    recentReportsBody.innerHTML = recentReports.map(report => {
        const flagText = String(report.flag || "Not analyzed");
        const analysisPending = flagText === "Not analyzed";
        const isSuspicious = !analysisPending && flagText !== "None";
        const description = report.description && report.description !== "No description provided."
            ? '<p class="recent-report-description">' + escapeHTML(report.description) + '</p>'
            : "";
        const confidence = report.confidence === null
            ? '<span class="recent-ai-badge confidence confidence-none"><small>AI Confidence</small><strong>Not analyzed</strong></span>'
            : '<span class="recent-ai-badge confidence ' + getConfidenceClass(report.confidence) + '"><small>AI Confidence</small><strong>' + escapeHTML(report.confidence) + '% · ' + escapeHTML(confidenceLabel(report.confidence).replace(" AI confidence", "")) + '</strong></span>';
        const flag = isSuspicious
            ? '<span class="recent-ai-badge recent-flag-badge suspicious" title="' + escapeHTML(flagText) + '"><span aria-hidden="true">&#9888;</span><span><small>AI Flag</small><strong>Suspicious</strong><em>' + escapeHTML(flagText) + '</em></span></span>'
            : '<span class="recent-ai-badge recent-flag-badge neutral"><span aria-hidden="true">✓</span><span><small>AI Flag</small><strong>' + (analysisPending ? "AI review pending" : "No suspicious activity detected") + '</strong></span></span>';

        return [
            '<article class="recent-report-card" role="listitem">',
            '<div class="recent-report-identity"><span class="report-id">', escapeHTML(report.id), '</span>',
            '<h4>', escapeHTML(report.issue), '</h4>', description, '</div>',
            '<div class="recent-report-metrics" aria-label="AI analysis">',
            '<span class="recent-ai-badge priority ', getPriorityClass(report.priority), '"><small>AI Priority</small><strong>', escapeHTML(report.priority), '</strong></span>',
            confidence, flag, '</div>',
            '<button type="button" class="recent-view-button" data-report-id="', escapeHTML(report.id), '">View Details <span aria-hidden="true">&rarr;</span></button>',
            '<div class="recent-report-meta"><span>AI Institution <strong>', escapeHTML(report.aiInstitution), '</strong></span>',
            '<span>Report Status <strong class="status ', getStatusClass(report.status), '">', escapeHTML(report.status), '</strong></span></div>',
            '</article>'
        ].join("");
    }).join("");
}


/* ==========================================
   11. OPEN REPORT DETAILS
========================================== */

function openReport(reportId) {

    const report = reports.find(function (item) {

        return String(item.id) === String(reportId);

    });


    if (!report) {
        return;
    }


    if (String(aiAnalysisPollReportId) !== String(reportId)) {
        aiAnalysisPollAttempts = 0;
        aiAnalysisPollReportId = reportId;
    }
    selectedReportId = reportId;


    document.getElementById("modalTitle").textContent =
        report.issue;


    document.getElementById("modalId").textContent =
        report.id;


    document.getElementById("modalCitizen").textContent =
        report.citizen;


    document.getElementById("modalLocation").textContent =
        report.location;


    document.getElementById("modalDate").textContent =
        report.date;


    document.getElementById("modalDescription").textContent =
        report.description;

    const resolutionPanel = document.getElementById("modalResolutionNotePanel");
    document.getElementById("modalResolutionInstitution").textContent = report.resolutionInstitution || "";
    document.getElementById("modalResolutionNote").textContent = report.resolutionNote || "";
    resolutionPanel.hidden = !report.resolutionNote;


    document.getElementById("modalPriority").textContent =
        report.priority;


    document.getElementById("modalConfidence").textContent =
        report.confidence === null ? "Not analyzed" : `${report.confidence}% · ${confidenceLabel(report.confidence)}`;


    document.getElementById("modalFlag").textContent =
        report.flag;

    const suspicionScore = Number(report.suspicionScore);
    document.getElementById("modalSuspicionScore").textContent = report.suspicionScore !== null && report.suspicionScore !== undefined && Number.isFinite(suspicionScore)
        ? `${suspicionScore}/100 · ${(report.suspicionCategory || "none").replace(/_/g, " ")}` : "Not analyzed";
    const qualityScore = Number(report.descriptionQuality);
    document.getElementById("modalDescriptionQuality").textContent = report.descriptionQuality !== null && report.descriptionQuality !== undefined && Number.isFinite(qualityScore)
        ? `${qualityScore}/100` : "Not analyzed";
    document.getElementById("modalMeaningRelevance").textContent = report.isMeaningful === null || report.isMeaningful === undefined
        ? "Not analyzed" : `${Number(report.isMeaningful) === 1 ? "Meaningful" : "Unclear"} · ${Number(report.isRelevant) === 1 ? "civic relevant" : "relevance unclear"}`;
    const imageMatchScore = Number(report.imageMatchScore);
    document.getElementById("modalImageMatch").textContent = report.imageMatchScore === null || report.imageMatchScore === undefined
        ? "No image / not analyzed" : `${Number(report.imageIssueVisible) === 1 ? "Issue visible" : Number(report.imageIssueVisible) === 0 ? "No clear issue visible" : "Issue visibility uncertain"} · ${Number.isFinite(imageMatchScore) ? imageMatchScore : 0}/100 match`;
    document.getElementById("modalRecommendation").textContent = String(report.recommendation || "Not analyzed").replace(/_/g, " ");
    document.getElementById("modalMissingInformation").textContent = report.missingInformation.length
        ? report.missingInformation.join("; ") : "None reported";

    const aiExplanation = document.getElementById("modalAIExplanation");
    aiExplanation.textContent = report.aiExplanation ? `AI flag reasoning: ${report.aiExplanation}` : "";
    aiExplanation.hidden = !report.aiExplanation;

    document.getElementById("modalSuggestedInstitution").textContent =
        report.suggestedInstitution || "No suggestion";


    const imageAnalysis = document.getElementById("modalImageAnalysis");
    const relevance = report.imageOverallRelevance === null || report.imageOverallRelevance === undefined
        ? "" : ` Photo relevance estimate: ${report.imageOverallRelevance}%.`;
    imageAnalysis.textContent = report.imageAnalysisSummary ? `Photo analysis: ${report.imageAnalysisSummary}${relevance}` : "";
    imageAnalysis.hidden = !report.imageAnalysisSummary;

    const aiStatusLabels = {
        pending: "AI analysis is running…",
        complete: "AI review complete. Check the priority, confidence, flag, and institution.",
        failed: report.aiError ? `AI analysis failed: ${report.aiError}` : "AI analysis failed. Check the server key, quota, and logs, then retry.",
        not_analyzed: "Analysis has not run yet."
    };
    document.getElementById("modalAIStatus").textContent = report.analysisStatus === "failed"
        ? aiStatusLabels.failed
        : aiStatusLabels[report.analysisStatus] || "AI analysis status is unavailable.";
    analyzeReportButton.textContent = report.analysisStatus === "pending"
        ? "AI review running…" : report.analysisStatus === "complete" ? "Re-run AI review" : report.analysisStatus === "failed" ? "Retry AI review" : "Analyze report with AI";
    analyzeReportButton.disabled = report.analysisStatus === "pending";


    institutionSelect.value = report.institution || report.aiInstitution || "";
    const priorityValue = report.assignedPriority || (report.priority !== "Not analyzed" ? report.priority.toLowerCase() : "medium");
    document.getElementById("decisionPriority").value = ["low", "medium", "high"].includes(priorityValue) ? priorityValue : "medium";
    statusSelect.value = report.statusValue;
    institutionSelect.disabled = false;
    institutionSelect.required = report.statusValue === "forwarded";
    const rejectButton = document.getElementById("rejectBtn");
    rejectButton.disabled = false;
    rejectButton.textContent = "Reject Report";
    saveStatusButton.disabled = false;
    saveStatusButton.textContent = "Save status";
    document.getElementById("evidenceRequestText").value = "";
    document.getElementById("deleteReportKind").value = ["Resolved", "Closed"].includes(report.status) ? "completed" : "fake";
    document.getElementById("deleteReportReason").value = "";

    const imageSection = document.getElementById("modalImagesSection");
    const imageGrid = document.getElementById("modalImages");
    imageGrid.replaceChildren();
    (report.images || []).forEach(image => {
        const source = image.image_url || image.image_path;
        if (!source) return;
        const link = document.createElement("a");
        link.href = source;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.setAttribute("aria-label", "Open report photo in a new tab");
        const photo = document.createElement("img");
        photo.src = source;
        photo.alt = `Photo attached to ${report.id}`;
        photo.loading = "lazy";
        link.appendChild(photo);
        imageGrid.appendChild(link);
    });
    imageSection.hidden = imageGrid.childElementCount === 0;


    reportModal.classList.add("show");

    if (report.analysisStatus === "pending") {
        scheduleAIAnalysisRefresh(reportId);
    } else {
        window.clearTimeout(aiAnalysisRefreshTimer);
        aiAnalysisRefreshTimer = null;
        aiAnalysisPollAttempts = 0;
    }

}

function scheduleAIAnalysisRefresh(reportId) {
    window.clearTimeout(aiAnalysisRefreshTimer);
    aiAnalysisRefreshTimer = window.setTimeout(async () => {
        if (!reportModal.classList.contains("show") || String(selectedReportId) !== String(reportId)) return;
        if (aiAnalysisPollAttempts >= 15) {
            document.getElementById("modalAIStatus").textContent = "Analysis is taking longer than expected. Check the server log, then retry if the report remains pending.";
            analyzeReportButton.disabled = false;
            analyzeReportButton.textContent = "Retry AI review";
            aiAnalysisRefreshTimer = null;
            return;
        }
        aiAnalysisPollAttempts++;
        const loaded = await loadReports();
        if (!loaded) return;
        await loadDuplicateDashboard();
        const latest = reports.find(item => String(item.id) === String(reportId));
        if (latest) openReport(reportId);
    }, 4000);
}


/* ==========================================
   12. CLOSE REPORT MODAL
========================================== */

function closeReportModal() {

    reportModal.classList.remove("show");

    selectedReportId = null;
    window.clearTimeout(aiAnalysisRefreshTimer);
    aiAnalysisRefreshTimer = null;

}


closeModal.addEventListener("click", closeReportModal);


reportModal.addEventListener("click", function (event) {

    if (event.target === reportModal) {

        closeReportModal();

    }

});


/* ==========================================
   13. SAVE REPORT DECISION
========================================== */

statusSelect.addEventListener("change", function () {
    const forwarding = statusSelect.value === "forwarded";
    institutionSelect.required = forwarding;
    if (!forwarding) institutionSelect.value = "";
});

institutionSelect.addEventListener("change", function () {
    if (institutionSelect.value) {
        statusSelect.value = "forwarded";
        institutionSelect.required = true;
    }
});

async function updateSelectedReport(statusOverride) {
    const report = reports.find(item => String(item.id) === String(selectedReportId));
    if (!report) return;

    const status = statusOverride || statusSelect.value;
    if (!status) {
        showToast("Choose an available status before saving.", "error");
        statusSelect.focus();
        return;
    }
    const institution = institutionSelect.value;
    let reason = "";
    if (status === "rejected") {
        reason = window.prompt("Enter a reason for rejecting this report:", "")?.trim() || "";
        if (!reason) {
            showToast("A rejection reason is required.", "error");
            return;
        }
    }
    if (status === "forwarded" && !institution) {
        showToast("Choose an institution before forwarding this report.", "error");
        institutionSelect.focus();
        return;
    }

    const rejectButton = document.getElementById("rejectBtn");
    saveStatusButton.disabled = true;
    rejectButton.disabled = true;
    saveStatusButton.textContent = "Saving…";

    try {
        const response = await fetch(`/api/admin/reports/${encodeURIComponent(report.databaseId)}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json", "Accept": "application/json" },
            body: JSON.stringify({ status, institution: status === "forwarded" ? institution : undefined, priority: document.getElementById("decisionPriority").value, reason })
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok || !data.success) throw new Error(data.message || "Unable to update this report.");

        await loadReports();
        await loadActivities();
        openReport(report.id);
        showToast(data.message);
    } catch (error) {
        showToast(error instanceof Error ? error.message : "Unable to update this report.", "error");
        saveStatusButton.disabled = false;
        rejectButton.disabled = false;
        saveStatusButton.textContent = "Save status";
    }
}

saveStatusButton.addEventListener("click", function () {
    updateSelectedReport();
});


/* ==========================================
   14. REJECT BUTTON
========================================== */

document.getElementById("rejectBtn").addEventListener("click", function () {
    if (window.confirm("Reject this report? The citizen will see the updated status in the app.")) {
        updateSelectedReport("rejected");
    }
});

document.getElementById("requestEvidenceBtn")?.addEventListener("click", async () => {
    if (!selectedReportId) return;
    const report = reports.find(item => String(item.id) === String(selectedReportId));
    const reason = document.getElementById("evidenceRequestText").value.trim();
    if (!reason) { showToast("Describe the evidence the citizen should provide.", "error"); return; }
    try {
        const response = await fetch(`/api/admin/reports/${encodeURIComponent(report.databaseId)}/evidence`, {
            method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ reason })
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok || !data.success) throw new Error(data.message || "Could not send the evidence request.");
        document.getElementById("evidenceRequestText").value = "";
        await loadActivities();
        showToast(data.message || "Evidence request sent.");
    } catch (error) { showToast(error instanceof Error ? error.message : "Could not send the evidence request.", "error"); }
});

document.getElementById("deleteReportBtn")?.addEventListener("click", async event => {
    const report = reports.find(item => String(item.id) === String(selectedReportId));
    if (!report) return;
    const kind = document.getElementById("deleteReportKind").value;
    const reason = document.getElementById("deleteReportReason").value.trim();
    if (kind !== "completed" && !reason) return showToast("Enter a reason for deleting a fake or duplicate report.", "error");
    const confirmation = kind === "completed"
        ? `Permanently delete completed report ${report.id} and its linked database records?`
        : `Permanently delete report ${report.id} as ${kind}? This action cannot be undone.`;
    if (!window.confirm(confirmation)) return;
    const button = event.currentTarget;
    button.disabled = true;
    try {
        const response = await fetch(`/api/admin/reports/${encodeURIComponent(report.databaseId)}`, {
            method: "DELETE", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ kind, reason })
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok || !data.success) throw new Error(data.message || "Unable to delete this report.");
        closeReportModal();
        await Promise.all([loadReports(), loadActivities(), loadDuplicateDashboard()]);
        showToast(data.message || "Report deleted.");
    } catch (error) {
        showToast(error.message || "Unable to delete this report.", "error");
        button.disabled = false;
    }
});


/* ==========================================
   15. SUSPICIOUS REPORTS
========================================== */

function renderSuspiciousReports() {

    const suspiciousList = document.getElementById("suspiciousList");
    if (!suspiciousList) return;
    suspiciousList.innerHTML = "";


    const suspiciousReports = reports.filter(function (report) {

        return report.flag !== "None" &&
               report.flag !== "Not analyzed" &&
               report.status !== "Rejected" &&
               report.status !== "Closed";

    });
    const count = document.getElementById("suspiciousPageCount");
    if (count) count.textContent = suspiciousReports.length.toLocaleString();

    if (suspiciousReports.length === 0) {
        suspiciousList.innerHTML = '<div class="review-empty-state"><span aria-hidden="true">✓</span><h3>No flagged reports</h3><p>Reports that need additional human review will appear here.</p></div>';
        return;
    }

    suspiciousReports.forEach(function (report) {
        const item = document.createElement("article");
        item.className = "suspicious-report-card";
        const scoreValue = report.suspicionScore;
        const score = scoreValue !== null && scoreValue !== undefined && scoreValue !== "" && Number.isFinite(Number(scoreValue))
            ? Math.max(0, Math.min(100, Number(scoreValue))) : null;
        const scoreLevel = score === null ? "unavailable" : score >= 70 ? "high" : score >= 40 ? "moderate" : "low";
        const scoreMarkup = score === null
            ? '<div class="suspicion-score suspicion-score-unavailable"><span>Suspicion score</span><strong>Unavailable</strong></div>'
            : `<div class="suspicion-score suspicion-score-${scoreLevel}"><div><span>Suspicion score</span><strong>${score}/100 · ${scoreLevel[0].toUpperCase()}${scoreLevel.slice(1)}</strong></div><span class="suspicion-score-track" aria-label="Suspicion score ${score} out of 100"><span style="width:${score}%"></span></span></div>`;
        const validation = [];
        if (report.isMeaningful !== null && report.isMeaningful !== undefined) validation.push(`<span class="review-indicator ${Number(report.isMeaningful) === 1 ? "indicator-good" : "indicator-warning"}">${Number(report.isMeaningful) === 1 ? "Meaningful description" : "Description needs context"}</span>`);
        if (report.isRelevant !== null && report.isRelevant !== undefined) validation.push(`<span class="review-indicator ${Number(report.isRelevant) === 1 ? "indicator-good" : "indicator-warning"}">${Number(report.isRelevant) === 1 ? "Issue relevant" : "Relevance concern"}</span>`);
        if (report.imageIssueVisible !== null && report.imageIssueVisible !== undefined) validation.push(`<span class="review-indicator ${Number(report.imageIssueVisible) === 1 ? "indicator-good" : "indicator-warning"}">${Number(report.imageIssueVisible) === 1 ? "Issue visible in image" : "Image needs review"}</span>`);
        const category = report.suspicionCategory && report.suspicionCategory !== "none"
            ? `<span class="review-indicator indicator-category">${escapeHTML(String(report.suspicionCategory).replace(/_/g, " "))}</span>` : "";
        const description = String(report.description || "").trim();
        const summary = description && description !== "No description provided."
            ? `<p class="suspicious-card-description">${escapeHTML(description)}</p>`
            : '<p class="suspicious-card-description muted">No citizen description was provided.</p>';
        const reason = report.aiExplanation && report.aiExplanation !== "AI analysis is not available yet."
            ? `<p class="suspicious-card-reason"><strong>AI review note</strong>${escapeHTML(report.aiExplanation)}</p>` : "";
        const duplicateFlag = /duplicate/i.test(report.flag)
            ? '<span class="suspicious-warning-label"><span aria-hidden="true">⚠</span> Possible duplicate</span>' : "";
        const status = report.status ? `<span class="review-status-chip">${escapeHTML(report.status)}</span>` : "";
        item.innerHTML = `
            <div class="suspicious-card-topline"><span class="suspicious-report-id">${escapeHTML(report.id)}</span><span class="suspicious-warning-label"><span aria-hidden="true">⚠</span> Flagged for review</span></div>
            <div class="suspicious-card-heading"><div class="suspicious-card-title"><h3>${escapeHTML(report.issue)}</h3><p>${escapeHTML(report.category || "Uncategorized")}</p></div>${scoreMarkup}</div>
            ${summary}
            <div class="suspicious-card-badges">${category}${status}${duplicateFlag}</div>
            ${validation.length ? `<div class="review-indicators">${validation.join("")}</div>` : ""}
            ${reason}
            <div class="suspicious-card-footer"><div><span>${escapeHTML(report.citizen || "Unknown citizen")}</span><span>${escapeHTML(report.date || "Date unavailable")}</span></div><button type="button" class="action-btn suspicious-inspect-btn" data-report-id="${escapeHTML(report.id)}">Inspect report <span aria-hidden="true">→</span></button></div>`;
        suspiciousList.appendChild(item);
    });

}

async function loadDuplicateDashboard() {
    const suggestionsElement = document.getElementById("duplicateSuggestions");
    const groupsElement = document.getElementById("confirmedDuplicateGroups");
    if (!suggestionsElement || !groupsElement) return false;
    try {
        const response = await fetch("/api/admin/duplicate-suggestions", { headers: { Accept: "application/json" } });
        const data = await response.json().catch(() => ({}));
        if (!response.ok || !data.success) throw new Error(data.message || "Unable to load duplicate reviews.");
        duplicateDashboard = { suggestions: data.suggestions || [], groups: data.groups || [] };
        document.getElementById("duplicateSuggestionCount").textContent = duplicateDashboard.suggestions.length;
        const pageCount = document.getElementById("duplicatePageCount");
        if (pageCount) pageCount.textContent = duplicateDashboard.suggestions.length.toLocaleString();

        suggestionsElement.replaceChildren();
        if (!duplicateDashboard.suggestions.length) {
            suggestionsElement.innerHTML = '<p class="empty-state">No AI duplicate suggestions need review.</p>';
        } else {
            suggestionsElement.innerHTML = duplicateDashboard.suggestions.map(item => `
                <article class="duplicate-review-card">
                    <div class="duplicate-card-heading"><span class="duplicate-warning-badge"><span aria-hidden="true">⧉</span> Possible duplicate</span><span class="duplicate-confidence">AI confidence: ${item.confidence_score == null || !Number.isFinite(Number(item.confidence_score)) ? "Not available" : `${escapeHTML(item.confidence_score)}%`}</span></div>
                    <div class="duplicate-pair">
                        <section>
                            <span class="duplicate-report-id">${escapeHTML(item.tracking_code)}</span>
                            <h4>${escapeHTML(item.title || "Untitled report")}</h4>
                            <p class="duplicate-report-meta">${escapeHTML(item.category || "Uncategorized")} · ${escapeHTML(item.location || "Location not provided")}</p>
                            <div class="duplicate-report-facts">${item.status ? `<span>${escapeHTML(String(item.status).replace(/_/g, " "))}</span>` : ""}${item.created_at ? `<time>${escapeHTML(formatDate(item.created_at))}</time>` : ""}</div>
                            <p class="duplicate-description">${escapeHTML(item.description || "No description provided.")}</p>
                        </section>
                        <span class="duplicate-link-mark" aria-label="Possible duplicate">↔</span>
                        <section>
                            <span class="duplicate-report-id">${escapeHTML(item.candidate_tracking_code)}</span>
                            <h4>${escapeHTML(item.candidate_title || "Untitled report")}</h4>
                            <p class="duplicate-report-meta">${escapeHTML(item.candidate_category || "Uncategorized")} · ${escapeHTML(item.candidate_location || "Location not provided")}</p>
                            <div class="duplicate-report-facts">${item.candidate_status ? `<span>${escapeHTML(String(item.candidate_status).replace(/_/g, " "))}</span>` : ""}${item.candidate_created_at ? `<time>${escapeHTML(formatDate(item.candidate_created_at))}</time>` : ""}</div>
                            <p class="duplicate-description">${escapeHTML(item.candidate_description || "No description provided.")}</p>
                        </section>
                    </div>
                    <p class="duplicate-reason"><strong>AI assessment</strong>${escapeHTML(item.explanation || "The reports appear similar.")}</p>
                    <div class="duplicate-actions">
                        <button type="button" class="action-btn" data-duplicate-action="inspect" data-report-id="${escapeHTML(item.report_id)}">Inspect report</button>
                        <button type="button" class="action-btn duplicate-confirm-btn" data-duplicate-action="confirm" data-report-id="${escapeHTML(item.report_id)}" data-candidate-id="${escapeHTML(item.candidate_report_id)}">Confirm and link</button>
                        <button type="button" class="action-btn duplicate-dismiss-btn" data-duplicate-action="dismiss" data-report-id="${escapeHTML(item.report_id)}" data-candidate-id="${escapeHTML(item.candidate_report_id)}">Not duplicates</button>
                    </div>
                </article>`).join("");
        }

        groupsElement.replaceChildren();
        if (!duplicateDashboard.groups.length) {
            groupsElement.innerHTML = '<p class="empty-state">No duplicate groups have been confirmed yet.</p>';
        } else {
            groupsElement.innerHTML = duplicateDashboard.groups.map(group => `
                <article class="duplicate-group-card">
                    <h4>Duplicate group · ${group.reports.length} reports</h4>
                    <div class="duplicate-group-members">${group.reports.map(item => `
                        <div><strong>${escapeHTML(item.tracking_code)} · ${escapeHTML(item.title || "Untitled report")}</strong>
                        <p>${escapeHTML(item.category || "Uncategorized")} · ${escapeHTML(item.location || "Location not provided")}</p>
                        <small>${escapeHTML(item.description || "No description provided.")}</small></div>`).join("")}</div>
                </article>`).join("");
        }
        return true;
    } catch (error) {
        const message = error instanceof Error ? error.message : "Unable to load duplicate reviews.";
        suggestionsElement.textContent = message;
        groupsElement.textContent = message;
        return false;
    }
}

document.getElementById("duplicateSuggestions")?.addEventListener("click", async event => {
    const button = event.target.closest("button[data-duplicate-action]");
    if (!button) return;
    event.stopPropagation();
    const reportId = Number(button.dataset.reportId);
    const candidateReportId = Number(button.dataset.candidateId);
    const action = button.dataset.duplicateAction;
    if (action === "inspect") {
        const report = reports.find(item => Number(item.databaseId) === reportId);
        if (report) openReport(report.id);
        return;
    }
    const confirmation = action === "confirm"
        ? `Confirm CF-${reportId} and CF-${candidateReportId} are duplicates and link them together?`
        : `Mark CF-${reportId} and CF-${candidateReportId} as not duplicates?`;
    if (!window.confirm(confirmation)) return;
    button.disabled = true;
    try {
        const response = await fetch(`/api/admin/duplicate-suggestions/${reportId}/${action}`, {
            method: "POST",
            headers: { "Content-Type": "application/json", Accept: "application/json" },
            body: JSON.stringify({ candidateReportId })
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok || !data.success) throw new Error(data.message || "Unable to update duplicate review.");
        await Promise.all([loadDuplicateDashboard(), loadReports(), loadActivities()]);
        showToast(data.message || "Duplicate review updated.");
    } catch (error) {
        button.disabled = false;
        showToast(error instanceof Error ? error.message : "Unable to update duplicate review.", "error");
    }
});

document.getElementById("refreshDuplicates")?.addEventListener("click", async () => {
    const loaded = await loadDuplicateDashboard();
    showToast(loaded ? "Duplicate dashboard refreshed." : "Unable to refresh duplicate dashboard.", loaded ? "success" : "error");
});

document.getElementById("queueUnprocessedReports")?.addEventListener("click", async event => {
    const button = event.currentTarget;
    button.disabled = true;
    button.textContent = "Queueing reports…";
    try {
        const response = await fetch("/api/admin/reports/analyze-unprocessed", {
            method: "POST",
            headers: { Accept: "application/json" }
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok || !data.success) throw new Error(data.message || "Unable to queue reports for AI analysis.");
        showToast(data.message || "Reports queued for AI analysis.");
        await loadReports();
    } catch (error) {
        showToast(error instanceof Error ? error.message : "Unable to queue reports for AI analysis.", "error");
    } finally {
        button.disabled = false;
        button.textContent = "Analyze older and stuck reports";
    }
});


/* ==========================================
   16. ACTIVITY HISTORY
========================================== */

function renderActivities() {

    const activityList = document.getElementById("activityList");


    activityList.innerHTML = "";


    activities.forEach(function (activity) {

        const item = document.createElement("div");


        item.className = "activity-item";


        const actionTitle = activity.title || (activity.action === "forwarded" ? "Report forwarded" : activity.action === "rejected" ? "Report rejected" : activity.action || "Admin action");
        const created = activity.time || activity.created_at;
        const locale = localStorage.getItem("civicfix-admin-language") === "bn" ? "bn-BD" : "en-BD";
        const time = created ? formatNotificationDateTime(created) : "";

        item.innerHTML = `

            <span class="activity-dot"></span>

            <div>

                <strong>${escapeHTML(actionTitle)}</strong>

                <p>${escapeHTML(activity.description)}</p>

                <small>${escapeHTML(time)}</small>

            </div>

        `;


        activityList.appendChild(item);

    });

}


/* ==========================================
   17. TABLE BUTTON INTERACTIONS
========================================== */

document.addEventListener("click", function (event) {

    const viewButton = event.target.closest("[data-report-id]");


    if (!viewButton) {
        return;
    }


    const reportId = viewButton.dataset.reportId;


    if (reportId) {

        openReport(reportId);

    }

});

analyzeReportButton.addEventListener("click", async () => {
    if (!selectedReportId) return;
    const selectedReport = reports.find(report => String(report.id) === String(selectedReportId));
    if (!selectedReport?.databaseId) {
        showToast("Could not find this report's database ID. Refresh the admin portal and try again.", "error");
        return;
    }
    analyzeReportButton.disabled = true;
    analyzeReportButton.textContent = "AI review running…";
    try {
        const response = await fetch(`/api/admin/reports/${encodeURIComponent(selectedReport.databaseId)}/ai-suggestions`, {
            method: "POST", headers: { Accept: "application/json", "Content-Type": "application/json" }, body: "{}"
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok || !data.success) throw new Error(data.message || "Could not request AI suggestions.");
        showToast(data.message || "AI suggestions are ready for review.");
        aiAnalysisPollAttempts = 0;
        aiAnalysisPollReportId = selectedReportId;
        await loadReports();
        openReport(selectedReportId);
    } catch (error) {
        const message = error instanceof Error ? error.message : "Could not request AI suggestions.";
        showToast(message, "error");
        document.getElementById("modalAIStatus").textContent = message;
        analyzeReportButton.disabled = false;
        analyzeReportButton.textContent = "Retry AI review";
    }
});


/* ==========================================
   18. SEARCH AND FILTER
========================================== */

searchInput.addEventListener("input", renderReports);

statusFilter.addEventListener("change", renderReports);

priorityFilter.addEventListener("change", renderReports);

confidenceFilter.addEventListener("change", renderReports);

sortFilter.addEventListener("change", renderReports);

document.querySelectorAll(".clickable-stat").forEach(card => {
    const activate = () => {
        const filter = card.dataset.statusFilter;
        if (filter === "flagged") {
            navigateToAdminSection("suspicious");
            return;
        }
        statusFilter.value = filter;
        searchInput.value = "";
        priorityFilter.value = "all";
        confidenceFilter.value = "all";
        sortFilter.value = "newest";
        renderReports();
        navigateToAdminSection("reports");
    };
    card.addEventListener("click", activate);
    card.addEventListener("keydown", event => {
        if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            activate();
        }
    });
});

function setAdminSystemStatus(status) {
    const indicator = document.getElementById("adminSystemStatus");
    const label = document.getElementById("adminSystemStatusText");
    if (!indicator || !label) return;
    const bangla = window.civicAdminLanguage === "bn";
    const text = {
        checking: bangla ? "স্ট্যাটাস যাচাই হচ্ছে…" : "Checking status…",
        online: bangla ? "সিস্টেম চালু" : "System Online",
        unavailable: bangla ? "সেবা অনুপলব্ধ" : "Service unavailable"
    };
    indicator.dataset.status = status;
    label.textContent = text[status] || text.unavailable;
    indicator.title = status === "online"
        ? (bangla ? "সার্ভার স্বাস্থ্য পরীক্ষা সফল" : "Backend health verified")
        : status === "checking"
            ? text.checking
            : (bangla ? "সার্ভারের সাথে সংযোগ করা যায়নি" : "Unable to reach the backend health endpoint");
}

async function refreshAdminSystemStatus() {
    setAdminSystemStatus("checking");
    try {
        const response = await fetch("/api/health", { headers: { Accept: "application/json" }, cache: "no-store" });
        const data = await response.json().catch(() => ({}));
        if (!response.ok || data.success !== true) throw new Error("Backend health check failed.");
        setAdminSystemStatus("online");
        return true;
    } catch {
        setAdminSystemStatus("unavailable");
        return false;
    }
}

window.addEventListener("civic-admin-language-change", () => {
    const status = document.getElementById("adminSystemStatus")?.dataset.status || "checking";
    setAdminSystemStatus(status);
});

document.getElementById("refreshAdmin").addEventListener("click", async event => {
    const button = event.currentTarget;
    button.disabled = true;
    button.classList.add("is-refreshing");
    try {
        const [results] = await Promise.all([
            Promise.all([loadReports(), loadInstitutions(), loadActivities(), loadDuplicateDashboard()]),
            refreshAdminSystemStatus()
        ]);
        showToast(results.every(Boolean) ? "Dashboard data refreshed." : "Some dashboard data could not be refreshed.", results.every(Boolean) ? "success" : "error");
    } catch (error) {
        showToast(error.message || "Some dashboard data could not be refreshed.", "error");
    } finally {
        button.disabled = false;
        button.classList.remove("is-refreshing");
    }
});

document.getElementById("adminLogout").addEventListener("click", async event => {
    const confirmMessage = window.civicAdminLanguage === "bn" ? "আপনি কি লগ আউট করতে চান?" : "Are you sure you want to log out?";
    if (!window.confirm(confirmMessage)) return;
    const button = event.currentTarget;
    button.disabled = true;
    try {
        const response = await fetch("/api/auth/logout", {
            method: "POST",
            credentials: "same-origin",
            headers: { Accept: "application/json", "Content-Type": "application/json" },
            body: "{}"
        });
        if (!response.ok && response.status !== 401) throw new Error("Unable to log out. Please try again.");
        window.location.replace("/login.html?role=admin");
    } catch (error) {
        showToast(error instanceof Error ? error.message : "Unable to log out. Please try again.", "error");
        button.disabled = false;
    }
});

document.addEventListener("keydown", event => {
    if (event.key === "Escape" && reportModal.classList.contains("show")) closeReportModal();
});


/* ==========================================
   19. SIDEBAR MOBILE MENU
========================================== */

const sidebar = document.getElementById("sidebar");


document.getElementById("menuToggle").addEventListener("click", function () {

    sidebar.classList.toggle("open");

});


const adminNavigableIds = new Set([
    "dashboard", "reports", "analytics", "suspicious", "duplicates", "activity",
    "institutions", "announcements", "admin-notifications", "user-management"
]);

function navigateToAdminSection(targetId) {
    if (!adminNavigableIds.has(targetId)) return;
    const target = document.getElementById(targetId);
    const page = target?.matches(".page-section") ? target : target?.closest(".page-section");
    if (!target || !page) return;

    document.querySelectorAll(".admin-nav-focus-hidden").forEach(element => element.classList.remove("admin-nav-focus-hidden"));
    document.querySelectorAll(".page-section").forEach(section => {
        section.hidden = section !== page;
    });

    document.querySelectorAll(".nav-link").forEach(link => {
        const active = link.getAttribute("href") === `#${targetId}`;
        link.classList.toggle("active", active);
        if (active) link.setAttribute("aria-current", "page");
        else link.removeAttribute("aria-current");
    });
    sidebar.classList.remove("open");
    if (targetId === "admin-notifications") loadAdminNotifications();
    if (targetId === "analytics") { window.loadAdminAnalytics?.(); window.refreshAdminAnalyticsMap?.(); }
}

window.openAdminAnalyticsReport = async reportId => {
    let report = reports.find(item => Number(item.databaseId) === Number(reportId));
    if (!report) {
        try {
            const response = await fetch(`/api/admin/reports/${encodeURIComponent(reportId)}`, { headers: { Accept: "application/json" } });
            const data = await response.json();
            if (!response.ok || !data.success || !data.report) throw new Error(data.message || "Unable to load report details.");
            report = convertDatabaseReport(data.report);
            reports.push(report);
        } catch (error) {
            showToast(error.message || "Unable to load report details.", "error");
            return;
        }
    }
    openReport(report.id);
};

document.addEventListener("click", event => {
    const link = event.target.closest('a[href^="#"]');
    if (!link) return;
    const targetId = link.getAttribute("href").slice(1);
    if (!adminNavigableIds.has(targetId)) return;
    event.preventDefault();
    navigateToAdminSection(targetId);
});

// Always start in the Home/Dashboard view without changing the current URL.
navigateToAdminSection("dashboard");


/* ==========================================
   20. CURRENT DATE
========================================== */

document.getElementById("currentDate").textContent =

    new Date().toLocaleDateString(localStorage.getItem("civicfix-admin-language") === "bn" ? "bn-BD" : "en-BD", {

        day: "numeric",

        month: "short",

        year: "numeric"

    });


/* ==========================================
   21. REFRESH DASHBOARD
========================================== */

function refreshDashboard() {

    updateStatistics();

    renderReports();

    renderRecentReports();

    renderSuspiciousReports();

    renderActivities();

}

window.addEventListener("civic-admin-language-change", () => {
    refreshDashboard();
    renderAdminAnnouncements();
    const currentDate = document.getElementById("currentDate");
    if (currentDate) currentDate.textContent = new Date().toLocaleDateString(localStorage.getItem("civicfix-admin-language") === "bn" ? "bn-BD" : "en-BD", { day: "numeric", month: "short", year: "numeric" });
    if (selectedReportId !== null && reportModal.classList.contains("show")) openReport(selectedReportId);
});

async function loadAdminAnnouncements() {
    const container = document.getElementById("adminAnnouncementList");
    if (!container) return;
    try {
        const response = await fetch("/api/admin/announcements", { headers: { Accept: "application/json" } });
        const data = await response.json().catch(() => ({}));
        if (!response.ok || !data.success) throw new Error(data.message || "Unable to load announcements.");
        adminAnnouncements = data.announcements || [];
        renderAdminAnnouncements();
    } catch (error) { container.textContent = error instanceof Error ? error.message : "Unable to load announcements."; }
}

function getAnnouncementAudience(item) {
    if (item.audience === "user") return `To ${item.recipient_name || item.recipient_username || "selected account"}`;
    return ({ all: "Everyone", citizen: "Citizens", institution: "Institution users", authority: "Authorities", admin: "Admins" })[item.audience] || "Civic Fix audience";
}

function getAnnouncementLocalDate(item) {
    const date = new Date(item.created_at);
    if (!Number.isFinite(date.getTime())) return "";
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function renderAdminAnnouncements() {
    const container = document.getElementById("adminAnnouncementList");
    if (!container) return;
    const query = document.getElementById("announcementSearch")?.value.trim().toLocaleLowerCase() || "";
    const audience = document.getElementById("announcementAudienceFilter")?.value || "all";
    const from = document.getElementById("announcementDateFrom")?.value || "";
    const to = document.getElementById("announcementDateTo")?.value || "";
    const sort = document.getElementById("announcementSort")?.value || "newest";
    const items = adminAnnouncements.filter(item => {
        const text = `${item.title || ""} ${item.message || ""}`.toLocaleLowerCase();
        const date = getAnnouncementLocalDate(item);
        return (!query || text.includes(query)) && (audience === "all" || item.audience === audience) && (!from || (date && date >= from)) && (!to || (date && date <= to));
    }).sort((left, right) => {
        const delta = new Date(left.created_at).getTime() - new Date(right.created_at).getTime();
        return sort === "oldest" ? delta : -delta;
    });
    const count = document.getElementById("announcementResultsCount");
    if (count) count.textContent = items.length.toLocaleString();
    if (!items.length) {
        const hasFilter = query || audience !== "all" || from || to;
        container.innerHTML = `<div class="announcement-empty-state"><span aria-hidden="true">${hasFilter ? "⌕" : "▤"}</span><h3>${hasFilter ? "No announcements match" : "No announcements published yet."}</h3><p>${hasFilter ? "Try changing your search or filters." : "Published Civic Fix announcements will appear here."}</p></div>`;
        return;
    }
    container.innerHTML = items.map(item => {
        const publisher = item.publisher_name || item.publisher_username || "Civic Fix Admin";
        const audienceLabel = getAnnouncementAudience(item);
        const message = String(item.message || "");
        const preview = message.length > 210 ? `${message.slice(0, 210).trimEnd()}…` : message;
        const date = new Date(item.created_at);
        const dateTime = Number.isFinite(date.getTime()) ? date.toISOString() : "";
        const publisherInitials = String(publisher).trim().split(/\\s+/).filter(Boolean).slice(0, 2).map(part => part[0]).join("").toUpperCase() || "CF";
        const publisherAvatar = item.publisher_profile_image
            ? `<img src="${escapeHTML(item.publisher_profile_image)}" alt="" loading="lazy" data-announcement-avatar-fallback="${escapeHTML(publisherInitials)}">`
            : escapeHTML(["admin", "system"].includes(String(item.publisher_role || "admin").toLowerCase()) ? "CF" : publisherInitials);
        return `<article class="announcement-card" data-announcement-card="${Number(item.announcement_id)}">
            <div class="announcement-card-topline"><span class="announcement-audience-badge">${escapeHTML(audienceLabel)}</span><span class="announcement-status-badge"><span aria-hidden="true">●</span> Published</span></div>
            <h3>${escapeHTML(item.title || "Civic Fix announcement")}</h3>
            <p class="announcement-card-preview">${escapeHTML(preview)}</p>
            <div class="announcement-card-byline"><span class="announcement-publisher"><span class="announcement-publisher-avatar" aria-hidden="true">${publisherAvatar}</span><span><small>Published by</small><strong>${escapeHTML(publisher)}</strong></span></span><time datetime="${escapeHTML(dateTime)}">${escapeHTML(formatNotificationDateTime(item.created_at))}</time></div>
            <div class="announcement-card-footer"><span class="announcement-official-label"><span aria-hidden="true">✓</span> Civic Fix official update</span><button type="button" class="announcement-read-more" aria-label="Read full announcement" data-announcement-open="${Number(item.announcement_id)}">Read announcement <span aria-hidden="true">→</span></button></div>
        </article>`;
    }).join("");
    container.querySelectorAll("[data-announcement-avatar-fallback]").forEach(image => image.addEventListener("error", () => { image.parentElement.textContent = image.dataset.announcementAvatarFallback || "CF"; }, { once: true }));
}

function openAnnouncementDetails(announcementId) {
    const item = adminAnnouncements.find(announcement => Number(announcement.announcement_id) === Number(announcementId));
    const dialog = document.getElementById("announcementDetailDialog");
    if (!item || !dialog) return;
    document.getElementById("announcementDetailTitle").textContent = item.title || "Civic Fix announcement";
    document.getElementById("announcementDetailAudience").textContent = getAnnouncementAudience(item);
    document.getElementById("announcementDetailStatus").textContent = "Published";
    document.getElementById("announcementDetailPublisher").textContent = item.publisher_name || item.publisher_username || "Civic Fix Admin";
    const detailAvatar = document.getElementById("announcementDetailPublisherAvatar");
    if (detailAvatar) { const name = item.publisher_name || item.publisher_username || "Civic Fix Admin"; const initials = String(name).trim().split(/\\s+/).filter(Boolean).slice(0, 2).map(part => part[0]).join("").toUpperCase() || "CF"; detailAvatar.innerHTML = item.publisher_profile_image ? `<img src="${escapeHTML(item.publisher_profile_image)}" alt="">` : escapeHTML(["admin", "system"].includes(String(item.publisher_role || "admin").toLowerCase()) ? "CF" : initials); detailAvatar.querySelector("img")?.addEventListener("error", () => { detailAvatar.textContent = initials; }, { once: true }); }
    document.getElementById("announcementDetailDate").textContent = formatNotificationDateTime(item.created_at);
    document.getElementById("announcementDetailContent").textContent = item.message || "";
    if (!dialog.open) dialog.showModal();
}

for (const controlId of ["announcementSearch", "announcementAudienceFilter", "announcementDateFrom", "announcementDateTo", "announcementSort"]) {
    document.getElementById(controlId)?.addEventListener(controlId === "announcementSearch" ? "input" : "change", renderAdminAnnouncements);
}
document.getElementById("adminAnnouncementList")?.addEventListener("click", event => {
    const button = event.target.closest("[data-announcement-open]");
    if (button) openAnnouncementDetails(button.dataset.announcementOpen);
});
document.getElementById("closeAnnouncementDetails")?.addEventListener("click", () => document.getElementById("announcementDetailDialog")?.close());
document.getElementById("announcementDetailDialog")?.addEventListener("click", event => {
    if (event.target === event.currentTarget) event.currentTarget.close();
});

function bindAdminNotificationAvatarFallbacks(root) {
    root?.querySelectorAll("img[data-avatar-fallback]").forEach(image => {
        image.addEventListener("error", () => {
            const fallback = image.dataset.avatarFallback || "CF";
            image.remove();
            if (image.parentElement) image.parentElement.textContent = fallback;
        }, { once: true });
    });
}

async function loadAdminNotifications() {
    const container = document.getElementById("adminReceivedNotifications");
    if (!container) return;
    try {
        const response = await fetch("/api/notifications", { headers: { Accept: "application/json" } });
        const data = await response.json().catch(() => ({}));
        if (!response.ok || !data.success) throw new Error(data.message || "Unable to load notifications.");
        const items = data.notifications || [];
        setAdminUnreadNotificationCount(data.unreadCount ?? items.filter(item => !item.is_read).length);
        const markAllButton = document.getElementById("markAllAdminNotificationsRead");
        if (markAllButton) markAllButton.hidden = Number(data.unreadCount ?? items.filter(item => !item.is_read).length) === 0;
        container.innerHTML = items.map(item => {
            const senderType = String(item.sender_type || (item.sender_name ? "admin" : "system")).toLowerCase();
            const senderName = item.sender_name || "Civic Fix System";
            const imageUrl = ["admin", "authority", "system"].includes(senderType) ? "" : (senderType === "institution" ? item.sender_institution_logo : item.sender_profile_image);
            const initials = senderType === "authority" ? "AU" : ["admin", "system"].includes(senderType) ? "CF" : String(senderName).trim().split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]).join("").toUpperCase();
            const avatar = imageUrl
                ? `<img src="${escapeHTML(imageUrl)}" alt="" loading="lazy" data-avatar-fallback="${escapeHTML(initials || "CF")}">`
                : escapeHTML(initials || "CF");
            const roleLabel = senderType === "institution" ? "Official institution" : senderType === "admin" ? "Administrator" : senderType === "authority" ? "Authority" : senderType === "system" ? "Civic Fix System" : senderType;
            return `<article class="admin-announcement-item ${item.is_read ? "read" : "unread"} admin-announcement-item--${escapeHTML(senderType)}">
                <span class="admin-notification-avatar" aria-hidden="true">${avatar}</span>
                <div class="admin-notification-copy"><header><strong>${escapeHTML(senderName)}</strong><small>${escapeHTML(roleLabel)}</small></header>
                <strong class="admin-notification-title">${escapeHTML(item.title || "Civic Fix update")}</strong><p>${escapeHTML(item.message || "")}</p>
                <time class="admin-notification-timestamp">${escapeHTML(formatNotificationDateTime(item.created_at))}</time></div>
                ${item.is_read ? `<span class="admin-notification-read-label">Read</span>` : `<button type="button" class="action-btn" data-admin-notification-read="${Number(item.announcement_id)}">Mark read</button>`}
            </article>`;
        }).join("") || '<p class="empty-state">No notifications for this account.</p>';
        bindAdminNotificationAvatarFallbacks(container);
    } catch (error) { container.textContent = error.message || "Unable to load notifications."; }
}

function setAdminUnreadNotificationCount(value) {
    const count = Math.max(0, Number.parseInt(value, 10) || 0);
    const badge = document.getElementById("adminNotificationBadge");
    const increased = previousAdminUnreadCount !== null && count > previousAdminUnreadCount;
    if (badge) {
        badge.textContent = count > 99 ? "99+" : String(count);
        badge.hidden = count === 0;
        badge.setAttribute("aria-hidden", count === 0 ? "true" : "false");
        badge.title = count ? `${count} unread notification${count === 1 ? "" : "s"}` : "";
        if (increased && count > 0) {
            badge.classList.remove("admin-notification-pop");
            void badge.offsetWidth;
            badge.classList.add("admin-notification-pop");
        }
    }
    const link = document.querySelector('.nav-link[href="#admin-notifications"]');
    if (link) link.setAttribute("aria-label", count ? `Notifications, ${count} unread` : "Notifications");
    previousAdminUnreadCount = count;
}

async function refreshAdminUnreadNotificationCount() {
    if (adminNotificationCountRequestActive) return;
    adminNotificationCountRequestActive = true;
    try {
        const response = await fetch("/api/notifications/unread-count", { headers: { Accept: "application/json" } });
        const data = await response.json().catch(() => ({}));
        if (!response.ok || !data.success) throw new Error(data.message || "Unable to refresh notification count.");
        setAdminUnreadNotificationCount(data.unreadCount);
    } catch (error) {
        console.warn("Unable to refresh admin unread notification count:", error.message);
    } finally {
        adminNotificationCountRequestActive = false;
    }
}

function startAdminNotificationPolling() {
    window.clearInterval(adminNotificationPollTimer);
    refreshAdminUnreadNotificationCount();
    adminNotificationPollTimer = window.setInterval(() => {
        if (document.visibilityState === "visible") refreshAdminUnreadNotificationCount();
    }, 30000);
}

document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") refreshAdminUnreadNotificationCount();
});

document.getElementById("markAllAdminNotificationsRead")?.addEventListener("click", async event => {
    const button = event.currentTarget;
    button.disabled = true;
    try {
        const response = await fetch("/api/notifications/read-all", { method: "POST", headers: { Accept: "application/json" } });
        const data = await response.json().catch(() => ({}));
        if (!response.ok || !data.success) throw new Error(data.message || "Unable to mark notifications as read.");
        setAdminUnreadNotificationCount(0);
        await loadAdminNotifications();
    } catch (error) {
        showToast(error.message || "Unable to mark notifications as read.", "error");
    } finally { button.disabled = false; }
});

function displayUserName(user) { return user.full_name || user.username || `User #${user.user_id}`; }

function roleLabel(role) {
    return ({ citizen: "Citizen", admin: "Admin", authority: "Authority", institution: "Institution user" })[String(role || "").toLowerCase()] || "Registered user";
}

function adminProfileImageURL(value) {
    const image = String(value || "").trim();
    if (!image) return "";
    if (/^https:\/\//i.test(image)) return image;
    if (/^http:\/\//i.test(image)) return image;
    return `/${image.replace(/^\/+/, "")}`;
}

function adminAvatarMarkup(user, className = "") {
    const name = displayUserName(user);
    const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]).join("").toUpperCase() || "U";
    const image = adminProfileImageURL(user.profile_image);
    const trustedImage = String(user.role || user.sender_role || "").toLowerCase() === "institution" ? (user.institution_logo || user.sender_institution_logo || image) : image;
    return `<span class="admin-account-avatar ${className}" aria-hidden="true"><span>${escapeHTML(initials)}</span>${trustedImage ? `<img src="${escapeHTML(trustedImage)}" alt="" loading="lazy">` : ""}</span>`;
}

function bindAdminAvatarFallbacks(root) {
    root.querySelectorAll(".admin-account-avatar img").forEach(image => image.addEventListener("error", () => { image.hidden = true; }, { once: true }));
}

function renderAdminUserCards(users, append = false) {
    const target = document.getElementById("adminUserResults");
    if (!target) return;
    target.querySelector(".admin-users-load-more")?.remove();
    if (!append) target.replaceChildren();
    if (!users.length && !append) {
        target.innerHTML = '<div class="users-search-prompt"><span aria-hidden="true">⌕</span><p>No accounts matched this search.</p></div>';
        return;
    }
    const markup = users.map(user => {
        const id = Number(user.user_id);
        const role = String(user.role || "citizen").toLowerCase();
        const name = displayUserName(user);
        const email = user.email ? `<span class="admin-user-email">${escapeHTML(user.email)}</span>` : "";
        const phone = user.phone ? `<span class="admin-user-phone">${escapeHTML(user.phone)}</span>` : "";
        const institution = user.institution_name ? `<span class="admin-user-institution">${escapeHTML(user.institution_name)}</span>` : "";
        const state = String(user.account_status || "unknown").toLowerCase();
        return `<article class="admin-user-result" data-admin-profile-card="${id}" tabindex="0" aria-label="Open profile for ${escapeHTML(name)}">
            ${adminAvatarMarkup(user)}
            <div class="admin-user-result-copy"><div class="admin-user-name-row"><strong>${escapeHTML(name)}</strong><span class="admin-account-status status-${escapeHTML(state)}">${escapeHTML(state)}</span></div>
                <span class="admin-user-username">@${escapeHTML(user.username || "user")} · ID ${id}</span>${email}${phone}
                <div class="admin-user-badges"><span class="admin-role-badge role-${escapeHTML(role)}">${escapeHTML(roleLabel(role))}</span>${institution}</div>
                <time class="admin-user-registered">${escapeHTML(user.created_at ? formatNotificationDateTime(user.created_at) : "Registration date unavailable")}</time>
            </div>
            <div class="admin-user-actions"><button type="button" class="action-btn admin-user-profile-btn" data-admin-profile="${id}">Profile</button>${user.can_message ? `<button type="button" class="action-btn admin-user-message-btn" data-admin-message="${id}" data-user-name="${escapeHTML(name)}" data-user-role="${escapeHTML(roleLabel(role))}" data-user-username="${escapeHTML(user.username || "")}" data-user-profile-image="${escapeHTML(user.profile_image || "")}">Message</button>` : ""}${user.can_manage_account && state === "blocked" ? `<button type="button" class="action-btn user-unblock-btn" data-admin-unblock="${id}">Unblock</button>` : user.can_manage_account && state === "active" ? `<button type="button" class="action-btn user-block-btn" data-admin-block="${id}">Block</button>` : ""}</div>
        </article>`;
    }).join("");
    target.insertAdjacentHTML("beforeend", markup);
    bindAdminAvatarFallbacks(target);
    target.querySelectorAll("[data-admin-profile-card]").forEach(card => {
        const openProfile = event => {
            if (event.target.closest("button, a, input, select, textarea")) return;
            openAdminUserProfile(card.dataset.adminProfileCard);
        };
        card.addEventListener("click", openProfile);
        card.addEventListener("keydown", event => {
            if (event.target === card && (event.key === "Enter" || event.key === " ")) {
                event.preventDefault();
                openAdminUserProfile(card.dataset.adminProfileCard);
            }
        });
    });
    if (adminUserSearchHasMore) {
        target.insertAdjacentHTML("beforeend", '<button type="button" class="admin-users-load-more" id="loadMoreAdminUsers">Load more accounts</button>');
    }
}

async function searchAdminUsers(loadMore = false) {
    const query = document.getElementById("adminUserSearch")?.value.trim() || "";
    const target = document.getElementById("adminUserResults");
    if (!target) return;
    const token = loadMore ? adminUserSearchRequestToken : ++adminUserSearchRequestToken;
    const role = document.getElementById("adminUserRole")?.value || "";
    const status = document.getElementById("adminUserStatus")?.value || "";
    const institution = document.getElementById("adminUserInstitution")?.value || "";
    const sort = document.getElementById("adminUserSort")?.value || "newest";
    const offset = loadMore ? adminUserSearchNextOffset : 0;
    if (!loadMore) {
        adminUserSearchNextOffset = 0;
        adminUserSearchHasMore = false;
        target.innerHTML = '<div class="users-search-prompt"><span class="users-loading-spinner" aria-hidden="true"></span><p>Searching registered accounts…</p></div>';
    } else {
        const moreButton = target.querySelector(".admin-users-load-more");
        if (moreButton) { moreButton.disabled = true; moreButton.textContent = "Loading…"; }
    }
    try {
        const params = new URLSearchParams({ q: query, offset: String(offset) });
        if (role) params.set("role", role);
        if (status) params.set("status", status);
        if (institution) params.set("institution", institution);
        if (sort) params.set("sort", sort);
        const response = await fetch(`/api/admin/users?${params}`, { headers: { Accept: "application/json" } });
        const data = await response.json().catch(() => ({}));
        if (token !== adminUserSearchRequestToken) return;
        if (!response.ok || !data.success) throw new Error(data.message || "Unable to search accounts.");
        const users = data.users || [];
        adminUserSearchHasMore = Boolean(data.hasMore);
        adminUserSearchNextOffset = Number(data.nextOffset) || 0;
        if (!users.length && loadMore) { adminUserSearchHasMore = false; renderAdminUserCards([], true); return; }
        renderAdminUserCards(users, loadMore);
    } catch (error) {
        if (token !== adminUserSearchRequestToken) return;
        if (!loadMore) target.innerHTML = `<div class="users-search-prompt"><p>${escapeHTML(error.message || "Unable to search accounts.")}</p></div>`;
        else { const moreButton = target.querySelector(".admin-users-load-more"); if (moreButton) { moreButton.disabled = false; moreButton.textContent = "Try loading more"; } }
    }
}

async function loadAdminUserInstitutionFilters() {
    const select = document.getElementById("adminUserInstitution");
    if (!select) return;
    const selectedInstitution = select.value;
    try {
        const response = await fetch("/api/admin/users/institutions", { headers: { Accept: "application/json" } });
        const data = await response.json().catch(() => ({}));
        if (!response.ok || !data.success) throw new Error(data.message || "Unable to load institution filters.");
        select.innerHTML = '<option value="">All institutions</option>' + (data.institutions || []).map(institution =>
            `<option value="${Number(institution.institution_id)}">${escapeHTML(institution.institution_name)}</option>`
        ).join("");
        if ([...select.options].some(option => option.value === selectedInstitution)) select.value = selectedInstitution;
    } catch (error) {
        console.warn("Admin user institution filter load failed:", error.message);
    }
}

async function loadAdminConversations() {
    const target = document.getElementById("adminConversationList");
    if (!target) return;
    try {
        const response = await fetch("/api/messages/conversations", { headers: { Accept: "application/json" } });
        const data = await response.json().catch(() => ({}));
        if (!response.ok || !data.success) throw new Error(data.message || "Unable to load conversations.");
        adminConversationUsers = data.conversations || [];
        renderAdminConversations();
    } catch (error) { target.innerHTML = `<p class="empty-state">${escapeHTML(error.message || "Unable to load conversations.")}</p>`; }
}

function renderAdminConversations() {
    const target = document.getElementById("adminConversationList");
    if (!target) return;
    const query = document.getElementById("adminConversationSearch")?.value.trim().toLocaleLowerCase() || "";
    const items = adminConversationUsers.filter(user => `${displayUserName(user)} ${user.username || ""} ${user.role || ""} ${user.message_text || ""}`.toLocaleLowerCase().includes(query));
    target.innerHTML = items.map(user => {
        const id = Number(user.other_user_id || user.user_id);
        const selected = id === activeAdminConversationId;
        const name = displayUserName(user);
        const preview = String(user.message_text || "No messages yet");
        return `<button type="button" class="admin-conversation-row${selected ? " selected" : ""}" aria-current="${selected ? "true" : "false"}" data-admin-message="${id}" data-user-name="${escapeHTML(name)}" data-user-role="${escapeHTML(roleLabel(user.role))}" data-user-username="${escapeHTML(user.username || "")}" data-user-profile-image="${escapeHTML(user.profile_image || "")}">
            ${adminAvatarMarkup(user, "conversation-avatar")}
            <span class="admin-conversation-copy"><span class="admin-conversation-top"><strong>${escapeHTML(name)}</strong><time>${escapeHTML(user.created_at ? formatNotificationDateTime(user.created_at) : "")}</time></span><span class="admin-conversation-subline"><span class="admin-role-badge role-${escapeHTML(String(user.role || "user").toLowerCase())}">${escapeHTML(roleLabel(user.role))}</span><small>${escapeHTML(preview.length > 62 ? `${preview.slice(0, 62)}…` : preview)}</small></span></span>
        </button>`;
    }).join("") || `<div class="users-search-prompt"><span aria-hidden="true">✉</span><p>${query ? "No conversations match this search." : "No conversations yet."}</p></div>`;
    bindAdminAvatarFallbacks(target);
}

async function openAdminConversation(otherUserId, name, role, username = "", profileImage = "") {
    const id = Number(otherUserId);
    if (!Number.isSafeInteger(id) || id < 1) return;
    activeAdminConversationId = id;
    document.querySelector(".admin-user-grid")?.classList.add("is-chat-open");
    document.getElementById("adminChatEmpty").hidden = true;
    document.getElementById("adminChatActive").hidden = false;
    document.getElementById("adminChatHeader").innerHTML = `<span class="admin-chat-person">${adminAvatarMarkup({ full_name: name || `User #${id}`, username, profile_image: profileImage })}<span class="admin-chat-person-copy"><strong>${escapeHTML(name || `User #${id}`)}</strong><small>${username ? `@${escapeHTML(username)} · ` : ""}${escapeHTML(role || "Registered user")}</small></span></span><button type="button" class="admin-chat-profile-button" data-admin-profile="${id}">View profile</button>`;
    bindAdminAvatarFallbacks(document.getElementById("adminChatHeader"));
    renderAdminConversations();
    await refreshAdminConversation(true);
}

async function refreshAdminConversation(forceScroll = false) {
    if (!activeAdminConversationId) return;
    try {
        const response = await fetch(`/api/messages/conversations/${activeAdminConversationId}`, { headers: { Accept: "application/json" } });
        const data = await response.json().catch(() => ({}));
        if (!response.ok || !data.success) throw new Error(data.message || "Unable to load messages.");
        const target = document.getElementById("adminChatMessages");
        const nearBottom = target.scrollHeight - target.scrollTop - target.clientHeight < 90;
        const locale = localStorage.getItem("civicfix-admin-language") === "bn" ? "bn-BD" : "en-GB";
        target.innerHTML = (data.messages || []).map(message => {
            const mine = Number(message.sender_id) === adminCurrentUserId;
            const sender = { full_name: message.sender_name || (mine ? "You" : "User"), role: message.sender_role, profile_image: message.sender_profile_image, institution_logo: message.sender_institution_logo, sender_institution_logo: message.sender_institution_logo };
            const imageMarkup = message.image_url
                ? `<a class="admin-chat-image-link" href="${escapeHTML(message.image_url)}" target="_blank" rel="noopener noreferrer"><img class="admin-chat-image" src="${escapeHTML(message.image_url)}" alt="Image shared in message" loading="lazy"></a>`
                : "";
            const textMarkup = message.message_text ? `<p>${escapeHTML(message.message_text)}</p>` : "";
            return `<article class="admin-chat-message ${mine ? "mine" : "theirs"}">${adminAvatarMarkup(sender, "admin-message-avatar")}<div class="admin-chat-message-content">${textMarkup}${imageMarkup}<time>${escapeHTML(formatNotificationDateTime(message.created_at))}</time></div></article>`;
        }).join("") || '<p class="empty-state">No messages yet. Say hello.</p>';
        if (forceScroll || nearBottom) target.scrollTop = target.scrollHeight;
    } catch (error) { showToast(error.message || "Unable to load messages.", "error"); }
}

async function openAdminUserProfile(userId) {
    const id = Number(userId);
    const dialog = document.getElementById("adminUserProfileDialog");
    const content = document.getElementById("adminUserProfileContent");
    if (!Number.isSafeInteger(id) || id < 1 || !dialog || !content) return;
    content.innerHTML = '<div class="users-search-prompt"><span class="users-loading-spinner" aria-hidden="true"></span><p>Loading account profile…</p></div>';
    if (!dialog.open) dialog.showModal();
    try {
        const response = await fetch(`/api/admin/users/${id}`, { headers: { Accept: "application/json" } });
        const data = await response.json().catch(() => ({}));
        if (!response.ok || !data.success || !data.profile) throw new Error(data.message || "Unable to load this account profile.");
        const profile = data.profile;
        document.getElementById("adminUserProfileTitle").textContent = displayUserName(profile);
        const details = [
            ["User ID", String(profile.user_id)],
            ["Username", profile.username ? `@${profile.username}` : "Not provided"],
            ["Email", profile.email || "Not provided"],
            ["Phone", profile.phone || "Not provided"],
            ["Account type", roleLabel(profile.role)],
            ["Account status", profile.account_status || "Unknown"],
            ["Institution", profile.institution_name || "Not linked"],
            ["Registered", profile.created_at ? formatNotificationDateTime(profile.created_at) : "Not available"],
            ["City", profile.city || "Not provided"],
            ["Reports submitted", Number(profile.report_count || 0).toLocaleString()]
        ];
        const reportsMarkup = (profile.reports || []).map(report => `<article class="admin-profile-report"><span>${escapeHTML(report.tracking_code || `CF-${report.report_id}`)}</span><strong>${escapeHTML(report.title || "Untitled report")}</strong><small>${escapeHTML(report.category || "Uncategorized")} · ${escapeHTML(String(report.status || "Unknown").replace(/_/g, " "))} · ${escapeHTML(formatNotificationDateTime(report.created_at))}</small></article>`).join("");
        const actionMarkup = (profile.account_actions || []).map(action => `<article class="admin-profile-action"><strong>${escapeHTML(String(action.action_type || "account action").replace(/_/g, " "))}</strong><time>${escapeHTML(formatNotificationDateTime(action.created_at))}</time><small>By ${escapeHTML(action.admin_name || "Administrator")}${action.reason ? ` · ${escapeHTML(action.reason)}` : ""}</small></article>`).join("");
        const accountControls = profile.can_manage_account
            ? `<div class="admin-profile-actions">${profile.can_message ? `<button type="button" class="action-btn forward-btn" data-admin-profile-message="${Number(profile.user_id)}" data-user-name="${escapeHTML(displayUserName(profile))}" data-user-role="${escapeHTML(roleLabel(profile.role))}" data-user-username="${escapeHTML(profile.username || "")}" data-user-profile-image="${escapeHTML(profile.profile_image || "")}">Message User</button>` : ""}${profile.account_status === "active" ? `<button type="button" class="action-btn user-block-btn" data-admin-block="${Number(profile.user_id)}">Block Account</button>` : profile.account_status === "blocked" ? `<button type="button" class="action-btn user-unblock-btn" data-admin-unblock="${Number(profile.user_id)}">Unblock Account</button>` : ""}${profile.can_deactivate_account && profile.account_status !== "inactive" ? `<button type="button" class="action-btn admin-deactivate-user-btn" data-admin-delete="${Number(profile.user_id)}" data-user-name="${escapeHTML(displayUserName(profile))}" data-user-username="${escapeHTML(profile.username || "")}">Delete Account</button>` : ""}</div>`
            : '<p class="admin-protected-account-note">This account is protected from administrative changes.</p>';
        content.innerHTML = `<div class="admin-profile-person">${adminAvatarMarkup(profile, "profile-large-avatar")}<div><strong>${escapeHTML(displayUserName(profile))}</strong><span class="admin-role-badge role-${escapeHTML(String(profile.role || "user").toLowerCase())}">${escapeHTML(roleLabel(profile.role))}</span></div></div>${accountControls}<section class="admin-profile-section"><h3>Profile overview</h3><div class="admin-profile-details">${details.map(([label, value]) => `<div><small>${escapeHTML(label)}</small><strong>${escapeHTML(value)}</strong></div>`).join("")}</div></section><section class="admin-profile-reports"><h3>Recent reports</h3>${reportsMarkup || '<p class="admin-profile-no-reports">No reports are available for this account.</p>'}</section><section class="admin-profile-activity"><h3>Account activity</h3>${actionMarkup || '<p class="admin-profile-no-reports">No administrative account actions are recorded.</p>'}</section>`;
        bindAdminAvatarFallbacks(content);
    } catch (error) {
        content.innerHTML = `<div class="users-search-prompt"><p>${escapeHTML(error.message || "Unable to load this account profile.")}</p></div>`;
    }
}

document.getElementById("adminUserSearch")?.addEventListener("input", () => {
    window.clearTimeout(adminUserSearchTimer);
    adminUserSearchTimer = window.setTimeout(searchAdminUsers, 250);
});
document.getElementById("adminUserRole")?.addEventListener("change", searchAdminUsers);
document.getElementById("adminUserStatus")?.addEventListener("change", searchAdminUsers);
document.getElementById("adminUserInstitution")?.addEventListener("change", searchAdminUsers);
document.getElementById("adminUserSort")?.addEventListener("change", searchAdminUsers);
document.getElementById("refreshAdminUsers")?.addEventListener("click", async event => {
    const button = event.currentTarget;
    button.disabled = true;
    button.classList.add("is-refreshing");
    try { await Promise.all([loadAdminUserInstitutionFilters(), searchAdminUsers()]); }
    finally { button.disabled = false; button.classList.remove("is-refreshing"); }
});
document.getElementById("adminConversationSearch")?.addEventListener("input", renderAdminConversations);
document.getElementById("refreshAdminConversations")?.addEventListener("click", async event => {
    const button = event.currentTarget;
    button.disabled = true;
    button.classList.add("is-refreshing");
    await loadAdminConversations();
    button.disabled = false;
    button.classList.remove("is-refreshing");
});
document.getElementById("adminChatBack")?.addEventListener("click", () => document.querySelector(".admin-user-grid")?.classList.remove("is-chat-open"));
document.getElementById("refreshAdminNotifications")?.addEventListener("click", loadAdminNotifications);
document.getElementById("adminChatForm")?.addEventListener("submit", async event => {
    event.preventDefault();
    if (!activeAdminConversationId) return;
    const input = document.getElementById("adminChatInput");
    const message = input.value.trim();
    if (!message) { showToast("Write a message before sending.", "error"); input.focus(); return; }
    const sendButton = event.currentTarget.querySelector(".admin-chat-send");
    if (sendButton) { sendButton.disabled = true; sendButton.classList.add("is-sending"); }
    try {
        const response = await fetch(`/api/messages/conversations/${activeAdminConversationId}`, { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ message }) });
        const data = await response.json().catch(() => ({}));
        if (!response.ok || !data.success) throw new Error(data.message || "Unable to send message.");
        input.value = "";
        await Promise.all([refreshAdminConversation(true), loadAdminConversations()]);
        showToast("Message sent.");
    } catch (error) { showToast(error.message || "Unable to send message.", "error"); }
    finally { if (sendButton) { sendButton.disabled = false; sendButton.classList.remove("is-sending"); } }
});
document.getElementById("adminChatInput")?.addEventListener("keydown", event => {
    if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
        event.preventDefault();
        event.currentTarget.form?.requestSubmit();
    }
});
document.getElementById("closeAdminUserProfile")?.addEventListener("click", () => document.getElementById("adminUserProfileDialog")?.close());
document.getElementById("adminUserProfileDialog")?.addEventListener("click", event => {
    if (event.target === event.currentTarget) event.currentTarget.close();
});
document.getElementById("closeAdminUserDelete")?.addEventListener("click", () => document.getElementById("adminUserDeleteDialog")?.close());
document.getElementById("cancelAdminUserDelete")?.addEventListener("click", () => document.getElementById("adminUserDeleteDialog")?.close());
document.getElementById("adminUserDeleteDialog")?.addEventListener("click", event => {
    if (event.target === event.currentTarget) event.currentTarget.close();
});
document.getElementById("adminUserDeleteForm")?.addEventListener("submit", async event => {
    event.preventDefault();
    const userId = Number(pendingAdminDeleteUserId);
    const reasonInput = document.getElementById("adminUserDeleteReason");
    const confirmInput = document.getElementById("adminUserDeleteConfirm");
    const submitButton = document.getElementById("confirmAdminUserDelete");
    if (!Number.isSafeInteger(userId) || userId < 1 || !confirmInput.checked || reasonInput.value.trim().length < 3) {
        showToast("Confirm deactivation and provide a reason.", "error");
        return;
    }
    submitButton.disabled = true;
    try {
        const response = await fetch(`/api/admin/users/${userId}`, {
            method: "DELETE",
            headers: { "Content-Type": "application/json", Accept: "application/json" },
            body: JSON.stringify({ reason: reasonInput.value.trim() })
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok || !data.success) throw new Error(data.message || "Unable to deactivate this account.");
        document.getElementById("adminUserDeleteDialog").close();
        document.getElementById("adminUserProfileDialog").close();
        pendingAdminDeleteUserId = null;
        event.currentTarget.reset();
        await Promise.all([searchAdminUsers(), loadAdminConversations()]);
        showToast(data.message || "Account deactivated.");
    } catch (error) {
        showToast(error.message || "Unable to deactivate this account.", "error");
    } finally { submitButton.disabled = false; }
});

document.addEventListener("click", async event => {
    const readNotification = event.target.closest("[data-admin-notification-read]");
    if (readNotification) {
        try {
            const response = await fetch(`/api/notifications/${Number(readNotification.dataset.adminNotificationRead)}/read`, { method: "POST", headers: { Accept: "application/json" } });
            const data = await response.json().catch(() => ({}));
            if (!response.ok || !data.success) throw new Error(data.message || "Unable to mark this notification read.");
            await loadAdminNotifications();
        } catch (error) { showToast(error.message || "Unable to update notification.", "error"); }
        return;
    }
    const moreUsersButton = event.target.closest("#loadMoreAdminUsers");
    if (moreUsersButton) { await searchAdminUsers(true); return; }
    const profileButton = event.target.closest("[data-admin-profile]");
    if (profileButton) { await openAdminUserProfile(profileButton.dataset.adminProfile); return; }
    const profileMessageButton = event.target.closest("[data-admin-profile-message]");
    if (profileMessageButton) {
        document.getElementById("adminUserProfileDialog")?.close();
        await openAdminConversation(profileMessageButton.dataset.adminProfileMessage, profileMessageButton.dataset.userName, profileMessageButton.dataset.userRole, profileMessageButton.dataset.userUsername, profileMessageButton.dataset.userProfileImage);
        return;
    }
    const deleteUserButton = event.target.closest("[data-admin-delete]");
    if (deleteUserButton) {
        pendingAdminDeleteUserId = Number(deleteUserButton.dataset.adminDelete);
        const identity = [deleteUserButton.dataset.userName, deleteUserButton.dataset.userUsername ? `@${deleteUserButton.dataset.userUsername}` : ""].filter(Boolean).join(" · ");
        document.getElementById("adminDeleteAccountIdentity").textContent = identity;
        document.getElementById("adminUserDeleteReason").value = "";
        document.getElementById("adminUserDeleteConfirm").checked = false;
        document.getElementById("adminUserDeleteDialog").showModal();
        return;
    }
    const userButton = event.target.closest("[data-admin-message]");
    if (userButton) {
        await openAdminConversation(userButton.dataset.adminMessage, userButton.dataset.userName, userButton.dataset.userRole, userButton.dataset.userUsername, userButton.dataset.userProfileImage);
        return;
    }
    const blockButton = event.target.closest("[data-admin-block]");
    const unblockButton = event.target.closest("[data-admin-unblock]");
    if (blockButton || unblockButton) {
        const button = blockButton || unblockButton;
        const blocked = Boolean(blockButton);
        const reasonPrompt = window.civicAdminLanguage === "bn" ? "অ্যাকাউন্টটি ব্লক করার কারণ লিখুন:" : "Reason for blocking this account:";
        const reason = blocked ? window.prompt(reasonPrompt, "")?.trim() || "" : "";
        if (blocked && !reason) return showToast("Provide a reason before blocking an account.", "error");
        const confirmation = blocked
            ? `${window.civicAdminLanguage === "bn" ? "এই কারণে অ্যাকাউন্টটি ব্লক করবেন?" : "Block this account for the following reason?"}\n\n${reason}`
            : (window.civicAdminLanguage === "bn" ? "এই অ্যাকাউন্ট আনব্লক করে প্রবেশাধিকার ফিরিয়ে দেবেন?" : "Unblock this account and restore access?");
        if (!window.confirm(confirmation)) return;
        const targetUserId = Number(button.dataset.adminBlock || button.dataset.adminUnblock);
        try {
            const response = await fetch(`/api/admin/users/${targetUserId}/block`, { method: "PATCH", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ blocked, reason }) });
            const data = await response.json().catch(() => ({}));
            if (!response.ok || !data.success) throw new Error(data.message || "Unable to update account status.");
            await searchAdminUsers();
            if (document.getElementById("adminUserProfileDialog")?.open) await openAdminUserProfile(targetUserId);
            await loadAdminConversations();
            showToast(data.message);
        } catch (error) { showToast(error.message || "Unable to update account status.", "error"); }
    }
});

document.getElementById("announcementAudience")?.addEventListener("change", event => {
    const enabled = event.target.value === "user";
    document.getElementById("announcementInstitutionFields").hidden = event.target.value !== "institution";
    document.getElementById("specificRecipientFields").hidden = !enabled;
    if (event.target.value !== "institution") document.getElementById("announcementInstitutionSelect").value = "";
    if (!enabled) {
        document.getElementById("announcementRecipientId").value = "";
        document.getElementById("announcementRecipientChoice").textContent = "Choose an active recipient.";
    }
});
document.getElementById("institutionDirectoryFilter")?.addEventListener("change", event => {
    document.querySelectorAll("#institutionGrid .institution-item").forEach(item => {
        item.hidden = Boolean(event.target.value && item.dataset.institutionId !== event.target.value);
    });
    updateInstitutionDirectoryCount();
});
function updateInstitutionDirectoryCount() {
    const count = document.getElementById("institutionDirectoryCount");
    if (!count) return;
    const cards = [...document.querySelectorAll("#institutionGrid .institution-item")];
    const shown = cards.filter(item => !item.hidden).length;
    count.textContent = document.getElementById("institutionDirectoryFilter")?.value
        ? `Showing ${shown} of ${cards.length} institutions`
        : `${cards.length} institution${cards.length === 1 ? "" : "s"}`;
}
document.getElementById("announcementInstitutionSelect")?.addEventListener("change", event => {
    const recipientId = event.target.value;
    document.getElementById("announcementRecipientId").value = recipientId;
    document.getElementById("announcementRecipientRoleValue").value = "institution";
    document.getElementById("announcementRecipientChoice").textContent = recipientId
        ? `Selected institution account: ${event.target.selectedOptions[0].textContent}`
        : "This announcement will go to all institution users.";
});
document.getElementById("announcementRecipientRole")?.addEventListener("change", event => {
    document.getElementById("announcementRecipientRoleValue").value = event.target.value;
    document.getElementById("announcementRecipientId").value = "";
    document.getElementById("announcementRecipientChoice").textContent = "Choose an active recipient.";
    document.getElementById("announcementRecipientSearch").dispatchEvent(new Event("input"));
});
document.getElementById("announcementRecipientSearch")?.addEventListener("input", event => {
    window.clearTimeout(announcementSearchTimer);
    announcementSearchTimer = window.setTimeout(async () => {
        const query = event.target.value.trim();
        const results = document.getElementById("announcementRecipientResults");
        if (query.length < 2) { results.innerHTML = ""; return; }
        try {
            const role = document.getElementById("announcementRecipientRole").value;
            const response = await fetch(`/api/admin/users?q=${encodeURIComponent(query)}&role=${encodeURIComponent(role)}`, { headers: { Accept: "application/json" } });
            const data = await response.json().catch(() => ({}));
            if (!response.ok || !data.success) throw new Error(data.message || "Unable to search recipients.");
            results.innerHTML = (data.users || []).filter(user => user.account_status === "active").map(user => `<button type="button" data-select-announcement-user="${Number(user.user_id)}" data-user-name="${escapeHTML(displayUserName(user))}">@${escapeHTML(user.username || "user")} · ${escapeHTML(displayUserName(user))}</button>`).join("") || '<small>No active recipient found.</small>';
        } catch (error) { results.textContent = error.message || "Unable to search recipients."; }
    }, 250);
});
document.addEventListener("click", event => {
    const recipient = event.target.closest("[data-select-announcement-user]");
    if (!recipient) return;
    document.getElementById("announcementRecipientId").value = recipient.dataset.selectAnnouncementUser;
    document.getElementById("announcementRecipientChoice").textContent = `Selected: ${recipient.dataset.userName}`;
    document.getElementById("announcementRecipientResults").innerHTML = "";
});

document.getElementById("announcementForm")?.addEventListener("submit", async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const payload = Object.fromEntries(new FormData(form));
    if (payload.audience === "institution" && payload.recipientUserId) {
        payload.audience = "user";
        payload.recipientRole = "institution";
    }
    try {
        const response = await fetch("/api/admin/announcements", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify(payload) });
        const data = await response.json().catch(() => ({}));
        if (!response.ok || !data.success) throw new Error(data.message || "Unable to publish announcement.");
        form.reset();
        document.getElementById("announcementAudience").dispatchEvent(new Event("change"));
        await loadAdminAnnouncements();
        showToast("Announcement published.");
    } catch (error) { showToast(error instanceof Error ? error.message : "Unable to publish announcement.", "error"); }
});

/* ==========================================
   22. INITIALIZE ADMIN DASHBOARD
========================================== */

async function initializeDashboard() {

    const response = await fetch("/api/auth/me", { headers: { Accept: "application/json" } });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.success || data.user?.role !== "admin") {
        window.location.replace("/login.html?role=admin");
        return;
    }

    const adminName = data.user.full_name || "Administrator";
    adminCurrentUserId = Number(data.user.user_id);
    document.querySelector(".admin-profile strong").textContent = adminName;
    const welcome = document.querySelector(".welcome-area h1");
    if (welcome) welcome.textContent = `Welcome back, ${adminName}`;

    await loadReports();
    await Promise.all([loadInstitutions(), loadActivities(), loadDuplicateDashboard(), loadAdminAnnouncements(), loadAdminConversations(), loadAdminNotifications(), loadAdminUserInstitutionFilters(), searchAdminUsers(), refreshAdminSystemStatus()]);
    startAdminNotificationPolling();
    window.setInterval(() => {
        if (activeAdminConversationId) refreshAdminConversation();
        loadAdminConversations();
    }, 20000);
    console.log("Civic Fix Admin Dashboard connected.");

}


initializeDashboard();


document.getElementById("clearAnnouncementFilters")?.addEventListener("click", () => {
    for (const id of ["announcementSearch", "announcementDateFrom", "announcementDateTo"]) document.getElementById(id).value = "";
    document.getElementById("announcementAudienceFilter").value = "all";
    document.getElementById("announcementSort").value = "newest";
    renderAdminAnnouncements();
});
