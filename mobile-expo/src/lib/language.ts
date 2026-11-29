export type Language = "en" | "bn";

const copy = {
  en: {
    app: "Civic Fix", citizen: "Citizen portal", welcome: "Welcome back", login: "Sign in", register: "Create account",
    landingEyebrow: "A BETTER CITY STARTS TOGETHER", landingTitle: "Your city.\nYour voice.", landingCopy: "Spot a problem, share it with your community, and help make your neighborhood better.", landingQuote: "A city grows kinder when neighbors care.", landingQuoteBy: "A thought for our community", landingSignIn: "Sign in", landingSignUp: "Create your account", landingThemeDark: "Dark theme", landingThemeLight: "Light theme", backHome: "Back to welcome page", landingFoot: "Small actions. Stronger communities.",
    notifications: "Notifications", notificationsEmpty: "You're all caught up.", markAllRead: "Mark all read", reportUpdateTitle: "Report update", reportSubmittedTitle: "Report submitted", reportSubmittedBody: "Your report {code} is now on its way.", pushBuildNeeded: "Push alerts need an Expo development build and project setup.",
    email: "Email", phone: "Phone", password: "Password", fullName: "Full name", city: "City / area", signOut: "Sign out",
    home: "Home", report: "New report", reports: "My reports", nearby: "Nearby", profile: "Profile", leaderboard: "Leaderboard",
    total: "Total reports", inProgress: "In progress", resolved: "Resolved", recent: "Recent reports", viewAll: "View all",
    title: "Issue title", category: "Category", description: "Describe the issue", location: "Location / address",
    useLocation: "Use my location", addPhotos: "Add photos", submit: "Submit report", pending: "Submitted", emptyReports: "No reports yet",
    radius: "Radius", comments: "Comments", addComment: "Write a comment", send: "Send", save: "Save changes", refresh: "Refresh",
    noNearby: "No nearby reports found. Try a wider radius.", points: "Points", rank: "Rank", language: "বাংলা", passwordHint: "At least 8 characters",
    otp: "Verification code", resend: "Resend code", verify: "Verify", changeMode: "Already have an account? Sign in", needAccount: "New to Civic Fix? Create an account",
    emailOtpNote: "Enter the 6-digit code sent to your email.", forgot: "Enter your email or phone and password to continue.", profileSaved: "Profile updated.", reportSent: "Your report was submitted.",
    loading: "Loading…", cancel: "Cancel", adminOnly: "This account is not a citizen account.", leaderboardIntro: "Earn 10 points for each report accepted for action or resolved.",
    confirmPassword: "Confirm password", passwordRule: "Password must contain at least 8 characters.", backToRegistration: "Back to registration",
    nameRequired: "Enter your full name (at least 2 characters).", invalidEmail: "Enter a valid email address.", invalidPhone: "Enter a valid Bangladesh mobile number.", passwordShort: "Password must contain at least 8 characters.", passwordMismatch: "The passwords do not match.", credentialsRequired: "Enter your email or phone number and password."
  },
  bn: {
    app: "সিভিক ফিক্স", citizen: "নাগরিক পোর্টাল", welcome: "আবার স্বাগতম", login: "সাইন ইন", register: "অ্যাকাউন্ট তৈরি করুন",
    landingEyebrow: "একসাথে গড়ি সুন্দর শহর", landingTitle: "আপনার শহর।\nআপনার কণ্ঠস্বর।", landingCopy: "সমস্যা জানান, প্রতিবেশীদের সঙ্গে যুক্ত হোন, আর নিজের এলাকাকে আরও সুন্দর করে তুলতে সাহায্য করুন।", landingQuote: "প্রতিবেশীরা যত্ন নিলে শহর আরও সুন্দর হয়।", landingQuoteBy: "আমাদের সবার জন্য একটি কথা", landingSignIn: "সাইন ইন", landingSignUp: "অ্যাকাউন্ট তৈরি করুন", landingThemeDark: "ডার্ক থিম", landingThemeLight: "লাইট থিম", backHome: "স্বাগতম পাতায় ফিরুন", landingFoot: "ছোট উদ্যোগ। আরও শক্তিশালী সমাজ।",
    notifications: "বিজ্ঞপ্তি", notificationsEmpty: "সব আপডেট দেখা হয়েছে।", markAllRead: "সব পড়া হয়েছে", reportUpdateTitle: "প্রতিবেদনের আপডেট", reportSubmittedTitle: "প্রতিবেদন জমা হয়েছে", reportSubmittedBody: "আপনার প্রতিবেদন {code} সফলভাবে জমা হয়েছে।", pushBuildNeeded: "পুশ বিজ্ঞপ্তির জন্য Expo development build ও project setup লাগবে।",
    email: "ইমেইল", phone: "ফোন", password: "পাসওয়ার্ড", fullName: "পুরো নাম", city: "শহর / এলাকা", signOut: "সাইন আউট",
    home: "হোম", report: "নতুন প্রতিবেদন", reports: "আমার প্রতিবেদন", nearby: "কাছাকাছি", profile: "প্রোফাইল", leaderboard: "লিডারবোর্ড",
    total: "মোট প্রতিবেদন", inProgress: "চলমান", resolved: "সমাধান হয়েছে", recent: "সাম্প্রতিক প্রতিবেদন", viewAll: "সব দেখুন",
    title: "সমস্যার শিরোনাম", category: "বিভাগ", description: "সমস্যাটি বর্ণনা করুন", location: "অবস্থান / ঠিকানা",
    useLocation: "আমার অবস্থান ব্যবহার করুন", addPhotos: "ছবি যোগ করুন", submit: "প্রতিবেদন জমা দিন", pending: "জমা হয়েছে", emptyReports: "এখনও কোনো প্রতিবেদন নেই",
    radius: "ব্যাসার্ধ", comments: "মন্তব্য", addComment: "মন্তব্য লিখুন", send: "পাঠান", save: "পরিবর্তন সংরক্ষণ করুন", refresh: "রিফ্রেশ",
    noNearby: "কাছাকাছি প্রতিবেদন পাওয়া যায়নি। ব্যাসার্ধ বাড়িয়ে দেখুন।", points: "পয়েন্ট", rank: "র‍্যাঙ্ক", language: "English", passwordHint: "কমপক্ষে ৮ অক্ষর",
    otp: "যাচাইকরণ কোড", resend: "কোড আবার পাঠান", verify: "যাচাই করুন", changeMode: "অ্যাকাউন্ট আছে? সাইন ইন করুন", needAccount: "নতুন? অ্যাকাউন্ট তৈরি করুন",
    emailOtpNote: "আপনার ইমেইলে পাঠানো ৬-সংখ্যার কোড লিখুন।", forgot: "চালিয়ে যেতে ইমেইল বা ফোন এবং পাসওয়ার্ড দিন।", profileSaved: "প্রোফাইল আপডেট হয়েছে।", reportSent: "আপনার প্রতিবেদন জমা হয়েছে।",
    loading: "লোড হচ্ছে…", cancel: "বাতিল", adminOnly: "এই অ্যাকাউন্টটি নাগরিক অ্যাকাউন্ট নয়।", leaderboardIntro: "কাজের জন্য গৃহীত বা সমাধান হওয়া প্রতিটি প্রতিবেদনে ১০ পয়েন্ট পান।",
    confirmPassword: "পাসওয়ার্ড নিশ্চিত করুন", passwordRule: "পাসওয়ার্ডে কমপক্ষে ৮টি অক্ষর থাকতে হবে।", backToRegistration: "নিবন্ধনে ফিরে যান",
    nameRequired: "আপনার পুরো নাম লিখুন (কমপক্ষে ২টি অক্ষর)।", invalidEmail: "সঠিক ইমেইল ঠিকানা লিখুন।", invalidPhone: "সঠিক বাংলাদেশি মোবাইল নম্বর লিখুন।", passwordShort: "পাসওয়ার্ডে কমপক্ষে ৮টি অক্ষর থাকতে হবে।", passwordMismatch: "পাসওয়ার্ড দুটি মিলছে না।", credentialsRequired: "ইমেইল বা ফোন নম্বর এবং পাসওয়ার্ড লিখুন।"
  }
} satisfies Record<Language, Record<string, string>>;

export function t(language: Language, key: keyof typeof copy.en) {
  return copy[language][key] || copy.en[key];
}
