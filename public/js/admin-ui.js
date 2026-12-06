(() => {
    const englishToBangla = {
        "System Admin": "সিস্টেম অ্যাডমিন", Administrator: "প্রশাসক", "MAIN MENU": "প্রধান মেনু",
        Dashboard: "ড্যাশবোর্ড", "All Reports": "সব প্রতিবেদন", "AI Review": "এআই পর্যালোচনা",
        "Suspicious Reports": "সন্দেহজনক প্রতিবেদন", "Activity History": "কার্যকলাপের ইতিহাস", MANAGEMENT: "ব্যবস্থাপনা",
        Institutions: "প্রতিষ্ঠান", Announcements: "ঘোষণা", "Publish an announcement": "ঘোষণা প্রকাশ করুন",
        "Recent announcements": "সাম্প্রতিক ঘোষণা", "Citizens and institution users": "নাগরিক ও প্রতিষ্ঠান ব্যবহারকারী", "Institution users": "প্রতিষ্ঠান ব্যবহারকারী",
        "Request Evidence": "প্রমাণের অনুরোধ", "Send Evidence Request": "প্রমাণের অনুরোধ পাঠান", "Select Priority": "অগ্রাধিকার নির্বাচন করুন",
        "Users & Messages": "ব্যবহারকারী ও বার্তা", "Find an account": "অ্যাকাউন্ট খুঁজুন", Conversations: "কথোপকথন", Notifications: "নোটিফিকেশন",
        "Find a registered account": "নিবন্ধিত অ্যাকাউন্ট খুঁজুন", "Search by name or username to block, unblock, or start a chat.": "নাম বা ইউজারনেম দিয়ে খুঁজে ব্লক, আনব্লক বা চ্যাট শুরু করুন।",
        "Permanently delete report": "প্রতিবেদন স্থায়ীভাবে মুছুন", "Completed case": "সম্পন্ন কেস", "Fake report": "ভুয়া প্রতিবেদন", "Duplicate report": "ডুপ্লিকেট প্রতিবেদন",
        "Publish announcement": "ঘোষণা প্রকাশ করুন", "Authority users": "কর্তৃপক্ষ ব্যবহারকারী", "All admins": "সব অ্যাডমিন",
        "Admin Workspace": "অ্যাডমিন কর্মক্ষেত্র", "Manage community reports": "কমিউনিটির প্রতিবেদন পরিচালনা করুন",
        "Back to Homepage": "হোমপেজে ফিরুন", "Admin Dashboard": "অ্যাডমিন ড্যাশবোর্ড",
        "Manage and review community reports": "কমিউনিটির প্রতিবেদন পরিচালনা ও পর্যালোচনা করুন", Refresh: "রিফ্রেশ",
        "System Online": "সিস্টেম চালু", "Welcome back": "আবার স্বাগতম", "Here is what's happening with Civic Fix today.": "আজ Civic Fix-এ কী ঘটছে দেখুন।",
        "COMMUNITY IMPACT": "কমিউনিটির প্রভাব", "Every report resolved is one more step toward a better city.": "প্রতিটি সমাধান হওয়া প্রতিবেদন সুন্দর শহরের পথে আরও এক ধাপ।",
        "Review with care. Route with purpose.": "যত্ন নিয়ে পর্যালোচনা করুন। সঠিক প্রতিষ্ঠানে পাঠান।", "— Civic Fix Admin Team": "— Civic Fix অ্যাডমিন দল",
        Review: "পর্যালোচনা", Route: "পাঠান", Resolve: "সমাধান", "Total Reports": "মোট প্রতিবেদন", "Pending Review": "পর্যালোচনাধীন",
        Forwarded: "পাঠানো হয়েছে", "Flagged Reports": "চিহ্নিত প্রতিবেদন", "All submitted reports": "জমা দেওয়া সব প্রতিবেদন",
        "Waiting for admin review": "অ্যাডমিনের পর্যালোচনার অপেক্ষায়", "Sent to institutions": "প্রতিষ্ঠানে পাঠানো হয়েছে",
        "Require additional checking": "আরও যাচাই করা প্রয়োজন", "Recent Reports": "সাম্প্রতিক প্রতিবেদন",
        "Latest citizen submissions": "নাগরিকদের সাম্প্রতিক জমা", "View All →": "সব দেখুন →", "Report ID": "প্রতিবেদন নম্বর",
        Issue: "সমস্যা", Priority: "গুরুত্ব", "AI Confidence": "এআই নির্ভরযোগ্যতা", Status: "অবস্থা", Action: "কাজ",
        "AI Review Summary": "এআই পর্যালোচনার সারাংশ", "Automated report assessment": "প্রতিবেদনের স্বয়ংক্রিয় মূল্যায়ন", "AI Institution": "এআই-প্রস্তাবিত প্রতিষ্ঠান",
        "Awaiting admin verification": "অ্যাডমিন যাচাইয়ের অপেক্ষায়", "Potentially suspicious or duplicate": "সন্দেহজনক বা অনুরূপ হতে পারে",
        "AI Assistance": "এআই সহায়তা", "Suggestions require admin confirmation": "পরামর্শ অ্যাডমিনকে যাচাই করতে হবে",
        "Review Reports →": "প্রতিবেদন পর্যালোচনা করুন →", "Institution Directory": "প্রতিষ্ঠান তালিকা",
        "Institutions available for report routing": "প্রতিবেদন পাঠানোর জন্য উপলভ্য প্রতিষ্ঠান",
        "Report Management": "প্রতিবেদন ব্যবস্থাপনা", "Review citizen reports and forward them to the responsible institution.": "নাগরিকদের প্রতিবেদন পর্যালোচনা করে দায়িত্বপ্রাপ্ত প্রতিষ্ঠানে পাঠান।",
        "Search report ID or issue...": "প্রতিবেদন নম্বর বা সমস্যা খুঁজুন...", "All Statuses": "সব অবস্থা",
        "Under Review": "পর্যালোচনাধীন", "In Progress": "কাজ চলছে", Resolved: "সমাধান হয়েছে", Reopened: "পুনরায় খোলা হয়েছে",
        Rejected: "বাতিল", Closed: "বন্ধ", "On Hold": "স্থগিত", "All Priorities": "সব গুরুত্ব",
        "High Priority": "উচ্চ গুরুত্ব", "Medium Priority": "মাঝারি গুরুত্ব", "Low Priority": "কম গুরুত্ব",
        "All AI confidence": "এআই নির্ভরযোগ্যতার সব মাত্রা", "High confidence · 80%+": "উচ্চ · ৮০%+",
        "Medium confidence · 60–79%": "মাঝারি · ৬০–৭৯%", "Low confidence · below 60%": "কম · ৬০%-এর নিচে",
        "Not analyzed": "বিশ্লেষণ করা হয়নি", "Not Analyzed": "বিশ্লেষণ করা হয়নি", "Newest first": "নতুন আগে",
        "Oldest first": "পুরোনো আগে", "Highest priority": "সর্বোচ্চ গুরুত্ব আগে", "Lowest AI confidence": "সর্বনিম্ন এআই নির্ভরযোগ্যতা আগে",
        Citizen: "নাগরিক", Category: "বিভাগ", "AI Priority": "এআই গুরুত্ব", "AI Flag": "এআই সতর্কতা", "AI Institution": "এআই-প্রস্তাবিত প্রতিষ্ঠান",
        "No reports found matching your search.": "আপনার খোঁজের সঙ্গে মেলে এমন প্রতিবেদন নেই।",
        "No reports have been submitted yet.": "এখনও কোনো প্রতিবেদন জমা পড়েনি।", "No reports match your search.": "আপনার খোঁজের সঙ্গে কোনো প্রতিবেদন মেলেনি।",
        "Suspicious Reports": "সন্দেহজনক প্রতিবেদন", "Reports that AI has flagged for additional human review.": "এআই যেসব প্রতিবেদন আরও যাচাইয়ের জন্য চিহ্নিত করেছে।",
        "AI flags are suggestions, not final decisions.": "এআই-এর চিহ্নিতকরণ পরামর্শ মাত্র, চূড়ান্ত সিদ্ধান্ত নয়।",
        "Always inspect the report before rejecting or marking it as duplicate.": "বাতিল বা অনুরূপ হিসেবে চিহ্নিত করার আগে প্রতিবেদনটি যাচাই করুন।",
        "No suspicious reports currently require review.": "এই মুহূর্তে যাচাইয়ের জন্য কোনো সন্দেহজনক প্রতিবেদন নেই।",
        "Inspect Report": "প্রতিবেদন যাচাই করুন", "Activity History": "কার্যকলাপের ইতিহাস",
        "Recent actions performed in the admin workspace.": "অ্যাডমিন কর্মক্ষেত্রে সাম্প্রতিক কাজের বিবরণ।",
        "Civic Fix Admin Workspace · Connected to Civic Fix database": "Civic Fix অ্যাডমিন কর্মক্ষেত্র · Civic Fix ডেটাবেসে সংযুক্ত",
        "REPORT DETAILS": "প্রতিবেদনের বিবরণ", "Report Details": "প্রতিবেদনের বিবরণ", Submitted: "জমা হয়েছে",
        "Citizen Description": "নাগরিকের বিবরণ", "Report photos": "প্রতিবেদনের ছবি", "AI Analysis": "এআই বিশ্লেষণ",
        "AI Suggestion": "এআই পরামর্শ", "AI Priority": "এআই গুরুত্ব", "AI Institution": "এআই-প্রস্তাবিত প্রতিষ্ঠান",
        "Reports forwarded": "পাঠানো প্রতিবেদন", Completed: "সম্পন্ন",
        "Confidence describes how certain the AI is about its suggestion; it does not confirm whether the report is valid.": "নির্ভরযোগ্যতার মাত্রা এআই-এর পরামর্শের নিশ্চয়তা বোঝায়; প্রতিবেদনটি সঠিক কি না তা নিশ্চিত করে না।",
        "Analysis has not run yet.": "এখনও বিশ্লেষণ চালানো হয়নি।", "Analyze report with AI": "এআই দিয়ে প্রতিবেদন বিশ্লেষণ করুন", "AI review running…": "এআই পর্যালোচনা চলছে…", "Re-run AI review": "আবার এআই পর্যালোচনা করুন", "Retry AI review": "এআই পর্যালোচনা আবার চালান", "AI review complete. Check the priority, confidence, flag, and institution.": "এআই পর্যালোচনা সম্পন্ন। গুরুত্ব, নির্ভরযোগ্যতা, সতর্কতা ও প্রতিষ্ঠান যাচাই করুন।", "No recommendation": "কোনো সুপারিশ নেই।",
        "Review and update": "পর্যালোচনা ও হালনাগাদ", "Report status": "প্রতিবেদনের অবস্থা", "Pending review": "পর্যালোচনার অপেক্ষায়",
        "Select Responsible Institution": "দায়িত্বপ্রাপ্ত প্রতিষ্ঠান নির্বাচন করুন", "Loading institutions…": "প্রতিষ্ঠানের তালিকা লোড হচ্ছে…",
        "Choose an institution": "একটি প্রতিষ্ঠান নির্বাচন করুন", "Institutions unavailable": "প্রতিষ্ঠানের তালিকা পাওয়া যাচ্ছে না",
        "Select an institution to automatically set the report to Forwarded. Verify the AI suggestion first.": "প্রতিষ্ঠান নির্বাচন করলে প্রতিবেদনটি স্বয়ংক্রিয়ভাবে পাঠানো হবে। আগে এআই-এর পরামর্শ যাচাই করুন।",
        "Reject Report": "প্রতিবেদন বাতিল করুন", "Save status": "অবস্থা সংরক্ষণ করুন", "Save status": "অবস্থা সংরক্ষণ করুন",
        "View Details": "বিস্তারিত দেখুন", View: "দেখুন", "Available for report assignment": "প্রতিবেদন বরাদ্দের জন্য উপলভ্য",
        "Log out": "লগ আউট", "Forwarded reports": "পাঠানো প্রতিবেদন", "Completed reports": "সম্পন্ন প্রতিবেদন",
        "No reports in this list.": "এই তালিকায় কোনো প্রতিবেদন নেই।", "Untitled report": "শিরোনামহীন প্রতিবেদন",
        "No institutions have been added to the database yet.": "ডেটাবেসে এখনও কোনো প্রতিষ্ঠান যোগ করা হয়নি।",
        "Unable to load institutions.": "প্রতিষ্ঠানের তালিকা লোড করা যায়নি।", "Activity history unavailable": "কার্যকলাপের ইতিহাস পাওয়া যাচ্ছে না",
        "Apply the admin database migration.": "অ্যাডমিন ডেটাবেস মাইগ্রেশন প্রয়োগ করুন।", "Unknown Citizen": "অজানা নাগরিক",
        "Untitled Report": "শিরোনামহীন প্রতিবেদন", Uncategorized: "বিভাগহীন", "Location not provided": "অবস্থান দেওয়া হয়নি",
        "Not available": "পাওয়া যাচ্ছে না", "No description provided.": "কোনো বিবরণ দেওয়া হয়নি।", "None": "নেই",
        Suspicious: "সন্দেহজনক", "Possible Duplicate": "সম্ভাব্য অনুরূপ", "Not analyzed": "বিশ্লেষণ করা হয়নি",
        "View Details": "বিস্তারিত দেখুন", "Choose an institution before forwarding this report.": "প্রতিবেদন পাঠানোর আগে একটি প্রতিষ্ঠান নির্বাচন করুন।",
        "Saving…": "সংরক্ষণ হচ্ছে…", "Analysis running…": "বিশ্লেষণ চলছে…", "Re-analyze report": "আবার বিশ্লেষণ করুন",
        "Retry AI analysis": "এআই বিশ্লেষণ আবার চালান", "Starting analysis…": "বিশ্লেষণ শুরু হচ্ছে…",
        "AI analysis is running…": "এআই বিশ্লেষণ চলছে…",
        "AI analysis failed. Check the server key, quota, and logs, then retry.": "এআই বিশ্লেষণ ব্যর্থ। সার্ভার কী, সীমা ও লগ পরীক্ষা করে আবার চেষ্টা করুন।",
        "Analysis has not run yet.": "এখনও বিশ্লেষণ চালানো হয়নি।", "AI analysis status is unavailable.": "এআই বিশ্লেষণের অবস্থা পাওয়া যাচ্ছে না।",
        "Dashboard data refreshed.": "ড্যাশবোর্ডের তথ্য রিফ্রেশ হয়েছে।", "Some dashboard data could not be refreshed.": "ড্যাশবোর্ডের কিছু তথ্য রিফ্রেশ করা যায়নি।",
        "Show all reports": "সব প্রতিবেদন দেখান", "Filter pending reports": "পর্যালোচনাধীন প্রতিবেদন দেখুন",
        "Filter forwarded reports": "পাঠানো প্রতিবেদন দেখুন", "Review flagged reports": "চিহ্নিত প্রতিবেদন যাচাই করুন",
        "Switch to Bangla": "বাংলায় বদলান", "Switch to English": "ইংরেজিতে বদলান", "Switch to dark theme": "ডার্ক থিম চালু করুন",
        "Switch to light theme": "লাইট থিম চালু করুন", "Change color theme": "থিম বদলান", "Refresh dashboard": "ড্যাশবোর্ড রিফ্রেশ করুন",
        "Open report photo in a new tab": "প্রতিবেদনের ছবি নতুন ট্যাবে খুলুন", "Filter by AI confidence": "এআই নির্ভরযোগ্যতা দিয়ে ফিল্টার করুন",
        "Sort reports": "প্রতিবেদন সাজান", "Citizens report neighborhood problems and city teams repair them": "নাগরিকেরা এলাকার সমস্যা জানান, আর শহরের দল তা সমাধান করে"
    };

    const banglaToEnglish = Object.fromEntries(Object.entries(englishToBangla).map(([english, bangla]) => [bangla, english]));
    const textAttributes = ["placeholder", "title", "aria-label", "aria-description"];
    const languageButton = document.getElementById("adminLanguageToggle");
    const themeButton = document.getElementById("adminThemeToggle");
    let language = localStorage.getItem("civicfix-admin-language") === "bn" ? "bn" : "en";
    let dark = localStorage.getItem("civicfix-admin-theme") === "dark";

    function translated(value) {
        const dictionary = language === "bn" ? englishToBangla : banglaToEnglish;
        if (dictionary[value]) return dictionary[value];
        if (language === "bn") {
            const welcome = value.match(/^Welcome back,\s*(.+)$/);
            if (welcome) return `আবার স্বাগতম, ${welcome[1]}`;
            const count = value.match(/^(\d+) reports?$/i);
            if (count) return `${count[1]}টি প্রতিবেদন`;
            const assigned = value.match(/^Report forwarded to (.+)\.$/);
            if (assigned) return `${assigned[1]} প্রতিষ্ঠানে প্রতিবেদন পাঠানো হয়েছে।`;
            if (value.startsWith("Photo analysis: ")) return value.replace("Photo analysis: ", "ছবির বিশ্লেষণ: ").replace(" Photo relevance estimate: ", " ছবির প্রাসঙ্গিকতার অনুমান: ");
        } else {
            const welcome = value.match(/^আবার স্বাগতম,\s*(.+)$/);
            if (welcome) return `Welcome back, ${welcome[1]}`;
            const count = value.match(/^(\d+)টি প্রতিবেদন$/);
            if (count) return `${count[1]} reports`;
        }
        return value;
    }

    function translateTextNode(node) {
        const raw = node.nodeValue || "";
        const trimmed = raw.trim();
        if (!trimmed) return;
        const replacement = translated(trimmed);
        if (replacement !== trimmed) node.nodeValue = raw.replace(trimmed, replacement);
    }

    function translateAttributes(element) {
        for (const name of textAttributes) {
            const value = element.getAttribute?.(name);
            if (!value) continue;
            const replacement = translated(value);
            if (replacement !== value) element.setAttribute(name, replacement);
        }
    }

    function translateSubtree(root) {
        if (root.nodeType === Node.TEXT_NODE) {
            translateTextNode(root);
            return;
        }
        if (root.nodeType !== Node.ELEMENT_NODE && root !== document.body) return;
        translateAttributes(root);
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        let node;
        while ((node = walker.nextNode())) translateTextNode(node);
        root.querySelectorAll?.("*").forEach(translateAttributes);
    }

    function updateToggleLabels() {
        if (languageButton) {
            languageButton.textContent = language === "bn" ? "English" : "বাংলা";
            languageButton.setAttribute("aria-label", language === "bn" ? "Switch to English" : "Switch to Bangla");
            languageButton.title = language === "bn" ? "Switch to English" : "Switch to Bangla";
        }
        if (themeButton) {
            themeButton.textContent = dark ? "☀" : "☾";
            const label = dark
                ? (language === "bn" ? "হালকা থিম চালু করুন" : "Switch to light theme")
                : (language === "bn" ? "ডার্ক থিম চালু করুন" : "Switch to dark theme");
            themeButton.setAttribute("aria-label", label);
            themeButton.title = label;
        }
    }

    function applyPreferences() {
        document.body.classList.toggle("dark-admin", dark);
        document.documentElement.lang = language;
        document.title = language === "bn" ? "Civic Fix | অ্যাডমিন ড্যাশবোর্ড" : "Civic Fix | Admin Dashboard";
        translateSubtree(document.body);
        updateToggleLabels();
        window.civicAdminLanguage = language;
    }

    languageButton?.addEventListener("click", () => {
        language = language === "en" ? "bn" : "en";
        localStorage.setItem("civicfix-admin-language", language);
        applyPreferences();
        window.dispatchEvent(new CustomEvent("civic-admin-language-change"));
    });

    themeButton?.addEventListener("click", () => {
        dark = !dark;
        localStorage.setItem("civicfix-admin-theme", dark ? "dark" : "light");
        applyPreferences();
    });

    const observer = new MutationObserver(mutations => {
        for (const mutation of mutations) {
            if (mutation.type === "characterData") translateTextNode(mutation.target);
            for (const node of mutation.addedNodes || []) translateSubtree(node);
        }
    });
    observer.observe(document.body, { childList: true, characterData: true, subtree: true });
    applyPreferences();
})();
