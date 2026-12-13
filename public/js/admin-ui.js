(() => {
    const englishToBangla = {
        "System Admin": "সিস্টেম অ্যাডমিন", Administrator: "প্রশাসক", "MAIN MENU": "প্রধান মেনু",
        Dashboard: "ড্যাশবোর্ড", "All Reports": "সব প্রতিবেদন", "Analytics & Insights": "বিশ্লেষণ ও অন্তর্দৃষ্টি", "AI Review": "এআই পর্যালোচনা",
        "Most Reported Issues": "সবচেয়ে বেশি প্রতিবেদন হওয়া সমস্যা", "Ranked actual categories with volume, outcomes, and prior-period change": "প্রকৃত বিভাগ অনুযায়ী সংখ্যা, ফলাফল ও আগের সময়ের তুলনা",
        "Most Reported Locations": "সবচেয়ে বেশি প্রতিবেদন হওয়া এলাকা", "Most affected approximate areas": "সবচেয়ে বেশি প্রভাবিত আনুমানিক এলাকা",
        "GPS is rounded to a coarse area grid, and an area is listed only when at least two reports share it.": "GPS আনুমানিক এলাকায় রাউন্ড করা হয়; একই এলাকায় অন্তত দুটি প্রতিবেদন থাকলেই তা দেখানো হয়।",
        "Approximate area": "আনুমানিক এলাকা", "All areas": "সব এলাকা", "Search location text": "লোকেশন লেখা খুঁজুন", "Find matching reports": "মেলা প্রতিবেদন খুঁজুন",
        "Choose issue ranking length": "সমস্যার তালিকার দৈর্ঘ্য বাছুন", "Choose location ranking length": "এলাকার তালিকার দৈর্ঘ্য বাছুন", "Top 5": "শীর্ষ ৫", "Top 10": "শীর্ষ ১০", "All issues": "সব সমস্যা",
        "Export issues CSV": "সমস্যার CSV এক্সপোর্ট", "Export locations CSV": "এলাকার CSV এক্সপোর্ট", "Export matrix CSV": "ম্যাট্রিক্স CSV এক্সপোর্ট", "Export hotspot CSV": "হটস্পট CSV এক্সপোর্ট",
        "Issue vs Location": "সমস্যা বনাম এলাকা", "Complaint counts for the leading categories across the leading approximate areas. Select a cell to filter the complaint list.": "শীর্ষ বিভাগ ও আনুমানিক এলাকায় অভিযোগের সংখ্যা। অভিযোগের তালিকা ফিল্টার করতে একটি ঘর নির্বাচন করুন।",
        "Most common issue": "সবচেয়ে সাধারণ সমস্যা", "Trend": "প্রবণতা", "Location trend vs previous period": "আগের সময়ের তুলনায় এলাকার প্রবণতা",
        "Volume change for each approximate hotspot, compared with the equivalent preceding dates": "সমপরিমাণ আগের সময়ের তুলনায় প্রতিটি আনুমানিক হটস্পটের প্রতিবেদনের পরিবর্তন",
        "This project stores a free-text location and GPS coordinates, not structured division, district, upazila, thana, or ward fields. Search filters records by the stored location text, but the dashboard never displays that text or a citizen’s exact coordinates.": "এই প্রকল্পে বিভাগ, জেলা, উপজেলা, থানা বা ওয়ার্ড আলাদা ক্ষেত্র হিসেবে নেই; শুধু লোকেশনের লেখা ও GPS আছে। সার্চে লোকেশনের লেখা ব্যবহার হয়, তবে ড্যাশবোর্ডে সেই লেখা বা নাগরিকের সুনির্দিষ্ট স্থান দেখানো হয় না।",
        "Division, district, and ward comparisons are unavailable because those fields are not stored in the current reports schema.": "বর্তমান রিপোর্ট ডেটাবেসে বিভাগ, জেলা ও ওয়ার্ডের ক্ষেত্র নেই, তাই এসব তুলনা করা যাচ্ছে না।", "Complaint hotspot map": "অভিযোগের হটস্পট মানচিত্র", "Bubble size reflects report count · click a bubble for breakdown": "বুদবুদের আকার প্রতিবেদনের সংখ্যা বোঝায় · বিস্তারিত দেখতে বুদবুদে চাপ দিন", "View matching reports": "মেলা প্রতিবেদন দেখুন",
        "CIVIC FIX · DATA INTELLIGENCE": "CIVIC FIX · ডেটা বিশ্লেষণ", "Understand complaint demand, citizen participation, institutional delivery, and review quality.": "অভিযোগের চাহিদা, নাগরিক অংশগ্রহণ, প্রতিষ্ঠানের সেবা এবং পর্যালোচনার মান বুঝুন।",
        "Loading data…": "ডেটা লোড হচ্ছে…", "↻ Refresh": "↻ রিফ্রেশ", "Date range": "তারিখের সীমা", "Last 30 days": "গত ৩০ দিন", Today: "আজ", "Last 7 days": "গত ৭ দিন", "Last 90 days": "গত ৯০ দিন", "This year": "এই বছর", "All time": "সব সময়", "Custom dates": "নির্দিষ্ট তারিখ",
        "Start date": "শুরুর তারিখ", "End date": "শেষের তারিখ", Category: "ধরন", "All categories": "সব ধরন", Institution: "প্রতিষ্ঠান", Status: "অবস্থা", "All statuses": "সব অবস্থা", Pending: "অপেক্ষমাণ", Submitted: "জমা হয়েছে", "Under review": "পর্যালোচনাধীন", Forwarded: "পাঠানো হয়েছে", "In progress": "কাজ চলছে", Resolved: "সমাধান হয়েছে", Reopened: "পুনরায় খোলা", "On hold": "স্থগিত", Rejected: "বাতিল", Closed: "বন্ধ", Priority: "অগ্রাধিকার", "All priorities": "সব অগ্রাধিকার", High: "উচ্চ", Medium: "মাঝারি", Low: "নিম্ন", "Chart interval": "চার্টের সময়সীমা", Daily: "দৈনিক", Weekly: "সাপ্তাহিক", Monthly: "মাসিক", "Apply filters": "ফিল্টার প্রয়োগ", Reset: "রিসেট",
        "Citizens registered": "নিবন্ধিত নাগরিক", "Complaints submitted": "জমা দেওয়া অভিযোগ", "Resolved / closed": "সমাধান / বন্ধ", "Resolution rate": "সমাধানের হার", "Pending review": "পর্যালোচনার অপেক্ষায়", "In progress": "কাজ চলছে", Rejected: "বাতিল", "Average resolution": "গড় সমাধানের সময়", "Active institutions": "সক্রিয় প্রতিষ্ঠান", "Complaint demand & resolution": "অভিযোগের চাহিদা ও সমাধান", "Submissions and resolutions by selected interval": "নির্বাচিত সময় অনুযায়ী জমা ও সমাধান", Submitted: "জমা হয়েছে", "Current status mix": "বর্তমান অবস্থার অনুপাত", "Filtered report status distribution": "ফিল্টার করা প্রতিবেদনের অবস্থার অনুপাত", "Complaint categories": "অভিযোগের ধরন", "Volume and resolution by issue type": "সমস্যার ধরন অনুযায়ী সংখ্যা ও সমাধান", "Export CSV": "CSV এক্সপোর্ট", "Priority & case age": "অগ্রাধিকার ও কেসের বয়স", "Unresolved workload and aging": "অসমাধানকৃত কাজ ও সময়কাল", "Institution service delivery": "প্রতিষ্ঠানের সেবা প্রদান", "Assigned workload, outcomes, average resolution, and schedule breaches where schedule data exists.": "দায়িত্বপ্রাপ্ত কাজ, ফলাফল, গড় সমাধান এবং সময়সূচির তথ্য থাকলে সময়সীমা লঙ্ঘন।", Assigned: "দায়িত্বপ্রাপ্ত", "Resolution rate": "সমাধানের হার", "Avg. hours": "গড় ঘণ্টা", Overdue: "সময় পেরিয়েছে",
        "Citizen participation": "নাগরিক অংশগ্রহণ", "Registration and repeat reporting in this period": "এই সময়ে নিবন্ধন ও পুনরায় প্রতিবেদন", "Participating citizens": "অংশগ্রহণকারী নাগরিক", "Repeat contributors": "পুনরায় অবদানকারী", "Reports per participant": "প্রতি অংশগ্রহণকারীর প্রতিবেদন", "Resolution & service levels": "সমাধান ও সেবার মান", "Elapsed time is estimated from report submission to the current updated_at timestamp.": "প্রতিবেদন জমা থেকে সর্বশেষ updated_at সময় পর্যন্ত সময় গণনা করা হয়েছে।", "Median time": "মধ্যম সময়", "Fastest case": "দ্রুততম কেস", "Longest open": "দীর্ঘতম খোলা কেস", "High priority open": "উচ্চ অগ্রাধিকারের খোলা কেস", "Review integrity": "পর্যালোচনার নির্ভরযোগ্যতা", "AI suggestions and recorded duplicate decisions": "এআই পরামর্শ ও নথিভুক্ত ডুপ্লিকেট সিদ্ধান্ত", "AI suspicious flags": "এআই সন্দেহজনক চিহ্ন", "Possible duplicates": "সম্ভাব্য ডুপ্লিকেট", "Confirmed duplicate links": "নিশ্চিত ডুপ্লিকেট সংযোগ", "Dismissed suggestions": "বাতিল করা পরামর্শ", "Complaint clusters": "অভিযোগের ক্লাস্টার", "Approximate cells with at least two reports; exact addresses are not exposed.": "কমপক্ষে দুটি প্রতিবেদন থাকা আনুমানিক এলাকা; সুনির্দিষ্ট ঠিকানা দেখানো হয় না।", "AI executive observations": "এআই নির্বাহী পর্যবেক্ষণ", "Optional summary of aggregate metrics only. No citizen names, report descriptions, or exact locations are sent.": "শুধু সামগ্রিক পরিমাপের ঐচ্ছিক সারাংশ। নাগরিকের নাম, প্রতিবেদন বিবরণ বা সুনির্দিষ্ট অবস্থান পাঠানো হয় না।", "Generate observations": "পর্যবেক্ষণ তৈরি করুন", "Use the button to request evidence-based observations for the current filters.": "বর্তমান ফিল্টারের তথ্যভিত্তিক পর্যবেক্ষণ পেতে বোতামটি চাপুন।", "Filtered complaints": "ফিল্টার করা অভিযোগ", "Current report records matching your filters": "আপনার ফিল্টারের সঙ্গে মেলা প্রতিবেদন", "Search ID, title, category": "আইডি, শিরোনাম বা ধরন খুঁজুন", Newest: "নতুন আগে", Oldest: "পুরোনো আগে", "Resolution time": "সমাধানের সময়", "Report": "প্রতিবেদন", Issue: "সমস্যা", "Submitted": "জমা হয়েছে", "Resolution hours": "সমাধানের ঘণ্টা", Previous: "পূর্ববর্তী", "Page 1": "পৃষ্ঠা ১", "CSV exports include up to 20,000 filtered complaint rows. Resolution hours are approximate because the current schema does not record a dedicated resolution timestamp.": "CSV-তে সর্বোচ্চ ২০,০০০টি ফিল্টার করা প্রতিবেদন থাকবে। বর্তমান ডেটাবেসে আলাদা সমাধানের সময় নেই বলে ঘণ্টার হিসাব আনুমানিক।",
        "Suspicious Reports": "সন্দেহজনক প্রতিবেদন", "Activity History": "কার্যকলাপের ইতিহাস", MANAGEMENT: "ব্যবস্থাপনা",
        Institutions: "প্রতিষ্ঠান", Announcements: "ঘোষণা", "Publish an announcement": "ঘোষণা প্রকাশ করুন",
        "Recent announcements": "সাম্প্রতিক ঘোষণা", "Citizens and institution users": "নাগরিক ও প্রতিষ্ঠান ব্যবহারকারী", "Institution users": "প্রতিষ্ঠান ব্যবহারকারী",
        "Request Evidence": "প্রমাণের অনুরোধ", "Send Evidence Request": "প্রমাণের অনুরোধ পাঠান", "Select Priority": "অগ্রাধিকার নির্বাচন করুন",
        "Users & Messages": "ব্যবহারকারী ও বার্তা", "Find an account": "অ্যাকাউন্ট খুঁজুন", Conversations: "কথোপকথন", Notifications: "নোটিফিকেশন",
        "Mark all as read": "সব পড়া হয়েছে হিসেবে চিহ্নিত করুন", "Mark read": "পড়া হয়েছে হিসেবে চিহ্নিত করুন", Read: "পড়া হয়েছে",
        "Messages and announcements addressed to this admin account.": "এই অ্যাডমিন অ্যাকাউন্টের জন্য বার্তা ও ঘোষণা।",
        "No notifications for this account.": "এই অ্যাকাউন্টের জন্য কোনো নোটিফিকেশন নেই।",
        "Find a registered account": "নিবন্ধিত অ্যাকাউন্ট খুঁজুন", "Search by name or username to block, unblock, or start a chat.": "নাম বা ইউজারনেম দিয়ে খুঁজে ব্লক, আনব্লক বা চ্যাট শুরু করুন।",
        "CIVIC FIX COMMUNICATIONS": "CIVIC FIX যোগাযোগ", "CIVIC FIX MESSAGES": "CIVIC FIX বার্তা", "DIRECTORY": "তালিকা", "DIRECT MESSAGES": "সরাসরি বার্তা",
        "Search by name, username, email, or account ID.": "নাম, ইউজারনেম, ইমেইল বা অ্যাকাউন্ট আইডি দিয়ে খুঁজুন।",
        "Search name, username, email or ID": "নাম, ইউজারনেম, ইমেইল বা আইডি খুঁজুন", "Account type": "অ্যাকাউন্টের ধরন",
        "Search registered accounts": "নিবন্ধিত অ্যাকাউন্ট খুঁজুন", "Search conversations": "কথোপকথন খুঁজুন",
        "Enter at least two characters, or a numeric account ID.": "কমপক্ষে দুইটি অক্ষর অথবা সংখ্যাসূচক অ্যাকাউন্ট আইডি লিখুন।",
        "Searching registered accounts…": "নিবন্ধিত অ্যাকাউন্ট খোঁজা হচ্ছে…", "Loading registered accounts…": "নিবন্ধিত অ্যাকাউন্ট লোড হচ্ছে…",
        "No accounts matched this search.": "এই অনুসন্ধানে কোনো অ্যাকাউন্ট পাওয়া যায়নি।", "Load more accounts": "আরও অ্যাকাউন্ট দেখুন", "Loading…": "লোড হচ্ছে…",
        "Try loading more": "আরও লোড করার চেষ্টা করুন", "No conversations match this search.": "এই অনুসন্ধানে কোনো কথোপকথন মেলেনি।",
        "No conversations yet.": "এখনও কোনো কথোপকথন নেই।", "Refresh conversations": "কথোপকথন রিফ্রেশ করুন", "Loading conversations…": "কথোপকথন লোড হচ্ছে…",
        "Your Message Center": "আপনার বার্তা কেন্দ্র", "Select a registered Civic-Fix account to view or start a conversation.": "কথোপকথন দেখতে বা শুরু করতে নিবন্ধিত Civic-Fix অ্যাকাউন্ট নির্বাচন করুন।",
        "Back to conversations": "কথোপকথনে ফিরে যান", "View profile": "প্রোফাইল দেখুন", Profile: "প্রোফাইল", Message: "বার্তা",
        "Open Profile": "প্রোফাইল খুলুন", "Message User": "ব্যবহারকারীকে বার্তা দিন", "Write a message": "বার্তা লিখুন",
        "Registered user": "নিবন্ধিত ব্যবহারকারী", "Institution user": "প্রতিষ্ঠান ব্যবহারকারী", Citizen: "নাগরিক", "Account status": "অ্যাকাউন্টের অবস্থা",
        "Registered account": "নিবন্ধিত অ্যাকাউন্ট", "User profile": "ব্যবহারকারীর প্রোফাইল", Username: "ইউজারনেম", Email: "ইমেইল",
        "Account type": "অ্যাকাউন্টের ধরন", Institution: "প্রতিষ্ঠান", Registered: "নিবন্ধনের সময়", City: "শহর",
        "Registered User Directory": "নিবন্ধিত ব্যবহারকারীর তালিকা", "Search and manage all registered citizen, admin, authority and institution accounts.": "নিবন্ধিত নাগরিক, অ্যাডমিন, কর্তৃপক্ষ ও প্রতিষ্ঠান অ্যাকাউন্ট খুঁজুন ও পরিচালনা করুন।",
        "Refresh registered users": "নিবন্ধিত ব্যবহারকারী রিফ্রেশ করুন",
        "Account status": "অ্যাকাউন্টের অবস্থা", "All statuses": "সব অবস্থা", Inactive: "নিষ্ক্রিয়", inactive: "নিষ্ক্রিয়", pending: "অপেক্ষমাণ", "All institutions": "সব প্রতিষ্ঠান",
        "Registered": "নিবন্ধনের সময়", "Newest first": "নতুন আগে", "Oldest first": "পুরোনো আগে",
        "Registration date unavailable": "নিবন্ধনের তারিখ পাওয়া যায়নি", "ID": "আইডি", Phone: "ফোন", "User ID": "ব্যবহারকারী আইডি",
        "Profile overview": "প্রোফাইল পরিচিতি", "Account activity": "অ্যাকাউন্ট কার্যক্রম", "Block Account": "অ্যাকাউন্ট ব্লক করুন",
        "Unblock Account": "অ্যাকাউন্ট আনব্লক করুন", "Delete Account": "অ্যাকাউন্ট মুছুন", "Message User": "ব্যবহারকারীকে বার্তা দিন",
        "This account is protected from administrative changes.": "এই অ্যাকাউন্টটি প্রশাসনিক পরিবর্তন থেকে সুরক্ষিত।",
        "No administrative account actions are recorded.": "কোনো প্রশাসনিক অ্যাকাউন্ট কার্যক্রম নথিভুক্ত নেই।",
        block: "ব্লক", unblock: "আনব্লক", deactivate: "নিষ্ক্রিয়", By: "দ্বারা",
        "ACCOUNT ACTION": "অ্যাকাউন্ট কার্যক্রম", "Reason for deactivation": "নিষ্ক্রিয় করার কারণ",
        "This safely deactivates sign-in access. The user’s reports, civic history and messages will be retained.": "এতে নিরাপদে সাইন-ইন বন্ধ হবে। ব্যবহারকারীর প্রতিবেদন, নাগরিক ইতিহাস ও বার্তা সংরক্ষিত থাকবে।",
        "I understand this account will be deactivated and its records retained.": "আমি বুঝেছি অ্যাকাউন্টটি নিষ্ক্রিয় হবে এবং এর নথি সংরক্ষিত থাকবে।",
        "Deactivate Account": "অ্যাকাউন্ট নিষ্ক্রিয় করুন", "Confirm deactivation and provide a reason.": "নিষ্ক্রিয়করণ নিশ্চিত করুন এবং কারণ লিখুন।",
        "Account deactivated. Reports and message history were retained.": "অ্যাকাউন্ট নিষ্ক্রিয় করা হয়েছে। প্রতিবেদন ও বার্তার ইতিহাস সংরক্ষিত হয়েছে।",
        "Administrator accounts are protected from blocking.": "অ্যাডমিন অ্যাকাউন্ট ব্লক করা থেকে সুরক্ষিত।",
        "Administrator accounts are protected from deactivation.": "অ্যাডমিন অ্যাকাউন্ট নিষ্ক্রিয় করা থেকে সুরক্ষিত।",
        "This account is already inactive.": "এই অ্যাকাউন্টটি ইতিমধ্যে নিষ্ক্রিয়।",
        "Block this account for the following reason?": "নিচের কারণে এই অ্যাকাউন্টটি ব্লক করবেন?",
        "Reports submitted": "জমা দেওয়া প্রতিবেদন", "Recent reports": "সাম্প্রতিক প্রতিবেদন", "No reports are available for this account.": "এই অ্যাকাউন্টের কোনো প্রতিবেদন নেই।",
        "Not provided": "দেওয়া হয়নি", "Not linked": "সংযুক্ত নয়", "Not available": "পাওয়া যায়নি", Unknown: "অজানা",
        "Loading account profile…": "অ্যাকাউন্টের প্রোফাইল লোড হচ্ছে…", "Write a message before sending.": "পাঠানোর আগে একটি বার্তা লিখুন।", "Message sent.": "বার্তা পাঠানো হয়েছে।",
        Block: "ব্লক করুন", Unblock: "আনব্লক করুন",
        "Select a user to chat": "চ্যাট করতে একজন ব্যবহারকারী নির্বাচন করুন", "Direct conversations with registered Civic-Fix accounts appear here.": "নিবন্ধিত Civic-Fix অ্যাকাউন্টের সঙ্গে আপনার ব্যক্তিগত কথোপকথন এখানে দেখা যাবে।",
        "Permanently delete report": "প্রতিবেদন স্থায়ীভাবে মুছুন", "Completed case": "সম্পন্ন কেস", "Fake report": "ভুয়া প্রতিবেদন", "Duplicate report": "ডুপ্লিকেট প্রতিবেদন",
        "Publish announcement": "ঘোষণা প্রকাশ করুন", "Authority users": "কর্তৃপক্ষ ব্যবহারকারী", "All admins": "সব অ্যাডমিন",
        "Admin Workspace": "অ্যাডমিন কর্মক্ষেত্র", "Manage community reports": "কমিউনিটির প্রতিবেদন পরিচালনা করুন",
        "Back to Homepage": "হোমপেজে ফিরুন", "Admin Dashboard": "অ্যাডমিন ড্যাশবোর্ড",
        "Manage and review community reports": "কমিউনিটির প্রতিবেদন পরিচালনা ও পর্যালোচনা করুন", Refresh: "রিফ্রেশ",
        "System Online": "সিস্টেম চালু", "Checking status…": "স্ট্যাটাস যাচাই হচ্ছে…", "Service unavailable": "সেবা অনুপলব্ধ",
        "Backend health verified": "সার্ভার স্বাস্থ্য পরীক্ষা সফল", "Unable to reach the backend health endpoint": "সার্ভার স্বাস্থ্য এন্ডপয়েন্টে পৌঁছানো যায়নি",
        "Refresh Dashboard": "ড্যাশবোর্ড রিফ্রেশ করুন", "Are you sure you want to log out?": "আপনি কি লগ আউট করতে চান?",
        "Welcome back": "আবার স্বাগতম", "Here is what's happening with Civic Fix today.": "আজ Civic Fix-এ কী ঘটছে দেখুন।",
        "COMMUNITY IMPACT": "কমিউনিটির প্রভাব", "Every report resolved is one more step toward a better city.": "প্রতিটি সমাধান হওয়া প্রতিবেদন সুন্দর শহরের পথে আরও এক ধাপ।",
        "Review with care. Route with purpose.": "যত্ন নিয়ে পর্যালোচনা করুন। সঠিক প্রতিষ্ঠানে পাঠান।", "— Civic Fix Admin Team": "— Civic Fix অ্যাডমিন দল",
        Review: "পর্যালোচনা", Route: "পাঠান", Resolve: "সমাধান", "Total Reports": "মোট প্রতিবেদন", "Pending Review": "পর্যালোচনাধীন",
        Forwarded: "পাঠানো হয়েছে", "Flagged Reports": "চিহ্নিত প্রতিবেদন", "All submitted reports": "জমা দেওয়া সব প্রতিবেদন",
        "Waiting for admin review": "অ্যাডমিনের পর্যালোচনার অপেক্ষায়", "Sent to institutions": "প্রতিষ্ঠানে পাঠানো হয়েছে",
        "Require additional checking": "আরও যাচাই করা প্রয়োজন", "Recent Reports": "সাম্প্রতিক প্রতিবেদন",
        "Latest citizen submissions": "নাগরিকদের সাম্প্রতিক জমা", "View All →": "সব দেখুন →", "Report ID": "প্রতিবেদন নম্বর",
        Issue: "সমস্যা", Priority: "গুরুত্ব", "AI Confidence": "এআই নির্ভরযোগ্যতা", Status: "অবস্থা", Action: "কাজ",
        "AI review pending": "এআই পর্যালোচনা অপেক্ষমাণ", "No suspicious activity detected": "সন্দেহজনক কার্যকলাপ শনাক্ত হয়নি",
        "Suspicious activity detected": "সন্দেহজনক কার্যকলাপ শনাক্ত হয়েছে", "Report Status": "প্রতিবেদনের অবস্থা",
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
        Citizen: "নাগরিক", Category: "বিভাগ", "AI Priority": "এআই গুরুত্ব", "AI Flag": "এআই সতর্কতা",
        "No reports found matching your search.": "আপনার খোঁজের সঙ্গে মেলে এমন প্রতিবেদন নেই।",
        "No reports have been submitted yet.": "এখনও কোনো প্রতিবেদন জমা পড়েনি।", "No reports match your search.": "আপনার খোঁজের সঙ্গে কোনো প্রতিবেদন মেলেনি।",
        "Reports that AI has flagged for additional human review.": "এআই যেসব প্রতিবেদন আরও যাচাইয়ের জন্য চিহ্নিত করেছে।",
        "AI flags are suggestions, not final decisions.": "এআই-এর চিহ্নিতকরণ পরামর্শ মাত্র, চূড়ান্ত সিদ্ধান্ত নয়।",
        "Always inspect the report before rejecting or marking it as duplicate.": "বাতিল বা অনুরূপ হিসেবে চিহ্নিত করার আগে প্রতিবেদনটি যাচাই করুন।",
        "No suspicious reports currently require review.": "এই মুহূর্তে যাচাইয়ের জন্য কোনো সন্দেহজনক প্রতিবেদন নেই।",
        "Inspect Report": "প্রতিবেদন যাচাই করুন",
        "Recent actions performed in the admin workspace.": "অ্যাডমিন কর্মক্ষেত্রে সাম্প্রতিক কাজের বিবরণ।",
        "Civic Fix Admin Workspace · Connected to Civic Fix database": "Civic Fix অ্যাডমিন কর্মক্ষেত্র · Civic Fix ডেটাবেসে সংযুক্ত",
        "REPORT DETAILS": "প্রতিবেদনের বিবরণ", "Report Details": "প্রতিবেদনের বিবরণ", Submitted: "জমা হয়েছে",
        "Citizen Description": "নাগরিকের বিবরণ", "Report photos": "প্রতিবেদনের ছবি", "AI Analysis": "এআই বিশ্লেষণ",
        "AI Suggestion": "এআই পরামর্শ",
        "Reports forwarded": "পাঠানো প্রতিবেদন", Completed: "সম্পন্ন",
        "Confidence describes how certain the AI is about its suggestion; it does not confirm whether the report is valid.": "নির্ভরযোগ্যতার মাত্রা এআই-এর পরামর্শের নিশ্চয়তা বোঝায়; প্রতিবেদনটি সঠিক কি না তা নিশ্চিত করে না।",
        "Analysis has not run yet.": "এখনও বিশ্লেষণ চালানো হয়নি।", "Analyze report with AI": "এআই দিয়ে প্রতিবেদন বিশ্লেষণ করুন", "AI review running…": "এআই পর্যালোচনা চলছে…", "Re-run AI review": "আবার এআই পর্যালোচনা করুন", "Retry AI review": "এআই পর্যালোচনা আবার চালান", "AI review complete. Check the priority, confidence, flag, and institution.": "এআই পর্যালোচনা সম্পন্ন। গুরুত্ব, নির্ভরযোগ্যতা, সতর্কতা ও প্রতিষ্ঠান যাচাই করুন।", "No recommendation": "কোনো সুপারিশ নেই।",
        "Review and update": "পর্যালোচনা ও হালনাগাদ", "Report status": "প্রতিবেদনের অবস্থা", "Pending review": "পর্যালোচনার অপেক্ষায়",
        "Select Responsible Institution": "দায়িত্বপ্রাপ্ত প্রতিষ্ঠান নির্বাচন করুন", "Loading institutions…": "প্রতিষ্ঠানের তালিকা লোড হচ্ছে…",
        "Choose an institution": "একটি প্রতিষ্ঠান নির্বাচন করুন", "Institutions unavailable": "প্রতিষ্ঠানের তালিকা পাওয়া যাচ্ছে না",
        "Select an institution to automatically set the report to Forwarded. Verify the AI suggestion first.": "প্রতিষ্ঠান নির্বাচন করলে প্রতিবেদনটি স্বয়ংক্রিয়ভাবে পাঠানো হবে। আগে এআই-এর পরামর্শ যাচাই করুন।",
        "Reject Report": "প্রতিবেদন বাতিল করুন", "Save status": "অবস্থা সংরক্ষণ করুন",
        "View Details": "বিস্তারিত দেখুন", View: "দেখুন", "Available for report assignment": "প্রতিবেদন বরাদ্দের জন্য উপলভ্য",
        "Log out": "লগ আউট", "Forwarded reports": "পাঠানো প্রতিবেদন", "Completed reports": "সম্পন্ন প্রতিবেদন",
        "No reports in this list.": "এই তালিকায় কোনো প্রতিবেদন নেই।", "Untitled report": "শিরোনামহীন প্রতিবেদন",
        "Completion rate": "সম্পন্নের হার", "Institution account": "প্রতিষ্ঠান অ্যাকাউন্ট", "Available for report routing": "প্রতিবেদন পাঠানোর জন্য উপলভ্য",
        "No institutions have been added to the database yet.": "ডেটাবেসে এখনও কোনো প্রতিষ্ঠান যোগ করা হয়নি।",
        "Unable to load institutions.": "প্রতিষ্ঠানের তালিকা লোড করা যায়নি।", "Activity history unavailable": "কার্যকলাপের ইতিহাস পাওয়া যাচ্ছে না",
        "Apply the admin database migration.": "অ্যাডমিন ডেটাবেস মাইগ্রেশন প্রয়োগ করুন।", "Unknown Citizen": "অজানা নাগরিক",
        "Untitled Report": "শিরোনামহীন প্রতিবেদন", Uncategorized: "বিভাগহীন", "Location not provided": "অবস্থান দেওয়া হয়নি",
        "Not available": "পাওয়া যাচ্ছে না", "No description provided.": "কোনো বিবরণ দেওয়া হয়নি।", "None": "নেই",
        Suspicious: "সন্দেহজনক", "Possible Duplicate": "সম্ভাব্য অনুরূপ",
        "Choose an institution before forwarding this report.": "প্রতিবেদন পাঠানোর আগে একটি প্রতিষ্ঠান নির্বাচন করুন।",
        "Saving…": "সংরক্ষণ হচ্ছে…", "Analysis running…": "বিশ্লেষণ চলছে…", "Re-analyze report": "আবার বিশ্লেষণ করুন",
        "Retry AI analysis": "এআই বিশ্লেষণ আবার চালান", "Starting analysis…": "বিশ্লেষণ শুরু হচ্ছে…",
        "AI analysis is running…": "এআই বিশ্লেষণ চলছে…",
        "AI analysis failed. Check the server key, quota, and logs, then retry.": "এআই বিশ্লেষণ ব্যর্থ। সার্ভার কী, সীমা ও লগ পরীক্ষা করে আবার চেষ্টা করুন।",
        "AI analysis status is unavailable.": "এআই বিশ্লেষণের অবস্থা পাওয়া যাচ্ছে না।",
        "Dashboard data refreshed.": "ড্যাশবোর্ডের তথ্য রিফ্রেশ হয়েছে।", "Some dashboard data could not be refreshed.": "ড্যাশবোর্ডের কিছু তথ্য রিফ্রেশ করা যায়নি।",
        "Show all reports": "সব প্রতিবেদন দেখান", "Filter pending reports": "পর্যালোচনাধীন প্রতিবেদন দেখুন",
        "Filter forwarded reports": "পাঠানো প্রতিবেদন দেখুন", "Review flagged reports": "চিহ্নিত প্রতিবেদন যাচাই করুন",
        "Switch to Bangla": "বাংলায় বদলান", "Switch to English": "ইংরেজিতে বদলান", "Switch to dark theme": "ডার্ক থিম চালু করুন",
        "Switch to light theme": "লাইট থিম চালু করুন", "Change color theme": "থিম বদলান", "Refresh dashboard": "ড্যাশবোর্ড রিফ্রেশ করুন",
        "Open report photo in a new tab": "প্রতিবেদনের ছবি নতুন ট্যাবে খুলুন", "Filter by AI confidence": "এআই নির্ভরযোগ্যতা দিয়ে ফিল্টার করুন",
        "Sort reports": "প্রতিবেদন সাজান", "Citizens report neighborhood problems and city teams repair them": "নাগরিকেরা এলাকার সমস্যা জানান, আর শহরের দল তা সমাধান করে",
        "Civic Fix | Admin Dashboard": "Civic Fix | অ্যাডমিন ড্যাশবোর্ড", "Duplicate Dashboard": "ডুপ্লিকেট ড্যাশবোর্ড",
        "← Back to Homepage": "← হোমপেজে ফিরুন", "Welcome back, Admin 👋": "আবার স্বাগতম, অ্যাডমিন 👋",
        "“Every report resolved is one more step toward a better city.”": "“প্রতিটি সমাধান হওয়া প্রতিবেদন একটি উন্নত শহরের পথে আরও এক ধাপ।”",
        "Automatic AI analysis": "স্বয়ংক্রিয় এআই বিশ্লেষণ",
        "New reports are analyzed after submission; admins review suggestions": "জমা দেওয়ার পর নতুন প্রতিবেদন বিশ্লেষণ করা হয়; অ্যাডমিনেরা পরামর্শ যাচাই করেন",
        Show: "দেখান", "All institutions": "সব প্রতিষ্ঠান", "Review AI matches and confirm which reports belong together.": "এআই-এর মিলগুলো পর্যালোচনা করে কোন প্রতিবেদনগুলো একই ঘটনার তা নিশ্চিত করুন।",
        "Needs your review": "আপনার পর্যালোচনা প্রয়োজন", "AI suggestions stay separate until an admin confirms the match.": "অ্যাডমিন নিশ্চিত না করা পর্যন্ত এআই-এর পরামর্শগুলো আলাদা থাকবে।",
        "Loading duplicate suggestions…": "ডুপ্লিকেটের পরামর্শ লোড হচ্ছে…", "Confirmed duplicate groups": "নিশ্চিত ডুপ্লিকেট প্রতিবেদন",
        "Linked reports are shown together in the assigned institution's portal.": "লিংক করা প্রতিবেদনগুলো বরাদ্দকৃত প্রতিষ্ঠানের পোর্টালে একসাথে দেখা যাবে।",
        "Loading confirmed groups…": "নিশ্চিত তালিকা লোড হচ্ছে…",
        "Send official updates to citizens, institution users, or everyone.": "নাগরিক, প্রতিষ্ঠান ব্যবহারকারী অথবা সবাইকে আনুষ্ঠানিক আপডেট পাঠান।",
        "Announcements appear in citizen and institution notifications.": "ঘোষণাগুলো নাগরিক ও প্রতিষ্ঠানের নোটিফিকেশনে দেখা যাবে।",
        "OFFICIAL COMMUNICATIONS": "আনুষ্ঠানিক যোগাযোগ", "COMMUNITY UPDATES": "কমিউনিটি আপডেট",
        "OFFICIAL ANNOUNCEMENT": "আনুষ্ঠানিক ঘোষণা", "Civic Fix official update": "Civic Fix-এর আনুষ্ঠানিক আপডেট",
        "Publish clear service updates for citizens, institutions and public authorities.": "নাগরিক, প্রতিষ্ঠান ও সরকারি কর্তৃপক্ষের জন্য স্পষ্ট সেবা-সংক্রান্ত আপডেট প্রকাশ করুন।",
        "Official messages published from the Civic Fix admin workspace.": "Civic Fix অ্যাডমিন কর্মক্ষেত্র থেকে প্রকাশিত আনুষ্ঠানিক বার্তা।",
        "Search announcements": "ঘোষণা খুঁজুন", "Search by title or message": "শিরোনাম বা বার্তা দিয়ে খুঁজুন",
        "All audiences": "সব প্রাপকগোষ্ঠী", Everyone: "সবাই", Authorities: "কর্তৃপক্ষ", Admins: "অ্যাডমিনগণ", "Direct message": "সরাসরি বার্তা",
        From: "শুরু", To: "শেষ", Sort: "সাজান", "Newest first": "নতুন আগে", "Oldest first": "পুরোনো আগে",
        Published: "প্রকাশিত", "Published by": "প্রকাশক", "Read more": "আরও পড়ুন", "Read full announcement": "সম্পূর্ণ ঘোষণা পড়ুন", shown: "দেখানো হচ্ছে",
        "No announcements match": "কোনো ঘোষণা মেলেনি", "Try changing your search or filters.": "আপনার অনুসন্ধান বা ফিল্টার পরিবর্তন করে দেখুন।",
        "Published Civic Fix announcements will appear here.": "প্রকাশিত Civic Fix ঘোষণা এখানে দেখা যাবে।",
        Title: "শিরোনাম", "Service update": "সেবার আপডেট", Message: "বার্তা", "Write your announcement": "ঘোষণাটি লিখুন", Audience: "প্রাপকগোষ্ঠী",
        "Everyone: citizens, institutions, authority, admins": "সবাই: নাগরিক, প্রতিষ্ঠান, কর্তৃপক্ষ ও অ্যাডমিন",
        Citizens: "নাগরিক", "Specific registered account": "নির্দিষ্ট নিবন্ধিত অ্যাকাউন্ট", Institution: "প্রতিষ্ঠান",
        "All institution users": "সব প্রতিষ্ঠান ব্যবহারকারী", "Recipient role": "প্রাপকের ধরন", Admin: "অ্যাডমিন",
        "Institution user": "প্রতিষ্ঠান ব্যবহারকারী", Authority: "কর্তৃপক্ষ", "Find recipient": "প্রাপক খুঁজুন",
        "Search account name or username": "অ্যাকাউন্টের নাম বা ইউজারনেম খুঁজুন", "Choose an active recipient.": "সক্রিয় প্রাপক নির্বাচন করুন।",
        "Messages and announcements addressed to this admin account.": "এই অ্যাডমিন অ্যাকাউন্টের জন্য পাঠানো বার্তা ও ঘোষণা।",
        "Find registered citizens, admins, authority, and institution users. Block accounts or message them directly.": "নিবন্ধিত নাগরিক, অ্যাডমিন, কর্তৃপক্ষ ও প্রতিষ্ঠান ব্যবহারকারী খুঁজুন। অ্যাকাউন্ট ব্লক করুন বা সরাসরি বার্তা পাঠান।",
        "Type at least 2 characters": "কমপক্ষে ২টি অক্ষর লিখুন", "All account types": "সব ধরনের অ্যাকাউন্ট", Admins: "অ্যাডমিন",
        "Search for a registered account.": "নিবন্ধিত অ্যাকাউন্ট খুঁজুন।", "Select a user to chat": "চ্যাট করতে একজন ব্যবহারকারী নির্বাচন করুন",
        "Your direct conversations with registered Civic Fix accounts appear here.": "Civic Fix-এর নিবন্ধিত অ্যাকাউন্টগুলোর সঙ্গে আপনার ব্যক্তিগত কথোপকথন এখানে দেখা যাবে।",
        "Choose a conversation": "একটি কথোপকথন নির্বাচন করুন", Send: "পাঠান", Location: "অবস্থান",
        "Institution resolution note": "প্রতিষ্ঠানের সমাধান নোট", "Under review": "পর্যালোচনাধীন", "In progress": "কাজ চলছে", "On hold": "স্থগিত",
        Low: "কম", Medium: "মাঝারি", High: "উচ্চ",
        "Tell the citizen what supporting evidence is needed": "কোন সহায়ক প্রমাণ প্রয়োজন তা নাগরিককে জানান",
        "Review the AI institution suggestion above, then select the responsible institution. Forwarding the report still requires you to choose an institution.": "উপরে এআই-এর প্রস্তাবিত প্রতিষ্ঠান যাচাই করে দায়িত্বপ্রাপ্ত প্রতিষ্ঠান নির্বাচন করুন। প্রতিবেদন পাঠানোর জন্য আপনাকে প্রতিষ্ঠান নির্বাচন করতেই হবে।",
        "Delete report as": "যে কারণে প্রতিবেদন মুছবেন", "Required for fake or duplicate reports": "ভুয়া বা ডুপ্লিকেট প্রতিবেদন হলে কারণ লিখতে হবে",
        "A rejection reason is required.": "প্রতিবেদন বাতিলের কারণ লিখতে হবে।", "AI suggestions are ready for review.": "এআই-এর পরামর্শ পর্যালোচনার জন্য প্রস্তুত।",
        "Admin action": "অ্যাডমিনের কার্যক্রম", "Analyze older and stuck reports": "পুরোনো ও আটকে থাকা প্রতিবেদন বিশ্লেষণ করুন",
        "Announcement published.": "ঘোষণা প্রকাশ করা হয়েছে।", "Could not find this report's database ID. Refresh the admin portal and try again.": "প্রতিবেদনের ডেটাবেস আইডি পাওয়া যায়নি। অ্যাডমিন পোর্টাল রিফ্রেশ করে আবার চেষ্টা করুন।",
        "Could not request AI suggestions.": "এআই-এর পরামর্শ চাওয়া যায়নি।", "Could not send the evidence request.": "প্রমাণের অনুরোধ পাঠানো যায়নি।",
        "Duplicate dashboard refreshed.": "ডুপ্লিকেট ড্যাশবোর্ড রিফ্রেশ হয়েছে।", "Duplicate review updated.": "ডুপ্লিকেট পর্যালোচনা আপডেট হয়েছে।",
        "Enter a reason for rejecting this report:": "প্রতিবেদন বাতিলের কারণ লিখুন:", "Evidence request sent.": "প্রমাণের অনুরোধ পাঠানো হয়েছে।",
        "High AI confidence": "এআই-এর নির্ভরযোগ্যতা বেশি", "Low AI confidence": "এআই-এর নির্ভরযোগ্যতা কম", "Medium AI confidence": "এআই-এর নির্ভরযোগ্যতা মাঝারি",
        "No suggestion": "কোনো পরামর্শ নেই", "Provide a reason before blocking an account.": "অ্যাকাউন্ট ব্লক করার আগে কারণ লিখুন।",
        "Queueing reports…": "প্রতিবেদনগুলো সারিতে যোগ হচ্ছে…", "Reason for blocking this account:": "অ্যাকাউন্টটি ব্লক করার কারণ:",
        "Report deleted.": "প্রতিবেদন মুছে ফেলা হয়েছে।", "Report loading error:": "প্রতিবেদন লোডে সমস্যা:", "Report rejected": "প্রতিবেদন বাতিল করা হয়েছে",
        "Reports loaded from MySQL:": "MySQL থেকে প্রতিবেদন লোড হয়েছে:", "Reports queued for AI analysis.": "প্রতিবেদনগুলো এআই বিশ্লেষণের সারিতে যোগ হয়েছে।",
        "The reports appear similar.": "প্রতিবেদনগুলো একই রকম মনে হচ্ছে।", "Unable to delete this report.": "প্রতিবেদনটি মোছা যায়নি।",
        "Unable to load activity history.": "কার্যকলাপের ইতিহাস লোড করা যায়নি।", "Unable to load conversations.": "কথোপকথন লোড করা যায়নি।",
        "Unable to load messages.": "বার্তা লোড করা যায়নি।", "Unable to load notifications.": "নোটিফিকেশন লোড করা যায়নি।",
        "Unable to load reports. Please check your database connection.": "প্রতিবেদন লোড করা যায়নি। ডেটাবেস সংযোগ পরীক্ষা করুন।",
        "Unable to log out. Please try again.": "লগ আউট করা যায়নি। আবার চেষ্টা করুন।", "Unable to mark this notification read.": "নোটিফিকেশনটি পড়া হয়েছে হিসেবে চিহ্নিত করা যায়নি।",
        "Unable to queue reports for AI analysis.": "এআই বিশ্লেষণের জন্য প্রতিবেদন সারিতে যোগ করা যায়নি।", "Unable to search accounts.": "অ্যাকাউন্ট খোঁজা যায়নি।",
        "Unable to search recipients.": "প্রাপক খোঁজা যায়নি।", "Unable to send message.": "বার্তা পাঠানো যায়নি।", "Unable to update notification.": "নোটিফিকেশন আপডেট করা যায়নি।",
        "Unable to update this report.": "প্রতিবেদনটি আপডেট করা যায়নি।", "Unblock this account and restore access?": "এই অ্যাকাউন্ট আনব্লক করে প্রবেশাধিকার ফিরিয়ে দেবেন?",
        "Refresh complete.": "রিফ্রেশ সম্পন্ন হয়েছে।", "Switch language": "ভাষা পরিবর্তন করুন",
        "Filter institution directory": "প্রতিষ্ঠানের তালিকা ফিল্টার করুন", "↻ Refresh": "↻ রিফ্রেশ",
        "Write a message...": "একটি বার্তা লিখুন...", Pending: "অপেক্ষমাণ", Active: "সক্রিয়", Blocked: "ব্লক করা",
        "No AI duplicate suggestions need review.": "পর্যালোচনার জন্য এআই-এর কোনো ডুপ্লিকেট পরামর্শ নেই।",
        "No duplicate groups have been confirmed yet.": "এখনও কোনো ডুপ্লিকেট গ্রুপ নিশ্চিত করা হয়নি।",
        "AI assessment:": "এআই মূল্যায়ন:", "Classification confidence:": "শ্রেণিবিন্যাসের নির্ভরযোগ্যতা:",
        "Inspect report": "প্রতিবেদন পরিদর্শন করুন", "Confirm and link": "নিশ্চিত করে লিংক করুন", "Not duplicates": "ডুপ্লিকেট নয়",
        "Possible duplicate": "সম্ভাব্য ডুপ্লিকেট", "No accounts matched this search.": "এই খোঁজে কোনো অ্যাকাউন্ট পাওয়া যায়নি।",
        "No announcements published yet.": "এখনও কোনো ঘোষণা প্রকাশ করা হয়নি।", "No notifications for this account.": "এই অ্যাকাউন্টের জন্য কোনো নোটিফিকেশন নেই।",
        "No conversations yet.": "এখনও কোনো কথোপকথন নেই।", "No messages yet. Say hello.": "এখনও কোনো বার্তা নেই। কথা শুরু করুন।",
        "Mark read": "পড়া হয়েছে হিসেবে চিহ্নিত করুন", "Open conversation": "কথোপকথন খুলুন", "Civic Fix update": "Civic Fix আপডেট",
        "Civic Fix Admin": "Civic Fix অ্যাডমিন", citizen: "নাগরিক", admin: "অ্যাডমিন", institution: "প্রতিষ্ঠান", authority: "কর্তৃপক্ষ",
        active: "সক্রিয়", blocked: "ব্লক করা"
    };

    const banglaToEnglish = Object.fromEntries(Object.entries(englishToBangla).map(([english, bangla]) => [bangla, english]));
    const textAttributes = ["placeholder", "title", "aria-label", "aria-description"];
    const languageButton = document.getElementById("adminLanguageToggle");
    const themeButton = document.getElementById("adminThemeToggle");
    const refreshButton = document.getElementById("refreshAdmin");
    const logoutButton = document.getElementById("adminLogout");
    let language = localStorage.getItem("civicfix-admin-language") === "bn" ? "bn" : "en";
    const savedTheme = localStorage.getItem("civicFixTheme") || localStorage.getItem("civicfix-admin-theme");
    let dark = savedTheme ? savedTheme === "dark" : Boolean(window.matchMedia?.("(prefers-color-scheme: dark)").matches);

    function translated(value) {
        const dictionary = language === "bn" ? englishToBangla : banglaToEnglish;
        if (dictionary[value]) return dictionary[value];
        if (value.includes(" · ")) {
            return value.split(" · ").map(part => dictionary[part] || part).join(" · ");
        }
        if (language === "bn") {
            const completion = value.match(/^(\d+) of (\d+) reports completed$/i);
            if (completion) return `${completion[1]}টির মধ্যে ${completion[2]}টি প্রতিবেদন সম্পন্ন`;
            const welcome = value.match(/^Welcome back,\s*(.+)$/);
            if (welcome) return `আবার স্বাগতম, ${welcome[1]}`;
            const count = value.match(/^(\d+) reports?$/i);
            if (count) return `${count[1]}টি প্রতিবেদন`;
            const assigned = value.match(/^Report forwarded to (.+)\.$/);
            if (assigned) return `${assigned[1]} প্রতিষ্ঠানে প্রতিবেদন পাঠানো হয়েছে।`;
            const duplicateGroup = value.match(/^Duplicate group · (\d+) reports?$/);
            if (duplicateGroup) return `ডুপ্লিকেট গ্রুপ · ${duplicateGroup[1]}টি প্রতিবেদন`;
            if (value.startsWith("To ")) return value.replace(/^To /, "প্রাপক: ");
            if (value.startsWith("Duplicate review updated")) return "ডুপ্লিকেট পর্যালোচনা আপডেট হয়েছে।";
            if (value.startsWith("Photo analysis: ")) return value.replace("Photo analysis: ", "ছবির বিশ্লেষণ: ").replace(" Photo relevance estimate: ", " ছবির প্রাসঙ্গিকতার অনুমান: ");
            const duplicateConfirmation = value.match(/^Confirm CF-(\d+) and CF-(\d+) are duplicates and link them together\?$/);
            if (duplicateConfirmation) return `CF-${duplicateConfirmation[1]} এবং CF-${duplicateConfirmation[2]} ডুপ্লিকেট হিসেবে নিশ্চিত করে একসাথে লিংক করবেন?`;
            const notDuplicateConfirmation = value.match(/^Mark CF-(\d+) and CF-(\d+) as not duplicates\?$/);
            if (notDuplicateConfirmation) return `CF-${notDuplicateConfirmation[1]} এবং CF-${notDuplicateConfirmation[2]} ডুপ্লিকেট নয় হিসেবে চিহ্নিত করবেন?`;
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
        const refreshLabel = language === "bn" ? "ড্যাশবোর্ড রিফ্রেশ করুন" : "Refresh Dashboard";
        refreshButton?.setAttribute("aria-label", refreshLabel);
        if (refreshButton) refreshButton.title = refreshLabel;
        const logoutLabel = language === "bn" ? "লগ আউট" : "Log out";
        logoutButton?.setAttribute("aria-label", logoutLabel);
        if (logoutButton) logoutButton.title = logoutLabel;
        if (languageButton) {
            const label = languageButton.querySelector("#adminLanguageLabel");
            if (label) label.textContent = language === "bn" ? "English" : "বাংলা";
            const nextLanguage = language === "bn" ? "ইংরেজি চালু করুন" : "Switch to Bangla";
            languageButton.setAttribute("aria-label", language === "bn" ? "ইংরেজি চালু করুন" : nextLanguage);
            languageButton.setAttribute("aria-pressed", language === "bn" ? "true" : "false");
            languageButton.title = nextLanguage;
        }
        if (themeButton) {
            const label = dark
                ? (language === "bn" ? "হালকা থিম চালু করুন" : "Switch to light theme")
                : (language === "bn" ? "ডার্ক থিম চালু করুন" : "Switch to dark theme");
            themeButton.innerHTML = dark
                ? '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"></circle><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"></path></svg>'
                : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.2 15.2A8.5 8.5 0 0 1 8.8 3.8 8.7 8.7 0 1 0 20.2 15.2Z"></path></svg>';
            themeButton.classList.toggle("is-dark", dark);
            themeButton.setAttribute("aria-label", label);
            themeButton.setAttribute("aria-pressed", dark ? "true" : "false");
            themeButton.title = label;
        }
    }

    function applyPreferences() {
        document.body.classList.toggle("dark-admin", dark);
        document.documentElement.dataset.civicfixTheme = dark ? "dark" : "light";
        localStorage.setItem("civicFixTheme", dark ? "dark" : "light");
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
        localStorage.setItem("civicFixTheme", dark ? "dark" : "light");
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
