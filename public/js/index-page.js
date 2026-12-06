const currentYearElement = document.getElementById("currentYear");

if (currentYearElement) {
    currentYearElement.textContent = new Date().getFullYear();
}

const liveStatsGrid = document.getElementById("liveReportStatistics");
const liveStatsStatus = document.getElementById("liveStatsStatus");
const liveStatsValues = { total_submitted: 0, total_fixed: 0 };

function homepageNumberLocale() {
    return document.documentElement.lang === "bn" ? "bn-BD" : "en-US";
}

function animateHomepageCounter(element, value, key) {
    if (!element) return;
    const target = Math.max(0, Number(value) || 0);
    const startValue = liveStatsValues[key] || 0;
    liveStatsValues[key] = target;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduceMotion || startValue === target) {
        element.textContent = target.toLocaleString(homepageNumberLocale());
        return;
    }
    const startedAt = performance.now();
    const duration = 850;
    const frame = now => {
        const progress = Math.min(1, (now - startedAt) / duration);
        const eased = 1 - (1 - progress) ** 3;
        element.textContent = Math.round(startValue + (target - startValue) * eased).toLocaleString(homepageNumberLocale());
        if (progress < 1) requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
}

async function loadHomepageStatistics() {
    if (!liveStatsGrid) return;
    liveStatsGrid.setAttribute("aria-busy", "true");
    if (liveStatsStatus) {
        liveStatsStatus.hidden = false;
        liveStatsStatus.textContent = document.documentElement.lang === "bn" ? "সরাসরি পরিসংখ্যান লোড হচ্ছে…" : "Loading live statistics…";
    }
    try {
        const response = await fetch("/api/public/statistics", { headers: { Accept: "application/json" } });
        const data = await response.json();
        if (!response.ok || !data.success || !data.statistics) throw new Error("Statistics unavailable");
        animateHomepageCounter(document.getElementById("totalReportsSubmitted"), data.statistics.total_submitted, "total_submitted");
        animateHomepageCounter(document.getElementById("totalReportsFixed"), data.statistics.total_fixed, "total_fixed");
        if (liveStatsStatus) liveStatsStatus.hidden = true;
    } catch {
        if (liveStatsStatus) {
            liveStatsStatus.textContent = document.documentElement.lang === "bn"
                ? "সরাসরি পরিসংখ্যান এখন পাওয়া যাচ্ছে না। পরে আবার চেষ্টা করুন।"
                : "Live statistics are unavailable right now. Please try again later.";
        }
    } finally {
        liveStatsGrid.setAttribute("aria-busy", "false");
    }
}

if (liveStatsGrid) {
    loadHomepageStatistics();
    window.setInterval(loadHomepageStatistics, 60000);
    new MutationObserver(() => {
        for (const key of Object.keys(liveStatsValues)) {
            const element = document.getElementById(key === "total_submitted" ? "totalReportsSubmitted" : "totalReportsFixed");
            if (element) element.textContent = liveStatsValues[key].toLocaleString(homepageNumberLocale());
        }
    }).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
}

document.querySelectorAll(".reaction-btn").forEach(button => {
    button.addEventListener("click", () => {
        const countElement = button.querySelector(".reaction-count");
        if (!countElement) return;

        const currentCount = Number(countElement.textContent) || 0;
        const alreadyReacted = button.classList.contains("reacted");

        countElement.textContent = String(Math.max(0, currentCount + (alreadyReacted ? -1 : 1)));
        button.classList.toggle("reacted", !alreadyReacted);
        button.setAttribute("aria-pressed", String(!alreadyReacted));
    });
});
