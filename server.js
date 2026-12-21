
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
const { enqueueReportAnalysis } = require("./services/reportAiAnalysis");
const { ensureCitizenPointAwards, awardCitizenPointsForReport } = require("./services/citizenPointAwards");
const { hasInstitutionKey, selectInstitutionRecipients } = require("./scripts/institutionAnnouncementRouting");
const MySQLSessionStore = require("./config/sessionStore");
const { configured: cloudImageStorageConfigured, uploadLocalImage, destroyImage, publicIdFromUrl } = require("./config/cloudinary");
const {
    ensureReportStatisticsSchema,
    initializeReportStatistics,
    incrementSubmitted,
    incrementFixedOnce
} = require("./scripts/reportStatistics");



// ==========================================
// 2. CREATE EXPRESS APPLICATION
// ==========================================

const app = express();

// Render terminates HTTPS before forwarding requests to the Node service.
app.set("trust proxy", 1);

const sessionStore = process.env.NODE_ENV === "test" ? new session.MemoryStore() : new MySQLSessionStore();

if (process.env.NODE_ENV !== "test") {
    sessionStore.onReady()
        .then(() => console.log("MySQL session store is ready."))
        .catch(error => console.error("MySQL session store initialization failed:", error.message));
}

// Shared in-process cache and request pacing for the public geocoder.
const geocodeResultCache = new Map();
let geocodeRequestQueue = Promise.resolve();
let lastGeocodeRequestAt = 0;


// ==========================================
// 3. MIDDLEWARE
// ==========================================

app.use((req, res, next) => {
    const isHomepage = req.path === "/" || req.path === "/index.html";
    const contentSecurityPolicy = [
        "default-src 'self'",
        "base-uri 'self'",
        "object-src 'none'",
        "frame-ancestors 'self'",
        "form-action 'self' https:",
        "script-src 'self' https://accounts.google.com https://cdn.jsdelivr.net",
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdn.jsdelivr.net",
        "img-src 'self' data: blob: https:",
        "font-src 'self' data: https://fonts.gstatic.com",
        "connect-src 'self' https: wss:",
        "frame-src https://accounts.google.com https://www.google.com",
        "upgrade-insecure-requests"
    ];

    if (isHomepage) {
        contentSecurityPolicy.push(
            "require-trusted-types-for 'script'",
            "trusted-types civicfix-translations"
        );
    }

    res.setHeader("Content-Security-Policy", contentSecurityPolicy.join("; "));
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "SAMEORIGIN");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader("Cross-Origin-Opener-Policy", "same-origin-allow-popups");
    res.setHeader("Permissions-Policy", "geolocation=(self), camera=(), microphone=()");

    if (req.secure && process.env.NODE_ENV === "production") {
        res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains; preload");
    }

    next();
});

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

// Institution operations APIs (role checks are enforced by the router per endpoint).
app.use("/api/institution/operations", require("./routes/institution-operations"));

// Admin portal APIs are mounted before the legacy admin endpoints below.
app.use("/api/admin", requireRole("admin"), require("./routes/admin"));

app.get("/api/notifications", requireRole("citizen", "admin", "authority", "institution"), async (req, res) => {
    try {
        const id = getLoggedInUserId(req);
        const role = String(req.session.user.role || "").toLowerCase();
        const [notificationResult, countResult] = await Promise.all([
            db.query(
                `SELECT a.announcement_id, a.title, a.message, a.audience, a.report_id, a.created_at,
                        CASE
                            WHEN u.user_id IS NULL THEN 'system'
                            WHEN LOWER(u.role) = 'institution' THEN 'institution'
                            WHEN LOWER(u.role) = 'admin' THEN 'admin'
                            WHEN LOWER(u.role) = 'authority' THEN 'authority'
                            ELSE 'citizen'
                        END AS sender_type,
                        COALESCE(i.institution_name, u.full_name, 'Civic Fix System') AS sender_name,
                        u.full_name AS sender_person_name, u.role AS sender_role,
                        u.profile_image AS sender_profile_image,
                        i.institution_name AS sender_institution_name,
                        i.logo_url AS sender_institution_logo,
                        r.title AS report_title,
                        (rd.announcement_id IS NOT NULL) AS is_read
                 FROM admin_announcements a
                 LEFT JOIN users u ON u.user_id = a.created_by_user_id
                 LEFT JOIN institution_user_accounts iu ON iu.user_id = u.user_id
                 LEFT JOIN institutions i ON i.institution_id = iu.institution_id
                 LEFT JOIN reports r ON r.report_id = a.report_id
                 LEFT JOIN admin_announcement_reads rd ON rd.announcement_id = a.announcement_id AND rd.user_id = ?
                 WHERE a.audience = 'all' OR a.audience = ? OR (a.audience = 'user' AND a.recipient_user_id = ?)
                 ORDER BY a.created_at DESC LIMIT 100`, [id, role, id]
            ),
            db.query(
                `SELECT COUNT(*) AS unread_count
                 FROM admin_announcements a
                 LEFT JOIN admin_announcement_reads rd ON rd.announcement_id = a.announcement_id AND rd.user_id = ?
                 WHERE rd.announcement_id IS NULL
                   AND (a.audience = 'all' OR a.audience = ? OR (a.audience = 'user' AND a.recipient_user_id = ?))`,
                [id, role, id]
            )
        ]);
        const notifications = notificationResult[0];
        const countRow = countResult[0][0];
        return res.json({ success: true, notifications, unreadCount: Number(countRow?.unread_count || 0) });
    } catch (error) {
        console.error("Notifications load error:", error.message);
        return res.status(500).json({ success: false, message: "Unable to load notifications." });
    }
});

app.get("/api/notifications/unread-count", requireRole("citizen", "admin", "authority", "institution"), async (req, res) => {
    try {
        const id = getLoggedInUserId(req);
        const role = String(req.session.user.role || "").toLowerCase();
        const [[row]] = await db.query(
            `SELECT COUNT(*) AS unread_count
             FROM admin_announcements a
             LEFT JOIN admin_announcement_reads rd ON rd.announcement_id = a.announcement_id AND rd.user_id = ?
             WHERE rd.announcement_id IS NULL
               AND (a.audience = 'all' OR a.audience = ? OR (a.audience = 'user' AND a.recipient_user_id = ?))`,
            [id, role, id]
        );
        return res.json({ success: true, unreadCount: Number(row?.unread_count || 0) });
    } catch (error) {
        console.error("Unread notification count error:", error.message);
        return res.status(500).json({ success: false, message: "Unable to load unread notification count." });
    }
});

app.post("/api/notifications/:announcementId/read", requireRole("citizen", "admin", "authority", "institution"), async (req, res) => {
    const announcementId = Number(req.params.announcementId);
    if (!Number.isSafeInteger(announcementId) || announcementId < 1) return res.status(400).json({ success: false, message: "Invalid notification." });
    try {
        const id = getLoggedInUserId(req);
        const role = String(req.session.user.role || "").toLowerCase();
        const [result] = await db.query(
            `INSERT IGNORE INTO admin_announcement_reads (announcement_id, user_id)
             SELECT a.announcement_id, ?
             FROM admin_announcements a
             WHERE a.announcement_id = ?
               AND (a.audience = 'all' OR a.audience = ? OR (a.audience = 'user' AND a.recipient_user_id = ?))`,
            [id, announcementId, role, id]
        );
        if (!result.affectedRows) {
            const [visible] = await db.query(
                "SELECT announcement_id FROM admin_announcements WHERE announcement_id = ? AND (audience = 'all' OR audience = ? OR (audience = 'user' AND recipient_user_id = ?)) LIMIT 1",
                [announcementId, role, id]
            );
            if (!visible.length) return res.status(404).json({ success: false, message: "Notification not found." });
        }
        return res.json({ success: true });
    } catch (error) {
        console.error("Notification read error:", error.message);
        return res.status(500).json({ success: false, message: "Unable to update this notification." });
    }
});

app.post("/api/notifications/read-all", requireRole("citizen", "admin", "authority", "institution"), async (req, res) => {
    try {
        const id = getLoggedInUserId(req);
        const role = String(req.session.user.role || "").toLowerCase();
        const [result] = await db.query(
            `INSERT IGNORE INTO admin_announcement_reads (announcement_id, user_id)
             SELECT a.announcement_id, ?
             FROM admin_announcements a
             LEFT JOIN admin_announcement_reads rd ON rd.announcement_id = a.announcement_id AND rd.user_id = ?
             WHERE rd.announcement_id IS NULL
               AND (a.audience = 'all' OR a.audience = ? OR (a.audience = 'user' AND a.recipient_user_id = ?))`,
            [id, id, role, id]
        );
        return res.json({ success: true, markedRead: Number(result.affectedRows || 0) });
    } catch (error) {
        console.error("Mark all notifications read error:", error.message);
        return res.status(500).json({ success: false, message: "Unable to mark notifications as read." });
    }
});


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


// Check if user is logged in

async function requireLogin(
    req,
    res,
    next
) {

    if (
        !req.session.user
    ) {

        return res
            .status(401)
            .json({

                success: false,

                message:
                    "Please log in first."

            });

    }

    try {
        const [[account]] = await db.query("SELECT account_status FROM users WHERE user_id = ? LIMIT 1", [req.session.user.user_id]);
        if (!account || account.account_status !== "active") {
            return req.session.destroy(() => res.status(403).json({ success: false, message: "This account is blocked or inactive. Contact an administrator." }));
        }
        next();
    } catch (error) { next(error); }

}


// ------------------------------------------
// Check user role
// ------------------------------------------

function requireRole(
    ...allowedRoles
) {

    return async function (
        req,
        res,
        next
    ) {

        if (
            !req.session.user
        ) {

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
                req.session.user.role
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


        try {
            const [[account]] = await db.query("SELECT account_status FROM users WHERE user_id = ? LIMIT 1", [req.session.user.user_id]);
            if (!account || account.account_status !== "active") {
                return req.session.destroy(() => res.status(403).json({ success: false, message: "This account is blocked or inactive. Contact an administrator." }));
            }
            next();
        } catch (error) { next(error); }

    };

}


// ------------------------------------------
// Get logged-in user ID
// ------------------------------------------

function getLoggedInUserId(
    req
) {

    return req.session.user.user_id;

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

// Public read-only homepage totals. Mutation is restricted to the transactional
// report submission and status-update handlers below.
app.get("/api/public/statistics", async (_req, res) => {
    let connection;
    try {
        await ensureReportStatisticsSchema(db);
        connection = await db.getConnection();
        await connection.beginTransaction();
        await initializeReportStatistics(connection);
        const [[statistics]] = await connection.query(
            "SELECT total_submitted, total_fixed FROM public_report_statistics WHERE statistics_id = 1"
        );
        await connection.commit();
        return res.json({ success: true, statistics });
    } catch (error) {
        await connection?.rollback().catch(() => {});
        console.error("Public report statistics error:", error.message);
        return res.status(500).json({ success: false, message: "Live report statistics are temporarily unavailable." });
    } finally {
        connection?.release();
    }
});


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

                        }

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
                req.session.user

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


                res.clearCookie(
                    "connect.sid"
                );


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

            const sql = `

                SELECT

                    r.report_id,

                    r.tracking_code,

                    r.title,

                    r.description,

                    r.location_address,

                    r.latitude,

                    r.longitude,

                    r.priority,

                    r.status,

                    r.created_at,

                    u.full_name
                        AS citizen_name,

                    c.category_name,

                    i.institution_name,

                    ai.suggested_priority,

                    ai.confidence_score,

                    ai.is_suspicious,

                    ai.is_possible_duplicate,

                    ai.explanation
                        AS ai_explanation,

                    ai.review_status
                        AS ai_review_status,

                    ai.image_analysis_summary,

                    ai.image_overall_relevance,

                    ai.image_confidence_score,

                    ai.image_analysis_status,

                    ai_category.category_name
                        AS ai_suggested_category

                FROM reports r

                LEFT JOIN users u
                    ON r.citizen_id =
                    u.user_id

                LEFT JOIN issue_categories c
                    ON r.category_id =
                    c.category_id

                LEFT JOIN institutions i
                    ON r.assigned_institution_id =
                    i.institution_id

                LEFT JOIN (

                    SELECT
                        a1.*

                    FROM ai_analyses a1

                    INNER JOIN (

                        SELECT

                            report_id,

                            MAX(analysis_id)
                                AS latest_analysis_id

                        FROM ai_analyses

                        GROUP BY report_id

                    ) a2

                        ON a1.analysis_id =
                        a2.latest_analysis_id

                ) ai

                    ON r.report_id =
                    ai.report_id

                LEFT JOIN issue_categories
                    ai_category

                    ON ai.suggested_category_id =
                    ai_category.category_id

                ORDER BY
                    created_at DESC

            `;


            const [reports] =
                await db.query(
                    sql
                );


            // Add images

            await addImagesToReports(
                reports
            );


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

            const sql = `

                SELECT

                    COUNT(*)
                        AS total_reports,

                    SUM(

                        CASE

                            WHEN status IN (

                                'submitted',

                                'under_review'

                            )

                            THEN 1

                            ELSE 0

                        END

                    )
                        AS pending_reports,

                    SUM(

                        CASE

                            WHEN status IN (

                                'forwarded',

                                'in_progress'

                            )

                            THEN 1

                            ELSE 0

                        END

                    )
                        AS forwarded_reports,

                    SUM(

                        CASE

                            WHEN status NOT IN (

                                'rejected',

                                'closed'

                            )

                            AND EXISTS (

                                SELECT 1

                                FROM ai_analyses a

                                WHERE a.report_id =
                                    reports.report_id

                                AND (

                                    a.is_suspicious = 1

                                    OR

                                    a.is_possible_duplicate = 1

                                )

                            )

                            THEN 1

                            ELSE 0

                        END

                    )
                        AS flagged_reports

                FROM reports

            `;


            const [result] =
                await db.query(
                    sql
                );


            res.json({

                success: true,

                stats:
                    result[0]

            });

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


// ==========================================
// INSTITUTION PORTAL
// ==========================================

app.get("/api/authority/profile", requireRole("authority"), async (req, res) => {
    try {
        const userId = getLoggedInUserId(req);
        const [rows] = await db.query(
            `SELECT u.user_id, u.full_name, u.username, u.role, u.profile_image,
                    i.institution_name, i.logo_url AS institution_logo
             FROM users u
             LEFT JOIN institution_user_accounts iu ON iu.user_id = u.user_id
             LEFT JOIN institutions i ON i.institution_id = iu.institution_id
             WHERE u.user_id = ? AND LOWER(u.role) = 'authority' LIMIT 1`,
            [userId]
        );
        if (!rows.length) return res.status(404).json({ success: false, message: "Authority profile not found." });
        return res.json({ success: true, profile: rows[0] });
    } catch (error) {
        console.error("Authority profile load error:", error.message);
        return res.status(500).json({ success: false, message: "Unable to load authority profile." });
    }
});

app.get("/api/authority/dashboard", requireRole("authority"), async (req, res) => {
    try {
        const [rows] = await db.query(
            `SELECT r.report_id, CONCAT('CF-', r.report_id) AS tracking_code,
                    r.title, r.status, a.priority, r.created_at, r.updated_at,
                    a.report_id AS assignment_id, a.assigned_at,
                    COALESCE(i.institution_name, 'Unassigned') AS institution_name,
                    i.logo_url AS institution_logo,
                    GREATEST(r.updated_at, COALESCE(s.updated_at, r.updated_at)) AS latest_activity_at,
                    s.end_date AS institution_target_end_date,
                    CASE WHEN a.report_id IS NULL
                              AND LOWER(r.status) IN ('submitted', 'under_review', 'pending')
                              AND TIMESTAMPDIFF(HOUR, r.created_at, CURRENT_TIMESTAMP) >= 120
                         THEN 1 ELSE 0 END AS forwarding_sla_breached,
                    DATE_ADD(r.created_at, INTERVAL 5 DAY) AS forwarding_deadline_at,
                    CASE WHEN s.end_date < CURRENT_DATE
                              AND r.status NOT IN ('resolved', 'closed', 'rejected')
                         THEN 1 ELSE 0 END AS schedule_overdue
             FROM reports r
             LEFT JOIN admin_report_assignments a ON a.report_id = r.report_id
             LEFT JOIN institutions i ON i.institution_id = a.institution_id
             LEFT JOIN institution_report_schedules s ON s.report_id = r.report_id
                                                     AND s.institution_id = a.institution_id
             WHERE LOWER(r.status) IN ('submitted', 'under_review', 'forwarded', 'pending', 'in_progress')
             ORDER BY r.created_at ASC LIMIT 1000`
        );
        const [feedback] = await db.query(
            `SELECT c.comment_id, c.comment_text, c.comment_image_urls, c.created_at, r.report_id,
                    CONCAT('CF-', r.report_id) AS tracking_code, r.title,
                    u.full_name AS citizen_name, u.profile_image AS citizen_profile_image,
                    i.institution_name, i.logo_url AS institution_logo
             FROM report_comments c
             JOIN reports r ON r.report_id = c.report_id
             JOIN users u ON u.user_id = c.user_id
             LEFT JOIN admin_report_assignments a ON a.report_id = r.report_id
             LEFT JOIN institutions i ON i.institution_id = a.institution_id
             WHERE u.role = 'citizen'
             ORDER BY c.created_at DESC, c.comment_id DESC LIMIT 100`
        );
        const today = Date.now();
        const dayCount = value => Math.max(0, Math.floor((today - new Date(value || today).getTime()) / 86400000));
        const cases = rows.map(report => {
            const status = String(report.status || "").toLowerCase();
            const awaitingAdminForward = !report.assignment_id && ["submitted", "under_review", "pending"].includes(status);
            const targetDays = status === "in_progress" ? 14 : 7;
            const ageDays = dayCount(report.created_at);
            const daysSinceUpdate = dayCount(report.latest_activity_at || report.updated_at || report.created_at);
            const hasInstitutionSchedule = Boolean(report.institution_target_end_date);
            const forwardingSlaBreached = Number(report.forwarding_sla_breached) === 1;
            return { ...report, awaiting_admin_forward: awaitingAdminForward,
                target_days: targetDays, age_days: ageDays, days_since_update: daysSinceUpdate,
                is_forwarding_sla_breached: forwardingSlaBreached,
                is_overdue: Number(report.schedule_overdue) === 1 || (!hasInstitutionSchedule && !awaitingAdminForward && ageDays > targetDays),
                is_sla_breached: forwardingSlaBreached || (!awaitingAdminForward && daysSinceUpdate > targetDays) };
        });
        const institutionMap = new Map();
        cases.filter(report => report.is_overdue || report.is_forwarding_sla_breached).forEach(report => {
            const key = report.institution_name || "Unassigned";
            const value = institutionMap.get(key) || { institution_name: key, overdue_cases: 0, oldest_case_days: 0 };
            value.overdue_cases += 1;
            value.oldest_case_days = Math.max(value.oldest_case_days, report.age_days);
            institutionMap.set(key, value);
        });
        const repeatedDelays = [...institutionMap.values()].filter(item => item.overdue_cases > 1)
            .sort((a, b) => b.overdue_cases - a.overdue_cases || b.oldest_case_days - a.oldest_case_days);
        const forwardingBreaches = cases.filter(report => report.is_forwarding_sla_breached);
        return res.json({ success: true,
            sla_policy: { admin_forward_days: 5, awaiting_days: 7, in_progress_days: 14 },
            stats: { overdue_cases: cases.filter(report => report.is_overdue).length,
                sla_breaches: cases.filter(report => report.is_sla_breached).length,
                admin_forwarding_breaches: forwardingBreaches.length,
                awaiting_admin_forward: cases.filter(report => report.awaiting_admin_forward).length,
                citizen_feedback: feedback.length, repeated_delays: repeatedDelays.length },
            cases: cases.sort((a, b) => Number(b.is_forwarding_sla_breached) - Number(a.is_forwarding_sla_breached) || Number(b.is_sla_breached) - Number(a.is_sla_breached) || b.age_days - a.age_days),
            feedback, repeated_delays: repeatedDelays });
    } catch (error) {
        console.error("Authority dashboard error:", error.message);
        return res.status(500).json({ success: false, message: "Unable to load authority oversight data." });
    }
});

app.get("/api/authority/announcements", requireRole("authority"), async (req, res) => {
    try {
        const [announcements] = await db.query(
            `SELECT MIN(a.announcement_id) AS announcement_id, a.title, a.message,
                    GROUP_CONCAT(DISTINCT CASE WHEN a.audience IN ('citizen', 'admin', 'institution') THEN a.audience END ORDER BY a.audience SEPARATOR ',') AS audiences,
                    GROUP_CONCAT(DISTINCT i.institution_name ORDER BY i.institution_name SEPARATOR ', ') AS institution_names,
                    a.created_at
             FROM admin_announcements a
             LEFT JOIN users recipient ON a.audience = 'user' AND recipient.user_id = a.recipient_user_id AND recipient.role = 'institution'
             LEFT JOIN institution_user_accounts mapping ON mapping.user_id = recipient.user_id
             LEFT JOIN institutions i ON i.institution_id = mapping.institution_id
             WHERE a.created_by_user_id = ?
               AND (a.audience IN ('citizen', 'admin', 'institution') OR (a.audience = 'user' AND a.report_id IS NULL AND recipient.user_id IS NOT NULL))
             GROUP BY a.title, a.message, a.created_at
             ORDER BY a.created_at DESC LIMIT 50`,
            [getLoggedInUserId(req)]
        );
        return res.json({ success: true, announcements });
    } catch (error) {
        console.error("Authority announcements load error:", error.message);
        return res.status(500).json({ success: false, message: "Unable to load your announcements." });
    }
});

app.post("/api/authority/announcements", requireRole("authority"), async (req, res) => {
    const title = typeof req.body?.title === "string" ? req.body.title.trim() : "";
    const message = typeof req.body?.message === "string" ? req.body.message.trim() : "";
    const allowedAudiences = new Set(["citizen", "admin", "institution"]);
    const audiences = Array.isArray(req.body?.audiences) ? [...new Set(req.body.audiences.map(value => String(value).toLowerCase()))] : [];
    const institutionKey = String(req.body?.institution_key || "").toLowerCase();
    const includesInstitution = audiences.includes("institution");
    if (!title || title.length > 200 || !message || message.length > 3000 || !audiences.length || audiences.some(audience => !allowedAudiences.has(audience))) {
        return res.status(400).json({ success: false, message: "Enter a title, message and at least one valid audience." });
    }
    if (includesInstitution && !hasInstitutionKey(institutionKey)) {
        return res.status(400).json({ success: false, message: "Choose WASA, City Corporation, or Pollibiddut." });
    }
    let connection;
    try {
        connection = await db.getConnection();
        let institutionRecipients = [];
        if (includesInstitution) {
            const [accounts] = await connection.query(
                `SELECT u.user_id, i.institution_name
                 FROM users u
                 JOIN institution_user_accounts mapping ON mapping.user_id = u.user_id
                 JOIN institutions i ON i.institution_id = mapping.institution_id
                 WHERE u.role = 'institution' AND u.account_status = 'active'`
            );
            institutionRecipients = selectInstitutionRecipients(accounts, institutionKey);
            if (!institutionRecipients.length) {
                return res.status(409).json({ success: false, message: "No active user account is linked to the selected institution." });
            }
        }
        await connection.beginTransaction();
        for (const audience of audiences) {
            if (audience === "institution") {
                for (const recipient of institutionRecipients) {
                    await connection.query(
                        `INSERT INTO admin_announcements (title, message, audience, recipient_user_id, report_id, created_by_user_id)
                         VALUES (?, ?, 'user', ?, NULL, ?)`,
                        [title, message, recipient.user_id, getLoggedInUserId(req)]
                    );
                }
            } else {
                await connection.query(
                    `INSERT INTO admin_announcements (title, message, audience, recipient_user_id, report_id, created_by_user_id)
                     VALUES (?, ?, ?, NULL, NULL, ?)`,
                    [title, message, audience, getLoggedInUserId(req)]
                );
            }
        }
        await connection.commit();
        return res.status(201).json({ success: true, message: "Announcement published.", audiences, institution_key: includesInstitution ? institutionKey : null });
    } catch (error) {
        await connection?.rollback().catch(() => {});
        console.error("Authority announcement publish error:", error.message);
        return res.status(500).json({ success: false, message: "Unable to publish the announcement." });
    } finally { connection?.release(); }
});

async function getInstitutionAccount(userId) {
    const [rows] = await db.query(
        `SELECT i.institution_id, i.institution_name, i.logo_url, u.user_id, u.full_name, u.email
         FROM institution_user_accounts m
         JOIN institutions i ON i.institution_id = m.institution_id
         JOIN users u ON u.user_id = m.user_id
         WHERE m.user_id = ? AND u.account_status = 'active'
         LIMIT 1`, [userId]
    );
    return rows[0] || null;
}

function isValidDateOnly(value) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const parsed = new Date(`${value}T00:00:00.000Z`);
    return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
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

app.get("/api/institution/announcements", requireRole("institution"), async (req, res) => {
    try {
        const [announcements] = await db.query(
            `SELECT MIN(announcement_id) AS announcement_id, title, message,
                    GROUP_CONCAT(DISTINCT audience ORDER BY audience SEPARATOR ',') AS audiences,
                    created_at
             FROM admin_announcements
             WHERE created_by_user_id = ? AND audience IN ('citizen', 'admin', 'authority')
             GROUP BY title, message, created_at
             ORDER BY created_at DESC LIMIT 50`,
            [getLoggedInUserId(req)]
        );
        return res.json({ success: true, announcements });
    } catch (error) {
        console.error("Institution announcements load error:", error.message);
        return res.status(500).json({ success: false, message: "Unable to load your announcements." });
    }
});

app.post("/api/institution/announcements", requireRole("institution"), async (req, res) => {
    const title = typeof req.body?.title === "string" ? req.body.title.trim() : "";
    const message = typeof req.body?.message === "string" ? req.body.message.trim() : "";
    const allowedAudiences = new Set(["citizen", "admin", "authority"]);
    const audiences = Array.isArray(req.body?.audiences) ? [...new Set(req.body.audiences.map(value => String(value).toLowerCase()))] : [];
    if (!title || title.length > 200 || !message || message.length > 3000 || !audiences.length || audiences.some(audience => !allowedAudiences.has(audience))) {
        return res.status(400).json({ success: false, message: "Enter a title, message and at least one valid audience." });
    }
    let connection;
    try {
        connection = await db.getConnection();
        await connection.beginTransaction();
        for (const audience of audiences) {
            await connection.query(
                `INSERT INTO admin_announcements (title, message, audience, recipient_user_id, report_id, created_by_user_id)
                 VALUES (?, ?, ?, NULL, NULL, ?)`,
                [title, message, audience, getLoggedInUserId(req)]
            );
        }
        await connection.commit();
        return res.status(201).json({ success: true, message: "Announcement published.", audiences });
    } catch (error) {
        await connection?.rollback().catch(() => {});
        console.error("Institution announcement publish error:", error.message);
        return res.status(500).json({ success: false, message: "Unable to publish the announcement." });
    } finally { connection?.release(); }
});

app.get("/api/institution/reports", requireRole("institution"), async (req, res) => {
    try {
        const account = await getInstitutionAccount(getLoggedInUserId(req));
        if (!account) return res.status(403).json({ success: false, message: "Your account is not linked to an institution." });
        const [reports] = await db.query(
            `SELECT r.report_id, CONCAT('CF-', r.report_id) AS tracking_code, r.title, r.description,
                    r.location AS location_address, r.latitude, r.longitude, a.priority,
                    r.status, r.created_at, u.full_name AS citizen_name,
                    r.category AS category_name, i.institution_name,
                    DATE_FORMAT(s.start_date, '%Y-%m-%d') AS schedule_start_date,
                    DATE_FORMAT(s.end_date, '%Y-%m-%d') AS schedule_end_date,
                    s.overdue_notified_at,
                    CASE WHEN s.end_date < CURRENT_DATE AND r.status NOT IN ('resolved', 'closed', 'rejected') THEN 1 ELSE 0 END AS work_overdue,
                    rn.resolution_note, rn.updated_at AS resolution_note_updated_at
             FROM reports r
             LEFT JOIN users u ON u.user_id = r.user_id
             JOIN admin_report_assignments a ON a.report_id = r.report_id
             JOIN institutions i ON i.institution_id = a.institution_id
             LEFT JOIN institution_report_schedules s ON s.report_id = r.report_id AND s.institution_id = a.institution_id
             LEFT JOIN institution_report_resolution_notes rn ON rn.report_id = r.report_id AND rn.institution_id = a.institution_id
             WHERE a.institution_id = ?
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

app.put("/api/institution/reports/:reportId/schedule", requireRole("institution"), async (req, res) => {
    const reportId = Number(req.params.reportId);
    const startDate = req.body?.start_date;
    const endDate = req.body?.end_date;
    if (!Number.isSafeInteger(reportId) || reportId < 1 || !isValidDateOnly(startDate) || !isValidDateOnly(endDate) || endDate < startDate) {
        return res.status(400).json({ success: false, message: "Choose valid start and target completion dates." });
    }

    const connection = await db.getConnection();
    try {
        const account = await getInstitutionAccount(getLoggedInUserId(req));
        if (!account) return res.status(403).json({ success: false, message: "Your account is not linked to an institution." });
        await connection.beginTransaction();
        const [assigned] = await connection.query(
            `SELECT r.report_id, r.user_id, r.title, r.status
             FROM reports r JOIN admin_report_assignments a ON a.report_id = r.report_id
             WHERE r.report_id = ? AND a.institution_id = ? FOR UPDATE`,
            [reportId, account.institution_id]
        );
        if (!assigned.length) {
            await connection.rollback();
            return res.status(404).json({ success: false, message: "This report is not assigned to your institution." });
        }
        const report = assigned[0];
        await connection.query(
            `INSERT INTO institution_report_schedules
                (report_id, institution_id, start_date, end_date, created_by_user_id, overdue_notified_at)
             VALUES (?, ?, ?, ?, ?, NULL)
             ON DUPLICATE KEY UPDATE institution_id = VALUES(institution_id), start_date = VALUES(start_date),
                end_date = VALUES(end_date), created_by_user_id = VALUES(created_by_user_id), overdue_notified_at = NULL`,
            [reportId, account.institution_id, startDate, endDate, getLoggedInUserId(req)]
        );

        await connection.query(
            `INSERT INTO report_status_history
             (report_id, old_status, new_status, actor_user_id, actor_role, action_label, remarks)
             VALUES (?, ?, ?, ?, 'institution', 'Work schedule set', ?)`,
            [reportId, report.status || "pending", report.status || "pending", getLoggedInUserId(req),
             `Planned work dates: ${startDate} to ${endDate}.`]
        );
        const scheduleText = `${account.institution_name} plans to work on “${report.title || `Report CF-${reportId}`}” from ${startDate} through ${endDate}.`;
        if (report.user_id) {
            await connection.query(
                `INSERT INTO admin_announcements (title, message, audience, recipient_user_id, report_id, created_by_user_id)
                 VALUES ('Institution work schedule', ?, 'user', ?, ?, ?)`,
                [scheduleText, report.user_id, reportId, getLoggedInUserId(req)]
            );
        }
        await connection.query(
            `INSERT INTO admin_announcements (title, message, audience, recipient_user_id, report_id, created_by_user_id)
             VALUES ('Institution work schedule', ?, 'admin', NULL, ?, ?)`,
            [scheduleText, reportId, getLoggedInUserId(req)]
        );
        await connection.commit();
        return res.json({ success: true, message: "Work schedule saved. The citizen and administrators were notified." });
    } catch (error) {
        await connection.rollback().catch(() => {});
        console.error("Institution schedule update error:", error.message);
        return res.status(500).json({ success: false, message: "Unable to save the work schedule." });
    } finally {
        connection.release();
    }
});

app.post(
    "/api/institution/reports/:reportId/comments",
    requireRole("institution"),
    upload.array("images", 3),
    async (req, res) => {
        const reportId = Number(req.params.reportId);
        const comment = typeof req.body?.comment === "string" ? req.body.comment.trim() : "";
        const files = req.files || [];
        const storedImages = [];
        const cloudAssets = [];
        const reject = (status, message) => {
            deleteUploadedFiles(files);
            return res.status(status).json({ success: false, message });
        };
        if (!Number.isSafeInteger(reportId) || reportId < 1) return reject(400, "Invalid report.");
        if ((!comment && !files.length) || comment.length > 1000) return reject(400, "Write an explanation of up to 1000 characters or attach a photo.");
        if (files.length && !cloudImageStorageConfigured && process.env.NODE_ENV === "production") return reject(503, "Image storage is not configured yet.");

        const connection = await db.getConnection();
        try {
            for (const file of files) {
                const asset = await uploadLocalImage(file.path, "reports", path.parse(file.filename).name);
                if (asset) cloudAssets.push(asset.publicId);
                storedImages.push(asset ? asset.url : "/uploads/reports/" + file.filename);
            }
            if (cloudAssets.length) deleteUploadedFiles(files);
            const account = await getInstitutionAccount(getLoggedInUserId(req));
            if (!account) {
                await connection.rollback().catch(() => {});
                deleteUploadedFiles(files);
                for (const id of cloudAssets) await destroyImage(id);
                return res.status(403).json({ success: false, message: "Your account is not linked to an institution." });
            }
            await connection.beginTransaction();
            const [assigned] = await connection.query(
                "SELECT r.report_id, r.user_id, r.title, r.status FROM reports r JOIN admin_report_assignments a ON a.report_id = r.report_id WHERE r.report_id = ? AND a.institution_id = ? FOR UPDATE",
                [reportId, account.institution_id]
            );
            if (!assigned.length) {
                await connection.rollback();
                deleteUploadedFiles(files);
                for (const id of cloudAssets) await destroyImage(id);
                return res.status(404).json({ success: false, message: "This report is not assigned to your institution." });
            }
            const report = assigned[0];
            const [result] = await connection.query(
                "INSERT INTO report_comments (report_id, user_id, comment_text, comment_image_urls) VALUES (?, ?, ?, ?)",
                [reportId, getLoggedInUserId(req), comment || "Shared progress photos.", storedImages.length ? JSON.stringify(storedImages) : null]
            );
            await connection.query(
                "INSERT INTO report_status_history (report_id, old_status, new_status, actor_user_id, actor_role, action_label, remarks) VALUES (?, ?, ?, ?, 'institution', 'Institution update', ?)",
                [reportId, report.status || "pending", report.status || "pending", getLoggedInUserId(req), comment || "Shared progress photos."]
            );
            const message = account.institution_name + " update on “" + (report.title || ("Report CF-" + reportId)) + "”: " + (comment || "Progress photos added.");
            if (report.user_id) {
                await connection.query(
                    "INSERT INTO admin_announcements (title, message, audience, recipient_user_id, report_id, created_by_user_id) VALUES ('Institution report update', ?, 'user', ?, ?, ?)",
                    [message, report.user_id, reportId, getLoggedInUserId(req)]
                );
            }
            await connection.query(
                "INSERT INTO admin_announcements (title, message, audience, recipient_user_id, report_id, created_by_user_id) VALUES ('Institution report update', ?, 'admin', NULL, ?, ?)",
                [message, reportId, getLoggedInUserId(req)]
            );
            await connection.commit();
            return res.status(201).json({ success: true, message: "Progress update posted.", comment_id: result.insertId });
        } catch (error) {
            await connection.rollback().catch(() => {});
            deleteUploadedFiles(files);
            for (const id of cloudAssets) await destroyImage(id);
            console.error("Institution report comment error:", error.message);
            return res.status(500).json({ success: false, message: "Unable to post the report explanation." });
        } finally {
            connection.release();
        }
    }
);

app.put(
    "/api/institution/reports/:reportId/resolution-note",
    requireRole("institution"),
    upload.array("images", 3),
    async (req, res) => {
        const reportId = Number(req.params.reportId);
        const resolutionNote = typeof req.body?.resolution_note === "string" ? req.body.resolution_note.trim() : "";
        const files = req.files || [];
        const storedImages = [];
        const cloudAssets = [];
        const reject = (status, message) => {
            deleteUploadedFiles(files);
            return res.status(status).json({ success: false, message });
        };
        if (!Number.isSafeInteger(reportId) || reportId < 1) return reject(400, "Invalid report.");
        if ((!resolutionNote && !files.length) || resolutionNote.length > 3000) return reject(400, "Write a resolution note of up to 3000 characters or attach a photo.");
        if (files.length && !cloudImageStorageConfigured && process.env.NODE_ENV === "production") return reject(503, "Image storage is not configured yet.");

        let connection;
        try {
            for (const file of files) {
                const asset = await uploadLocalImage(file.path, "reports", path.parse(file.filename).name);
                if (asset) cloudAssets.push(asset.publicId);
                storedImages.push(asset ? asset.url : "/uploads/reports/" + file.filename);
            }
            if (cloudAssets.length) deleteUploadedFiles(files);
            const account = await getInstitutionAccount(getLoggedInUserId(req));
            if (!account) {
                deleteUploadedFiles(files);
                for (const id of cloudAssets) await destroyImage(id);
                return res.status(403).json({ success: false, message: "Your account is not linked to an institution." });
            }
            connection = await db.getConnection();
            await connection.beginTransaction();
            const [assigned] = await connection.query(
                "SELECT r.report_id, r.user_id, r.title, r.status FROM reports r JOIN admin_report_assignments a ON a.report_id = r.report_id WHERE r.report_id = ? AND a.institution_id = ? FOR UPDATE",
                [reportId, account.institution_id]
            );
            if (!assigned.length) {
                await connection.rollback();
                for (const id of cloudAssets) await destroyImage(id);
                return res.status(404).json({ success: false, message: "This report is not assigned to your institution." });
            }
            const report = assigned[0];
            if (!["resolved", "closed"].includes(String(report.status || "").toLowerCase())) {
                await connection.rollback();
                for (const id of cloudAssets) await destroyImage(id);
                return res.status(409).json({ success: false, message: "Mark the case resolved before adding its resolution note." });
            }
            await connection.query(
                "INSERT INTO institution_report_resolution_notes (report_id, institution_id, resolution_note, created_by_user_id) VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE institution_id = VALUES(institution_id), resolution_note = VALUES(resolution_note), created_by_user_id = VALUES(created_by_user_id)",
                [reportId, account.institution_id, resolutionNote || "Resolution photos attached.", getLoggedInUserId(req)]
            );
            await connection.query(
                "INSERT INTO report_comments (report_id, user_id, comment_text, comment_image_urls) VALUES (?, ?, ?, ?)",
                [reportId, getLoggedInUserId(req), resolutionNote || "Resolution photos shared by the institution.", storedImages.length ? JSON.stringify(storedImages) : null]
            );
            await connection.query(
                "INSERT INTO report_status_history (report_id, old_status, new_status, actor_user_id, actor_role, action_label, remarks) VALUES (?, ?, ?, ?, 'institution', 'Resolution note', ?)",
                [reportId, report.status, report.status, getLoggedInUserId(req), resolutionNote || "Resolution photos added."]
            );
            const message = account.institution_name + " resolved “" + (report.title || ("Report CF-" + reportId)) + "”. " + (resolutionNote || "Resolution photos added.");
            if (report.user_id) {
                await connection.query(
                    "INSERT INTO admin_announcements (title, message, audience, recipient_user_id, report_id, created_by_user_id) VALUES ('Report resolution note', ?, 'user', ?, ?, ?)",
                    [message, report.user_id, reportId, getLoggedInUserId(req)]
                );
            }
            await connection.query(
                "INSERT INTO admin_announcements (title, message, audience, recipient_user_id, report_id, created_by_user_id) VALUES ('Report resolution note', ?, 'admin', NULL, ?, ?)",
                [message, reportId, getLoggedInUserId(req)]
            );
            await connection.commit();
            return res.json({ success: true, message: "Resolution note posted to the report comments." });
        } catch (error) {
            await connection?.rollback().catch(() => {});
            deleteUploadedFiles(files);
            for (const id of cloudAssets) await destroyImage(id);
            console.error("Institution resolution note error:", error.message);
            return res.status(500).json({ success: false, message: "Unable to save the resolution note." });
        } finally {
            connection?.release();
        }
    }
);

app.patch("/api/institution/reports/:reportId/status", requireRole("institution"), async (req, res) => {
    const reportId = Number(req.params.reportId);
    const status = typeof req.body?.status === "string" ? req.body.status : "";
    if (!Number.isSafeInteger(reportId) || reportId < 1) return res.status(400).json({ success: false, message: "Invalid report." });
    if (!["in_progress", "resolved"].includes(status)) return res.status(400).json({ success: false, message: "Choose In progress or Resolved." });
    let connection;
    try {
        const account = await getInstitutionAccount(getLoggedInUserId(req));
        if (!account) return res.status(403).json({ success: false, message: "Your account is not linked to an institution." });
        await ensureReportStatisticsSchema(db);
        await ensureCitizenPointAwards(db);
        connection = await db.getConnection();
        await connection.beginTransaction();
        await initializeReportStatistics(connection);
        const [[previousReport]] = await connection.query(
            "SELECT status FROM reports WHERE report_id = ? AND EXISTS (SELECT 1 FROM admin_report_assignments a WHERE a.report_id = reports.report_id AND a.institution_id = ?) FOR UPDATE",
            [reportId, account.institution_id]
        );
        const previousStatus = previousReport?.status || null;
        const [result] = await connection.query(
            `UPDATE reports SET status = ?, updated_at = CURRENT_TIMESTAMP
             WHERE report_id = ? AND EXISTS (
                 SELECT 1 FROM admin_report_assignments a
                 WHERE a.report_id = reports.report_id AND a.institution_id = ?
             )
               AND status IN ('forwarded', 'pending', 'submitted', 'under_review', 'in_progress')`,
            [status, reportId, account.institution_id]
        );
        if (!result.affectedRows) {
            await connection.rollback();
            return res.status(404).json({ success: false, message: "Assigned report not found or it is closed." });
        }
        if (String(previousStatus || "").toLowerCase() !== status) {
            await connection.query(
                `INSERT INTO report_status_history
                 (report_id, old_status, new_status, actor_user_id, actor_role, action_label, remarks)
                 VALUES (?, ?, ?, ?, 'institution', ?, ?)`,
                [reportId, previousStatus, status, getLoggedInUserId(req),
                 status === "resolved" ? "Complaint resolved" : "Work started",
                 status === "resolved" ? "The institution marked the complaint as resolved." : "The institution started work on the complaint."]
            );
        }
        await awardCitizenPointsForReport(connection, reportId);
        if (status === "resolved") await incrementFixedOnce(connection, reportId);
        const [[report]] = await connection.query("SELECT user_id, title FROM reports WHERE report_id = ? LIMIT 1", [reportId]);
        if (report?.user_id) {
            const title = status === "resolved" ? "Your report was resolved" : "Your report is in progress";
            const message = status === "resolved"
                ? `The institution marked “${report.title || `Report #${reportId}`}” as resolved.`
                : `The institution started work on “${report.title || `Report #${reportId}`}”.`;
            await connection.query("INSERT INTO admin_announcements (title, message, audience, recipient_user_id, report_id, created_by_user_id) VALUES (?, ?, 'user', ?, ?, ?)", [title, message, report.user_id, reportId, getLoggedInUserId(req)]);
        }
        await connection.commit();
        return res.json({ success: true, message: "Report status updated." });
    } catch (error) {
        await connection?.rollback().catch(() => {});
        console.error("Institution status update error:", error.message);
        return res.status(500).json({ success: false, message: "Unable to update this report." });
    } finally {
        connection?.release();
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

            req.session.user.full_name = fullName;
            req.session.user.email = rawEmail || null;
            req.session.user.phone = phone;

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
                    r.report_id,
                    r.title,
                    r.description,
                    r.category AS category_name,
                    r.location AS location_address,
                    r.image_path,
                    CASE r.status
                        WHEN 'pending' THEN 'submitted'
                        WHEN 'in_progress' THEN 'in_progress'
                        ELSE r.status
                    END AS status,
                    r.created_at,
                    r.updated_at,
                    hi.institution_name AS handling_institution,
                    rn.resolution_note,
                    i.institution_name AS resolution_institution_name
                FROM reports r
                LEFT JOIN admin_report_assignments a ON a.report_id = r.report_id
                LEFT JOIN institutions hi ON hi.institution_id = a.institution_id
                LEFT JOIN institution_report_resolution_notes rn ON rn.report_id = r.report_id
                LEFT JOIN institutions i ON i.institution_id = rn.institution_id
                WHERE r.user_id = ?

                ORDER BY
                    r.created_at DESC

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

app.get("/api/reports/:reportId/history", async (req, res) => {
    const reportId = Number(req.params.reportId);
    const actor = req.session?.user;
    if (!actor) return res.status(401).json({ success: false, message: "Please sign in to view report history." });
    if (!Number.isSafeInteger(reportId) || reportId < 1) return res.status(400).json({ success: false, message: "Invalid report." });
    try {
        const role = String(actor.role || "").toLowerCase();
        let sql = "SELECT r.report_id, r.status AS current_status FROM reports r WHERE r.report_id = ?";
        const params = [reportId];
        if (role === "citizen") { sql += " AND r.user_id = ?"; params.push(Number(actor.user_id)); }
        else if (role === "institution") { sql += " AND EXISTS (SELECT 1 FROM admin_report_assignments a JOIN institution_user_accounts m ON m.institution_id = a.institution_id WHERE a.report_id = r.report_id AND m.user_id = ?)"; params.push(Number(actor.user_id)); }
        else if (role !== "admin") return res.status(403).json({ success: false, message: "You cannot view this report history." });
        const [allowed] = await db.query(sql, params);
        if (!allowed.length) return res.status(404).json({ success: false, message: "Report not found." });
        const [history] = await db.query(
            `SELECT h.history_id, h.old_status, h.new_status, h.actor_role, h.action_label,
                    h.remarks, h.created_at, COALESCE(u.full_name, 'System') AS actor_name,
                    (SELECT c.comment_image_urls
                     FROM report_comments c
                     WHERE c.report_id = h.report_id
                       AND c.user_id = h.actor_user_id
                       AND c.comment_image_urls IS NOT NULL
                       AND c.created_at BETWEEN DATE_SUB(h.created_at, INTERVAL 2 MINUTE)
                                            AND DATE_ADD(h.created_at, INTERVAL 2 MINUTE)
                     ORDER BY ABS(TIMESTAMPDIFF(SECOND, c.created_at, h.created_at)) ASC, c.comment_id DESC
                     LIMIT 1) AS comment_image_urls
             FROM report_status_history h LEFT JOIN users u ON u.user_id = h.actor_user_id
             WHERE h.report_id = ? ORDER BY h.created_at ASC, h.history_id ASC`,
            [reportId]
        );
        return res.json({ success: true, current_status: allowed[0].current_status, history });
    } catch (error) {
        console.error("Report history error:", error.message);
        return res.status(500).json({ success: false, message: "Unable to load report history. Apply the report status-history migration first." });
    }
});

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

            const idempotencyKey = String(req.get("Idempotency-Key") || "").trim();
            if (idempotencyKey && !/^[a-zA-Z0-9_-]{16,100}$/.test(idempotencyKey)) {
                return reject(400, "The report submission key is invalid. Please refresh and try again.");
            }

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

            await ensureReportStatisticsSchema(db);
            connection = await db.getConnection();
            await connection.beginTransaction();
            await initializeReportStatistics(connection);

            if (idempotencyKey) {
                const [claim] = await connection.query(
                    "INSERT IGNORE INTO report_submission_idempotency (user_id, request_key) VALUES (?, ?)",
                    [citizenId, idempotencyKey]
                );
                if (claim.affectedRows === 0) {
                    const [[existing]] = await connection.query(
                        "SELECT report_id FROM report_submission_idempotency WHERE user_id = ? AND request_key = ? FOR UPDATE",
                        [citizenId, idempotencyKey]
                    );
                    if (!existing?.report_id) throw new Error("The previous report submission is still processing.");
                    await connection.commit();
                    deleteUploadedFiles(uploadedFiles);
                    for (const publicId of cloudAssets) await destroyImage(publicId);
                    return res.status(200).json({
                        success: true,
                        message: "This report was already submitted.",
                        report: { report_id: existing.report_id, tracking_code: `CF-${existing.report_id}` },
                        duplicateRequest: true
                    });
                }
            }

            const [result] = await connection.query(
                `INSERT INTO reports
                    (user_id, title, description, category, location, image_path, latitude, longitude, status)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
                [citizenId, title.trim(), description.trim(), category.trim(), location.trim(),
                    imagePath, validLatitude, validLongitude]
            );

            const reportId = result.insertId;
            await connection.query(
                `INSERT INTO report_status_history
                 (report_id, old_status, new_status, actor_user_id, actor_role, action_label, remarks)
                 VALUES (?, NULL, 'pending', ?, 'citizen', 'Complaint submitted', 'The citizen submitted a new complaint.')`,
                [reportId, citizenId]
            );
            await incrementSubmitted(connection);
            if (idempotencyKey) {
                await connection.query(
                    "UPDATE report_submission_idempotency SET report_id = ? WHERE user_id = ? AND request_key = ?",
                    [reportId, citizenId, idempotencyKey]
                );
            }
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

            // Queue advisory AI analysis after the report and its image references are committed.
            enqueueReportAnalysis(reportId);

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
        await ensureReportStatisticsSchema(db);
        await ensureCitizenPointAwards(db);
        connection = await db.getConnection();
        await connection.beginTransaction();
        await initializeReportStatistics(connection);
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
// Proxy/cache user-triggered map searches. Photon is a fallback for transient
// failures from the primary Nominatim endpoint.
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

            const primaryUrl = process.env.GEOCODER_URL || "https://nominatim.openstreetmap.org/search";
            const fallbackUrl = process.env.GEOCODER_FALLBACK_URL || "https://photon.komoot.io/api/";
            const providers = [...new Set([primaryUrl, fallbackUrl])];
            let place = null;
            const providerErrors = [];

            for (let providerIndex = 0; providerIndex < providers.length; providerIndex += 1) {
                const waitMs = Math.max(0, 1100 - (Date.now() - lastGeocodeRequestAt));
                if (waitMs) await new Promise(resolve => setTimeout(resolve, waitMs));
                lastGeocodeRequestAt = Date.now();

                try {
                    const geocoderUrl = new URL(providers[providerIndex]);
                    geocoderUrl.searchParams.set("limit", "1");
                    geocoderUrl.searchParams.set("q", query);
                    if (/photon\.komoot\.io$/i.test(geocoderUrl.hostname)) {
                        geocoderUrl.searchParams.delete("format");
                    } else {
                        geocoderUrl.searchParams.set("format", "jsonv2");
                    }

                    const response = await fetch(geocoderUrl, {
                        headers: {
                            Accept: "application/json",
                            "User-Agent": "CivicFix/1.0 (citizen service request map)",
                            ...(process.env.PUBLIC_BASE_URL ? { Referer: process.env.PUBLIC_BASE_URL } : {})
                        },
                        signal: AbortSignal.timeout(10000)
                    });
                    if (!response.ok) {
                        providerErrors.push({ host: geocoderUrl.host, error: `HTTP ${response.status}` });
                        continue;
                    }

                    const results = await response.json();
                    let result = Array.isArray(results) ? results[0] : null;
                    let lat = result?.lat;
                    let lon = result?.lon;
                    let name = result?.name;
                    let displayName = result?.display_name;

                    // Photon returns GeoJSON with [longitude, latitude] coordinates.
                    if (!result && Array.isArray(results?.features) && results.features.length) {
                        result = results.features[0];
                        [lon, lat] = result.geometry?.coordinates || [];
                        const properties = result.properties || {};
                        name = properties.name || properties.city || properties.street || "";
                        displayName = properties.label || [
                            properties.name, properties.street, properties.city,
                            properties.state, properties.country
                        ].filter(Boolean).join(", ");
                    }

                    if (Number.isFinite(Number(lat)) && Number.isFinite(Number(lon))) {
                        place = {
                            lat: Number(lat),
                            lon: Number(lon),
                            name: typeof name === "string" ? name.slice(0, 180) : "",
                            display_name: typeof displayName === "string" ? displayName.slice(0, 300) : ""
                        };
                        break;
                    }

                    // A valid empty result from the primary provider may still be
                    // found by the fallback's different OSM index.
                    providerErrors.push({ host: geocoderUrl.host, error: "No matching result" });
                } catch (error) {
                    providerErrors.push({
                        host: (() => { try { return new URL(providers[providerIndex]).host; } catch { return "unknown provider"; } })(),
                        error: error.cause?.code || error.cause?.message || error.message
                    });
                }
            }

            if (!place && providerErrors.length) {
                console.error("Citizen map geocoder providers failed:", providerErrors);
            }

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

app.get("/api/citizen/reverse-geocode", requireRole("citizen"), async (req, res) => {
    const latitude = Number(req.query.lat);
    const longitude = Number(req.query.lon);
    if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 ||
        !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
        return res.status(400).json({ success: false, message: "Valid latitude and longitude are required." });
    }

    // Keep the reverse lookup cache at near GPS precision so adjacent buildings
    // do not reuse an address looked up from a point several metres away.
    const cacheKey = `reverse:${latitude.toFixed(6)},${longitude.toFixed(6)}`;
    const cached = geocodeResultCache.get(cacheKey);
    if (cached && Date.now() - cached.cachedAt < 30 * 24 * 60 * 60 * 1000) {
        return res.json({ success: true, address: cached.place, cached: true });
    }

    let releaseQueue;
    const previousRequest = geocodeRequestQueue;
    geocodeRequestQueue = new Promise(resolve => { releaseQueue = resolve; });
    await previousRequest;
    try {
        const primaryUrl = process.env.GEOCODER_REVERSE_URL || process.env.GEOCODER_URL || "https://nominatim.openstreetmap.org/search";
        const fallbackUrl = process.env.GEOCODER_FALLBACK_URL || "https://photon.komoot.io/api/";
        for (const baseUrl of [...new Set([primaryUrl, fallbackUrl])]) {
            const waitMs = Math.max(0, 1100 - (Date.now() - lastGeocodeRequestAt));
            if (waitMs) await new Promise(resolve => setTimeout(resolve, waitMs));
            lastGeocodeRequestAt = Date.now();
            try {
                const url = new URL(baseUrl);
                const isPhoton = /photon\.komoot\.io$/i.test(url.hostname);
                if (isPhoton) {
                    const basePath = url.pathname.replace(/\/$/, "");
                    url.pathname = /\/reverse$/i.test(basePath) ? basePath : `${basePath}/reverse`;
                    url.searchParams.set("lat", String(latitude));
                    url.searchParams.set("lon", String(longitude));
                } else {
                    // GEOCODER_URL is normally Nominatim's /search endpoint. Reverse
                    // lookups require /reverse; sending lat/lon to /search returns no address.
                    if (/nominatim\.openstreetmap\.org$/i.test(url.hostname) && /\/search\/?$/i.test(url.pathname)) {
                        url.pathname = url.pathname.replace(/\/search\/?$/i, "/reverse");
                    } else if (!/\/reverse\/?$/i.test(url.pathname) && !process.env.GEOCODER_REVERSE_URL) {
                        continue;
                    }
                    url.searchParams.set("lat", String(latitude));
                    url.searchParams.set("lon", String(longitude));
                    url.searchParams.set("format", "jsonv2");
                    url.searchParams.set("zoom", "18");
                    url.searchParams.set("addressdetails", "1");
                }
                const response = await fetch(url, {
                    headers: { Accept: "application/json", "User-Agent": "CivicFix/1.0 (citizen service request)" },
                    signal: AbortSignal.timeout(9000)
                });
                if (!response.ok) continue;
                const result = await response.json();
                let address = "";
                const parts = result?.address && typeof result.address === "object" ? result.address : null;
                if (parts) {
                    const locality = parts.city || parts.town || parts.village || parts.municipality || parts.hamlet;
                    const orderedParts = [
                        [parts.house_number, parts.road].filter(Boolean).join(" "),
                        parts.building,
                        parts.neighbourhood || parts.quarter,
                        parts.suburb || parts.residential,
                        locality,
                        parts.postcode,
                        parts.state,
                        parts.country
                    ].filter(Boolean);
                    address = [...new Set(orderedParts)].join(", ");
                }
                if (!address && typeof result?.display_name === "string") address = result.display_name;
                if (!address && result?.features?.[0]?.properties) {
                    const properties = result.features[0].properties;
                    address = properties.label || [properties.name, properties.street, properties.city, properties.state, properties.country].filter(Boolean).join(", ");
                }
                if (address) {
                    const value = address.slice(0, 300);
                    if (geocodeResultCache.size >= 1000) geocodeResultCache.delete(geocodeResultCache.keys().next().value);
                    geocodeResultCache.set(cacheKey, { place: value, cachedAt: Date.now() });
                    return res.json({ success: true, address: value, cached: false });
                }
            } catch (error) {
                console.error("Citizen reverse geocoder provider failed:", error.cause?.code || error.message);
            }
        }
        return res.status(502).json({ success: false, message: "Could not find an address for your current location." });
    } finally {
        releaseQueue();
    }
});

// Direct messages and public profile discovery for signed-in users.
app.get("/api/messages/users", requireLogin, async (req, res) => {
    const search = typeof req.query.q === "string" ? req.query.q.trim().slice(0, 80) : "";
    if (search.length < 2) return res.json({ success: true, users: [] });
    try {
        const pattern = `%${search.replace(/[\\%_]/g, "\\$&")}%`;
        const [users] = await db.query(
            `SELECT u.user_id, u.full_name, u.username, u.role, u.profile_image,
                    i.institution_name, i.logo_url AS institution_logo
             FROM users u
             LEFT JOIN institution_user_accounts iu ON iu.user_id = u.user_id
             LEFT JOIN institutions i ON i.institution_id = iu.institution_id
             WHERE u.user_id <> ? AND u.account_status = 'active'
             AND (u.full_name LIKE ? OR u.username LIKE ?)
             ORDER BY u.full_name ASC LIMIT 20`,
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
            `SELECT u.user_id, u.full_name, u.username, u.role, u.city, u.profile_image,
                    i.institution_name, i.logo_url AS institution_logo
             FROM users u
             LEFT JOIN institution_user_accounts iu ON iu.user_id = u.user_id
             LEFT JOIN institutions i ON i.institution_id = iu.institution_id
             WHERE u.user_id = ? AND u.account_status = 'active' LIMIT 1`, [userId]
        );
        if (!users.length) return res.status(404).json({ success: false, message: "User not found." });
        await ensureCitizenPointAwards(db);
        const [stats] = await db.query("SELECT COUNT(*) AS report_count FROM reports WHERE user_id = ?", [userId]);
        const [reports] = await db.query(
            `SELECT report_id, title, category, location, status, created_at
             FROM reports WHERE user_id = ? ORDER BY created_at DESC LIMIT 20`, [userId]
        );
        const [pointRows] = await db.query("SELECT COALESCE(SUM(points), 0) AS points FROM citizen_point_awards WHERE user_id = ?", [userId]);
        return res.json({ success: true, profile: { ...users[0], report_count: Number(stats[0]?.report_count || 0), points: Number(pointRows[0]?.points || 0), reports } });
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
                    u.full_name, u.username, u.role, u.profile_image,
                    i.institution_name, i.logo_url AS institution_logo
             FROM civic_messages m
             JOIN users u ON u.user_id = CASE WHEN m.sender_id = ? THEN m.recipient_id ELSE m.sender_id END
             LEFT JOIN institution_user_accounts iu ON iu.user_id = u.user_id
             LEFT JOIN institutions i ON i.institution_id = iu.institution_id
             WHERE (m.sender_id = ? OR m.recipient_id = ?) AND u.account_status = 'active'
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
            `SELECT m.message_id, m.sender_id, m.recipient_id, m.message_text, m.created_at,
                    u.full_name AS sender_name, u.username AS sender_username, u.role AS sender_role,
                    u.profile_image AS sender_profile_image, i.institution_name AS sender_institution_name,
                    i.logo_url AS sender_institution_logo
             FROM civic_messages m
             LEFT JOIN users u ON u.user_id = m.sender_id
             LEFT JOIN institution_user_accounts iu ON iu.user_id = u.user_id
             LEFT JOIN institutions i ON i.institution_id = iu.institution_id
             WHERE (m.sender_id = ? AND m.recipient_id = ?) OR (m.sender_id = ? AND m.recipient_id = ?)
             ORDER BY m.message_id DESC LIMIT 100`, [userId, otherId, otherId, userId]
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
                    DATE_FORMAT(s.start_date, '%Y-%m-%d') AS schedule_start_date,
                    DATE_FORMAT(s.end_date, '%Y-%m-%d') AS schedule_end_date,
                    i.institution_name AS handling_institution,
                    CASE WHEN s.end_date < CURRENT_DATE AND r.status NOT IN ('resolved', 'closed', 'rejected') THEN 1 ELSE 0 END AS work_overdue,
                    rn.resolution_note, ri.institution_name AS resolution_institution_name,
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
                LEFT JOIN institution_report_schedules s ON s.report_id = r.report_id
                LEFT JOIN institutions i ON i.institution_id = s.institution_id
                LEFT JOIN institution_report_resolution_notes rn ON rn.report_id = r.report_id
                LEFT JOIN institutions ri ON ri.institution_id = rn.institution_id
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
            const [reports] = await db.query("SELECT report_id FROM reports WHERE report_id = ? LIMIT 1", [reportId]);
            if (!reports.length) return res.status(404).json({ success: false, message: "Report not found." });
            const [comments] = await db.query(`
                SELECT c.comment_id, c.comment_text, c.comment_image_urls, c.created_at,
                       u.full_name AS author, u.role AS sender_role,
                       u.profile_image AS sender_profile_image,
                       CASE WHEN LOWER(u.role) = 'institution' THEN 'institution'
                            WHEN LOWER(u.role) = 'admin' THEN 'admin'
                            WHEN LOWER(u.role) = 'authority' THEN 'authority'
                            ELSE 'citizen' END AS sender_type,
                       i.institution_name AS sender_institution_name,
                       i.logo_url AS sender_institution_logo
                FROM report_comments c
                INNER JOIN users u ON u.user_id = c.user_id
                LEFT JOIN institution_user_accounts iu ON iu.user_id = u.user_id
                LEFT JOIN institutions i ON i.institution_id = iu.institution_id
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
            const [reports] = await db.query("SELECT report_id FROM reports WHERE report_id = ? LIMIT 1", [reportId]);
            if (!reports.length) return res.status(404).json({ success: false, message: "Report not found." });
            const [result] = await db.query(
                "INSERT INTO report_comments (report_id, user_id, comment_text) VALUES (?, ?, ?)",
                [reportId, getLoggedInUserId(req), comment]
            );
            const [[savedComment]] = await db.query(
                `SELECT c.comment_id, c.comment_text, c.created_at,
                        u.user_id AS author_user_id, u.full_name AS author, u.username AS author_username,
                        u.role AS author_role, u.profile_image AS author_profile_image,
                        'citizen' AS sender_type, COALESCE(NULLIF(u.full_name, ''), u.username, 'Citizen') AS sender_name,
                        NULL AS sender_institution_name, NULL AS sender_institution_logo
                 FROM report_comments c JOIN users u ON u.user_id = c.user_id
                 WHERE c.comment_id = ? LIMIT 1`,
                [result.insertId]
            );
            return res.status(201).json({ success: true, comment: savedComment });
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
            await ensureCitizenPointAwards(db);
            const [rows] = await db.query(`
                SELECT
                    u.user_id,
                    u.full_name,
                    u.profile_image,
                    COUNT(pa.report_id) AS legitimate_reports,
                    COALESCE(SUM(pa.points), 0) AS points
                FROM users u
                LEFT JOIN citizen_point_awards pa ON pa.user_id = u.user_id
                WHERE u.role = 'citizen'
                    AND u.account_status = 'active'
                GROUP BY u.user_id, u.full_name, u.profile_image
                ORDER BY points DESC, legitimate_reports DESC, u.full_name ASC, u.user_id ASC
            `);

            const leaderboard = rows.map((row, index) => {
                const legitimateReports = Number(row.legitimate_reports || 0);
                return {
                    rank: index + 1,
                    name: row.full_name || "Citizen",
                    profileImage: row.profile_image || null,
                    legitimateReports,
                    points: Number(row.points || 0),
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

async function sendOverdueInstitutionScheduleAlerts() {
    let connection;
    try {
        connection = await db.getConnection();
        await connection.beginTransaction();
        const [overdue] = await connection.query(
            `SELECT s.report_id, s.created_by_user_id, r.user_id, r.title, i.institution_name,
                    DATE_FORMAT(s.end_date, '%Y-%m-%d') AS end_date
             FROM institution_report_schedules s
             JOIN reports r ON r.report_id = s.report_id
             JOIN institutions i ON i.institution_id = s.institution_id
             WHERE s.end_date < CURRENT_DATE AND s.overdue_notified_at IS NULL
               AND r.status NOT IN ('resolved', 'closed', 'rejected')
             ORDER BY s.end_date ASC LIMIT 50 FOR UPDATE`
        );
        for (const item of overdue) {
            const [claimed] = await connection.query(
                "UPDATE institution_report_schedules SET overdue_notified_at = CURRENT_TIMESTAMP WHERE report_id = ? AND overdue_notified_at IS NULL",
                [item.report_id]
            );
            if (!claimed.affectedRows) continue;
            const dueDate = String(item.end_date).slice(0, 10);
            const message = `${item.institution_name} has not marked “${item.title || `Report CF-${item.report_id}`}” as resolved by its target date (${dueDate}). The work is overdue.`;
            if (item.user_id) {
                await connection.query(
                    `INSERT INTO admin_announcements (title, message, audience, recipient_user_id, report_id, created_by_user_id)
                     VALUES ('Institution work is overdue', ?, 'user', ?, ?, ?)`,
                    [message, item.user_id, item.report_id, item.created_by_user_id]
                );
            }
            await connection.query(
                `INSERT INTO admin_announcements (title, message, audience, recipient_user_id, report_id, created_by_user_id)
                 VALUES ('Institution work is overdue', ?, 'admin', NULL, ?, ?)`,
                [message, item.report_id, item.created_by_user_id]
            );
        }
        await connection.commit();
    } catch (error) {
        await connection.rollback().catch(() => {});
        console.error("Overdue institution schedule notification error:", error.message);
    } finally {
        connection?.release();
    }
}

const PORT =
    process.env.PORT ||
    3000;


if (require.main === module) {
    app.listen(
        PORT,
        () => {

            setTimeout(sendOverdueInstitutionScheduleAlerts, 15000);
            setInterval(sendOverdueInstitutionScheduleAlerts, 5 * 60 * 1000);

        console.log(
            `Civic Fix server running at http://localhost:${PORT}`
        );


        console.log(
            `Image upload folder: ${reportsUploadDirectory}`
        );

        }
    );
}

module.exports = app;
