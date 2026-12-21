"use strict";

const $ = id => document.getElementById(id);
let dashboardData = { cases: [], feedback: [], repeated_delays: [], stats: {} };
let authorityAnnouncements = [];
let dashboardRefreshInProgress = false;
let currentLanguage = localStorage.getItem("civicFixLanguage") === "bn" ? "bn" : "en";
let currentTheme = localStorage.getItem("civicFixTheme") ||
    (window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light");

const translations = {
    en: {
        authorityPortal:"AUTHORITY PORTAL",oversight:"OVERSIGHT",dashboard:"Dashboard",caseDelays:"Case delays",citizenFeedback:"Citizen feedback",oversightOnly:"Oversight view",oversightHint:"Review progress across assigned institutions.",logout:"Log out",backHome:"← Back to homepage",openNavigation:"Open navigation",oversightWorkspace:"CIVIC FIX · OVERSIGHT",dashboardTitle:"Authority Dashboard",authorityRole:"Authority",loadingAccount:"Loading account…",adminForwardingBreaches:"Admin forwarding SLA breaches",unforwardedAfterFiveDays:"Reports not forwarded within 5 days",forwardingBreachesOnly:"Admin forwarding breaches",forwardingBreach:"Admin failed to forward within 5 days",heroKicker:"PUBLIC SERVICE OVERSIGHT",heroTitle:"See where cases need attention.",heroDescription:"Track overdue reports, service targets, recurring delays and what citizens are saying.",refresh:"Refresh data",overdueCases:"Overdue cases",openCasesPastTarget:"Open cases past target",slaBreaches:"SLA breaches",staleCases:"Cases with no timely update",recentComments:"Recent citizen comments",repeatedDelays:"Repeated delays",institutionsWithRepeat:"Institutions with multiple overdue cases",slaPolicy:"SLA monitoring policy",slaPolicyText:"Admins must forward every new report to the responsible institution within 5 days of submission. After 120 hours without an assignment, the report is marked as an admin forwarding SLA breach and appears here. Existing institution work targets remain in place.",needsAttention:"NEEDS ATTENTION",delayReviewTitle:"Overdue cases & SLA breaches",delayReviewDescription:"Open cases grouped by the institution handling them.",allDelayed:"All delayed",overdueOnly:"Overdue",breachesOnly:"SLA breaches",report:"Report",institution:"Institution",status:"Status",caseAge:"Age",targetDate:"Target end",lastUpdate:"Last update",signal:"Signal",loadingData:"Loading oversight data…",patterns:"PATTERNS",repeatTitle:"Repeated delays by institution",repeatDescription:"Institutions with more than one overdue open case.",citizenVoice:"CITIZEN VOICE",feedbackTitle:"Recent citizen feedback",feedbackDescription:"Comments posted by citizens on their reports.",footer:"Better services through transparent follow-up.",days:"days",overdue:"Overdue",breach:"SLA breach",both:"Overdue + breach",noDelayed:"No overdue cases or SLA breaches.",noRepeated:"No institution has multiple overdue cases.",noFeedback:"No citizen comments have been submitted yet.",unknownInstitution:"Unassigned",awaiting:"Awaiting action",inProgress:"In progress",submitted:"Submitted",underReview:"Under review",forwarded:"Forwarded",resolved:"Resolved",closed:"Closed",rejected:"Rejected",updated:"Last refreshed",switchToDark:"Switch to dark mode",switchToLight:"Switch to light mode",switchToBangla:"Switch to Bangla",switchToEnglish:"Switch to English",loadError:"Unable to load authority dashboard data.",signIn:"Please sign in with an authority account."
    },
    bn: {
        authorityPortal:"কর্তৃপক্ষ পোর্টাল",oversight:"তদারকি",dashboard:"ড্যাশবোর্ড",caseDelays:"প্রতিবেদনে বিলম্ব",citizenFeedback:"নাগরিক মতামত",oversightOnly:"তদারকি প্যানেল",oversightHint:"সংশ্লিষ্ট প্রতিষ্ঠানগুলোর অগ্রগতি পর্যালোচনা করুন।",logout:"লগ আউট",backHome:"← হোমপেজে ফিরুন",openNavigation:"নেভিগেশন খুলুন",oversightWorkspace:"CIVIC FIX · তদারকি",dashboardTitle:"কর্তৃপক্ষ ড্যাশবোর্ড",authorityRole:"কর্তৃপক্ষ",loadingAccount:"অ্যাকাউন্ট লোড হচ্ছে…",adminForwardingBreaches:"প্রশাসকের ফরওয়ার্ডিং SLA লঙ্ঘন",unforwardedAfterFiveDays:"৫ দিনের মধ্যে পাঠানো হয়নি",forwardingBreachesOnly:"ফরওয়ার্ডিং SLA লঙ্ঘন",forwardingBreach:"৫ দিনের মধ্যে প্রতিষ্ঠানকে পাঠানো হয়নি",heroKicker:"জনসেবা তদারকি",heroTitle:"কোন মামলায় নজর দেওয়া দরকার দেখুন।",heroDescription:"বিলম্বিত প্রতিবেদন, সেবার সময়সীমা, পুনরাবৃত্ত বিলম্ব ও নাগরিক মতামত দেখুন।",refresh:"তথ্য রিফ্রেশ",overdueCases:"সময় পেরোনো প্রতিবেদন",openCasesPastTarget:"নির্ধারিত সময়ের বাইরে খোলা প্রতিবেদন",slaBreaches:"SLA লঙ্ঘন",staleCases:"সময়মতো আপডেট হয়নি",recentComments:"সাম্প্রতিক নাগরিক মন্তব্য",repeatedDelays:"পুনরাবৃত্ত বিলম্ব",institutionsWithRepeat:"একাধিক বিলম্বিত প্রতিবেদন আছে এমন প্রতিষ্ঠান",slaPolicy:"SLA পর্যবেক্ষণ নীতি",slaPolicyText:"প্রতিটি নতুন প্রতিবেদন জমার ৫ দিনের মধ্যে প্রশাসককে দায়িত্বপ্রাপ্ত প্রতিষ্ঠানে পাঠাতে হবে। ১২০ ঘণ্টার মধ্যে বরাদ্দ না হলে সেটি প্রশাসনিক SLA লঙ্ঘন হিসেবে চিহ্নিত হয়ে এখানে দেখা যাবে। প্রতিষ্ঠানের কাজের বিদ্যমান সময়সীমা অপরিবর্তিত থাকবে।",needsAttention:"মনোযোগ প্রয়োজন",delayReviewTitle:"বিলম্বিত প্রতিবেদন ও SLA লঙ্ঘন",delayReviewDescription:"দায়িত্বপ্রাপ্ত প্রতিষ্ঠান অনুযায়ী খোলা প্রতিবেদন।",allDelayed:"সব বিলম্বিত",overdueOnly:"সময় পেরিয়েছে",breachesOnly:"SLA লঙ্ঘন",report:"প্রতিবেদন",institution:"প্রতিষ্ঠান",status:"অবস্থা",caseAge:"সময়কাল",targetDate:"সমাপ্তির লক্ষ্যমাত্রা",lastUpdate:"শেষ আপডেট",signal:"সংকেত",loadingData:"তদারকির তথ্য লোড হচ্ছে…",patterns:"ধারা",repeatTitle:"প্রতিষ্ঠানভিত্তিক পুনরাবৃত্ত বিলম্ব",repeatDescription:"একাধিক সময়োত্তীর্ণ প্রতিবেদন আছে এমন প্রতিষ্ঠান।",citizenVoice:"নাগরিকের মতামত",feedbackTitle:"সাম্প্রতিক নাগরিক মতামত",feedbackDescription:"নাগরিকদের প্রতিবেদনে করা মন্তব্য।",footer:"স্বচ্ছ তদারকিতে উন্নত সেবা।",days:"দিন",overdue:"সময় পেরিয়েছে",breach:"SLA লঙ্ঘন",both:"সময় পেরিয়েছে + লঙ্ঘন",noDelayed:"কোনো বিলম্বিত প্রতিবেদন বা SLA লঙ্ঘন নেই।",noRepeated:"কোনো প্রতিষ্ঠানে একাধিক বিলম্বিত প্রতিবেদন নেই।",noFeedback:"এখনো কোনো নাগরিক মন্তব্য জমা পড়েনি।",unknownInstitution:"বরাদ্দ হয়নি",awaiting:"কাজের অপেক্ষায়",inProgress:"কাজ চলছে",submitted:"জমা হয়েছে",underReview:"পর্যালোচনাধীন",forwarded:"পাঠানো হয়েছে",resolved:"সমাধান হয়েছে",closed:"বন্ধ",rejected:"বাতিল",updated:"সর্বশেষ রিফ্রেশ",switchToDark:"ডার্ক মোড চালু করুন",switchToLight:"লাইট মোড চালু করুন",switchToBangla:"বাংলায় পরিবর্তন করুন",switchToEnglish:"ইংরেজিতে পরিবর্তন করুন",loadError:"কর্তৃপক্ষ ড্যাশবোর্ডের তথ্য লোড করা যায়নি।",signIn:"কর্তৃপক্ষ অ্যাকাউন্ট দিয়ে লগইন করুন।"
    }
};

function t(key) { return translations[currentLanguage][key] || translations.en[key] || key; }
Object.assign(translations.en, { notifications:"Notifications", notificationDescription:"Updates from administrators and institutions appear here.", markRead:"Mark read", noNotifications:"You're all caught up." });
Object.assign(translations.bn, { notifications:"নোটিফিকেশন", notificationDescription:"প্রশাসক ও প্রতিষ্ঠানের পাঠানো আপডেট এখানে দেখা যাবে।", markRead:"পড়া হয়েছে", noNotifications:"নতুন কোনো আপডেট নেই।" });
Object.assign(translations.en, { announcements:"Announcements", announcementDescription:"Send updates to citizens, admins and institutions.", announcementTitle:"Title", announcementTitlePlaceholder:"Short announcement title", announcementMessage:"Message", announcementMessagePlaceholder:"Write an update or announcement…", announcementAudience:"Send to", citizens:"Citizens", admins:"Admins", institutions:"Institutions", chooseInstitution:"Choose institution", selectInstitutionPlaceholder:"Select an institution", institutionRecipientsRequired:"Choose WASA, City Corporation or Pollibiddut to send to an institution.", publishAnnouncement:"Publish announcement", sentAnnouncements:"Sent announcements", noSentAnnouncements:"You have not published any announcements yet.", announcementPublished:"Announcement sent to the selected groups.", announcementError:"Choose at least one audience and enter a title and message.", refreshComplete:"Authority dashboard refreshed.", refreshing:"Refreshing…" });
Object.assign(translations.bn, { announcements:"ঘোষণা", announcementDescription:"নাগরিক, প্রশাসক ও প্রতিষ্ঠানকে আপডেট পাঠান।", announcementTitle:"শিরোনাম", announcementTitlePlaceholder:"ঘোষণার সংক্ষিপ্ত শিরোনাম", announcementMessage:"বার্তা", announcementMessagePlaceholder:"আপডেট বা ঘোষণা লিখুন…", announcementAudience:"পাঠানো হবে", citizens:"নাগরিক", admins:"প্রশাসক", institutions:"প্রতিষ্ঠান", chooseInstitution:"প্রতিষ্ঠান নির্বাচন করুন", selectInstitutionPlaceholder:"একটি প্রতিষ্ঠান নির্বাচন করুন", institutionRecipientsRequired:"প্রতিষ্ঠানে পাঠাতে WASA, City Corporation অথবা Pollibiddut নির্বাচন করুন।", publishAnnouncement:"ঘোষণা প্রকাশ করুন", sentAnnouncements:"প্রকাশিত ঘোষণা", noSentAnnouncements:"আপনি এখনো কোনো ঘোষণা প্রকাশ করেননি।", announcementPublished:"নির্বাচিত গ্রুপগুলোতে ঘোষণা পাঠানো হয়েছে।", announcementError:"অন্তত একটি প্রাপক নির্বাচন করে শিরোনাম ও বার্তা লিখুন।", refreshComplete:"কর্তৃপক্ষের ড্যাশবোর্ড রিফ্রেশ হয়েছে।", refreshing:"রিফ্রেশ হচ্ছে…" });
function escapeHTML(value) { return String(value ?? "").replace(/[&<>"']/g, char => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[char])); }
function setTheme(theme) {
    currentTheme = theme === "dark" ? "dark" : "light";
    document.documentElement.dataset.civicfixTheme = currentTheme;
    document.body.classList.toggle("dark", currentTheme === "dark");
    localStorage.setItem("civicFixTheme", currentTheme);
    const button = $("themeToggle");
    button.textContent = currentTheme === "dark" ? "☀" : "☾";
    button.setAttribute("aria-label", t(currentTheme === "dark" ? "switchToLight" : "switchToDark"));
    button.setAttribute("aria-pressed", currentTheme === "dark" ? "true" : "false");
    button.title = t(currentTheme === "dark" ? "switchToLight" : "switchToDark");
}
function applyLanguage() {
    document.documentElement.lang = currentLanguage;
    document.title = currentLanguage === "bn" ? "কর্তৃপক্ষ ড্যাশবোর্ড | Civic Fix" : "Authority Dashboard | Civic Fix";
    document.querySelectorAll("[data-i18n]").forEach(element => { element.textContent = t(element.dataset.i18n); });
    document.querySelectorAll("[data-i18n-aria]").forEach(element => element.setAttribute("aria-label", t(element.dataset.i18nAria)));
    $("languageToggle").textContent = currentLanguage === "en" ? "বাংলা" : "English";
    $("languageToggle").setAttribute("aria-label", t(currentLanguage === "en" ? "switchToBangla" : "switchToEnglish"));
    setTheme(currentTheme);
    renderDashboard();
}
async function apiRequest(url, options = {}) {
    const response = await fetch(url, { credentials:"same-origin", ...options, headers:{"Content-Type":"application/json",...(options.headers||{})} });
    const data = await response.json().catch(() => ({}));
    if (response.status === 401) { location.replace("/login.html?role=authority"); throw new Error(t("signIn")); }
    if (response.status === 403) { location.replace("/login.html?role=authority"); throw new Error(t("signIn")); }
    if (!response.ok || !data.success) throw new Error(data.message || t("loadError"));
    return data;
}
function initials(value) {
    return String(value || "Civic Fix").trim().split(/\s+/).slice(0, 2).map(part => part[0] || "").join("").toUpperCase() || "CF";
}
function avatarMarkup({ name, profileImage, institutionLogo, type = "citizen" } = {}) {
    const image = type === "institution" ? institutionLogo : profileImage;
    const fallback = initials(name);
    const className = type === "institution" ? "authority-person-avatar institution-avatar" : "authority-person-avatar";
    return `<span class="${className}" aria-hidden="true">${image ? `<img src="${escapeHTML(image)}" alt="" loading="lazy" data-fallback="${escapeHTML(fallback)}" onerror="this.parentElement.textContent=this.dataset.fallback">` : escapeHTML(fallback)}</span>`;
}
async function loadAuthorityProfile() {
    try {
        const data = await apiRequest("/api/authority/profile");
        const profile = data.profile || {};
        $("accountName").textContent = profile.full_name || "Civic Fix Authority";
        $("accountAvatar").innerHTML = profile.profile_image
            ? `<img src="${escapeHTML(profile.profile_image)}" alt="" data-fallback="${escapeHTML(initials(profile.full_name))}" onerror="this.parentElement.textContent=this.dataset.fallback">`
            : escapeHTML(initials(profile.full_name));
        $("accountAvatar").setAttribute("aria-label", profile.full_name || "Authority profile");
    } catch (error) {
        console.warn("Authority profile unavailable:", error.message);
    }
}
function statusText(status) {
    const key = String(status || "").toLowerCase();
    const keys = {pending:"awaiting",submitted:"submitted",under_review:"underReview",forwarded:"forwarded",in_progress:"inProgress",resolved:"resolved",closed:"closed",rejected:"rejected"};
    return t(keys[key] || key);
}
function renderCases() {
    const filter = $("caseFilter").value;
    const cases = dashboardData.cases.filter(item => item.is_overdue || item.is_sla_breached).filter(item => filter === "all" || (filter === "overdue" ? item.is_overdue : filter === "forwarding" ? item.is_forwarding_sla_breached : item.is_sla_breached));
    const body = $("caseRows");
    if (!cases.length) { body.innerHTML = `<tr><td colspan="7" class="table-state">${escapeHTML(t("noDelayed"))}</td></tr>`; return; }
    body.innerHTML = cases.map(item => {
        const signalKey = item.is_forwarding_sla_breached ? "forwardingBreach" : item.is_overdue && item.is_sla_breached ? "both" : item.is_sla_breached ? "breach" : "overdue";
        const signalClass = signalKey === "both" ? "both" : item.is_forwarding_sla_breached ? "forwarding" : signalKey;
        const age = Number(item.age_days).toLocaleString(currentLanguage === "bn" ? "bn-BD" : "en-US");
        const since = Number(item.days_since_update).toLocaleString(currentLanguage === "bn" ? "bn-BD" : "en-US");
        const dateText = String(item.awaiting_admin_forward ? item.forwarding_deadline_at || "" : item.institution_target_end_date || "").slice(0, 10);
        const [year, month, day] = dateText.split("-").map(Number);
        const deadline = year && month && day ? new Date(year, month - 1, day).toLocaleDateString(currentLanguage === "bn" ? "bn-BD" : "en-GB", { day:"2-digit", month:"short", year:"numeric" }) : "—";
        return `<tr class="${item.is_forwarding_sla_breached ? "forwarding-breach-row" : ""}"><td><span class="report-cell"><strong>${escapeHTML(item.title || "Untitled")}</strong><small>${escapeHTML(item.tracking_code || `#${item.report_id}`)}</small></span></td><td><span class="authority-institution-cell">${avatarMarkup({name:item.institution_name || t("unknownInstitution"),institutionLogo:item.institution_logo,type:"institution"})}<span>${escapeHTML(item.institution_name || t("unknownInstitution"))}</span></span></td><td><span class="status-pill ${escapeHTML(String(item.status).toLowerCase())}">${escapeHTML(statusText(item.status))}</span></td><td>${age} ${escapeHTML(t("days"))}</td><td>${escapeHTML(deadline)}</td><td>${since} ${escapeHTML(t("days"))}</td><td><span class="signal-pill ${signalClass}">${escapeHTML(t(signalKey))}</span></td></tr>`;
    }).join("");
}
function renderRepeats() {
    const list = $("repeatList");
    const repeats = dashboardData.repeated_delays || [];
    if (!repeats.length) { list.innerHTML = `<div class="table-state">${escapeHTML(t("noRepeated"))}</div>`; return; }
    list.innerHTML = repeats.map(item => `<article class="repeat-item"><span><strong>${escapeHTML(item.institution_name || t("unknownInstitution"))}</strong><small>${Number(item.oldest_case_days).toLocaleString(currentLanguage === "bn" ? "bn-BD" : "en-US")} ${escapeHTML(t("days"))} · ${escapeHTML(t("overdue"))}</small></span><span class="repeat-count">${Number(item.overdue_cases).toLocaleString(currentLanguage === "bn" ? "bn-BD" : "en-US")}</span></article>`).join("");
}
function renderFeedback() {
    const feedback = dashboardData.feedback || [];
    $("feedbackSectionCount").textContent = Number(feedback.length).toLocaleString(currentLanguage === "bn" ? "bn-BD" : "en-US");
    if (!feedback.length) { $("feedbackList").innerHTML = `<div class="table-state">${escapeHTML(t("noFeedback"))}</div>`; return; }
    $("feedbackList").innerHTML = feedback.map(item => {
        let images = [];
        try { images = Array.isArray(item.comment_image_urls) ? item.comment_image_urls : JSON.parse(item.comment_image_urls || "[]"); } catch (_error) {}
        const photos = images.filter(url => typeof url === "string" && (url.startsWith("https://") || url.startsWith("/uploads/"))).map(url => `<a href="${escapeHTML(url)}" target="_blank" rel="noopener noreferrer"><img class="authority-feedback-photo" src="${escapeHTML(url)}" alt="Citizen report photo" loading="lazy"></a>`).join("");
        return `<article class="feedback-item"><header class="authority-feedback-author">${avatarMarkup({name:item.citizen_name,profileImage:item.citizen_profile_image})}<strong>${escapeHTML(item.citizen_name || "Citizen")}</strong><span>${escapeHTML(item.institution_name || t("unknownInstitution"))}</span></header><p>${escapeHTML(item.comment_text || "")}</p>${photos ? `<div class="authority-feedback-photos">${photos}</div>` : ""}<footer><span>${escapeHTML(item.tracking_code || `#${item.report_id}`)}</span><span>${escapeHTML(new Date(item.created_at).toLocaleDateString(currentLanguage === "bn" ? "bn-BD" : "en-GB", {day:"2-digit",month:"short",year:"numeric",timeZone:"Asia/Dhaka"}))}</span></footer></article>`;
    }).join("");
}
function renderDashboard() {
    const locale = currentLanguage === "bn" ? "bn-BD" : "en-US";
    $("overdueCount").textContent = Number(dashboardData.stats?.overdue_cases || 0).toLocaleString(locale);
    $("breachCount").textContent = Number(dashboardData.stats?.sla_breaches || 0).toLocaleString(locale);
    $("feedbackCount").textContent = Number(dashboardData.stats?.citizen_feedback || 0).toLocaleString(locale);
    $("repeatCount").textContent = Number(dashboardData.stats?.repeated_delays || 0).toLocaleString(locale);
    $("forwardingBreachCount").textContent = Number(dashboardData.stats?.admin_forwarding_breaches || 0).toLocaleString(locale);
    const overdueBadge = $("navOverdueCount");
    const alertTotal = Number(dashboardData.stats?.overdue_cases || 0) + Number(dashboardData.stats?.admin_forwarding_breaches || 0);
    overdueBadge.textContent = alertTotal.toLocaleString(locale);
    overdueBadge.hidden = !alertTotal;
    renderCases(); renderRepeats(); renderFeedback();
}
function showAuthorityPage(page) {
    const pageId = ({ dashboard:"dashboardPage", caseDelays:"caseDelaysPage", feedback:"feedbackPage", notifications:"notificationsPage", announcements:"announcementsPage" })[page] || "dashboardPage";
    document.querySelectorAll(".authority-page").forEach(section => { section.hidden = section.id !== pageId; });
    document.querySelectorAll(".authority-nav [data-page]").forEach(link => {
        const active = link.dataset.page === page;
        link.classList.toggle("active", active);
        if (active) link.setAttribute("aria-current", "page");
        else link.removeAttribute("aria-current");
    });
    $("authoritySidebar").classList.remove("open");
    $("menuButton").setAttribute("aria-expanded", "false");
    if (page === "notifications") loadAuthorityNotifications();
    if (page === "announcements") loadAuthoritySentAnnouncements();
}
async function loadAuthoritySentAnnouncements() {
    const target = $("authoritySentAnnouncements");
    if (!target) return;
    target.innerHTML = `<div class="table-state">${escapeHTML(t("loadingData"))}</div>`;
    try {
        const data = await apiRequest("/api/authority/announcements");
        const labels = { citizen:"citizens", admin:"admins", institution:"institutions" };
        target.innerHTML = (data.announcements || []).map(item => {
            const audienceNames = String(item.audiences || "").split(",").filter(Boolean).map(value => t(labels[value] || value));
            if (item.institution_names) audienceNames.push(`${t("institutions")}: ${item.institution_names}`);
            return `<article class="authority-sent-announcement"><div><strong>${escapeHTML(item.title)}</strong><p>${escapeHTML(item.message)}</p><small>${escapeHTML(audienceNames.join(", "))}</small><time>${escapeHTML(new Date(item.created_at).toLocaleString(currentLanguage === "bn" ? "bn-BD" : "en-US", { day:"2-digit", month:"short", year:"numeric", hour:"2-digit", minute:"2-digit", hour12:true, timeZone:"Asia/Dhaka" }))}</time></div></article>`;
        }).join("") || `<div class="table-state">${escapeHTML(t("noSentAnnouncements"))}</div>`;
    } catch (error) { target.innerHTML = `<div class="table-state">${escapeHTML(error.message || t("loadError"))}</div>`; }
}
async function loadAuthorityNotifications() {
    const list = $("authorityNotificationList");
    try {
        const data = await apiRequest("/api/notifications");
        authorityAnnouncements = data.notifications || [];
        const unread = authorityAnnouncements.filter(item => !item.is_read).length;
        const badge = $("navNotificationCount"); badge.textContent = String(unread); badge.hidden = unread === 0;
        if (!authorityAnnouncements.length) { list.innerHTML = `<div class="table-state">${escapeHTML(t("noNotifications"))}</div>`; return; }
        list.innerHTML = authorityAnnouncements.map(item => {
            const senderType = item.sender_type || "system";
            const senderName = item.sender_person_name || item.sender_name || "Civic Fix";
            const avatar = avatarMarkup({name:senderName,profileImage:item.sender_profile_image,institutionLogo:item.sender_institution_logo,type:senderType});
            return `<article class="authority-notification ${item.is_read ? "read" : "unread"}">${avatar}<div class="authority-notification-body"><strong>${escapeHTML(item.title || "Civic Fix update")}</strong><p>${escapeHTML(item.message || "")}</p><small>${escapeHTML(item.sender_name || senderName)}${item.sender_role ? " · " + escapeHTML(item.sender_role) : ""}${item.report_title ? ` · ${escapeHTML(item.report_title)}` : ""}</small><time>${escapeHTML(new Date(item.created_at).toLocaleString(currentLanguage === "bn" ? "bn-BD" : "en-US", { day:"2-digit", month:"short", year:"numeric", hour:"2-digit", minute:"2-digit", hour12:true, timeZone:"Asia/Dhaka" }))}</time></div>${item.is_read ? "" : `<button type="button" class="refresh-button" data-read-announcement="${Number(item.announcement_id)}">${escapeHTML(t("markRead"))}</button>`}</article>`;
        }).join("");
    } catch (error) { list.innerHTML = `<div class="table-state">${escapeHTML(error.message || t("loadError"))}</div>`; }
}
async function loadDashboard(showSuccess = false) {
    if (dashboardRefreshInProgress) return;
    dashboardRefreshInProgress = true;
    const refreshButton = $("refreshButton");
    const refreshLabel = refreshButton.querySelector('[data-i18n="refresh"]');
    refreshButton.disabled = true;
    refreshButton.setAttribute("aria-busy", "true");
    if (refreshLabel) refreshLabel.textContent = t("refreshing");
    try {
        const dashboard = await apiRequest("/api/authority/dashboard");
        dashboardData = dashboard;
        await loadAuthorityProfile();
        renderDashboard();
        await loadAuthorityNotifications();
        $("lastRefreshed").textContent = `${t("updated")}: ${new Date().toLocaleTimeString(currentLanguage === "bn" ? "bn-BD" : "en-US", {hour:"2-digit",minute:"2-digit",hour12:true,timeZone:"Asia/Dhaka"})}`;
        if (showSuccess) showToast(t("refreshComplete"));
    } catch (error) {
        if (error.message !== t("signIn")) showToast(error.message || t("loadError"));
    } finally {
        refreshButton.disabled = false;
        refreshButton.removeAttribute("aria-busy");
        if (refreshLabel) refreshLabel.textContent = t("refresh");
        dashboardRefreshInProgress = false;
    }
}
function showToast(message) { const toast = $("toast"); toast.textContent = message; toast.hidden = false; clearTimeout(showToast.timer); showToast.timer = setTimeout(() => { toast.hidden = true; }, 3500); }

$("refreshButton").addEventListener("click", () => loadDashboard(true));
$("refreshNotifications").addEventListener("click", loadAuthorityNotifications);
$("refreshAuthorityAnnouncements").addEventListener("click", loadAuthoritySentAnnouncements);
$("authorityAnnouncementForm").addEventListener("submit", async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const audiences = [...form.querySelectorAll('input[name="audiences"]:checked')].map(input => input.value);
    const title = form.elements.namedItem("title").value.trim();
    const message = form.elements.namedItem("message").value.trim();
    const institutionKey = form.elements.namedItem("institution_key").value;
    if (!audiences.length || !title || !message) { showToast(t("announcementError")); return; }
    if (audiences.includes("institution") && !institutionKey) { showToast(t("institutionRecipientsRequired")); return; }
    const submit = form.querySelector('button[type="submit"]');
    submit.disabled = true;
    try {
        await apiRequest("/api/authority/announcements", { method:"POST", body:JSON.stringify({ title, message, audiences, institution_key:institutionKey }) });
        form.reset();
        syncAuthorityInstitutionPicker();
        showToast(t("announcementPublished"));
        await loadAuthoritySentAnnouncements();
    } catch (error) { showToast(error.message || t("loadError")); }
    finally { submit.disabled = false; }
});
function syncAuthorityInstitutionPicker() {
    const checked = $("authorityInstitutionAudience").checked;
    $("authorityInstitutionPickerWrap").hidden = !checked;
    $("authorityInstitutionPicker").disabled = !checked;
    if (!checked) $("authorityInstitutionPicker").value = "";
}
$("authorityInstitutionAudience").addEventListener("change", syncAuthorityInstitutionPicker);
$("authorityNotificationList").addEventListener("click", async event => {
    const button = event.target.closest("[data-read-announcement]"); if (!button) return;
    button.disabled = true;
    try { await apiRequest(`/api/notifications/${Number(button.dataset.readAnnouncement)}/read`, { method:"POST", body:"{}" }); await loadAuthorityNotifications(); }
    catch (error) { showToast(error.message || t("loadError")); button.disabled = false; }
});
$("caseFilter").addEventListener("change", renderCases);
document.querySelectorAll("[data-metric-target]").forEach(card => card.addEventListener("click", () => {
    const page = card.dataset.metricTarget;
    showAuthorityPage(page);
    if (card.dataset.caseFilter) {
        $("caseFilter").value = card.dataset.caseFilter;
        renderCases();
    }
    if (card.dataset.highlight) {
        const target = document.querySelector(`.${CSS.escape(card.dataset.highlight)}`);
        if (target) {
            target.classList.remove("metric-target-highlight");
            void target.offsetWidth;
            target.classList.add("metric-target-highlight");
            window.setTimeout(() => target.classList.remove("metric-target-highlight"), 1800);
        }
    }
}));
$("themeToggle").addEventListener("click", () => setTheme(currentTheme === "dark" ? "light" : "dark"));
$("languageToggle").addEventListener("click", () => { currentLanguage = currentLanguage === "en" ? "bn" : "en"; localStorage.setItem("civicFixLanguage", currentLanguage); applyLanguage(); });
$("menuButton").addEventListener("click", () => { const open = $("authoritySidebar").classList.toggle("open"); $("menuButton").setAttribute("aria-expanded", String(open)); });
document.querySelectorAll(".authority-nav [data-page]").forEach(link => link.addEventListener("click", event => { event.preventDefault(); showAuthorityPage(link.dataset.page); }));
$("logoutButton").addEventListener("click", async () => { try { await apiRequest("/api/auth/logout", {method:"POST",body:"{}"}); } finally { location.replace("/login.html?role=authority"); } });
applyLanguage();
showAuthorityPage("dashboard");
loadDashboard();
window.setInterval(() => { if (!document.hidden) loadDashboard(); }, 60000);
