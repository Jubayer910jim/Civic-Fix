"use strict";

const $ = id => document.getElementById(id);
let reports = [];
let institutionProfile = null;
let reportsLoaded = false;
let currentLanguage = localStorage.getItem("civicFixLanguage") === "bn" ? "bn" : "en";
let currentTheme = localStorage.getItem("civicFixTheme") ||
    (window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light");
let activeConversationUser = null;
let inboxSearchTimer = null;
let inboxConversations = [];
let institutionAnnouncements = [];
let inboxRefreshTimer = null;
let institutionUnreadNotificationCount = 0;
let previousInstitutionUnreadCount = null;

const translations = {
    en: {
        institutionPortal: "INSTITUTION PORTAL", workspace: "WORKSPACE", overview: "Overview", assignedReports: "Assigned reports",
        communityService: "Community service", progressTip: "Clear updates help citizens follow progress.", logout: "Log out", backHome: "← Back to homepage",
        openNavigation: "Open navigation", institutionWorkspace: "INSTITUTION WORKSPACE", institutionFallback: "Institution Portal",
        institutionAccount: "Institution account", reportManagement: "CIVIC FIX · REPORT MANAGEMENT", welcomeTitle: "Make progress visible.",
        welcomeDescription: "Review issues assigned to your institution and update citizens as your team works on them.",
        reportSummary: "Report summary", totalAssigned: "Total assigned", awaitingAction: "Awaiting action", inProgress: "In progress", resolved: "Resolved",
        yourQueue: "YOUR QUEUE", queueDescription: "Open a report to review details and update its progress.", refresh: "Refresh", refreshComplete: "Workspace data refreshed.",
        searchPlaceholder: "Search reports, categories or locations", filterStatus: "Filter by status", allStatuses: "All statuses",
        loadingReports: "Loading assigned reports…", footerMessage: "Working together for better communities", loadingAccount: "Loading account…",
        switchToBangla: "Switch to Bangla", switchToEnglish: "Switch to English", switchToDark: "Switch to dark mode", switchToLight: "Switch to light mode",
        selectInstitution: "Select an institution", communityProgress: "Community progress", pleaseSignIn: "Please sign in to your institution account.",
        requestFailed: "The request could not be completed.", noFilteredReports: "No reports match these filters.", noAssignedReports: "No reports have been assigned to your institution yet.",
        reportEvidence: "Report evidence", untitled: "Untitled report", generalIssue: "General issue", locationMissing: "Location not given",
        noDescription: "No description provided.", reportedBy: "Reported by", citizen: "Citizen", priority: "Priority", submitted: "Submitted",
        markInProgress: "Mark in progress", markResolved: "Mark resolved", scheduleRequired: "Save the work schedule before updating this report.", tryAgain: "Try again", reportUpdated: "Report progress updated.",
        operationsSnapshot: "OPERATIONS SNAPSHOT", workloadOverview: "Workload overview", workloadDescription: "A live view of scheduling and overdue work in your assigned queue.",
        overdueWork: "Overdue work", viewOverdue: "View overdue reports", scheduledWork: "Scheduled work", withTargetDates: "Reports with target dates",
        needsScheduling: "Needs scheduling", withoutTargetDates: "Open reports without a schedule",
        reportLocation: "Open report location", workSchedule: "Work schedule", plannedStart: "Planned start date", targetEnd: "Target completion date",
        scheduleSaved: "Schedule saved. The citizen and administrators were notified.", scheduleError: "Unable to save the work schedule.",
        scheduledPeriod: "Scheduled work", overdue: "Work is overdue", delayExplanation: "Progress or delay explanation", explanationPlaceholder: "Explain the current progress or why work is delayed…",
        postUpdate: "Post update", explanationPosted: "Update posted and shared with the citizen and administrators.", explanationError: "Unable to post the explanation.",
        resolutionNote: "Resolution note", resolutionNoteHelp: "Explain the work completed and how the case was resolved. This note is visible to the citizen and administrators.", saveResolutionNote: "Save resolution note", resolutionNoteSaved: "Resolution note saved and shared with the citizen and admins.",
        askAdministrator: "Ask an administrator to link this account to an institution.",
        pending: "Awaiting action", closed: "Closed", rejected: "Rejected", priorityColon: "Priority:",
        inbox: "Inbox", notifications: "Notifications", announcements: "Announcements", announcementDescription: "Share service updates with citizens, admins and authorities.", announcementTitle: "Title", announcementTitlePlaceholder: "Short announcement title", announcementMessage: "Message", announcementMessagePlaceholder: "Write the update or announcement…", announcementAudience: "Send to", citizens: "Citizens", admins: "Admins", authorities: "Authorities", publishAnnouncement: "Publish announcement", sentAnnouncements: "Sent announcements", loadingAnnouncements: "Loading announcements…", noSentAnnouncements: "You have not published any announcements yet.", announcementPublished: "Announcement sent to the selected groups.", announcementError: "Unable to publish the announcement.", directMessages: "DIRECT MESSAGES", inboxDescription: "Message registered citizens, administrators and other institution users.",
        findPeople: "Find people", peopleSearchPlaceholder: "Search name or username…", conversations: "Conversations", loadingConversations: "Loading conversations…",
        chooseConversation: "Choose someone to start a conversation.", writeMessage: "Write a message…", send: "Send", updates: "UPDATES",
        notificationDescription: "Official notifications from administrators and authorities appear here.", loadingNotifications: "Loading notifications…", markAllRead: "Mark all as read", markRead: "Mark read", read: "Read", unread: "Unread", unreadNotifications: "unread notifications", noConversations: "No conversations yet.",
        noSearchResults: "No registered users found.", searchPrompt: "Type at least 2 characters to search.", noNotifications: "You're all caught up.",
        noMessages: "No messages yet. Say hello!", messageSent: "Message sent.", conversationError: "Unable to load conversations.",
        messageError: "Unable to load messages.", sendError: "Unable to send message.", notificationFrom: "Message from", openChat: "Open conversation", searchError: "Unable to search users."
    },
    bn: {
        institutionPortal: "প্রতিষ্ঠান পোর্টাল", workspace: "কর্মক্ষেত্র", overview: "সংক্ষিপ্ত বিবরণ", assignedReports: "বরাদ্দকৃত প্রতিবেদন",
        communityService: "জনসেবা", progressTip: "নিয়মিত অগ্রগতির তথ্য নাগরিকদের আপডেট থাকতে সাহায্য করে।", logout: "লগ আউট", backHome: "← হোমপেজে ফিরুন",
        openNavigation: "নেভিগেশন খুলুন", institutionWorkspace: "প্রতিষ্ঠানের কর্মক্ষেত্র", institutionFallback: "প্রতিষ্ঠান পোর্টাল",
        institutionAccount: "প্রতিষ্ঠান অ্যাকাউন্ট", reportManagement: "CIVIC FIX · প্রতিবেদন পরিচালনা", welcomeTitle: "অগ্রগতি সবার সামনে আনুন।",
        welcomeDescription: "আপনার প্রতিষ্ঠানে বরাদ্দ করা সমস্যা পর্যালোচনা করুন এবং কাজ চলার সময় নাগরিকদের অগ্রগতি জানান।",
        reportSummary: "প্রতিবেদনের সারাংশ", totalAssigned: "মোট বরাদ্দ", awaitingAction: "কাজ শুরু হয়নি", inProgress: "কাজ চলছে", resolved: "সমাধান হয়েছে",
        yourQueue: "আপনার তালিকা", queueDescription: "বিস্তারিত দেখতে ও অগ্রগতি জানাতে একটি প্রতিবেদন খুলুন।", refresh: "রিফ্রেশ", refreshComplete: "কর্মক্ষেত্রের তথ্য রিফ্রেশ হয়েছে।",
        searchPlaceholder: "প্রতিবেদন, বিভাগ বা অবস্থান খুঁজুন", filterStatus: "অবস্থা অনুযায়ী দেখুন", allStatuses: "সব অবস্থা",
        loadingReports: "বরাদ্দকৃত প্রতিবেদন লোড হচ্ছে…", footerMessage: "উন্নত কমিউনিটির জন্য একসাথে কাজ করি", loadingAccount: "অ্যাকাউন্ট লোড হচ্ছে…",
        switchToBangla: "বাংলায় পরিবর্তন করুন", switchToEnglish: "ইংরেজিতে পরিবর্তন করুন", switchToDark: "ডার্ক মোড চালু করুন", switchToLight: "লাইট মোড চালু করুন",
        selectInstitution: "প্রতিষ্ঠান নির্বাচন করুন", communityProgress: "কমিউনিটির অগ্রগতি", pleaseSignIn: "আপনার প্রতিষ্ঠান অ্যাকাউন্টে লগইন করুন।",
        requestFailed: "অনুরোধটি সম্পন্ন করা যায়নি।", noFilteredReports: "এই ফিল্টারে কোনো প্রতিবেদন মেলেনি।", noAssignedReports: "আপনার প্রতিষ্ঠানে এখনো কোনো প্রতিবেদন বরাদ্দ হয়নি।",
        reportEvidence: "প্রতিবেদনের ছবি", untitled: "শিরোনামহীন প্রতিবেদন", generalIssue: "সাধারণ সমস্যা", locationMissing: "অবস্থান দেওয়া হয়নি",
        noDescription: "কোনো বিবরণ দেওয়া হয়নি।", reportedBy: "প্রতিবেদনকারী", citizen: "নাগরিক", priority: "অগ্রাধিকার", submitted: "জমা হয়েছে",
        markInProgress: "কাজ শুরু করুন", markResolved: "সমাধান চিহ্নিত করুন", scheduleRequired: "প্রতিবেদনের অবস্থা পরিবর্তনের আগে কাজের সময়সূচি সংরক্ষণ করুন।", tryAgain: "আবার চেষ্টা করুন", reportUpdated: "প্রতিবেদনের অগ্রগতি আপডেট হয়েছে।",
        operationsSnapshot: "কাজের সারসংক্ষেপ", workloadOverview: "কাজের অবস্থা", workloadDescription: "বরাদ্দকৃত প্রতিবেদনের সময়সূচি ও বিলম্বের হালনাগাদ চিত্র।",
        overdueWork: "সময়সীমা পেরিয়েছে", viewOverdue: "বিলম্বিত প্রতিবেদন দেখুন", scheduledWork: "সময়সূচি নির্ধারিত", withTargetDates: "লক্ষ্যমাত্রার তারিখসহ প্রতিবেদন",
        needsScheduling: "সময়সূচি প্রয়োজন", withoutTargetDates: "সময়সূচি ছাড়া চলমান প্রতিবেদন",
        reportLocation: "প্রতিবেদনের অবস্থান খুলুন", workSchedule: "কাজের সময়সূচি", plannedStart: "কাজ শুরুর তারিখ", targetEnd: "সমাধানের লক্ষ্যমাত্রার তারিখ",
        scheduleSaved: "সময়সূচি সংরক্ষিত হয়েছে। নাগরিক ও প্রশাসকদের জানানো হয়েছে।", scheduleError: "কাজের সময়সূচি সংরক্ষণ করা যায়নি।",
        scheduledPeriod: "নির্ধারিত কাজ", overdue: "কাজের সময়সীমা পেরিয়েছে", delayExplanation: "অগ্রগতি বা বিলম্বের ব্যাখ্যা", explanationPlaceholder: "বর্তমান অগ্রগতি বা কাজ দেরি হওয়ার কারণ লিখুন…",
        postUpdate: "আপডেট দিন", explanationPosted: "আপডেটটি নাগরিক ও প্রশাসকদের জানানো হয়েছে।", explanationError: "ব্যাখ্যাটি পাঠানো যায়নি।",
        resolutionNote: "সমাধান নোট", resolutionNoteHelp: "সম্পন্ন কাজ এবং কীভাবে সমস্যাটির সমাধান হয়েছে তা লিখুন। নাগরিক ও প্রশাসকেরা এই নোট দেখতে পাবেন।", saveResolutionNote: "সমাধান নোট সংরক্ষণ করুন", resolutionNoteSaved: "সমাধান নোট সংরক্ষণ করে নাগরিক ও প্রশাসকদের জানানো হয়েছে।",
        askAdministrator: "এই অ্যাকাউন্টটি কোনো প্রতিষ্ঠানের সঙ্গে যুক্ত করতে প্রশাসকের সঙ্গে যোগাযোগ করুন।",
        pending: "কাজ শুরু হয়নি", closed: "বন্ধ", rejected: "বাতিল", priorityColon: "অগ্রাধিকার:",
        inbox: "ইনবক্স", notifications: "নোটিফিকেশন", announcements: "ঘোষণা", announcementDescription: "নাগরিক, প্রশাসক ও কর্তৃপক্ষকে সেবার আপডেট জানান।", announcementTitle: "শিরোনাম", announcementTitlePlaceholder: "ঘোষণার সংক্ষিপ্ত শিরোনাম", announcementMessage: "বার্তা", announcementMessagePlaceholder: "আপডেট বা ঘোষণা লিখুন…", announcementAudience: "পাঠানো হবে", citizens: "নাগরিক", admins: "প্রশাসক", authorities: "কর্তৃপক্ষ", publishAnnouncement: "ঘোষণা প্রকাশ করুন", sentAnnouncements: "প্রকাশিত ঘোষণা", loadingAnnouncements: "ঘোষণা লোড হচ্ছে…", noSentAnnouncements: "আপনি এখনো কোনো ঘোষণা প্রকাশ করেননি।", announcementPublished: "নির্বাচিত গ্রুপগুলোতে ঘোষণা পাঠানো হয়েছে।", announcementError: "ঘোষণাটি প্রকাশ করা যায়নি।", directMessages: "সরাসরি বার্তা", inboxDescription: "নিবন্ধিত নাগরিক, প্রশাসক ও অন্য প্রতিষ্ঠানের ব্যবহারকারীদের বার্তা পাঠান।",
        findPeople: "ব্যবহারকারী খুঁজুন", peopleSearchPlaceholder: "নাম বা ইউজারনেম লিখুন…", conversations: "কথোপকথন", loadingConversations: "কথোপকথন লোড হচ্ছে…",
        chooseConversation: "কথোপকথন শুরু করতে কাউকে বেছে নিন।", writeMessage: "বার্তা লিখুন…", send: "পাঠান", updates: "আপডেট",
        notificationDescription: "প্রশাসক ও কর্তৃপক্ষের আনুষ্ঠানিক নোটিফিকেশন এখানে দেখা যাবে।", loadingNotifications: "নোটিফিকেশন লোড হচ্ছে…", markAllRead: "সবগুলো পঠিত হিসেবে চিহ্নিত করুন", markRead: "পঠিত হিসেবে চিহ্নিত করুন", read: "পঠিত", unread: "অপঠিত", unreadNotifications: "টি অপঠিত নোটিফিকেশন", noConversations: "এখনো কোনো কথোপকথন নেই।",
        noSearchResults: "কোনো নিবন্ধিত ব্যবহারকারী পাওয়া যায়নি।", searchPrompt: "খুঁজতে কমপক্ষে ২টি অক্ষর লিখুন।", noNotifications: "আপনি সব আপডেট দেখে ফেলেছেন।",
        noMessages: "কোনো বার্তা নেই। শুভেচ্ছা জানান!", messageSent: "বার্তা পাঠানো হয়েছে।", conversationError: "কথোপকথন লোড করা যায়নি।",
        messageError: "বার্তা লোড করা যায়নি।", sendError: "বার্তা পাঠানো যায়নি।", notificationFrom: "বার্তা পাঠিয়েছেন", openChat: "কথোপকথন খুলুন", searchError: "ব্যবহারকারী খোঁজা যায়নি।"
    }
};

function t(key) { return translations[currentLanguage][key] || translations.en[key] || key; }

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

function localizeInstitutionName(name) {
    const normalized = String(name || "").toLowerCase().replace(/[^a-z]/g, "");
    if (currentLanguage === "bn") {
        if (normalized.includes("wasa")) return "ওয়াসা";
        if (normalized.includes("citycorporation")) return "সিটি কর্পোরেশন";
        if (normalized.includes("pallibidyut") || normalized.includes("pollibiddut")) return "পল্লী বিদ্যুৎ";
    }
    return name || t("institutionFallback");
}

function setInstitutionAvatar(name, logoUrl = null) {
    const avatar = $("accountInitials");
    if (!avatar) return;
    const initials = String(name || "Civic Fix").split(/\s+/).filter(Boolean).slice(0, 2).map(word => word[0]).join("").toUpperCase();
    avatar.textContent = initials || "CF";
    avatar.removeAttribute("aria-label");
    if (!logoUrl) return;
    const image = document.createElement("img");
    image.src = logoUrl;
    image.alt = "";
    image.loading = "lazy";
    image.onerror = () => { avatar.replaceChildren(document.createTextNode(initials || "CF")); };
    avatar.replaceChildren(image);
    avatar.setAttribute("aria-label", `${name || "Institution"} logo`);
}

function applyLanguage() {
    document.documentElement.lang = currentLanguage;
    document.title = currentLanguage === "bn" ? "প্রতিষ্ঠান পোর্টাল | Civic Fix" : "Institution Portal | Civic Fix";
    document.querySelectorAll("[data-i18n]").forEach(element => { element.textContent = t(element.dataset.i18n); });
    document.querySelectorAll("[data-i18n-placeholder]").forEach(element => { element.placeholder = t(element.dataset.i18nPlaceholder); });
    document.querySelectorAll("[data-i18n-aria]").forEach(element => { element.setAttribute("aria-label", t(element.dataset.i18nAria)); });
    $("languageToggle").textContent = currentLanguage === "en" ? "বাংলা" : "English";
    $("languageToggle").setAttribute("aria-label", t(currentLanguage === "en" ? "switchToBangla" : "switchToEnglish"));
    $("languageToggle").title = t(currentLanguage === "en" ? "switchToBangla" : "switchToEnglish");
    if (institutionProfile) {
        $("institutionName").textContent = localizeInstitutionName(institutionProfile.institution_name);
        $("accountName").textContent = institutionProfile.full_name || localizeInstitutionName(institutionProfile.institution_name) || t("institutionAccount");
    }
    setTheme(currentTheme);
    renderStats(lastStats);
    if (reportsLoaded) renderReports();
    renderInboxPeople(inboxConversations, $("institutionConversationList"), t("noConversations"), true);
    renderNotifications();
}

let lastStats = {};

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;"
    }[char]));
}

function safeAssetUrl(value) {
    const url = String(value || "");
    return url.startsWith("/") || /^https:\/\//i.test(url) ? url : "";
}

async function apiUpload(url, formData) {
    const response = await fetch(url, { method: "POST", credentials: "same-origin", body: formData });
    const data = await response.json().catch(() => ({}));
    if (response.status === 401) {
        window.location.replace("/login.html?role=institution");
        throw new Error("Please sign in to your institution account.");
    }
    if (!response.ok || !data.success) throw new Error(data.message || "The upload could not be completed.");
    return data;
}

async function apiUploadPut(url, formData) {
    const response = await fetch(url, { method: "PUT", credentials: "same-origin", body: formData });
    const data = await response.json().catch(() => ({}));
    if (response.status === 401) {
        window.location.replace("/login.html?role=institution");
        throw new Error("Please sign in to your institution account.");
    }
    if (!response.ok || !data.success) throw new Error(data.message || "The upload could not be completed.");
    return data;
}

async function apiRequest(url, options = {}) {
    const response = await fetch(url, {
        credentials: "same-origin",
        ...options,
        headers: { "Content-Type": "application/json", ...(options.headers || {}) }
    });
    const data = await response.json().catch(() => ({}));
    if (response.status === 401) {
        window.location.replace("/login.html?role=institution");
        throw new Error("Please sign in to your institution account.");
    }
    if (!response.ok || !data.success) throw new Error(data.message || "The request could not be completed.");
    return data;
}

function showToast(message) {
    const toast = $("toast");
    toast.textContent = message;
    toast.hidden = false;
    clearTimeout(showToast.timer);
    showToast.timer = setTimeout(() => { toast.hidden = true; }, 3200);
}

function localizedError(error) {
    const message = String(error?.message || "");
    if (/sign in/i.test(message)) return t("pleaseSignIn");
    if (/not linked to an institution/i.test(message)) return t("askAdministrator");
    if (/request could not be completed/i.test(message)) return t("requestFailed");
    return message || t("requestFailed");
}

function formatDateTime(value) {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "" : date.toLocaleString(currentLanguage === "bn" ? "bn-BD" : "en-US", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: true, timeZone: "Asia/Dhaka" });
}

function formatNotificationDateTime(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    const locale = currentLanguage === "bn" ? "bn-BD" : "en-US";
    return `${date.toLocaleDateString(locale, { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Dhaka" })} · ${date.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit", hour12: true, timeZone: "Asia/Dhaka" })}`;
}

function formatMessageTime(value) {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "" : date.toLocaleString(currentLanguage === "bn" ? "bn-BD" : "en-US", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", hour12: true, timeZone: "Asia/Dhaka" });
}

function messageAvatar(user, extraClass = "") {
    const name = user.full_name || user.sender_name || user.username || user.sender_username || "?";
    const initials = name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join("").toUpperCase();
    const isInstitution = String(user.role || user.sender_role || "").toLowerCase() === "institution";
    const imageUrl = isInstitution ? (user.institution_logo || user.sender_institution_logo || user.profile_image || user.sender_profile_image) : (user.profile_image || user.sender_profile_image);
    return `<span class="institution-person-avatar ${extraClass}" aria-hidden="true">${imageUrl ? `<img src="${escapeHTML(imageUrl)}" alt="" loading="lazy" onerror="this.remove()">` : escapeHTML(initials || "?")}</span>`;
}

function renderInboxPeople(people, container, emptyText, showLastMessage = false) {
    if (!container) return;
    if (!people.length) { container.innerHTML = `<p class="inbox-list-empty">${escapeHTML(emptyText)}</p>`; return; }
    container.innerHTML = people.map(person => {
        const id = Number(person.user_id || person.other_user_id);
        const name = person.full_name || person.username || "User";
        const preview = showLastMessage ? `<small>${escapeHTML(person.message_text || "")}</small>` : "";
        return `<button type="button" class="institution-person" data-open-institution-chat="${id}" data-user-name="${escapeHTML(name)}">
            ${messageAvatar(person)}<span class="institution-person-copy"><strong>${escapeHTML(name)}</strong><small>@${escapeHTML(person.username || "user")} · ${escapeHTML(person.role || "user")}</small>${preview}</span>
            ${showLastMessage ? `<time>${escapeHTML(formatMessageTime(person.created_at))}</time>` : ""}
        </button>`;
    }).join("");
}

async function searchInstitutionUsers(query) {
    const results = $("institutionSearchResults");
    if (query.length < 2) { results.innerHTML = query ? `<p class="inbox-list-empty">${escapeHTML(t("searchPrompt"))}</p>` : ""; return; }
    try {
        const data = await apiRequest(`/api/messages/users?q=${encodeURIComponent(query)}`);
        renderInboxPeople(data.users || [], results, t("noSearchResults"));
    } catch (error) { results.innerHTML = `<p class="inbox-list-empty">${escapeHTML(error.message || t("searchError"))}</p>`; }
}

async function loadInstitutionConversations() {
    try {
        const data = await apiRequest("/api/messages/conversations");
        inboxConversations = data.conversations || [];
        renderInboxPeople(inboxConversations, $("institutionConversationList"), t("noConversations"), true);
        renderNotifications();
        return true;
    } catch (error) {
        $("institutionConversationList").innerHTML = `<p class="inbox-list-empty">${escapeHTML(error.message || t("conversationError"))}</p>`;
        return false;
    }
}

function bindInstitutionNotificationAvatarFallbacks(root) {
    root?.querySelectorAll("img[data-avatar-fallback]").forEach(image => {
        image.addEventListener("error", () => {
            const fallback = image.dataset.avatarFallback || "CF";
            image.remove();
            if (image.parentElement) image.parentElement.textContent = fallback;
        }, { once: true });
    });
}

function renderNotifications() {
    const target = $("institutionNotificationList");
    if (!target) return;
    const incoming = inboxConversations.filter(message => Number(message.sender_id) !== Number(institutionProfile?.user_id));
    const officialNotifications = incoming.filter(message => ["admin", "authority", "institution"].includes(String(message.role || "").toLowerCase()));
    const inboxBadge = $("navInboxCount");
    const notificationBadge = $("navNotificationCount");
    inboxBadge.textContent = String(incoming.length);
    inboxBadge.hidden = incoming.length === 0;
    const unreadCount = institutionUnreadNotificationCount;
    const previousCount = previousInstitutionUnreadCount;
    notificationBadge.textContent = unreadCount > 99 ? "99+" : String(unreadCount);
    notificationBadge.hidden = unreadCount === 0;
    notificationBadge.setAttribute("aria-label", `${unreadCount} ${t("unreadNotifications")}`);
    const markAllButton = $("markAllInstitutionNotificationsRead");
    if (markAllButton) markAllButton.hidden = unreadCount === 0;
    if (previousCount !== null && unreadCount > previousCount && unreadCount > 0) {
        notificationBadge.classList.remove("notification-badge-pop");
        void notificationBadge.offsetWidth;
        notificationBadge.classList.add("notification-badge-pop");
    }
    previousInstitutionUnreadCount = unreadCount;
    if (!officialNotifications.length && !institutionAnnouncements.length) { target.innerHTML = `<div class="empty-state">${escapeHTML(t("noNotifications"))}</div>`; return; }
    const messagesHTML = officialNotifications.map(message => {
        const name = message.full_name || message.username || "User";
        return `<article class="institution-notification">${messageAvatar(message)}<div><strong>${escapeHTML(t("notificationFrom"))} ${escapeHTML(name)}</strong><p>${escapeHTML(message.message_text || "")}</p><time class="notification-timestamp">${escapeHTML(formatNotificationDateTime(message.created_at))}</time></div><button type="button" class="refresh-button" data-open-institution-chat="${Number(message.other_user_id)}" data-user-name="${escapeHTML(name)}">${escapeHTML(t("openChat"))}</button></article>`;
    }).join("");
    const announcementsHTML = institutionAnnouncements.map(item => {
        const senderType = String(item.sender_type || (item.sender_name ? "admin" : "system")).toLowerCase();
        const senderName = item.sender_name || "Civic Fix System";
        const imageUrl = ["admin", "authority", "system"].includes(senderType) ? "" : (senderType === "institution" ? item.sender_institution_logo : item.sender_profile_image);
        const initials = senderType === "authority" ? "AU" : ["admin", "system"].includes(senderType) ? "CF" : String(senderName).trim().split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]).join("").toUpperCase();
        const avatar = imageUrl
            ? `<img src="${escapeHTML(imageUrl)}" alt="" loading="lazy" data-avatar-fallback="${escapeHTML(initials || "CF")}">`
            : escapeHTML(initials || "CF");
        const senderLabel = senderType === "institution" ? "Official institution" : senderType === "admin" ? "Administrator" : senderType === "authority" ? "Authority" : senderType === "system" ? "Civic Fix System" : senderType;
        return `<article class="institution-notification official-announcement ${item.is_read ? "read" : "unread"} institution-notification--${escapeHTML(senderType)}"><span class="institution-person-avatar" aria-hidden="true">${avatar}</span><div><strong>${escapeHTML(senderName)}</strong><small class="institution-notification-sender-role">${escapeHTML(senderLabel)}</small><strong class="institution-notification-title">${escapeHTML(item.title || "Civic Fix update")}</strong><p>${escapeHTML(item.message || "")}</p><time class="notification-timestamp">${escapeHTML(formatNotificationDateTime(item.created_at))}</time></div><span class="notification-read-state">${escapeHTML(t(item.is_read ? "read" : "unread"))}</span>${item.is_read ? "" : `<button type="button" class="refresh-button" data-read-announcement="${Number(item.announcement_id)}">${escapeHTML(t("markRead"))}</button>`}</article>`;
    }).join("");
    target.innerHTML = announcementsHTML + messagesHTML;
    bindInstitutionNotificationAvatarFallbacks(target);
}

async function loadInstitutionAnnouncements() {
    try {
        const [data, countData] = await Promise.all([
            apiRequest("/api/notifications"),
            apiRequest("/api/notifications/unread-count")
        ]);
        institutionAnnouncements = data.notifications || [];
        institutionUnreadNotificationCount = Number(countData.unreadCount) || 0;
        renderNotifications();
        return true;
    } catch (error) { showToast(localizedError(error)); return false; }
}

async function openInstitutionConversation(userId, name = "") {
    activeConversationUser = Number(userId);
    const person = inboxConversations.find(item => Number(item.other_user_id) === activeConversationUser);
    const displayName = name || person?.full_name || person?.username || "User";
    $("institutionInboxEmpty").hidden = true;
    $("institutionActiveChat").hidden = false;
    $("institutionChatHeader").innerHTML = `<span class="institution-chat-person">${messageAvatar(person || { full_name: displayName })}<span><strong>${escapeHTML(displayName)}</strong><small>@${escapeHTML(person?.username || "")}</small></span></span>`;
    await refreshInstitutionMessages();
    if (inboxRefreshTimer) clearInterval(inboxRefreshTimer);
    inboxRefreshTimer = setInterval(() => { if (activeConversationUser) refreshInstitutionMessages(); }, 15000);
}

async function refreshInstitutionMessages() {
    if (!activeConversationUser) return;
    try {
        const data = await apiRequest(`/api/messages/conversations/${activeConversationUser}`);
        const list = $("institutionMessages");
        list.innerHTML = (data.messages || []).map(message => {
            const mine = Number(message.sender_id) === Number(institutionProfile?.user_id);
            const sender = { full_name: message.sender_name || (mine ? institutionProfile?.full_name : "User"), role: message.sender_role, profile_image: message.sender_profile_image, sender_institution_logo: message.sender_institution_logo };
            return `<article class="institution-message ${mine ? "mine" : "theirs"}">${messageAvatar(sender, "institution-message-avatar")}<div class="institution-message-content"><p>${escapeHTML(message.message_text)}</p><time>${escapeHTML(formatDateTime(message.created_at))}</time></div></article>`;
        }).join("") || `<p class="inbox-list-empty">${escapeHTML(t("noMessages"))}</p>`;
        list.scrollTop = list.scrollHeight;
    } catch (error) { showToast(error.message || t("messageError")); }
}

function showInstitutionPage(page, updateHash = true) {
    const pageId = ({ overview: "overviewPage", inbox: "inboxPage", notifications: "notificationsPage", announcements: "announcementsPage" })[page] || "overviewPage";
    document.querySelectorAll(".institution-page").forEach(section => { section.hidden = section.id !== pageId; });
    document.querySelectorAll("[data-page]").forEach(link => link.classList.toggle("active", link.dataset.page === page));
    if (updateHash) history.replaceState(null, "", `#${page}`);
    window.scrollTo({ top: 0, behavior: "smooth" });
    $("institutionSidebar").classList.remove("open");
    $("menuButton").setAttribute("aria-expanded", "false");
    if (page === "inbox" || page === "notifications") loadInstitutionConversations();
    if (page === "notifications") loadInstitutionAnnouncements();
    if (page === "announcements") loadSentInstitutionAnnouncements();
}

async function loadSentInstitutionAnnouncements() {
    const target = $("institutionSentAnnouncements");
    if (!target) return;
    target.innerHTML = `<div class="empty-state">${escapeHTML(t("loadingAnnouncements"))}</div>`;
    try {
        const data = await apiRequest("/api/institution/announcements");
        target.innerHTML = (data.announcements || []).map(item => {
            const audiences = String(item.audiences || "").split(",").filter(Boolean).map(audience => t(({ citizen: "citizens", admin: "admins", authority: "authorities" })[audience] || audience)).join(", ");
            return `<article class="institution-notification official-announcement"><span class="institution-person-avatar" aria-hidden="true">▤</span><div><strong>${escapeHTML(item.title)}</strong><p>${escapeHTML(item.message)}</p><small>${escapeHTML(audiences)}</small><time>${escapeHTML(formatDateTime(item.created_at))}</time></div></article>`;
        }).join("") || `<div class="empty-state">${escapeHTML(t("noSentAnnouncements"))}</div>`;
        return true;
    } catch (error) { target.innerHTML = `<div class="empty-state">${escapeHTML(error.message || t("requestFailed"))}</div>`; return false; }
}

function statusKey(value) {
    const status = String(value || "pending").toLowerCase().replace(/[ -]/g, "_");
    if (["forwarded", "submitted", "under_review", "pending"].includes(status)) return "pending";
    return status;
}

function statusText(value) {
    const key = statusKey(value);
    return ({ pending: t("pending"), in_progress: t("inProgress"), resolved: t("resolved"), closed: t("closed"), rejected: t("rejected") })[key] || key.replace(/_/g, " ");
}

function renderStats(stats) {
    lastStats = stats || {};
    const locale = currentLanguage === "bn" ? "bn-BD" : "en-US";
    $("totalCount").textContent = Number(stats.total || 0).toLocaleString(locale);
    $("pendingCount").textContent = Number(stats.pending || 0).toLocaleString(locale);
    $("progressCount").textContent = Number(stats.inProgress || 0).toLocaleString(locale);
    $("resolvedCount").textContent = Number(stats.resolved || 0).toLocaleString(locale);
    $("navReportCount").textContent = Number(stats.total || 0).toLocaleString(locale);
}


function jumpToAssignedReports(status) {
    const filter = $("statusFilter");
    if (!filter) return;
    filter.value = status || "all";
    renderReports();
    const section = $("assignedReports");
    if (section) section.scrollIntoView({ behavior: "smooth", block: "start" });
    document.querySelectorAll("[data-report-filter]").forEach(card => {
        card.classList.toggle("is-selected", card.dataset.reportFilter === filter.value);
    });
}

function getVisibleReports() {
    const query = $("reportSearch").value.trim().toLowerCase();
    const status = $("statusFilter").value;
    return reports.filter(report => {
        const searchable = [report.title, report.tracking_code, report.report_id, report.category_name,
            report.location_address, report.citizen_name, report.description].join(" ").toLowerCase();
        const statusMatches = status === "all" || (status === "overdue"
            ? Number(report.work_overdue) === 1 || report.work_overdue === true
            : statusKey(report.status) === status);
        return searchable.includes(query) && statusMatches;
    });
}

function renderReports() {
    const list = $("reportList");
    const visible = getVisibleReports();
    if (!visible.length) {
        list.innerHTML = `<div class="empty-state">${reports.length ? t("noFilteredReports") : t("noAssignedReports")}</div>`;
        return;
    }
    list.innerHTML = visible.map(report => {
        const key = statusKey(report.status);
        const id = Number(report.report_id);
        const images = (Array.isArray(report.images) ? report.images : []).map(image => {
            const url = safeAssetUrl(image.image_url || image.image_path);
            return url ? `<a href="${escapeHTML(url)}" target="_blank" rel="noopener noreferrer"><img src="${escapeHTML(url)}" alt="${escapeHTML(t("reportEvidence"))}" loading="lazy"></a>` : "";
        }).join("");
        const canUpdate = !["closed", "rejected", "resolved"].includes(key);
        const scheduleStart = String(report.schedule_start_date || "").slice(0, 10);
        const scheduleEnd = String(report.schedule_end_date || "").slice(0, 10);
        const hasSavedSchedule = Boolean(scheduleStart && scheduleEnd);
        const hasCoordinates = report.latitude !== null && report.latitude !== undefined && report.latitude !== "" &&
            report.longitude !== null && report.longitude !== undefined && report.longitude !== "" &&
            Number.isFinite(Number(report.latitude)) && Number.isFinite(Number(report.longitude));
        const locationQuery = hasCoordinates
            ? `${report.latitude},${report.longitude}` : String(report.location_address || "");
        const mapUrl = locationQuery ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(locationQuery)}` : "";
        return `<details class="report-card">
            <summary class="report-summary">
                <span class="report-main"><span class="report-number">${escapeHTML(report.tracking_code || `#${id}`)}</span><span class="report-main-text"><h3>${escapeHTML(report.title || t("untitled"))}</h3><p>${escapeHTML(report.category_name || t("generalIssue"))} · ${escapeHTML(report.location_address || t("locationMissing"))}</p></span></span>
                <span class="report-summary-side"><time class="report-date">${escapeHTML(formatDateTime(report.created_at))}</time><span class="status-badge ${escapeHTML(key.replace(/_/g, "-"))}">${escapeHTML(statusText(report.status))}</span></span>
            </summary>
            <div class="report-detail">
                <p class="report-description">${escapeHTML(report.description || t("noDescription"))}</p>
                <div class="report-meta"><span>${escapeHTML(t("reportedBy"))} <strong>${escapeHTML(report.citizen_name || t("citizen"))}</strong></span>${report.priority ? `<span>${escapeHTML(t("priorityColon"))} <strong>${escapeHTML(report.priority)}</strong></span>` : ""}<span>${escapeHTML(t("submitted"))} ${escapeHTML(formatDateTime(report.created_at))}</span></div>
                ${mapUrl ? `<a class="report-location-link" href="${escapeHTML(mapUrl)}" target="_blank" rel="noopener noreferrer">⌖ ${escapeHTML(report.location_address || t("reportLocation"))} · ${escapeHTML(t("reportLocation"))}</a>` : `<p class="report-location-link">⌖ ${escapeHTML(report.location_address || t("locationMissing"))}</p>`}
                ${scheduleStart && scheduleEnd ? `<section class="institution-work-schedule ${Number(report.work_overdue) ? "is-overdue" : ""}"><strong>${escapeHTML(t("scheduledPeriod"))}: ${escapeHTML(scheduleStart)} – ${escapeHTML(scheduleEnd)}</strong>${Number(report.work_overdue) ? `<span>${escapeHTML(t("overdue"))}</span>` : ""}</section>` : ""}
                ${report.resolution_note ? `<section class="institution-resolution-note"><strong>${escapeHTML(t("resolutionNote"))}</strong><p>${escapeHTML(report.resolution_note)}</p></section>` : ""}
                ${images ? `<div class="report-images">${images}</div>` : ""}
                ${canUpdate ? `<form class="institution-schedule-form" data-schedule-form data-report-id="${id}">
                    <strong>${escapeHTML(t("workSchedule"))}</strong>
                    <label>${escapeHTML(t("plannedStart"))}<input type="date" name="start_date" required value="${escapeHTML(scheduleStart)}"></label>
                    <label>${escapeHTML(t("targetEnd"))}<input type="date" name="end_date" required value="${escapeHTML(scheduleEnd)}"></label>
                    <button type="submit">${escapeHTML(t("workSchedule"))}</button>
                </form>` : ""}
                ${canUpdate && Number(report.work_overdue) ? `<form class="institution-explanation-form" data-explanation-form data-report-id="${id}">
                    <label>${escapeHTML(t("delayExplanation"))}<textarea name="comment" maxlength="1000" placeholder="${escapeHTML(t("explanationPlaceholder"))}"></textarea></label>
                    <label class="institution-update-photos">Attach progress photos<input type="file" name="images" accept="image/jpeg,image/png,image/webp" multiple data-image-input><small>Up to 3 photos · JPG, PNG or WebP · 5 MB each</small></label>
                    <div class="institution-upload-preview" data-upload-preview></div>
                    <button type="submit">${escapeHTML(t("postUpdate"))}</button>
                </form>` : ""}
                ${["resolved", "closed"].includes(key) ? `<form class="institution-resolution-form" data-resolution-form data-report-id="${id}">
                    <label>${escapeHTML(t("resolutionNote"))}<small>${escapeHTML(t("resolutionNoteHelp"))}</small><textarea name="resolution_note" maxlength="3000" placeholder="Describe the completed work and outcome…">${escapeHTML(report.resolution_note || "")}</textarea></label>
                    <label class="institution-update-photos">Attach resolution photos<input type="file" name="images" accept="image/jpeg,image/png,image/webp" multiple data-image-input><small>Up to 3 photos · JPG, PNG or WebP · 5 MB each</small></label>
                    <div class="institution-upload-preview" data-upload-preview></div>
                    <button type="submit">${escapeHTML(t("saveResolutionNote"))}</button>
                </form>` : ""}
                ${canUpdate ? `<div class="report-actions"><button type="button" data-report-status="in_progress" data-report-id="${id}"${key === "in_progress" ? " disabled" : ""}${!hasSavedSchedule ? ` title="${escapeHTML(t("scheduleRequired"))}"` : ""}>${escapeHTML(t("markInProgress"))}</button><button type="button" class="resolve" data-report-status="resolved" data-report-id="${id}"${!hasSavedSchedule ? ` title="${escapeHTML(t("scheduleRequired"))}"` : ""}>${escapeHTML(t("markResolved"))}</button></div>` : ""}
            </div>
        </details>`;
    }).join("");
}

async function loadReports() {
    const refresh = $("refreshButton");
    refresh.disabled = true;
    try {
        const data = await apiRequest("/api/institution/reports");
        reports = Array.isArray(data.reports) ? data.reports : [];
        reportsLoaded = true;
        renderStats(data.stats || {});
        renderReports();
        return true;
    } catch (error) {
        $("reportList").innerHTML = `<div class="error-state">${escapeHTML(localizedError(error))}<br><button type="button" class="refresh-button" id="retryButton">${escapeHTML(t("tryAgain"))}</button></div>`;
        return false;
    } finally {
        refresh.disabled = false;
    }
}

async function refreshInstitutionWorkspace() {
    const button = $("refreshButton");
    if (button?.disabled) return;
    if (button) button.disabled = true;
    const results = await Promise.allSettled([
        loadReports(),
        loadInstitutionConversations(),
        loadInstitutionAnnouncements(),
        loadSentInstitutionAnnouncements()
    ]);
    const failed = results.some(result => result.status === "rejected" || result.value === false);
    showToast(failed ? t("requestFailed") : t("refreshComplete"));
    if (button) button.disabled = false;
}

async function initialize() {
    try {
        const data = await apiRequest("/api/institution/profile");
        institutionProfile = data.profile;
        $("institutionName").textContent = localizeInstitutionName(institutionProfile.institution_name);
        $("accountName").textContent = institutionProfile.full_name || localizeInstitutionName(institutionProfile.institution_name) || t("institutionAccount");
        $("accountEmail").textContent = institutionProfile.email || t("institutionAccount");
        const name = institutionProfile.institution_name || institutionProfile.full_name || "Civic Fix";
        setInstitutionAvatar(name, institutionProfile.logo_url);
        await loadReports();
        await loadInstitutionConversations();
        await loadInstitutionAnnouncements();
        setInterval(loadInstitutionConversations, 30000);
        setInterval(loadInstitutionAnnouncements, 60000);
    } catch (error) {
        if (!/sign in/i.test(error.message)) {
            $("reportList").innerHTML = `<div class="error-state">${escapeHTML(localizedError(error))}<br>${escapeHTML(t("askAdministrator"))}</div>`;
        }
    }
}

document.querySelectorAll("[data-report-filter]").forEach(card => {
    card.addEventListener("click", () => jumpToAssignedReports(card.dataset.reportFilter));
});
$("reportSearch").addEventListener("input", renderReports);
$("statusFilter").addEventListener("change", () => {
    renderReports();
    document.querySelectorAll("[data-report-filter]").forEach(card => card.classList.toggle("is-selected", card.dataset.reportFilter === $("statusFilter").value));
});
$("refreshButton").addEventListener("click", refreshInstitutionWorkspace);
$("refreshInboxButton")?.addEventListener("click", async () => {
    await Promise.all([loadInstitutionConversations(), activeConversationUser ? refreshInstitutionMessages() : Promise.resolve()]);
    showToast(t("refreshComplete"));
});
$("refreshNotificationsButton")?.addEventListener("click", async () => {
    await Promise.all([loadInstitutionConversations(), loadInstitutionAnnouncements()]);
    showToast(t("refreshComplete"));
});
$("markAllInstitutionNotificationsRead")?.addEventListener("click", async event => {
    const button = event.currentTarget;
    button.disabled = true;
    try {
        await apiRequest("/api/notifications/read-all", { method: "POST", body: "{}" });
        institutionUnreadNotificationCount = 0;
        await loadInstitutionAnnouncements();
    } catch (error) { showToast(localizedError(error)); }
    finally { button.disabled = false; }
});
$("refreshInstitutionAnnouncements")?.addEventListener("click", async () => {
    await loadSentInstitutionAnnouncements();
    showToast(t("refreshComplete"));
});
$("reportList").addEventListener("click", async event => {
    const retry = event.target.closest("#retryButton");
    if (retry) return loadReports();
    const button = event.target.closest("[data-report-status]");
    if (!button) return;
    const report = reports.find(item => Number(item.report_id) === Number(button.dataset.reportId));
    if (!report?.schedule_start_date || !report?.schedule_end_date) {
        window.alert(t("scheduleRequired"));
        return;
    }
    button.disabled = true;
    try {
        await apiRequest(`/api/institution/reports/${Number(button.dataset.reportId)}/status`, {
            method: "PATCH", body: JSON.stringify({ status: button.dataset.reportStatus })
        });
        showToast(t("reportUpdated"));
        await loadReports();
    } catch (error) {
        showToast(localizedError(error));
        button.disabled = false;
    }
});

$("reportList").addEventListener("change", event => {
    const input = event.target.closest("[data-image-input]");
    if (!input) return;
    const preview = input.closest("form")?.querySelector("[data-upload-preview]");
    if (!preview) return;
    const files = Array.from(input.files || []);
    preview.replaceChildren();
    if (files.length > 3) {
        input.value = "";
        showToast("Choose no more than 3 photos.");
        return;
    }
    for (const file of files) {
        if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 5 * 1024 * 1024) {
            input.value = "";
            preview.replaceChildren();
            showToast("Use JPG, PNG or WebP photos up to 5 MB each.");
            return;
        }
        const image = document.createElement("img");
        image.alt = "Selected update photo preview";
        image.src = URL.createObjectURL(file);
        preview.append(image);
    }
});

$("reportList").addEventListener("submit", async event => {
    const scheduleForm = event.target.closest("[data-schedule-form]");
    const explanationForm = event.target.closest("[data-explanation-form]");
    const resolutionForm = event.target.closest("[data-resolution-form]");
    const form = scheduleForm || explanationForm || resolutionForm;
    if (!form) return;
    event.preventDefault();
    const button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    try {
        if (scheduleForm) {
            await apiRequest(`/api/institution/reports/${Number(form.dataset.reportId)}/schedule`, {
                method: "PUT",
                body: JSON.stringify({
                    start_date: form.elements.start_date.value,
                    end_date: form.elements.end_date.value
                })
            });
            showToast(t("scheduleSaved"));
        } else if (explanationForm || resolutionForm) {
            const formData = new FormData(form);
            const files = form.elements.images?.files || [];
            if (files.length > 3) throw new Error("Choose no more than 3 photos.");
            for (const file of files) if (file.size > 5 * 1024 * 1024) throw new Error("Each photo must be 5 MB or smaller.");
            const endpoint = explanationForm
                ? `/api/institution/reports/${Number(form.dataset.reportId)}/comments`
                : `/api/institution/reports/${Number(form.dataset.reportId)}/resolution-note`;
            if (explanationForm) await apiUpload(endpoint, formData);
            else await apiUploadPut(endpoint, formData);
            showToast(explanationForm ? t("explanationPosted") : t("resolutionNoteSaved"));
        }
        await loadReports();
    } catch (error) {
        showToast(localizedError(error));
        button.disabled = false;
    }
});

$("logoutButton").addEventListener("click", async () => {
    try { await apiRequest("/api/auth/logout", { method: "POST", body: "{}" }); }
    finally { window.location.replace("/login.html?role=institution"); }
});

$("menuButton").addEventListener("click", () => {
    const open = $("institutionSidebar").classList.toggle("open");
    $("menuButton").setAttribute("aria-expanded", String(open));
});

document.querySelectorAll("[data-page]").forEach(link => link.addEventListener("click", event => {
    event.preventDefault();
    showInstitutionPage(link.dataset.page);
}));
window.addEventListener("hashchange", () => showInstitutionPage(location.hash.slice(1), false));

$("institutionUserSearch").addEventListener("input", event => {
    clearTimeout(inboxSearchTimer);
    const query = event.target.value.trim();
    inboxSearchTimer = setTimeout(() => searchInstitutionUsers(query), 220);
});
for (const id of ["institutionSearchResults", "institutionConversationList", "institutionNotificationList"]) {
    $(id).addEventListener("click", event => {
        const readButton = event.target.closest("[data-read-announcement]");
        if (readButton) {
            readButton.disabled = true;
            apiRequest(`/api/notifications/${Number(readButton.dataset.readAnnouncement)}/read`, { method: "POST", body: "{}" })
                .then(loadInstitutionAnnouncements).catch(error => { showToast(localizedError(error)); readButton.disabled = false; });
            return;
        }
        const button = event.target.closest("[data-open-institution-chat]");
        if (!button) return;
        if (id === "institutionNotificationList") showInstitutionPage("inbox");
        openInstitutionConversation(button.dataset.openInstitutionChat, button.dataset.userName);
    });
}
$("institutionCompose").addEventListener("submit", async event => {
    event.preventDefault();
    const input = $("institutionMessageInput");
    const message = input.value.trim();
    if (!activeConversationUser || !message) return;
    try {
        await apiRequest(`/api/messages/conversations/${activeConversationUser}`, { method: "POST", body: JSON.stringify({ message }) });
        input.value = "";
        await refreshInstitutionMessages();
        await loadInstitutionConversations();
    } catch (error) { showToast(error.message || t("sendError")); }
});
$("refreshInboxButton").addEventListener("click", loadInstitutionConversations);
$("refreshNotificationsButton").addEventListener("click", loadInstitutionConversations);
$("refreshInstitutionAnnouncements").addEventListener("click", loadSentInstitutionAnnouncements);
$("institutionAnnouncementForm").addEventListener("submit", async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const audiences = [...form.querySelectorAll('input[name="audiences"]:checked')].map(input => input.value);
    const button = form.querySelector('button[type="submit"]');
    if (!audiences.length) { showToast(t("announcementError")); return; }
    button.disabled = true;
    try {
        await apiRequest("/api/institution/announcements", { method: "POST", body: JSON.stringify({ title: form.elements.title.value, message: form.elements.message.value, audiences }) });
        form.reset();
        showToast(t("announcementPublished"));
        await loadSentInstitutionAnnouncements();
    } catch (error) { showToast(error.message || t("announcementError")); }
    finally { button.disabled = false; }
});

$("languageToggle").addEventListener("click", () => {
    currentLanguage = currentLanguage === "en" ? "bn" : "en";
    localStorage.setItem("civicFixLanguage", currentLanguage);
    applyLanguage();
});
$("themeToggle").addEventListener("click", () => setTheme(currentTheme === "dark" ? "light" : "dark"));

applyLanguage();
showInstitutionPage(location.hash.slice(1) || "overview", false);
initialize();
