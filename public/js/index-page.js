const currentYearElement = document.getElementById("currentYear");

if (currentYearElement) {
    currentYearElement.textContent = new Date().getFullYear();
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
