/* =========================================================
   CIVIC FIX - CITIZEN PORTAL JAVASCRIPT
   Connected to Node.js + Express + MySQL
   Optional report images: maximum 3 images, 5 MB each
========================================================= */


/* =========================================================
   1. GLOBAL VARIABLES AND CONFIGURATION
========================================================= */

let currentLanguage = localStorage.getItem("civicFixLanguage") === "bn" ? "bn" : "en";
let citizenReports = [];
let citizenLeaderboard = [];
let currentCitizenScore = { rank: null, legitimateReports: 0, points: 0 };
let hasLoadedLeaderboard = false;
let citizenCurrentLocation = null;
let newsfeedReports = [];
let hasLoadedNewsfeed = false;
let communityMap = null;
let communityMapResizeObserver = null;
let communityMapResizeFrame = null;
let communityMapMarkers = [];
let communityReportMarkers = new Map();
let communitySearchMarker = null;
let newsfeedAreaLocation = null;
let lastNewsfeedGeocodeAt = 0;
let newsfeedGeocodeCache = new Map();
let newsfeedLocationIntentId = 0;
let newsfeedLoadRequestId = 0;
let communityRadiusCircle = null;
let isCitizenAuthenticated = false;

let citizenProfile = {
    full_name: "Citizen",
    email: ""
};

let citizenStats = {
    total_reports: 0,
    progress_reports: 0,
    resolved_reports: 0
};

const API_URL = "/api/citizen";
const MAX_IMAGES = 3;
const MAX_IMAGE_SIZE = 5 * 1024 * 1024; // 5 MB
const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

const $ = (id) => document.getElementById(id);

let selectedImageFiles = [];
let previewObjectURLs = [];
let profilePreviewObjectURL = null;
let profileFocusReturn = null;
let isSubmittingReport = false;
let complaintSubmissionKey = "";
let activeMessageUser = null;
let inboxConversationRows = [];
let inboxSearchTimer = null;
let inboxRefreshTimer = null;
let notificationPollTimer = null;
let previousUnreadNotificationCount = null;
let notificationCountRequestActive = false;
let citizenNotificationLoadActive = false;
let hasLoadedCitizenNotifications = false;


/* =========================================================
   2. GENERAL HELPER FUNCTIONS
========================================================= */

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    }[character]));
}

function getInitials(fullName) {
    const name = String(fullName || "Citizen").trim();

    if (!name) return "CF";

    return name
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map(part => part.charAt(0).toUpperCase())
        .join("");
}

function getCurrentText(english, bangla) {
    return currentLanguage === "bn" ? bangla : english;
}

function showToast(message) {
    const toast = $("toast");

    if (!toast) {
        console.log(message);
        return;
    }

    toast.hidden = false;
    toast.style.display = "block";
    toast.textContent = message;
    toast.classList.add("show");

    window.clearTimeout(showToast.timeoutId);
    showToast.timeoutId = window.setTimeout(() => {
        toast.classList.remove("show");
        toast.hidden = true;
        toast.style.display = "none";
    }, 3000);
}

function formatDate(dateValue) {
    if (!dateValue) return "—";

    const date = new Date(dateValue);

    if (Number.isNaN(date.getTime())) {
        return String(dateValue);
    }

    return date.toLocaleDateString(
        currentLanguage === "bn" ? "bn-BD" : "en-GB",
        {
            day: "2-digit",
            month: "short",
            year: "numeric",
            timeZone: "Asia/Dhaka"
        }
    );
}

function formatNotificationDateTime(dateValue) {
    const date = new Date(dateValue);
    if (Number.isNaN(date.getTime())) return "";
    const locale = currentLanguage === "bn" ? "bn-BD" : "en-US";
    return `${date.toLocaleDateString(locale, { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Dhaka" })} · ${date.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit", hour12: true, timeZone: "Asia/Dhaka" })}`;
}

function formatReportTime(dateValue) {
    if (!dateValue) return "";
    const date = new Date(dateValue);
    if (Number.isNaN(date.getTime())) return "";
    return date.toLocaleTimeString(currentLanguage === "bn" ? "bn-BD" : "en-US", { hour: "2-digit", minute: "2-digit", hour12: true, timeZone: "Asia/Dhaka" });
}

function getFriendlyStatus(status) {
    const value = String(status || "submitted").toLowerCase().replace(/[ -]/g, "_");

    const statusMap = {
        submitted: "Submitted",
        under_review: "Under review",
        forwarded: "Forwarded",
        in_progress: "In progress",
        resolved: "Resolved",
        reopened: "Reopened",
        rejected: "Rejected",
        closed: "Closed",
        on_hold: "On hold"
    };

    return statusMap[value] || String(status || "Submitted");
}

function getTranslatedStatus(status) {
    const friendlyStatus = getFriendlyStatus(status);

    const translations = {
        "Submitted": "জমা হয়েছে",
        "Under review": "যাচাই হচ্ছে",
        "Forwarded": "পাঠানো হয়েছে",
        "In progress": "কাজ চলছে",
        "Resolved": "সমাধান হয়েছে",
        "Reopened": "পুনরায় খোলা হয়েছে",
        "Rejected": "বাতিল করা হয়েছে",
        "Closed": "বন্ধ হয়েছে",
        "On hold": "স্থগিত রয়েছে"
    };

    return currentLanguage === "bn"
        ? (translations[friendlyStatus] || friendlyStatus)
        : friendlyStatus;
}

function getStatusClass(status) {
    const value = String(status || "").trim().toLowerCase().replace(/[\s-]+/g, "_");

    if (["resolved", "closed", "approved"].includes(value)) return "resolved";
    if (["under_review", "review"].includes(value)) return "under-review";
    if (["rejected"].includes(value)) return "rejected";
    if (["reopened", "in_progress", "forwarded", "inprogress"].includes(value)) return "forwarded";

    return "submitted";
}

function normalizeReport(report) {
    const images = Array.isArray(report.images) ? report.images : [];

    return {
        ...report,
        id: report.tracking_code || report.id || report.report_id || "—",
        report_id: report.report_id || null,
        title: report.title || "Untitled report",
        category: report.category_name || report.category || "Other",
        description: report.description || "",
        location: report.location_address || report.location || "Not provided",
        latitude: report.latitude ?? null,
        longitude: report.longitude ?? null,
        priority: report.priority || "medium",
        status: getFriendlyStatus(report.status),
        date: formatDate(report.created_at || report.date),
        time: formatReportTime(report.created_at),
        images
    };
}


/* =========================================================
   3. API REQUEST HELPER
   Important: FormData must NOT receive a manual Content-Type.
   The browser adds the multipart boundary automatically.
========================================================= */

async function apiRequest(url, options = {}) {
    const requestOptions = { ...options };
    const headers = { ...(requestOptions.headers || {}) };
    const bodyIsFormData =
        typeof FormData !== "undefined" &&
        requestOptions.body instanceof FormData;

    if (!bodyIsFormData && requestOptions.body !== undefined && requestOptions.body !== null) {
        const hasContentType = Object.keys(headers).some(
            key => key.toLowerCase() === "content-type"
        );

        if (!hasContentType) {
            headers["Content-Type"] = "application/json";
        }
    }

    requestOptions.headers = headers;
    requestOptions.credentials = requestOptions.credentials || "same-origin";

    const response = await fetch(url, requestOptions);

    let responseData = {};
    const responseType = response.headers.get("content-type") || "";

    if (responseType.includes("application/json")) {
        responseData = await response.json();
    } else {
        const responseText = await response.text();
        responseData = responseText ? { message: responseText } : {};
    }

    if (!response.ok || responseData.success === false) {
        const error = new Error(
            responseData.message ||
            `Request failed with status ${response.status}.`
        );

        error.status = response.status;
        error.data = responseData;

        if (response.status === 401) {
            showToast(getCurrentText(
                "Your session has expired. Please log in again.",
                "আপনার সেশনের মেয়াদ শেষ হয়েছে। আবার লগইন করুন।"
            ));
        }

        throw error;
    }

    return responseData;
}


/*
 * Collect live browser location updates and prefer a stable reading at or
 * below the 50 m target. The browser-provided accuracy remains an estimate;
 * this routine never fabricates or mathematically "improves" that value.
 */
const GPS_TARGET_ACCURACY_METRES = 50;
const GPS_CAPTURE_WINDOW_MS = 25000;

function getDistanceBetweenCoordinates(first, second) {
    const toRadians = degrees => degrees * Math.PI / 180;
    const earthRadiusMetres = 6371000;
    const latitudeDelta = toRadians(second.latitude - first.latitude);
    const longitudeDelta = toRadians(second.longitude - first.longitude);
    const firstLatitude = toRadians(first.latitude);
    const secondLatitude = toRadians(second.latitude);
    const haversine = Math.sin(latitudeDelta / 2) ** 2 +
        Math.cos(firstLatitude) * Math.cos(secondLatitude) *
        Math.sin(longitudeDelta / 2) ** 2;
    return 2 * earthRadiusMetres * Math.asin(Math.sqrt(Math.min(1, haversine)));
}

function captureBestGpsPosition() {
    return new Promise((resolve, reject) => {
        if (!navigator.geolocation) {
            reject(new Error("Geolocation is not supported by this browser."));
            return;
        }

        let watchId = null;
        let timeoutId = null;
        let bestPosition = null;
        const accurateReadings = [];

        const finish = (error = null) => {
            if (watchId !== null) navigator.geolocation.clearWatch(watchId);
            if (timeoutId !== null) window.clearTimeout(timeoutId);
            if (error && !bestPosition) {
                reject(error);
                return;
            }
            if (!bestPosition) {
                reject(new Error("No GPS reading was received. Please try again."));
                return;
            }

            const accuracy = Number(bestPosition.coords.accuracy);
            resolve({
                position: bestPosition,
                accuracy: Number.isFinite(accuracy) ? accuracy : null,
                targetReached: Number.isFinite(accuracy) && accuracy <= GPS_TARGET_ACCURACY_METRES,
                readingsReceived: accurateReadings.length
            });
        };

        try {
            watchId = navigator.geolocation.watchPosition(position => {
                const accuracy = Number(position.coords.accuracy);
                if (!Number.isFinite(accuracy) || accuracy <= 0) return;

                if (!bestPosition || accuracy < Number(bestPosition.coords.accuracy)) {
                    bestPosition = position;
                }

                if (accuracy <= GPS_TARGET_ACCURACY_METRES) {
                    accurateReadings.push(position);
                    const stablePair = accurateReadings.slice(0, -1).some(previous => {
                        const distance = getDistanceBetweenCoordinates(
                            { latitude: previous.coords.latitude, longitude: previous.coords.longitude },
                            { latitude: position.coords.latitude, longitude: position.coords.longitude }
                        );
                        return distance <= GPS_TARGET_ACCURACY_METRES;
                    });

                    // Two independent readings within the target range and close
                    // to each other reduce the chance of accepting a transient fix.
                    if (accurateReadings.length >= 2 && stablePair) finish();
                }
            }, error => {
                // Permission denial is definitive. Other provider errors may still
                // leave a usable reading already collected during this watch.
                if (error && error.code === 1) finish(error);
                else if (bestPosition) finish();
                else finish(error || new Error("Unable to obtain a GPS reading."));
            }, {
                enableHighAccuracy: true,
                timeout: GPS_CAPTURE_WINDOW_MS,
                maximumAge: 0
            });
        } catch (error) {
            finish(error);
            return;
        }

        timeoutId = window.setTimeout(() => finish(), GPS_CAPTURE_WINDOW_MS);
    });
}


/* =========================================================
   4. CITIZEN PROFILE AND GREETING
========================================================= */

function updateGreeting() {
    const greetingElement = $("greetingText");
    const nameElement = $("citizenGreetingName");
    if (!greetingElement || !nameElement) return;

    const hour = new Date().getHours();
    let englishGreeting;
    let banglaGreeting;

    if (hour >= 5 && hour < 12) {
        englishGreeting = "Good morning,";
        banglaGreeting = "শুভ সকাল,";
    } else if (hour >= 12 && hour < 17) {
        englishGreeting = "Good afternoon,";
        banglaGreeting = "শুভ অপরাহ্ন,";
    } else if (hour >= 17 && hour < 22) {
        englishGreeting = "Good evening,";
        banglaGreeting = "শুভ সন্ধ্যা,";
    } else {
        englishGreeting = "Good night,";
        banglaGreeting = "শুভ রাত্রি,";
    }

    greetingElement.textContent = getCurrentText(englishGreeting, banglaGreeting);
    nameElement.textContent = citizenProfile.full_name || "Citizen";
}

updateGreeting();
window.setInterval(updateGreeting, 60 * 1000);
function updateProfileInterface() {
    const fullName = citizenProfile.full_name || "Citizen";
    const initials = getInitials(fullName);

    if ($("citizenProfileName")) {
        $("citizenProfileName").textContent = fullName;
    }
    if ($("citizenProfileUsername")) $("citizenProfileUsername").textContent = citizenProfile.username ? `@${citizenProfile.username}` : "";

    [$("citizenAvatarInitials"), $("citizenTopAvatar")].forEach(avatar => {
        if (!avatar) return;
        avatar.replaceChildren();
        if (citizenProfile.profile_image) {
            const image = document.createElement("img");
            image.className = "citizen-image-avatar";
            image.src = citizenProfile.profile_image;
            image.alt = `${fullName} profile photo`;
            image.loading = "lazy";
            image.decoding = "async";
            image.onerror = () => { avatar.textContent = initials; };
            avatar.appendChild(image);
        } else {
            avatar.textContent = initials;
        }
    });

    updateGreeting();
    updateAccountDropdown();
}

async function loadCitizenProfile() {
    try {
        const data = await apiRequest(`${API_URL}/profile`);
        const profile = data.profile || data.user || data.citizen || data;
        isCitizenAuthenticated = true;

        citizenProfile = {
            ...citizenProfile,
            ...profile,
            full_name:
                profile.full_name ||
                profile.name ||
                profile.fullName ||
                "Citizen",
            email: profile.email || ""
        };

        updateProfileInterface();
        return true;

    } catch (error) {
        const isFilePage = window.location.protocol === "file:";
        if (error.status !== 401 && !isFilePage) {
            console.error("Unable to load citizen profile:", error);
        }

        if (error.status !== 401 && !isFilePage) {
            showToast(getCurrentText(
                "Could not load your profile.",
                "আপনার প্রোফাইল লোড করা যায়নি।"
            ));
        }
        return false;
    }
}


/* =========================================================
   5. ACCOUNT DROPDOWN
========================================================= */

function createAccountDropdown() {
    const moreButton = document.querySelector(".more-button");

    if (!moreButton || $("citizenAccountDropdown")) return;

    const userMini = moreButton.closest(".user-mini");
    if (!userMini) return;

    const dropdown = document.createElement("div");
    dropdown.id = "citizenAccountDropdown";
    dropdown.className = "citizen-account-dropdown";
    dropdown.hidden = true;

    dropdown.innerHTML = `
        <strong id="accountDropdownName">Citizen</strong>
        <small id="accountDropdownEmail"></small>
        <button type="button" class="logout-button" id="accountDropdownLogout">
            ${getCurrentText("Log out", "লগ আউট")}
        </button>
    `;

    userMini.style.position = "relative";
    userMini.appendChild(dropdown);

    moreButton.setAttribute("aria-expanded", "false");
    moreButton.setAttribute("aria-label", getCurrentText("Account options", "অ্যাকাউন্ট অপশন"));

    moreButton.addEventListener("click", event => {
        event.stopPropagation();
        dropdown.hidden = !dropdown.hidden;
        moreButton.setAttribute("aria-expanded", String(!dropdown.hidden));
    });

    dropdown.addEventListener("click", event => event.stopPropagation());

    $("accountDropdownLogout").addEventListener("click", logoutCitizen);

    document.addEventListener("click", () => {
        dropdown.hidden = true;
        moreButton.setAttribute("aria-expanded", "false");
    });
}

function updateAccountDropdown() {
    const nameElement = $("accountDropdownName");
    const emailElement = $("accountDropdownEmail");
    const logoutElement = $("accountDropdownLogout");

    if (nameElement) nameElement.textContent = citizenProfile.full_name || "Citizen";
    if (emailElement) emailElement.textContent = citizenProfile.email || "";

    if (logoutElement) {
        logoutElement.textContent = getCurrentText("Log out", "লগ আউট");
    }
}


function setProfileMessage(message, isSuccess = false) {
    const element = $("profileMessage");
    if (!element) return;
    element.textContent = message;
    element.classList.toggle("success", isSuccess);
}

function showProfilePhotoPreview(imageUrl) {
    const preview = $("profilePhotoPreview");
    if (!preview) return;
    if (profilePreviewObjectURL) {
        URL.revokeObjectURL(profilePreviewObjectURL);
        profilePreviewObjectURL = null;
    }
    preview.replaceChildren();
    if (imageUrl) {
        const image = document.createElement("img");
        image.src = imageUrl;
        image.alt = "Profile photo preview";
        image.decoding = "async";
        image.onerror = () => { preview.textContent = getInitials(citizenProfile.full_name); };
        preview.appendChild(image);
    } else {
        preview.textContent = getInitials(citizenProfile.full_name);
    }
}

function openProfileModal() {
    const modal = $("profileModal");
    if (!modal) return;
    profileFocusReturn = document.activeElement;
    if ($("citizenAccountDropdown")) $("citizenAccountDropdown").hidden = true;
    $("profileFullName").value = citizenProfile.full_name || "";
    $("profileUsername").value = citizenProfile.username || "";
    $("profilePhone").value = citizenProfile.phone || "";
    $("profileCity").value = citizenProfile.city || "";
    $("profileEmail").value = citizenProfile.email || "";
    $("profileCurrentPassword").value = "";
    $("profileNewPassword").value = "";
    $("profileConfirmPassword").value = "";
    $("profileImageFile").value = "";
    setProfileMessage("");
    showProfilePhotoPreview(citizenProfile.profile_image);
    modal.classList.add("show");
    modal.hidden = false;
    modal.style.display = "grid";
    modal.setAttribute("aria-hidden", "false");
    if ($("profileButton")) $("profileButton").setAttribute("aria-expanded", "true");
    document.body.style.overflow = "hidden";
    $("profileFullName").focus();
}

function closeProfileModal() {
    const modal = $("profileModal");
    if (!modal) return;
    modal.classList.remove("show");
    modal.hidden = true;
    modal.style.display = "none";
    modal.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
    showProfilePhotoPreview(citizenProfile.profile_image);
    if ($("profileButton")) $("profileButton").setAttribute("aria-expanded", "false");
    const focusTarget = profileFocusReturn;
    profileFocusReturn = null;
    if (focusTarget instanceof HTMLElement && focusTarget.isConnected) focusTarget.focus();
}

if ($("profileButton")) $("profileButton").addEventListener("click", openProfileModal);
if ($("closeProfileModal")) $("closeProfileModal").addEventListener("click", closeProfileModal);
if ($("cancelProfileModal")) $("cancelProfileModal").addEventListener("click", closeProfileModal);
if ($("profileLogoutButton")) $("profileLogoutButton").addEventListener("click", logoutCitizen);

if ($("profileModal")) {
    $("profileModal").addEventListener("click", event => {
        if (event.target === $("profileModal")) closeProfileModal();
    });
    $("profileModal").addEventListener("keydown", event => {
        if (!$("profileModal").classList.contains("show")) return;
        if (event.key === "Escape") {
            event.preventDefault();
            closeProfileModal();
            return;
        }
        if (event.key !== "Tab") return;

        const focusable = [...$("profileModal").querySelectorAll(
            'button:not([disabled]), a[href], input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )].filter(element => element.getClientRects().length > 0);
        if (!focusable.length) {
            event.preventDefault();
            return;
        }
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first.focus();
        }
    });
}

if ($("profileImageFile")) {
    $("profileImageFile").addEventListener("change", () => {
        const file = $("profileImageFile").files[0];
        if (!file) return showProfilePhotoPreview(citizenProfile.profile_image);
        if (!ALLOWED_IMAGE_TYPES.includes(file.type) || file.size > 2 * 1024 * 1024) {
            $("profileImageFile").value = "";
            showProfilePhotoPreview(citizenProfile.profile_image);
            setProfileMessage("Choose a JPG, PNG or WebP image smaller than 2 MB.");
            return;
        }
        const previewURL = URL.createObjectURL(file);
        showProfilePhotoPreview(previewURL);
        profilePreviewObjectURL = previewURL;
        setProfileMessage("");
    });
}

if ($("profileForm")) {
    $("profileForm").addEventListener("submit", async event => {
        event.preventDefault();
        const newPassword = $("profileNewPassword").value;
        const confirmPassword = $("profileConfirmPassword").value;
        const emailInput = $("profileEmail");
        const email = emailInput.value.trim();
        const phone = $("profilePhone").value.trim();
        const currentPassword = $("profileCurrentPassword").value;

        if (email && !emailInput.checkValidity()) {
            setProfileMessage("Enter a valid email address.");
            emailInput.focus();
            return;
        }
        if (newPassword && newPassword !== confirmPassword) {
            setProfileMessage("The new passwords do not match.");
            $("profileConfirmPassword").focus();
            return;
        }
        if (!newPassword && confirmPassword) {
            setProfileMessage("Enter a new password before confirming it.");
            $("profileNewPassword").focus();
            return;
        }
        if (newPassword && (newPassword.length < 8 || newPassword.length > 72)) {
            setProfileMessage("Your new password must be 8 to 72 characters.");
            $("profileNewPassword").focus();
            return;
        }

        const phoneDigits = value => {
            let digits = value.replace(/\D/g, "");
            if (digits.startsWith("880")) digits = digits.slice(3);
            else if (digits.startsWith("0")) digits = digits.slice(1);
            return digits;
        };
        const emailChanged = email.toLowerCase() !== String(citizenProfile.email || "").toLowerCase();
        const phoneChanged = phoneDigits(phone) !== phoneDigits(String(citizenProfile.phone || ""));
        if ((newPassword || emailChanged || phoneChanged) &&
            citizenProfile.auth_provider !== "google" && !currentPassword) {
            setProfileMessage("Enter your current password to change your email, phone or password.");
            $("profileCurrentPassword").focus();
            return;
        }

        const formData = new FormData();
        ["fullName", "username", "phone", "city", "email", "currentPassword", "newPassword"].forEach(name => {
            formData.append(name, $("profileForm").elements[name].value);
        });
        const selectedPhoto = $("profileImageFile").files[0];
        if (selectedPhoto) formData.append("profileImage", selectedPhoto);
        const saveButton = $("saveProfileButton");
        saveButton.disabled = true;
        setProfileMessage(getCurrentText("Saving your profile...", "প্রোফাইল সংরক্ষণ হচ্ছে..."));
        try {
            const data = await apiRequest(`${API_URL}/profile`, {
                method: "PUT",
                body: formData
            });
            citizenProfile = { ...citizenProfile, ...(data.profile || {}) };
            updateProfileInterface();
            closeProfileModal();
            showToast(getCurrentText("Profile updated successfully.", "প্রোফাইল হালনাগাদ হয়েছে।"));
        } catch (error) {
            setProfileMessage(error.message || "Unable to update your profile.");
        } finally {
            saveButton.disabled = false;
        }
    });
}

/* =========================================================
   6. DASHBOARD STATISTICS
========================================================= */

function updateStatisticsOnScreen() {
    if ($("totalStat")) {
        $("totalStat").textContent = Number(citizenStats.total_reports || 0);
    }

    if ($("progressStat")) {
        $("progressStat").textContent = Number(citizenStats.progress_reports || 0);
    }

    if ($("resolvedStat")) {
        $("resolvedStat").textContent = Number(citizenStats.resolved_reports || 0);
    }
}

async function loadCitizenStats() {
    try {
        const data = await apiRequest(`${API_URL}/stats`);
        const stats = data.stats || data;

        citizenStats = {
            total_reports: Number(stats.total_reports || 0),
            progress_reports: Number(stats.progress_reports || 0),
            resolved_reports: Number(stats.resolved_reports || 0)
        };

        updateStatisticsOnScreen();

    } catch (error) {
        console.error("Unable to load citizen statistics:", error);

        if (error.status !== 401) {
            // Use the currently loaded report list as a fallback.
            calculateStatisticsFromReports();
        }
    }
}

function renderCitizenLeaderboard() {
    const list = $("leaderboardList");
    if (!list) return;

    const points = $("myLeaderboardPoints");
    const rank = $("myLeaderboardRank");
    const reportCount = $("myLeaderboardReportCount");
    const myAvatar = $("myLeaderboardAvatar");
    const locale = currentLanguage === "bn" ? "bn-BD" : "en-US";
    const numberFormat = new Intl.NumberFormat(locale);

    if (points) points.textContent = numberFormat.format(currentCitizenScore.points || 0);
    if (myAvatar) {
        myAvatar.replaceChildren();
        if (citizenProfile.profile_image) {
            const image = document.createElement("img");
            image.src = citizenProfile.profile_image;
            image.alt = "Your citizen profile photo";
            myAvatar.appendChild(image);
        } else {
            myAvatar.textContent = getInitials(citizenProfile.full_name);
        }
    }
    if (rank) {
        const currentRank = Number(currentCitizenScore.rank);
        rank.textContent = currentRank === 1 ? "🥇" : currentRank === 2 ? "🥈" : currentRank === 3 ? "🥉" : currentRank > 3 ? `#${numberFormat.format(currentRank)}` : getCurrentText("—", "—");
    }
    if (reportCount) {
        const count = numberFormat.format(currentCitizenScore.legitimateReports || 0);
        reportCount.textContent = currentLanguage === "bn"
            ? `${count}টি বৈধ অভিযোগ`
            : `${count} legitimate report${Number(currentCitizenScore.legitimateReports) === 1 ? "" : "s"}`;
    }

    if (!citizenLeaderboard.length) {
        list.innerHTML = `<li class="leaderboard-empty">${escapeHTML(getCurrentText(
            "No active citizen rankings yet.",
            "এখনও কোনো সক্রিয় নাগরিকের র‍্যাঙ্কিং নেই।"
        ))}</li>`;
        return;
    }

    list.innerHTML = citizenLeaderboard.map(person => {
        const rankLabel = person.rank === 1 ? "🥇" : person.rank === 2 ? "🥈" : person.rank === 3 ? "🥉" : `#${numberFormat.format(person.rank)}`;
        return `
        <li class="leaderboard-item${person.isCurrentUser ? " is-current-user" : ""}">
            <span class="leaderboard-rank-group">
                <span class="leaderboard-avatar" aria-hidden="true">${person.profileImage ? `<img src="${escapeHTML(person.profileImage)}" alt="">` : escapeHTML(getInitials(person.name))}</span>
                <span class="leaderboard-rank" aria-label="${person.rank <= 3 ? ["", "Gold", "Silver", "Bronze"][person.rank] : `Rank ${person.rank}`}">${rankLabel}</span>
            </span>
            <span class="leaderboard-citizen">
                <strong>${escapeHTML(person.name)}</strong>
                ${person.isCurrentUser ? `<small>${escapeHTML(getCurrentText("You", "আপনি"))}</small>` : ""}
            </span>
            <span class="leaderboard-report-count">
                <strong>${numberFormat.format(person.legitimateReports)}</strong>
                <small>${escapeHTML(getCurrentText("reports", "টি অভিযোগ"))}</small>
            </span>
            <span class="leaderboard-points">
                <strong>${numberFormat.format(person.points)}</strong>
                <small>${escapeHTML(getCurrentText("points", "পয়েন্ট"))}</small>
            </span>
        </li>
    `}).join("");
}

async function loadCitizenLeaderboard() {
    const list = $("leaderboardList");
    if (!list) return;
    list.innerHTML = `<li class="leaderboard-loading">${escapeHTML(getCurrentText(
        "Loading leaderboard…",
        "লিডারবোর্ড লোড হচ্ছে…"
    ))}</li>`;

    try {
        const data = await apiRequest(`${API_URL}/leaderboard`);
        citizenLeaderboard = Array.isArray(data.leaderboard) ? data.leaderboard : [];
        currentCitizenScore = data.currentUser || { rank: null, legitimateReports: 0, points: 0 };
        hasLoadedLeaderboard = true;
        renderCitizenLeaderboard();
    } catch (error) {
        console.error("Unable to load citizen leaderboard:", error);
        list.innerHTML = `<li class="leaderboard-empty">${escapeHTML(error.message || getCurrentText(
            "Unable to load the leaderboard. Please try again.",
            "লিডারবোর্ড লোড করা যায়নি। আবার চেষ্টা করুন।"
        ))}</li>`;
    }
}

function newsfeedStatusLabel(status) {
    const labels = {
        pending: ["Pending", "অপেক্ষমাণ"],
        in_progress: ["In progress", "চলমান"],
        resolved: ["Resolved", "সমাধান হয়েছে"],
        rejected: ["Rejected", "বাতিল"]
    };
    const key = String(status || "pending").toLowerCase();
    return getCurrentText(...(labels[key] || [getFriendlyStatus(key), getFriendlyStatus(key)]));
}

function newsfeedStatusClass(status) {
    return ({ pending: "submitted", in_progress: "forwarded", resolved: "resolved", rejected: "rejected" })[
        String(status || "pending").toLowerCase()
    ] || "submitted";
}

function getNewsfeedCenter() {
    return newsfeedAreaLocation || citizenCurrentLocation;
}

function scheduleCommunityMapResize() {
    if (!communityMap) return;
    if (communityMapResizeFrame) window.cancelAnimationFrame(communityMapResizeFrame);
    communityMapResizeFrame = window.requestAnimationFrame(() => {
        communityMapResizeFrame = null;
        if (!communityMap) return;
        const mapElement = $("newsfeedMap");
        if (!mapElement || mapElement.clientWidth === 0 || mapElement.clientHeight === 0) return;
        communityMap.invalidateSize({ animate: false, pan: false });
    });
}

function ensureCommunityMap() {
    if (!window.L) return false;
    const mapElement = $("newsfeedMap");
    if (!mapElement) return false;
    const center = getNewsfeedCenter() || { latitude: 23.685, longitude: 90.3563 };
    if (!communityMap) {
        communityMap = L.map(mapElement, { scrollWheelZoom: true, fadeAnimation: false }).setView(
            [center.latitude, center.longitude], getNewsfeedCenter() ? 13 : 7
        );
        L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
            maxZoom: 19,
            attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a>'
        }).addTo(communityMap);

        // The newsfeed can be initialized while its page section is hidden.
        // Observe the real map element so Leaflet recalculates after it becomes visible.
        if (typeof ResizeObserver !== "undefined") {
            communityMapResizeObserver = new ResizeObserver(scheduleCommunityMapResize);
            communityMapResizeObserver.observe(mapElement);
            const panel = mapElement.closest(".newsfeed-map-panel");
            if (panel) communityMapResizeObserver.observe(panel);
        }
        communityMap.whenReady(() => {
            scheduleCommunityMapResize();
            window.setTimeout(scheduleCommunityMapResize, 180);
            window.setTimeout(scheduleCommunityMapResize, 500);
        });
    } else if (getNewsfeedCenter()) {
        communityMap.setView([center.latitude, center.longitude], communityMap.getZoom());
    }
    scheduleCommunityMapResize();
    return true;
}
function getFilteredNewsfeedReports() {
    const filter = $("newsfeedStatusFilter")?.value || "all";
    return newsfeedReports.filter(report => filter === "all" || String(report.status).toLowerCase() === filter);
}

function formatReportDateTime(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    return date.toLocaleString(currentLanguage === "bn" ? "bn-BD" : "en-GB", {
        day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: true, timeZone: "Asia/Dhaka"
    });
}

function renderNewsfeed() {
    const list = $("newsfeedList");
    if (!list) return;
    const reports = getFilteredNewsfeedReports();
    if ($("newsfeedCount")) $("newsfeedCount").textContent = new Intl.NumberFormat(currentLanguage === "bn" ? "bn-BD" : "en-US").format(reports.length);

    if (!reports.length) {
        list.innerHTML = `<div class="newsfeed-empty">${escapeHTML(getCurrentText(
            newsfeedReports.length ? "No reports match this status." : (getNewsfeedCenter() ? "No reports were found within " + Number($("newsfeedRadius")?.value || 10) + " km of this location." : "No reports have been submitted yet."),
            newsfeedReports.length ? "এই অবস্থার কোনো প্রতিবেদন নেই।" : (getNewsfeedCenter() ? "এই অবস্থানের " + Number($("newsfeedRadius")?.value || 10) + " কিমির মধ্যে কোনো প্রতিবেদন নেই।" : "এখনও কোনো প্রতিবেদন জমা হয়নি।")
        ))}</div>`;
    } else {
        list.innerHTML = reports.map(report => {
            const reportId = Number(report.report_id);
            const images = Array.isArray(report.images) ? report.images : [];
            const scheduleStart = String(report.schedule_start_date || "").slice(0, 10);
            const scheduleEnd = String(report.schedule_end_date || "").slice(0, 10);
            const imageMarkup = images.map((image, index) => {
                const url = getSafeReportImageUrl(image);
                if (!url) return "";
                const alt = image.original_filename || `${report.title} ${index + 1}`;
                return `<a class="newsfeed-image-link" href="${escapeHTML(url)}" target="_blank" rel="noopener noreferrer"><img src="${escapeHTML(url)}" alt="${escapeHTML(alt)}" loading="lazy"></a>`;
            }).join("");
            const status = String(report.status || "pending").toLowerCase();
            const dateTime = formatReportDateTime(report.created_at);
            const description = String(report.description || "");
            const canExpandDescription = description.length > 180;
            const isoDate = Number.isNaN(new Date(report.created_at).getTime()) ? "" : new Date(report.created_at).toISOString();
            const isGeoLocated = report.latitude != null && report.longitude != null;
            const hasDistance = report.distance_km != null && Number.isFinite(Number(report.distance_km));
            const distanceText = hasDistance
                ? `${Number(report.distance_km).toFixed(1)} km away`
                : getCurrentText(isGeoLocated ? "Location pinned" : "Location not pinned", isGeoLocated ? "মানচিত্রে অবস্থান আছে" : "অবস্থান যোগ করা হয়নি");
            return `
                <article class="newsfeed-report" data-report-id="${reportId}">
                    <div class="newsfeed-report-topline">
                        <span class="status-pill ${newsfeedStatusClass(status)}">${escapeHTML(newsfeedStatusLabel(status))}</span>
                        <time datetime="${escapeHTML(isoDate)}">${escapeHTML(dateTime)}</time>
                    </div>
                    <div class="newsfeed-author-row">
                        <button type="button" class="newsfeed-author-profile" data-view-user="${Number(report.user_id) || 0}" aria-label="View ${escapeHTML(report.author_name || "citizen")} profile">
                            <span class="newsfeed-author-avatar">${report.author_profile_image ? `<img src="${escapeHTML(report.author_profile_image)}" alt="">` : escapeHTML(getInitials(report.author_name || "Citizen"))}</span>
                            <span><strong>${escapeHTML(report.author_name || getCurrentText("Citizen", "নাগরিক"))}</strong><small>${escapeHTML(report.author_username ? `@${report.author_username}` : "")}</small></span>
                        </button>
                        ${Number(report.user_id) ? `<button type="button" class="newsfeed-message-link" data-message-user="${Number(report.user_id)}" data-user-name="${escapeHTML(report.author_name || "Citizen")}">${escapeHTML(getCurrentText("Message", "বার্তা"))}</button>` : ""}
                    </div>
                    <div class="newsfeed-report-heading">
                        <div><small>${escapeHTML(report.category || getCurrentText("Community report", "কমিউনিটি অভিযোগ"))}</small>
                        <h3>${escapeHTML(report.title || getCurrentText("Untitled report", "শিরোনামহীন অভিযোগ"))}</h3></div>
                        <span class="newsfeed-distance">${escapeHTML(distanceText)}</span>
                    </div>
                    <p class="newsfeed-description" data-newsfeed-description="${reportId}">${escapeHTML(description)}</p>
                    ${canExpandDescription ? `<button type="button" class="newsfeed-read-more" data-newsfeed-expand="${reportId}" aria-expanded="false">${escapeHTML(getCurrentText("Read more", "আরও দেখুন"))}</button>` : ""}
                    <p class="newsfeed-location">⌖ ${escapeHTML(report.location || "")}</p>
                    ${scheduleStart && scheduleEnd ? `<div class="newsfeed-work-schedule ${Number(report.work_overdue) ? "is-overdue" : ""}"><strong>${escapeHTML(getCurrentText("Work schedule", "কাজের সময়সূচি"))}</strong><span>${escapeHTML(report.handling_institution || getCurrentText("Responsible institution", "দায়িত্বপ্রাপ্ত প্রতিষ্ঠান"))}</span><span>${escapeHTML(getCurrentText("Start", "শুরু"))}: ${escapeHTML(scheduleStart)} · ${escapeHTML(getCurrentText("Target end", "সমাপ্তির লক্ষ্যমাত্রা"))}: ${escapeHTML(scheduleEnd)}</span>${Number(report.work_overdue) ? `<b>${escapeHTML(getCurrentText("Work is overdue", "কাজের সময়সীমা পেরিয়েছে"))}</b>` : ""}</div>` : ""}
                    ${report.resolution_note ? `<div class="citizen-resolution-note"><strong>${escapeHTML(getCurrentText("Institution resolution", "প্রতিষ্ঠানের সমাধান"))}${report.resolution_institution_name ? ` · ${escapeHTML(report.resolution_institution_name)}` : ""}</strong><p>${escapeHTML(report.resolution_note)}</p></div>` : ""}
                    ${imageMarkup ? `<div class="newsfeed-images">${imageMarkup}</div>` : ""}
                    <div class="newsfeed-report-footer">
                        <button type="button" class="newsfeed-comments-toggle" data-comments-toggle="${reportId}" aria-expanded="false">
                            ${escapeHTML(getCurrentText("Comments", "মন্তব্য"))} (${Number(report.comment_count || 0)})
                        </button>
                    </div>
                    <div class="newsfeed-comments" id="newsfeed-comments-${reportId}" hidden>
                        <div class="newsfeed-comment-list" data-comment-list="${reportId}"></div>
                        <form class="newsfeed-comment-form" data-comment-form="${reportId}">
                            <label class="visually-hidden" for="newsfeed-comment-input-${reportId}">${escapeHTML(getCurrentText("Write a comment", "মন্তব্য লিখুন"))}</label>
                            <textarea id="newsfeed-comment-input-${reportId}" name="comment" maxlength="1000" required placeholder="${escapeHTML(getCurrentText("Write a helpful comment…", "সহায়ক মন্তব্য লিখুন…"))}"></textarea>
                            <button type="submit" class="submit-button">${escapeHTML(getCurrentText("Comment", "মন্তব্য করুন"))}</button>
                        </form>
                    </div>
                </article>
            `;
        }).join("");
    }

    if (!ensureCommunityMap()) {
        const status = $("newsfeedMapStatus");
        if (status) {
            status.hidden = false;
            status.textContent = getCurrentText(
                "The interactive map could not load. Nearby reports are still listed.",
                "ইন্টারঅ্যাকটিভ মানচিত্র লোড হয়নি। কাছের প্রতিবেদন তালিকায় আছে।"
            );
        }
        return;
    }

    communityMapMarkers.forEach(marker => marker.remove());
    communityMapMarkers = [];
    communityReportMarkers.clear();
    const reportMarkers = [];
    if (communityRadiusCircle) communityRadiusCircle.remove();
    if (communitySearchMarker) {
        communitySearchMarker.remove();
        communitySearchMarker = null;
    }

    const center = getNewsfeedCenter();
    const radiusKm = Number($("newsfeedRadius")?.value || 10);
    if (center) {
        communityRadiusCircle = L.circle(
            [center.latitude, center.longitude],
            { radius: radiusKm * 1000, color: "#087b65", weight: 1, fillColor: "#4bb995", fillOpacity: 0.08 }
        ).addTo(communityMap);
    }

    if (citizenCurrentLocation) {
        const userMarker = L.circleMarker(
            [citizenCurrentLocation.latitude, citizenCurrentLocation.longitude],
            { radius: 8, color: "#fff", weight: 3, fillColor: "#087c78", fillOpacity: 1 }
        ).bindTooltip(getCurrentText("Your location", "আপনার অবস্থান")).addTo(communityMap);
        communityMapMarkers.push(userMarker);
    }

    if (newsfeedAreaLocation) {
        communitySearchMarker = L.marker(
            [newsfeedAreaLocation.latitude, newsfeedAreaLocation.longitude]
        ).bindTooltip(getCurrentText("Selected area", "নির্বাচিত এলাকা")).addTo(communityMap);
        communityMapMarkers.push(communitySearchMarker);
    }

    reports.forEach(report => {
        if (report.latitude == null || report.longitude == null) return;
        const latitude = Number(report.latitude);
        const longitude = Number(report.longitude);
        if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return;
        const reportId = String(report.report_id);
        const status = String(report.status || "pending").toLowerCase();
        const marker = L.circleMarker([latitude, longitude], {
            radius: 8, color: "#fff", weight: 2,
            fillColor: status === "resolved" ? "#31865f" : (status === "rejected" ? "#b94b42" : "#d08b35"),
            fillOpacity: .96
        });
        const popup = `<strong>${escapeHTML(report.title || getCurrentText("Community report", "নাগরিক প্রতিবেদন"))}</strong><br>${escapeHTML(report.category || "")}<br>${escapeHTML(newsfeedStatusLabel(status))}<br>${escapeHTML(report.location || "")}`;
        marker.bindPopup(popup).addTo(communityMap);
        marker.on("click", () => {
            document.querySelectorAll(".newsfeed-report.is-map-selected").forEach(card => card.classList.remove("is-map-selected"));
            const card = document.querySelector(`.newsfeed-report[data-report-id="${reportId}"]`);
            if (card) {
                card.classList.add("is-map-selected");
                card.scrollIntoView({ behavior: "smooth", block: "nearest" });
            }
        });
        communityReportMarkers.set(reportId, marker);
        communityMapMarkers.push(marker);
        reportMarkers.push(marker);
    });

    // Keep the selected location centered and fit the map to the chosen radius.
    // This keeps radius changes zooming out or in without fitting every report pin.
    if (center && communityRadiusCircle) {
        communityMap.fitBounds(communityRadiusCircle.getBounds(), { padding: [28, 28], maxZoom: 14 });
    } else if (reportMarkers.length) {
        const reportBounds = L.featureGroup(reportMarkers).getBounds();
        if (reportBounds.isValid()) {
            communityMap.fitBounds(reportBounds, { padding: [28, 28], maxZoom: 14 });
        }
    }
    scheduleCommunityMapResize();
    window.setTimeout(scheduleCommunityMapResize, 180);
}

function focusNewsfeedReport(reportId) {
    const id = String(reportId);
    const report = newsfeedReports.find(item => String(item.report_id) === id);
    const marker = communityReportMarkers.get(id);
    if (report && marker && communityMap) {
        communityMap.flyTo(marker.getLatLng(), Math.max(communityMap.getZoom(), 15), { duration: 0.45 });
        marker.openPopup();
    }
    document.querySelectorAll(".newsfeed-report.is-map-selected").forEach(card => card.classList.remove("is-map-selected"));
    const card = document.querySelector(`.newsfeed-report[data-report-id="${id}"]`);
    if (card) {
        card.classList.add("is-map-selected");
        card.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
}

async function searchNewsfeedMap(event) {
    event.preventDefault();
    const intentId = ++newsfeedLocationIntentId;
    const input = $("newsfeedMapSearchInput");
    const button = $("newsfeedMapSearch")?.querySelector('button[type="submit"]');
    const status = $("newsfeedMapSearchStatus");
    const query = input?.value.trim();
    if (!query || !button || !status) return;

    button.disabled = true;
    button.textContent = getCurrentText("Searching…", "খোঁজা হচ্ছে…");
    status.hidden = false;
    status.textContent = getCurrentText("Searching for this place…", "এই স্থানটি খোঁজা হচ্ছে…");

    try {
        const cacheKey = query.toLocaleLowerCase();
        let place = newsfeedGeocodeCache.get(cacheKey);
        if (!place) {
            const elapsed = Date.now() - lastNewsfeedGeocodeAt;
            if (elapsed < 1100) await new Promise(resolve => window.setTimeout(resolve, 1100 - elapsed));
            lastNewsfeedGeocodeAt = Date.now();
            const params = new URLSearchParams({ q: query });
            try {
                const data = await apiRequest(`${API_URL}/geocode?${params.toString()}`);
                place = data.place;
            } catch (serverError) {
                // If Render cannot reach its geocoder providers, try Photon from
                // the user's browser so place search still works.
                const photonUrl = new URL("https://photon.komoot.io/api/");
                photonUrl.searchParams.set("q", query);
                photonUrl.searchParams.set("limit", "1");
                let response;
                try {
                    response = await fetch(photonUrl, {
                        headers: { Accept: "application/json" },
                        signal: AbortSignal.timeout(9000)
                    });
                } catch {
                    throw new Error(getCurrentText("Location search is temporarily unavailable. Please try again.", "অবস্থান অনুসন্ধান সাময়িকভাবে বন্ধ আছে। আবার চেষ্টা করুন।"));
                }
                if (!response.ok) throw serverError;
                const result = (await response.json()).features?.[0];
                const [lon, lat] = result?.geometry?.coordinates || [];
                const properties = result?.properties || {};
                if (Number.isFinite(Number(lat)) && Number.isFinite(Number(lon))) {
                    place = {
                        lat: Number(lat),
                        lon: Number(lon),
                        name: properties.name || properties.city || properties.street || "",
                        display_name: properties.label || [
                            properties.name, properties.street, properties.city,
                            properties.state, properties.country
                        ].filter(Boolean).join(", ")
                    };
                }
            }
            if (intentId !== newsfeedLocationIntentId) return;
            if (!place || !Number.isFinite(Number(place.lat)) || !Number.isFinite(Number(place.lon))) {
                throw new Error(getCurrentText("No matching place was found. Try a nearby street or landmark.", "মিল পাওয়া যায়নি। কাছের রাস্তা বা স্থাপনার নাম দিয়ে চেষ্টা করুন।"));
            }
            if (newsfeedGeocodeCache.size >= 100) newsfeedGeocodeCache.delete(newsfeedGeocodeCache.keys().next().value);
            newsfeedGeocodeCache.set(cacheKey, place);
        }

        if (intentId !== newsfeedLocationIntentId) return;
        newsfeedAreaLocation = { latitude: Number(place.lat), longitude: Number(place.lon) };
        const label = place.name || place.display_name || query;
        status.textContent = getCurrentText("Showing reports within " + Number($("newsfeedRadius")?.value || 10) + " km of " + label + ".", label + " এলাকার " + Number($("newsfeedRadius")?.value || 10) + " কিমির মধ্যে প্রতিবেদন দেখানো হচ্ছে।");
        ensureCommunityMap();
        communityMap.setView([newsfeedAreaLocation.latitude, newsfeedAreaLocation.longitude], 15);
        await loadNewsfeed();
    } catch (error) {
        if (intentId !== newsfeedLocationIntentId) return;
        status.hidden = false;
        status.textContent = error.message || getCurrentText("Could not search for that place.", "স্থানটি খোঁজা যায়নি।");
    } finally {
        button.disabled = false;
        button.textContent = getCurrentText("Search", "খুঁজুন");
    }
}
async function loadNewsfeed() {
    const requestId = ++newsfeedLoadRequestId;
    const list = $("newsfeedList");
    if (!list) return;
    const center = getNewsfeedCenter();
    list.innerHTML = `<div class="newsfeed-empty">${escapeHTML(getCurrentText("Loading all community reports…", "কমিউনিটির সব প্রতিবেদন লোড হচ্ছে…"))}</div>`;
    try {
        const query = new URLSearchParams();
        query.set("radiusKm", String(Number($("newsfeedRadius")?.value || 10)));
        if (center) {
            query.set("lat", String(center.latitude));
            query.set("lng", String(center.longitude));
        }
        const queryString = query.toString();
        const data = await apiRequest(`${API_URL}/newsfeed${queryString ? `?${queryString}` : ""}`);
        if (requestId !== newsfeedLoadRequestId) return;
        newsfeedReports = Array.isArray(data.reports) ? data.reports : [];
        hasLoadedNewsfeed = true;
        const mapStatus = $("newsfeedMapStatus");
        if (mapStatus) {
            mapStatus.hidden = Boolean(center);
            if (!center) {
                mapStatus.textContent = getCurrentText(
                    "All citizen reports are listed. Only reports with saved coordinates appear as map pins.",
                    "নাগরিকদের সব প্রতিবেদন তালিকায় আছে। সংরক্ষিত অবস্থান থাকা প্রতিবেদনগুলোই মানচিত্রে দেখা যাবে।"
                );
            }
        }
        renderNewsfeed();
    } catch (error) {
        if (requestId !== newsfeedLoadRequestId) return;
        console.error("Unable to load community reports:", error);
        list.innerHTML = `<div class="newsfeed-empty">${escapeHTML(error.message || getCurrentText("Unable to load community reports.", "কমিউনিটির প্রতিবেদন লোড করা যায়নি।"))}</div>`;
    }
}
if ($("newsfeedMapSearch")) {
    $("newsfeedMapSearch").addEventListener("submit", searchNewsfeedMap);
}

if ($("newsfeedMapLocate")) {
    $("newsfeedMapLocate").addEventListener("click", () => {
        ++newsfeedLocationIntentId;
        if (!citizenCurrentLocation) {
            $("newsfeedLocateButton")?.click();
            return;
        }
        newsfeedAreaLocation = null;
        const status = $("newsfeedMapSearchStatus");
        if (status) status.hidden = true;
        ensureCommunityMap();
        communityMap.setView([citizenCurrentLocation.latitude, citizenCurrentLocation.longitude], 14);
        loadNewsfeed();
    });
}
if ($("newsfeedLocateButton")) {
    $("newsfeedLocateButton").addEventListener("click", async () => {
        const intentId = ++newsfeedLocationIntentId;
        const button = $("newsfeedLocateButton");
        if (!navigator.geolocation) {
            showToast(getCurrentText("Location is not supported by this browser.", "এই ব্রাউজারে অবস্থান সুবিধা নেই।"));
            return;
        }

        const waitHint = $("newsfeedLocationWaitHint");
        if (waitHint) waitHint.hidden = false;
        button.disabled = true;
        button.textContent = getCurrentText("Checking GPS accuracy…", "GPS নির্ভুলতা যাচাই করা হচ্ছে…");
        try {
            const capture = await captureBestGpsPosition();
            if (intentId !== newsfeedLocationIntentId) return;
            const position = capture.position;
            citizenCurrentLocation = {
                latitude: position.coords.latitude,
                longitude: position.coords.longitude,
                accuracy: capture.accuracy
            };
            newsfeedAreaLocation = null;
            const mapSearchStatus = $("newsfeedMapSearchStatus");
            if (mapSearchStatus) mapSearchStatus.hidden = true;
            if ($("latitude")) $("latitude").value = position.coords.latitude.toFixed(7);
            if ($("longitude")) $("longitude").value = position.coords.longitude.toFixed(7);
            if (!capture.targetReached) {
                showToast(getCurrentText(
                    "GPS is still less accurate than ±50 m. The best available point was used; retry outdoors for better accuracy.",
                    "GPS নির্ভুলতা এখনও ±৫০ মিটারের চেয়ে কম নির্ভুল। সেরা উপলব্ধ অবস্থান ব্যবহার করা হয়েছে; আরও ভালো ফলের জন্য বাইরে গিয়ে আবার চেষ্টা করুন।"
                ));
            }
            loadNewsfeed();
        } catch (error) {
            if (intentId === newsfeedLocationIntentId) {
                showToast(error.code === 1
                    ? getCurrentText("Location permission was denied.", "অবস্থানের অনুমতি দেওয়া হয়নি।")
                    : getCurrentText("Could not get your location. Please try again.", "অবস্থান পাওয়া যায়নি। আবার চেষ্টা করুন।"));
            }
        } finally {
            if (intentId === newsfeedLocationIntentId) {
                button.disabled = false;
                button.textContent = getCurrentText("Update my location", "আমার অবস্থান আপডেট করুন");
                if (waitHint) waitHint.hidden = true;
            }
        }
    });
}

if ($("refreshNewsfeed")) $("refreshNewsfeed").addEventListener("click", loadNewsfeed);
if ($("newsfeedRadius")) $("newsfeedRadius").addEventListener("change", loadNewsfeed);
if ($("newsfeedStatusFilter")) $("newsfeedStatusFilter").addEventListener("change", renderNewsfeed);

if ($("newsfeedList")) {
    $("newsfeedList").addEventListener("click", async event => {
        const profileButton = event.target.closest("[data-view-user]");
        if (profileButton && Number(profileButton.dataset.viewUser)) {
            await openPublicProfile(profileButton.dataset.viewUser);
            return;
        }
        const messageButton = event.target.closest("[data-message-user]");
        if (messageButton) {
            navigate("inbox");
            await openMessageConversation(Number(messageButton.dataset.messageUser), messageButton.dataset.userName);
            return;
        }
        const reportCard = event.target.closest(".newsfeed-report");
        if (reportCard && !event.target.closest("button, a, input, textarea, form")) {
            focusNewsfeedReport(reportCard.dataset.reportId);
            return;
        }
        const expandButton = event.target.closest("[data-newsfeed-expand]");
        if (expandButton) {
            const description = document.querySelector(`[data-newsfeed-description="${expandButton.dataset.newsfeedExpand}"]`);
            if (description) {
                const expanded = expandButton.getAttribute("aria-expanded") !== "true";
                description.classList.toggle("is-expanded", expanded);
                expandButton.setAttribute("aria-expanded", String(expanded));
                expandButton.textContent = getCurrentText(expanded ? "Show less" : "Read more", expanded ? "কম দেখুন" : "আরও দেখুন");
            }
            return;
        }
        const button = event.target.closest("[data-comments-toggle]");
        if (!button) return;
        const reportId = button.dataset.commentsToggle;
        const panel = $(`newsfeed-comments-${reportId}`);
        if (!panel) return;
        panel.hidden = !panel.hidden;
        button.setAttribute("aria-expanded", String(!panel.hidden));
        if (!panel.hidden && panel.dataset.loaded !== "true") await loadReportComments(reportId, panel);
    });

    $("newsfeedList").addEventListener("submit", async event => {
        const form = event.target.closest("[data-comment-form]");
        if (!form) return;
        event.preventDefault();
        const reportId = form.dataset.commentForm;
        const textarea = form.elements.comment;
        const submitButton = form.querySelector('button[type="submit"]');
        const comment = textarea.value.trim();
        if (!comment || comment.length > 1000) return;
        submitButton.disabled = true;
        try {
            await apiRequest(`${API_URL}/reports/${reportId}/comments`, {
                method: "POST",
                body: JSON.stringify({ comment })
            });
            textarea.value = "";
            const report = newsfeedReports.find(item => String(item.report_id) === String(reportId));
            if (report) report.comment_count = Number(report.comment_count || 0) + 1;
            await loadReportComments(reportId, $(`newsfeed-comments-${reportId}`));
            const toggle = document.querySelector(`[data-comments-toggle="${reportId}"]`);
            if (toggle) toggle.textContent = `${getCurrentText("Comments", "মন্তব্য")} (${report?.comment_count || 0})`;
        } catch (error) {
            showToast(error.message || getCurrentText("Unable to post comment.", "মন্তব্য পাঠানো যায়নি।"));
        } finally {
            submitButton.disabled = false;
        }
    });
}

function bindSenderAvatarFallbacks(root) {
    root?.querySelectorAll("img[data-avatar-fallback]").forEach(image => {
        image.addEventListener("error", () => {
            const fallback = image.dataset.avatarFallback || "CF";
            image.remove();
            if (image.parentElement) image.parentElement.textContent = fallback;
        }, { once: true });
    });
}

async function loadReportComments(reportId, panel) {
    const commentList = panel?.querySelector(`[data-comment-list="${reportId}"]`);
    if (!commentList) return;
    commentList.innerHTML = `<p class="newsfeed-comment-loading">${escapeHTML(getCurrentText("Loading comments…", "মন্তব্য লোড হচ্ছে…"))}</p>`;
    try {
        const data = await apiRequest(`${API_URL}/reports/${reportId}/comments`);
        const comments = Array.isArray(data.comments) ? data.comments : [];
        commentList.innerHTML = comments.length ? comments.map(comment => {
            const senderType = String(comment.sender_type || "citizen").toLowerCase();
            const isInstitution = senderType === "institution";
            const senderName = isInstitution
                ? (comment.sender_institution_name || comment.author || getCurrentText("Institution", "প্রতিষ্ঠান"))
                : (comment.author || getCurrentText("Citizen", "নাগরিক"));
            const imageUrl = ["admin", "authority", "system"].includes(senderType) ? "" : (isInstitution ? comment.sender_institution_logo : comment.sender_profile_image);
            const initials = senderType === "authority" ? "AU" : ["admin", "system"].includes(senderType) ? "CF" : (String(senderName).trim().split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]).join("").toUpperCase() || "CF");
            const avatar = imageUrl
                ? `<img src="${escapeHTML(imageUrl)}" alt="" loading="lazy" data-avatar-fallback="${escapeHTML(initials)}">`
                : escapeHTML(senderType === "system" ? "CF" : initials);
            const senderLabel = isInstitution ? getCurrentText("Official institution", "সরকারি প্রতিষ্ঠান")
                : senderType === "admin" ? getCurrentText("Administrator", "প্রশাসক")
                : senderType === "authority" ? getCurrentText("Authority", "কর্তৃপক্ষ") : "";
            let commentImages = [];
            try {
                commentImages = Array.isArray(comment.comment_image_urls)
                    ? comment.comment_image_urls
                    : JSON.parse(comment.comment_image_urls || "[]");
            } catch (_error) { commentImages = []; }
            const imageMarkup = commentImages.filter(url => typeof url === "string" && /^https:\/\/|^\/uploads\//i.test(url))
                .map(url => `<a class="newsfeed-comment-image" href="${escapeHTML(url)}" target="_blank" rel="noopener noreferrer"><img src="${escapeHTML(url)}" alt="Photo attached to report update" loading="lazy"></a>`).join("");
            return `<article class="newsfeed-comment newsfeed-comment--${escapeHTML(senderType)}">
                <span class="newsfeed-comment-avatar" aria-hidden="true">${avatar}</span>
                <div class="newsfeed-comment-body">
                    <header class="newsfeed-comment-heading"><strong>${escapeHTML(senderName)}</strong>${senderLabel ? `<span class="newsfeed-comment-role">${escapeHTML(senderLabel)}</span>` : ""}<time>${escapeHTML(formatReportDateTime(comment.created_at))}</time></header>
                    ${comment.comment_text ? `<p>${escapeHTML(comment.comment_text)}</p>` : ""}
                    ${imageMarkup ? `<div class="newsfeed-comment-images">${imageMarkup}</div>` : ""}
                </div>
            </article>`;
        }).join("") : `<p class="newsfeed-comment-loading">${escapeHTML(getCurrentText("No comments yet. Start the conversation.", "এখনও মন্তব্য নেই। আলোচনা শুরু করুন।"))}</p>`;
        bindSenderAvatarFallbacks(commentList);
        panel.dataset.loaded = "true";
    } catch (error) {
        commentList.innerHTML = `<p class="newsfeed-comment-loading">${escapeHTML(error.message || getCurrentText("Unable to load comments.", "মন্তব্য লোড করা যায়নি।"))}</p>`;
    }
}

function calculateStatisticsFromReports() {
    citizenStats.total_reports = Math.max(Number(citizenStats.total_reports || 0), citizenReports.length);
    citizenStats.progress_reports = citizenReports.filter(report => [
        "Submitted",
        "Under review",
        "Forwarded",
        "In progress",
        "Reopened"
    ].includes(report.status)).length;
    citizenStats.resolved_reports = citizenReports.filter(report =>
        report.status === "Resolved" || report.status === "Closed"
    ).length;

    updateStatisticsOnScreen();
}

/* =========================================================
   PERSONAL CITIZEN ANALYTICS (uses the authenticated user's report list)
========================================================= */

function citizenAnalyticsStatusKey(status) {
    return String(status || "unknown").trim().toLowerCase().replace(/[\s-]+/g, "_");
}

function citizenAnalyticsDateLabel(value, options = {}) {
    const date = value instanceof Date ? value : new Date(value);
    if (!Number.isFinite(date.getTime())) return "—";
    return date.toLocaleDateString(currentLanguage === "bn" ? "bn-BD" : "en-US", {
        ...options,
        timeZone: options.timeZone || "Asia/Dhaka"
    });
}

function renderCitizenAnalyticsActivity(reports) {
    const host = $("citizenAnalyticsActivity");
    if (!host) return;
    const period = $("citizenAnalyticsPeriod")?.value || "30d";
    const now = new Date();
    const start = new Date(now);
    const monthly = period === "12m" || period === "all";
    const days = period === "7d" ? 7 : period === "90d" ? 90 : 30;
    if (period === "12m") start.setMonth(start.getMonth() - 11, 1);
    else if (period === "all") {
        const oldest = reports.reduce((min, report) => {
            const date = new Date(report.created_at);
            return Number.isFinite(date.getTime()) && date < min ? date : min;
        }, new Date(now.getFullYear(), now.getMonth(), 1));
        start.setFullYear(oldest.getFullYear(), oldest.getMonth(), 1);
    } else start.setDate(start.getDate() - (days - 1));
    start.setHours(0, 0, 0, 0);

    const buckets = new Map();
    const cursor = new Date(start);
    if (monthly) {
        cursor.setDate(1);
        const monthCount = period === "12m" ? 12 : Math.min(36, Math.max(1, (now.getFullYear() - cursor.getFullYear()) * 12 + now.getMonth() - cursor.getMonth() + 1));
        for (let index = 0; index < monthCount; index++) {
            const date = new Date(cursor.getFullYear(), cursor.getMonth() + index, 1);
            buckets.set(`${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`, { date, count: 0 });
        }
    } else {
        for (let index = 0; index < days; index++) {
            const date = new Date(cursor);
            date.setDate(cursor.getDate() + index);
            buckets.set(date.toISOString().slice(0, 10), { date, count: 0 });
        }
    }
    for (const report of reports) {
        const date = new Date(report.created_at);
        if (!Number.isFinite(date.getTime()) || date < start || date > now) continue;
        const key = monthly ? `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}` : date.toISOString().slice(0, 10);
        const bucket = buckets.get(key);
        if (bucket) bucket.count++;
    }
    const points = [...buckets.values()];
    if (!reports.length) {
        host.innerHTML = `<div class="citizen-analytics-empty">${escapeHTML(getCurrentText("Your reporting activity will appear here after you submit a report.", "আপনি প্রতিবেদন জমা দিলে আপনার কার্যক্রম এখানে দেখা যাবে।"))}</div>`;
        return;
    }

    // Vertical bar chart; the underlying report aggregation and period filters remain unchanged.
    const width = 720, height = 250, pad = { left: 42, right: 18, top: 18, bottom: 48 };
    const plotWidth = width - pad.left - pad.right;
    const plotHeight = height - pad.top - pad.bottom;
    const maximum = Math.max(1, ...points.map(point => point.count));
    const slotWidth = plotWidth / Math.max(1, points.length);
    const barWidth = Math.max(3, Math.min(monthly ? 30 : 34, slotWidth * 0.62));
    const y = count => pad.top + plotHeight - (count / maximum) * plotHeight;
    const labelIndexes = points.length <= 7 ? points.map((_, index) => index) : [0, ...Array.from({ length: 4 }, (_, index) => Math.round((points.length - 1) * (index + 1) / 5)), points.length - 1];
    const labels = [...new Set(labelIndexes)].map(index => {
        const point = points[index];
        const x = pad.left + slotWidth * index + slotWidth / 2;
        const label = monthly
            ? citizenAnalyticsDateLabel(point.date, { month: "short", year: period === "all" })
            : citizenAnalyticsDateLabel(point.date, { month: "short", day: "numeric" });
        return `<text x="${x.toFixed(1)}" y="${height - 14}" text-anchor="middle" class="citizen-analytics-axis-label">${escapeHTML(label)}</text>`;
    }).join("");
    const grid = [0, .25, .5, .75, 1].map(fraction => {
        const gy = pad.top + plotHeight - fraction * plotHeight;
        return `<line x1="${pad.left}" y1="${gy}" x2="${width - pad.right}" y2="${gy}" class="citizen-analytics-grid-line"/><text x="${pad.left - 10}" y="${gy + 4}" text-anchor="end" class="citizen-analytics-axis-label">${Math.round(maximum * fraction)}</text>`;
    }).join("");
    const bars = points.map((point, index) => {
        const barHeight = point.count ? Math.max(3, plotHeight - (y(point.count) - pad.top)) : 0;
        const x = pad.left + slotWidth * index + (slotWidth - barWidth) / 2;
        const top = pad.top + plotHeight - barHeight;
        const titleDate = citizenAnalyticsDateLabel(point.date, monthly ? { month: "long", year: "numeric" } : { dateStyle: "medium" });
        return `<rect x="${x.toFixed(1)}" y="${top.toFixed(1)}" width="${barWidth.toFixed(1)}" height="${barHeight.toFixed(1)}" rx="5" class="citizen-analytics-activity-bar"><title>${escapeHTML(titleDate)}: ${point.count} ${escapeHTML(getCurrentText("reports", "টি প্রতিবেদন"))}</title></rect>`;
    }).join("");
    host.innerHTML = `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeHTML(getCurrentText("Your report submissions over time", "সময়ের সঙ্গে আপনার জমা দেওয়া প্রতিবেদন"))}" preserveAspectRatio="none">${grid}${bars}${labels}</svg>`;
}

function renderCitizenAnalytics() {
    const statsHost = $("citizenAnalyticsStats");
    if (!statsHost) return;
    const periodSelect = $("citizenAnalyticsPeriod");
    if (periodSelect) {
        const labels = currentLanguage === "bn"
            ? ["গত ৭ দিন", "গত ৩০ দিন", "গত ৯০ দিন", "গত ১২ মাস", "সর্বকাল"]
            : ["Last 7 days", "Last 30 days", "Last 90 days", "Last 12 months", "All time"];
        [...periodSelect.options].forEach((option, index) => { option.textContent = labels[index]; });
        periodSelect.setAttribute("aria-label", getCurrentText("Activity period", "কার্যক্রমের সময়কাল"));
    }
    const reports = [...citizenReports].sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));
    const counts = new Map();
    const categories = new Map();
    let resolved = 0, rejected = 0, underReview = 0, inProgress = 0, pending = 0;
    for (const report of reports) {
        const status = citizenAnalyticsStatusKey(report.status);
        counts.set(status, (counts.get(status) || 0) + 1);
        if (["resolved", "closed"].includes(status)) resolved++;
        else if (status === "rejected") rejected++;
        else if (status === "under_review") underReview++;
        else if (["in_progress", "forwarded", "reopened"].includes(status)) inProgress++;
        else if (["pending", "submitted"].includes(status)) pending++;
        const category = String(report.category || getCurrentText("Other", "অন্যান্য")).trim() || getCurrentText("Other", "অন্যান্য");
        categories.set(category, (categories.get(category) || 0) + 1);
    }
    const metrics = [
        ["▤", getCurrentText("Reports submitted", "জমা দেওয়া প্রতিবেদন"), reports.length, getCurrentText("Your reports to date", "এ পর্যন্ত আপনার প্রতিবেদন"), "teal"],
        ["✓", getCurrentText("Successfully resolved", "সফলভাবে সমাধান"), resolved, getCurrentText("Marked resolved or closed", "সমাধান বা বন্ধ হিসেবে চিহ্নিত"), "green"],
        ["◷", getCurrentText("Pending reports", "অপেক্ষমাণ প্রতিবেদন"), pending, getCurrentText("Waiting for review or assignment", "পর্যালোচনা বা বরাদ্দের অপেক্ষায়"), "amber"],
        ["◎", getCurrentText("Under review", "পর্যালোচনাধীন"), underReview, getCurrentText("Being reviewed by the admin", "প্রশাসক পর্যালোচনা করছেন"), "purple"],
        ["↗", getCurrentText("In progress", "চলমান"), inProgress, getCurrentText("Forwarded or being handled", "পাঠানো হয়েছে বা কাজ চলছে"), "blue"],
        ["!", getCurrentText("Rejected reports", "বাতিল প্রতিবেদন"), rejected, getCurrentText("Closed as not approved", "অনুমোদিত হয়নি"), "red"]
    ];
    statsHost.innerHTML = metrics.map(([icon, label, value, note, tone]) => `<article class="citizen-analytics-stat ${tone}"><span class="citizen-analytics-stat-icon" aria-hidden="true">${icon}</span><div><span>${escapeHTML(label)}</span><strong>${new Intl.NumberFormat(currentLanguage === "bn" ? "bn-BD" : "en-US").format(value)}</strong><small>${escapeHTML(note)}</small></div></article>`).join("");

    renderCitizenAnalyticsActivity(reports);
    const statusHost = $("citizenAnalyticsStatuses");
    const statusNames = { pending: ["Pending", "অপেক্ষমাণ"], submitted: ["Submitted", "জমা দেওয়া হয়েছে"], under_review: ["Under review", "পর্যালোচনাধীন"], forwarded: ["Forwarded", "পাঠানো হয়েছে"], in_progress: ["In progress", "চলমান"], resolved: ["Resolved", "সমাধান হয়েছে"], reopened: ["Reopened", "পুনরায় খোলা"], on_hold: ["On hold", "স্থগিত"], rejected: ["Rejected", "বাতিল"], closed: ["Closed", "বন্ধ"] };
    const statusRows = [...counts.entries()].sort((a, b) => b[1] - a[1]);
    if (statusHost) statusHost.innerHTML = statusRows.length ? statusRows.map(([key, count]) => {
        const name = statusNames[key] || [key.replaceAll("_", " "), key.replaceAll("_", " ")];
        const percent = Math.round(count / reports.length * 100);
        return `<div class="citizen-analytics-status-row"><span class="citizen-analytics-status-dot status-${escapeHTML(key)}"></span><span>${escapeHTML(getCurrentText(name[0], name[1]))}</span><b>${count} <small>${percent}%</small></b><i><em style="width:${percent}%"></em></i></div>`;
    }).join("") : `<div class="citizen-analytics-empty">${escapeHTML(getCurrentText("No reports yet.", "এখনও কোনো প্রতিবেদন নেই।"))}</div>`;

    const categoryHost = $("citizenAnalyticsCategories");
    const categoryRows = [...categories.entries()].sort((a, b) => b[1] - a[1]);
    if (categoryHost) categoryHost.innerHTML = categoryRows.length ? categoryRows.map(([name, count]) => {
        const percent = reports.length ? Math.round(count / reports.length * 100) : 0;
        return `<div class="citizen-analytics-category-row"><div><strong>${escapeHTML(name)}</strong><span>${new Intl.NumberFormat(currentLanguage === "bn" ? "bn-BD" : "en-US").format(count)} ${escapeHTML(getCurrentText("reports", "টি প্রতিবেদন"))}<b>${percent}%</b></span></div><i><em style="width:${percent}%"></em></i></div>`;
    }).join("") : `<div class="citizen-analytics-empty">${escapeHTML(getCurrentText("Your report categories will appear here.", "আপনার প্রতিবেদনের ধরন এখানে দেখা যাবে।"))}</div>`;

    const openCount = Math.max(0, reports.length - resolved - rejected);
    const resolutionRate = reports.length ? Math.round(resolved / reports.length * 100) : 0;
    const resolutionHost = $("citizenAnalyticsResolution");
    if (resolutionHost) resolutionHost.innerHTML = `<div class="citizen-resolution-rate"><strong>${resolutionRate}%</strong><span>${escapeHTML(getCurrentText("personal resolution rate", "ব্যক্তিগত সমাধানের হার"))}</span></div><div class="citizen-resolution-facts"><span><b>${resolved}</b>${escapeHTML(getCurrentText("Resolved reports", "সমাধান হওয়া প্রতিবেদন"))}</span><span><b>${openCount}</b>${escapeHTML(getCurrentText("Currently unresolved", "বর্তমানে অমীমাংসিত"))}</span><span><b>—</b>${escapeHTML(getCurrentText("Average resolution time", "গড় সমাধানের সময়"))}</span></div><p>${escapeHTML(getCurrentText("Resolution timing is not available because report history stores the latest update time, not a dedicated resolution timestamp.", "সমাধানের সময় পাওয়া যাচ্ছে না, কারণ প্রতিবেদনে আলাদা সমাধানের সময় নয়, সর্বশেষ হালনাগাদের সময় সংরক্ষিত আছে।"))}</p>`;
    const resolutionNote = $("citizenAnalyticsResolutionNote");
    if (resolutionNote) resolutionNote.textContent = getCurrentText("Resolution dates and resolution-over-time trends are omitted because the current report data has no dedicated resolution timestamp.", "বর্তমান প্রতিবেদনের তথ্যে নির্দিষ্ট সমাধানের সময় নেই, তাই সমাধানের তারিখ ও সময়ভিত্তিক সমাধান প্রবণতা দেখানো হচ্ছে না।");

    const impact = $("citizenAnalyticsImpactCopy");
    if (impact) impact.textContent = reports.length
        ? getCurrentText(`You have helped make ${reports.length} community issue${reports.length === 1 ? "" : "s"} visible. ${resolved ? `${resolved} ${resolved === 1 ? "report has" : "reports have"} reached a resolved status.` : "Your reports help responsible teams understand local needs."}`, `আপনি কমিউনিটির ${reports.length}টি সমস্যা সামনে এনেছেন। ${resolved ? `${resolved}টি প্রতিবেদন সমাধান হয়েছে।` : "আপনার প্রতিবেদন সংশ্লিষ্ট দলকে এলাকার প্রয়োজন বুঝতে সাহায্য করে।"}`)
        : getCurrentText("When you submit a report, you will be able to follow your contribution here.", "আপনি প্রতিবেদন জমা দিলে এখানে আপনার অবদান দেখতে পারবেন।");
    const milestones = $("citizenAnalyticsMilestones");
    if (milestones) {
        const achieved = [];
        if (reports.length >= 1) achieved.push(getCurrentText("First report submitted", "প্রথম প্রতিবেদন জমা"));
        if (reports.length >= 5) achieved.push(getCurrentText("5 reports submitted", "৫টি প্রতিবেদন জমা"));
        if (resolved >= 1) achieved.push(getCurrentText("First issue resolved", "প্রথম সমস্যা সমাধান"));
        milestones.innerHTML = achieved.map(item => `<span>✓ ${escapeHTML(item)}</span>`).join("");
    }
    const recent = $("citizenAnalyticsRecent");
    if (recent) recent.innerHTML = reports.length ? reports.slice(0, 8).map(report => `<tr><td><button type="button" class="citizen-analytics-report-link" data-open-personal-report="${Number(report.report_id) || 0}">${escapeHTML(report.id)}</button><strong>${escapeHTML(report.title)}</strong></td><td>${escapeHTML(report.category)}</td><td>${escapeHTML(citizenAnalyticsDateLabel(report.created_at, { dateStyle: "medium" }))}</td><td><span class="status-pill ${getStatusClass(report.status)}">${escapeHTML(getTranslatedStatus(report.status))}</span></td></tr>`).join("") : `<tr><td colspan="4" class="citizen-analytics-empty">${escapeHTML(getCurrentText("No report activity to show yet.", "দেখানোর মতো প্রতিবেদন কার্যক্রম নেই।"))}</td></tr>`;
}

$("citizenAnalyticsPeriod")?.addEventListener("change", renderCitizenAnalytics);
$("citizenAnalyticsRecent")?.addEventListener("click", event => {
    const button = event.target.closest("[data-open-personal-report]");
    if (!button) return;
    navigate("my-reports");
    const report = document.querySelector(`.full-report[data-report-id="${Number(button.dataset.openPersonalReport)}"]`);
    report?.scrollIntoView({ behavior: "smooth", block: "center" });
    report?.classList.add("analytics-report-focus");
    window.setTimeout(() => report?.classList.remove("analytics-report-focus"), 1800);
});


/* =========================================================
   7. REPORT IMAGE DISPLAY HELPERS
========================================================= */

function getSafeReportImageUrl(image) {
    const rawPath = image && (image.image_url || image.image_path);

    if (!rawPath || typeof rawPath !== "string") return "";

    // The current backend saves report images under /uploads/reports/.
    // Do not render protocol-relative or parent-directory paths.
    if (rawPath.startsWith("//") || rawPath.includes("..")) return "";

    if (rawPath.startsWith("/")) return rawPath;

    if (rawPath.startsWith("https://") || rawPath.startsWith("http://")) {
        try {
            const parsed = new URL(rawPath, window.location.origin);
            if (parsed.origin === window.location.origin) return parsed.pathname + parsed.search;
            // Cloudinary's standard delivery URL is
            // res.cloudinary.com/<cloud-name>/image/upload/...
            const cloudinaryPath = parsed.pathname.split("/").filter(Boolean);
            if (
                parsed.protocol === "https:" &&
                parsed.hostname === "res.cloudinary.com" &&
                cloudinaryPath.length >= 4 &&
                /^[A-Za-z0-9_-]+$/.test(cloudinaryPath[0]) &&
                cloudinaryPath[1] === "image" &&
                cloudinaryPath[2] === "upload"
            ) return parsed.href;
            return "";
        } catch (error) {
            return "";
        }
    }
    if (rawPath.startsWith("uploads/")) {
        return `/${rawPath}`;
    }

    return "";
}

function renderReportImages(images) {
    if (!Array.isArray(images) || images.length === 0) return "";

    const imageItems = images.map((image, index) => {
        const imageUrl = getSafeReportImageUrl(image);
        if (!imageUrl) return "";

        const filename = image.original_filename || `Report image ${index + 1}`;

        return `
            <a class="citizen-report-image-link"
               href="${escapeHTML(imageUrl)}"
               target="_blank"
               rel="noopener noreferrer"
               aria-label="${escapeHTML(filename)}">
                <img class="citizen-report-image"
                     src="${escapeHTML(imageUrl)}"
                     alt="${escapeHTML(filename)}"
                     loading="lazy">
            </a>
        `;
    }).join("");

    return imageItems ? `<div class="citizen-report-images">${imageItems}</div>` : "";
}


/* =========================================================
   8. RENDER RECENT REPORTS
========================================================= */

function renderRecentReports() {
    const container = $("recentReportList");
    if (!container) return;

    const recentReports = citizenReports.slice(0, 3);

    if (recentReports.length === 0) {
        container.innerHTML = `
            <div class="empty-list">
                ${getCurrentText(
                    "You haven't submitted any reports yet.",
                    "আপনি এখনও কোনো অভিযোগ জমা দেননি।"
                )}
            </div>
        `;
        return;
    }

    container.innerHTML = recentReports.map(report => `
        <article class="mini-report">
            <div class="issue-icon">⌖</div>

            <div class="mini-report-info">
                <strong>${escapeHTML(report.title)}</strong>
                <small>${escapeHTML(report.id)} · ${escapeHTML(report.date)}</small>
                ${report.resolution_note ? `<div class="citizen-resolution-note"><strong>${escapeHTML(getCurrentText("Institution resolution", "প্রতিষ্ঠানের সমাধান"))}${report.resolution_institution_name ? ` · ${escapeHTML(report.resolution_institution_name)}` : ""}</strong><p>${escapeHTML(report.resolution_note)}</p></div>` : ""}
                ${renderReportImages(report.images)}
            </div>

            <span class="status-pill ${getStatusClass(report.status)}">
                ${escapeHTML(getTranslatedStatus(report.status))}
            </span>
        </article>
    `).join("");
}


/* =========================================================
   9. RENDER ALL CITIZEN REPORTS
========================================================= */

function renderAllReports() {
    const container = $("allReportsList");
    if (!container) return;

    const searchElement = $("reportSearch");
    const filterElement = $("reportStatusFilter");

    const searchText = searchElement
        ? searchElement.value.trim().toLowerCase()
        : "";

    const selectedStatus = filterElement
        ? filterElement.value
        : "all";

    const filteredReports = citizenReports.filter(report => {
        const searchableText = [
            report.title,
            report.id,
            report.category,
            report.location,
            report.description
        ].join(" ").toLowerCase();

        const matchesSearch = searchableText.includes(searchText);
        const reportStatus = getFriendlyStatus(report.status).toLowerCase();
        const matchesStatus = selectedStatus === "all" || (
            selectedStatus.toLowerCase() === "in progress"
                ? ["in progress", "forwarded", "reopened"].includes(reportStatus)
                : selectedStatus.toLowerCase() === "resolved"
                    ? ["resolved", "closed"].includes(reportStatus)
                    : reportStatus === selectedStatus.toLowerCase()
        );

        return matchesSearch && matchesStatus;
    });

    if (filteredReports.length === 0) {
        container.innerHTML = `
            <div class="empty-list">
                ${getCurrentText("No reports found.", "কোনো অভিযোগ পাওয়া যায়নি।")}
            </div>
        `;
        return;
    }

    container.innerHTML = filteredReports.map(report => `
        <article class="full-report" data-report-id="${Number(report.report_id) || 0}">
            <div class="issue-icon">⌖</div>

            <div class="full-report-main">
                <strong>${escapeHTML(report.title)}</strong>
                <p>${escapeHTML(report.category)} · ${escapeHTML(report.location)}</p>
                <p>${escapeHTML(report.id)} · ${escapeHTML(report.date)}</p>
                ${report.time ? `<p class="citizen-report-time">${escapeHTML(report.time)}</p>` : ""}
                ${report.description
                    ? `<p class="citizen-report-description">${escapeHTML(report.description)}</p>`
                    : ""}
                ${report.resolution_note ? `<div class="citizen-resolution-note"><strong>${escapeHTML(getCurrentText("Institution resolution", "প্রতিষ্ঠানের সমাধান"))}${report.resolution_institution_name ? ` · ${escapeHTML(report.resolution_institution_name)}` : ""}</strong><p>${escapeHTML(report.resolution_note)}</p></div>` : ""}
                ${renderReportImages(report.images)}
            </div>

            <div class="full-report-meta">
                <span class="status-pill ${getStatusClass(report.status)}">
                    ${escapeHTML(getTranslatedStatus(report.status))}
                </span>
                <div class="citizen-report-actions">
                    <button type="button" class="report-history-button" data-report-history="${Number(report.report_id)}" data-en="View history" data-bn="ইতিহাস দেখুন">View history</button>
                </div>
            </div>
        </article>
    `).join("");
}


/* =========================================================
   10. LOAD REPORTS FROM MYSQL
========================================================= */

async function loadCitizenReports() {
    try {
        const data = await apiRequest(`${API_URL}/reports`);
        const reports = data.reports || data.data || [];

        citizenReports = Array.isArray(reports)
            ? reports.map(normalizeReport)
            : [];

        renderRecentReports();
        renderAllReports();
        renderCitizenAnalytics();

        // Keep the dashboard consistent if the separate stats request fails.
        if (!Number.isFinite(citizenStats.total_reports)) {
            calculateStatisticsFromReports();
        }

    } catch (error) {
        console.error("Unable to load citizen reports:", error);

        if (error.status !== 401) {
            showToast(getCurrentText(
                "Unable to load your reports. Please refresh the page.",
                "আপনার অভিযোগগুলো লোড করা যায়নি। পেজটি রিফ্রেশ করুন।"
            ));
        }
    }
}


function complaintHistoryDate(value) {
    const date = value instanceof Date ? value : new Date(value);
    if (!Number.isFinite(date.getTime())) return "";
    return date.toLocaleString(currentLanguage === "bn" ? "bn-BD" : "en-US", {
        day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit",
        hour12: true, timeZone: "Asia/Dhaka"
    });
}

function complaintStatusKey(value) {
    const key = String(value || "").trim().toLowerCase().replace(/[\s-]+/g, "_");
    if (["submitted", "pending"].includes(key)) return "submitted";
    if (["under_review", "review"].includes(key)) return "under_review";
    if (["forwarded", "approved"].includes(key)) return "forwarded";
    if (["in_progress", "inprogress", "reopened", "on_hold"].includes(key)) return "in_progress";
    if (["resolved", "completed", "closed"].includes(key)) return "resolved";
    return key || "submitted";
}

function renderComplaintHistory(report, events, currentStatus) {
    const content = $("reportHistoryContent");
    const stages = [
        { key: "submitted", title: getCurrentText("Complaint submitted", "অভিযোগ জমা হয়েছে"), description: getCurrentText("Your complaint was received by Civic Fix.", "আপনার অভিযোগ Civic Fix গ্রহণ করেছে।"), icon: "↗" },
        { key: "under_review", title: getCurrentText("Administrative review", "প্রশাসনিক পর্যালোচনা"), description: getCurrentText("The complaint is checked before it is sent to the responsible institution.", "দায়িত্বপ্রাপ্ত প্রতিষ্ঠানে পাঠানোর আগে অভিযোগ যাচাই করা হয়।"), icon: "⌕" },
        { key: "forwarded", title: getCurrentText("Forwarded to institution", "প্রতিষ্ঠানে পাঠানো হয়েছে"), description: getCurrentText("The complaint has been assigned to the responsible institution.", "অভিযোগটি দায়িত্বপ্রাপ্ত প্রতিষ্ঠানে বরাদ্দ করা হয়েছে।"), icon: "⇢" },
        { key: "in_progress", title: getCurrentText("Work in progress", "কাজ চলমান"), description: getCurrentText("The institution has started working on the reported issue.", "প্রতিষ্ঠানটি সমস্যার সমাধানে কাজ শুরু করেছে।"), icon: "⚒" },
        { key: "resolved", title: getCurrentText("Complaint resolved", "অভিযোগ সমাধান হয়েছে"), description: getCurrentText("The institution has marked the reported issue as resolved.", "প্রতিষ্ঠানটি সমস্যাটি সমাধান হয়েছে বলে চিহ্নিত করেছে।"), icon: "✓" }
    ];
    const latest = events.length ? events[events.length - 1] : null;
    const rawCurrentStatus = currentStatus || report?.status || latest?.new_status || "submitted";
    const rawStatusKey = String(rawCurrentStatus).toLowerCase().replace(/[\s-]+/g, "_");
    const currentKey = complaintStatusKey(rawCurrentStatus);
    const rejected = currentKey === "rejected";
    const foundIndex = stages.findIndex(stage => stage.key === currentKey);
    const currentIndex = rejected ? 2 : Math.max(0, foundIndex);
    const progress = Math.round((currentIndex / (stages.length - 1)) * 100);
    const completedCount = currentIndex;
    const latestTime = latest ? complaintHistoryDate(latest.created_at) : "";
    const historyImagesMarkup = item => {
        let urls = [];
        try {
            urls = Array.isArray(item.comment_image_urls)
                ? item.comment_image_urls
                : JSON.parse(item.comment_image_urls || "[]");
        } catch (_error) { urls = []; }
        return urls.filter(url => typeof url === "string" && (/^https:\/\//i.test(url) || /^\/uploads\//i.test(url)))
            .map(url => '<a class="cf-history-activity-image" href="' + escapeHTML(url) + '" target="_blank" rel="noopener noreferrer"><img src="' + escapeHTML(url) + '" alt="' + escapeHTML(getCurrentText("Photo attached to this report update", "এই রিপোর্ট আপডেটের সঙ্গে সংযুক্ত ছবি")) + '" loading="lazy"></a>').join("");
    };
    const stageEvent = key => [...events].reverse().find(item => complaintStatusKey(item.new_status) === key);
    const currentStatusLabel = rejected ? getCurrentText("Rejected", "বাতিল") : getTranslatedStatus(["on_hold", "reopened", "closed"].includes(rawStatusKey) ? rawStatusKey : currentKey);
    const stageMarkup = stages.map((stage, index) => {
        const event = stageEvent(stage.key);
        const state = index < currentIndex ? "complete" : index === currentIndex && !rejected ? "current" : "upcoming";
        const eventDate = event ? complaintHistoryDate(event.created_at) : "";
        const details = event ? (event.remarks || "") : "";
        const actor = event ? (event.actor_name || "System") : "";
        const label = state === "complete" ? getCurrentText("Completed", "সম্পন্ন") :
            state === "current" ? getCurrentText("Current stage", "বর্তমান ধাপ") :
            event ? getCurrentText("Recorded", "রেকর্ড করা হয়েছে") : getCurrentText("Awaiting update", "আপডেটের অপেক্ষায়");
        let detailMarkup = "";
        if (event) {
            detailMarkup = '<details class="cf-track-detail"><summary>' + escapeHTML(getCurrentText("View update details", "আপডেটের বিস্তারিত দেখুন")) + '</summary>' +
                (eventDate ? '<time>' + escapeHTML(eventDate) + '</time>' : '') +
                (details ? '<p>' + escapeHTML(details) + '</p>' : '') +
                '<small>' + escapeHTML(getCurrentText("Updated by", "আপডেট করেছেন")) + ' ' + escapeHTML(actor) + (event.actor_role ? ' · ' + escapeHTML(event.actor_role) : '') + '</small></details>';
        } else {
            detailMarkup = '<small class="cf-track-not-recorded">' + escapeHTML(getCurrentText("No separate event has been recorded for this stage.", "এই ধাপের আলাদা কোনো কার্যক্রম রেকর্ড করা হয়নি।")) + '</small>';
        }
        return '<li class="cf-track-step ' + state + '"><span class="cf-track-marker" aria-hidden="true">' + (state === "complete" ? "✓" : stage.icon) + '</span><div class="cf-track-step-body"><div class="cf-track-step-heading"><h3>' + escapeHTML(stage.title) + '</h3><span class="cf-track-state">' + escapeHTML(label) + '</span></div><p>' + escapeHTML(stage.description) + '</p>' + detailMarkup + '</div></li>';
    }).join("");
    const activityMarkup = [...events].reverse().map((item, index) => {
        const when = complaintHistoryDate(item.created_at);
        const statusText = item.new_status ? getTranslatedStatus(item.new_status) : "";
        return '<article class="cf-history-activity ' + (index === 0 ? "latest" : "") + '"><span class="cf-history-activity-icon" aria-hidden="true">' + (index === 0 ? "●" : "•") + '</span><div class="cf-history-activity-main"><div class="cf-history-activity-heading"><h4>' + escapeHTML(item.action_label || statusText || getCurrentText("Complaint update", "অভিযোগের আপডেট")) + '</h4>' + (statusText ? '<span class="cf-history-status">' + escapeHTML(statusText) + '</span>' : '') + '</div>' + (item.remarks ? '<p>' + escapeHTML(item.remarks) + '</p>' : '') + (historyImagesMarkup(item) ? '<div class="cf-history-activity-images">' + historyImagesMarkup(item) + '</div>' : '') + '<footer>' + (when ? '<time>' + escapeHTML(when) + '</time>' : '') + '<span>' + escapeHTML(item.actor_name || "System") + (item.actor_role ? ' · ' + escapeHTML(item.actor_role) : '') + '</span></footer></div></article>';
    }).join("");
    const reportId = report?.id || ("CF-" + (report?.report_id || ""));
    const title = report?.title || getCurrentText("Complaint details", "অভিযোগের বিবরণ");
    content.innerHTML =
        '<section class="cf-track-summary"><div class="cf-track-summary-top"><div><span class="cf-track-eyebrow">' + escapeHTML(getCurrentText("COMPLAINT PROGRESS", "অভিযোগের অগ্রগতি")) + '</span><h3>' + escapeHTML(title) + '</h3><p>' + escapeHTML(reportId) + (report?.category ? ' · ' + escapeHTML(report.category) : '') + '</p></div><span class="cf-track-status-badge ' + (rejected ? "rejected" : "") + '">' + escapeHTML(currentStatusLabel) + '</span></div>' +
        '<div class="cf-track-progress-meta"><strong>' + progress + '%</strong><span>' + completedCount + ' ' + escapeHTML(getCurrentText("of", "এর মধ্যে")) + ' 4 ' + escapeHTML(getCurrentText("stages completed", "টি ধাপ সম্পন্ন")) + '</span></div><div class="cf-track-progress" role="progressbar" aria-label="' + escapeHTML(getCurrentText("Complaint progress", "অভিযোগের অগ্রগতি")) + '" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + progress + '"><span data-progress="' + progress + '" style="--cf-progress:0%"></span></div><div class="cf-track-latest">' + (latestTime ? escapeHTML(getCurrentText("Latest recorded activity", "সর্বশেষ কার্যক্রম")) + ': <strong>' + escapeHTML(latestTime) + '</strong>' : escapeHTML(getCurrentText("No activity has been recorded yet.", "এখনো কোনো কার্যক্রম রেকর্ড করা হয়নি।"))) + '</div></section>' +
        (rejected ? '<div class="cf-track-rejection"><strong>' + escapeHTML(getCurrentText("This complaint was rejected", "এই অভিযোগটি বাতিল করা হয়েছে")) + '</strong>' + (latest?.remarks ? '<p>' + escapeHTML(latest.remarks) + '</p>' : '') + '</div>' : '') +
        (report?.resolution_note ? '<section class="cf-track-resolution"><span class="cf-track-eyebrow">' + escapeHTML(getCurrentText("RESOLUTION DETAILS", "সমাধানের বিবরণ")) + '</span><h3>' + escapeHTML(getCurrentText("Institution update", "প্রতিষ্ঠানের আপডেট")) + '</h3>' + (report.resolution_institution_name ? '<strong>' + escapeHTML(report.resolution_institution_name) + '</strong>' : '') + '<p>' + escapeHTML(report.resolution_note) + '</p></section>' : '') +
        '<div class="cf-track-layout"><section class="cf-track-journey"><div class="cf-track-section-heading"><div><span>' + escapeHTML(getCurrentText("THE JOURNEY", "অভিযোগের যাত্রা")) + '</span><h3>' + escapeHTML(getCurrentText("From submission to resolution", "জমা থেকে সমাধান")) + '</h3></div><small>' + escapeHTML(getCurrentText("All workflow stages", "সব প্রক্রিয়ার ধাপ")) + '</small></div><ol class="cf-track-steps">' + stageMarkup +
        (rejected ? '<li class="cf-track-step rejected current"><span class="cf-track-marker" aria-hidden="true">!</span><div class="cf-track-step-body"><div class="cf-track-step-heading"><h3>' + escapeHTML(getCurrentText("Complaint rejected", "অভিযোগ বাতিল")) + '</h3><span class="cf-track-state">' + escapeHTML(getCurrentText("Final status", "চূড়ান্ত অবস্থা")) + '</span></div><p>' + escapeHTML(getCurrentText("The administrator has rejected this complaint.", "প্রশাসক এই অভিযোগটি বাতিল করেছেন।")) + '</p></div></li>' : '') +
        '</ol></section><aside class="cf-track-sidecard"><span class="cf-track-side-icon">⌖</span><span class="cf-track-eyebrow">' + escapeHTML(getCurrentText("COMPLAINT INFORMATION", "অভিযোগের তথ্য")) + '</span><h3>' + escapeHTML(title) + '</h3><dl><div><dt>' + escapeHTML(getCurrentText("Complaint ID", "অভিযোগ আইডি")) + '</dt><dd>' + escapeHTML(reportId) + '</dd></div><div><dt>' + escapeHTML(getCurrentText("Category", "বিভাগ")) + '</dt><dd>' + escapeHTML(report?.category || "—") + '</dd></div><div><dt>' + escapeHTML(getCurrentText("Location", "অবস্থান")) + '</dt><dd>' + escapeHTML(report?.location || "—") + '</dd></div>' + (report?.handling_institution ? '<div><dt>' + escapeHTML(getCurrentText("Responsible institution", "দায়িত্বপ্রাপ্ত প্রতিষ্ঠান")) + '</dt><dd>' + escapeHTML(report.handling_institution) + '</dd></div>' : '') + '<div><dt>' + escapeHTML(getCurrentText("Current status", "বর্তমান অবস্থা")) + '</dt><dd>' + escapeHTML(currentStatusLabel) + '</dd></div></dl></aside></div>' +
        '<section class="cf-track-history"><div class="cf-track-section-heading"><div><span>' + escapeHTML(getCurrentText("VERIFIED RECORD", "যাচাইকৃত রেকর্ড")) + '</span><h3>' + escapeHTML(getCurrentText("Detailed activity history", "বিস্তারিত কার্যক্রমের ইতিহাস")) + '</h3></div><small>' + events.length + ' ' + escapeHTML(getCurrentText("recorded updates", "টি রেকর্ডকৃত আপডেট")) + '</small></div>' + (activityMarkup || '<div class="report-history-empty">' + escapeHTML(getCurrentText("No historical activity is available yet. New updates will appear here as they happen.", "এখনো কোনো কার্যক্রমের ইতিহাস নেই। নতুন আপডেট এখানে দেখা যাবে।")) + '</div>') + '</section>';
    const progressFill = content.querySelector(".cf-track-progress > span");
    if (progressFill) {
        window.requestAnimationFrame(() => {
            progressFill.style.setProperty("--cf-progress", progressFill.dataset.progress + "%");
        });
    }
}

let reportHistoryRequestId = 0;
let reportHistoryFocusReturn = null;
let reportHistoryPreviousBodyOverflow = "";
let reportHistoryCloseTimer = null;

async function openReportHistory(reportId) {
    const modal = $("reportHistoryModal"), content = $("reportHistoryContent");
    const numericReportId = Number(reportId);
    if (!modal || !content || !Number.isSafeInteger(numericReportId) || numericReportId < 1) return;

    if (reportHistoryCloseTimer) window.clearTimeout(reportHistoryCloseTimer);
    if (openReportHistory.controller) openReportHistory.controller.abort();
    const controller = new AbortController();
    openReportHistory.controller = controller;
    const requestId = ++reportHistoryRequestId;
    const report = citizenReports.find(item => Number(item.report_id) === numericReportId);

    if (modal.hidden) {
        reportHistoryFocusReturn = document.activeElement;
        reportHistoryPreviousBodyOverflow = document.body.style.overflow;
    }
    document.body.style.overflow = "hidden";
    modal.hidden = false;
    modal.classList.remove("is-closing");
    modal.setAttribute("aria-hidden", "false");
    content.innerHTML = '<div class="cf-track-skeleton" role="status" aria-label="' +
        escapeHTML(getCurrentText("Loading complaint activity", "অভিযোগের কার্যক্রম লোড হচ্ছে")) +
        '"><span></span><span></span><span></span></div>';
    $("reportHistorySubtitle").textContent = report
        ? report.title + " · " + report.id
        : "Report #" + numericReportId;
    window.requestAnimationFrame(() => {
        if (!modal.hidden && requestId === reportHistoryRequestId) modal.classList.add("show");
    });
    $("closeReportHistory")?.focus();

    try {
        const response = await fetch("/api/reports/" + numericReportId + "/history", {
            credentials: "same-origin",
            cache: "no-store",
            headers: { Accept: "application/json" },
            signal: controller.signal
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok || !data.success) throw new Error(data.message || "Unable to load report history.");
        if (requestId !== reportHistoryRequestId || modal.hidden) return;
        const events = Array.isArray(data.history) ? data.history : [];
        renderComplaintHistory(report, events, data.current_status);
    } catch (error) {
        if (error.name === "AbortError" || requestId !== reportHistoryRequestId || modal.hidden) return;
        content.innerHTML = '<div class="report-history-empty error" role="alert">' +
            escapeHTML(error.message || "Unable to load report history.") + '</div>';
    }
}

function closeReportHistory() {
    const modal = $("reportHistoryModal");
    if (!modal || modal.hidden || modal.classList.contains("is-closing")) return;
    ++reportHistoryRequestId;
    if (openReportHistory.controller) openReportHistory.controller.abort();
    modal.classList.remove("show");
    modal.classList.add("is-closing");
    modal.setAttribute("aria-hidden", "true");
    document.body.style.overflow = reportHistoryPreviousBodyOverflow;
    reportHistoryCloseTimer = window.setTimeout(() => {
        modal.hidden = true;
        modal.classList.remove("is-closing");
        reportHistoryCloseTimer = null;
        const focusTarget = reportHistoryFocusReturn;
        reportHistoryFocusReturn = null;
        if (focusTarget instanceof HTMLElement && focusTarget.isConnected) focusTarget.focus();
    }, 190);
}

$("allReportsList")?.addEventListener("click", event => {
    const history = event.target.closest("[data-report-history]");
    if (history) { openReportHistory(history.dataset.reportHistory); return; }
});
$("closeReportHistory")?.addEventListener("click", closeReportHistory);
$("reportHistoryModal")?.addEventListener("click", event => {
    if (event.target.id === "reportHistoryModal") closeReportHistory();
});
document.addEventListener("keydown", event => {
    const modal = $("reportHistoryModal");
    if (!modal || modal.hidden) return;
    if (event.key === "Escape") {
        event.preventDefault();
        closeReportHistory();
        return;
    }
    if (event.key !== "Tab") return;
    const focusable = [...modal.querySelectorAll('button:not([disabled]), a[href], input:not([disabled]), [tabindex]:not([tabindex="-1"])')]
        .filter(element => element.getClientRects().length > 0);
    if (!focusable.length) { event.preventDefault(); return; }
    const first = focusable[0], last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
    }
});

document.querySelectorAll("[data-citizen-report-filter]").forEach(card => {
    const openFilteredReports = () => {
        const statusFilter = $("reportStatusFilter");
        const searchInput = $("reportSearch");
        if (statusFilter) statusFilter.value = card.dataset.citizenReportFilter || "all";
        if (searchInput) searchInput.value = "";
        navigate("my-reports");
        renderAllReports();
    };
    card.addEventListener("click", openFilteredReports);
    card.addEventListener("keydown", event => {
        if (event.key === "Enter" || event.key === " ") { event.preventDefault(); openFilteredReports(); }
    });
});


/* =========================================================
   11. REFRESH DASHBOARD DATA
========================================================= */

async function refreshCitizenDashboard() {
    await loadCitizenProfile();

    // Request private report data only after the profile confirms a session.
    if (isCitizenAuthenticated) {
        await Promise.allSettled([
            loadCitizenReports(),
            loadCitizenStats()
        ]);
    }

    updateProfileInterface();
    renderRecentReports();
    renderAllReports();
    updateStatisticsOnScreen();
}


/* =========================================================
   12. NAVIGATION BETWEEN DASHBOARD SECTIONS
========================================================= */

function navigate(sectionName) {
    const targetSection = $("section-" + sectionName);
    if (!targetSection || !targetSection.classList.contains("page-section")) return;

    // Keep inactive sections out of the accessibility tree and the page flow.
    // This also keeps navigation correct if CSS fails to load.
    document.querySelectorAll(".page-section").forEach(section => {
        const isCurrent = section === targetSection;
        section.classList.toggle("active", isCurrent);
        section.hidden = !isCurrent;
    });

    document.querySelectorAll(".nav-item").forEach(item => {
        const isCurrent = item.dataset.section === sectionName;
        item.classList.toggle("active", isCurrent);
        if (isCurrent) item.setAttribute("aria-current", "page");
        else item.removeAttribute("aria-current");
    });

    const selectedNavItem = [...document.querySelectorAll(".nav-item")]
        .find(item => item.dataset.section === sectionName);

    const selectedNavText = selectedNavItem
        ? selectedNavItem.querySelector("span[data-en], span[data-bn]")
        : null;

    const breadcrumb = $("breadcrumbCurrent");

    if (breadcrumb) {
        const fallbackLabels = {
            newsfeed: ["Newsfeed", "নিউজফিড"],
            overview: ["Overview", "ওভারভিউ"],
            "new-report": ["Submit a complaint", "অভিযোগ জমা দিন"],
            "my-reports": ["My reports", "আমার অভিযোগ"],
            "my-analytics": ["My Analytics", "আমার বিশ্লেষণ"],
            notifications: ["Notifications", "নোটিফিকেশন"],
            leaderboard: ["Leaderboard", "লিডারবোর্ড"],
            inbox: ["Inbox", "ইনবক্স"]
        };

        breadcrumb.textContent = selectedNavText
            ? selectedNavText.textContent.trim()
            : getCurrentText(
                (fallbackLabels[sectionName] || ["Citizen Portal", "নাগরিক পোর্টাল"])[0],
                (fallbackLabels[sectionName] || ["Citizen Portal", "নাগরিক পোর্টাল"])[1]
            );
    }

    if ($("sidebar")) {
        $("sidebar").classList.remove("open");
    }

    // Stop the inbox refresh loop as soon as the citizen leaves the inbox.
    if (sectionName !== "inbox" && inboxRefreshTimer) {
        clearInterval(inboxRefreshTimer);
        inboxRefreshTimer = null;
    }

    window.scrollTo({ top: 0, behavior: "smooth" });

    if (sectionName === "my-reports") {
        renderAllReports();
    }
    if (sectionName === "my-analytics") renderCitizenAnalytics();
    if (sectionName === "leaderboard") {
        loadCitizenLeaderboard();
    }
    if (sectionName === "newsfeed") loadNewsfeed();
    if (sectionName === "inbox") loadInboxConversations();
    if (sectionName === "notifications") loadCitizenNotifications();
}

async function loadCitizenNotifications() {
    const target = $("notificationList");
    if (!target || !isCitizenAuthenticated || citizenNotificationLoadActive) return;
    citizenNotificationLoadActive = true;
    if (!hasLoadedCitizenNotifications) target.innerHTML = `<div class="notification-empty" data-notification-state="loading"><h3>${escapeHTML(getCurrentText("Loading notifications…", "নোটিফিকেশন লোড হচ্ছে…"))}</h3></div>`;
    try {
        const data = await apiRequest("/api/notifications");
        hasLoadedCitizenNotifications = true;
        const notifications = data.notifications || [];
        const unread = Number.isFinite(Number(data.unreadCount))
            ? Number(data.unreadCount)
            : notifications.filter(item => !item.is_read).length;
        setCitizenUnreadNotificationCount(unread);
        const markAllButton = $("markAllNotificationsRead");
        if (markAllButton) markAllButton.hidden = unread === 0;
        if (!notifications.length) {
            target.innerHTML = `<div class="notification-empty" data-notification-state="empty"><span>♧</span><h3>${escapeHTML(getCurrentText("You're all caught up", "আপনি সব আপডেট দেখে ফেলেছেন"))}</h3><p>${escapeHTML(getCurrentText("New updates will appear here.", "নতুন আপডেট এখানে দেখা যাবে।"))}</p></div>`;
            return;
        }
        target.classList.add("citizen-announcement-list");
        target.innerHTML = notifications.map(item => {
            const originalTitle = item.title || "Civic Fix update";
            const senderType = String(item.sender_type || (item.sender_name ? "admin" : "system")).toLowerCase();
            const senderName = item.sender_name || getCurrentText("Civic Fix System", "সিভিক ফিক্স সিস্টেম");
            const imageUrl = ["admin", "authority", "system"].includes(senderType) ? "" : (senderType === "institution" ? item.sender_institution_logo : item.sender_profile_image);
            const initials = senderType === "authority" ? "AU" : ["admin", "system"].includes(senderType) ? "CF" : String(senderName).trim().split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]).join("").toUpperCase();
            const avatar = imageUrl
                ? `<img src="${escapeHTML(imageUrl)}" alt="" loading="lazy" data-avatar-fallback="${escapeHTML(initials || "CF")}">`
                : escapeHTML(initials || "CF");
            const senderLabel = senderType === "institution" ? getCurrentText("Official institution", "সরকারি প্রতিষ্ঠান")
                : senderType === "admin" ? getCurrentText("Administrator", "প্রশাসক")
                : senderType === "system" ? getCurrentText("Civic Fix System", "সিভিক ফিক্স সিস্টেম") : "";
            return `<article class="citizen-announcement ${item.is_read ? "read" : "unread"} citizen-announcement--${escapeHTML(senderType)}">
                <span class="citizen-notification-avatar" aria-hidden="true">${avatar}</span>
                <div class="citizen-notification-copy">
                    <header class="citizen-notification-sender"><strong>${escapeHTML(senderName)}</strong>${senderLabel ? `<span>${escapeHTML(senderLabel)}</span>` : ""}</header>
                    <strong class="citizen-notification-title" data-original-title="${escapeHTML(originalTitle)}">${escapeHTML(translateCitizenNotificationTitle(originalTitle))}</strong>
                    <p>${escapeHTML(item.message || "")}</p>
                    <time class="citizen-notification-timestamp" data-created-at="${escapeHTML(item.created_at || "")}">${escapeHTML(formatNotificationDateTime(item.created_at))}</time>
                </div>
                ${item.is_read ? `<span class="citizen-notification-read-label">${escapeHTML(getCurrentText("Read", "পঠিত"))}</span>` : `<button type="button" class="small-button" data-read-announcement="${Number(item.announcement_id)}">${escapeHTML(getCurrentText("Mark read", "পড়া হিসেবে চিহ্নিত করুন"))}</button>`}
            </article>`;
        }).join("");
        bindSenderAvatarFallbacks(target);
    } catch (error) {
        if (!hasLoadedCitizenNotifications) target.innerHTML = `<div class="notification-empty" data-notification-state="error"><p>${escapeHTML(getCurrentText("Unable to load notifications. Please try again.", "নোটিফিকেশন লোড করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।"))}</p></div>`;
    } finally {
        citizenNotificationLoadActive = false;
    }
}

function translateCitizenNotificationTitle(title) {
    if (currentLanguage !== "bn") return title;
    const translations = {
        "Your report is in progress": "আপনার অভিযোগের কাজ চলছে",
        "Institution work schedule": "প্রতিষ্ঠানের কাজের সময়সূচি",
        "Your report was approved": "আপনার অভিযোগ অনুমোদিত হয়েছে",
        "Your report status changed": "আপনার অভিযোগের অবস্থা পরিবর্তিত হয়েছে",
        "Your report was resolved": "আপনার অভিযোগ সমাধান করা হয়েছে",
        "Update on your report": "আপনার অভিযোগের আপডেট",
        "Evidence requested": "প্রমাণ চাওয়া হয়েছে",
        "Civic Fix update": "সিভিক ফিক্স আপডেট"
    };
    return translations[String(title || "").trim()] || title;
}

function markCitizenNotificationCardRead(article) {
    if (!article) return;
    article.classList.remove("unread");
    article.classList.add("read");
    const button = article.querySelector("[data-read-announcement]");
    if (!button) return;
    const readLabel = document.createElement("span");
    readLabel.className = "citizen-notification-read-label";
    readLabel.textContent = getCurrentText("Read", "পঠিত");
    button.replaceWith(readLabel);
}

function restoreCitizenNotificationCardUnread(article, announcementId) {
    if (!article) return;
    article.classList.remove("read");
    article.classList.add("unread");
    if (article.querySelector("[data-read-announcement]")) return;
    const readLabel = article.querySelector(".citizen-notification-read-label");
    if (!readLabel) return;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "small-button";
    button.dataset.readAnnouncement = String(announcementId);
    button.textContent = getCurrentText("Mark read", "পড়া হিসেবে চিহ্নিত করুন");
    readLabel.replaceWith(button);
}

function updateCitizenNotificationLanguage() {
    const target = $("notificationList");
    if (!target) return;
    target.querySelectorAll(".citizen-notification-title[data-original-title]").forEach(title => {
        title.textContent = translateCitizenNotificationTitle(title.dataset.originalTitle);
    });
    const state = target.querySelector("[data-notification-state]")?.dataset.notificationState;
    if (state === "loading") {
        const heading = target.querySelector("h3");
        if (heading) heading.textContent = getCurrentText("Loading notifications…", "নোটিফিকেশন লোড হচ্ছে…");
    } else if (state === "empty") {
        const heading = target.querySelector("h3");
        const description = target.querySelector("p");
        if (heading) heading.textContent = getCurrentText("You're all caught up", "আপনি সব আপডেট দেখে ফেলেছেন");
        if (description) description.textContent = getCurrentText("New updates will appear here.", "নতুন আপডেট এখানে দেখা যাবে।");
    } else if (state === "error") {
        const message = target.querySelector("p");
        if (message) message.textContent = getCurrentText("Unable to load notifications. Please try again.", "নোটিফিকেশন লোড করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।");
    }
    target.querySelectorAll(".citizen-notification-timestamp[data-created-at]").forEach(time => {
        time.textContent = formatNotificationDateTime(time.dataset.createdAt);
    });
    target.querySelectorAll("[data-read-announcement]").forEach(button => {
        button.textContent = getCurrentText("Mark read", "পড়া হিসেবে চিহ্নিত করুন");
    });
    target.querySelectorAll(".citizen-notification-read-label").forEach(label => {
        label.textContent = getCurrentText("Read", "পঠিত");
    });
    if (previousUnreadNotificationCount !== null) setCitizenUnreadNotificationCount(previousUnreadNotificationCount);
}

function setCitizenUnreadNotificationCount(value) {
    const count = Math.max(0, Number.parseInt(value, 10) || 0);
    const increased = previousUnreadNotificationCount !== null && count > previousUnreadNotificationCount;
    const badges = [$("topNotificationBadge"), $("sidebarNotificationBadge")].filter(Boolean);
    badges.forEach(badge => {
    const numberLocale = currentLanguage === "bn" ? "bn-BD" : "en";
    badge.textContent = count > 99
        ? `${new Intl.NumberFormat(numberLocale).format(99)}+`
        : new Intl.NumberFormat(numberLocale).format(count);
        badge.hidden = count === 0;
        badge.setAttribute("aria-hidden", count === 0 ? "true" : "false");
        const formattedCount = new Intl.NumberFormat(numberLocale).format(count);
        badge.title = count ? (currentLanguage === "bn" ? `${formattedCount}টি অপঠিত নোটিফিকেশন` : `${formattedCount} unread notification${count === 1 ? "" : "s"}`) : "";
        if (increased && count > 0) {
            badge.classList.remove("notification-pop");
            void badge.offsetWidth;
            badge.classList.add("notification-pop");
        }
    });
    const topButton = document.querySelector(".top-notification");
    if (topButton) topButton.setAttribute("aria-label", currentLanguage === "bn"
        ? (count ? `নোটিফিকেশন, ${new Intl.NumberFormat("bn-BD").format(count)}টি অপঠিত` : "নোটিফিকেশন")
        : (count ? `Notifications, ${count} unread` : "Notifications"));
    const markAllButton = $("markAllNotificationsRead");
    if (markAllButton) markAllButton.hidden = count === 0;
    previousUnreadNotificationCount = count;
}

async function refreshCitizenUnreadNotificationCount() {
    if (!isCitizenAuthenticated || notificationCountRequestActive) return;
    notificationCountRequestActive = true;
    try {
        const data = await apiRequest("/api/notifications/unread-count");
        setCitizenUnreadNotificationCount(data.unreadCount);
    } catch (error) {
        console.warn("Unable to refresh unread notification count:", error.message);
    } finally {
        notificationCountRequestActive = false;
    }
}

function startCitizenNotificationPolling() {
    window.clearInterval(notificationPollTimer);
    if (!isCitizenAuthenticated) return;
    loadCitizenNotifications();
    notificationPollTimer = window.setInterval(() => {
        if (document.visibilityState === "visible") refreshCitizenUnreadNotificationCount();
    }, 30000);
}

document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") refreshCitizenUnreadNotificationCount();
});

$("markAllNotificationsRead")?.addEventListener("click", async event => {
    const button = event.currentTarget;
    if (button.disabled) return;
    const unreadCards = [...$("notificationList").querySelectorAll(".citizen-announcement.unread")]
        .map(article => ({
            article,
            announcementId: Number(article.querySelector("[data-read-announcement]")?.dataset.readAnnouncement)
        }))
        .filter(item => Number.isSafeInteger(item.announcementId) && item.announcementId > 0);
    const oldCount = previousUnreadNotificationCount || unreadCards.length;
    button.disabled = true;
    unreadCards.forEach(({ article }) => markCitizenNotificationCardRead(article));
    setCitizenUnreadNotificationCount(0);
    try {
        await apiRequest("/api/notifications/read-all", { method: "POST", body: "{}" });
    } catch (error) {
        showToast(getCurrentText("Unable to mark notifications as read.", "নোটিফিকেশনগুলো পড়া হিসেবে চিহ্নিত করা যায়নি।"));
        unreadCards.forEach(({ article, announcementId }) => restoreCitizenNotificationCardUnread(article, announcementId));
        setCitizenUnreadNotificationCount(oldCount);
    } finally {
        button.disabled = false;
    }
});

$("notificationList")?.addEventListener("click", async event => {
    const button = event.target.closest("[data-read-announcement]");
    if (!button) return;
    const announcementId = Number(button.dataset.readAnnouncement);
    const article = button.closest(".citizen-announcement");
    const oldCount = previousUnreadNotificationCount || 0;
    if (button.disabled || !article || !Number.isSafeInteger(announcementId) || announcementId < 1) return;
    button.disabled = true;
    markCitizenNotificationCardRead(article);
    setCitizenUnreadNotificationCount(Math.max(0, oldCount - 1));
    try {
        await apiRequest("/api/notifications/" + announcementId + "/read", { method: "POST", body: "{}" });
    } catch (error) {
        showToast(getCurrentText("Unable to update notification.", "নোটিফিকেশন আপডেট করা যায়নি।"));
        restoreCitizenNotificationCardUnread(article, announcementId);
        setCitizenUnreadNotificationCount(oldCount);
    }
});

// Buttons and links with data-section are handled in one place.
document.addEventListener("click", event => {
    const sectionButton = event.target.closest("[data-section]");

    if (!sectionButton) return;

    event.preventDefault();
    navigate(sectionButton.dataset.section);
});


/* =========================================================
   13. LANGUAGE SWITCHING (ENGLISH / BANGLA)
========================================================= */

function setLanguage(language) {
    currentLanguage = language === "bn" ? "bn" : "en";
    localStorage.setItem("civicFixLanguage", currentLanguage);
    document.documentElement.lang = currentLanguage;

    document.querySelectorAll("[data-en][data-bn]").forEach(element => {
        element.textContent = element.dataset[currentLanguage];
    });

    if ($("languageToggle")) {
        $("languageToggle").textContent = currentLanguage === "en" ? "বাংলা" : "English";
    }

    if ($("issueTitle")) {
        $("issueTitle").placeholder = getCurrentText(
            "e.g. Large pothole near the school gate",
            "যেমন: স্কুল গেটের পাশে বড় গর্ত"
        );
    }

    if ($("issueDescription")) {
        $("issueDescription").placeholder = getCurrentText(
            "Explain what happened, how long it has been happening, and how it affects people...",
            "কী ঘটেছে, কতদিন ধরে হচ্ছে এবং মানুষের কী সমস্যা হচ্ছে তা লিখুন..."
        );
    }

    if ($("issueLocation")) {
        $("issueLocation").placeholder = getCurrentText(
            "e.g. Mirpur 10, near the bus stand, Dhaka",
            "যেমন: মিরপুর ১০, বাসস্ট্যান্ডের পাশে, ঢাকা"
        );
    }

    if ($("reportSearch")) {
        $("reportSearch").placeholder = getCurrentText(
            "Search by title or tracking ID",
            "শিরোনাম বা ট্র্যাকিং আইডি দিয়ে খুঁজুন"
        );
    }

    if ($("inboxUserSearch")) $("inboxUserSearch").placeholder = getCurrentText("Search name or username…", "নাম বা ব্যবহারকারীর নাম খুঁজুন…");
    if ($("inboxConversationSearch")) $("inboxConversationSearch").placeholder = getCurrentText("Search conversations", "কথোপকথন খুঁজুন");
    if ($("inboxMessageInput")) $("inboxMessageInput").placeholder = getCurrentText("Write a message…", "বার্তা লিখুন…");

    if ($("accountDropdownLogout")) {
        $("accountDropdownLogout").textContent = getCurrentText("Log out", "লগ আউট");
    }

    updateCitizenNotificationLanguage();
    updateGreeting();
    updateUploadLanguage();
    renderRecentReports();
    renderAllReports();
    renderCitizenAnalytics();
    if (inboxConversationRows.length) renderPeople($("inboxConversationList"), inboxConversationRows, getCurrentText("No conversations yet.", "এখনও কোনো কথোপকথন নেই।"), true);
    if ($("inboxChatHeader")?.querySelector(".inbox-chat-profile")) $("inboxChatHeader").querySelector(".inbox-chat-profile").textContent = getCurrentText("View profile", "প্রোফাইল দেখুন");
    if (hasLoadedLeaderboard) renderCitizenLeaderboard();
    if (hasLoadedNewsfeed) renderNewsfeed();
}

if ($("languageToggle")) {
    $("languageToggle").addEventListener("click", () => {
        setLanguage(currentLanguage === "en" ? "bn" : "en");
    });
}

/* =========================================================
   14. DARK / LIGHT THEME
========================================================= */

function applySavedTheme() {
    const savedTheme = localStorage.getItem("civicFixTheme");
    const isDark = savedTheme ? savedTheme === "dark" : Boolean(window.matchMedia?.("(prefers-color-scheme: dark)").matches);

    document.documentElement.dataset.civicfixTheme = isDark ? "dark" : "light";
    document.body.classList.toggle("dark", isDark);

    if ($("themeToggle")) {
        $("themeToggle").textContent = isDark ? "☀" : "☾";
        $("themeToggle").setAttribute("aria-pressed", isDark ? "true" : "false");
    }
}

if ($("themeToggle")) {
    $("themeToggle").addEventListener("click", () => {
        document.body.classList.toggle("dark");
        const isDark = document.body.classList.contains("dark");

        document.documentElement.dataset.civicfixTheme = isDark ? "dark" : "light";
        $("themeToggle").textContent = isDark ? "☀" : "☾";
        $("themeToggle").setAttribute("aria-pressed", isDark ? "true" : "false");
        localStorage.setItem("civicFixTheme", isDark ? "dark" : "light");
    });
}


/* =========================================================
   15. MOBILE SIDEBAR
========================================================= */

if ($("mobileMenu")) {
    $("mobileMenu").addEventListener("click", () => {
        if ($("sidebar")) {
            $("sidebar").classList.toggle("open");
        }
    });
}


/* =========================================================
   16. DESCRIPTION CHARACTER COUNTER
========================================================= */

if ($("issueDescription")) {
    $("issueDescription").addEventListener("input", () => {
        if ($("charCount")) {
            $("charCount").textContent = `${$("issueDescription").value.length} / 2000`;
        }
    });
}


/* =========================================================
   17. CURRENT LOCATION (OPTIONAL GPS)
========================================================= */

if ($("locationButton")) {
    $("locationButton").addEventListener("click", async () => {
        if (!navigator.geolocation) {
            showToast(getCurrentText(
                "Location is not supported by this browser.",
                "এই ব্রাউজারে অবস্থান সুবিধা সমর্থিত নয়।"
            ));
            return;
        }

        const button = $("locationButton");
        const originalText = getCurrentText(
            "◎ Use my current location",
            "◎ আমার বর্তমান অবস্থান ব্যবহার করুন"
        );
        const waitHint = $("complaintLocationWaitHint");
        if (waitHint) waitHint.hidden = false;
        button.disabled = true;
        button.textContent = getCurrentText(
            "Checking GPS accuracy…",
            "GPS নির্ভুলতা যাচাই করা হচ্ছে…"
        );

        try {
            const capture = await captureBestGpsPosition();
            const position = capture.position;
            const gpsAccuracy = capture.accuracy === null
                ? null : Math.max(1, Math.round(capture.accuracy));

            citizenCurrentLocation = {
                latitude: position.coords.latitude,
                longitude: position.coords.longitude,
                accuracy: gpsAccuracy
            };

            const accuracyStatus = $("locationAccuracy");
            if (accuracyStatus) {
                accuracyStatus.textContent = capture.targetReached
                    ? getCurrentText(
                        "GPS accuracy target reached (±" + gpsAccuracy + " m). Address is matched from map data.",
                        "GPS নির্ভুলতার লক্ষ্য পূরণ হয়েছে (±" + gpsAccuracy + " মিটার)। ঠিকানাটি মানচিত্রের তথ্য থেকে পাওয়া।"
                    )
                    : getCurrentText(
                        "Best GPS reading: ±" + (gpsAccuracy === null ? "unknown" : gpsAccuracy + " m") + ". The ±50 m target was not reached; move outdoors and retry or verify the pin manually.",
                        "সেরা GPS রিডিং: ±" + (gpsAccuracy === null ? "অজানা" : gpsAccuracy + " মিটার") + "। ±৫০ মিটারের লক্ষ্য পূরণ হয়নি; বাইরে গিয়ে আবার চেষ্টা করুন অথবা মানচিত্রে অবস্থান যাচাই করুন।"
                    );
                accuracyStatus.hidden = false;
            }

            if ($("latitude")) $("latitude").value = position.coords.latitude.toFixed(7);
            if ($("longitude")) $("longitude").value = position.coords.longitude.toFixed(7);
            button.textContent = getCurrentText("Finding your address…", "আপনার ঠিকানা খোঁজা হচ্ছে…");

            try {
                const params = new URLSearchParams({
                    lat: position.coords.latitude.toFixed(7),
                    lon: position.coords.longitude.toFixed(7)
                });
                const result = await apiRequest(`${API_URL}/reverse-geocode?${params.toString()}`);
                if (result.address && $("issueLocation")) {
                    $("issueLocation").value = result.address;
                } else {
                    showToast(getCurrentText(
                        "GPS point added. Please enter the address or area manually.",
                        "GPS অবস্থান যোগ হয়েছে। ঠিকানা বা এলাকার নাম লিখুন।"
                    ));
                }
            } catch (error) {
                console.warn("Current location reverse geocoding failed:", error.message);
                const gpsFallback = getCurrentText(
                    "GPS point: " + position.coords.latitude.toFixed(7) + ", " + position.coords.longitude.toFixed(7) + " (address lookup unavailable)",
                    "GPS অবস্থান: " + position.coords.latitude.toFixed(7) + ", " + position.coords.longitude.toFixed(7) + " (ঠিকানা পাওয়া যায়নি)"
                );
                if ($("issueLocation") && !$("issueLocation").value.trim()) {
                    $("issueLocation").value = gpsFallback;
                }
                showToast(getCurrentText(
                    "Coordinates were captured, but the street address could not be matched. Please add a nearby road, building or area name.",
                    "স্থানাঙ্ক নেওয়া হয়েছে, কিন্তু রাস্তার ঠিকানা পাওয়া যায়নি। কাছের রাস্তা, ভবন বা এলাকার নাম যোগ করুন।"
                ));
            }

            if (!capture.targetReached) {
                showToast(getCurrentText(
                    "The best available GPS point was added, but it did not meet the ±50 m target. Retry outdoors or verify the location before submitting.",
                    "সেরা উপলব্ধ GPS অবস্থান যোগ হয়েছে, তবে ±৫০ মিটারের লক্ষ্য পূরণ হয়নি। জমা দেওয়ার আগে বাইরে গিয়ে আবার চেষ্টা করুন অথবা অবস্থান যাচাই করুন।"
                ));
            } else {
                showToast(getCurrentText(
                    "Location captured with an estimated accuracy of ±" + gpsAccuracy + " m.",
                    "±" + gpsAccuracy + " মিটার আনুমানিক নির্ভুলতায় অবস্থান নেওয়া হয়েছে।"
                ));
            }
        } catch (error) {
            let message = getCurrentText(
                "Could not get your location. Please try again.",
                "আপনার অবস্থান নেওয়া যায়নি। আবার চেষ্টা করুন।"
            );
            if (error && error.code === 1) {
                message = getCurrentText(
                    "Location permission was denied.",
                    "অবস্থান ব্যবহারের অনুমতি দেওয়া হয়নি।"
                );
            } else if (error && error.code === 3) {
                message = getCurrentText(
                    "GPS timed out. Move outdoors and try again.",
                    "GPS-এর সময় শেষ হয়েছে। বাইরে গিয়ে আবার চেষ্টা করুন।"
                );
            }
            showToast(message);
            button.textContent = originalText;
        } finally {
            button.disabled = false;
            button.textContent = citizenCurrentLocation
                ? getCurrentText("◎ Location added", "◎ অবস্থান যুক্ত হয়েছে")
                : originalText;
            if (waitHint) waitHint.hidden = true;
        }
    });
}


/* =========================================================
   18. INJECT OPTIONAL IMAGE UPLOAD FIELD INTO THE FORM
   citizen.html does not need to be edited.
========================================================= */

function addImageUploadStyles() {
    if ($("citizenImageUploadStyles")) return;

    const style = document.createElement("style");
    style.id = "citizenImageUploadStyles";
    style.textContent = `
        .citizen-image-upload {
            margin: 22px 0 8px;
            padding: 17px;
            border: 1px dashed var(--border-color, #d8dce5);
            border-radius: 14px;
            background: var(--surface-soft, rgba(120, 130, 150, .045));
        }
        .citizen-image-upload-title {
            display: block;
            margin-bottom: 7px;
            font-weight: 700;
            color: inherit;
        }
        .citizen-image-upload-help {
            display: block;
            margin: 0 0 13px;
            color: var(--muted, #777);
            font-size: 13px;
            line-height: 1.55;
        }
        .citizen-image-picker {
            display: flex;
            align-items: center;
            justify-content: center;
            gap: 8px;
            width: 100%;
            min-height: 54px;
            padding: 12px 16px;
            border: 1px solid var(--border-color, #d8dce5);
            border-radius: 10px;
            cursor: pointer;
            font-size: 13px;
            font-weight: 700;
            background: var(--card-bg, #fff);
            color: var(--text-color, #18352f);
            text-align: center;
            transition: background .18s ease, border-color .18s ease, color .18s ease;
        }
        .citizen-image-picker:hover { filter: brightness(.97); }
        body.dark .citizen-image-picker {
            background: #223a34;
            border-color: #42665a;
            color: #f0f7f4;
        }
        body.dark .citizen-image-picker:hover {
            background: #2b4940;
            border-color: #5a8b79;
            color: #ffffff;
        }
        .citizen-image-picker > span { color: inherit; }
        .citizen-image-picker > span:first-child { font-size: 19px; line-height: 1; }
        .citizen-image-picker input { display: none; }
        .citizen-image-count {
            display: inline-block;
            margin-left: 9px;
            color: var(--muted, #777);
            font-size: 12px;
        }
        .citizen-image-previews {
            display: flex;
            flex-wrap: wrap;
            gap: 12px;
            margin-top: 14px;
        }
        .citizen-image-preview {
            position: relative;
            width: 104px;
            height: 92px;
            overflow: hidden;
            border-radius: 10px;
            border: 1px solid var(--border-color, #ddd);
            background: #eee;
        }
        .citizen-image-preview img {
            width: 100%;
            height: 100%;
            display: block;
            object-fit: cover;
        }
        .citizen-image-remove {
            position: absolute;
            top: 5px;
            right: 5px;
            width: 25px;
            height: 25px;
            padding: 0;
            border: 0;
            border-radius: 50%;
            cursor: pointer;
            background: rgba(25, 25, 25, .82);
            color: white;
            font-size: 17px;
            line-height: 25px;
        }
        .citizen-image-filename {
            display: block;
            padding: 4px 5px;
            overflow: hidden;
            white-space: nowrap;
            text-overflow: ellipsis;
            font-size: 10px;
            background: var(--card-bg, #fff);
            color: var(--muted, #777);
        }
        .citizen-report-images {
            display: flex;
            flex-wrap: wrap;
            gap: 7px;
            margin-top: 9px;
        }
        .citizen-report-image-link {
            display: inline-flex;
            width: 66px;
            height: 58px;
            overflow: hidden;
            border-radius: 8px;
            border: 1px solid var(--border-color, #ddd);
        }
        .citizen-report-image {
            width: 100%;
            height: 100%;
            object-fit: cover;
        }
        .citizen-report-description {
            margin-top: 7px;
            line-height: 1.5;
            overflow-wrap: anywhere;
        }
        .citizen-account-dropdown {
            position: absolute;
            z-index: 1000;
            right: 0;
            left: 0;
            top: auto;
            bottom: calc(100% + 10px);
            box-sizing: border-box;
            width: max-content;
            min-width: min(220px, calc(100vw - 32px));
            max-width: calc(100vw - 32px);
            padding: 14px;
            border: 1px solid var(--border-color, #ddd);
            border-radius: 12px;
            background: var(--card-bg, #fff);
            box-shadow: 0 10px 30px rgba(0,0,0,.12);
            overflow: visible;
        }
        .citizen-account-dropdown[hidden] { display: none; }
        .citizen-account-dropdown strong,
        .citizen-account-dropdown small { display: block; max-width: 100%; overflow-wrap: anywhere; word-break: break-word; }
        .citizen-account-dropdown small { margin: 5px 0 10px; color: var(--muted, #777); font-size: 12px; }
        .citizen-account-dropdown #accountDropdownLogout {
            display: flex;
            align-items: center;
            width: 100%;
            min-height: 42px;
            box-sizing: border-box;
            padding: 10px 12px;
            border: 1px solid #f2cbc4;
            border-radius: 9px;
            background: #fff0ed;
            color: #ad3934;
            font-weight: 700;
            text-align: left;
        }
        .citizen-account-dropdown #accountDropdownLogout:hover { background: #ffe1dc; color: #8f3029; }
        body.dark .citizen-account-dropdown #accountDropdownLogout { background: #392522; color: #ffb8ac; border-color: #624039; }
        .citizen-image-upload button:disabled { opacity: .6; cursor: not-allowed; }
        @media (max-width: 560px) {
            .citizen-image-upload { padding: 13px; }
            .citizen-image-preview { width: 88px; height: 82px; }
        }
    `;

    document.head.appendChild(style);
}

function createImageUploadField() {
    const form = $("complaintForm");

    if (!form || $("issueImages")) return;

    const formActions = form.querySelector(".form-actions");
    if (!formActions) return;

    addImageUploadStyles();

    const uploadSection = document.createElement("section");
    uploadSection.className = "citizen-image-upload";
    uploadSection.id = "citizenImageUpload";

    uploadSection.innerHTML = `
        <label class="citizen-image-upload-title" for="issueImages"
               data-en="Add photos (optional)"
               data-bn="ছবি যোগ করুন (ঐচ্ছিক)">
            Add photos (optional)
        </label>

        <p class="citizen-image-upload-help"
           data-en="You can attach up to 3 JPG, PNG or WebP images. Maximum 5 MB per image."
           data-bn="সর্বোচ্চ ৩টি JPG, PNG অথবা WebP ছবি যুক্ত করতে পারবেন। প্রতিটি ছবির সর্বোচ্চ আকার ৫ MB।">
            You can attach up to 3 JPG, PNG or WebP images. Maximum 5 MB per image.
        </p>

        <label class="citizen-image-picker" for="issueImages">
            <span>＋</span>
            <span id="imagePickerText" data-en="Choose images" data-bn="ছবি নির্বাচন করুন">
                Choose images
            </span>
            <input id="issueImages"
                   name="images"
                   type="file"
                   accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                   multiple>
        </label>

        <span class="citizen-image-count" id="imageCountText">0 / 3</span>
        <div class="citizen-image-previews" id="imagePreviewList"></div>
    `;

    form.insertBefore(uploadSection, formActions);

    $("issueImages").addEventListener("change", event => {
        addSelectedImages(event.target.files);
    });

    $("imagePreviewList").addEventListener("click", event => {
        const removeButton = event.target.closest("[data-remove-image]");
        if (!removeButton) return;

        const index = Number(removeButton.dataset.removeImage);
        removeSelectedImage(index);
    });

    updateUploadLanguage();
    renderImagePreviews();
}

function updateUploadLanguage() {
    const pickerText = $("imagePickerText");
    const countText = $("imageCountText");

    if (pickerText) {
        pickerText.textContent = getCurrentText("Choose images", "ছবি নির্বাচন করুন");
    }

    if (countText) {
        countText.textContent = `${selectedImageFiles.length} / ${MAX_IMAGES}`;
    }
}

function addSelectedImages(fileList) {
    const incomingFiles = Array.from(fileList || []);
    let addedCount = 0;
    let errorMessage = "";

    for (const file of incomingFiles) {
        if (selectedImageFiles.length >= MAX_IMAGES) {
            errorMessage = getCurrentText(
                `You can upload a maximum of ${MAX_IMAGES} images.`,
                `সর্বোচ্চ ${MAX_IMAGES}টি ছবি আপলোড করতে পারবেন।`
            );
            break;
        }

        if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
            errorMessage = getCurrentText(
                `${file.name}: Only JPG, PNG and WebP images are allowed.`,
                `${file.name}: শুধু JPG, PNG এবং WebP ছবি দেওয়া যাবে।`
            );
            continue;
        }

        if (file.size > MAX_IMAGE_SIZE) {
            errorMessage = getCurrentText(
                `${file.name}: Image size must not exceed 5 MB.`,
                `${file.name}: ছবির আকার ৫ MB-এর বেশি হতে পারবে না।`
            );
            continue;
        }

        const duplicate = selectedImageFiles.some(existing =>
            existing.name === file.name &&
            existing.size === file.size &&
            existing.lastModified === file.lastModified
        );

        if (!duplicate) {
            selectedImageFiles.push(file);
            addedCount++;
        }
    }

    syncImageInputFiles();
    renderImagePreviews();

    if (errorMessage) {
        showToast(errorMessage);
    } else if (addedCount > 0) {
        showToast(getCurrentText(
            `${addedCount} image(s) added.`,
            `${addedCount}টি ছবি যুক্ত হয়েছে।`
        ));
    }
}

function syncImageInputFiles() {
    const input = $("issueImages");
    if (!input || typeof DataTransfer === "undefined") return;

    const transfer = new DataTransfer();

    selectedImageFiles.forEach(file => transfer.items.add(file));
    input.files = transfer.files;
}

function clearImagePreviewURLs() {
    previewObjectURLs.forEach(url => URL.revokeObjectURL(url));
    previewObjectURLs = [];
}

function renderImagePreviews() {
    const previewContainer = $("imagePreviewList");
    if (!previewContainer) return;

    clearImagePreviewURLs();

    previewContainer.innerHTML = selectedImageFiles.map((file, index) => {
        const previewURL = URL.createObjectURL(file);
        previewObjectURLs.push(previewURL);

        return `
            <div class="citizen-image-preview">
                <img src="${previewURL}" alt="${escapeHTML(file.name)}">
                <button type="button"
                        class="citizen-image-remove"
                        data-remove-image="${index}"
                        aria-label="${escapeHTML(getCurrentText("Remove image", "ছবি সরান"))}">
                    ×
                </button>
                <span class="citizen-image-filename" title="${escapeHTML(file.name)}">
                    ${escapeHTML(file.name)}
                </span>
            </div>
        `;
    }).join("");

    updateUploadLanguage();
}

function removeSelectedImage(index) {
    if (!Number.isInteger(index) || index < 0 || index >= selectedImageFiles.length) {
        return;
    }

    selectedImageFiles.splice(index, 1);
    syncImageInputFiles();
    renderImagePreviews();
}

function resetSelectedImages() {
    selectedImageFiles = [];
    clearImagePreviewURLs();

    if ($("issueImages")) {
        $("issueImages").value = "";
    }

    if ($("imagePreviewList")) {
        $("imagePreviewList").innerHTML = "";
    }

    updateUploadLanguage();
}


/* =========================================================
   19. FORM RESET HANDLING
========================================================= */

if ($("complaintForm")) {
    $("complaintForm").addEventListener("reset", () => {
        // A short delay allows the browser to reset the form fields first.
        window.setTimeout(() => {
            resetSelectedImages();

            if ($("charCount")) {
                $("charCount").textContent = "0 / 2000";
            }

            if ($("locationButton")) {
                $("locationButton").disabled = false;
                $("locationButton").textContent = getCurrentText(
                    "◎ Use my current location",
                    "◎ আমার বর্তমান অবস্থান ব্যবহার করুন"
                );
            }
        }, 0);
    });
}


/* =========================================================
   20. SUBMIT COMPLAINT TO MYSQL
   Text fields + optional images are sent as multipart FormData.
========================================================= */

async function submitComplaint(event) {
    event.preventDefault();

    if (isSubmittingReport) return;

    const title = $("issueTitle") ? $("issueTitle").value.trim() : "";
    const category = $("issueCategory") ? $("issueCategory").value.trim() : "";
    const description = $("issueDescription") ? $("issueDescription").value.trim() : "";
    const location = $("issueLocation") ? $("issueLocation").value.trim() : "";
    const latitude = $("latitude") ? $("latitude").value.trim() : "";
    const longitude = $("longitude") ? $("longitude").value.trim() : "";

    if (!title || !category || !description || !location) {
        showToast(getCurrentText(
            "Please complete all required fields.",
            "সব প্রয়োজনীয় তথ্য পূরণ করুন।"
        ));
        return;
    }

    if (title.length > 220) {
        showToast(getCurrentText(
            "The complaint title must not exceed 220 characters.",
            "অভিযোগের শিরোনাম ২২০ অক্ষরের বেশি হতে পারবে না।"
        ));
        return;
    }

    if (description.length > 2000) {
        showToast(getCurrentText(
            "The description must not exceed 2000 characters.",
            "বিবরণ ২০০০ অক্ষরের বেশি হতে পারবে না।"
        ));
        return;
    }

    if (location.length > 300) {
        showToast(getCurrentText(
            "The location must not exceed 300 characters.",
            "অবস্থানের বিবরণ ৩০০ অক্ষরের বেশি হতে পারবে না।"
        ));
        return;
    }

    if (selectedImageFiles.length > MAX_IMAGES) {
        showToast(getCurrentText(
            "You can upload a maximum of 3 images.",
            "সর্বোচ্চ ৩টি ছবি আপলোড করতে পারবেন।"
        ));
        return;
    }

    // Build multipart data. The field name "images" must match upload.array("images", 3) in server.js.
    const formData = new FormData();

    formData.append("title", title);
    formData.append("category", category);
    formData.append("description", description);
    formData.append("location", location);
    formData.append("latitude", latitude);
    formData.append("longitude", longitude);

    selectedImageFiles.forEach(file => {
        formData.append("images", file);
    });

    const form = $("complaintForm");
    const submitButton = form ? form.querySelector('button[type="submit"]') : null;
    const originalButtonHTML = submitButton ? submitButton.innerHTML : "";
    const submissionFingerprint = JSON.stringify({
        title, category, description, location, latitude, longitude,
        images: selectedImageFiles.map(file => [file.name, file.size, file.lastModified])
    });
    try {
        const previousSubmission = JSON.parse(sessionStorage.getItem("civicfix-report-submission") || "null");
        if (previousSubmission?.fingerprint === submissionFingerprint && previousSubmission.key) {
            complaintSubmissionKey = previousSubmission.key;
        } else {
            complaintSubmissionKey = crypto.randomUUID();
            sessionStorage.setItem("civicfix-report-submission", JSON.stringify({ key: complaintSubmissionKey, fingerprint: submissionFingerprint }));
        }
    } catch {
        complaintSubmissionKey = `${Date.now()}_${Math.random().toString(36).slice(2)}`;
    }

    isSubmittingReport = true;

    if (submitButton) {
        submitButton.disabled = true;
        submitButton.innerHTML = `
            <span>${getCurrentText("Submitting...", "জমা দেওয়া হচ্ছে...")}</span>
        `;
    }

    try {
        const data = await apiRequest(`${API_URL}/reports`, {
            method: "POST",
            body: formData,
            headers: { "Idempotency-Key": complaintSubmissionKey }
        });

        const report = data.report || data.data || {};
        const trackingCode =
            report.tracking_code ||
            report.id ||
            data.tracking_code ||
            "Submitted";

        // Reload the official report list and statistics from the database.
        await Promise.allSettled([
            loadCitizenReports(),
            loadCitizenStats()
        ]);

        if ($("successTrackingId")) {
            $("successTrackingId").textContent = trackingCode;
        }

        if ($("successModal")) {
            $("successModal").classList.add("show");
            $("successModal").hidden = false;
            $("successModal").style.display = "grid";
            $("successModal").setAttribute("aria-hidden", "false");
        }

        if (form) {
            form.reset();
        }

        sessionStorage.removeItem("civicfix-report-submission");
        complaintSubmissionKey = "";

        resetSelectedImages();

        if ($("charCount")) {
            $("charCount").textContent = "0 / 2000";
        }

    } catch (error) {
        console.error("Complaint submission failed:", error);

        showToast(error.message || getCurrentText(
            "Unable to submit your complaint. Please try again.",
            "অভিযোগ জমা দেওয়া যায়নি। আবার চেষ্টা করুন।"
        ));

    } finally {
        isSubmittingReport = false;

        if (submitButton) {
            submitButton.disabled = false;
            submitButton.innerHTML = originalButtonHTML;
        }
    }
}

if ($("complaintForm")) {
    $("complaintForm").addEventListener("submit", submitComplaint);
}


/* =========================================================
   21. SUCCESS MODAL
========================================================= */

function closeSuccessModal() {
    const modal = $("successModal");
    if (!modal) return;

    modal.classList.remove("show");
    modal.hidden = true;
    modal.style.display = "none";
    modal.setAttribute("aria-hidden", "true");
}

if ($("closeSuccess")) {
    $("closeSuccess").addEventListener("click", closeSuccessModal);
}

if ($("doneSuccess")) {
    $("doneSuccess").addEventListener("click", () => {
        closeSuccessModal();
        navigate("my-reports");
    });
}

if ($("successModal")) {
    $("successModal").addEventListener("click", event => {
        if (event.target === $("successModal")) {
            closeSuccessModal();
        }
    });
}

// Close the success modal with the Escape key.
document.addEventListener("keydown", event => {
    if (event.key === "Escape" && $("successModal")?.classList.contains("show")) {
        closeSuccessModal();
    }
});


/* =========================================================
   22. SEARCH AND STATUS FILTER
========================================================= */

if ($("reportSearch")) {
    $("reportSearch").addEventListener("input", renderAllReports);
}

if ($("reportStatusFilter")) {
    $("reportStatusFilter").addEventListener("change", renderAllReports);
}


/* =========================================================
   23. HELP BUTTONS
========================================================= */

if ($("helpButton")) {
    $("helpButton").addEventListener("click", () => {
        showToast(getCurrentText(
            "Describe the issue, add its location, and submit your complaint. You may also attach up to 3 photos.",
            "সমস্যার বিবরণ ও অবস্থান লিখে অভিযোগ জমা দিন। চাইলে সর্বোচ্চ ৩টি ছবি যুক্ত করতে পারেন।"
        ));
    });
}

if ($("footerHelp")) {
    $("footerHelp").addEventListener("click", event => {
        event.preventDefault();

        showToast(getCurrentText(
            "Please contact your Civic Fix support team.",
            "Civic Fix সহায়তা দলের সাথে যোগাযোগ করুন।"
        ));
    });
}


/* =========================================================
   24. LOG OUT AND RETURN TO HOMEPAGE
========================================================= */

async function logoutCitizen() {
    try {
        await apiRequest("/api/auth/logout", {
            method: "POST"
        });
    } catch (error) {
        console.error("Logout request failed:", error);
    } finally {
        window.location.href = "/index.html";
    }
}

if ($("logoutButton")) {
    $("logoutButton").addEventListener("click", logoutCitizen);
}


/* =========================================================
   25. INITIALIZE CITIZEN PORTAL
========================================================= */

function userAvatarMarkup(user, sizeClass = "") {
    const name = user.full_name || user.sender_name || user.username || user.sender_username || "Citizen";
    const isInstitution = String(user.role || user.sender_role || "").toLowerCase() === "institution";
    const imageUrl = isInstitution
        ? (user.institution_logo || user.sender_institution_logo || user.profile_image || user.sender_profile_image)
        : (user.profile_image || user.sender_profile_image);
    return `<span class="inbox-avatar ${sizeClass}" aria-hidden="true">${imageUrl ? `<img src="${escapeHTML(imageUrl)}" alt="" loading="lazy" onerror="this.parentElement.textContent='${escapeHTML(getInitials(name))}'">` : escapeHTML(getInitials(name))}</span>`;
}

async function openPublicProfile(userId) {
    try {
        const data = await apiRequest(`/api/users/${Number(userId)}/profile`);
        const profile = data.profile;
        const content = $("publicProfileContent");
        const publicReports = Array.isArray(profile.reports) ? profile.reports : [];
        content.innerHTML = `<div class="public-profile-avatar">${userAvatarMarkup(profile)}</div>
            <h2 id="publicProfileName">${escapeHTML(profile.full_name)}</h2>
            <p class="public-profile-username">@${escapeHTML(profile.username || "")}</p>
            <span class="public-profile-role">${escapeHTML(profile.role || "user")}</span>
            ${profile.city ? `<p class="public-profile-city">${escapeHTML(profile.city)}</p>` : ""}
            <div class="public-profile-stats"><span><strong>${Number(profile.report_count || 0)}</strong> reports</span><span><strong>${Number(profile.points || 0)}</strong> points</span></div>
            <section class="public-profile-reports"><h3>Reports</h3>${publicReports.length ? `<ul>${publicReports.map(report => `<li><strong>${escapeHTML(report.title)}</strong><small>${escapeHTML(report.category || "Report")} · ${escapeHTML(report.status || "submitted")}</small></li>`).join("")}</ul>` : `<p>No reports yet.</p>`}</section>
            <button type="button" class="submit-button" data-profile-message="${Number(profile.user_id)}" data-user-name="${escapeHTML(profile.full_name)}">${escapeHTML(getCurrentText("Send a message", "বার্তা পাঠান"))}</button>`;
        const modal = $("publicProfileModal");
        modal.hidden = false;
        modal.style.display = "grid";
        modal.setAttribute("aria-hidden", "false");
        $("closePublicProfile").focus();
    } catch (error) {
        showToast(error.message || "Unable to load this profile.");
    }
}

function closePublicProfile() {
    const modal = $("publicProfileModal");
    if (!modal) return;
    modal.hidden = true;
    modal.style.display = "none";
    modal.setAttribute("aria-hidden", "true");
}

function renderPeople(container, users, emptyText, withDelete = false) {
    if (!container) return;
    const isConversationList = container.id === "inboxConversationList";
    const query = isConversationList ? ($("inboxConversationSearch")?.value.trim().toLocaleLowerCase() || "") : "";
    const filteredUsers = isConversationList ? users.filter(user =>
        (user.full_name + " " + user.username + " " + user.role + " " + user.message_text).toLocaleLowerCase().includes(query)
    ) : users;
    if (!filteredUsers.length) {
        container.innerHTML = '<div class="citizen-inbox-list-empty"><span aria-hidden="true">✉</span><p>' + escapeHTML(query ? getCurrentText("No conversations match this search.", "এই অনুসন্ধানে কোনো কথোপকথন নেই।") : emptyText) + '</p></div>';
        return;
    }
    container.innerHTML = filteredUsers.map(user => {
        const id = Number(user.other_user_id || user.user_id);
        const name = user.full_name || "Citizen";
        const selected = isConversationList && id === Number(activeMessageUser);
        const preview = String(user.message_text || getCurrentText("No messages yet", "এখনও কোনো বার্তা নেই"));
        const time = user.created_at ? '<time>' + escapeHTML(formatNotificationDateTime(user.created_at)) + '</time>' : "";
        const profileAction = withDelete
            ? '<button type="button" class="inbox-delete-chat" data-delete-conversation="' + id + '" aria-label="' + escapeHTML(getCurrentText("Delete conversation", "কথোপকথন মুছুন")) + '" title="' + escapeHTML(getCurrentText("Delete conversation", "কথোপকথন মুছুন")) + '">×</button>'
            : '<button type="button" class="inbox-person-profile" data-view-user="' + id + '">' + escapeHTML(getCurrentText("Profile", "প্রোফাইল")) + '</button>';
        return '<article class="inbox-person' + (selected ? ' selected' : '') + '">' +
            '<button type="button" class="inbox-person-main" data-open-conversation="' + id + '" data-user-name="' + escapeHTML(name) + '" data-user-username="' + escapeHTML(user.username || "") + '" data-user-role="' + escapeHTML(user.role || "user") + '" data-user-profile-image="' + escapeHTML(user.profile_image || "") + '" aria-current="' + (selected ? "true" : "false") + '">' +
            userAvatarMarkup(user) + '<span class="inbox-person-copy"><span class="inbox-person-top"><strong>' + escapeHTML(name) + '</strong>' + time + '</span><span class="inbox-person-subline"><small class="inbox-role-badge role-' + escapeHTML(String(user.role || "user").toLowerCase()) + '">' + escapeHTML(user.role || "user") + '</small><small class="inbox-person-preview">' + escapeHTML(preview.length > 62 ? preview.slice(0, 62) + "…" : preview) + '</small></span></span></button>' + profileAction + '</article>';
    }).join("");
}

async function searchInboxUsers(query) {
    const results = $("inboxSearchResults");
    if (!query || query.length < 2) {
        results.replaceChildren();
        return;
    }
    try {
        const data = await apiRequest(`/api/messages/users?q=${encodeURIComponent(query)}`);
        renderPeople(results, data.users || [], getCurrentText("No matching users.", "কোনো ব্যবহারকারী মেলেনি।"));
    } catch (error) {
        results.innerHTML = `<p class="inbox-list-empty">${escapeHTML(error.message)}</p>`;
    }
}

async function loadInboxConversations() {
    try {
        const data = await apiRequest("/api/messages/conversations");
        inboxConversationRows = data.conversations || [];
        renderPeople($("inboxConversationList"), inboxConversationRows, getCurrentText("No conversations yet.", "এখনও কোনো কথোপকথন নেই।"), true);
    } catch (error) {
        $("inboxConversationList").innerHTML = '<div class="citizen-inbox-list-empty"><p>' + escapeHTML(error.message) + '</p></div>';
    }
}

async function openMessageConversation(userId, name = "", username = "", role = "", profileImage = "") {
    activeMessageUser = Number(userId);
    const knownButton = [...document.querySelectorAll('[data-open-conversation="' + activeMessageUser + '"]')].find(button => button.dataset.userName);
    const knownUser = inboxConversationRows.find(user => Number(user.other_user_id || user.user_id) === activeMessageUser);
    const displayName = name || knownButton?.dataset.userName || knownUser?.full_name || "Conversation";
    username = username || knownButton?.dataset.userUsername || knownUser?.username || "";
    role = role || knownButton?.dataset.userRole || knownUser?.role || "user";
    profileImage = profileImage || knownButton?.dataset.userProfileImage || knownUser?.profile_image || "";
    $("citizenInboxGrid")?.classList.add("is-chat-open");
    $("inboxEmpty").hidden = true;
    $("inboxActiveChat").hidden = false;
    renderPeople($("inboxConversationList"), inboxConversationRows, getCurrentText("No conversations yet.", "এখনও কোনো কথোপকথন নেই।"), true);
    $("inboxChatHeader").innerHTML = '<div class="inbox-chat-person">' + userAvatarMarkup({ full_name: displayName, profile_image: profileImage }) + '<span><strong>' + escapeHTML(displayName) + '</strong><small>' + (username ? '@' + escapeHTML(username) + ' · ' : '') + escapeHTML(role) + '</small></span></div><button type="button" class="inbox-chat-profile" data-view-user="' + activeMessageUser + '">' + escapeHTML(getCurrentText("View profile", "প্রোফাইল দেখুন")) + '</button>';
    await refreshMessageHistory();
    if (inboxRefreshTimer) clearInterval(inboxRefreshTimer);
    inboxRefreshTimer = setInterval(() => {
        if (!$(("section-inbox")).hidden && activeMessageUser) refreshMessageHistory();
    }, 5000);
}

async function refreshMessageHistory() {
    if (!activeMessageUser) return;
    try {
        const data = await apiRequest(`/api/messages/conversations/${activeMessageUser}`);
        const list = $("inboxMessages");
        list.innerHTML = (data.messages || []).map(message => {
            const mine = Number(message.sender_id) === Number(citizenProfile.user_id);
            const sender = { full_name: message.sender_name || (mine ? citizenProfile.full_name : "User"), username: message.sender_username, role: message.sender_role, profile_image: message.sender_profile_image, institution_logo: message.sender_institution_logo };
            const imageMarkup = message.image_url
                ? `<a class="inbox-message-image-link" href="${escapeHTML(message.image_url)}" target="_blank" rel="noopener noreferrer"><img class="inbox-message-image" src="${escapeHTML(message.image_url)}" alt="Shared image" loading="lazy"></a>`
                : "";
            const textMarkup = message.message_text ? `<p>${escapeHTML(message.message_text)}</p>` : "";
            return `<article class="inbox-message ${mine ? "mine" : "theirs"}">${userAvatarMarkup(sender, "inbox-message-avatar")}<div class="inbox-message-content">${textMarkup}${imageMarkup}<time>${escapeHTML(formatReportDateTime(message.created_at))}</time></div></article>`;
        }).join("") || `<p class="inbox-list-empty">${escapeHTML(getCurrentText("No messages yet. Say hello!", "কোনো বার্তা নেই। শুভেচ্ছা জানান!"))}</p>`;
        list.scrollTop = list.scrollHeight;
    } catch (error) {
        showToast(error.message || "Unable to load messages.");
    }
}

$("inboxConversationSearch")?.addEventListener("input", () => renderPeople($("inboxConversationList"), inboxConversationRows, getCurrentText("No conversations yet.", "এখনও কোনো কথোপকথন নেই।"), true));
$("refreshCitizenConversations")?.addEventListener("click", async event => {
    const button = event.currentTarget;
    button.disabled = true;
    button.classList.add("is-refreshing");
    await loadInboxConversations();
    button.disabled = false;
    button.classList.remove("is-refreshing");
});
$("inboxChatBack")?.addEventListener("click", () => {
    $("citizenInboxGrid")?.classList.remove("is-chat-open");
    if (inboxRefreshTimer) clearInterval(inboxRefreshTimer);
});

$("inboxUserSearch")?.addEventListener("input", event => {
    clearTimeout(inboxSearchTimer);
    const query = event.target.value.trim();
    inboxSearchTimer = setTimeout(() => searchInboxUsers(query), 220);
});
$("inboxSearchResults")?.addEventListener("click", event => {
    const button = event.target.closest("[data-open-conversation]");
    if (button) openMessageConversation(button.dataset.openConversation, button.dataset.userName, button.dataset.userUsername, button.dataset.userRole, button.dataset.userProfileImage);
});
$("inboxConversationList")?.addEventListener("click", event => {
    const remove = event.target.closest("[data-delete-conversation]");
    if (remove) {
        event.stopPropagation();
        const userId = Number(remove.dataset.deleteConversation);
        if (window.confirm("Delete this conversation for both people?")) {
            apiRequest(`/api/messages/conversations/${userId}`, { method: "DELETE" }).then(async () => {
                if (activeMessageUser === userId) {
                    activeMessageUser = null;
                    $("inboxActiveChat").hidden = true;
                    $("inboxEmpty").hidden = false;
                    $("citizenInboxGrid")?.classList.remove("is-chat-open");
                    if (inboxRefreshTimer) clearInterval(inboxRefreshTimer);
                }
                await loadInboxConversations();
                showToast("Conversation deleted.");
            }).catch(error => showToast(error.message || "Unable to delete conversation."));
        }
        return;
    }
    const button = event.target.closest("[data-open-conversation]");
    if (button) openMessageConversation(button.dataset.openConversation, button.dataset.userName, button.dataset.userUsername, button.dataset.userRole, button.dataset.userProfileImage);
});
$("inboxCompose")?.addEventListener("submit", async event => {
    event.preventDefault();
    const input = $("inboxMessageInput");
    const imageInput = $("inboxMessageImage");
    const message = input.value.trim();
    const image = imageInput?.files?.[0] || null;
    if (!activeMessageUser || (!message && !image)) return;
    const button = event.currentTarget.querySelector("button[type=submit]");
    button.disabled = true;
    try {
        const formData = new FormData();
        formData.append("message", message);
        if (image) formData.append("image", image);
        await apiRequest(`/api/messages/conversations/${activeMessageUser}`, { method: "POST", body: formData });
        input.value = "";
        if (imageInput) imageInput.value = "";
        const imageName = $("inboxImageFileName");
        if (imageName) imageName.textContent = "";
        await refreshMessageHistory();
        await loadInboxConversations();
    } catch (error) {
        showToast(error.message || "Unable to send message.");
    } finally {
        button.disabled = false;
    }
});
$("inboxMessageImage")?.addEventListener("change", event => {
    const file = event.currentTarget.files?.[0];
    const label = $("inboxImageFileName");
    if (!label) return;
    if (file && (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 5 * 1024 * 1024)) {
        event.currentTarget.value = "";
        label.textContent = "";
        showToast("Choose a JPG, PNG or WebP image up to 5 MB.");
        return;
    }
    label.textContent = file ? file.name : "";
});
$("closePublicProfile")?.addEventListener("click", closePublicProfile);
$("publicProfileModal")?.addEventListener("click", event => { if (event.target === $("publicProfileModal")) closePublicProfile(); });
$("publicProfileContent")?.addEventListener("click", event => {
    const button = event.target.closest("[data-profile-message]");
    if (!button) return;
    closePublicProfile();
    navigate("inbox");
    openMessageConversation(button.dataset.profileMessage, button.dataset.userName);
});
$("inboxChatHeader")?.addEventListener("click", event => {
    const button = event.target.closest("[data-view-user]");
    if (button) openPublicProfile(button.dataset.viewUser);
});

document.addEventListener("click", event => {
    const button = event.target.closest(".inbox-person-profile");
    if (button?.dataset.viewUser && Number(button.dataset.viewUser)) openPublicProfile(button.dataset.viewUser);
});

async function initializeCitizenPortal() {
    // Modal backdrops are hidden until their corresponding action requests them.
    ["profileModal", "successModal"].forEach(id => {
        const modal = $(id);
        if (modal && !modal.classList.contains("show")) {
            modal.hidden = true;
            modal.style.display = "none";
            modal.setAttribute("aria-hidden", "true");
        }
    });

    if ($("toast")) {
        $("toast").hidden = true;
        $("toast").style.display = "none";
    }

    createImageUploadField();
    createAccountDropdown();
    applySavedTheme();
    setLanguage(currentLanguage);

    updateProfileInterface();
    updateStatisticsOnScreen();
    updateUploadLanguage();
    navigate("overview");

    if ($("charCount") && $("issueDescription")) {
        $("charCount").textContent = `${$("issueDescription").value.length} / 2000`;
    }

    await refreshCitizenDashboard();
    if (isCitizenAuthenticated) {
        startCitizenNotificationPolling();
    }

}

initializeCitizenPortal();
