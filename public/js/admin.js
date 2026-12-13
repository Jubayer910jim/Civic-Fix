/* ==========================================
   CIVIC FIX - ADMIN DASHBOARD JAVASCRIPT
   Connected to MySQL Database
========================================== */


/* ==========================================
   1. REPORT DATA
========================================== */

// Reports will now come from the MySQL database.

let reports = [];

let activities = [];

let selectedReportId = null;
let aiAnalysisRefreshTimer = null;
let aiAnalysisPollAttempts = 0;
let aiAnalysisPollReportId = null;
let duplicateDashboard = { suggestions: [], groups: [] };
let adminUserSearchTimer = null;
let announcementSearchTimer = null;
let adminCurrentUserId = null;
let activeAdminConversationId = null;
let adminNotificationPollTimer = null;
let previousAdminUnreadCount = null;
let adminNotificationCountRequestActive = false;


/* ==========================================
   2. GET HTML ELEMENTS
========================================== */

const reportsTableBody = document.getElementById("reportsTableBody");

const recentReportsBody = document.getElementById("recentReportsBody");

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

        year: "numeric"

    });

}

function formatNotificationDateTime(dateValue) {
    if (!dateValue) return "";
    const date = new Date(dateValue);
    if (Number.isNaN(date.getTime())) return "";
    const locale = localStorage.getItem("civicfix-admin-language") === "bn" ? "bn-BD" : "en-BD";
    return `${date.toLocaleDateString(locale, { day: "2-digit", month: "short", year: "numeric" })} · ${date.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" })}`;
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
        const institutionLogo = name => {
            const value = String(name || "").toLowerCase();
            if (value.includes("wasa") || value.includes("water supply")) return "https://commons.wikimedia.org/wiki/Special:FilePath/Seal_of_Dhaka_Water_Supply_and_Sewerage_Authority.svg";
            if (value.includes("city corporation") || value.includes("corporation") || value.includes("dncc") || value.includes("dscc")) return "https://erevenue.dncc.gov.bd/images/logo_TL_Print.png";
            if (value.includes("polli") || value.includes("palli") || value.includes("bidyut") || value.includes("biddut")) return "https://www.tbsnews.net/sites/default/files/styles/author/public/organization/logo/bangladesh_rural_electrification_board.jpg";
            return "";
        };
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
            const logoUrl = institutionLogo(institution.institution_name);
            item.innerHTML = `<div class="institution-icon">${logoUrl ? `<img src="${logoUrl}" alt="${escapeHTML(institution.institution_name)} logo" loading="lazy" referrerpolicy="no-referrer">` : `<span aria-hidden="true">${fallbackIcons[index % fallbackIcons.length]}</span>`}</div><div class="institution-item-copy"><strong>${escapeHTML(institution.institution_name)}</strong><small>Available for report assignment</small></div>`;
            const metrics = document.createElement("div");
            metrics.className = "institution-report-counts";
            const reportListMarkup = reports => reports.length
                ? `<ul>${reports.slice(0, 30).map(report => `<li><strong>${escapeHTML(report.tracking_code)}</strong><span>${escapeHTML(report.title || "Untitled report")}</span><small>${escapeHTML(formatStatus(report.status))}${report.priority ? ` · ${escapeHTML(formatPriority(report.priority))}` : ""}</small></li>`).join("")}</ul>`
                : `<p>No reports in this list.</p>`;
            const forwardedReports = Array.isArray(institution.forwarded_reports) ? institution.forwarded_reports : [];
            const completedReports = Array.isArray(institution.completed_reports) ? institution.completed_reports : [];
            metrics.innerHTML = `<span><b>${Number(institution.reports_forwarded || 0).toLocaleString()}</b> Reports forwarded</span><details><summary>Forwarded reports (${Number(institution.reports_forwarded || 0).toLocaleString()})</summary>${reportListMarkup(forwardedReports)}</details><span><b>${Number(institution.reports_completed || 0).toLocaleString()}</b> Completed</span><details><summary>Completed reports (${Number(institution.reports_completed || 0).toLocaleString()})</summary>${reportListMarkup(completedReports)}</details>`;
            item.querySelector(".institution-item-copy").appendChild(metrics);
            const logo = item.querySelector(".institution-icon img");
            logo?.addEventListener("error", () => { item.querySelector(".institution-icon").innerHTML = `<span aria-hidden="true">${fallbackIcons[index % fallbackIcons.length]}</span>`; }, { once: true });
            grid.appendChild(item);
        });
        if (!data.institutions?.length) grid.textContent = "No institutions have been added to the database yet.";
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

    const total = reports.length;


    const pending = reports.filter(function (report) {

        return report.status === "Pending Review";

    }).length;


    const forwarded = reports.filter(function (report) {

        return report.status === "Forwarded" ||
               report.status === "In Progress";

    }).length;


    const flagged = reports.filter(function (report) {

        return report.flag !== "None" &&
               report.status !== "Rejected" &&
               report.status !== "Closed";

    }).length;


    document.getElementById("totalReports").textContent = total;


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

    if (status === "Forwarded" ||
        status === "In Progress" ||
        status === "Resolved" ||
        status === "Closed") {

        return "status-forwarded";

    }


    if (status === "Rejected") {

        return "status-rejected";

    }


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
            report.status === selectedStatus ||
            (selectedStatus === "Forwarded" && report.status === "In Progress");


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

    recentReportsBody.innerHTML = "";


    const recentReports = reports.slice(0, 5);


    recentReports.forEach(function (report) {

        const row = document.createElement("tr");

        const flagText = report.flag === "None" ? "—" : report.flag;

        row.innerHTML = `

            <td>
                <span class="report-id">
                    ${escapeHTML(report.id)}
                </span>
            </td>

            <td>${escapeHTML(report.issue)}</td>

            <td>
                <span class="priority ${getPriorityClass(report.priority)}">
                    ${escapeHTML(report.priority)}
                </span>
            </td>

            <td>${report.confidence === null ? '<span class="confidence confidence-none">—</span>' : `<span class="confidence ${getConfidenceClass(report.confidence)}" title="${confidenceLabel(report.confidence)}">${report.confidence}%</span>`}</td>

            <td>${escapeHTML(flagText)}</td>

            <td>${escapeHTML(report.aiInstitution)}</td>

            <td>
                <span class="status ${getStatusClass(report.status)}">
                    ${escapeHTML(report.status)}
                </span>
            </td>

            <td>
                <button class="view-btn"
                        data-report-id="${escapeHTML(report.id)}">
                    View
                </button>
            </td>

        `;


        recentReportsBody.appendChild(row);

    });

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


    suspiciousList.innerHTML = "";


    const suspiciousReports = reports.filter(function (report) {

        return report.flag !== "None" &&
               report.status !== "Rejected" &&
               report.status !== "Closed";

    });


    if (suspiciousReports.length === 0) {

        suspiciousList.innerHTML =
            "<p>No suspicious reports currently require review.</p>";

        return;

    }


    suspiciousReports.forEach(function (report) {

        const item = document.createElement("div");


        item.className = "suspicious-item";


        item.innerHTML = `

            <div>

                <h4>${escapeHTML(report.issue)}</h4>

                <p>
                    ${escapeHTML(report.id)} ·
                    ${escapeHTML(report.flag)} ·
                    ${escapeHTML(report.citizen)}
                </p>

            </div>

            <button data-report-id="${escapeHTML(report.id)}">
                Inspect Report
            </button>

        `;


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

        suggestionsElement.replaceChildren();
        if (!duplicateDashboard.suggestions.length) {
            suggestionsElement.innerHTML = '<p class="empty-state">No AI duplicate suggestions need review.</p>';
        } else {
            suggestionsElement.innerHTML = duplicateDashboard.suggestions.map(item => `
                <article class="duplicate-review-card">
                    <div class="duplicate-pair">
                        <section>
                            <span class="duplicate-report-id">${escapeHTML(item.tracking_code)}</span>
                            <h4>${escapeHTML(item.title || "Untitled report")}</h4>
                            <p>${escapeHTML(item.category || "Uncategorized")} · ${escapeHTML(item.location || "Location not provided")}</p>
                            <p class="duplicate-description">${escapeHTML(item.description || "No description provided.")}</p>
                        </section>
                        <span class="duplicate-link-mark" aria-label="Possible duplicate">↔</span>
                        <section>
                            <span class="duplicate-report-id">${escapeHTML(item.candidate_tracking_code)}</span>
                            <h4>${escapeHTML(item.candidate_title || "Untitled report")}</h4>
                            <p>${escapeHTML(item.candidate_category || "Uncategorized")} · ${escapeHTML(item.candidate_location || "Location not provided")}</p>
                            <p class="duplicate-description">${escapeHTML(item.candidate_description || "No description provided.")}</p>
                        </section>
                    </div>
                    <p class="duplicate-reason"><strong>AI assessment:</strong> ${escapeHTML(item.explanation || "The reports appear similar.")} <span>Classification confidence: ${item.confidence_score == null ? "Not available" : `${escapeHTML(item.confidence_score)}%`}</span></p>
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
        const time = created ? new Date(created).toLocaleString(locale) : "";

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

document.getElementById("refreshAdmin").addEventListener("click", async event => {
    const button = event.currentTarget;
    button.disabled = true;
    button.classList.add("is-refreshing");
    const results = await Promise.all([loadReports(), loadInstitutions(), loadActivities(), loadDuplicateDashboard()]);
    button.disabled = false;
    button.classList.remove("is-refreshing");
    showToast(results.every(Boolean) ? "Dashboard data refreshed." : "Some dashboard data could not be refreshed.", results.every(Boolean) ? "success" : "error");
});

document.getElementById("adminLogout").addEventListener("click", async event => {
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
    "dashboard", "reports", "ai-review", "suspicious", "duplicates", "activity",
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

    // AI Review and Institution Directory live inside the dashboard markup.
    // Hide siblings along the path so each still behaves like its own page.
    if (target !== page) {
        let child = target;
        while (child && child !== page) {
            const parent = child.parentElement;
            if (!parent) break;
            for (const sibling of parent.children) {
                if (sibling !== child) sibling.classList.add("admin-nav-focus-hidden");
            }
            child = parent;
        }
    }

    document.querySelectorAll(".nav-link").forEach(link => {
        const active = link.getAttribute("href") === `#${targetId}`;
        link.classList.toggle("active", active);
        if (active) link.setAttribute("aria-current", "page");
        else link.removeAttribute("aria-current");
    });
    sidebar.classList.remove("open");
    if (targetId === "admin-notifications") loadAdminNotifications();
}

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
        container.innerHTML = (data.announcements || []).map(item => `<article class="admin-announcement-item"><strong>${escapeHTML(item.title)}</strong><p>${escapeHTML(item.message)}</p><small>${escapeHTML(item.audience === "user" ? `To ${item.recipient_name || item.recipient_username || "selected account"}` : item.audience)} · ${escapeHTML(formatDate(item.created_at))}</small></article>`).join("") || `<p class="empty-state">No announcements published yet.</p>`;
    } catch (error) { container.textContent = error instanceof Error ? error.message : "Unable to load announcements."; }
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
        container.innerHTML = items.map(item => `<article class="admin-announcement-item ${item.is_read ? "read" : "unread"}"><strong>${escapeHTML(item.title || "Civic Fix update")}</strong><p>${escapeHTML(item.message || "")}</p><small>${escapeHTML(item.sender_name || "Civic Fix Admin")}</small><time class="admin-notification-timestamp">${escapeHTML(formatNotificationDateTime(item.created_at))}</time>${item.is_read ? `<span class="admin-notification-read-label">Read</span>` : `<button type="button" class="action-btn" data-admin-notification-read="${Number(item.announcement_id)}">Mark read</button>`}</article>`).join("") || '<p class="empty-state">No notifications for this account.</p>';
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

async function searchAdminUsers() {
    const query = document.getElementById("adminUserSearch").value.trim();
    const target = document.getElementById("adminUserResults");
    if (query.length < 2) { target.innerHTML = '<p class="empty-state">Type at least 2 characters.</p>'; return; }
    try {
        const role = document.getElementById("adminUserRole").value;
        const response = await fetch(`/api/admin/users?q=${encodeURIComponent(query)}${role ? `&role=${encodeURIComponent(role)}` : ""}`, { headers: { Accept: "application/json" } });
        const data = await response.json().catch(() => ({}));
        if (!response.ok || !data.success) throw new Error(data.message || "Unable to search accounts.");
        target.innerHTML = (data.users || []).map(user => `<article class="admin-user-result"><div class="admin-user-result-copy"><strong>${escapeHTML(displayUserName(user))}</strong><small>@${escapeHTML(user.username || "user")} · ${escapeHTML(user.role)} · ${escapeHTML(user.account_status)}</small></div><div class="admin-user-actions">${user.can_message ? `<button class="action-btn" data-admin-message="${Number(user.user_id)}" data-user-name="${escapeHTML(displayUserName(user))}" data-user-role="${escapeHTML(user.role)}">Message</button>` : ""}${user.account_status === "blocked" ? `<button class="action-btn user-unblock-btn" data-admin-unblock="${Number(user.user_id)}">Unblock</button>` : user.account_status === "active" ? `<button class="action-btn user-block-btn" data-admin-block="${Number(user.user_id)}">Block</button>` : ""}</div></article>`).join("") || '<p class="empty-state">No accounts matched this search.</p>';
    } catch (error) { target.innerHTML = `<p class="empty-state">${escapeHTML(error.message || "Unable to search accounts.")}</p>`; }
}

async function loadAdminConversations() {
    const target = document.getElementById("adminConversationList");
    if (!target) return;
    try {
        const response = await fetch("/api/messages/conversations", { headers: { Accept: "application/json" } });
        const data = await response.json().catch(() => ({}));
        if (!response.ok || !data.success) throw new Error(data.message || "Unable to load conversations.");
        const items = data.conversations || [];
        target.innerHTML = items.map(user => `<button type="button" class="admin-conversation-row" data-admin-message="${Number(user.other_user_id || user.user_id)}" data-user-name="${escapeHTML(displayUserName(user))}" data-user-role="${escapeHTML(user.role || "user")}"><strong>${escapeHTML(displayUserName(user))}</strong><small>${escapeHTML(user.role || "user")} · ${escapeHTML(user.message_text || "Open conversation")}</small></button>`).join("") || '<p class="empty-state">No conversations yet.</p>';
    } catch (error) { target.innerHTML = `<p class="empty-state">${escapeHTML(error.message || "Unable to load conversations.")}</p>`; }
}

async function openAdminConversation(otherUserId, name, role) {
    const id = Number(otherUserId);
    if (!Number.isSafeInteger(id) || id < 1) return;
    activeAdminConversationId = id;
    document.getElementById("adminChatEmpty").hidden = true;
    document.getElementById("adminChatActive").hidden = false;
    document.getElementById("adminChatHeader").innerHTML = `<strong>${escapeHTML(name || `User #${id}`)}</strong><small>${escapeHTML(role || "user")}</small>`;
    await refreshAdminConversation();
}

async function refreshAdminConversation() {
    if (!activeAdminConversationId) return;
    try {
        const response = await fetch(`/api/messages/conversations/${activeAdminConversationId}`, { headers: { Accept: "application/json" } });
        const data = await response.json().catch(() => ({}));
        if (!response.ok || !data.success) throw new Error(data.message || "Unable to load messages.");
        const target = document.getElementById("adminChatMessages");
        const locale = localStorage.getItem("civicfix-admin-language") === "bn" ? "bn-BD" : "en-GB";
        target.innerHTML = (data.messages || []).map(message => `<article class="admin-chat-message ${Number(message.sender_id) === adminCurrentUserId ? "mine" : "theirs"}"><p>${escapeHTML(message.message_text)}</p><time>${escapeHTML(new Date(message.created_at).toLocaleString(locale))}</time></article>`).join("") || '<p class="empty-state">No messages yet. Say hello.</p>';
        target.scrollTop = target.scrollHeight;
    } catch (error) { showToast(error.message || "Unable to load messages.", "error"); }
}

document.getElementById("adminUserSearch")?.addEventListener("input", () => {
    window.clearTimeout(adminUserSearchTimer);
    adminUserSearchTimer = window.setTimeout(searchAdminUsers, 250);
});
document.getElementById("adminUserRole")?.addEventListener("change", searchAdminUsers);
document.getElementById("refreshAdminConversations")?.addEventListener("click", loadAdminConversations);
document.getElementById("refreshAdminNotifications")?.addEventListener("click", loadAdminNotifications);
document.getElementById("adminChatForm")?.addEventListener("submit", async event => {
    event.preventDefault();
    if (!activeAdminConversationId) return;
    const input = document.getElementById("adminChatInput");
    const message = input.value.trim();
    if (!message) return;
    try {
        const response = await fetch(`/api/messages/conversations/${activeAdminConversationId}`, { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ message }) });
        const data = await response.json().catch(() => ({}));
        if (!response.ok || !data.success) throw new Error(data.message || "Unable to send message.");
        input.value = "";
        await Promise.all([refreshAdminConversation(), loadAdminConversations()]);
    } catch (error) { showToast(error.message || "Unable to send message.", "error"); }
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
    const userButton = event.target.closest("[data-admin-message]");
    if (userButton) {
        await openAdminConversation(userButton.dataset.adminMessage, userButton.dataset.userName, userButton.dataset.userRole);
        document.getElementById("adminChatActive").scrollIntoView({ behavior: "smooth", block: "nearest" });
        return;
    }
    const blockButton = event.target.closest("[data-admin-block]");
    const unblockButton = event.target.closest("[data-admin-unblock]");
    if (blockButton || unblockButton) {
        const button = blockButton || unblockButton;
        const blocked = Boolean(blockButton);
        const reason = blocked ? window.prompt("Reason for blocking this account:", "")?.trim() || "" : "";
        if (blocked && !reason) return showToast("Provide a reason before blocking an account.", "error");
        if (!blocked && !window.confirm("Unblock this account and restore access?")) return;
        try {
            const response = await fetch(`/api/admin/users/${Number(button.dataset.adminBlock || button.dataset.adminUnblock)}/block`, { method: "PATCH", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ blocked, reason }) });
            const data = await response.json().catch(() => ({}));
            if (!response.ok || !data.success) throw new Error(data.message || "Unable to update account status.");
            await searchAdminUsers();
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
    await Promise.all([loadInstitutions(), loadActivities(), loadDuplicateDashboard(), loadAdminAnnouncements(), loadAdminConversations(), loadAdminNotifications()]);
    startAdminNotificationPolling();
    window.setInterval(() => {
        if (activeAdminConversationId) refreshAdminConversation();
        loadAdminConversations();
    }, 20000);
    console.log("Civic Fix Admin Dashboard connected.");

}


initializeDashboard();
