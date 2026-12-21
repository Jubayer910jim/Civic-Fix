// Apply the saved admin theme before stylesheets render, without inline JavaScript.
try {
    const savedTheme = localStorage.getItem("civicFixTheme");
    const legacyTheme = localStorage.getItem("civicfix-admin-theme");
    const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;

    if (savedTheme === "dark" || (!savedTheme && legacyTheme === "dark") || (!savedTheme && !legacyTheme && prefersDark)) {
        document.documentElement.dataset.civicfixTheme = "dark";
    }
} catch (_error) {
    // Theme preference is optional; the page can load with its default theme.
}
