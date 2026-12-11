// ==========================================
// CIVIC FIX - LOGIN JAVASCRIPT
// Citizen + Admin Login
// ==========================================


// ==========================================
// 1. GET HTML ELEMENTS
// ==========================================

const loginForm =
    document.getElementById("loginForm");

const emailInput =
    document.getElementById("email");

let loginMethod = "email";
let currentLanguage = localStorage.getItem("civicFixLanguage") === "bn" ? "bn" : "en";
let googleLoginInitialized = false;
const loginTranslations = {
    en: {
        back: "← Back to homepage", email: "Email Address", phone: "Bangladesh Phone Number",
        emailPlaceholder: "Enter your email address", password: "Password", passwordPlaceholder: "Enter your password",
        showPassword: "Show password", hidePassword: "Hide password", emailTab: "Email", phoneTab: "Phone",
        signInMethod: "Sign-in method", divider: "OR SIGN IN WITH EMAIL OR PHONE", secure: "Secure access to your account",
        track: "Track and manage community issues", updates: "Stay updated with Civic Fix", footer: "Building better communities together.",
        noteTitle: "Civic Fix Authentication", note: "Use your registered email or phone number and password to access your assigned portal.",
        newHere: "New to Civic Fix?", create: "Create an account", otpTitle: "Verify your sign-in", otpLead: "We sent a 6-digit verification code to",
        otpLabel: "Verification code", otpPlaceholder: "Enter 6-digit code", verify: "Verify and continue", resend: "Resend code",
        citizenTitle: "Your Community. Your Voice.", citizenDesc: "Report community problems, track your complaints, and stay updated about their progress.",
        adminTitle: "Manage Issues. Create Solutions.", adminDesc: "Review community reports, verify AI suggestions, and manage the issue resolution process.",
        institutionTitle: "Turn Reports into Results.", institutionDesc: "Review issues assigned to your institution and keep citizens informed as work progresses.",
        authorityTitle: "See Delays. Drive Accountability.", authorityDesc: "Monitor overdue cases, SLA breaches, citizen feedback and repeated delays across institutions.",
        citizenLogin: "Citizen Login", adminLogin: "Admin Login", citizenSubtitle: "Sign in to access your Citizen Portal.",
        authorityLogin: "Authority Login", authoritySubtitle: "Sign in to access the Authority Oversight Dashboard.",
        adminSubtitle: "Sign in to access the Civic Fix Admin Dashboard.", institutionSubtitle: "Sign in to manage reports assigned to your institution.", authorityTag: "AUTHORITY PORTAL", citizenTag: "CITIZEN PORTAL", adminTag: "ADMIN PORTAL", institutionTag: "INSTITUTION PORTAL",
        institutionLogin: "Institution Login", loginInstitution: "Login as Institution", institutionAccountEmail: "Institution account email", institutionPickerLabel: "Choose your institution", institutionSelectPlaceholder: "Select an institution", loginCitizen: "Login as Citizen", loginAdmin: "Login as Admin", loginAuthority: "Login as Authority", signIn: "Signing in...", loggedIn: "Login successful! Redirecting...",
        enterPhone: "Please enter your phone number.", enterEmail: "Please enter your email address.", enterPassword: "Please enter your password.",
        loginFailed: "Login failed. Check your details and try again.", googleCredential: "Google did not return a sign-in credential.", googleFailed: "Google sign-in failed.",
        otpInvalid: "Enter the 6-digit code from your email.", otpVerify: "Could not verify the code.", otpVerified: "Code verified. Redirecting...", otpResend: "Could not resend the code.",
        forgotLink: "Forgot Password?", backLogin: "← Back to Login", forgotTitle: "Reset your password",
        forgotIntro: "Enter the email address registered to your citizen account. We’ll send a one-time code if it matches an active account.",
        registeredEmail: "Registered email address", sendOtp: "Send OTP", otpSent: "If an active citizen account matches that email, a code will be sent.",
        resetOtpTitle: "Verify your reset code", resetOtpLead: "A 6-digit code was sent to", codeExpiresIn: "Code expires in", otpExpired: "Code expired",
        resetOtpLabel: "6-digit code", resetOtpPlaceholder: "Enter the code", verifyCode: "Verify code", resendOtp: "Resend OTP",
        resendOtpWait: "Resend OTP in", differentEmail: "Use a different email", newPasswordTitle: "Create a new password",
        newPasswordIntro: "Choose a password with at least 10 characters, including a letter and a number.", newPassword: "New password",
        confirmNewPassword: "Confirm new password", resetPassword: "Reset Password", resetSuccessTitle: "Password reset complete",
        resetSuccess: "Your password has been successfully reset!", emailRequired: "Enter a valid email address.", resetOtpInvalid: "Enter the 6-digit code from your email.",
        resetPasswordStrength: "Use 10–128 characters with at least one letter and one number.", resetPasswordMismatch: "The passwords do not match.",
        resetRequestError: "Unable to request a reset code. Please try again.", resetVerifyError: "Unable to verify the code. Check it and try again.",
        resetCompleteError: "Unable to reset your password. Please request a new code and try again.",
        language: "বাংলা"
    },
    bn: {
        back: "← হোমপেজে ফিরে যান", email: "ইমেইল ঠিকানা", phone: "বাংলাদেশের ফোন নম্বর",
        emailPlaceholder: "আপনার ইমেইল ঠিকানা লিখুন", password: "পাসওয়ার্ড", passwordPlaceholder: "আপনার পাসওয়ার্ড লিখুন",
        showPassword: "পাসওয়ার্ড দেখান", hidePassword: "পাসওয়ার্ড লুকান", emailTab: "ইমেইল", phoneTab: "ফোন",
        signInMethod: "লগইনের পদ্ধতি", divider: "অথবা ইমেইল/ফোন দিয়ে লগইন করুন", secure: "আপনার অ্যাকাউন্টে নিরাপদ প্রবেশাধিকার",
        track: "কমিউনিটির সমস্যাগুলো দেখুন ও পরিচালনা করুন", updates: "Civic Fix-এর সর্বশেষ তথ্য জানুন", footer: "একসাথে গড়ি উন্নত কমিউনিটি।",
        noteTitle: "Civic Fix অ্যাকাউন্ট যাচাই", note: "আপনার নির্ধারিত পোর্টালে প্রবেশ করতে নিবন্ধিত ইমেইল বা ফোন নম্বর এবং পাসওয়ার্ড ব্যবহার করুন।",
        newHere: "Civic Fix-এ নতুন?", create: "অ্যাকাউন্ট তৈরি করুন", otpTitle: "লগইন যাচাই করুন", otpLead: "৬ সংখ্যার যাচাইকরণ কোড পাঠানো হয়েছে",
        otpLabel: "যাচাইকরণ কোড", otpPlaceholder: "৬ সংখ্যার কোড লিখুন", verify: "যাচাই করে চালিয়ে যান", resend: "কোড আবার পাঠান",
        citizenTitle: "আপনার কমিউনিটি। আপনার কণ্ঠস্বর।", citizenDesc: "কমিউনিটির সমস্যা জানান, অভিযোগের অগ্রগতি দেখুন এবং সর্বশেষ তথ্য জানুন।",
        adminTitle: "সমস্যা পরিচালনা করুন। সমাধান তৈরি করুন।", adminDesc: "কমিউনিটির প্রতিবেদন পর্যালোচনা, AI পরামর্শ যাচাই এবং সমস্যা সমাধানের প্রক্রিয়া পরিচালনা করুন।",
        institutionTitle: "প্রতিবেদনকে সমাধানে রূপ দিন।", institutionDesc: "আপনার প্রতিষ্ঠানে পাঠানো সমস্যা পর্যালোচনা করুন এবং কাজের অগ্রগতি নাগরিকদের জানান।",
        authorityTitle: "বিলম্ব দেখুন। জবাবদিহি নিশ্চিত করুন।", authorityDesc: "প্রতিষ্ঠানজুড়ে বিলম্বিত প্রতিবেদন, SLA লঙ্ঘন, নাগরিক মতামত ও পুনরাবৃত্ত বিলম্ব পর্যবেক্ষণ করুন।",
        citizenLogin: "নাগরিক লগইন", adminLogin: "অ্যাডমিন লগইন", citizenSubtitle: "আপনার নাগরিক পোর্টালে প্রবেশ করুন।",
        authorityLogin: "কর্তৃপক্ষ লগইন", authoritySubtitle: "কর্তৃপক্ষের তদারকি ড্যাশবোর্ডে প্রবেশ করুন।",
        adminSubtitle: "Civic Fix অ্যাডমিন ড্যাশবোর্ডে প্রবেশ করুন।", institutionSubtitle: "আপনার প্রতিষ্ঠানে বরাদ্দ করা প্রতিবেদন পরিচালনা করতে লগইন করুন।", authorityTag: "কর্তৃপক্ষ পোর্টাল", citizenTag: "নাগরিক পোর্টাল", adminTag: "অ্যাডমিন পোর্টাল", institutionTag: "প্রতিষ্ঠান পোর্টাল",
        institutionLogin: "প্রতিষ্ঠান লগইন", loginInstitution: "প্রতিষ্ঠান হিসেবে লগইন", institutionAccountEmail: "প্রতিষ্ঠানের ইমেইল", institutionPickerLabel: "আপনার প্রতিষ্ঠান নির্বাচন করুন", institutionSelectPlaceholder: "প্রতিষ্ঠান নির্বাচন করুন", loginCitizen: "নাগরিক হিসেবে লগইন", loginAdmin: "অ্যাডমিন হিসেবে লগইন", loginAuthority: "কর্তৃপক্ষ হিসেবে লগইন", signIn: "লগইন হচ্ছে...", loggedIn: "লগইন সফল! পৃষ্ঠায় নেওয়া হচ্ছে...",
        enterPhone: "আপনার ফোন নম্বর লিখুন।", enterEmail: "আপনার ইমেইল ঠিকানা লিখুন।", enterPassword: "আপনার পাসওয়ার্ড লিখুন।",
        loginFailed: "লগইন ব্যর্থ হয়েছে। তথ্য যাচাই করে আবার চেষ্টা করুন।", googleCredential: "Google থেকে লগইন তথ্য পাওয়া যায়নি।", googleFailed: "Google দিয়ে লগইন ব্যর্থ হয়েছে।",
        otpInvalid: "ইমেইলে পাওয়া ৬ সংখ্যার কোডটি লিখুন।", otpVerify: "কোড যাচাই করা যায়নি।", otpVerified: "কোড যাচাই হয়েছে। পৃষ্ঠায় নেওয়া হচ্ছে...", otpResend: "কোড আবার পাঠানো যায়নি।",
        forgotLink: "পাসওয়ার্ড ভুলে গেছেন?", backLogin: "← লগইনে ফিরে যান", forgotTitle: "পাসওয়ার্ড রিসেট করুন",
        forgotIntro: "আপনার নাগরিক অ্যাকাউন্টে নিবন্ধিত ইমেইল ঠিকানা লিখুন। সক্রিয় অ্যাকাউন্ট থাকলে সেখানে একবার ব্যবহারযোগ্য কোড পাঠানো হবে।",
        registeredEmail: "নিবন্ধিত ইমেইল ঠিকানা", sendOtp: "OTP পাঠান", otpSent: "এই ইমেইলে সক্রিয় নাগরিক অ্যাকাউন্ট থাকলে একটি কোড পাঠানো হবে।",
        resetOtpTitle: "রিসেট কোড যাচাই করুন", resetOtpLead: "৬ সংখ্যার কোড পাঠানো হয়েছে", codeExpiresIn: "কোডের মেয়াদ শেষ হবে",
        otpExpired: "কোডের মেয়াদ শেষ হয়েছে", resetOtpLabel: "৬ সংখ্যার কোড", resetOtpPlaceholder: "কোডটি লিখুন", verifyCode: "কোড যাচাই করুন",
        resendOtp: "OTP আবার পাঠান", resendOtpWait: "OTP আবার পাঠানো যাবে", differentEmail: "অন্য ইমেইল ব্যবহার করুন",
        newPasswordTitle: "নতুন পাসওয়ার্ড তৈরি করুন", newPasswordIntro: "কমপক্ষে ১০ অক্ষরের পাসওয়ার্ড দিন, যাতে অন্তত একটি বর্ণ ও একটি সংখ্যা থাকে।",
        newPassword: "নতুন পাসওয়ার্ড", confirmNewPassword: "নতুন পাসওয়ার্ড নিশ্চিত করুন", resetPassword: "পাসওয়ার্ড রিসেট করুন",
        resetSuccessTitle: "পাসওয়ার্ড রিসেট সম্পন্ন", resetSuccess: "আপনার পাসওয়ার্ড সফলভাবে রিসেট হয়েছে!",
        emailRequired: "সঠিক ইমেইল ঠিকানা লিখুন।", resetOtpInvalid: "ইমেইলে পাঠানো ৬ সংখ্যার কোডটি লিখুন।",
        resetPasswordStrength: "১০–১২৮ অক্ষরের পাসওয়ার্ড দিন, যাতে অন্তত একটি বর্ণ ও একটি সংখ্যা থাকে।",
        resetPasswordMismatch: "দুটি পাসওয়ার্ড মেলেনি।", resetRequestError: "রিসেট কোডের অনুরোধ করা যায়নি। আবার চেষ্টা করুন।",
        resetVerifyError: "কোড যাচাই করা যায়নি। কোডটি দেখে আবার চেষ্টা করুন।", resetCompleteError: "পাসওয়ার্ড রিসেট করা যায়নি। নতুন কোড চেয়ে আবার চেষ্টা করুন।",
        language: "English"
    }
};
const t = key => loginTranslations[currentLanguage][key] || loginTranslations.en[key] || key;
const emailTab = document.getElementById("loginEmailTab");
const phoneTab = document.getElementById("loginPhoneTab");
const identifierLabel = document.getElementById("identifierLabel");
const phonePrefix = document.getElementById("phonePrefix");
const methodToggle = document.getElementById("loginMethodToggle");
const googleLoginSection = document.getElementById("googleLoginSection");
const googleLoginButton = document.getElementById("googleLoginButton");
const loginOtpView = document.getElementById("loginOtpView");
const loginOtpForm = document.getElementById("loginOtpForm");
const loginOtpInput = document.getElementById("loginOtp");
const loginOtpMessage = document.getElementById("loginOtpMessage");
const loginOtpDestination = document.getElementById("loginOtpDestination");
const verifyLoginOtpButton = document.getElementById("verifyLoginOtpButton");
const resendLoginOtpButton = document.getElementById("resendLoginOtpButton");
const forgotPasswordLink = document.getElementById("forgotPasswordLink");
const forgotPasswordView = document.getElementById("forgotPasswordView");
const forgotPasswordRequestForm = document.getElementById("forgotPasswordRequestForm");
const forgotPasswordOtpForm = document.getElementById("forgotPasswordOtpForm");
const newPasswordForm = document.getElementById("newPasswordForm");
const forgotPasswordEmail = document.getElementById("forgotPasswordEmail");
const forgotPasswordOtp = document.getElementById("forgotPasswordOtp");
const forgotOtpMessage = document.getElementById("forgotOtpMessage");
const forgotPasswordMessage = document.getElementById("forgotPasswordMessage");
const newPasswordMessage = document.getElementById("newPasswordMessage");
const resendPasswordResetOtpButton = document.getElementById("resendPasswordResetOtpButton");
let passwordResetEmail = "";
let forgotOtpExpiresAt = 0;
let forgotOtpResendAt = 0;
let forgotOtpCountdownTimer = null;

const passwordInput =
    document.getElementById("password");

const togglePassword =
    document.getElementById("togglePassword");

const loginButton =
    document.getElementById("loginButton");

const loginButtonText =
    document.getElementById("loginButtonText");

const loginMessage =
    document.getElementById("loginMessage");

const loginTitle =
    document.getElementById("loginTitle");

const loginSubtitle =
    document.getElementById("loginSubtitle");

const loginPortalIcon =
    document.getElementById("loginPortalIcon");

const portalTag =
    document.getElementById("portalTag");

const portalTitle =
    document.getElementById("portalTitle");

const portalDescription =
    document.getElementById("portalDescription");


// ==========================================
// 2. GET ROLE FROM URL
// ==========================================

// Example:
// login.html?role=citizen
// login.html?role=admin

const urlParameters =
    new URLSearchParams(window.location.search);
let selectedInstitutionKey = "";


let selectedRole =
    urlParameters.get("role");


// Only allow current supported roles

if (
    selectedRole !== "citizen" &&
    selectedRole !== "admin" &&
    selectedRole !== "authority" &&
    selectedRole !== "institution"
) {

    // Default role
    selectedRole = "citizen";

}


// ==========================================
// 3. UPDATE PAGE FOR ROLE
// ==========================================

function setupPortalDesign() {


    // ==========================================
    // CITIZEN LOGIN
    // ==========================================

    if (selectedRole === "citizen") {


        document.title =
            "Citizen Login | Civic Fix";


        loginPortalIcon.textContent =
            "👤";


        loginTitle.textContent =
            "Citizen Login";


        loginSubtitle.textContent =
            "Sign in to access your Citizen Portal.";


        portalTag.textContent =
            "CITIZEN PORTAL";


        portalTitle.textContent =
            "Your Community. Your Voice.";


        portalDescription.textContent =
            "Report community problems, track your complaints, and stay updated about their progress.";


        loginButtonText.textContent =
            "Login as Citizen";
        methodToggle.hidden = false;
        googleLoginSection.hidden = false;

    }


    // ==========================================
    // ADMIN LOGIN
    // ==========================================

    else if (selectedRole === "admin") {


        document.title =
            "Admin Login | Civic Fix";


        loginPortalIcon.textContent =
            "🛡️";


        loginTitle.textContent =
            "Admin Login";


        loginSubtitle.textContent =
            "Sign in to access the Civic Fix Admin Dashboard.";


        portalTag.textContent =
            "ADMIN PORTAL";


        portalTitle.textContent =
            "Manage Issues. Create Solutions.";


        portalDescription.textContent =
            "Review community reports, verify AI suggestions, and manage the issue resolution process.";


        loginButtonText.textContent =
            "Login as Admin";
        methodToggle.hidden = true;
        googleLoginSection.hidden = true;

    }

    else if (selectedRole === "institution") {
        document.title = "Institution Login | Civic Fix";
        loginPortalIcon.textContent = "▣";
        loginTitle.textContent = t("institutionLogin");
        loginSubtitle.textContent = t("institutionSubtitle");
        portalTag.textContent = t("institutionTag");
        portalTitle.textContent = t("institutionTitle");
        portalDescription.textContent = t("institutionDesc");
        loginButtonText.textContent = t("loginInstitution");
        methodToggle.hidden = true;
        googleLoginSection.hidden = true;
        document.getElementById("institutionPickerGroup").hidden = false;
        emailInput.readOnly = true;
        emailInput.value = "";
        emailInput.placeholder = t("institutionSelectPlaceholder");
        document.getElementById("institutionPickerLabel").textContent = t("institutionPickerLabel");
    }
    else if (selectedRole === "authority") {
        document.title = currentLanguage === "bn" ? "কর্তৃপক্ষ লগইন | Civic Fix" : "Authority Login | Civic Fix";
        loginPortalIcon.textContent = "⚖";
        loginTitle.textContent = t("authorityLogin");
        loginSubtitle.textContent = t("authoritySubtitle");
        portalTag.textContent = t("authorityTag");
        portalTitle.textContent = t("authorityTitle");
        portalDescription.textContent = t("authorityDesc");
        loginButtonText.textContent = t("loginAuthority");
        methodToggle.hidden = true;
        googleLoginSection.hidden = true;
    }

}


// Run immediately

setupPortalDesign();

function selectInstitution(option) {
    selectedInstitutionKey = option.dataset.institutionKey || "";
    const fixedEmail = option.dataset.institutionEmail || "";
    emailInput.value = fixedEmail;
    emailInput.readOnly = false;
    emailInput.placeholder = t("emailPlaceholder");
    document.getElementById("institutionChoiceName").textContent = option.dataset.institutionName || t("institutionSelectPlaceholder");
    const logo = document.getElementById("institutionChoiceLogo");
    const optionLogo = option.querySelector("img");
    logo.src = optionLogo ? optionLogo.src : "";
    logo.alt = option.dataset.institutionName ? `${option.dataset.institutionName} logo` : "";
    logo.hidden = !logo.src;
    document.getElementById("institutionPickerOptions").hidden = true;
    document.getElementById("institutionPickerTrigger").setAttribute("aria-expanded", "false");
    clearMessage();
}

document.getElementById("institutionPickerTrigger").addEventListener("click", () => {
    const options = document.getElementById("institutionPickerOptions");
    options.hidden = !options.hidden;
    document.getElementById("institutionPickerTrigger").setAttribute("aria-expanded", String(!options.hidden));
});
document.getElementById("institutionPickerOptions").addEventListener("click", event => {
    const option = event.target.closest("[data-institution-key]");
    if (option) selectInstitution(option);
});
document.addEventListener("click", event => {
    const picker = document.getElementById("institutionPicker");
    if (!picker.contains(event.target)) {
        document.getElementById("institutionPickerOptions").hidden = true;
        document.getElementById("institutionPickerTrigger").setAttribute("aria-expanded", "false");
    }
});

function setLoginMethod(method) {
    loginMethod = method;
    const usePhone = method === "phone";

    emailInput.type = usePhone ? "tel" : "email";
    emailInput.name = usePhone ? "phone" : "email";
    emailInput.placeholder = usePhone ? "1712345678" : t("emailPlaceholder");
    emailInput.autocomplete = usePhone ? "tel-national" : "email";
    emailInput.inputMode = usePhone ? "numeric" : "email";
    identifierLabel.textContent = usePhone ? t("phone") : t("email");
    phonePrefix.hidden = !usePhone;
    emailTab.setAttribute("aria-pressed", String(!usePhone));
    phoneTab.setAttribute("aria-pressed", String(usePhone));
    if (selectedRole !== "institution") emailInput.value = "";
    clearMessage();
}

emailTab.addEventListener("click", () => setLoginMethod("email"));
phoneTab.addEventListener("click", () => setLoginMethod("phone"));
setLoginMethod("email");

function applyLoginLanguage() {
    document.documentElement.lang = currentLanguage;
    document.title = selectedRole === "institution" ? t("institutionLogin") + " | Civic Fix" : currentLanguage === "bn" ? (selectedRole === "authority" ? "কর্তৃপক্ষ লগইন | Civic Fix" : "লগইন | Civic Fix") : (selectedRole === "authority" ? "Authority Login | Civic Fix" : selectedRole === "admin" ? "Admin Login | Civic Fix" : "Citizen Login | Civic Fix");
    document.querySelector(".back-link").textContent = t("back");
    document.querySelector(".feature-list .feature-item:nth-child(1) span:last-child").textContent = t("secure");
    document.querySelector(".feature-list .feature-item:nth-child(2) span:last-child").textContent = t("track");
    document.querySelector(".feature-list .feature-item:nth-child(3) span:last-child").textContent = t("updates");
    document.querySelector(".info-footer").textContent = t("footer");
    document.querySelector(".login-auth-divider span").textContent = t("divider");
    emailTab.textContent = t("emailTab"); phoneTab.textContent = t("phoneTab");
    methodToggle.setAttribute("aria-label", t("signInMethod"));
    document.querySelector('label[for="password"]').textContent = t("password");
    passwordInput.placeholder = t("passwordPlaceholder");
    togglePassword.setAttribute("aria-label", passwordInput.type === "password" ? t("showPassword") : t("hidePassword"));
    document.getElementById("loginOtpTitle").textContent = t("otpTitle");
    const otpLead = document.querySelector("#loginOtpView > p");
    otpLead.replaceChildren(document.createTextNode(`${t("otpLead")} `), loginOtpDestination, document.createTextNode("."));
    document.querySelector('label[for="loginOtp"]').textContent = t("otpLabel");
    loginOtpInput.placeholder = t("otpPlaceholder");
    verifyLoginOtpButton.textContent = t("verify"); resendLoginOtpButton.textContent = t("resend");
    document.querySelector(".login-note strong").textContent = t("noteTitle");
    document.querySelector(".login-note p").textContent = t("note");
    const prompt = document.querySelector(".login-register-prompt");
    prompt.hidden = selectedRole !== "citizen";
    prompt.firstChild.textContent = `${t("newHere")} `;
    prompt.querySelector("a").textContent = t("create");
    forgotPasswordLink.hidden = selectedRole !== "citizen";
    forgotPasswordLink.textContent = t("forgotLink");
    document.getElementById("forgotBackToLogin").textContent = t("backLogin");
    document.getElementById("forgotPasswordTitle").textContent = t("forgotTitle");
    document.getElementById("forgotPasswordIntro").textContent = t("forgotIntro");
    document.getElementById("forgotPasswordEmailLabel").textContent = t("registeredEmail");
    document.getElementById("sendPasswordResetOtpButton").textContent = t("sendOtp");
    document.getElementById("forgotOtpTitle").textContent = t("resetOtpTitle");
    document.getElementById("forgotOtpLead").replaceChildren(document.createTextNode(`${t("resetOtpLead")} `), document.getElementById("forgotOtpDestination"), document.createTextNode("."));
    document.getElementById("forgotOtpCountdownLabel").textContent = t("codeExpiresIn");
    document.getElementById("forgotPasswordOtpLabel").textContent = t("resetOtpLabel");
    document.getElementById("forgotPasswordOtp").placeholder = t("resetOtpPlaceholder");
    document.getElementById("verifyPasswordResetOtpButton").textContent = t("verifyCode");
    document.getElementById("changePasswordResetEmail").textContent = t("differentEmail");
    document.getElementById("newPasswordTitle").textContent = t("newPasswordTitle");
    document.getElementById("newPasswordIntro").textContent = t("newPasswordIntro");
    document.getElementById("newPasswordLabel").textContent = t("newPassword");
    document.getElementById("confirmNewPasswordLabel").textContent = t("confirmNewPassword");
    document.getElementById("resetPasswordButton").textContent = t("resetPassword");
    document.getElementById("passwordResetSuccessTitle").textContent = t("resetSuccessTitle");
    document.getElementById("passwordResetSuccessMessage").textContent = t("resetSuccess");
    document.getElementById("forgotSuccessBackToLogin").textContent = t("backLogin");
    ["toggleNewPassword", "toggleConfirmNewPassword"].forEach(id => {
        const button = document.getElementById(id);
        button.setAttribute("aria-label", button.previousElementSibling.type === "password" ? t("showPassword") : t("hidePassword"));
    });
    updateForgotOtpCountdown();
    const roleText = selectedRole === "admin" ? "admin" : selectedRole === "authority" ? "authority" : selectedRole === "institution" ? "institution" : "citizen";
    portalTag.textContent = t(`${roleText}Tag`);
    portalTitle.textContent = t(`${roleText}Title`);
    portalDescription.textContent = t(`${roleText}Desc`);
    loginTitle.textContent = t(roleText === "institution" ? "institutionLogin" : `${roleText}Login`);
    loginSubtitle.textContent = t(`${roleText}Subtitle`);
    loginButtonText.textContent = t(`login${roleText[0].toUpperCase()}${roleText.slice(1)}`);
    document.getElementById("languageToggle").textContent = t("language");
    document.getElementById("languageToggle").setAttribute("aria-label", currentLanguage === "en" ? "Switch language to Bangla" : "Switch language to English");
    setLoginMethod(loginMethod);
    if (selectedRole === "institution") {
        identifierLabel.textContent = t("institutionAccountEmail");
        document.getElementById("institutionPickerLabel").textContent = t("institutionPickerLabel");
    }
    renderGoogleLoginButton();
}

document.getElementById("languageToggle").addEventListener("click", () => {
    currentLanguage = currentLanguage === "en" ? "bn" : "en";
    localStorage.setItem("civicFixLanguage", currentLanguage);
    applyLoginLanguage();
});
applyLoginLanguage();


function setForgotPasswordStep(step) {
    forgotPasswordView.querySelectorAll("[data-forgot-step]").forEach(panel => panel.hidden = panel.dataset.forgotStep !== step);
    document.getElementById("forgotBackToLogin").hidden = step === "success";
}

function showForgotFlowMessage(element, message, type = "error") {
    element.textContent = message;
    element.className = `login-message show ${type}`;
}

function maskEmailAddress(email) {
    const [name, domain] = String(email || "").split("@");
    return name && domain ? `${name[0]}${"•".repeat(Math.min(Math.max(name.length - 1, 3), 8))}@${domain}` : email;
}

function updateForgotOtpCountdown() {
    if (!resendPasswordResetOtpButton) return;
    const now = Date.now();
    const expiresIn = Math.max(0, Math.ceil((forgotOtpExpiresAt - now) / 1000));
    const resendIn = Math.max(0, Math.ceil((forgotOtpResendAt - now) / 1000));
    const displaySeconds = seconds => `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
    document.getElementById("forgotOtpCountdown").textContent = expiresIn ? displaySeconds(expiresIn) : t("otpExpired");
    resendPasswordResetOtpButton.disabled = resendIn > 0;
    resendPasswordResetOtpButton.textContent = resendIn > 0 ? `${t("resendOtpWait")} ${resendIn}s` : t("resendOtp");
    document.getElementById("verifyPasswordResetOtpButton").disabled = expiresIn === 0;
}

function startForgotOtpCountdown(expiresInSeconds = 300, resendInSeconds = 60) {
    window.clearInterval(forgotOtpCountdownTimer);
    forgotOtpExpiresAt = Date.now() + Math.max(1, Number(expiresInSeconds) || 300) * 1000;
    forgotOtpResendAt = Date.now() + Math.max(0, Number(resendInSeconds) || 0) * 1000;
    updateForgotOtpCountdown();
    forgotOtpCountdownTimer = window.setInterval(updateForgotOtpCountdown, 1000);
}

function showLoginAfterPasswordReset() {
    window.clearInterval(forgotOtpCountdownTimer);
    forgotPasswordView.hidden = true;
    loginForm.hidden = false;
    loginOtpView.hidden = true;
    googleLoginSection.hidden = selectedRole !== "citizen";
    document.getElementById("loginNote").hidden = false;
    document.getElementById("loginRegisterPrompt").hidden = selectedRole !== "citizen";
    forgotPasswordLink.hidden = selectedRole !== "citizen";
    if (passwordResetEmail) {
        setLoginMethod("email");
        emailInput.value = passwordResetEmail;
    }
    passwordInput.value = "";
    passwordInput.focus();
}

forgotPasswordLink.addEventListener("click", () => {
    if (selectedRole !== "citizen") return;
    passwordResetEmail = loginMethod === "email" ? emailInput.value.trim() : "";
    forgotPasswordEmail.value = passwordResetEmail;
    loginForm.hidden = true;
    googleLoginSection.hidden = true;
    loginOtpView.hidden = true;
    document.getElementById("loginNote").hidden = true;
    document.getElementById("loginRegisterPrompt").hidden = true;
    forgotPasswordView.hidden = false;
    setForgotPasswordStep("request");
    forgotPasswordMessage.className = "login-message";
    forgotPasswordEmail.focus();
});

document.getElementById("forgotBackToLogin").addEventListener("click", showLoginAfterPasswordReset);
document.getElementById("forgotSuccessBackToLogin").addEventListener("click", showLoginAfterPasswordReset);
document.getElementById("changePasswordResetEmail").addEventListener("click", () => {
    forgotPasswordEmail.value = passwordResetEmail;
    forgotOtpMessage.className = "login-message";
    setForgotPasswordStep("request");
    forgotPasswordEmail.focus();
});

forgotPasswordRequestForm.addEventListener("submit", async event => {
    event.preventDefault();
    if (document.getElementById("sendPasswordResetOtpButton").disabled) return;
    const email = forgotPasswordEmail.value.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        showForgotFlowMessage(forgotPasswordMessage, t("emailRequired"));
        forgotPasswordEmail.focus();
        return;
    }
    const button = document.getElementById("sendPasswordResetOtpButton");
    button.disabled = true;
    forgotPasswordMessage.className = "login-message";
    try {
        const response = await fetch("/api/auth/password-reset/request", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify({ email }) });
        const data = await response.json().catch(() => ({}));
        if (!response.ok || !data.success) throw new Error(data.message || t("resetRequestError"));
        passwordResetEmail = email;
        document.getElementById("forgotOtpDestination").textContent = maskEmailAddress(email);
        forgotPasswordOtp.value = "";
        showForgotFlowMessage(forgotOtpMessage, t("otpSent"), "success");
        setForgotPasswordStep("otp");
        startForgotOtpCountdown(data.expiresInSeconds, data.resendInSeconds);
        forgotPasswordOtp.focus();
    } catch (error) {
        showForgotFlowMessage(forgotPasswordMessage, currentLanguage === "bn" ? t("resetRequestError") : (error.message || t("resetRequestError")));
    } finally { button.disabled = false; }
});

resendPasswordResetOtpButton.addEventListener("click", async () => {
    if (resendPasswordResetOtpButton.disabled || !passwordResetEmail) return;
    resendPasswordResetOtpButton.disabled = true;
    try {
        const response = await fetch("/api/auth/password-reset/request", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify({ email: passwordResetEmail }) });
        const data = await response.json().catch(() => ({}));
        if (!response.ok || !data.success) throw new Error(data.message || t("resetRequestError"));
        forgotPasswordOtp.value = "";
        showForgotFlowMessage(forgotOtpMessage, t("otpSent"), "success");
        startForgotOtpCountdown(data.expiresInSeconds, data.resendInSeconds);
        forgotPasswordOtp.focus();
    } catch (error) {
        showForgotFlowMessage(forgotOtpMessage, currentLanguage === "bn" ? t("resetRequestError") : (error.message || t("resetRequestError")));
        updateForgotOtpCountdown();
    }
});

forgotPasswordOtpForm.addEventListener("submit", async event => {
    event.preventDefault();
    if (document.getElementById("verifyPasswordResetOtpButton").disabled) return;
    const otp = forgotPasswordOtp.value.trim();
    if (!/^[0-9]{6}$/.test(otp)) {
        showForgotFlowMessage(forgotOtpMessage, t("resetOtpInvalid"));
        forgotPasswordOtp.focus();
        return;
    }
    const button = document.getElementById("verifyPasswordResetOtpButton");
    button.disabled = true;
    try {
        const response = await fetch("/api/auth/password-reset/verify", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify({ otp }) });
        const data = await response.json().catch(() => ({}));
        if (!response.ok || !data.success) throw new Error(data.message || t("resetVerifyError"));
        window.clearInterval(forgotOtpCountdownTimer);
        newPasswordMessage.className = "login-message";
        setForgotPasswordStep("password");
        document.getElementById("newPassword").focus();
    } catch (error) {
        showForgotFlowMessage(forgotOtpMessage, currentLanguage === "bn" ? t("resetVerifyError") : (error.message || t("resetVerifyError")));
    } finally { button.disabled = Date.now() >= forgotOtpExpiresAt; }
});

function toggleResetPasswordVisibility(inputId, button) {
    const input = document.getElementById(inputId);
    input.type = input.type === "password" ? "text" : "password";
    button.textContent = input.type === "password" ? "👁" : "🙈";
    button.setAttribute("aria-label", input.type === "password" ? t("showPassword") : t("hidePassword"));
}
document.getElementById("toggleNewPassword").addEventListener("click", event => toggleResetPasswordVisibility("newPassword", event.currentTarget));
document.getElementById("toggleConfirmNewPassword").addEventListener("click", event => toggleResetPasswordVisibility("confirmNewPassword", event.currentTarget));

newPasswordForm.addEventListener("submit", async event => {
    event.preventDefault();
    const password = document.getElementById("newPassword").value;
    const confirmPassword = document.getElementById("confirmNewPassword").value;
    if (password.length < 10 || password.length > 128 || !/\p{L}/u.test(password) || !/\p{N}/u.test(password)) {
        showForgotFlowMessage(newPasswordMessage, t("resetPasswordStrength"));
        return;
    }
    if (password !== confirmPassword) {
        showForgotFlowMessage(newPasswordMessage, t("resetPasswordMismatch"));
        document.getElementById("confirmNewPassword").focus();
        return;
    }
    const button = document.getElementById("resetPasswordButton");
    button.disabled = true;
    try {
        const response = await fetch("/api/auth/password-reset/complete", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify({ password, confirmPassword }) });
        const data = await response.json().catch(() => ({}));
        if (!response.ok || !data.success) throw new Error(data.message || t("resetCompleteError"));
        newPasswordForm.reset();
        ["newPassword", "confirmNewPassword"].forEach(id => {
            const input = document.getElementById(id);
            const button = document.getElementById(id === "newPassword" ? "toggleNewPassword" : "toggleConfirmNewPassword");
            input.type = "password";
            button.textContent = "👁";
            button.setAttribute("aria-label", t("showPassword"));
        });
        setForgotPasswordStep("success");
        document.getElementById("forgotSuccessBackToLogin").focus();
    } catch (error) {
        showForgotFlowMessage(newPasswordMessage, currentLanguage === "bn" ? t("resetCompleteError") : (error.message || t("resetCompleteError")));
    } finally { button.disabled = false; }
});


// ==========================================
// 4. SHOW / HIDE PASSWORD
// ==========================================

togglePassword.addEventListener(
    "click",
    function () {


        if (
            passwordInput.type === "password"
        ) {


            passwordInput.type = "text";


            togglePassword.textContent =
                "🙈";


            togglePassword.setAttribute(
                "aria-label",
                "Hide password"
            );

        }


        else {


            passwordInput.type = "password";


            togglePassword.textContent =
                "👁";


            togglePassword.setAttribute(
                "aria-label",
                "Show password"
            );

        }


    }
);


// ==========================================
// 5. SHOW LOGIN MESSAGE
// ==========================================

function showMessage(
    message,
    type = "error"
) {


    loginMessage.textContent =
        message;


    loginMessage.className =
        "login-message show " + type;

}


// ==========================================
// 6. CLEAR MESSAGE
// ==========================================

function clearMessage() {


    loginMessage.textContent =
        "";


    loginMessage.className =
        "login-message";

}


// ==========================================
// 7. LOGIN FORM
// ==========================================

loginForm.addEventListener(
    "submit",
    async function (event) {


        // Stop normal form submission

        event.preventDefault();


        // Clear previous message

        clearMessage();


        // Get values

        const identifier =
            emailInput.value.trim();


        const password =
            passwordInput.value;


        // ==========================================
        // VALIDATION
        // ==========================================

        if (selectedRole === "institution" && !selectedInstitutionKey) {
            showMessage(t("institutionPickerLabel"));
            document.getElementById("institutionPickerTrigger").focus();
            return;
        }

        if (!identifier) {


            showMessage(
                loginMethod === "phone" ? "Please enter your phone number." : "Please enter your email address."
            );


            emailInput.focus();

            return;

        }

        if (!password) {


            showMessage(
                "Please enter your password."
            );


            passwordInput.focus();

            return;

        }


        // ==========================================
        // DISABLE BUTTON
        // ==========================================

        const originalButtonText =
            loginButtonText.textContent;


        loginButton.disabled = true;


        loginButtonText.textContent =
            "Signing in...";


        try {


            // ==========================================
            // SEND LOGIN REQUEST
            // ==========================================

            const response =
                await fetch(
                    "/api/auth/login",
                    {

                        method: "POST",

                        headers: {
                            "Content-Type":
                                "application/json"
                        },

                        body:
                            JSON.stringify({
                                ...(loginMethod === "phone" ? { phone: identifier, method: "phone" } : { email: identifier, method: "email" }),
                                password: password,
                                role: selectedRole,
                                institutionKey: selectedRole === "institution" ? selectedInstitutionKey : undefined
                            })

                    }
                );


            // ==========================================
            // GET RESPONSE
            // ==========================================

            const data =
                await response.json();


            // ==========================================
            // LOGIN FAILED
            // ==========================================

            if (
                !response.ok ||
                !data.success
            ) {


                throw new Error(
                    data.message ||
                    "Login failed."
                );

            }


            // ==========================================
            // LOGIN SUCCESS
            // ==========================================

            showMessage(
                "Login successful! Redirecting...",
                "success"
            );


            // ==========================================
            // REDIRECT CITIZEN
            // ==========================================

            if (
                data.user.role === "citizen"
            ) {


                window.setTimeout(
                    function () {


                        window.location.href =
                            "/citizen.html";


                    },
                    600
                );

            }


            // ==========================================
            // REDIRECT ADMIN
            // ==========================================

            else if (
                data.user.role === "admin"
            ) {


                window.setTimeout(
                    function () {


                        window.location.href =
                            "/admin.html";


                    },
                    600
                );

            }

            else if (data.user.role === "institution") {
                window.setTimeout(function () {
                    window.location.href = "/institution.html";
                }, 600);
            }
            else if (data.user.role === "authority") {
                window.setTimeout(function () {
                    window.location.href = "/authority.html";
                }, 600);
            }


        }


        // ==========================================
        // ERROR
        // ==========================================

        catch (error) {


            console.error(
                "Login error:",
                error
            );


            showMessage(
                error.message ||
                "Unable to login. Please try again."
            );

        }


        // ==========================================
        // ENABLE BUTTON
        // ==========================================

        finally {


            loginButton.disabled =
                false;


            loginButtonText.textContent =
                originalButtonText;

        }


    }
);

// ==========================================
// GOOGLE SIGN-IN WITH EMAIL OTP
// ==========================================

function showLoginOtpMessage(message, type = "error") {
    loginOtpMessage.textContent = message;
    loginOtpMessage.className = "login-message show " + type;
}

async function handleGoogleLoginCredential(response) {
    clearMessage();
    if (!response || !response.credential) {
        showMessage(t("googleCredential"));
        return;
    }

    googleLoginButton.style.pointerEvents = "none";
    try {
        const result = await fetch("/api/auth/google", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "include",
            body: JSON.stringify({ credential: response.credential })
        });
        const data = await result.json();
        if (!result.ok || !data.success) {
            throw new Error(currentLanguage === "bn" ? t("googleFailed") : (data.message || t("googleFailed")));
        }

        if (data.otpRequired) {
            loginOtpDestination.textContent = data.destination || "your Google account email";
            loginForm.hidden = true;
            googleLoginSection.hidden = true;
            loginOtpView.hidden = false;
            loginOtpInput.focus();
            showLoginOtpMessage(data.message || "Enter the verification code sent to your email.", "success");
            return;
        }

        window.location.href = data.redirect || "/citizen.html";
    } catch (error) {
        showMessage(currentLanguage === "bn" ? t("googleFailed") : (error.message || t("googleFailed")));
        googleLoginButton.style.pointerEvents = "";
    }
}

function renderGoogleLoginButton() {
    if (!googleLoginInitialized || selectedRole !== "citizen" || !window.google?.accounts?.id) return;
    googleLoginButton.replaceChildren();
    window.google.accounts.id.renderButton(
        googleLoginButton,
        { theme: "outline", size: "large", text: "continue_with", shape: "rectangular", width: 320, locale: currentLanguage }
    );
}

async function initializeGoogleLogin() {
    if (selectedRole !== "citizen") return;
    if (!window.google || !window.google.accounts || !window.google.accounts.id) {
        window.setTimeout(initializeGoogleLogin, 150);
        return;
    }
    try {
        const response = await fetch("/api/auth/google/config", { credentials: "same-origin" });
        const config = await response.json().catch(() => ({}));
        if (!response.ok || !config.success || !config.clientId) {
            throw new Error(config.message || "Google sign-in is not configured on the server.");
        }
        window.google.accounts.id.initialize({
            client_id: config.clientId,
            callback: handleGoogleLoginCredential
        });
        googleLoginInitialized = true;
        renderGoogleLoginButton();
    } catch (error) {
        showMessage(error.message || t("googleFailed"));
    }
}

initializeGoogleLogin();

loginOtpForm.addEventListener("submit", async event => {
    event.preventDefault();
    loginOtpMessage.textContent = "";
    loginOtpMessage.className = "login-message";

    const otp = loginOtpInput.value.trim();
    if (!/^[0-9]{6}$/.test(otp)) {
        showLoginOtpMessage(t("otpInvalid"));
        loginOtpInput.focus();
        return;
    }

    verifyLoginOtpButton.disabled = true;
    try {
        const result = await fetch("/api/auth/verify-otp", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "include",
            body: JSON.stringify({ otp, method: "email" })
        });
        const data = await result.json();
        if (!result.ok || !data.success) {
            throw new Error(currentLanguage === "bn" ? t("otpVerify") : (data.message || t("otpVerify")));
        }
        showLoginOtpMessage(t("otpVerified"), "success");
        window.location.href = data.redirect || "/citizen.html";
    } catch (error) {
        showLoginOtpMessage(currentLanguage === "bn" ? t("otpVerify") : (error.message || t("otpVerify")));
    } finally {
        verifyLoginOtpButton.disabled = false;
    }
});

resendLoginOtpButton.addEventListener("click", async () => {
    resendLoginOtpButton.disabled = true;
    try {
        const result = await fetch("/api/auth/resend-otp", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "include",
            body: JSON.stringify({ method: "email" })
        });
        const data = await result.json();
        if (!result.ok || !data.success) {
            throw new Error(currentLanguage === "bn" ? t("otpResend") : (data.message || t("otpResend")));
        }
        showLoginOtpMessage(data.message || "A new code was sent.", "success");
    } catch (error) {
        showLoginOtpMessage(currentLanguage === "bn" ? t("otpResend") : (error.message || t("otpResend")));
    } finally {
        resendLoginOtpButton.disabled = false;
    }
});


// ==========================================
// END OF LOGIN JAVASCRIPT
// ==========================================
