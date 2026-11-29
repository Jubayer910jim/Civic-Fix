const list = document.getElementById("reportList");
const message = document.getElementById("message");
const filter = document.getElementById("statusFilter");
const searchInput = document.getElementById("reportSearch");
const dialog = document.getElementById("resolutionDialog");
const detailsDialog = document.getElementById("reportDetailsDialog");
let reports = [];
let selectedReport = null;
let reportMap = null;
let reportMapMarker = null;

const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const nice = value => String(value || "pending").replaceAll("_", " ").replace(/\b\w/g, c => c.toUpperCase());
const dateTime = value => value ? new Date(value).toLocaleString("en-BD", { dateStyle: "medium", timeStyle: "short" }) : "Not set";
const isOverdue = report => !["closed", "rejected"].includes(report.status) && new Date(report.due_at) < new Date();

async function loadReports() {
  message.textContent = "Loading…";
  try {
    const response = await fetch("/api/institution/reports", { headers: { Accept: "application/json" } });
    const data = await response.json();
    if (response.status === 401 || response.status === 403) { location.replace("/login.html?role=institution"); return; }
    if (!response.ok || !data.success) throw new Error(data.message || "Unable to load reports.");
    reports = data.reports || [];
    render();
    message.textContent = "Updated just now";
  } catch (error) {
    message.textContent = error.message;
    list.innerHTML = `<div class="empty">${esc(error.message)} <button class="text-button" onclick="loadReports()">Try again</button></div>`;
  }
}

function render() {
  document.getElementById("assignedCount").textContent = reports.length;
  document.getElementById("progressCount").textContent = reports.filter(r => r.status === "in_progress").length;
  document.getElementById("awaitingCount").textContent = reports.filter(r => r.citizen_decision === "pending").length;
  document.getElementById("overdueCount").textContent = reports.filter(isOverdue).length;
  const selected = filter.value;
  const query = searchInput.value.trim().toLocaleLowerCase();
  const visible = reports.filter(r => {
    const matchesFilter = selected === "all" ||
      (selected === "open" && !["resolved", "closed", "rejected"].includes(r.status)) ||
      (selected === "resolved" && r.citizen_decision === "pending") ||
      (selected === "closed" && r.status === "closed");
    const matchesSearch = !query || [r.tracking_code, r.title, r.category_name, r.location_address, r.citizen_name]
      .some(value => String(value || "").toLocaleLowerCase().includes(query));
    return matchesFilter && matchesSearch;
  });
  message.textContent = `${visible.length} ${visible.length === 1 ? "report" : "reports"}`;
  if (!visible.length) { list.innerHTML = `<div class="empty">${reports.length ? "No reports match your search or filter." : "No complaints have been assigned to your institution yet."}</div>`; return; }
  list.innerHTML = visible.map(report => {
    const deadlineClass = isOverdue(report) ? "deadline overdue" : "deadline";
    const awaiting = report.citizen_decision === "pending";
    const canWork = !["closed", "rejected"].includes(report.status) && !awaiting;
    const statusClass = String(report.status || "pending").toLowerCase().replaceAll("_", "-").replace(/[^a-z0-9-]/g, "-");
    const duplicateReports = Array.isArray(report.duplicate_reports) ? report.duplicate_reports : [];
    return `<article class="report-card ${isOverdue(report) ? "is-overdue" : ""}">
      <div class="report-head"><div><span class="tracking">${esc(report.tracking_code)}</span><span class="pill ${esc(report.priority)}">${esc(nice(report.priority))} priority</span></div><span class="pill status status-${statusClass}">${esc(awaiting ? "Awaiting citizen" : nice(report.status))}</span></div>
      <h3>${esc(report.title)}</h3><p class="meta"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/></svg>${esc(report.location_address)}<span class="meta-dot">·</span>${esc(report.category_name)}</p>
      <p class="description">${esc(report.description)}</p>
      ${duplicateReports.length ? `<section class="duplicate-attachments"><strong>Confirmed duplicate reports (${duplicateReports.length})</strong>${duplicateReports.map(duplicate => `<article><div><span class="tracking">${esc(duplicate.tracking_code)}</span><span class="duplicate-status">${esc(nice(duplicate.status))}</span></div><h4>${esc(duplicate.title || "Untitled report")}</h4><p>${esc(duplicate.category_name || "Uncategorized")} · ${esc(duplicate.location_address || "Location not provided")}</p><p>${esc(duplicate.description || "No description provided.")}</p>${typeof duplicate.image_path === "string" && duplicate.image_path.startsWith("/uploads/") ? `<a href="${esc(duplicate.image_path)}" target="_blank" rel="noopener noreferrer">View attached photo ↗</a>` : ""}</article>`).join("")}</section>` : ""}
      <div class="report-details"><span class="detail-item"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="3.2"/><path d="M5.5 20a6.5 6.5 0 0 1 13 0"/></svg>Reported by <b>${esc(report.citizen_name || "Citizen")}</b></span><span class="detail-item"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3 2"/></svg>Assigned <b>${dateTime(report.assigned_at)}</b></span><span class="detail-item ${deadlineClass}"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="5.5" width="16" height="15" rx="2"/><path d="M8 3.5v4M16 3.5v4M4 10h16"/></svg>Due <b>${dateTime(report.due_at)}</b>${isOverdue(report) ? " · overdue" : ""}</span></div>
      ${report.resolution_note ? `<div class="resolution"><div class="resolution-head"><span>✓</span> Resolution update</div><p>${esc(report.resolution_note)}</p>${report.citizen_decision === "rejected" ? `<small>Citizen did not confirm; please continue work.</small>` : ""}</div>` : ""}
      <div class="actions"><button class="secondary" data-action="view" data-id="${report.report_id}">View full report <span aria-hidden="true">↗</span></button>${canWork ? `${report.status !== "in_progress" ? `<button class="secondary" data-action="progress" data-id="${report.report_id}">Mark in progress</button>` : ""}<button class="primary" data-action="resolve" data-id="${report.report_id}">Submit resolution</button>` : ""}</div>
      ${awaiting ? `<div class="awaiting-note">The citizen has been notified and must confirm the fix before this report is marked solved.</div>` : ""}
    </article>`;
  }).join("");
}

list.addEventListener("click", async event => {
  const button = event.target.closest("button[data-action]");
  if (!button) return;
  selectedReport = reports.find(r => Number(r.report_id) === Number(button.dataset.id));
  if (!selectedReport) return;
  if (button.dataset.action === "view") { openReportDetails(selectedReport); return; }
  if (button.dataset.action === "resolve") {
    document.getElementById("resolutionTitle").textContent = `${selectedReport.tracking_code} · ${selectedReport.title}`;
    document.getElementById("resolutionNote").value = selectedReport.resolution_note || "";
    dialog.showModal(); return;
  }
  await updateReport(selectedReport.report_id, { status: "in_progress" });
});

function openReportDetails(report) {
  const statusClass = String(report.status || "pending").toLowerCase().replaceAll("_", "-").replace(/[^a-z0-9-]/g, "-");
  const awaiting = report.citizen_decision === "pending";
  document.getElementById("detailBadges").innerHTML = `<span class="tracking">${esc(report.tracking_code)}</span><span class="pill ${esc(report.priority)}">${esc(nice(report.priority))} priority</span><span class="pill status status-${statusClass}">${esc(awaiting ? "Awaiting citizen" : nice(report.status))}</span>`;
  document.getElementById("detailTitle").textContent = report.title || "Untitled report";
  document.getElementById("detailCategory").textContent = report.category_name || "Uncategorized";
  document.getElementById("detailLocation").textContent = report.location_address || "Location not provided";
  document.getElementById("detailDescription").textContent = report.description || "No description provided.";
  document.getElementById("detailCitizen").textContent = report.citizen_name || "Citizen";
  document.getElementById("detailAssigned").textContent = dateTime(report.assigned_at);
  document.getElementById("detailDue").textContent = `${dateTime(report.due_at)}${isOverdue(report) ? " · Past deadline" : ""}`;
  const image = document.getElementById("detailPhoto");
  const imageWrap = document.getElementById("detailPhotoWrap");
  if (typeof report.image_path === "string" && report.image_path.startsWith("/uploads/")) {
    image.src = report.image_path;
    imageWrap.hidden = false;
  } else {
    image.removeAttribute("src");
    imageWrap.hidden = true;
  }
  const resolutionWrap = document.getElementById("detailResolutionWrap");
  resolutionWrap.hidden = !report.resolution_note;
  document.getElementById("detailResolution").textContent = report.resolution_note || "";
  const canWork = !["closed", "rejected"].includes(report.status) && !awaiting;
  document.getElementById("detailProgressButton").hidden = !canWork || report.status === "in_progress";
  document.getElementById("detailResolveButton").hidden = !canWork;
  detailsDialog.showModal();
  loadReportMap(report);
}

async function loadReportMap(report) {
  const mapElement = document.getElementById("detailLocationMap");
  const caption = document.getElementById("mapCaption");
  const link = document.getElementById("openMapLink");
  if (mapElement.classList.contains("map-unavailable")) {
    if (reportMap) { reportMap.remove(); reportMap = null; reportMapMarker = null; }
    mapElement.replaceChildren();
  }
  mapElement.classList.remove("map-unavailable");
  caption.textContent = "Loading problem location…";
  const address = report.location_address || "";
  let lat = report.latitude == null || report.latitude === "" ? NaN : Number(report.latitude);
  let lng = report.longitude == null || report.longitude === "" ? NaN : Number(report.longitude);
  let exact = Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;

  if (!exact && address) {
    try {
      const response = await fetch(`/api/citizen/geocode?q=${encodeURIComponent(address)}`, { headers: { Accept: "application/json" } });
      const data = await response.json();
      if (response.ok && data.success && data.place) {
        lat = Number(data.place.lat);
        lng = Number(data.place.lon);
      }
    } catch (error) {
      console.warn("Could not look up report coordinates:", error.message);
    }
  }

  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    if (reportMap) { reportMap.remove(); reportMap = null; reportMapMarker = null; }
    mapElement.classList.add("map-unavailable");
    mapElement.innerHTML = `<div class="map-empty"><span>⌖</span><strong>Map location unavailable</strong><p>This report has no coordinates and its address could not be located.</p></div>`;
    caption.textContent = address ? "Address provided; map coordinates unavailable" : "No location was provided";
    link.href = `https://www.openstreetmap.org/search?query=${encodeURIComponent(address || report.tracking_code)}`;
    return;
  }

  caption.textContent = exact ? "Reported problem location" : "Approximate location from the reported address";
  link.href = `https://www.openstreetmap.org/?mlat=${encodeURIComponent(lat)}&mlon=${encodeURIComponent(lng)}#map=17/${encodeURIComponent(lat)}/${encodeURIComponent(lng)}`;
  if (!window.L) {
    mapElement.classList.add("map-unavailable");
    mapElement.innerHTML = `<div class="map-empty"><span>⌖</span><strong>Interactive map unavailable</strong><p>Open the location in OpenStreetMap using the link below.</p></div>`;
    return;
  }

  if (!reportMap) {
    reportMap = L.map(mapElement, { scrollWheelZoom: false }).setView([lat, lng], 16);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>'
    }).addTo(reportMap);
  }
  reportMap.setView([lat, lng], 16);
  if (reportMapMarker) reportMap.removeLayer(reportMapMarker);
  reportMapMarker = L.circleMarker([lat, lng], {
    radius: 9, color: "#ffffff", weight: 3, fillColor: "#16836b", fillOpacity: 1
  }).addTo(reportMap);
  reportMapMarker.bindPopup(`<strong>${esc(report.title || "Reported problem")}</strong><br>${esc(address || report.tracking_code)}${exact ? "" : "<br><small>Approximate address match</small>"}`);
  window.setTimeout(() => reportMap?.invalidateSize(), 120);
}

document.getElementById("closeDetails").addEventListener("click", () => detailsDialog.close());
detailsDialog.addEventListener("click", event => { if (event.target === detailsDialog) detailsDialog.close(); });
document.getElementById("detailProgressButton").addEventListener("click", async () => {
  if (!selectedReport) return;
  detailsDialog.close();
  await updateReport(selectedReport.report_id, { status: "in_progress" });
});
document.getElementById("detailResolveButton").addEventListener("click", () => {
  if (!selectedReport) return;
  detailsDialog.close();
  document.getElementById("resolutionTitle").textContent = `${selectedReport.tracking_code} · ${selectedReport.title}`;
  document.getElementById("resolutionNote").value = selectedReport.resolution_note || "";
  dialog.showModal();
});

async function updateReport(reportId, payload) {
  message.textContent = "Saving…";
  try {
    const response = await fetch(`/api/institution/reports/${reportId}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
    const data = await response.json();
    if (!response.ok || !data.success) throw new Error(data.message || "Could not save the report.");
    message.textContent = data.message;
    await loadReports();
  } catch (error) { message.textContent = error.message; }
}

document.getElementById("resolutionForm").addEventListener("submit", async event => {
  if (event.submitter?.value !== "submit") return;
  event.preventDefault();
  if (!selectedReport) return;
  const button = document.getElementById("submitResolution");
  button.disabled = true;
  await updateReport(selectedReport.report_id, { status: "resolved", resolutionNote: document.getElementById("resolutionNote").value });
  button.disabled = false;
  if (!message.textContent.startsWith("Describe") && !message.textContent.startsWith("Unable") && !message.textContent.startsWith("Could")) dialog.close();
});

document.getElementById("logoutButton").addEventListener("click", async () => {
  await fetch("/api/auth/logout", { method: "POST" });
  location.replace("/login.html?role=institution");
});
document.getElementById("refreshButton").addEventListener("click", loadReports);
filter.addEventListener("change", render);
searchInput.addEventListener("input", render);

(async () => {
  const response = await fetch("/api/auth/me");
  if (!response.ok) { location.replace("/login.html?role=institution"); return; }
  const data = await response.json();
  if (data.user?.role !== "institution") { location.replace("/login.html?role=institution"); return; }
  document.getElementById("institutionName").textContent = data.user.institution_name || data.user.full_name;
  await loadReports();
})();
