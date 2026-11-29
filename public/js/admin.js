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
    if (databaseReport.confirmed_duplicate_group_id) {
        flags.push(`Confirmed Duplicate Group ${databaseReport.confirmed_duplicate_group_id}`);
    } else if (Number(databaseReport.is_possible_duplicate) === 1) {
        flags.push("Possible Duplicate");
    }
    const confidenceScore = databaseReport.confidence_score === null || databaseReport.confidence_score === undefined || databaseReport.confidence_score === ""
        ? null : Number(databaseReport.confidence_score);
    if (Number.isFinite(confidenceScore) && confidenceScore < 50) flags.push("Low confidence (<50%)");
    const flag = flags.length ? flags.join(" · ") : "None";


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


        category: databaseReport.ai_suggested_category ||
                  databaseReport.category_name ||
                  "Uncategorized",


        priority: formatPriority(priority),


        flag: flag,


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


        aiExplanation: databaseReport.ai_explanation ||
                       "AI analysis is not available yet.",
        aiError: databaseReport.ai_error_message || "",

        imageAnalysisSummary: databaseReport.image_analysis_summary || "",
        imageOverallRelevance: databaseReport.image_overall_relevance,

        analysisStatus: databaseReport.ai_analysis_status || databaseReport.analysis_status || "not_analyzed",


        institution: databaseReport.institution_name || "",
        suggestedInstitution: databaseReport.ai_suggested_institution_name || "",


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
        const icons = ["🏙️", "💧", "⚡", "🏢"];
        (data.institutions || []).forEach((institution, index) => {
            const option = document.createElement("option");
            option.value = institution.institution_name;
            option.textContent = institution.institution_name;
            institutionSelect.appendChild(option);

            const item = document.createElement("div");
            item.className = "institution-item";
            item.innerHTML = `<div class="institution-icon">${icons[index % icons.length]}</div><div><strong>${escapeHTML(institution.institution_name)}</strong><small>Available for report assignment</small></div>`;
            grid.appendChild(item);
        });
        if (!data.institutions?.length) grid.textContent = "No institutions have been added to the database yet.";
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


        const matchesStatus =

            selectedStatus === "all" ||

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


    document.getElementById("modalCategory").textContent =
        report.category;


    document.getElementById("modalPriority").textContent =
        report.priority;


    document.getElementById("modalConfidence").textContent =
        report.confidence === null ? "Not analyzed" : `${report.confidence}% · ${confidenceLabel(report.confidence)}`;


    document.getElementById("modalFlag").textContent =
        report.flag;

    document.getElementById("modalSuggestedInstitution").textContent =
        report.suggestedInstitution || "No suggestion";


    document.getElementById("modalAIExplanation").textContent =
        report.aiExplanation;

    const imageAnalysis = document.getElementById("modalImageAnalysis");
    const relevance = report.imageOverallRelevance === null || report.imageOverallRelevance === undefined
        ? "" : ` Photo relevance estimate: ${report.imageOverallRelevance}%.`;
    imageAnalysis.textContent = report.imageAnalysisSummary ? `Photo analysis: ${report.imageAnalysisSummary}${relevance}` : "";
    imageAnalysis.hidden = !report.imageAnalysisSummary;

    const aiStatusLabels = {
        pending: "AI analysis is running…",
        complete: "AI analysis complete. Review these suggestions before acting.",
        failed: report.aiError ? `AI analysis failed: ${report.aiError}` : "AI analysis failed. Check the server key, quota, and logs, then retry.",
        not_analyzed: "Analysis has not run yet."
    };
    document.getElementById("modalAIStatus").textContent = report.analysisStatus === "failed"
        ? aiStatusLabels.failed
        : aiStatusLabels[report.analysisStatus] || "AI analysis status is unavailable.";
    analyzeReportButton.textContent = report.analysisStatus === "pending"
        ? "Analysis running…" : report.analysisStatus === "complete" ? "Re-analyze report" : report.analysisStatus === "failed" ? "Retry AI analysis" : "Analyze report with AI";
    analyzeReportButton.disabled = report.analysisStatus === "pending";


    institutionSelect.value = report.institution || "";
    statusSelect.value = report.statusValue;
    institutionSelect.disabled = false;
    institutionSelect.required = report.statusValue === "forwarded";
    const rejectButton = document.getElementById("rejectBtn");
    rejectButton.disabled = false;
    rejectButton.textContent = "Reject Report";
    saveStatusButton.disabled = false;
    saveStatusButton.textContent = "Save status";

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
            analyzeReportButton.textContent = "Retry AI analysis";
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
    const institution = institutionSelect.value;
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
            body: JSON.stringify({ status, institution: status === "forwarded" ? institution : undefined })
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
    analyzeReportButton.textContent = "Starting analysis…";
    try {
        const response = await fetch(`/api/admin/reports/${encodeURIComponent(selectedReport.databaseId)}/analyze`, {
            method: "POST", headers: { Accept: "application/json" }
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok || !data.success) throw new Error(data.message || "Could not start AI analysis.");
        showToast(data.message || "AI analysis started.");
        aiAnalysisPollAttempts = 0;
        aiAnalysisPollReportId = selectedReportId;
        await loadReports();
        openReport(selectedReportId);
    } catch (error) {
        const message = error instanceof Error ? error.message : "Could not start AI analysis.";
        showToast(message, "error");
        document.getElementById("modalAIStatus").textContent = message;
        analyzeReportButton.disabled = false;
        analyzeReportButton.textContent = "Retry AI analysis";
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
            window.location.hash = "suspicious";
            document.querySelector('.nav-link[href="#suspicious"]')?.click();
            return;
        }
        statusFilter.value = filter;
        searchInput.value = "";
        priorityFilter.value = "all";
        confidenceFilter.value = "all";
        sortFilter.value = "newest";
        renderReports();
        window.location.hash = "reports";
        document.querySelector('.nav-link[href="#reports"]')?.classList.add("active");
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


document.querySelectorAll(".nav-link").forEach(function (link) {

    link.addEventListener("click", function () {

        document.querySelectorAll(".nav-link").forEach(function (item) {

            item.classList.remove("active");

        });


        link.classList.add("active");


        sidebar.classList.remove("open");

    });

});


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
    document.querySelector(".admin-profile strong").textContent = adminName;
    document.querySelector(".top-avatar").textContent = adminName.slice(0, 1).toUpperCase();
    const welcome = document.querySelector(".welcome-area h1");
    if (welcome) welcome.textContent = `Welcome back, ${adminName}`;

    await loadReports();
    await Promise.all([loadInstitutions(), loadActivities(), loadDuplicateDashboard()]);
    console.log("Civic Fix Admin Dashboard connected.");

}


initializeDashboard();
