(() => {
    "use strict";
    const $ = id => document.getElementById(id);
    const form = $("analyticsFilters");
    if (!form) return;
    const number = value => Number(value || 0).toLocaleString(document.documentElement.lang === "bn" ? "bn-BD" : "en-US");
    const esc = value => String(value ?? "").replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));
    const dateText = value => value ? new Date(value).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" }) : "—";
    let page = 1, pages = 1, total = 0, timer = 0, initialized = false, map = null, mapLayer = null, heatLayer = null, requestToken = 0, currentData = null, lastMapSignature = "";
    let mapResizeObserver = null, mapTileLayer = null;
    const knownLocationOptions = new Map();
    const responseCache = new Map();
    const analyticsCacheTtlMs = 20000;
    const paramsFromForm = () => {
        const params = new URLSearchParams(new FormData(form));
        params.set("page", String(page));
        params.set("search", $("analyticsSearch").value.trim());
        params.set("sort", $("analyticsSort").value);
        return params;
    };
    const card = (label, value, note, tone = "") => `<div class="analytics-metric ${tone}"><span>${esc(label)}</span><strong>${esc(value)}</strong><small>${esc(note)}</small></div>`;
    const showError = message => { $("analyticsError").textContent = message; $("analyticsError").hidden = !message; };
    function renderMetrics(data) {
        const m = data.metrics, changes = data.comparisons || {};
        const trend = key => changes[key] == null ? "Period comparison unavailable" : `${changes[key] > 0 ? "+" : ""}${changes[key]}% vs previous period`;
        $("analyticsMetrics").innerHTML = [
            card("Citizens registered", number(m.total_registered_citizens), "Accounts created in selected period", "blue"),
            card("Complaints submitted", number(m.total_complaints), trend("total_complaints"), "teal"),
            card("Resolved / closed", number(m.resolved_complaints), trend("resolved_complaints"), "green"),
            card("Resolution rate", `${m.resolution_rate}%`, "Resolved out of filtered complaints", "green"),
            card("Pending review", number(m.pending_complaints), "Awaiting initial review", "amber"),
            card("Under review", number(m.under_review_complaints), "Being reviewed by admin", "purple"),
            card("In progress", number(m.in_progress_complaints), "Currently with service teams", "blue"),
            card("Rejected", number(m.rejected_complaints), "Rejected reports", "red"),
            card("Average resolution", m.average_resolution_hours == null ? "—" : `${m.average_resolution_hours}h`, "Submission to latest updated_at", "slate"),
            card("Active institutions", number(m.active_institutions), "With an active institution account", "teal")
        ].join("");
    }
    function renderTrend(series) {
        const host = $("analyticsTrend");
        if (!series.length) { host.innerHTML = '<div class="analytics-empty">No report activity in this period.</div>'; return; }
        const width = 760, height = 230, pad = { l: 34, r: 14, t: 16, b: 36 };
        const max = Math.max(1, ...series.flatMap(item => [item.submitted, item.resolved]));
        const x = i => pad.l + (series.length < 2 ? 0 : i * (width - pad.l - pad.r) / (series.length - 1));
        const y = value => height - pad.b - value / max * (height - pad.t - pad.b);
        const path = key => series.map((item, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(item[key]).toFixed(1)}`).join(" ");
        const labels = series.filter((_, i) => i === 0 || i === series.length - 1 || (series.length > 5 && i % Math.ceil(series.length / 5) === 0));
        host.innerHTML = `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Submitted and resolved complaint trend" preserveAspectRatio="none"><line x1="${pad.l}" y1="${height - pad.b}" x2="${width - pad.r}" y2="${height - pad.b}" class="analytics-axis"/><line x1="${pad.l}" y1="${pad.t}" x2="${pad.l}" y2="${height - pad.b}" class="analytics-axis"/><path d="${path("submitted")}" class="analytics-line-submitted"/><path d="${path("resolved")}" class="analytics-line-resolved"/>${series.map((item, i) => `<circle cx="${x(i)}" cy="${y(item.submitted)}" r="2.7" class="analytics-point-submitted"><title>${esc(item.period)}: ${number(item.submitted)} submitted</title></circle>`).join("")}${labels.map(item => { const i = series.indexOf(item); return `<text x="${x(i)}" y="${height - 11}" text-anchor="middle" class="analytics-axis-label">${esc(item.period.slice(5))}</text>`; }).join("")}</svg>`;
    }
    function renderStatuses(statuses) {
        const host = $("analyticsStatuses"), sum = statuses.reduce((n, item) => n + Number(item.total), 0);
        if (!sum) { host.innerHTML = '<div class="analytics-empty">No statuses match these filters.</div>'; return; }
        const colors = ["#15816f", "#2d76c4", "#8c63c7", "#d39a2c", "#c24b47", "#538f6c", "#63758b", "#369ba3"];
        let cursor = 0;
        const stops = statuses.map((item, i) => { const start = cursor; cursor += Number(item.total) / sum * 100; return `${colors[i % colors.length]} ${start}% ${cursor}%`; }).join(",");
        host.innerHTML = `<div class="analytics-donut" style="--donut-stops:${stops}"><span><strong>${number(sum)}</strong><small>reports</small></span></div><ul>${statuses.map((item, i) => `<li><i style="--status-color:${colors[i % colors.length]}"></i><span>${esc(item.status.replaceAll("_", " "))}</span><strong>${number(item.total)}</strong></li>`).join("")}</ul>`;
    }
    function renderBars(hostId, items, labelKey, valueKey = "total", suffix = "") {
        const host = $(hostId), max = Math.max(1, ...items.map(item => Number(item[valueKey] || 0)));
        if (!items.length) { host.innerHTML = '<div class="analytics-empty">No data for this filter.</div>'; return; }
        host.innerHTML = items.map(item => `<div class="analytics-bar-row"><span title="${esc(item[labelKey])}">${esc(item[labelKey])}</span><div><i style="width:${Math.max(2, Number(item[valueKey] || 0) / max * 100)}%"></i></div><strong>${number(item[valueKey])}${suffix}</strong></div>`).join("");
    }
    function trendLabel(item) {
        if (!item.has_comparison) return "No prior comparison";
        if (item.new_in_period) return "New in this period";
        if (item.trend_percent == null) return "No prior comparison";
        return `${item.trend_percent > 0 ? "↑" : item.trend_percent < 0 ? "↓" : "→"} ${Math.abs(item.trend_percent)}% vs prior period`;
    }
    function renderIssues(data) {
        const maxRows = $("analyticsIssueLimit").value;
        const issues = maxRows === "all" ? data.categories : data.categories.slice(0, Number(maxRows));
        const max = Math.max(1, ...issues.map(item => item.total));
        $("analyticsCategories").innerHTML = issues.length ? issues.map((item, index) => `<button type="button" class="analytics-issue-row" data-issue-category="${esc(item.category)}"><span class="analytics-issue-rank">${index + 1}</span><span class="analytics-issue-main"><span class="analytics-issue-title"><strong>${esc(item.category)}</strong><small>${number(item.total)} reports · ${item.percentage}% of filtered complaints</small></span><span class="analytics-issue-bar"><i style="width:${Math.max(2, item.total / max * 100)}%"></i></span><span class="analytics-issue-stats"><span>Resolved <b>${number(item.resolved)}</b></span><span>Pending <b>${number(item.pending)}</b></span><span>In progress <b>${number(item.in_progress)}</b></span><span class="analytics-trend ${item.trend_percent > 0 ? "up" : item.trend_percent < 0 ? "down" : ""}">${esc(trendLabel(item))}</span></span></span><span class="analytics-issue-chevron" aria-hidden="true">›</span></button>`).join("") : '<div class="analytics-empty">No complaint categories match these filters.</div>';
        const selected = form.elements.category.value;
        const selectedIssue = data.categories.find(item => item.category === selected);
        const detail = $("analyticsIssueDetail");
        if (!selectedIssue) { detail.hidden = true; detail.innerHTML = ""; return; }
        const issueLocations = data.location_categories.filter(item => item.category === selectedIssue.category)
            .sort((a, b) => b.total - a.total).slice(0, 5).map(item => {
                const location = data.locations.find(area => area.key === item.location_key);
                return location ? `<span>${esc(location.label)} <b>${number(item.total)}</b></span>` : "";
            }).join("");
        detail.hidden = false;
        detail.innerHTML = `<strong>${esc(selectedIssue.category)} breakdown</strong><span>${number(selectedIssue.total)} reports (${selectedIssue.percentage}%)</span><span>${number(selectedIssue.resolved)} resolved · ${number(selectedIssue.pending)} pending · ${number(selectedIssue.in_progress)} in progress</span><span>${esc(trendLabel(selectedIssue))}</span>${issueLocations ? `<div class="analytics-issue-top-locations"><small>Most affected approximate areas</small>${issueLocations}</div>` : "<small>No repeated privacy-safe GPS clusters for this issue in the selected filters.</small>"}`;
    }
    function renderLocations(data) {
        const limit = $("analyticsLocationLimit").value;
        const locations = limit === "all" ? data.locations : data.locations.slice(0, Number(limit));
        const max = Math.max(1, ...locations.map(item => item.total));
        $("analyticsLocationRankings").innerHTML = locations.length ? locations.map((item, index) => `<button type="button" class="analytics-location-rank" data-location-key="${esc(item.key)}"><span class="analytics-issue-rank">${index + 1}</span><span class="analytics-location-rank-copy"><strong>${esc(item.label)}</strong><small>${number(item.total)} reports · ${esc(item.common_category)}</small><i><b style="width:${Math.max(3, item.total / max * 100)}%"></b></i></span><b>${item.resolution_rate}%</b></button>`).join("") : '<div class="analytics-empty">No privacy-safe repeated GPS clusters match these filters.</div>';
        $("analyticsLocationRows").innerHTML = locations.length ? locations.map((item, index) => `<tr><td>${index + 1}</td><td><button class="analytics-report-link" type="button" data-location-key="${esc(item.key)}">${esc(item.label)}</button></td><td>${number(item.total)}</td><td><button class="analytics-report-link" type="button" data-issue-category="${esc(item.common_category)}">${esc(item.common_category)}</button></td><td>${number(item.resolved)}</td><td>${number(item.pending)}</td><td>${number(item.in_progress)}</td><td>${item.resolution_rate}%</td><td>${esc(trendLabel(item))} (${number(item.previous_total)} before)</td></tr>`).join("") : '<tr><td colspan="9" class="analytics-empty">No locations match these filters.</td></tr>';
        const missing = Number(data.metrics.reports_without_coordinates || 0);
        $("analyticsGeoNote").textContent = `${number(missing)} filtered reports have no usable GPS coordinates and cannot be placed on this map. Free-text location is searchable as a filter, but is never returned or displayed.`;
        const optionData = data.options.locations || [];
        for (const option of optionData) knownLocationOptions.set(option.key, option.label);
        const select = form.elements.location, selected = select.value;
        select.innerHTML = '<option value="">All areas</option>' + [...knownLocationOptions.entries()].map(([key, label]) => `<option value="${esc(key.replace("|", "|"))}">${esc(label)}</option>`).join("");
        select.value = selected;
        renderLocationTrends(locations);
    }
    function renderLocationTrends(locations) {
        const host = $("analyticsLocationTrends");
        if (!locations.length) { host.innerHTML = '<div class="analytics-empty">No location trend data for this period.</div>'; return; }
        host.innerHTML = locations.slice(0, 8).map(item => {
            const value = item.trend_percent == null ? 0 : Math.min(100, Math.abs(item.trend_percent));
            return `<div class="analytics-location-trend"><span><strong>${esc(item.label)}</strong><small>${number(item.total)} current · ${number(item.previous_total)} previous</small></span><span class="analytics-location-trend-bar ${item.trend_percent < 0 ? "down" : "up"}"><i style="width:${Math.max(3, value)}%"></i></span><b>${esc(trendLabel(item))}</b></div>`;
        }).join("");
    }
    function renderMatrix(data) {
        const areas = data.locations.slice(0, 10), categories = data.categories.slice(0, 10);
        if (!areas.length || !categories.length) { $("analyticsMatrixHead").innerHTML = ""; $("analyticsMatrixRows").innerHTML = '<tr><td class="analytics-empty">Need report categories and at least one privacy-safe location cluster to build this matrix.</td></tr>'; return; }
        $("analyticsMatrixHead").innerHTML = `<tr><th>Issue</th>${areas.map(area => `<th>${esc(area.label)}</th>`).join("")}</tr>`;
        const counts = new Map(data.location_categories.map(cell => [`${cell.category}\u0000${cell.location_key}`, cell.total]));
        const max = Math.max(1, ...data.location_categories.map(item => item.total));
        $("analyticsMatrixRows").innerHTML = categories.map(category => `<tr><th><button type="button" class="analytics-report-link" data-issue-category="${esc(category.category)}">${esc(category.category)}</button></th>${areas.map(area => { const value = counts.get(`${category.category}\u0000${area.key}`) || 0; const opacity = value ? .14 + .72 * value / max : 0; return `<td><button type="button" class="analytics-matrix-cell" data-issue-category="${esc(category.category)}" data-location-key="${esc(area.key)}" style="--matrix-opacity:${opacity}" aria-label="${esc(category.category)} in ${esc(area.label)}: ${number(value)} complaints" ${value ? "" : "disabled"}>${number(value)}</button></td>`; }).join("")}</tr>`).join("");
    }
    function renderInstitutionRows(items) {
        $("analyticsInstitutionRows").innerHTML = items.length ? items.map(item => `<tr><td>${esc(item.institution_name)}</td><td>${number(item.total)}</td><td>${number(item.resolved)}</td><td>${number(item.pending + item.in_progress + item.forwarded)}</td><td>${item.resolution_rate}%</td><td>${item.average_resolution_hours == null ? "—" : item.average_resolution_hours}</td><td>${item.overdue == null ? "—" : number(item.overdue)}</td></tr>`).join("") : '<tr><td colspan="7" class="analytics-empty">No institution assignments match these filters.</td></tr>';
    }
    function renderCitizens(data) {
        const m = data.metrics;
        $("analyticsCitizens").innerHTML = [card("Participating citizens", number(m.participating_citizens), "Submitted at least one filtered report"), card("Repeat contributors", number(m.repeat_citizens), "Submitted more than one matching report"), card("Reports per participant", m.average_complaints_per_active_citizen, "Average in filtered set")].join("");
        renderBars("analyticsCitizenTrend", data.citizen_registration_series, "period", "total");
    }
    function renderResolution(data) {
        const m = data.metrics;
        $("analyticsResolution").innerHTML = [card("Median time", m.median_resolution_hours == null ? "—" : `${m.median_resolution_hours}h`, "Resolved cases"), card("Fastest case", m.fastest_resolution_hours == null ? "—" : `${m.fastest_resolution_hours}h`, "Resolved cases"), card("Longest open", m.longest_unresolved_days == null ? "—" : `${m.longest_unresolved_days}d`, "Current unresolved case"), card("High priority open", number(m.high_priority_unresolved), "Unresolved high priority")].join("");
        $("analyticsScheduleNote").textContent = data.has_schedules ? `Schedule data available: ${number(m.overdue_complaints)} currently overdue; ${number(m.resolved_within_target)} resolved on or before target.` : "Institution schedule migration is not present; schedule-breach metrics are unavailable.";
    }
    function renderIntegrity(data) {
        const i = data.integrity;
        $("analyticsIntegrity").innerHTML = [card("AI suspicious flags", number(i.suspicious_flagged_unconfirmed), "Unconfirmed AI suggestions", "red"), card("Possible duplicates", number(i.duplicate_suggestions_pending), "AI suggestions awaiting review", "amber"), card("Confirmed duplicate links", number(i.duplicate_links_confirmed), "Human-recorded links", "purple"), card("Dismissed suggestions", number(i.duplicate_suggestions_dismissed), "Human-dismissed duplicate flags", "slate")].join("");
    }
    function createHeatLayer() {
        const HeatLayer = L.Layer.extend({
            initialize(points) { this._points = points || []; },
            onAdd(leafletMap) {
                this._map = leafletMap;
                this._canvas = L.DomUtil.create("canvas", "analytics-heat-canvas leaflet-zoom-hide");
                leafletMap.getPanes().overlayPane.appendChild(this._canvas);
                leafletMap.on("moveend zoomend resize", this._reset, this);
                this._reset();
            },
            onRemove(leafletMap) {
                leafletMap.off("moveend zoomend resize", this._reset, this);
                this._canvas?.remove();
                this._canvas = null;
            },
            setPoints(points) { this._points = points || []; this._reset(); },
            _reset() {
                if (!this._map || !this._canvas) return;
                const size = this._map.getSize(), ratio = Math.max(1, window.devicePixelRatio || 1);
                this._canvas.width = Math.round(size.x * ratio); this._canvas.height = Math.round(size.y * ratio);
                this._canvas.style.width = `${size.x}px`; this._canvas.style.height = `${size.y}px`;
                const topLeft = this._map.containerPointToLayerPoint([0, 0]);
                L.DomUtil.setPosition(this._canvas, topLeft);
                const context = this._canvas.getContext("2d");
                context.setTransform(ratio, 0, 0, ratio, 0, 0); context.clearRect(0, 0, size.x, size.y);
                const max = Math.max(1, ...this._points.map(point => point.total));
                for (const point of this._points) {
                    const pixel = this._map.latLngToLayerPoint([point.latitude, point.longitude]).subtract(topLeft);
                    if (pixel.x < -80 || pixel.y < -80 || pixel.x > size.x + 80 || pixel.y > size.y + 80) continue;
                    const intensity = Math.min(1, point.total / max);
                    const radius = 19 + Math.sqrt(intensity) * 37;
                    const gradient = context.createRadialGradient(pixel.x, pixel.y, 0, pixel.x, pixel.y, radius);
                    const core = intensity > .66 ? "220, 58, 47" : intensity > .33 ? "229, 143, 37" : "31, 151, 126";
                    gradient.addColorStop(0, `rgba(${core}, ${.20 + intensity * .3})`);
                    gradient.addColorStop(.48, `rgba(${core}, ${.15 + intensity * .15})`);
                    gradient.addColorStop(1, `rgba(${core}, 0)`);
                    context.fillStyle = gradient; context.fillRect(pixel.x - radius, pixel.y - radius, radius * 2, radius * 2);
                }
                context.setTransform(1, 0, 0, 1, 0, 0);
            }
        });
        return new HeatLayer([]);
    }
    function renderMap(locations) {
        const host = $("analyticsMap"), empty = $("analyticsLocationEmpty");
        const validLocations = (Array.isArray(locations) ? locations : []).filter(item =>
            Number.isFinite(Number(item.latitude)) && Number.isFinite(Number(item.longitude)) &&
            Number(item.latitude) >= -90 && Number(item.latitude) <= 90 &&
            Number(item.longitude) >= -180 && Number(item.longitude) <= 180 &&
            Number(item.total) > 0
        );
        if (!window.L) {
            host.hidden = true; empty.hidden = false;
            empty.textContent = "The map service did not load. Check the network connection or allow the Leaflet CDN.";
            lastMapSignature = ""; return;
        }
        if (!validLocations.length) {
            host.hidden = true; empty.hidden = false;
            empty.textContent = "No repeated complaint clusters with valid GPS coordinates match these filters. Try a wider date range or reset the filters.";
            if (mapLayer) mapLayer.clearLayers();
            if (heatLayer) heatLayer.setPoints([]);
            lastMapSignature = ""; return;
        }
        host.hidden = false; empty.hidden = true;
        if (!map) {
            map = L.map(host, { scrollWheelZoom: true, preferCanvas: true, zoomControl: true }).setView([validLocations[0].latitude, validLocations[0].longitude], 11);
            mapTileLayer = L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
                maxZoom: 19, attribution: "&copy; OpenStreetMap contributors"
            }).addTo(map);
            mapTileLayer.on("tileerror", () => {
                const note = $("analyticsGeoNote");
                if (note && !note.textContent.includes("Map tiles")) note.textContent += " Map tiles could not be loaded; check your connection or content blocker.";
            });
            heatLayer = createHeatLayer().addTo(map);
            mapLayer = L.layerGroup().addTo(map);
            if ("ResizeObserver" in window) {
                mapResizeObserver = new ResizeObserver(() => {
                    if (!host.hidden && map) map.invalidateSize({ pan: false });
                });
                mapResizeObserver.observe(host);
            }
        }
        const signature = validLocations.map(item => `${item.key}:${item.total}:${item.resolved}:${item.pending}:${item.in_progress}:${item.common_category}`).join(";");
        if (signature !== lastMapSignature) {
            lastMapSignature = signature;
            heatLayer.setPoints(validLocations);
            mapLayer.clearLayers();
            const bounds = [];
            for (const item of validLocations) {
                const point = [Number(item.latitude), Number(item.longitude)];
                bounds.push(point);
                const popup = `<div class="analytics-map-popup"><strong>${esc(item.label)}</strong><span>${number(item.total)} reports · ${esc(item.common_category)} most common</span><span>${number(item.resolved)} resolved · ${number(item.pending)} pending · ${number(item.in_progress)} in progress</span><button type="button" data-location-key="${esc(item.key)}">View matching reports</button></div>`;
                L.circleMarker(point, { radius: Math.min(25, 8 + Math.sqrt(Number(item.total)) * 2), color: "#087b69", weight: 2, fillColor: Number(item.total) >= 10 ? "#d17b31" : "#31b99a", fillOpacity: .78 })
                    .bindTooltip(`${number(item.total)} reports in approximate area`)
                    .bindPopup(popup).addTo(mapLayer);
            }
            if (bounds.length > 1) map.fitBounds(bounds, { padding: [28, 28], maxZoom: 12 });
            else map.setView(bounds[0], 12);
        }
        const refreshSize = () => { if (map && !host.hidden) map.invalidateSize({ pan: false }); };
        window.requestAnimationFrame(refreshSize);
        window.setTimeout(refreshSize, 180);
        window.setTimeout(refreshSize, 500);
    }
    window.refreshAdminAnalyticsMap = () => {
        if (!map || $("analytics").hidden) return;
        window.requestAnimationFrame(() => map.invalidateSize({ pan: false }));
        window.setTimeout(() => map && map.invalidateSize({ pan: false }), 180);
    };
    function renderComplaints(data) {
        $("analyticsComplaintCount").textContent = `${number(data.pagination.total)} matching reports`;
        pages = data.pagination.pages; page = data.pagination.page; total = data.pagination.total;
        $("analyticsPageLabel").textContent = `Page ${page} of ${pages}`;
        $("analyticsPrevious").disabled = page <= 1; $("analyticsNext").disabled = page >= pages;
        $("analyticsComplaintRows").innerHTML = data.reports.length ? data.reports.map(row => { const status = String(row.status || "unknown").toLowerCase(); const label = status.replaceAll("_", " ").replace(/^./, char => char.toUpperCase()); return `<tr><td><button class="analytics-report-link" type="button" data-report-id="${Number(row.report_id)}">${esc(row.tracking_code)}</button></td><td>${esc(row.title || "Untitled report")}</td><td>${esc(row.category || "—")}</td><td>${esc(row.institution_name || "Unassigned")}</td><td>${esc(dateText(row.created_at))}</td><td><span class="analytics-status-pill status-${esc(status)}">${esc(label)}</span></td><td>${esc(row.priority || "—")}</td><td>${row.resolution_hours == null ? "—" : esc(row.resolution_hours)}</td></tr>`; }).join("") : '<tr><td colspan="8" class="analytics-empty">No complaints match these filters.</td></tr>';
    }
    function fillOptions(data) {
        const category = form.elements.category, institution = form.elements.institution;
        const selectedCategory = category.value, selectedInstitution = institution.value;
        category.innerHTML = '<option value="">All categories</option>' + data.options.categories.map(value => `<option value="${esc(value)}">${esc(value)}</option>`).join("");
        institution.innerHTML = '<option value="">All institutions</option>' + data.options.institutions.map(value => `<option value="${Number(value.institution_id)}">${esc(value.institution_name)}</option>`).join("");
        category.value = selectedCategory; institution.value = selectedInstitution;
    }
    function renderData(data) {
        currentData = data;
        fillOptions(data); renderMetrics(data); renderTrend(data.series); renderStatuses(data.statuses);
        renderIssues(data); renderLocations(data); renderMatrix(data);
        renderBars("analyticsPriorities", data.priorities, "priority");
        renderBars("analyticsAging", data.aging.map(item => ({ ...item, key: ({ lt_24h: "Under 24 hours", "1_3d": "1–3 days", "4_7d": "4–7 days", "8_14d": "8–14 days", gt_14d: "Over 14 days" })[item.key] })), "key");
        renderInstitutionRows(data.institutions); renderCitizens(data); renderResolution(data); renderIntegrity(data); renderMap(data.map_locations || data.locations); renderComplaints(data);
    }
    async function load(forceRefresh = false) {
        if ($("analytics").hidden) return;
        const token = ++requestToken;
        showError("");
        const query = paramsFromForm().toString();
        const cached = responseCache.get(query);
        if (!forceRefresh && cached && Date.now() - cached.storedAt < analyticsCacheTtlMs) {
            renderData(cached.data);
            $("analyticsUpdatedAt").textContent = "Showing recent results · refreshing…";
        } else {
            $("analyticsUpdatedAt").textContent = "Refreshing…";
        }
        try {
            const response = await fetch(`/api/admin/analytics?${query}`, { headers: { Accept: "application/json" }, cache: "no-store" });
            const data = await response.json();
            if (!response.ok || !data.success) throw new Error(data.message || "Analytics could not be loaded.");
            if (token !== requestToken) return;
            responseCache.set(query, { data, storedAt: Date.now() });
            if (responseCache.size > 20) responseCache.delete(responseCache.keys().next().value);
            renderData(data);
            const update = new Date(data.updated_at);
            $("analyticsUpdatedAt").textContent = `Updated ${update.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;
            if (Object.keys(data.component_errors || {}).length) showError("Some analytics panels could not be loaded from the current database schema. Available panels remain visible; inspect server logs for component details.");
        } catch (error) { if (token === requestToken) { $("analyticsUpdatedAt").textContent = cached ? "Showing saved results · refresh failed" : "Data unavailable"; showError(error.message || "Unable to load analytics. Please retry."); } }
    }
    window.loadAdminAnalytics = () => { if (!initialized) { initialized = true; load(); } else load(); };
    form.elements.range.addEventListener("change", () => { const custom = form.elements.range.value === "custom"; document.querySelectorAll(".analytics-custom-date").forEach(label => { label.hidden = !custom; }); });
    form.addEventListener("submit", event => { event.preventDefault(); page = 1; load(); });
    form.addEventListener("reset", () => window.setTimeout(() => { page = 1; document.querySelectorAll(".analytics-custom-date").forEach(label => { label.hidden = true; }); $("analyticsSearch").value = ""; $("analyticsSort").value = "newest"; load(); }, 0));
    $("analyticsRefresh").addEventListener("click", () => load(true));
    $("analyticsSearch").addEventListener("input", () => { window.clearTimeout(timer); timer = window.setTimeout(() => { page = 1; load(); }, 320); });
    $("analyticsSort").addEventListener("change", () => { page = 1; load(); });
    $("analyticsPrevious").addEventListener("click", () => { if (page > 1) { page--; load(); } });
    $("analyticsNext").addEventListener("click", () => { if (page < pages) { page++; load(); } });
    $("analyticsComplaintRows").addEventListener("click", event => { const button = event.target.closest("[data-report-id]"); if (button) window.openAdminAnalyticsReport?.(button.dataset.reportId); });
    function setCategoryFilter(category) {
        if (!category) return;
        form.elements.category.value = category;
        page = 1;
        load();
    }
    function setLocationFilter(key) {
        if (!key) return;
        const select = form.elements.location;
        if (![...select.options].some(option => option.value === key)) {
            const area = currentData?.locations.find(item => item.key === key);
            if (area) {
                const option = document.createElement("option");
                option.value = key; option.textContent = area.label; select.appendChild(option);
            }
        }
        select.value = key;
        page = 1;
        load();
    }
    $("analyticsCategories").addEventListener("click", event => {
        const button = event.target.closest("[data-issue-category]");
        if (button) setCategoryFilter(button.dataset.issueCategory);
    });
    $("analyticsLocationRows").addEventListener("click", event => {
        const location = event.target.closest("[data-location-key]");
        const category = event.target.closest("[data-issue-category]");
        if (location) setLocationFilter(location.dataset.locationKey);
        else if (category) setCategoryFilter(category.dataset.issueCategory);
    });
    $("analyticsLocationRankings").addEventListener("click", event => { const button = event.target.closest("[data-location-key]"); if (button) setLocationFilter(button.dataset.locationKey); });
    $("analyticsMatrixRows").addEventListener("click", event => {
        const button = event.target.closest("[data-issue-category]");
        if (!button) return;
        if (button.dataset.locationKey) form.elements.location.value = button.dataset.locationKey;
        setCategoryFilter(button.dataset.issueCategory);
    });
    $("analyticsMap").addEventListener("click", event => { const button = event.target.closest("[data-location-key]"); if (button) setLocationFilter(button.dataset.locationKey); });
    $("analyticsIssueLimit").addEventListener("change", () => { if (currentData) renderIssues(currentData); });
    $("analyticsLocationLimit").addEventListener("change", () => { if (currentData) { renderLocations(currentData); renderMap(currentData.map_locations || currentData.locations); } });
    form.elements.location.addEventListener("change", () => { page = 1; load(); });
    form.elements.locationSearch.addEventListener("input", () => { window.clearTimeout(timer); timer = window.setTimeout(() => { page = 1; load(); }, 350); });
    document.querySelectorAll("[data-export]").forEach(button => button.addEventListener("click", () => { const params = paramsFromForm(); params.set("type", button.dataset.export); window.location.href = `/api/admin/analytics/export?${params}`; }));
    $("analyticsAiButton").addEventListener("click", async event => {
        const button = event.currentTarget, output = $("analyticsAiOutput"); button.disabled = true; output.textContent = "Generating observations from aggregate metrics…";
        try { const response = await fetch("/api/admin/analytics/insights", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify(Object.fromEntries(paramsFromForm())) }); const data = await response.json(); if (!response.ok || !data.success) throw new Error(data.message || "AI observations are unavailable."); output.textContent = data.insights; }
        catch (error) { output.textContent = error.message || "Unable to generate observations."; }
        finally { button.disabled = false; }
    });
    window.addEventListener("civic-admin-language-change", () => { if (initialized && !$("analytics").hidden) load(); });
    window.setInterval(() => { if (initialized && !$("analytics").hidden) load(); }, 120000);
})();
