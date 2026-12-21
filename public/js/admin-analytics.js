(() => {
    "use strict";
    const $ = id => document.getElementById(id);
    const form = $("analyticsFilters");
    if (!form) return;
    const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
    const number = value => Number(value || 0).toLocaleString(document.documentElement.lang === "bn" ? "bn-BD" : "en-US");
    const dateText = value => value ? new Date(value).toLocaleDateString(undefined,{day:"numeric",month:"short",year:"numeric"}) : "—";
    let page=1,pages=1,requestId=0,initialized=false,map=null,markers=null,hotspotRings=null,resizeObserver=null,latest=null,searchTimer=0,mapBounds=null;
    const params = () => {
        const p = new URLSearchParams(new FormData(form));
        p.set("page",String(page)); p.set("search",$("analyticsSearch").value.trim()); p.set("sort",$("analyticsSort").value);
        return p;
    };
    const showError = message => { $("analyticsError").textContent=message; $("analyticsError").hidden=!message; };
    function metric(label,value,note,kind) {
        return `<article class="analytics-v2-metric ${kind||""}"><span>${esc(label)}</span><strong>${esc(value)}</strong><small>${esc(note)}</small></article>`;
    }
    function renderMetrics(data) {
        const m=data.metrics||{};
        $("analyticsMetrics").innerHTML=[
            metric("Total reports",number(m.total_complaints),"Reports in this selected view",""),
            metric("Resolved",number(m.resolved_complaints),`${number(m.resolution_rate)}% resolution rate`,"success"),
            metric("Awaiting action",number(Number(m.pending_complaints||0)+Number(m.under_review_complaints||0)),"Pending or under review","warning"),
            metric("In progress",number(m.in_progress_complaints),"Being handled by service teams","info")
        ].join("");
    }
    function renderIssues(data) {
        const rows=data.categories||[],max=Math.max(1,...rows.map(x=>Number(x.total)||0));
        $("analyticsCategories").innerHTML=rows.length?rows.slice(0,7).map((item,i)=>`<button type="button" class="analytics-v2-rank" data-issue-category="${esc(item.category)}"><span class="analytics-v2-rank-no">${i+1}</span><span class="analytics-v2-rank-body"><strong>${esc(item.category)}</strong><small>${number(item.total)} reports</small><i><b style="width:${Math.max(2,Number(item.total)/max*100)}%"></b></i></span><span class="analytics-v2-rank-value">${number(item.total)}</span></button>`).join(""):'<p class="analytics-v2-empty">No issue categories match these filters.</p>';
    }
    function renderLocations(data) {
        const rows=data.locations||[],max=Math.max(1,...rows.map(x=>Number(x.total)||0));
        $("analyticsLocationRankings").innerHTML=rows.length?rows.slice(0,5).map((item,i)=>`<button type="button" class="analytics-v2-rank" data-location-key="${esc(item.key)}"><span class="analytics-v2-rank-no">${i+1}</span><span class="analytics-v2-rank-body"><strong>${esc(item.label)}</strong><small>${number(item.total)} reports · ${esc(item.common_category||"Various issues")}</small><i><b style="width:${Math.max(2,Number(item.total)/max*100)}%"></b></i></span><span class="analytics-v2-rank-value">${number(item.total)}</span></button>`).join(""):'<p class="analytics-v2-empty">No repeated hotspot clusters in this period. Individual report pins can still appear on the map.</p>';
        const select=form.elements.location,selected=select.value;
        const options=data.options?.locations||[];
        select.innerHTML='<option value="">All areas</option>'+options.map(x=>`<option value="${esc(x.key)}">${esc(x.label)}</option>`).join("");
        select.value=selected;
    }
    function renderTrend(series) {
        const host=$("analyticsTrend");
        if(!Array.isArray(series)||!series.length){host.innerHTML='<p class="analytics-v2-empty">No report activity for this period.</p>';return;}
        const rows=series.slice(-12);
        const submitted=rows.map(x=>Math.max(0,Number(x.submitted)||0));
        const resolved=rows.map(x=>Math.max(0,Number(x.resolved)||0));
        const max=Math.max(1,...submitted,...resolved);
        const W=720,H=250,left=42,right=14,top=18,bottom=42,plotW=W-left-right,plotH=H-top-bottom;
        const x=i=>left+(rows.length===1?plotW/2:i*plotW/(rows.length-1));
        const y=v=>top+plotH-(v/max)*plotH;
        const smoothPath=values=>{
            const pts=values.map((v,i)=>[x(i),y(v)]);
            if(pts.length===1)return `M ${pts[0][0]} ${pts[0][1]}`;
            let d=`M ${pts[0][0]} ${pts[0][1]}`;
            for(let i=0;i<pts.length-1;i++){
                const p0=pts[i],p1=pts[i+1],mid=(p0[0]+p1[0])/2;
                d+=` C ${mid} ${p0[1]}, ${mid} ${p1[1]}, ${p1[0]} ${p1[1]}`;
            }
            return d;
        };
        const grid=[0,.25,.5,.75,1].map(f=>{
            const gy=top+plotH*(1-f),val=Math.round(max*f);
            return `<line x1="${left}" y1="${gy}" x2="${W-right}" y2="${gy}" class="analytics-curve-grid"/><text x="${left-9}" y="${gy+4}" text-anchor="end" class="analytics-curve-axis">${val}</text>`;
        }).join("");
        const labels=rows.map((item,i)=>i%Math.max(1,Math.ceil(rows.length/6))===0||i===rows.length-1?`<text x="${x(i)}" y="${H-13}" text-anchor="middle" class="analytics-curve-axis">${esc(String(item.period||"").slice(5)||item.period||"")}</text>`:"").join("");
        const dots=(values,kind)=>values.map((v,i)=>`<circle cx="${x(i)}" cy="${y(v)}" r="4.5" class="analytics-curve-dot ${kind}"><title>${esc(rows[i].period)}: ${number(v)}</title></circle>`).join("");
        const area=`${smoothPath(submitted)} L ${x(rows.length-1)} ${top+plotH} L ${x(0)} ${top+plotH} Z`;
        host.innerHTML=`<div class="analytics-v2-curve-wrap"><svg class="analytics-v2-curve" viewBox="0 0 ${W} ${H}" role="img" aria-label="Curved line graph comparing submitted and resolved reports over time"><defs><linearGradient id="analyticsSubmittedFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stop-color="#258d79" stop-opacity=".20"/><stop offset="100%" stop-color="#258d79" stop-opacity="0"/></linearGradient></defs>${grid}<path d="${area}" fill="url(#analyticsSubmittedFill)"/><path d="${smoothPath(submitted)}" class="analytics-curve-line submitted"/><path d="${smoothPath(resolved)}" class="analytics-curve-line resolved"/>${dots(submitted,"submitted")}${dots(resolved,"resolved")}${labels}</svg></div><div class="analytics-v2-curve-summary"><span>Submitted <strong>${number(submitted.reduce((a,b)=>a+b,0))}</strong></span><span>Resolved <strong>${number(resolved.reduce((a,b)=>a+b,0))}</strong></span></div>`;
    }
    function renderStatuses(statuses) {
        const host=$("analyticsStatuses"),rows=Array.isArray(statuses)?statuses:[],total=rows.reduce((n,x)=>n+Number(x.total||0),0);
        if(!rows.length||!total){host.innerHTML='<p class="analytics-v2-empty">No status data available.</p>';return;}
        const palette=["#258d79","#75b7d7","#e3a044","#8b83c8","#d47777","#87969d","#5b9fba"];
        let cursor=0;
        const stops=rows.map((item,i)=>{
            const pct=Number(item.total||0)/total*100,start=cursor;cursor+=pct;
            return `${palette[i%palette.length]} ${start.toFixed(2)}% ${cursor.toFixed(2)}%`;
        }).join(",");
        const list=rows.map((item,i)=>{
            const label=String(item.status||"Unknown").replaceAll("_"," ").replace(/^./,c=>c.toUpperCase()),pct=Number(item.total)/total*100;
            return `<div class="analytics-v2-status-row"><span><i style="--status-color:${palette[i%palette.length]}"></i>${esc(label)}</span><b>${number(item.total)}</b><small>${pct.toFixed(1)}%</small></div>`;
        }).join("");
        host.innerHTML=`<div class="analytics-v2-status-visual"><div class="analytics-v2-donut" style="--status-donut:conic-gradient(${stops})" role="img" aria-label="Report status distribution"><div><strong>${number(total)}</strong><small>Reports</small></div></div><div class="analytics-v2-status-legend">${list}</div></div>`;
    }
    function renderMap(data) {
        const host=$("analyticsMap"),empty=$("analyticsLocationEmpty");
        const reports=Array.isArray(data.map_reports)?data.map_reports:[];
        const points=reports.filter(x=>Number.isFinite(Number(x.latitude))&&Number.isFinite(Number(x.longitude))&&Number(x.latitude)>=-90&&Number(x.latitude)<=90&&Number(x.longitude)>=-180&&Number(x.longitude)<=180);
        const hotspots=Array.isArray(data.map_locations)?data.map_locations:[];
        // Exact report coordinates are shown as individual pins for admins.
        // Aggregate circles remain as a separate visual layer for hotspot intensity.
        host.hidden=false;
        if(!window.L){empty.hidden=false;empty.textContent="Map tiles could not load. Check your internet connection and refresh the page.";return;}
        if(!points.length){
            if(markers)markers.clearLayers();
            if(hotspotRings)hotspotRings.clearLayers();
            empty.hidden=false;
            empty.textContent="No reports with valid latitude and longitude match these filters. Reports without saved coordinates cannot be pinned.";
            if(map)requestAnimationFrame(()=>map&&map.invalidateSize({pan:false}));
            return;
        }
        empty.hidden=true;
        if(!map){
            map=L.map(host,{scrollWheelZoom:true}).setView([points[0].latitude,points[0].longitude],11);
            L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19,attribution:"© OpenStreetMap contributors"}).addTo(map);
            markers=L.layerGroup().addTo(map);
            hotspotRings=L.layerGroup().addTo(map);
            if("ResizeObserver" in window){resizeObserver=new ResizeObserver(()=>{if(!host.hidden&&map)map.invalidateSize({pan:false});});resizeObserver.observe(host);}
        }
        markers.clearLayers();
        hotspotRings.clearLayers();
        const bounds=[];
        hotspots.forEach(item=>{
            const lat=Number(item.latitude),lon=Number(item.longitude),intensity=Math.max(1,Number(item.total)||1);
            if(!Number.isFinite(lat)||!Number.isFinite(lon))return;
            L.circle([lat,lon],{radius:Math.min(1700,350+intensity*45),color:"#e39a37",weight:1,fillColor:"#e39a37",fillOpacity:Math.min(.24,.08+intensity/180)}).addTo(hotspotRings);
        });
        points.forEach(item=>{
            const point=[Number(item.latitude),Number(item.longitude)];
            bounds.push(point);
            const status=String(item.status||"unknown").replaceAll("_"," ");
            const popup=`<div class="analytics-v2-popup"><strong>${esc(item.tracking_code||("Report #"+item.report_id))} · ${esc(item.title)}</strong><span>${esc(item.category)} · ${esc(status)}</span><span>${esc(item.location)}</span><span>Exact coordinates: ${Number(item.latitude).toFixed(6)}, ${Number(item.longitude).toFixed(6)}</span><span>${esc(dateText(item.created_at))}</span><button type="button" data-report-id="${Number(item.report_id)}">Open report details</button></div>`;
            const marker=L.circleMarker(point,{radius:7,color:"#fff",weight:2,fillColor:"#168b76",fillOpacity:.98});
            marker.bindPopup(popup).bindTooltip(`${esc(item.tracking_code||("Report #"+item.report_id))} · ${esc(item.title)}`,{direction:"top"}).addTo(markers);
        });
        mapBounds=points.length>1?L.latLngBounds(bounds):L.latLngBounds([bounds[0],bounds[0]]);
        if(points.length>1)map.fitBounds(mapBounds,{padding:[28,28],maxZoom:16});else map.setView(bounds[0],16);
        requestAnimationFrame(()=>map&&map.invalidateSize({pan:false}));
    }
    function renderReports(data) {
        const p=data.pagination||{page:1,pages:1,total:0},rows=data.reports||[];
        page=Number(p.page)||1;pages=Math.max(1,Number(p.pages)||1);
        $("analyticsPageLabel").textContent=`Page ${page} of ${pages}`;
        $("analyticsPrevious").disabled=page<=1;$("analyticsNext").disabled=page>=pages;
        $("analyticsComplaintRows").innerHTML=rows.length?rows.map(r=>{
            const status=String(r.status||"unknown"),label=status.replaceAll("_"," ").replace(/^./,c=>c.toUpperCase());
            return `<tr><td><button type="button" class="analytics-v2-report-link" data-report-id="${Number(r.report_id)}">${esc(r.tracking_code||("Report #"+r.report_id))}</button></td><td>${esc(r.title||"Untitled report")}</td><td>${esc(r.category||"—")}</td><td>${esc(dateText(r.created_at))}</td><td><span class="analytics-v2-pill">${esc(label)}</span></td><td>${esc(r.priority||"—")}</td></tr>`;
        }).join(""):'<tr><td colspan="6" class="analytics-v2-empty">No reports match these filters.</td></tr>';
    }
    function fillOptions(data) {
        const category=form.elements.category,selected=category.value;
        category.innerHTML='<option value="">All issue types</option>'+(data.options?.categories||[]).map(x=>`<option value="${esc(x)}">${esc(x)}</option>`).join("");
        category.value=selected;
    }
    function render(data) {
        latest=data;fillOptions(data);renderMetrics(data);renderIssues(data);renderLocations(data);
        renderTrend(data.series||[]);renderStatuses(data.statuses||[]);renderMap(data.map_locations||data.locations||[]);renderReports(data);
    }
    async function load(force=false) {
        if($("analytics").hidden)return;
        const id=++requestId;showError("");
        const query=params().toString();$("analyticsUpdatedAt").textContent="Updating…";
        try{
            const response=await fetch(`/api/admin/analytics?${query}`,{headers:{Accept:"application/json"},cache:"no-store"});
            const data=await response.json();
            if(!response.ok||!data.success)throw new Error(data.message||"Analytics could not be loaded.");
            if(id!==requestId)return;
            render(data);
            const updated=data.updated_at?new Date(data.updated_at):new Date();
            $("analyticsUpdatedAt").textContent="Updated "+updated.toLocaleTimeString([],{hour:"numeric",minute:"2-digit"});
        }catch(error){if(id===requestId){$("analyticsUpdatedAt").textContent="Unable to update";showError(error.message||"Please try again.");}}
    }
    window.loadAdminAnalytics=()=>{if(!initialized)initialized=true;load();};
    function setLocation(key){if(!key)return;form.elements.location.value=key;page=1;load();}
    $("analyticsMapReset")?.addEventListener("click",()=>{if(!map)return;form.elements.location.value="";page=1;load();if(mapBounds&&mapBounds.isValid())map.fitBounds(mapBounds,{padding:[28,28],maxZoom:12});else map.setView([23.685,90.3563],7);});
    function setCategory(value){if(!value)return;form.elements.category.value=value;page=1;load();}
    form.elements.range.addEventListener("change",()=>{const custom=form.elements.range.value==="custom";document.querySelectorAll(".analytics-v2-custom-date").forEach(x=>x.hidden=!custom);});
    form.addEventListener("submit",e=>{e.preventDefault();page=1;load();});
    form.addEventListener("reset",()=>setTimeout(()=>{page=1;document.querySelectorAll(".analytics-v2-custom-date").forEach(x=>x.hidden=true);$("analyticsSearch").value="";$("analyticsSort").value="newest";load();},0));
    $("analyticsRefresh").addEventListener("click",e=>{const b=e.currentTarget;b.disabled=true;b.classList.add("loading");load(true).finally(()=>{b.disabled=false;b.classList.remove("loading");});});
    $("analyticsCategories").addEventListener("click",e=>{const b=e.target.closest("[data-issue-category]");if(b)setCategory(b.dataset.issueCategory);});
    $("analyticsLocationRankings").addEventListener("click",e=>{const b=e.target.closest("[data-location-key]");if(b)setLocation(b.dataset.locationKey);});
    $("analyticsMap").addEventListener("click",e=>{const report=e.target.closest("[data-report-id]");if(report){window.openAdminAnalyticsReport?.(report.dataset.reportId);return;}const b=e.target.closest("[data-location-key]");if(b)setLocation(b.dataset.locationKey);});
    form.elements.location.addEventListener("change",()=>{page=1;load();});
    form.elements.category.addEventListener("change",()=>{page=1;load();});
    $("analyticsSearch").addEventListener("input",()=>{clearTimeout(searchTimer);searchTimer=setTimeout(()=>{page=1;load();},300);});
    $("analyticsSort").addEventListener("change",()=>{page=1;load();});
    $("analyticsPrevious").addEventListener("click",()=>{if(page>1){page--;load();}});
    $("analyticsNext").addEventListener("click",()=>{if(page<pages){page++;load();}});
    $("analyticsComplaintRows").addEventListener("click",e=>{const b=e.target.closest("[data-report-id]");if(b)window.openAdminAnalyticsReport?.(b.dataset.reportId);});
    $("analyticsExportReports").addEventListener("click",()=>{const p=params();p.set("type","complaints");window.location.href="/api/admin/analytics/export?"+p.toString();});
    window.addEventListener("civic-admin-language-change",()=>{if(initialized&&!$("analytics").hidden)load();});
    document.addEventListener("visibilitychange",()=>{if(initialized&&!document.hidden&&!$("analytics").hidden)load(true);});
    setInterval(()=>{if(initialized&&!document.hidden&&!$("analytics").hidden)load(true);},120000);
})();