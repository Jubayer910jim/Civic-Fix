
// ==========================================
// CIVIC FIX - SERVER
// Node.js + Express + MySQL
// Citizen + Admin Authentication
// Optional Image Upload Support
// ==========================================


// ==========================================
// 1. IMPORT PACKAGES
// ==========================================
const authRoutes = require("./routes/auth");
const express = require("express");
const path = require("path");
const crypto = require("crypto");
const fs = require("fs");
const bcrypt = require("bcrypt");
const session = require("express-session");
const multer = require("multer");

require("dotenv").config();

const db = require("./config/db");
const MySQLSessionStore = require("./config/sessionStore");
const { configured: cloudImageStorageConfigured, uploadLocalImage, destroyImage, publicIdFromUrl } = require("./config/cloudinary");
const mobileSessions = require("./config/mobile-sessions");



// ==========================================
// 2. CREATE EXPRESS APPLICATION
// ==========================================

const app = express();

// Render terminates HTTPS before forwarding requests to the Node service.
app.set("trust proxy", 1);

const sessionStore = new MySQLSessionStore();

sessionStore.onReady()
    .then(() => console.log("MySQL session store is ready."))
    .catch(error => console.error("MySQL session store initialization failed:", error.message));

// Shared in-process cache and request pacing for the public geocoder.
const geocodeResultCache = new Map();
let geocodeRequestQueue = Promise.resolve();
let lastGeocodeRequestAt = 0;


// ==========================================
// 3. MIDDLEWARE
// ==========================================

app.use(express.json());

app.use(
    express.urlencoded({
        extended: true
    })
);


// ==========================================
// 4. SESSION CONFIGURATION
// ==========================================

app.use(
    session({
        name: "civicfix.sid",
        secret: process.env.SESSION_SECRET,

        store: sessionStore,

        resave: false,

        saveUninitialized: false,

        cookie: {
            httpOnly: true,
            secure: process.env.NODE_ENV === "production",
            sameSite: "lax",
            maxAge:
                1000 *
                60 *
                60 *
                24
        }
    })
);
// Registration and OTP routes
app.use("/api/auth", authRoutes);


// ==========================================
// 5. IMAGE UPLOAD CONFIGURATION
// ==========================================

const uploadsDirectory =
    path.join(
        __dirname,
        "uploads"
    );


const reportsUploadDirectory =
    path.join(
        uploadsDirectory,
        "reports"
    );

const profilesUploadDirectory = path.join(uploadsDirectory, "profiles");


// Create uploads/reports folder automatically

if (
    !fs.existsSync(
        reportsUploadDirectory
    )
) {

    fs.mkdirSync(
        reportsUploadDirectory,
        {
            recursive: true
        }
    );

}

if (!fs.existsSync(profilesUploadDirectory)) {
    fs.mkdirSync(profilesUploadDirectory, { recursive: true });
}


// ------------------------------------------
// Allowed image types
// ------------------------------------------

const allowedMimeTypes = [

    "image/jpeg",

    "image/png",

    "image/webp"

];


// ------------------------------------------
// File storage configuration
// ------------------------------------------

const storage =
    multer.diskStorage({

        destination:
            function (
                req,
                file,
                callback
            ) {

                callback(
                    null,
                    reportsUploadDirectory
                );

            },


        filename:
            function (
                req,
                file,
                callback
            ) {

                const extension =
                    path.extname(
                        file.originalname
                    ).toLowerCase();


                const uniqueName =
                    "report-" +
                    Date.now() +
                    "-" +
                    crypto
                        .randomBytes(8)
                        .toString("hex") +
                    extension;


                callback(
                    null,
                    uniqueName
                );

            }

    });


// ------------------------------------------
// File filter
// ------------------------------------------

function imageFileFilter(
    req,
    file,
    callback
) {

    if (
        allowedMimeTypes.includes(
            file.mimetype
        )
    ) {

        callback(
            null,
            true
        );

    }

    else {

        callback(
            new Error(
                "Only JPG, JPEG, PNG, and WebP images are allowed."
            )
        );

    }

}

const profileStorage = multer.diskStorage({
    destination: (_req, _file, callback) => callback(null, profilesUploadDirectory),
    filename: (_req, file, callback) => {
        const extension = path.extname(file.originalname).toLowerCase();
        callback(null, `profile-${Date.now()}-${crypto.randomBytes(8).toString("hex")}${extension}`);
    }
});

const profileUpload = multer({
    storage: profileStorage,
    fileFilter: imageFileFilter,
    limits: { fileSize: 2 * 1024 * 1024, files: 1 }
});


// ------------------------------------------
// Multer upload configuration
// ------------------------------------------

const upload =
    multer({

        storage: storage,

        fileFilter:
            imageFileFilter,

        limits: {

            // Maximum 5 MB per image

            fileSize:
                5 *
                1024 *
                1024

        }

    });


// ==========================================
// 6. AUTHENTICATION HELPER FUNCTIONS
// ==========================================


// Resolve a browser session or a native app bearer token.
function getAuthenticatedUser(req) {
    if (req.get("x-civic-client") === "android") {
        const mobileUser = mobileSessions.resolveAppSession(mobileSessions.getBearerToken(req));
        if (mobileUser) req.mobileUser = mobileUser;
        return mobileUser;
    }
    if (req.session && req.session.user) return req.session.user;
    const mobileUser = mobileSessions.resolveAppSession(mobileSessions.getBearerToken(req));
    if (mobileUser) req.mobileUser = mobileUser;
    return mobileUser;
}

// Check if user is logged in

function requireLogin(
    req,
    res,
    next
) {

    if (!getAuthenticatedUser(req)) {

        return res
            .status(401)
            .json({

                success: false,

                message:
                    "Please log in first."

            });

    }

    next();

}


// ------------------------------------------
// Check user role
// ------------------------------------------

function requireRole(
    ...allowedRoles
) {

    return function (
        req,
        res,
        next
    ) {

        const user = getAuthenticatedUser(req);
        if (!user) {

            return res
                .status(401)
                .json({

                    success: false,

                    message:
                        "Please log in first."

                });

        }


        if (
            !allowedRoles.includes(
                user.role
            )
        ) {

            return res
                .status(403)
                .json({

                    success: false,

                    message:
                        "You do not have permission to access this resource."

                });

        }


        next();

    };

}


// ------------------------------------------
// Get logged-in user ID
// ------------------------------------------

function getLoggedInUserId(
    req
) {

    return getAuthenticatedUser(req).user_id;

}

async function notifyCitizenOfReportActivity({ userId, reportId, eventType, title, body }) {
    try {
        await db.execute(
            `INSERT INTO citizen_notifications (user_id, report_id, event_type, title, body)
             VALUES (?, ?, ?, ?, ?)`,
            [userId, reportId || null, eventType, title, body]
        );

        const [tokens] = await db.execute(
            "SELECT expo_push_token FROM citizen_push_tokens WHERE user_id = ?",
            [userId]
        );
        if (!tokens.length) return;

        const messages = tokens.map(({ expo_push_token }) => ({
            to: expo_push_token,
            title,
            body,
            sound: "default",
            priority: "high",
            channelId: "report-activity",
            data: { reportId, eventType }
        }));
        const response = await fetch("https://exp.host/--/api/v2/push/send", {
            method: "POST",
            headers: { Accept: "application/json", "Content-Type": "application/json" },
            body: JSON.stringify(messages)
        });
        if (!response.ok) throw new Error(`Expo push returned HTTP ${response.status}`);
    } catch (error) {
        // Notification storage and push delivery must not roll back report actions.
        console.error("Citizen activity notification error:", error.message);
    }
}


// ==========================================
// 7. HELPER FUNCTION:
// DELETE UPLOADED FILES
// ==========================================

function deleteUploadedFiles(
    files
) {

    if (
        !files ||
        files.length === 0
    ) {

        return;

    }


    for (
        const file of files
    ) {

        if (
            fs.existsSync(
                file.path
            )
        ) {

            try {

                fs.unlinkSync(
                    file.path
                );

            }

            catch (error) {

                console.error(
                    "Unable to delete uploaded file:",
                    error.message
                );

            }

        }

    }

}


// ==========================================
// 8. HELPER FUNCTION:
// ADD IMAGES TO REPORT OBJECTS
// ==========================================

async function addImagesToReports(
    reports
) {

    if (
        !reports ||
        reports.length === 0
    ) {

        return reports;

    }


    const reportIds =
        reports.map(
            report =>
                report.report_id
        );


    const placeholders =
        reportIds
            .map(
                () => "?"
            )
            .join(", ");


    const [images] =
        await db.query(
            `
            SELECT
                image_id,
                report_id,
                image_path,
                original_filename,
                stored_filename,
                mime_type,
                file_size,
                image_order,
                ai_relevance_status,
                ai_relevance_score,
                ai_detected_content,
                ai_explanation,
                ai_analyzed_at,
                created_at
            FROM report_images
            WHERE report_id IN (${placeholders})
            ORDER BY
                report_id ASC,
                image_order ASC
            `,
            reportIds
        );


    // Group images by report ID

    const imagesByReport = {};


    for (
        const image of images
    ) {

        if (
            !imagesByReport[
            image.report_id
            ]
        ) {

            imagesByReport[
                image.report_id
            ] = [];

        }


        imagesByReport[
            image.report_id
        ].push({

            ...image,

            image_url:
                image.image_path

        });

    }


    // Add images to each report

    for (
        const report of reports
    ) {

        report.images =
            imagesByReport[
            report.report_id
            ] || [];

    }


    return reports;

}


// ==========================================
// 9. STATIC FILES
// ==========================================


// Public website files

app.use(
    express.static(
        path.join(
            __dirname,
            "public"
        )
    )
);


// Uploaded images

app.use(
    "/uploads",
    express.static(
        uploadsDirectory
    )
);


// ==========================================
// 10. HOMEPAGE ROUTE
// ==========================================

app.get(
    "/",
    (
        req,
        res
    ) => {

        res.sendFile(
            path.join(
                __dirname,
                "public",
                "index.html"
            )
        );

    }
);


// ==========================================
// 11. BACKEND HEALTH TEST
// ==========================================

app.get(
    "/api/health",
    (
        req,
        res
    ) => {

        res.json({

            success: true,

            message:
                "Civic Fix backend is running!"

        });

    }
);


// ==========================================
// 12. DATABASE CONNECTION TEST
// ==========================================

app.get(
    "/api/db-test",
    async (
        req,
        res
    ) => {

        try {

            const [result] =
                await db.query(
                    "SELECT 1 AS test"
                );


            res.json({

                success: true,

                message:
                    "MySQL database connected successfully!",

                result:
                    result

            });

        }

        catch (
        error
        ) {

            console.error(
                "Database error:",
                error.message
            );


            res
                .status(500)
                .json({

                    success: false,

                    message:
                        "Database connection failed."

                });

        }

    }
);


// ==========================================
// 13. LOGIN API
// ==========================================

app.post(
    "/api/auth/login",
    async (
        req,
        res
    ) => {

        try {

            const { email, phone, method, password, role: requestedRole, institutionKey } = req.body;
            const loginMethod = method === "phone" ? "phone" : "email";
            let loginValue = loginMethod === "phone" ? phone : email;

            if (typeof loginValue !== "string" || loginValue.trim().length === 0) {
                return res.status(400).json({ success: false, message: loginMethod === "phone" ? "Please enter your phone number." : "Please enter your email." });
            }

            if (loginMethod === "phone") {
                const digits = loginValue.replace(/\D/g, "");
                const national = digits.startsWith("880") ? digits.slice(3) : (digits.startsWith("0") ? digits.slice(1) : digits);
                if (!/^1[3-9]\d{8}$/.test(national)) {
                    return res.status(400).json({ success: false, message: "Please enter a valid Bangladesh mobile number." });
                }
                loginValue = "+880" + national;
            } else {
                loginValue = loginValue.trim().toLowerCase();
                if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(loginValue)) {
                    return res.status(400).json({ success: false, message: "Please enter a valid email address." });
                }
            }


            // Validate password

            if (
                typeof password !== "string" ||

                password.length === 0
            ) {

                return res
                    .status(400)
                    .json({

                        success: false,

                        message:
                            "Please enter your password."

                    });

            }


            // Find user

            const [users] =
                await db.query(
                    `
                    SELECT
                        user_id,
                        full_name,
                        email,
                        phone,
                        password_hash,
                        role,
                       
                        account_status
                    FROM users
                    WHERE ${loginMethod === "phone" ? "phone" : "email"} = ?
                    LIMIT 1
                    `,
                    [
                        loginValue
                    ]
                );


            // User not found

            if (
                users.length === 0
            ) {

                return res
                    .status(401)
                    .json({

                        success: false,

                        message:
                            "Invalid email or password."

                    });

            }


            const user =
                users[0];


            // Check account status

            if (
                user.account_status !== "active"
            ) {

                return res
                    .status(403)
                    .json({

                        success: false,

                        message:
                            "Your account is not active."

                    });

            }


            // Check password

            const passwordMatches =
                await bcrypt.compare(
                    password,
                    user.password_hash
                );


            if (
                !passwordMatches
            ) {

                return res
                    .status(401)
                    .json({

                        success: false,

                        message:
                            "Invalid email or password."

                    });

            }


            if (
                user.role !== "citizen" &&
                user.role !== "admin" &&
                user.role !== "authority" &&
                user.role !== "institution"
            ) {

                return res
                    .status(403)
                    .json({

                        success: false,

                        message:
                        "This account does not have a supported portal."

                    });

            }

            if (requestedRole && requestedRole !== user.role) {
                return res.status(403).json({ success: false, message: "This account is not assigned to the selected portal." });
            }

            let institutionAccount = null;
            if (user.role === "institution") {
                const institutionOptions = {
                    wasa: { email: "wasauser@admin.com", matches: name => name.includes("wasa") },
                    "city-corporation": { email: "citycorporation@admin.com", matches: name => name.includes("citycorporation") },
                    pollibiddut: { email: "pollibiddut@admin.com", matches: name => name.includes("pollibiddut") || name.includes("pallibidyut") }
                };
                const selectedInstitution = institutionOptions[institutionKey];
                if (!selectedInstitution || String(user.email || "").toLowerCase() !== selectedInstitution.email) {
                    return res.status(403).json({ success: false, message: "Choose the institution linked to this account." });
                }
                const [accounts] = await db.query(
                    `SELECT m.institution_id, i.institution_name
                     FROM institution_user_accounts m
                     JOIN institutions i ON i.institution_id = m.institution_id
                     WHERE m.user_id = ? LIMIT 1`, [user.user_id]
                );
                if (!accounts.length) {
                    return res.status(403).json({ success: false, message: "This institution user has not been linked to an institution. Contact an administrator." });
                }
                const actualInstitutionKey = String(accounts[0].institution_name || "").toLowerCase().replace(/[^a-z]/g, "");
                if (!selectedInstitution.matches(actualInstitutionKey)) {
                    return res.status(403).json({ success: false, message: "This account is linked to a different institution." });
                }
                institutionAccount = accounts[0];
            }


            // Create session

            req.session.user = {

                user_id:
                    user.user_id,

                full_name:
                    user.full_name,

                email:
                    user.email,

                role:
                    user.role,

                institution_id: institutionAccount ? institutionAccount.institution_id : null,

                
                    

            };


            // Save session

            req.session.save(
                function (
                    sessionError
                ) {

                    if (
                        sessionError
                    ) {

                        console.error(
                            "Session save error:",
                            sessionError.message
                        );


                        return res
                            .status(500)
                            .json({

                                success: false,

                                message:
                                    "Unable to create login session."

                            });

                    }

                    const mobileToken = req.get("x-civic-client") === "android" && user.role === "citizen"
                        ? mobileSessions.createAppSession(req.session.user)
                        : undefined;

                    res.json({

                        success: true,

                        message:
                            "Login successful.",

                        user: {

                            user_id:
                                user.user_id,

                            full_name:
                                user.full_name,

                            email:
                                user.email,

                            role:
                                user.role,
                            institution_name: institutionAccount ? institutionAccount.institution_name : null

                        },
                        ...(mobileToken ? { mobileToken } : {})

                    });

                }
            );

        }

        catch (
        error
        ) {

            console.error(
                "Login error:",
                error.message
            );


            res
                .status(500)
                .json({

                    success: false,

                    message:
                        "Unable to log in. Please try again."

                });

        }

    }
);


// ==========================================
// 14. GET CURRENT LOGGED-IN USER
// ==========================================

app.get(
    "/api/auth/me",

    requireLogin,

    (
        req,
        res
    ) => {

        res.json({

            success: true,

            user:
                getAuthenticatedUser(req)

        });

    }
);


// ==========================================
// 15. LOGOUT API
// ==========================================

app.post(
    "/api/auth/logout",

    requireLogin,

    (
        req,
        res
    ) => {

        const mobileToken = mobileSessions.getBearerToken(req);
        if (mobileToken) mobileSessions.revokeAppSession(mobileToken);
        if (req.get("x-civic-client") === "android") {
            return res.json({ success: true, message: "Logged out successfully." });
        }
        if (!req.session || !req.session.user) {
            return res.json({ success: true, message: "Logged out successfully." });
        }

        req.session.destroy(
            function (
                error
            ) {

                if (
                    error
                ) {

                    console.error(
                        "Logout error:",
                        error.message
                    );


                    return res
                        .status(500)
                        .json({

                            success: false,

                            message:
                                "Unable to log out."

                        });

                }


                res.clearCookie("civicfix.sid");


                res.json({

                    success: true,

                    message:
                        "Logged out successfully."

                });

            }
        );

    }
);


// ==========================================
// 16. GET ALL REPORTS
// FOR ADMIN DASHBOARD
// ==========================================

app.get(
    "/api/admin/reports",

    requireRole(
        "admin"
    ),

    async (
        req,
        res
    ) => {

        try {
            const [reports] = await db.query(`
                SELECT r.report_id,
                       CONCAT('CF-', r.report_id) AS tracking_code,
                       r.title, r.description, r.location AS location_address, r.image_path,
                       r.latitude, r.longitude, r.status, r.created_at, r.updated_at,
                       r.user_id, r.category AS category_name, r.assigned_institution_id,
                       u.full_name AS citizen_name,
                       i.institution_name,
                       a.suggested_priority, a.confidence_score,
                       CASE WHEN a.confidence_score IS NOT NULL AND
                           (CASE WHEN a.confidence_score BETWEEN 0 AND 1 THEN a.confidence_score * 100 ELSE a.confidence_score END) < 50
                           THEN 1 ELSE COALESCE(a.is_suspicious, 0) END AS is_suspicious,
                       a.is_possible_duplicate, a.explanation AS ai_explanation,
                       a.analysis_status AS ai_review_status,
                       a.image_analysis_summary, a.image_overall_relevance,
                       a.image_confidence_score, a.image_analysis_status,
                       a.suggested_category AS ai_suggested_category,
                       (SELECT COUNT(*) FROM report_comments c WHERE c.report_id = r.report_id) AS comment_count
                FROM reports r
                LEFT JOIN users u ON u.user_id = r.user_id
                LEFT JOIN institutions i ON i.institution_id = r.assigned_institution_id
                LEFT JOIN report_ai_analyses a ON a.report_id = r.report_id
                ORDER BY r.created_at DESC, r.report_id DESC
            `);

            await addImagesToReports(reports);
            for (const report of reports) {
                report.tracking_code = report.tracking_code || `CF-${report.report_id}`;
                report.images = report.images || [];
                if (!report.images.length && report.image_path) {
                    report.images = [{ image_path: report.image_path, image_url: report.image_path }];
                }
            }

            return res.json({ success: true, count: reports.length, reports });

        }

        catch (
        error
        ) {

            console.error(
                "Admin reports error:",
                error.message
            );


            res
                .status(500)
                .json({

                    success: false,

                    message:
                        "Unable to load reports from the database."

                });

        }

    }
);

app.get("/api/admin/duplicate-candidates", requireRole("admin"), async (req, res) => {
    try {
        const [reports] = await db.query(`
            SELECT r.report_id, CONCAT('CF-', r.report_id) AS tracking_code,
                   r.title, r.description, r.location AS location_address,
                   r.latitude, r.longitude, r.category AS category_name,
                   r.status, r.created_at, a.is_possible_duplicate
            FROM reports r
            LEFT JOIN report_ai_analyses a ON a.report_id = r.report_id
            LEFT JOIN report_duplicate_group_members existing_group ON existing_group.report_id = r.report_id
            WHERE existing_group.report_id IS NULL
              AND LOWER(r.status) NOT IN ('resolved', 'closed', 'rejected')
              AND (a.is_possible_duplicate = 1 OR r.created_at >= DATE_SUB(CURRENT_TIMESTAMP, INTERVAL 90 DAY))
            ORDER BY r.created_at DESC, r.report_id DESC LIMIT 500
        `);
        const normalize = value => String(value || "").toLowerCase().normalize("NFKD")
            .replace(/\p{M}/gu, "").replace(/[^\p{L}\p{N}\s]/gu, " ")
            .replace(/\b(the|a|an|near|beside|in|at|on|road|street)\b/g, " ").replace(/\s+/g, " ").trim();
        const tokenScore = (left, right) => {
            const a = new Set(normalize(left).split(" ").filter(token => token.length > 1));
            const b = new Set(normalize(right).split(" ").filter(token => token.length > 1));
            if (!a.size || !b.size) return 0;
            const intersection = [...a].filter(token => b.has(token)).length;
            return intersection / (a.size + b.size - intersection);
        };
        const near = (a, b) => {
            if (a.latitude == null || a.longitude == null || b.latitude == null || b.longitude == null) return false;
            const radians = value => Number(value) * Math.PI / 180;
            const dLat = radians(b.latitude - a.latitude);
            const dLon = radians(b.longitude - a.longitude);
            const h = Math.sin(dLat / 2) ** 2 + Math.cos(radians(a.latitude)) * Math.cos(radians(b.latitude)) * Math.sin(dLon / 2) ** 2;
            return 6371000 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h)) <= 250;
        };
        const parent = reports.map((_, index) => index);
        const find = index => parent[index] === index ? index : (parent[index] = find(parent[index]));
        const union = (a, b) => { const left = find(a); const right = find(b); if (left !== right) parent[right] = left; };
        const links = [];
        for (let left = 0; left < reports.length; left += 1) {
            for (let right = left + 1; right < reports.length; right += 1) {
                const a = reports[left];
                const b = reports[right];
                const sameCategory = normalize(a.category_name) && normalize(a.category_name) === normalize(b.category_name);
                const samePlace = (normalize(a.location_address) && normalize(a.location_address) === normalize(b.location_address)) || near(a, b);
                const similarity = Math.max(tokenScore(a.title, b.title), tokenScore(a.description, b.description));
                const aiSuggested = Number(a.is_possible_duplicate) === 1 || Number(b.is_possible_duplicate) === 1;
                if ((sameCategory && samePlace && similarity >= 0.35) || (aiSuggested && similarity >= 0.5 && (samePlace || !a.location_address || !b.location_address))) {
                    union(left, right);
                    links.push({ left, right, aiSuggested });
                }
            }
        }
        const components = new Map();
        reports.forEach((report, index) => {
            const root = find(index);
            if (!components.has(root)) components.set(root, []);
            components.get(root).push(report);
        });
        const groups = [...components.values()].filter(items => items.length > 1).map(items => ({
            candidate_group_id: `candidate-${Math.min(...items.map(item => Number(item.report_id)))}`,
            reason: links.some(link => link.aiSuggested && items.includes(reports[link.left]) && items.includes(reports[link.right]))
                ? "AI duplicate flag and report similarity" : "Similar issue at the same location",
            reports: items
        }));
        return res.json({ success: true, groups });
    } catch (error) {
        console.error("Admin duplicate candidates error:", error.message);
        return res.status(500).json({ success: false, message: "Unable to load duplicate candidates." });
    }
});

app.post("/api/admin/duplicate-groups", requireRole("admin"), async (req, res) => {
    const reportIds = [...new Set((Array.isArray(req.body?.reportIds) ? req.body.reportIds : [])
        .map(Number).filter(id => Number.isSafeInteger(id) && id > 0))];
    const institutionId = Number(req.body?.institutionId);
    if (reportIds.length < 2) return res.status(400).json({ success: false, message: "Select at least two reports to group." });
    if (!Number.isSafeInteger(institutionId) || institutionId < 1) return res.status(400).json({ success: false, message: "Select an institution before forwarding the group." });

    const connection = await db.getConnection();
    const notifications = [];
    try {
        await connection.beginTransaction();
        const placeholders = reportIds.map(() => "?").join(",");
        const [reports] = await connection.query(
            `SELECT r.report_id, r.user_id, r.status, a.suggested_priority
             FROM reports r LEFT JOIN report_ai_analyses a ON a.report_id = r.report_id
             WHERE r.report_id IN (${placeholders}) ORDER BY r.report_id FOR UPDATE`, reportIds
        );
        if (reports.length !== reportIds.length || reports.some(report => ["resolved", "closed", "rejected"].includes(String(report.status).toLowerCase()))) {
            await connection.rollback();
            return res.status(409).json({ success: false, message: "Every selected report must exist and remain open." });
        }
        const [existingGroups] = await connection.query(
            `SELECT report_id FROM report_duplicate_group_members WHERE report_id IN (${placeholders})`, reportIds
        );
        if (existingGroups.length) {
            await connection.rollback();
            return res.status(409).json({ success: false, message: "One or more reports already belong to a duplicate group." });
        }
        const [[institution]] = await connection.query(
            "SELECT institution_name FROM institutions WHERE institution_id = ? LIMIT 1", [institutionId]
        );
        if (!institution) {
            await connection.rollback();
            return res.status(400).json({ success: false, message: "The selected institution was not found." });
        }
        const priorities = reports.map(report => String(report.suggested_priority || "medium").toLowerCase());
        const assignedPriority = priorities.some(priority => ["critical", "urgent", "high"].includes(priority))
            ? "high" : priorities.every(priority => priority === "low") ? "low" : "medium";
        const deadlineDays = assignedPriority === "high" ? 1 : assignedPriority === "low" ? 7 : 3;
        const groupCode = `DUP-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
        const [groupResult] = await connection.query(
            "INSERT INTO report_duplicate_groups (group_code, institution_id, created_by) VALUES (?, ?, ?)",
            [groupCode, institutionId, getLoggedInUserId(req)]
        );
        for (const report of reports) {
            await connection.query(
                "INSERT INTO report_duplicate_group_members (duplicate_group_id, report_id) VALUES (?, ?)",
                [groupResult.insertId, report.report_id]
            );
            await connection.query(
                "UPDATE reports SET assigned_institution_id = ?, status = 'in_progress', updated_at = CURRENT_TIMESTAMP WHERE report_id = ?",
                [institutionId, report.report_id]
            );
            await connection.query(`
                INSERT INTO institution_report_workflow (report_id, assigned_at, due_at, priority)
                VALUES (?, CURRENT_TIMESTAMP, DATE_ADD(CURRENT_TIMESTAMP, INTERVAL ? DAY), ?)
                ON DUPLICATE KEY UPDATE assigned_at = VALUES(assigned_at), due_at = VALUES(due_at), priority = VALUES(priority),
                    resolution_note = NULL, resolution_submitted_at = NULL, citizen_decision = NULL, citizen_decided_at = NULL
            `, [report.report_id, deadlineDays, assignedPriority]);
            await connection.query(
                "INSERT INTO report_updates (report_id, updated_by, old_status, new_status, remarks) VALUES (?, ?, ?, 'in_progress', ?)",
                [report.report_id, getLoggedInUserId(req), report.status, `Grouped as ${groupCode} and forwarded to ${institution.institution_name}.`]
            );
            await connection.query(
                "INSERT INTO admin_activity_logs (admin_user_id, action, report_id, description) VALUES (?, 'duplicate_group_forwarded', ?, ?)",
                [getLoggedInUserId(req), report.report_id, `${groupCode} grouped and forwarded to ${institution.institution_name}.`]
            );
            notifications.push({ userId: report.user_id, reportId: report.report_id });
        }
        await connection.commit();
    } catch (error) {
        await connection.rollback().catch(() => {});
        console.error("Admin duplicate group forward error:", error.message);
        return res.status(500).json({ success: false, message: "Unable to group and forward these reports." });
    } finally {
        connection.release();
    }

    notifications.forEach(({ userId, reportId }) => {
        void notifyCitizenOfReportActivity({ userId, reportId, eventType: "report_status", title: "Your report was grouped for action", body: `${groupCode} groups this report with related reports and was forwarded to ${institution.institution_name}.` });
    });
    return res.json({ success: true, groupCode, reportCount: notifications.length, message: `${groupCode} grouped and forwarded.` });
});


// ==========================================
// 17. GET ADMIN DASHBOARD STATISTICS
// ==========================================

app.get(
    "/api/admin/stats",

    requireRole(
        "admin"
    ),

    async (
        req,
        res
    ) => {

        try {
            const [result] = await db.query(`
                SELECT COUNT(*) AS total_reports,
                       COALESCE(SUM(r.status = 'pending'), 0) AS pending_reports,
                       COALESCE(SUM(r.status = 'in_progress'), 0) AS forwarded_reports,
                       COALESCE(SUM(r.status NOT IN ('rejected', 'resolved') AND
                           EXISTS (SELECT 1 FROM report_ai_analyses a
                                   WHERE a.report_id = r.report_id
                                     AND (a.is_suspicious = 1 OR a.is_possible_duplicate = 1 OR
                                         (a.confidence_score IS NOT NULL AND
                                          (CASE WHEN a.confidence_score BETWEEN 0 AND 1 THEN a.confidence_score * 100 ELSE a.confidence_score END) < 50)))), 0) AS flagged_reports
                FROM reports r
            `);

            return res.json({ success: true, stats: result[0] });

        }

        catch (
        error
        ) {

            console.error(
                "Dashboard statistics error:",
                error.message
            );


            res
                .status(500)
                .json({

                    success: false,

                    message:
                        "Unable to load dashboard statistics."

                });

        }

    }
);

app.get("/api/admin/institutions", requireRole("admin"), async (req, res) => {
    try {
        const [institutions] = await db.query(`
            SELECT i.institution_id, i.institution_name,
                   COUNT(DISTINCT m.user_id) AS account_count
            FROM institutions i
            LEFT JOIN institution_user_accounts m ON m.institution_id = i.institution_id
            GROUP BY i.institution_id, i.institution_name
            ORDER BY i.institution_name
        `);
        return res.json({ success: true, institutions });
    } catch (error) {
        console.error("Admin institution list error:", error.message);
        return res.status(500).json({ success: false, message: "Unable to load institutions." });
    }
});

app.get("/api/admin/activity", requireRole("admin"), async (req, res) => {
    try {
        const [activities] = await db.query(`
            SELECT a.activity_id, a.action, a.description, a.created_at,
                   u.full_name AS admin_name
            FROM admin_activity_logs a
            LEFT JOIN users u ON u.user_id = a.admin_user_id
            ORDER BY a.created_at DESC, a.activity_id DESC
            LIMIT 100
        `);
        return res.json({ success: true, activities });
    } catch (error) {
        console.error("Admin activity list error:", error.message);
        return res.status(500).json({ success: false, message: "Unable to load admin activity." });
    }
});

app.get("/api/admin/reports/:reportId/details", requireRole("admin"), async (req, res) => {
    const reportId = Number(req.params.reportId);
    if (!Number.isSafeInteger(reportId) || reportId < 1) {
        return res.status(400).json({ success: false, message: "Invalid report ID." });
    }
    try {
        const [[report]] = await db.query(
            "SELECT report_id FROM reports WHERE report_id = ? LIMIT 1", [reportId]
        );
        if (!report) return res.status(404).json({ success: false, message: "Report not found." });
        const [comments] = await db.query(`
            SELECT c.comment_id, c.comment_text, c.created_at, u.full_name AS author
            FROM report_comments c
            LEFT JOIN users u ON u.user_id = c.user_id
            WHERE c.report_id = ?
            ORDER BY c.created_at ASC, c.comment_id ASC
        `, [reportId]);
        const [updates] = await db.query(`
            SELECT h.update_id, h.old_status, h.new_status, h.remarks, h.created_at,
                   u.full_name AS updated_by_name
            FROM report_updates h
            LEFT JOIN users u ON u.user_id = h.updated_by
            WHERE h.report_id = ?
            ORDER BY h.created_at DESC, h.update_id DESC
        `, [reportId]);
        return res.json({ success: true, comments, updates });
    } catch (error) {
        console.error("Admin report detail error:", error.message);
        return res.status(500).json({ success: false, message: "Unable to load report details." });
    }
});

app.patch("/api/admin/reports/:reportId", requireRole("admin"), async (req, res) => {
    const reportId = Number(req.params.reportId);
    const action = typeof req.body?.action === "string" ? req.body.action : "";
    const institutionId = Number(req.body?.institutionId);
    if (!Number.isSafeInteger(reportId) || reportId < 1) {
        return res.status(400).json({ success: false, message: "Invalid report ID." });
    }
    if (!["forward", "reject"].includes(action)) {
        return res.status(400).json({ success: false, message: "Choose a valid report action." });
    }

    const connection = await db.getConnection();
    let notification;
    try {
        await connection.beginTransaction();
        const [rows] = await connection.query(
            `SELECT r.report_id, r.user_id, r.status, a.suggested_priority
             FROM reports r LEFT JOIN report_ai_analyses a ON a.report_id = r.report_id
             WHERE r.report_id = ? LIMIT 1 FOR UPDATE`, [reportId]
        );
        if (!rows.length) {
            await connection.rollback();
            return res.status(404).json({ success: false, message: "Report not found." });
        }
        const current = rows[0];
        if (["rejected", "resolved"].includes(String(current.status).toLowerCase())) {
            await connection.rollback();
            return res.status(409).json({ success: false, message: "This report is already closed." });
        }

        let institutionName = "";
        let assignedPriority = "medium";
        let newStatus = "rejected";
        let description;
        let remarks;
        if (action === "forward") {
            if (!Number.isSafeInteger(institutionId) || institutionId < 1) {
                await connection.rollback();
                return res.status(400).json({ success: false, message: "Select an institution before forwarding." });
            }
            const [institutions] = await connection.query(
                "SELECT institution_name FROM institutions WHERE institution_id = ? LIMIT 1", [institutionId]
            );
            if (!institutions.length) {
                await connection.rollback();
                return res.status(400).json({ success: false, message: "The selected institution was not found." });
            }
            institutionName = institutions[0].institution_name;
            const suggestedPriority = String(current.suggested_priority || "medium").toLowerCase();
            assignedPriority = ["critical", "urgent", "high"].includes(suggestedPriority)
                ? "high"
                : suggestedPriority === "low" ? "low" : "medium";
            const deadlineDays = assignedPriority === "high" ? 1 : assignedPriority === "low" ? 7 : 3;
            newStatus = "in_progress";
            remarks = `Forwarded to ${institutionName} with ${assignedPriority} priority; resolution due within ${deadlineDays} day${deadlineDays === 1 ? "" : "s"}.`;
            description = `CF-${reportId} was forwarded to ${institutionName}.`;
            await connection.query(
                "UPDATE reports SET assigned_institution_id = ?, status = ?, updated_at = CURRENT_TIMESTAMP WHERE report_id = ?",
                [institutionId, newStatus, reportId]
            );
            await connection.query(`
                INSERT INTO institution_report_workflow (report_id, assigned_at, due_at, priority)
                VALUES (?, CURRENT_TIMESTAMP, DATE_ADD(CURRENT_TIMESTAMP, INTERVAL ? DAY), ?)
                ON DUPLICATE KEY UPDATE assigned_at = VALUES(assigned_at),
                    due_at = VALUES(due_at), priority = VALUES(priority),
                    resolution_note = NULL, resolution_submitted_at = NULL,
                    citizen_decision = NULL, citizen_decided_at = NULL
            `, [reportId, deadlineDays, assignedPriority]);
        } else {
            remarks = "Rejected by an administrator.";
            description = `CF-${reportId} was rejected by an administrator.`;
            await connection.query(
                "UPDATE reports SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE report_id = ?",
                [newStatus, reportId]
            );
        }

        await connection.query(
            "INSERT INTO report_updates (report_id, updated_by, old_status, new_status, remarks) VALUES (?, ?, ?, ?, ?)",
            [reportId, getLoggedInUserId(req), current.status, newStatus, remarks]
        );
        await connection.query(
            "INSERT INTO admin_activity_logs (admin_user_id, action, report_id, description) VALUES (?, ?, ?, ?)",
            [getLoggedInUserId(req), action === "forward" ? "report_forwarded" : "report_rejected", reportId, description]
        );
        await connection.commit();
        notification = { userId: current.user_id, reportId, newStatus, institutionName };
    } catch (error) {
        await connection.rollback().catch(() => {});
        console.error("Admin report action error:", error.message);
        return res.status(500).json({ success: false, message: "Unable to update this report." });
    } finally {
        connection.release();
    }

    if (notification) {
        const body = notification.newStatus === "rejected"
            ? `CF-${reportId} was reviewed and rejected.`
            : `CF-${reportId} was forwarded to ${notification.institutionName}.`;
        void notifyCitizenOfReportActivity({
            userId: notification.userId,
            reportId,
            eventType: "report_status",
            title: "Your report was updated",
            body
        });
    }
    return res.json({ success: true, message: action === "forward" ? "Report forwarded." : "Report rejected." });
});


// ==========================================
// INSTITUTION PORTAL
// ==========================================

app.get("/api/authority/dashboard", requireRole("authority"), async (req, res) => {
    try {
        const [rows] = await db.query(
            `SELECT r.report_id, r.tracking_code, r.title, r.status,
                    COALESCE(w.priority, a.suggested_priority, 'medium') AS priority,
                    r.created_at, r.updated_at, w.due_at,
                    COALESCE(i.institution_name, 'Unassigned') AS institution_name,
                    (SELECT officer.full_name
                     FROM institution_user_accounts account
                     JOIN users officer ON officer.user_id = account.user_id
                     WHERE account.institution_id = r.assigned_institution_id
                       AND officer.role = 'institution' AND officer.account_status = 'active'
                     ORDER BY officer.user_id ASC LIMIT 1) AS responsible_officer
             FROM reports r
             LEFT JOIN institutions i ON i.institution_id = r.assigned_institution_id
             LEFT JOIN institution_report_workflow w ON w.report_id = r.report_id
             LEFT JOIN report_ai_analyses a ON a.report_id = r.report_id
             WHERE r.assigned_institution_id IS NOT NULL
               AND LOWER(r.status) IN ('submitted', 'under_review', 'forwarded', 'pending', 'in_progress')
             ORDER BY r.created_at ASC LIMIT 1000`
        );
        const [feedback] = await db.query(
            `SELECT c.comment_id, c.comment_text, c.created_at, r.report_id,
                    r.tracking_code, r.title, u.full_name AS citizen_name,
                    i.institution_name
             FROM report_comments c
             JOIN reports r ON r.report_id = c.report_id
             JOIN users u ON u.user_id = c.user_id
             LEFT JOIN institutions i ON i.institution_id = r.assigned_institution_id
             WHERE u.role = 'citizen'
             ORDER BY c.created_at DESC, c.comment_id DESC LIMIT 100`
        );
        const today = Date.now();
        const dayCount = value => Math.max(0, Math.floor((today - new Date(value || today).getTime()) / 86400000));
        const cases = rows.map(report => {
            const priority = String(report.priority || "medium").toLowerCase();
            const targetDays = priority === "high" ? 1 : priority === "low" ? 7 : 3;
            const ageDays = dayCount(report.created_at);
            const daysSinceUpdate = dayCount(report.updated_at || report.created_at);
            const deadlineTime = report.due_at ? new Date(report.due_at).getTime() : NaN;
            const isOverdue = Number.isFinite(deadlineTime) && deadlineTime < today;
            const daysPastDue = isOverdue ? Math.max(1, Math.ceil((today - deadlineTime) / 86400000)) : 0;
            return { ...report, priority, target_days: targetDays, age_days: ageDays, days_since_update: daysSinceUpdate,
                days_past_due: daysPastDue, is_overdue: isOverdue, is_sla_breached: isOverdue };
        });
        const institutionMap = new Map();
        cases.filter(report => report.is_overdue).forEach(report => {
            const key = report.institution_name || "Unassigned";
            const value = institutionMap.get(key) || { institution_name: key, overdue_cases: 0, oldest_case_days: 0 };
            value.overdue_cases += 1;
            value.oldest_case_days = Math.max(value.oldest_case_days, report.age_days);
            institutionMap.set(key, value);
        });
        const repeatedDelays = [...institutionMap.values()].filter(item => item.overdue_cases > 1)
            .sort((a, b) => b.overdue_cases - a.overdue_cases || b.oldest_case_days - a.oldest_case_days);
        return res.json({ success: true, sla_policy: { awaiting_days: 7, in_progress_days: 14 },
            stats: { overdue_cases: cases.filter(report => report.is_overdue).length,
                sla_breaches: cases.filter(report => report.is_sla_breached).length,
                citizen_feedback: feedback.length, repeated_delays: repeatedDelays.length },
            cases: cases.sort((a, b) => Number(b.is_sla_breached) - Number(a.is_sla_breached) || b.age_days - a.age_days),
            feedback, repeated_delays: repeatedDelays });
    } catch (error) {
        console.error("Authority dashboard error:", error.message);
        return res.status(500).json({ success: false, message: "Unable to load authority oversight data." });
    }
});

async function getInstitutionAccount(userId) {
    const [rows] = await db.query(
        `SELECT i.institution_id, i.institution_name, u.user_id, u.full_name, u.email
         FROM institution_user_accounts m
         JOIN institutions i ON i.institution_id = m.institution_id
         JOIN users u ON u.user_id = m.user_id
         WHERE m.user_id = ? AND u.account_status = 'active'
         LIMIT 1`, [userId]
    );
    return rows[0] || null;
}

app.get("/api/institution/profile", requireRole("institution"), async (req, res) => {
    try {
        const profile = await getInstitutionAccount(getLoggedInUserId(req));
        if (!profile) return res.status(403).json({ success: false, message: "Your account is not linked to an institution." });
        return res.json({ success: true, profile });
    } catch (error) {
        console.error("Institution profile error:", error.message);
        return res.status(500).json({ success: false, message: "Unable to load your institution profile." });
    }
});

app.get("/api/institution/reports", requireRole("institution"), async (req, res) => {
    try {
        const account = await getInstitutionAccount(getLoggedInUserId(req));
        if (!account) return res.status(403).json({ success: false, message: "Your account is not linked to an institution." });
        const [reports] = await db.query(
            `SELECT r.report_id, CONCAT('CF-', r.report_id) AS tracking_code,
                    r.title, r.description, r.location AS location_address,
                    r.latitude, r.longitude, COALESCE(w.priority, a.suggested_priority, 'medium') AS priority,
                    w.due_at, (w.due_at < CURRENT_TIMESTAMP) AS is_overdue,
                    duplicate_group.group_code AS duplicate_group_code,
                    (SELECT COUNT(*) FROM report_duplicate_group_members members
                     WHERE members.duplicate_group_id = duplicate_group.duplicate_group_id) AS duplicate_group_size,
                    (SELECT GROUP_CONCAT(CONCAT('CF-', related.report_id, ': ', related.title) ORDER BY related.report_id SEPARATOR ' · ')
                     FROM report_duplicate_group_members members
                     JOIN reports related ON related.report_id = members.report_id
                     WHERE members.duplicate_group_id = duplicate_group.duplicate_group_id
                       AND related.report_id <> r.report_id) AS related_reports,
                    r.status, r.created_at, u.full_name AS citizen_name,
                    r.category AS category_name, i.institution_name
             FROM reports r
             LEFT JOIN users u ON u.user_id = r.user_id
             LEFT JOIN report_ai_analyses a ON a.report_id = r.report_id
             LEFT JOIN institution_report_workflow w ON w.report_id = r.report_id
             LEFT JOIN report_duplicate_group_members duplicate_member ON duplicate_member.report_id = r.report_id
             LEFT JOIN report_duplicate_groups duplicate_group ON duplicate_group.duplicate_group_id = duplicate_member.duplicate_group_id
             JOIN institutions i ON i.institution_id = r.assigned_institution_id
             WHERE r.assigned_institution_id = ?
             ORDER BY r.created_at DESC, r.report_id DESC`, [account.institution_id]
        );
        await addImagesToReports(reports);
        const stats = {
            total: reports.length,
            pending: reports.filter(report => ["forwarded", "submitted", "under_review", "pending"].includes(String(report.status).toLowerCase())).length,
            inProgress: reports.filter(report => String(report.status).toLowerCase() === "in_progress").length,
            resolved: reports.filter(report => ["resolved", "closed"].includes(String(report.status).toLowerCase())).length
        };
        return res.json({ success: true, institution: account.institution_name, stats, reports });
    } catch (error) {
        console.error("Institution reports error:", error.message);
        return res.status(500).json({ success: false, message: "Unable to load assigned reports." });
    }
});

app.patch("/api/institution/reports/:reportId/status", requireRole("institution"), async (req, res) => {
    const reportId = Number(req.params.reportId);
    const status = typeof req.body?.status === "string" ? req.body.status : "";
    if (!Number.isSafeInteger(reportId) || reportId < 1) return res.status(400).json({ success: false, message: "Invalid report." });
    if (!["in_progress", "resolved"].includes(status)) return res.status(400).json({ success: false, message: "Choose In progress or Resolved." });
    try {
        const account = await getInstitutionAccount(getLoggedInUserId(req));
        if (!account) return res.status(403).json({ success: false, message: "Your account is not linked to an institution." });
        const [existing] = await db.query(
            "SELECT user_id, status FROM reports WHERE report_id = ? AND assigned_institution_id = ? LIMIT 1",
            [reportId, account.institution_id]
        );
        const [result] = await db.query(
            `UPDATE reports SET status = ?, updated_at = CURRENT_TIMESTAMP
             WHERE report_id = ? AND assigned_institution_id = ?
               AND status IN ('forwarded', 'pending', 'submitted', 'under_review', 'in_progress')`,
            [status, reportId, account.institution_id]
        );
        if (!result.affectedRows) return res.status(404).json({ success: false, message: "Assigned report not found or it is closed." });
        if (existing.length && existing[0].status !== status) {
            void notifyCitizenOfReportActivity({
                userId: existing[0].user_id,
                reportId,
                eventType: "report_status",
                title: "Your report was updated",
                body: `CF-${reportId} is now ${status.replaceAll("_", " ")}.`
            });
        }
        return res.json({ success: true, message: "Report status updated." });
    } catch (error) {
        console.error("Institution status update error:", error.message);
        return res.status(500).json({ success: false, message: "Unable to update this report." });
    }
});

app.post("/api/citizen/push-token", requireRole("citizen"), async (req, res) => {
    const token = typeof req.body?.token === "string" ? req.body.token.trim() : "";
    const platform = ["android", "ios"].includes(req.body?.platform) ? req.body.platform : "unknown";
    if (!/^Expo(nent)?PushToken\[[A-Za-z0-9_-]+\]$/.test(token)) {
        return res.status(400).json({ success: false, message: "A valid Expo push token is required." });
    }
    try {
        await db.execute(
            `INSERT INTO citizen_push_tokens (user_id, expo_push_token, platform)
             VALUES (?, ?, ?)
             ON DUPLICATE KEY UPDATE user_id = VALUES(user_id), platform = VALUES(platform), updated_at = CURRENT_TIMESTAMP`,
            [getLoggedInUserId(req), token, platform]
        );
        return res.json({ success: true });
    } catch (error) {
        console.error("Citizen push-token registration error:", error.message);
        return res.status(500).json({ success: false, message: "Unable to enable notifications. Apply the notification migration." });
    }
});

app.delete("/api/citizen/push-token", requireRole("citizen"), async (req, res) => {
    const token = typeof req.body?.token === "string" ? req.body.token.trim() : "";
    try {
        if (token) await db.execute("DELETE FROM citizen_push_tokens WHERE user_id = ? AND expo_push_token = ?", [getLoggedInUserId(req), token]);
        return res.json({ success: true });
    } catch (error) {
        console.error("Citizen push-token removal error:", error.message);
        return res.status(500).json({ success: false, message: "Unable to update notification settings." });
    }
});

app.get("/api/citizen/notifications", requireRole("citizen"), async (req, res) => {
    try {
        const [notifications] = await db.execute(
            `SELECT notification_id, report_id, event_type, title, body, is_read, created_at
             FROM citizen_notifications WHERE user_id = ?
             ORDER BY created_at DESC, notification_id DESC LIMIT 100`,
            [getLoggedInUserId(req)]
        );
        return res.json({ success: true, unreadCount: notifications.filter(item => !item.is_read).length, notifications });
    } catch (error) {
        console.error("Citizen notifications error:", error.message);
        return res.status(500).json({ success: false, message: "Unable to load notifications. Apply the notification migration." });
    }
});

app.patch("/api/citizen/notifications/read-all", requireRole("citizen"), async (req, res) => {
    try {
        await db.execute("UPDATE citizen_notifications SET is_read = 1 WHERE user_id = ?", [getLoggedInUserId(req)]);
        return res.json({ success: true });
    } catch (error) {
        console.error("Citizen notification read-all error:", error.message);
        return res.status(500).json({ success: false, message: "Unable to update notifications." });
    }
});

app.patch("/api/citizen/notifications/:notificationId/read", requireRole("citizen"), async (req, res) => {
    const notificationId = Number(req.params.notificationId);
    if (!Number.isSafeInteger(notificationId) || notificationId < 1) return res.status(400).json({ success: false, message: "Invalid notification." });
    try {
        await db.execute("UPDATE citizen_notifications SET is_read = 1 WHERE notification_id = ? AND user_id = ?", [notificationId, getLoggedInUserId(req)]);
        return res.json({ success: true });
    } catch (error) {
        console.error("Citizen notification read error:", error.message);
        return res.status(500).json({ success: false, message: "Unable to update notification." });
    }
});

// ==========================================
// 18. GET CITIZEN PROFILE
// ==========================================

app.get(
    "/api/citizen/profile",

    requireRole(
        "citizen"
    ),

    async (
        req,
        res
    ) => {

        try {

            const citizenId =
                getLoggedInUserId(
                    req
                );


            const [users] =
                await db.query(
                    `
                    SELECT

                        user_id,

                        full_name,

                        username,

                        email,

                        phone,

                        city,

                        profile_image,

                        auth_provider

                    FROM users

                    WHERE user_id = ?

                    LIMIT 1
                    `,
                    [
                        citizenId
                    ]
                );


            if (
                users.length === 0
            ) {

                return res
                    .status(404)
                    .json({

                        success: false,

                        message:
                            "Citizen profile not found."

                    });

            }


            res.json({

                success: true,

                requestLocationPermission: true,

                profile:
                    users[0]

            });

        }

        catch (
        error
        ) {

            console.error(
                "Citizen profile error:",
                error.message
            );


            res
                .status(500)
                .json({

                    success: false,

                    message:
                        "Unable to load citizen profile."

                });

        }

    }
);

app.put(
    "/api/citizen/profile",
    requireRole("citizen"),
    profileUpload.single("profileImage"),
    async (req, res) => {
        const userId = getLoggedInUserId(req);
        let newImagePath = null;
        let newImageAsset = null;

        try {
            const fullName = typeof req.body.fullName === "string" ? req.body.fullName.trim() : "";
            const rawEmail = typeof req.body.email === "string" ? req.body.email.trim().toLowerCase() : "";
            const rawPhone = typeof req.body.phone === "string" ? req.body.phone.trim() : "";
            const city = typeof req.body.city === "string" ? req.body.city.trim() : "";
            const username = typeof req.body.username === "string" ? req.body.username.trim().toLowerCase() : "";
            const currentPassword = typeof req.body.currentPassword === "string" ? req.body.currentPassword : "";
            const newPassword = typeof req.body.newPassword === "string" ? req.body.newPassword : "";

            if (fullName.length < 2 || fullName.length > 100) {
                if (req.file) await fs.promises.unlink(req.file.path).catch(() => {});
                return res.status(400).json({ success: false, message: "Name must be between 2 and 100 characters." });
            }
            if (rawEmail && (rawEmail.length > 255 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail))) {
                if (req.file) await fs.promises.unlink(req.file.path).catch(() => {});
                return res.status(400).json({ success: false, message: "Enter a valid email address." });
            }
            if (city.length > 120) {
                if (req.file) await fs.promises.unlink(req.file.path).catch(() => {});
                return res.status(400).json({ success: false, message: "City or area must be 120 characters or fewer." });
            }
            if (!/^[a-z0-9_]{3,32}$/.test(username)) {
                if (req.file) await fs.promises.unlink(req.file.path).catch(() => {});
                return res.status(400).json({ success: false, message: "Username must be 3–32 characters using letters, numbers or underscores." });
            }

            let phone = null;
            if (rawPhone) {
                const digits = rawPhone.replace(/\D/g, "");
                const national = digits.startsWith("880") ? digits.slice(3) : (digits.startsWith("0") ? digits.slice(1) : digits);
                if (!/^1[3-9]\d{8}$/.test(national)) {
                    if (req.file) await fs.promises.unlink(req.file.path).catch(() => {});
                    return res.status(400).json({ success: false, message: "Enter a valid Bangladesh mobile number." });
                }
                phone = `+880${national}`;
            }
            if (!rawEmail && !phone) {
                if (req.file) await fs.promises.unlink(req.file.path).catch(() => {});
                return res.status(400).json({ success: false, message: "Add an email address or phone number so you can sign in." });
            }

            if (newPassword && (newPassword.length < 8 || newPassword.length > 72)) {
                if (req.file) await fs.promises.unlink(req.file.path).catch(() => {});
                return res.status(400).json({ success: false, message: "New password must be 8 to 72 characters." });
            }

            const [currentRows] = await db.query(
                "SELECT password_hash, auth_provider, profile_image, email, phone, username, email_verified, phone_verified FROM users WHERE user_id = ? LIMIT 1",
                [userId]
            );
            if (!currentRows.length) {
                if (req.file) await fs.promises.unlink(req.file.path).catch(() => {});
                return res.status(404).json({ success: false, message: "Citizen account not found." });
            }
            const current = currentRows[0];

            const contactDetailsChanged =
                (rawEmail || null) !== (current.email || null) ||
                phone !== (current.phone || null);
            const emailChanged = (rawEmail || null) !== (current.email || null);
            const phoneChanged = phone !== (current.phone || null);
            if ((newPassword || contactDetailsChanged) && current.auth_provider !== "google") {
                const passwordMatches = current.password_hash && await bcrypt.compare(currentPassword, current.password_hash);
                if (!passwordMatches) {
                    if (req.file) await fs.promises.unlink(req.file.path).catch(() => {});
                    return res.status(400).json({ success: false, message: "Enter your current password to change your email, phone or password." });
                }
            }

            if (rawEmail) {
                const [duplicates] = await db.query(
                    "SELECT user_id FROM users WHERE email = ? AND user_id <> ? LIMIT 1",
                    [rawEmail, userId]
                );
                if (duplicates.length) {
                    if (req.file) await fs.promises.unlink(req.file.path).catch(() => {});
                    return res.status(409).json({ success: false, message: "That email is already linked to another account." });
                }
            }
            if (phone) {
                const [duplicates] = await db.query(
                    "SELECT user_id FROM users WHERE phone = ? AND user_id <> ? LIMIT 1",
                    [phone, userId]
                );
                if (duplicates.length) {
                    if (req.file) await fs.promises.unlink(req.file.path).catch(() => {});
                    return res.status(409).json({ success: false, message: "That phone number is already linked to another account." });
                }
            }

            if (username !== String(current.username || "").toLowerCase()) {
                const [duplicates] = await db.query(
                    "SELECT user_id FROM users WHERE username = ? AND user_id <> ? LIMIT 1",
                    [username, userId]
                );
                if (duplicates.length) {
                    if (req.file) await fs.promises.unlink(req.file.path).catch(() => {});
                    return res.status(409).json({ success: false, message: "That username is already taken." });
                }
            }

            if (req.file && !cloudImageStorageConfigured && process.env.NODE_ENV === "production") {
                await fs.promises.unlink(req.file.path).catch(() => {});
                return res.status(503).json({ success: false, message: "Profile image storage is not configured yet." });
            }
            if (req.file) {
                newImageAsset = await uploadLocalImage(
                    req.file.path,
                    "profiles",
                    path.parse(req.file.filename).name
                );
                newImagePath = newImageAsset
                    ? newImageAsset.url
                    : "/uploads/profiles/" + req.file.filename;
                if (newImageAsset) await fs.promises.unlink(req.file.path).catch(() => {});
            }

            const passwordHash = newPassword
                ? await bcrypt.hash(newPassword, 12)
                : current.password_hash;
            const profileImage = newImagePath || current.profile_image;

            await db.query(
                `UPDATE users
                 SET email_verified = ?, phone_verified = ?, full_name = ?, username = ?, email = ?, phone = ?, city = ?, profile_image = ?, password_hash = ?
                 WHERE user_id = ?`,
                [
                    emailChanged ? 0 : current.email_verified,
                    phoneChanged ? 0 : current.phone_verified,
                    fullName,
                    username,
                    rawEmail || null,
                    phone,
                    city || null,
                    profileImage,
                    passwordHash,
                    userId
                ]
            );

            const authenticatedUser = getAuthenticatedUser(req);
            authenticatedUser.full_name = fullName;
            authenticatedUser.email = rawEmail || null;
            authenticatedUser.phone = phone;

            const oldImage = current.profile_image;
            if (newImagePath && oldImage) {
                const oldPublicId = publicIdFromUrl(oldImage);
                if (oldPublicId) {
                    await destroyImage(oldPublicId);
                } else if (oldImage.startsWith("/uploads/profiles/")) {
                    const oldPath = path.resolve(uploadsDirectory, oldImage.slice("/uploads/".length));
                    if (oldPath.startsWith(profilesUploadDirectory + path.sep)) {
                        await fs.promises.unlink(oldPath).catch(() => {});
                    }
                }
            }

            return res.json({
                success: true,
                message: "Profile updated successfully.",
                profile: {
                    user_id: userId,
                    full_name: fullName,
                    username,
                    email: rawEmail || null,
                    phone,
                    city: city || null,
                    profile_image: profileImage
                }
            });
        } catch (error) {
            if (req.file) await fs.promises.unlink(req.file.path).catch(() => {});
            if (newImageAsset) await destroyImage(newImageAsset.publicId);
            console.error("Citizen profile update error:", error.message);
            return res.status(500).json({ success: false, message: "Unable to update your profile." });
        }
    }
);


// ==========================================
// 19. GET LOGGED-IN CITIZEN REPORTS
// ==========================================

app.get(
    "/api/citizen/reports",

    requireRole(
        "citizen"
    ),

    async (
        req,
        res
    ) => {

        try {

            const citizenId =
                getLoggedInUserId(
                    req
                );


            const sql = `

                SELECT
                    report_id,
                    title,
                    description,
                    category AS category_name,
                    location AS location_address,
                    image_path,
                    CASE status
                        WHEN 'pending' THEN 'submitted'
                        WHEN 'in_progress' THEN 'in_progress'
                        ELSE status
                    END AS status,
                    created_at,
                    updated_at
                FROM reports
                WHERE user_id = ?

                ORDER BY
                    created_at DESC

            `;


            const [reports] =
                await db.query(
                    sql,
                    [
                        citizenId
                    ]
                );


            // This schema stores one optional image path on each report.
            for (const report of reports) {
                report.tracking_code = `CF-${report.report_id}`;
                report.images = report.image_path
                    ? [{ image_path: report.image_path, image_url: report.image_path }]
                    : [];
            }


            res.json({

                success: true,

                count:
                    reports.length,

                reports:
                    reports

            });

        }

        catch (
        error
        ) {

            console.error(
                "Citizen reports error:",
                error.message
            );


            res
                .status(500)
                .json({

                    success: false,

                    message:
                        "Unable to load your reports."

                });

        }

    }
);


// ==========================================
// 20. SUBMIT A NEW CITIZEN REPORT
// Matches the supplied civic_fix.sql report schema.
app.post(
    "/api/citizen/reports",
    requireRole("citizen"),
    upload.array("images", 3),
    async (req, res) => {
        const uploadedFiles = req.files || [];
        const cloudAssets = [];
        let storedUploads = [];
        let connection;
        const reject = (status, message) => {
            deleteUploadedFiles(uploadedFiles);
            return res.status(status).json({ success: false, message });
        };
        try {
            const citizenId = getLoggedInUserId(req);
            const { title, category, description, location, latitude, longitude } = req.body;
            if (typeof title !== "string" || !title.trim() || title.trim().length > 200)
                return reject(400, "Enter a title of up to 200 characters.");
            if (typeof category !== "string" || !category.trim() || category.trim().length > 100)
                return reject(400, "Select a valid issue category.");
            if (typeof description !== "string" || !description.trim() || description.trim().length > 2000)
                return reject(400, "Enter a description of up to 2000 characters.");
            if (typeof location !== "string" || !location.trim() || location.trim().length > 255)
                return reject(400, "Enter an issue location of up to 255 characters.");

            const hasLatitude = latitude != null && String(latitude).trim() !== "";
            const hasLongitude = longitude != null && String(longitude).trim() !== "";
            if (hasLatitude !== hasLongitude) return reject(400, "Provide both latitude and longitude.");

            let validLatitude = null;
            let validLongitude = null;
            if (hasLatitude) {
                validLatitude = Number(latitude);
                validLongitude = Number(longitude);
                if (!Number.isFinite(validLatitude) || validLatitude < -90 || validLatitude > 90 ||
                    !Number.isFinite(validLongitude) || validLongitude < -180 || validLongitude > 180)
                    return reject(400, "The location coordinates are invalid.");
            }

            if (uploadedFiles.length && !cloudImageStorageConfigured && process.env.NODE_ENV === "production") {
                return reject(503, "Report image storage is not configured yet.");
            }
            for (const file of uploadedFiles) {
                const asset = await uploadLocalImage(
                    file.path,
                    "reports",
                    path.parse(file.filename).name
                );
                if (asset) cloudAssets.push(asset.publicId);
                storedUploads.push({
                    imagePath: asset ? asset.url : "/uploads/reports/" + file.filename,
                    storedFilename: asset ? asset.publicId : file.filename
                });
            }
            if (cloudAssets.length) deleteUploadedFiles(uploadedFiles);
            const imagePath = storedUploads[0]?.imagePath || null;

            connection = await db.getConnection();
            await connection.beginTransaction();
            const [result] = await connection.query(
                `INSERT INTO reports
                    (user_id, title, description, category, location, image_path, latitude, longitude, status)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
                [citizenId, title.trim(), description.trim(), category.trim(), location.trim(),
                    imagePath, validLatitude, validLongitude]
            );

            const reportId = result.insertId;
            for (let index = 0; index < uploadedFiles.length; index++) {
                const file = uploadedFiles[index];
                await connection.query(
                    `INSERT INTO report_images
                        (report_id, image_path, original_filename, stored_filename, mime_type, file_size, image_order, ai_relevance_status)
                     VALUES (?, ?, ?, ?, ?, ?, ?, 'pending')`,
                    [reportId, storedUploads[index].imagePath, file.originalname,
                        storedUploads[index].storedFilename, file.mimetype, file.size, index + 1]
                );
            }
            await connection.commit();

            void notifyCitizenOfReportActivity({
                userId: citizenId,
                reportId,
                eventType: "report_submitted",
                title: "Report received",
                body: `Your report CF-${reportId} was submitted successfully.`
            });

            const images = uploadedFiles.map((file, index) => ({
                image_path: storedUploads[index].imagePath,
                image_url: storedUploads[index].imagePath,
                original_filename: file.originalname
            }));
            return res.status(201).json({
                success: true,
                message: "Your report has been submitted successfully.",
                report: {
                    report_id: reportId,
                    tracking_code: "CF-" + reportId,
                    title: title.trim(),
                    description: description.trim(),
                    category_name: category.trim(),
                    location_address: location.trim(),
                    latitude: validLatitude,
                    longitude: validLongitude,
                    status: "pending",
                    created_at: new Date().toISOString(),
                    images
                }
            });
        } catch (error) {
            if (connection) await connection.rollback().catch(() => {});
            deleteUploadedFiles(uploadedFiles);
            for (const publicId of cloudAssets) await destroyImage(publicId);
            console.error("Citizen report submission error:", error.message);
            return res.status(500).json({
                success: false,
                message: "Unable to submit this report. Please try again."
            });
        } finally {
            if (connection) connection.release();
        }
    }
);

app.delete("/api/citizen/reports/:reportId", requireRole("citizen"), async (req, res) => {
    const reportId = Number(req.params.reportId);
    if (!Number.isSafeInteger(reportId) || reportId < 1) return res.status(400).json({ success: false, message: "Invalid report." });
    let connection;
    try {
        connection = await db.getConnection();
        await connection.beginTransaction();
        const ownerId = getLoggedInUserId(req);
        const [reports] = await connection.query("SELECT report_id, image_path FROM reports WHERE report_id = ? AND user_id = ? FOR UPDATE", [reportId, ownerId]);
        if (!reports.length) {
            await connection.rollback();
            return res.status(404).json({ success: false, message: "Report not found." });
        }
        const [images] = await connection.query("SELECT image_path, stored_filename FROM report_images WHERE report_id = ?", [reportId]);
        await connection.query("DELETE FROM ai_analyses WHERE report_id = ?", [reportId]);
        await connection.query("DELETE FROM report_comments WHERE report_id = ?", [reportId]);
        await connection.query("DELETE FROM report_images WHERE report_id = ?", [reportId]);
        await connection.query("DELETE FROM reports WHERE report_id = ? AND user_id = ?", [reportId, ownerId]);
        await connection.commit();
        const remoteIds = new Set();
        for (const image of [...images, { image_path: reports[0].image_path, stored_filename: null }]) {
            const storedPublicId = String(image.stored_filename || "");
            const remoteId = storedPublicId.startsWith("civic-fix/") ? storedPublicId : publicIdFromUrl(image.image_path);
            if (remoteId) { remoteIds.add(remoteId); continue; }
            const rawPath = String(image.image_path || "");
            const relative = rawPath.startsWith("/") ? rawPath.slice(1) : rawPath;
            if (!relative.startsWith("uploads/reports/")) continue;
            const absolute = path.resolve(uploadsDirectory, relative.slice("uploads/".length));
            if (absolute.startsWith(reportsUploadDirectory + path.sep) && fs.existsSync(absolute)) fs.unlinkSync(absolute);
        }
        for (const publicId of remoteIds) await destroyImage(publicId);
        return res.json({ success: true, message: "Report deleted." });
    } catch (error) {
        if (connection) await connection.rollback().catch(() => {});
        console.error("Citizen report deletion error:", error.message);
        return res.status(500).json({ success: false, message: "Unable to delete this report." });
    } finally { if (connection) connection.release(); }
});


// 21. GET CITIZEN DASHBOARD STATISTICS
// ==========================================

app.get(
    "/api/citizen/stats",

    requireRole(
        "citizen"
    ),

    async (
        req,
        res
    ) => {

        try {

            const citizenId =
                getLoggedInUserId(
                    req
                );


            const sql = `

                SELECT

                    COUNT(*)
                        AS total_reports,

                    SUM(

                        CASE

                            WHEN status IN (

                                'pending',

                                'in_progress'

                            )

                            THEN 1

                            ELSE 0

                        END

                    )
                        AS progress_reports,

                    SUM(

                        CASE

                            WHEN status =
                                'resolved'

                            THEN 1

                            ELSE 0

                        END

                    )
                        AS resolved_reports

                FROM reports

                WHERE user_id = ?

            `;


            const [result] =
                await db.query(
                    sql,
                    [
                        citizenId
                    ]
                );


            res.json({

                success: true,

                stats: {

                    total_reports:

                        Number(

                            result[0]
                                .total_reports ||

                            0

                        ),


                    progress_reports:

                        Number(

                            result[0]
                                .progress_reports ||

                            0

                        ),


                    resolved_reports:

                        Number(

                            result[0]
                                .resolved_reports ||

                            0

                        )

                }

            });

        }

        catch (
        error
        ) {

            console.error(
                "Citizen statistics error:",
                error.message
            );


            res
                .status(500)
                .json({

                    success: false,

                    message:
                        "Unable to load your dashboard statistics."

                });

        }

    }
);


// ==========================================
// ==========================================
// 21A. CITIZEN MAP ADDRESS SEARCH
// Proxy and cache user-triggered Nominatim searches; keep requests paced per server.
// GEOCODER_URL can point to another Nominatim-compatible provider.
// ==========================================

app.get(
    "/api/citizen/geocode",
    requireRole("citizen"),
    async (req, res) => {
        const query = typeof req.query.q === "string"
            ? req.query.q.trim().replace(/\s+/g, " ")
            : "";
        if (query.length < 3 || query.length > 180) {
            return res.status(400).json({ success: false, message: "Enter a location between 3 and 180 characters." });
        }

        const cacheKey = query.toLocaleLowerCase();
        const maxCacheAge = 7 * 24 * 60 * 60 * 1000;
        const cached = geocodeResultCache.get(cacheKey);
        if (cached && Date.now() - cached.cachedAt < maxCacheAge) {
            return res.json({ success: true, place: cached.place, cached: true });
        }

        let releaseQueue;
        const previousRequest = geocodeRequestQueue;
        geocodeRequestQueue = new Promise(resolve => { releaseQueue = resolve; });
        await previousRequest;

        try {
            const queuedCache = geocodeResultCache.get(cacheKey);
            if (queuedCache && Date.now() - queuedCache.cachedAt < maxCacheAge) {
                return res.json({ success: true, place: queuedCache.place, cached: true });
            }

            const waitMs = Math.max(0, 1100 - (Date.now() - lastGeocodeRequestAt));
            if (waitMs) await new Promise(resolve => setTimeout(resolve, waitMs));
            lastGeocodeRequestAt = Date.now();

            const geocoderUrl = new URL(process.env.GEOCODER_URL || "https://nominatim.openstreetmap.org/search");
            geocoderUrl.searchParams.set("format", "jsonv2");
            geocoderUrl.searchParams.set("limit", "1");
            geocoderUrl.searchParams.set("q", query);
            const response = await fetch(geocoderUrl, {
                headers: {
                    Accept: "application/json",
                    "User-Agent": "CivicFix/1.0 (citizen service request map)",
                    ...(process.env.PUBLIC_BASE_URL ? { Referer: process.env.PUBLIC_BASE_URL } : {})
                },
                signal: AbortSignal.timeout(10000)
            });
            if (!response.ok) {
                console.error("Citizen map geocoder response:", response.status);
                return res.status(502).json({ success: false, message: "Location search is temporarily unavailable." });
            }

            const results = await response.json();
            const result = Array.isArray(results) ? results[0] : null;
            const place = result && Number.isFinite(Number(result.lat)) && Number.isFinite(Number(result.lon))
                ? {
                    lat: Number(result.lat),
                    lon: Number(result.lon),
                    name: typeof result.name === "string" ? result.name.slice(0, 180) : "",
                    display_name: typeof result.display_name === "string" ? result.display_name.slice(0, 300) : ""
                }
                : null;

            if (geocodeResultCache.size >= 1000) {
                geocodeResultCache.delete(geocodeResultCache.keys().next().value);
            }
            geocodeResultCache.set(cacheKey, { place, cachedAt: Date.now() });
            return res.json({ success: true, place, cached: false });
        } catch (error) {
            console.error("Citizen map geocoder error:", error.message);
            return res.status(502).json({ success: false, message: "Location search is temporarily unavailable." });
        } finally {
            releaseQueue();
        }
    }
);

// Direct messages and public profile discovery for signed-in users.
app.get("/api/messages/users", requireLogin, async (req, res) => {
    const search = typeof req.query.q === "string" ? req.query.q.trim().slice(0, 80) : "";
    if (search.length < 2) return res.json({ success: true, users: [] });
    try {
        const pattern = `%${search.replace(/[\\%_]/g, "\\$&")}%`;
        const [users] = await db.query(
            `SELECT user_id, full_name, username, role, profile_image
             FROM users WHERE user_id <> ? AND account_status = 'active'
             AND (full_name LIKE ? OR username LIKE ?)
             ORDER BY full_name ASC LIMIT 20`,
            [getLoggedInUserId(req), pattern, pattern]
        );
        return res.json({ success: true, users });
    } catch (error) {
        console.error("Message user search error:", error.message);
        return res.status(500).json({ success: false, message: "Unable to search users." });
    }
});

app.get("/api/users/:userId/profile", requireLogin, async (req, res) => {
    const userId = Number(req.params.userId);
    if (!Number.isSafeInteger(userId) || userId < 1) return res.status(400).json({ success: false, message: "Invalid user." });
    try {
        const [users] = await db.query(
            `SELECT user_id, full_name, username, role, city, profile_image
             FROM users WHERE user_id = ? AND account_status = 'active' LIMIT 1`, [userId]
        );
        if (!users.length) return res.status(404).json({ success: false, message: "User not found." });
        const [stats] = await db.query("SELECT COUNT(*) AS report_count FROM reports WHERE user_id = ?", [userId]);
        const [reports] = await db.query(
            `SELECT report_id, title, category, location, status, created_at
             FROM reports WHERE user_id = ? ORDER BY created_at DESC LIMIT 20`, [userId]
        );
        const [pointRows] = await db.query("SELECT COUNT(*) AS points FROM reports WHERE user_id = ? AND status IN ('in_progress', 'resolved')", [userId]);
        return res.json({ success: true, profile: { ...users[0], report_count: Number(stats[0]?.report_count || 0), points: Number(pointRows[0]?.points || 0) * 10, reports } });
    } catch (error) {
        console.error("Public profile error:", error.message);
        return res.status(500).json({ success: false, message: "Unable to load this profile." });
    }
});

app.get("/api/messages/conversations", requireLogin, async (req, res) => {
    const userId = getLoggedInUserId(req);
    try {
        const [rows] = await db.query(
            `SELECT m.message_id, m.sender_id, m.recipient_id, m.message_text, m.created_at,
                    CASE WHEN m.sender_id = ? THEN m.recipient_id ELSE m.sender_id END AS other_user_id,
                    CASE WHEN m.sender_id = ? THEN m.recipient_id ELSE m.sender_id END AS user_id,
                    u.full_name, u.username, u.role, u.profile_image
             FROM civic_messages m
             JOIN users u ON u.user_id = CASE WHEN m.sender_id = ? THEN m.recipient_id ELSE m.sender_id END
             WHERE m.sender_id = ? OR m.recipient_id = ?
             ORDER BY m.message_id DESC LIMIT 500`,
            [userId, userId, userId, userId, userId]
        );
        const latest = new Map();
        for (const row of rows) if (!latest.has(Number(row.other_user_id))) latest.set(Number(row.other_user_id), row);
        return res.json({ success: true, conversations: [...latest.values()] });
    } catch (error) {
        console.error("Conversation list error:", error.message);
        return res.status(500).json({ success: false, message: "Unable to load conversations." });
    }
});

app.get("/api/messages/conversations/:userId", requireLogin, async (req, res) => {
    const userId = getLoggedInUserId(req);
    const otherId = Number(req.params.userId);
    if (!Number.isSafeInteger(otherId) || otherId < 1 || otherId === Number(userId)) return res.status(400).json({ success: false, message: "Invalid conversation." });
    try {
        const [users] = await db.query("SELECT user_id FROM users WHERE user_id = ? AND account_status = 'active' LIMIT 1", [otherId]);
        if (!users.length) return res.status(404).json({ success: false, message: "User not found." });
        const [messages] = await db.query(
            `SELECT message_id, sender_id, recipient_id, message_text, created_at FROM civic_messages
             WHERE (sender_id = ? AND recipient_id = ?) OR (sender_id = ? AND recipient_id = ?)
             ORDER BY message_id DESC LIMIT 100`, [userId, otherId, otherId, userId]
        );
        return res.json({ success: true, messages: messages.reverse() });
    } catch (error) {
        console.error("Message history error:", error.message);
        return res.status(500).json({ success: false, message: "Unable to load messages." });
    }
});

app.post("/api/messages/conversations/:userId", requireLogin, async (req, res) => {
    const senderId = getLoggedInUserId(req);
    const recipientId = Number(req.params.userId);
    const message = typeof req.body.message === "string" ? req.body.message.trim() : "";
    if (!Number.isSafeInteger(recipientId) || recipientId < 1 || recipientId === Number(senderId)) return res.status(400).json({ success: false, message: "Invalid recipient." });
    if (!message || message.length > 2000) return res.status(400).json({ success: false, message: "Messages must contain 1–2000 characters." });
    try {
        const [users] = await db.query("SELECT user_id FROM users WHERE user_id = ? AND account_status = 'active' LIMIT 1", [recipientId]);
        if (!users.length) return res.status(404).json({ success: false, message: "User not found." });
        const [result] = await db.query("INSERT INTO civic_messages (sender_id, recipient_id, message_text) VALUES (?, ?, ?)", [senderId, recipientId, message]);
        const [rows] = await db.query("SELECT message_id, sender_id, recipient_id, message_text, created_at FROM civic_messages WHERE message_id = ?", [result.insertId]);
        return res.status(201).json({ success: true, message: rows[0] });
    } catch (error) {
        console.error("Send message error:", error.message);
        return res.status(500).json({ success: false, message: "Unable to send this message." });
    }
});

app.delete("/api/messages/conversations/:userId", requireLogin, async (req, res) => {
    const userId = Number(getLoggedInUserId(req));
    const otherId = Number(req.params.userId);
    if (!Number.isSafeInteger(otherId) || otherId < 1 || otherId === userId) return res.status(400).json({ success: false, message: "Invalid conversation." });
    try {
        const [result] = await db.query(
            "DELETE FROM civic_messages WHERE (sender_id = ? AND recipient_id = ?) OR (sender_id = ? AND recipient_id = ?)",
            [userId, otherId, otherId, userId]
        );
        return res.json({ success: true, deleted: result.affectedRows });
    } catch (error) {
        console.error("Conversation deletion error:", error.message);
        return res.status(500).json({ success: false, message: "Unable to delete this conversation." });
    }
});

// 22. LOCAL CITIZEN NEWSFEED
// Uses browser-provided coordinates only for this request; there is no background tracking.
// ==========================================

app.get(
    "/api/citizen/newsfeed",
    requireRole("citizen"),
    async (req, res) => {
        const candidateLatitude = req.query.lat == null ? null : Number(req.query.lat);
        const candidateLongitude = req.query.lng == null ? null : Number(req.query.lng);
        const hasCenter =
            Number.isFinite(candidateLatitude) && candidateLatitude >= -90 && candidateLatitude <= 90 &&
            Number.isFinite(candidateLongitude) && candidateLongitude >= -180 && candidateLongitude <= 180;
        const latitude = hasCenter ? candidateLatitude : null;
        const longitude = hasCenter ? candidateLongitude : null;
        const radiusKm = Number(req.query.radiusKm || 10);

        if (!Number.isFinite(radiusKm) || radiusKm < 1 || radiusKm > 50) {
            return res.status(400).json({ success: false, message: "Choose a map radius between 1 and 50 km." });
        }

        try {
            const [reports] = await db.query(`
                SELECT
                    r.report_id,
                    u.user_id,
                    u.full_name AS author_name,
                    u.username AS author_username,
                    u.profile_image AS author_profile_image,
                    r.title,
                    r.description,
                    r.category,
                    r.location,
                    r.image_path,
                    r.latitude,
                    r.longitude,
                    r.status,
                    r.created_at,
                    r.updated_at,
                    CASE
                        WHEN ? IS NOT NULL AND ? IS NOT NULL
                            AND r.latitude IS NOT NULL AND r.longitude IS NOT NULL
                        THEN ROUND(6371 * ACOS(LEAST(1, GREATEST(-1,
                            SIN(RADIANS(?)) * SIN(RADIANS(r.latitude)) +
                            COS(RADIANS(?)) * COS(RADIANS(r.latitude)) *
                            COS(RADIANS(r.longitude) - RADIANS(?))
                        ))), 2)
                        ELSE NULL
                    END AS distance_km,
                    (SELECT COUNT(*) FROM report_comments rc WHERE rc.report_id = r.report_id) AS comment_count
                FROM reports r
                INNER JOIN users u ON u.user_id = r.user_id
                WHERE u.role = 'citizen'
                    AND u.account_status = 'active'
                HAVING (? IS NULL OR distance_km <= ?)
                ORDER BY
                    CASE WHEN distance_km IS NULL THEN 1 ELSE 0 END,
                    distance_km ASC,
                    r.created_at DESC, r.report_id DESC
            `, [latitude, longitude, latitude, latitude, longitude, hasCenter ? radiusKm : null, radiusKm]);

            await addImagesToReports(reports);
            for (const report of reports) {
                report.tracking_code = `CF-${report.report_id}`;
                report.images = report.images || [];
                if (!report.images.length && report.image_path) {
                    report.images = [{ image_path: report.image_path, image_url: report.image_path }];
                }
                report.comment_count = Number(report.comment_count || 0);
                report.distance_km = Number(report.distance_km || 0);
            }

            return res.json({ success: true, radiusKm, count: reports.length, reports });
        } catch (error) {
            console.error("Citizen newsfeed error:", error.message);
            return res.status(500).json({ success: false, message: "Unable to load nearby reports." });
        }
    }
);

app.get(
    "/api/citizen/reports/:reportId/comments",
    requireRole("citizen"),
    async (req, res) => {
        const reportId = Number(req.params.reportId);
        if (!Number.isSafeInteger(reportId) || reportId < 1) {
            return res.status(400).json({ success: false, message: "Invalid report ID." });
        }
        try {
            const [reports] = await db.query("SELECT report_id, user_id FROM reports WHERE report_id = ? LIMIT 1", [reportId]);
            if (!reports.length) return res.status(404).json({ success: false, message: "Report not found." });
            const [comments] = await db.query(`
                SELECT c.comment_id, c.comment_text, c.created_at, u.full_name AS author
                FROM report_comments c
                INNER JOIN users u ON u.user_id = c.user_id
                WHERE c.report_id = ?
                ORDER BY c.created_at ASC, c.comment_id ASC
            `, [reportId]);
            return res.json({ success: true, comments });
        } catch (error) {
            console.error("Citizen report comments error:", error.message);
            return res.status(500).json({ success: false, message: "Unable to load report comments." });
        }
    }
);

app.post(
    "/api/citizen/reports/:reportId/comments",
    requireRole("citizen"),
    async (req, res) => {
        const reportId = Number(req.params.reportId);
        const comment = typeof req.body.comment === "string" ? req.body.comment.trim() : "";
        if (!Number.isSafeInteger(reportId) || reportId < 1) {
            return res.status(400).json({ success: false, message: "Invalid report ID." });
        }
        if (!comment || comment.length > 1000) {
            return res.status(400).json({ success: false, message: "Write a comment of up to 1000 characters." });
        }
        try {
            const [reports] = await db.query("SELECT report_id, user_id FROM reports WHERE report_id = ? LIMIT 1", [reportId]);
            if (!reports.length) return res.status(404).json({ success: false, message: "Report not found." });
            const [result] = await db.query(
                "INSERT INTO report_comments (report_id, user_id, comment_text) VALUES (?, ?, ?)",
                [reportId, getLoggedInUserId(req), comment]
            );
            if (reports[0].user_id !== getLoggedInUserId(req)) {
                void notifyCitizenOfReportActivity({
                    userId: reports[0].user_id,
                    reportId,
                    eventType: "report_comment",
                    title: "New comment on your report",
                    body: `Someone commented on CF-${reportId}.`
                });
            }
            return res.status(201).json({
                success: true,
                comment: {
                    comment_id: result.insertId,
                    comment_text: comment,
                    author: getAuthenticatedUser(req).full_name || "Citizen",
                    created_at: new Date().toISOString()
                }
            });
        } catch (error) {
            console.error("Citizen comment submission error:", error.message);
            return res.status(500).json({ success: false, message: "Unable to post this comment." });
        }
    }
);


// ==========================================
// 23. CITIZEN LEADERBOARD
// Give 10 points for each report that has been accepted for action or resolved.
// Pending reports have not been validated yet; rejected reports never score.
// ==========================================

app.get(
    "/api/citizen/leaderboard",
    requireRole("citizen"),
    async (req, res) => {
        try {
            const citizenId = getLoggedInUserId(req);
            const [rows] = await db.query(`
                SELECT
                    u.user_id,
                    u.full_name,
                    u.profile_image,
                    COUNT(r.report_id) AS legitimate_reports
                FROM users u
                LEFT JOIN reports r
                    ON r.user_id = u.user_id
                    AND r.status IN ('in_progress', 'resolved')
                WHERE u.role = 'citizen'
                    AND u.account_status = 'active'
                GROUP BY u.user_id, u.full_name, u.profile_image
                ORDER BY legitimate_reports DESC, u.full_name ASC, u.user_id ASC
            `);

            const leaderboard = rows.map((row, index) => {
                const legitimateReports = Number(row.legitimate_reports || 0);
                return {
                    rank: index + 1,
                    name: row.full_name || "Citizen",
                    profileImage: row.profile_image || null,
                    legitimateReports,
                    points: legitimateReports * 10,
                    isCurrentUser: Number(row.user_id) === Number(citizenId)
                };
            });
            const current = leaderboard.find(entry => entry.isCurrentUser);

            return res.json({
                success: true,
                pointsPerLegitimateReport: 10,
                currentUser: {
                    rank: current ? current.rank : null,
                    legitimateReports: current ? current.legitimateReports : 0,
                    points: current ? current.points : 0,
                    profileImage: current ? current.profileImage : null
                },
                leaderboard
            });
        } catch (error) {
            console.error("Citizen leaderboard error:", error.message);
            return res.status(500).json({
                success: false,
                message: "Unable to load the citizen leaderboard."
            });
        }
    }
);


// ==========================================
// 24. MULTER ERROR HANDLER
// ==========================================

app.use(
    function (
        error,
        req,
        res,
        next
    ) {

        if (
            error instanceof
            multer.MulterError
        ) {

            // Too many files

            if (
                error.code ===
                "LIMIT_UNEXPECTED_FILE"
            ) {

                return res
                    .status(400)
                    .json({

                        success: false,

                        message:
                            req.path === "/api/citizen/profile"
                                ? "Upload one profile picture at a time."
                                : "You can upload a maximum of 3 images."

                    });

            }


            // File too large

            if (
                error.code ===
                "LIMIT_FILE_SIZE"
            ) {

                return res
                    .status(400)
                    .json({

                        success: false,

                        message:
                            req.path === "/api/citizen/profile"
                                ? "Profile picture must be 2 MB or smaller."
                                : "Each image must be 5 MB or smaller."

                    });

            }


            return res
                .status(400)
                .json({

                    success: false,

                    message:
                        error.message

                });

        }


        // File type error

        if (
            error.message ===
            "Only JPG, JPEG, PNG, and WebP images are allowed."
        ) {

            return res
                .status(400)
                .json({

                    success: false,

                    message:
                        error.message

                });

        }


        next(
            error
        );

    }
);


// ==========================================
// 23. START SERVER
// ==========================================

const PORT =
    process.env.PORT ||
    3000;


app.listen(
    PORT,
    () => {

        console.log(
            `Civic Fix server running at http://localhost:${PORT}`
        );


        console.log(
            `Image upload folder: ${reportsUploadDirectory}`
        );

    }
);
