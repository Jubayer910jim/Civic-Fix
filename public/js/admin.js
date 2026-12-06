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


/* ==========================================
   2. GET HTML ELEMENTS
========================================== */

const reportsTableBody = document.getElementById("reportsTableBody");

const recentReportsBody = document.getElementById("recentReportsBody");

const searchInput = document.getElementById("searchInput");

const statusFilter = document.getElementById("statusFilter");

const priorityFilter = document.getElementById("priorityFilter");

const emptyState = document.getElementById("emptyState");

const reportModal = document.getElementById("reportModal");

const closeModal = document.getElementById("closeModal");

const institutionSelect = document.getElementById("institutionSelect");
const duplicateInstitutionSelect = document.getElementById("duplicateInstitutionSelect");


/* ==========================================
   3. HELPER FUNCTIONS
========================================== */

// Convert database status into dashboard status.

function formatStatus(status) {

    const statusMap = {

        pending: "Pending Review",
        submitted: "Pending Review",
        under_review: "Pending Review",
        forwarded: "In Progress",
        in_progress: "In Progress",

        resolved: "Resolved",

        rejected: "Rejected",

        closed: "Closed",

        reopened: "Pending Review"

    };

    return statusMap[status] || status;

}


// Convert database priority into dashboard priority.

function formatPriority(priority) {

    if (!priority) {
        return "Medium";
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

    return date.toLocaleDateString("en-BD", {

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


/* ==========================================
   4. CONVERT DATABASE REPORT
   INTO DASHBOARD REPORT
========================================== */

function convertDatabaseReport(databaseReport) {

    let flag = "None";
    const confidence = formatConfidence(databaseReport.confidence_score);


    if (Number(databaseReport.is_suspicious) === 1 ||
        (databaseReport.confidence_score !== null && databaseReport.confidence_score !== undefined && confidence < 50)) {

        flag = "Suspicious";

    }

    else if (Number(databaseReport.is_possible_duplicate) === 1) {

        flag = "Possible Duplicate";

    }


    const priority = databaseReport.suggested_priority ||
                     databaseReport.priority;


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


        confidence,


        status: formatStatus(databaseReport.status),


        location: databaseReport.location_address ||
                  "Location not provided",


        date: formatDate(databaseReport.created_at),


        description: databaseReport.description ||
                     "No description provided.",


        aiExplanation: databaseReport.ai_explanation ||
                       "AI analysis is not available yet.",


        institution: databaseReport.institution_name || "",

        institutionId: databaseReport.assigned_institution_id || "",

        images: databaseReport.images || [],

        commentCount: Number(databaseReport.comment_count || 0),


        latitude: databaseReport.latitude,


        longitude: databaseReport.longitude

    };

}


/* ==========================================
   5. LOAD REPORTS FROM MYSQL
========================================== */

async function loadReports() {

    try {

        const response = await fetch("/api/admin/reports");


        if (!response.ok) {

            throw new Error("Failed to retrieve reports.");

        }


        const data = await response.json();


        if (!data.success) {

            throw new Error(data.message);

        }


        // Convert database reports.

        reports = data.reports.map(function (report) {

            return convertDatabaseReport(report);

        });


        console.log("Reports loaded from MySQL:", reports);


        refreshDashboard();


    } catch (error) {

        console.error("Report loading error:", error);


        reports = [];


        refreshDashboard();


        if (emptyState) {

            emptyState.textContent =
                "Unable to load reports. Please check your database connection.";

            emptyState.hidden = false;

        }

    }

}


async function loadInstitutions() {
    try {
        const response = await fetch("/api/admin/institutions");
        const data = await response.json();
        if (!response.ok || !data.success) throw new Error(data.message || "Unable to load institutions.");

        institutionSelect.innerHTML = '<option value="">Choose an institution</option>';
        duplicateInstitutionSelect.innerHTML = '<option value="">Choose an institution</option>';
        const directory = document.getElementById("institutionDirectory");
        directory.innerHTML = "";
        data.institutions.forEach(institution => {
            const option = document.createElement("option");
            option.value = String(institution.institution_id);
            option.textContent = institution.institution_name;
            institutionSelect.appendChild(option);
            duplicateInstitutionSelect.appendChild(option.cloneNode(true));

            const item = document.createElement("div");
            item.className = "institution-item";
            item.innerHTML = `<div class="institution-icon">▣</div><div><strong>${escapeHTML(institution.institution_name)}</strong><small>${Number(institution.account_count || 0)} linked account(s)</small></div>`;
            directory.appendChild(item);
        });
        if (!data.institutions.length) directory.textContent = "No institutions are configured yet.";
    } catch (error) {
        console.error("Institution loading error:", error);
        document.getElementById("institutionDirectory").textContent = "Unable to load institutions.";
    }
}


async function loadActivities() {
    try {
        const response = await fetch("/api/admin/activity");
        const data = await response.json();
        if (!response.ok || !data.success) throw new Error(data.message || "Unable to load activity.");
        activities = data.activities.map(activity => ({
            title: String(activity.action || "Admin activity").replaceAll("_", " "),
            description: activity.description,
            time: activity.created_at ? new Date(activity.created_at).toLocaleString("en-BD") : ""
        }));
        renderActivities();
    } catch (error) {
        console.error("Activity loading error:", error);
        activities = [];
        renderActivities();
    }
}

async function loadDuplicateCandidates() {
    const list = document.getElementById("duplicateGroupsList");
    try {
        const response = await fetch("/api/admin/duplicate-candidates");
        const data = await response.json();
        if (!response.ok || !data.success) throw new Error(data.message || "Unable to load duplicate candidates.");
        const groups = Array.isArray(data.groups) ? data.groups : [];
        document.getElementById("duplicateCount").textContent = groups.length.toLocaleString("en-BD");
        if (!groups.length) {
            list.innerHTML = "<p>No likely duplicate groups need review.</p>";
            return;
        }
        list.innerHTML = groups.map(group => `
            <article class="duplicate-candidate-card">
                <div class="duplicate-candidate-heading"><div><h3>Possible shared problem · ${group.reports.length} reports</h3><p>${escapeHTML(group.reason)}</p></div></div>
                <div class="duplicate-candidate-reports">${group.reports.map(report => `
                    <div class="duplicate-candidate-report"><strong>${escapeHTML(report.tracking_code)}</strong> · ${escapeHTML(report.title || "Untitled report")}
                        <small>${escapeHTML(report.category_name || "Uncategorized")} · ${escapeHTML(report.location_address || "Location unavailable")}</small>
                        <p>${escapeHTML(report.description || "No description provided.")}</p>
                    </div>`).join("")}</div>
                <button type="button" class="action-btn forward-btn" data-duplicate-report-ids="${group.reports.map(report => Number(report.report_id)).join(",")}">Confirm group and forward →</button>
            </article>`).join("");
    } catch (error) {
        list.innerHTML = `<p class="error-state">${escapeHTML(error.message || "Unable to load duplicate candidates.")}</p>`;
    }
}

document.getElementById("duplicateGroupsList").addEventListener("click", async event => {
    const button = event.target.closest("[data-duplicate-report-ids]");
    if (!button) return;
    const reportIds = button.dataset.duplicateReportIds.split(",").map(Number).filter(Number.isSafeInteger);
    const institutionId = Number(duplicateInstitutionSelect.value);
    if (!institutionId) return alert("Choose the institution before forwarding this group.");
    if (!window.confirm(`Confirm that these ${reportIds.length} reports refer to the same problem and forward them together?`)) return;
    button.disabled = true;
    try {
        const response = await fetch("/api/admin/duplicate-groups", {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ reportIds, institutionId })
        });
        const data = await response.json();
        if (!response.ok || !data.success) throw new Error(data.message || "Unable to forward this duplicate group.");
        alert(data.message);
        await Promise.all([loadReports(), loadActivities(), loadDuplicateCandidates()]);
    } catch (error) {
        alert(error.message || "Unable to forward this duplicate group.");
        button.disabled = false;
    }
});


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
               report.status !== "Rejected";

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

    if (priority === "High") {

        return "priority-high";

    }

    if (priority === "Medium") {

        return "priority-medium";

    }

    return "priority-low";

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


    const filteredReports = reports.filter(function (report) {

        const matchesSearch =

            report.id.toLowerCase().includes(searchText) ||

            report.issue.toLowerCase().includes(searchText) ||

            report.citizen.toLowerCase().includes(searchText);


        const matchesStatus =

            selectedStatus === "all" ||

            report.status === selectedStatus;


        const matchesPriority =

            selectedPriority === "all" ||

            report.priority === selectedPriority;


        return matchesSearch &&
               matchesStatus &&
               matchesPriority;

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


    selectedReportId = report.databaseId;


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
        report.confidence + "%";


    document.getElementById("modalFlag").textContent =
        report.flag;


    document.getElementById("modalAIExplanation").textContent =
        report.aiExplanation;


    institutionSelect.value = report.institutionId ? String(report.institutionId) : "";
    document.getElementById("forwardBtn").disabled = ["Resolved", "Rejected"].includes(report.status);
    document.getElementById("rejectBtn").disabled = ["Resolved", "Rejected"].includes(report.status);
    document.getElementById("modalImages").innerHTML = report.images.length
        ? report.images.map(image => `<a href="${escapeHTML(image.image_url || image.image_path)}" target="_blank" rel="noopener noreferrer"><img src="${escapeHTML(image.image_url || image.image_path)}" alt="Report attachment"></a>`).join("")
        : "<p>No images attached.</p>";
    document.getElementById("modalComments").innerHTML = `<p>${report.commentCount} citizen comment(s). Loading details…</p>`;
    document.getElementById("modalUpdates").innerHTML = "<p>Loading report history…</p>";


    const forwardButton = document.getElementById("forwardBtn");

    const rejectButton = document.getElementById("rejectBtn");


    forwardButton.disabled = ["Resolved", "Rejected"].includes(report.status);
    rejectButton.disabled = ["Resolved", "Rejected"].includes(report.status);


    reportModal.classList.add("show");

    fetch(`/api/admin/reports/${report.databaseId}/details`)
        .then(response => response.json().then(data => ({ response, data })))
        .then(({ response, data }) => {
            if (!response.ok || !data.success) throw new Error(data.message || "Unable to load report details.");
            if (selectedReportId !== report.databaseId) return;
            document.getElementById("modalComments").innerHTML = data.comments.length
                ? data.comments.map(comment => `<article><strong>${escapeHTML(comment.author || "Citizen")}</strong><p>${escapeHTML(comment.comment_text)}</p><small>${escapeHTML(formatDate(comment.created_at))}</small></article>`).join("")
                : "<p>No comments yet.</p>";
            document.getElementById("modalUpdates").innerHTML = data.updates.length
                ? data.updates.map(update => `<article><strong>${escapeHTML(formatStatus(update.new_status))}</strong><p>${escapeHTML(update.remarks || "Status updated")}</p><small>${escapeHTML(update.updated_by_name || "System")} · ${escapeHTML(formatDate(update.created_at))}</small></article>`).join("")
                : "<p>No status history yet.</p>";
        })
        .catch(error => {
            document.getElementById("modalComments").textContent = error.message;
            document.getElementById("modalUpdates").textContent = error.message;
        });

}


/* ==========================================
   12. CLOSE REPORT MODAL
========================================== */

function closeReportModal() {

    reportModal.classList.remove("show");

    selectedReportId = null;

}


closeModal.addEventListener("click", closeReportModal);


reportModal.addEventListener("click", function (event) {

    if (event.target === reportModal) {

        closeReportModal();

    }

});


/* ==========================================
   13. FORWARD BUTTON
========================================== */

document.getElementById("forwardBtn").addEventListener("click", () => submitReportDecision("forward"));


/* ==========================================
   14. REJECT BUTTON
========================================== */

document.getElementById("rejectBtn").addEventListener("click", () => submitReportDecision("reject"));


async function submitReportDecision(action) {
    if (!selectedReportId) return;
    if (action === "forward" && !institutionSelect.value) {
        alert("Select the responsible institution before forwarding.");
        return;
    }

    const buttons = [document.getElementById("forwardBtn"), document.getElementById("rejectBtn")];
    buttons.forEach(button => { button.disabled = true; });
    try {
        const response = await fetch(`/api/admin/reports/${selectedReportId}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action, institutionId: Number(institutionSelect.value) || null })
        });
        const data = await response.json();
        if (!response.ok || !data.success) throw new Error(data.message || "Unable to update report.");
        closeReportModal();
        await Promise.all([loadReports(), loadActivities()]);
        alert(data.message);
    } catch (error) {
        alert(error.message);
        buttons.forEach(button => { button.disabled = false; });
    }
}


/* ==========================================
   15. SUSPICIOUS REPORTS
========================================== */

function renderSuspiciousReports() {

    const suspiciousList = document.getElementById("suspiciousList");


    suspiciousList.innerHTML = "";


    const suspiciousReports = reports.filter(function (report) {

        return report.flag !== "None" &&
               report.status !== "Rejected";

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


/* ==========================================
   16. ACTIVITY HISTORY
========================================== */

function renderActivities() {

    const activityList = document.getElementById("activityList");


    activityList.innerHTML = "";


    activities.forEach(function (activity) {

        const item = document.createElement("div");


        item.className = "activity-item";


        item.innerHTML = `

            <span class="activity-dot"></span>

            <div>

                <strong>${escapeHTML(activity.title)}</strong>

                <p>${escapeHTML(activity.description)}</p>

                <small>${escapeHTML(activity.time)}</small>

            </div>

        `;


        activityList.appendChild(item);

    });

    if (!activities.length) activityList.innerHTML = "<p>No administrator actions have been recorded yet.</p>";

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


/* ==========================================
   18. SEARCH AND FILTER
========================================== */

searchInput.addEventListener("input", renderReports);

statusFilter.addEventListener("change", renderReports);

priorityFilter.addEventListener("change", renderReports);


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

    new Date().toLocaleDateString("en-BD", {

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


/* ==========================================
   22. INITIALIZE ADMIN DASHBOARD
========================================== */

async function initializeDashboard() {

    await Promise.all([loadReports(), loadInstitutions(), loadActivities(), loadDuplicateCandidates()]);

    console.log("Civic Fix Admin Dashboard connected.");

}


initializeDashboard();
