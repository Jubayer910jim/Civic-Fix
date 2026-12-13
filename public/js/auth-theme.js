(() => {
    const button = document.getElementById("authThemeToggle");
    const key = "civicFixTheme";
    let theme = localStorage.getItem(key) ||
        (window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light");

    function applyTheme() {
        const dark = theme === "dark";
        document.documentElement.dataset.civicfixTheme = theme;
        document.body.classList.toggle("dark-mode", dark);
        if (!button) return;
        button.textContent = dark ? "☀" : "☾";
        const label = dark ? "Switch to light mode" : "Switch to dark mode";
        button.setAttribute("aria-label", label);
        button.setAttribute("aria-pressed", dark ? "true" : "false");
        button.title = label;
    }

    applyTheme();
    button?.addEventListener("click", () => {
        theme = theme === "dark" ? "light" : "dark";
        localStorage.setItem(key, theme);
        applyTheme();
    });
})();
