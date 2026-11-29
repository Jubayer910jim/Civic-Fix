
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
const bcrypt = require("bcryptjs");
const session = require("express-session");
const multer = require("multer");

require("dotenv").config();

const db = require("./config/db");
const mobileSessions = require("./config/mobile-sessions");



// ==========================================
// 2. CREATE EXPRESS APPLICATION
// ==========================================

const app = express();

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
        secret: process.env.SESSION_SECRET,

        resave: false,

        saveUninitialized: false,

        cookie: {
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


// Check if user is logged in

function getAuthenticatedUser(req) {
    if (req.session && req.session.user) return req.session.user;
    const mobileUser = mobileSessions.resolveAppSession(mobileSessions.getBearerToken(req));
    if (mobileUser) req.mobileUser = mobileUser;
    return mobileUser;
}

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
            !allowedRoles.includes(user.role)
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
        const result = await response.json().catch(() => ({}));
        if (!response.ok) {
            console.error("Expo push notification request failed:", response.status, JSON.stringify(result).slice(0, 300));
            return;
        }

        const tickets = Array.isArray(result.data) ? result.data : [];
        for (let index = 0; index < tickets.length; index++) {
            if (tickets[index]?.details?.error === "DeviceNotRegistered") {
                await db.execute("DELETE FROM citizen_push_tokens WHERE expo_push_token = ?", [tokens[index].expo_push_token]);
            } else if (tickets[index]?.status === "error") {
                console.warn("Expo push ticket error:", tickets[index].message || tickets[index].details?.error || "Unknown notification error.");
            }
        }
    } catch (error) {
        // Report activity should still succeed if push setup or delivery is unavailable.
        console.error("Could not save or send citizen report notification:", error.message);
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
    reports,
    includeAiDetails = true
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
                ${includeAiDetails ? `ai_relevance_status,
                ai_relevance_score,
                ai_detected_content,
                ai_explanation,
                ai_analyzed_at,` : ""}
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

const GROQ_MODEL = (process.env.GROQ_MODEL || "qwen/qwen3.8-27b").trim();
const aiAnalysisQueue = [];
const queuedAIReportIds = new Set();
let aiAnalysisQueueRunning = false;

function enqueueReportAnalysis(reportId, report, uploadedFiles = []) {
    const queueId = Number(reportId);
    if (!Number.isSafeInteger(queueId) || queueId < 1 || queuedAIReportIds.has(queueId)) return false;
    queuedAIReportIds.add(queueId);
    aiAnalysisQueue.push({ reportId: queueId, report, uploadedFiles });
    if (!aiAnalysisQueueRunning) {
        aiAnalysisQueueRunning = true;
        setImmediate(async () => {
            while (aiAnalysisQueue.length) {
                const job = aiAnalysisQueue.shift();
                try {
                    await analyzeReportWithGroq(job.reportId, job.report, job.uploadedFiles);
                } catch (error) {
                    console.error(`Could not run queued AI analysis for CF-${job.reportId}:`, error.message);
                } finally {
                    queuedAIReportIds.delete(job.reportId);
                }
                if (aiAnalysisQueue.length) await new Promise(resolve => setTimeout(resolve, 2000));
            }
            aiAnalysisQueueRunning = false;
        });
    }
    return true;
}

// Analyze a report asynchronously after it has been committed. The API key and
// uploaded photos stay on the server; model suggestions are for admin review.
async function analyzeReportWithGroq(reportId, report, uploadedFiles = []) {
    const analysisTable = "report_ai_analyses";
    try {
        await db.execute(
            `INSERT INTO ${analysisTable} (report_id, provider, model, analysis_status, image_analysis_status)
             VALUES (?, 'groq', ?, 'pending', ?)
             ON DUPLICATE KEY UPDATE provider = VALUES(provider), model = VALUES(model),
               analysis_status = 'pending', error_message = NULL, image_analysis_status = VALUES(image_analysis_status),
               suggested_category = NULL, suggested_institution_name = NULL, suggested_priority = NULL, confidence_score = NULL,
               is_suspicious = 0, is_possible_duplicate = 0, suggested_duplicate_report_id = NULL, explanation = NULL,
               image_analysis_summary = NULL, image_overall_relevance = NULL, image_confidence_score = NULL,
               analyzed_at = NULL`,
            [reportId, GROQ_MODEL, uploadedFiles.length ? "pending" : "no_images"]
        );

        if (!process.env.GROQ_API_KEY) throw new Error("GROQ_API_KEY is not configured on the server.");

        const [institutionRows] = await db.query(
            "SELECT institution_id, institution_name FROM institutions ORDER BY institution_name"
        );
        const institutions = institutionRows.map(row => ({
            id: Number(row.institution_id),
            name: String(row.institution_name || "").trim()
        })).filter(row => Number.isSafeInteger(row.id) && row.id > 0 && row.name);
        const institutionNames = institutions.map(institution => institution.name);
        const institutionOptions = institutionNames.length ? institutionNames : ["none"];
        if (!Array.isArray(report.priorReports)) {
            const [priorReports] = await db.query(
                `SELECT report_id, CONCAT('CF-', report_id) AS tracking_code,
                        title, description, category, location, created_at FROM reports
                 WHERE report_id <> ? AND (category = ? OR location = ?)
                 ORDER BY created_at DESC LIMIT 10`,
                [reportId, report.category, report.location]
            );
            report.priorReports = priorReports;
        }
        const duplicateCandidateIds = (report.priorReports || []).map(candidate => Number(candidate.report_id))
            .filter(candidateId => Number.isSafeInteger(candidateId) && candidateId > 0);
        const duplicateCandidateOptions = [0, ...duplicateCandidateIds];

        const content = [{
            type: "text",
            text: `You assist a civic complaint review team. Classify the report, recommend the best matching responsible institution from the supplied institution directory, and inspect attached photos for relevance. Never decide whether a complaint is true, never recommend rejecting it, and do not treat low confidence as proof of fraud. Use only the provided information. Return concise JSON matching the required schema. Confidence is 0-100 for your classification, not truth. Mark suspicious only for clear spam, abusive content, or content unrelated to civic issues. Compare the report with prior candidates and identify the single strongest possible duplicate only when the issue and location plausibly match. Return that candidate's numeric report_id; return 0 if none is a likely duplicate. Select suggested_institution_name only from the supplied directory; use "none" if there is no suitable institution. If evidence is insufficient, explain uncertainty. For image fields, describe whether the images relate to the reported issue; if no images are provided, use an empty summary and zero scores.\n\nReport title: ${report.title}\nCitizen category: ${report.category}\nDescription: ${report.description}\nLocation: ${report.location}\n\nAvailable institutions:\n${JSON.stringify(institutionNames)}\n\nPrior report candidates (for duplicate comparison only):\n${JSON.stringify(report.priorReports || [])}\n\nReturn only a JSON object with these fields: suggested_category, suggested_institution_name, suggested_priority, confidence_score, is_suspicious, suggested_duplicate_report_id, explanation, image_analysis_summary, image_overall_relevance, image_confidence_score.`
        }];

        // Groq's vision model accepts up to three images per request.
        let bytesUsed = 0;
        const maxImageBytes = 12 * 1024 * 1024;
        let analyzedImageCount = 0;
        for (const file of uploadedFiles) {
            if (analyzedImageCount >= 3 || !allowedMimeTypes.includes(file.mimetype) || bytesUsed + file.size > maxImageBytes) continue;
            const imageData = fs.readFileSync(file.path).toString("base64");
            content.push({ type: "image_url", image_url: { url: `data:${file.mimetype};base64,${imageData}` } });
            bytesUsed += file.size;
            analyzedImageCount++;
        }

        const response = await fetch(
            "https://api.groq.com/openai/v1/chat/completions",
            {
                method: "POST",
                headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.GROQ_API_KEY}` },
                body: JSON.stringify({
                    model: GROQ_MODEL,
                    messages: [
                        { role: "system", content: "Return careful, neutral analysis for human civic administrators. Use the requested JSON schema." },
                        { role: "user", content }
                    ],
                    reasoning_effort: "none",
                    response_format: {
                        type: "json_schema",
                        json_schema: {
                            name: "civic_report_analysis",
                            strict: true,
                            schema: {
                                type: "object",
                                additionalProperties: false,
                                properties: {
                                    suggested_category: { type: "string" },
                                    suggested_institution_name: { type: "string", enum: institutionOptions },
                                    suggested_priority: { type: "string", enum: ["low", "medium", "high", "urgent"] },
                                    confidence_score: { type: "integer", minimum: 0, maximum: 100 },
                                    is_suspicious: { type: "boolean" },
                                    suggested_duplicate_report_id: { type: "integer", enum: duplicateCandidateOptions },
                                    explanation: { type: "string" },
                                    image_analysis_summary: { type: "string" },
                                    image_overall_relevance: { type: "integer", minimum: 0, maximum: 100 },
                                    image_confidence_score: { type: "integer", minimum: 0, maximum: 100 }
                                },
                                required: ["suggested_category", "suggested_institution_name", "suggested_priority", "confidence_score", "is_suspicious", "suggested_duplicate_report_id", "explanation", "image_analysis_summary", "image_overall_relevance", "image_confidence_score"]
                            }
                        }
                    }
                }),
                signal: AbortSignal.timeout(45000)
            }
        );
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) {
            const providerMessage = payload?.error?.message || `Groq API returned HTTP ${response.status}.`;
            throw new Error(providerMessage.slice(0, 450));
        }
        const responseText = payload?.choices?.[0]?.message?.content;
        const result = JSON.parse(responseText || "{}");
        const integer = value => Number.isFinite(Number(value)) ? Math.max(0, Math.min(100, Math.round(Number(value)))) : null;
        const categories = ["Road Damage", "Water Supply", "Electricity", "Drainage", "Garbage", "Street Light", "Sewage", "Public Property", "Other"];
        const suggestedCategory = categories.find(category => category.toLowerCase() === String(result.suggested_category || "").trim().toLowerCase()) || "Other";
        const suggestedInstitution = institutions.find(institution => institution.name.toLowerCase() === String(result.suggested_institution_name || "").trim().toLowerCase())?.name || null;
        const duplicateCandidateId = duplicateCandidateIds.includes(Number(result.suggested_duplicate_report_id))
            ? Number(result.suggested_duplicate_report_id) : null;
        const priorities = new Set(["low", "medium", "high", "urgent"]);
        const suggestedPriority = priorities.has(String(result.suggested_priority).toLowerCase()) ? String(result.suggested_priority).toLowerCase() : "medium";

        await db.execute(
            `UPDATE ${analysisTable} SET analysis_status = 'complete', suggested_category = ?, suggested_institution_name = ?, suggested_priority = ?,
             confidence_score = ?, is_suspicious = ?, is_possible_duplicate = ?, suggested_duplicate_report_id = ?, explanation = ?,
             image_analysis_summary = ?, image_overall_relevance = ?, image_confidence_score = ?,
             image_analysis_status = ?, error_message = NULL, analyzed_at = NOW() WHERE report_id = ?`,
            [suggestedCategory, suggestedInstitution, suggestedPriority, integer(result.confidence_score), result.is_suspicious ? 1 : 0,
                duplicateCandidateId ? 1 : 0, duplicateCandidateId, String(result.explanation || "").slice(0, 5000),
                analyzedImageCount ? String(result.image_analysis_summary || "").slice(0, 5000) : null,
                analyzedImageCount ? integer(result.image_overall_relevance) : null,
                analyzedImageCount ? integer(result.image_confidence_score) : null,
                uploadedFiles.length ? (analyzedImageCount ? "complete" : "skipped_size_limit") : "no_images", reportId]
        );
    } catch (error) {
        console.error(`Groq report analysis failed for CF-${reportId}:`, error.message);
        const rawError = String(error.message || "Analysis failed.");
        const userError = rawError.slice(0, 300);
        let keySourceDiagnostic = "Could not compare the running key with the project .env file.";
        try {
            const projectEnv = require("dotenv").parse(fs.readFileSync(path.join(__dirname, ".env"), "utf8"));
            keySourceDiagnostic = projectEnv.GROQ_API_KEY && projectEnv.GROQ_API_KEY === process.env.GROQ_API_KEY
                ? "The running server key matches this project's .env file."
                : "The running server key does not match this project's .env file; restart the server from the Civic-Fix folder.";
        } catch (_) {}
        await db.execute(
            `UPDATE ${analysisTable} SET analysis_status = 'failed', error_message = ?, analyzed_at = NOW() WHERE report_id = ?`,
            [`${userError} ${keySourceDiagnostic}`.slice(0, 500), reportId]
        ).catch(dbError => console.error("Could not save AI analysis failure:", dbError.message));
    }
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

            const { email, phone, method, password } = req.body;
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


            // Institution accounts are provisioned separately from citizen/admin users.
            if (req.body.role === "institution") {
                if (loginMethod !== "email") return res.status(400).json({ success: false, message: "Institution accounts sign in with email." });
                const [accounts] = await db.query(
                    `SELECT a.account_id, a.institution_id, a.full_name, a.email, a.password_hash,
                            i.institution_name
                     FROM institution_accounts a JOIN institutions i ON i.institution_id = a.institution_id
                     WHERE a.email = ? AND a.account_status = 'active' LIMIT 1`, [loginValue]
                );
                if (!accounts.length || !(await bcrypt.compare(password, accounts[0].password_hash))) {
                    return res.status(401).json({ success: false, message: "Invalid email or password." });
                }
                const account = accounts[0];
                req.session.user = { user_id: account.account_id, full_name: account.full_name, email: account.email,
                    role: "institution", institution_id: account.institution_id, institution_name: account.institution_name };
                return req.session.save(error => error
                    ? res.status(500).json({ success: false, message: "Unable to create login session." })
                    : res.json({ success: true, message: "Login successful.", user: req.session.user }));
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


            // Only Citizen and Admin portals
            // are currently available

            if (
                user.role !== "citizen" &&

                user.role !== "admin"
            ) {

                return res
                    .status(403)
                    .json({

                        success: false,

                        message:
                            "This portal is not available yet."

                    });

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
                        ? mobileSessions.createAppSession(user)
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
                                user.role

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
            const [reportColumnRows] = await db.query("SHOW COLUMNS FROM reports");
            const reportColumns = new Set(reportColumnRows.map(column => column.Field));
            const [tableRows] = await db.query(
                "SELECT TABLE_NAME FROM information_schema.tables WHERE table_schema = DATABASE()"
            );
            const tables = new Set(tableRows.map(row => row.TABLE_NAME));
            const hasTable = name => tables.has(name);
            const hasReportColumn = name => reportColumns.has(name);

            const userColumn = hasReportColumn("user_id") ? "user_id" : hasReportColumn("citizen_id") ? "citizen_id" : null;
            const categoryJoin = !hasReportColumn("category") && hasReportColumn("category_id") && hasTable("issue_categories");
            const institutionJoin = hasReportColumn("assigned_institution_id") && hasTable("institutions");
            const duplicateGroupJoin = hasTable("report_duplicate_group_members");
            const aiTable = hasTable("report_ai_analyses") ? "report_ai_analyses" : hasTable("ai_analyses") ? "ai_analyses" : null;
            const aiJoin = Boolean(aiTable);
            const [aiColumnRows] = aiJoin ? await db.query(`SHOW COLUMNS FROM ${aiTable}`) : [[]];
            const aiColumns = new Set(aiColumnRows.map(column => column.Field));
            const hasAIColumn = name => aiColumns.has(name);

            let aiSql = "";
            if (aiJoin && hasAIColumn("analysis_id") && hasAIColumn("report_id")) {
                aiSql = `LEFT JOIN (
                    SELECT latest.*
                    FROM ${aiTable} latest
                    INNER JOIN (
                        SELECT report_id, MAX(analysis_id) AS latest_analysis_id
                        FROM ${aiTable} GROUP BY report_id
                    ) newest ON latest.analysis_id = newest.latest_analysis_id
                ) ai ON r.report_id = ai.report_id`;
            }

            const aiValue = (column, alias) =>
                `${aiSql && hasAIColumn(column) ? `ai.${column}` : "NULL"} AS ${alias}`;
            const locationExpr = hasReportColumn("location")
                ? "r.location"
                : hasReportColumn("location_address") ? "r.location_address" : "NULL";
            const categoryExpr = hasReportColumn("category")
                ? "r.category"
                : categoryJoin ? "admin_category.category_name" : "'Uncategorized'";
            const trackingExpr = hasReportColumn("tracking_code")
                ? "r.tracking_code" : "CONCAT('CF-', r.report_id)";
            const priorityExpr = hasReportColumn("priority") ? "r.priority" : "NULL";
            const userJoin = userColumn ? `LEFT JOIN users u ON r.${userColumn} = u.user_id` : "";
            const userNameExpr = userColumn ? "u.full_name" : "NULL";
            const categoryJoinSql = categoryJoin
                ? "LEFT JOIN issue_categories admin_category ON r.category_id = admin_category.category_id" : "";
            const institutionJoinSql = institutionJoin
                ? "LEFT JOIN institutions i ON r.assigned_institution_id = i.institution_id" : "";
            const institutionExpr = institutionJoin ? "i.institution_name" : "NULL";
            const aiCategoryJoin = aiSql && hasAIColumn("suggested_category_id") && hasTable("issue_categories");
            const aiCategoryExpr = aiSql && hasAIColumn("suggested_category")
                ? "ai.suggested_category" : aiCategoryJoin ? "ai_category.category_name" : "NULL";
            const aiCategoryJoinSql = aiCategoryJoin
                ? "LEFT JOIN issue_categories ai_category ON ai.suggested_category_id = ai_category.category_id" : "";

            const sql = `SELECT
                    r.report_id,
                    ${trackingExpr} AS tracking_code,
                    r.title,
                    r.description,
                    ${locationExpr} AS location_address,
                    ${hasReportColumn("latitude") ? "r.latitude" : "NULL AS latitude"},
                    ${hasReportColumn("longitude") ? "r.longitude" : "NULL AS longitude"},
                    ${priorityExpr} AS priority,
                    r.status,
                    r.created_at,
                    ${userNameExpr} AS citizen_name,
                    ${categoryExpr} AS category_name,
                    ${institutionExpr} AS institution_name,
                    ${duplicateGroupJoin ? "duplicate_member.duplicate_group_id" : "NULL"} AS confirmed_duplicate_group_id,
                    ${aiValue("suggested_institution_name", "ai_suggested_institution_name")},
                    ${aiValue("suggested_priority", "suggested_priority")},
                    ${aiValue("confidence_score", "confidence_score")},
                    ${aiValue("is_suspicious", "is_suspicious")},
                    ${aiValue("is_possible_duplicate", "is_possible_duplicate")},
                    ${aiValue("explanation", "ai_explanation")},
                    ${aiValue("review_status", "ai_review_status")},
                    ${aiValue("image_analysis_summary", "image_analysis_summary")},
                    ${aiValue("image_overall_relevance", "image_overall_relevance")},
                    ${aiValue("image_confidence_score", "image_confidence_score")},
                    ${aiValue("image_analysis_status", "image_analysis_status")},
                    ${aiValue("analysis_status", "analysis_status")},
                    ${aiValue("error_message", "ai_error_message")},
                    ${aiCategoryExpr} AS ai_suggested_category
                FROM reports r
                ${userJoin}
                ${categoryJoinSql}
                ${institutionJoinSql}
                ${duplicateGroupJoin ? "LEFT JOIN report_duplicate_group_members duplicate_member ON duplicate_member.report_id = r.report_id" : ""}
                ${aiSql}
                ${aiCategoryJoinSql}
                ORDER BY r.created_at DESC, r.report_id DESC`;

            const [reports] = await db.query(sql);
            if (hasTable("report_images")) await addImagesToReports(reports);
            for (const report of reports) {
                report.ai_analysis_status = report.analysis_status || null;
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

// Admins can request a fresh analysis for older reports or retry a failed one.
app.post(
    "/api/admin/reports/:reportId/analyze",
    requireRole("admin"),
    async (req, res) => {
        const reportId = Number(req.params.reportId);
        if (!Number.isSafeInteger(reportId) || reportId < 1)
            return res.status(400).json({ success: false, message: "Invalid report ID." });
        try {
            const [rows] = await db.query(
                "SELECT report_id, title, description, category, location FROM reports WHERE report_id = ? LIMIT 1",
                [reportId]
            );
            if (!rows.length) return res.status(404).json({ success: false, message: "Report not found." });
            const report = rows[0];
            const [priorReports] = await db.query(
                `SELECT report_id, CONCAT('CF-', report_id) AS tracking_code,
                        title, description, category, location, created_at FROM reports
                 WHERE report_id <> ? AND (category = ? OR location = ?)
                 ORDER BY created_at DESC LIMIT 10`,
                [reportId, report.category, report.location]
            );
            report.priorReports = priorReports;
            const [imageRows] = await db.query(
                "SELECT stored_filename, image_path, mime_type, file_size FROM report_images WHERE report_id = ? ORDER BY image_order ASC",
                [reportId]
            );
            const files = imageRows.map(image => {
                const storedName = path.basename(image.stored_filename || path.basename(image.image_path || ""));
                return { path: path.join(reportsUploadDirectory, storedName), mimetype: image.mime_type, size: Number(image.file_size) || 0 };
            }).filter(file => fs.existsSync(file.path));
            const [analysisColumns] = await db.query("SHOW COLUMNS FROM report_ai_analyses");
            const analysisColumnNames = new Set(analysisColumns.map(column => column.Field));
            const requiredGroqColumns = ["suggested_institution_name", "suggested_duplicate_report_id"];
            const missingGroqColumns = requiredGroqColumns.filter(column => !analysisColumnNames.has(column));
            if (missingGroqColumns.length) {
                return res.status(409).json({
                    success: false,
                    message: "AI analysis needs the latest database migration. Run civic_fix_admin_migration.sql against the civic_fix database, then retry."
                });
            }
            await db.execute(
                `INSERT INTO report_ai_analyses (report_id, provider, model, analysis_status, image_analysis_status)
                 VALUES (?, 'groq', ?, 'pending', ?)
                 ON DUPLICATE KEY UPDATE model = VALUES(model), analysis_status = 'pending', error_message = NULL,
                   image_analysis_status = VALUES(image_analysis_status), analyzed_at = NULL`,
                [reportId, GROQ_MODEL, files.length ? "pending" : "no_images"]
            );
            enqueueReportAnalysis(reportId, report, files);
            return res.status(202).json({ success: true, message: "AI analysis started. Refresh the report list in a few seconds.", reportId });
        } catch (error) {
            console.error("Admin report analysis request error:", error.message);
            return res.status(500).json({
                success: false,
                message: `Could not start AI analysis. Confirm the AI migration ran on the server's civic_fix database. Details: ${String(error.message || "Unknown server error.").slice(0, 300)}`
            });
        }
    }
);

app.post("/api/admin/reports/analyze-unprocessed", requireRole("admin"), async (req, res) => {
    try {
        const [analysisColumns] = await db.query("SHOW COLUMNS FROM report_ai_analyses");
        const analysisColumnNames = new Set(analysisColumns.map(column => column.Field));
        if (!["suggested_institution_name", "suggested_duplicate_report_id"].every(column => analysisColumnNames.has(column))) {
            return res.status(409).json({ success: false, message: "Run the latest civic_fix_admin_migration.sql before starting AI analysis." });
        }

        const [unprocessedReports] = await db.query(
            `SELECT r.report_id, r.title, r.description, r.category, r.location
             FROM reports r
             LEFT JOIN report_ai_analyses a ON a.report_id = r.report_id
             WHERE a.report_id IS NULL OR a.analysis_status = 'failed'
                OR (a.analysis_status = 'pending' AND a.updated_at < NOW() - INTERVAL 5 MINUTE)
             ORDER BY r.created_at ASC, r.report_id ASC
             LIMIT 50`
        );

        let queuedCount = 0;
        for (const report of unprocessedReports) {
            if (queuedAIReportIds.has(Number(report.report_id))) continue;
            const [priorReports] = await db.query(
                `SELECT report_id, CONCAT('CF-', report_id) AS tracking_code,
                        title, description, category, location, created_at FROM reports
                 WHERE report_id <> ? AND (category = ? OR location = ?)
                 ORDER BY created_at DESC LIMIT 10`,
                [report.report_id, report.category, report.location]
            );
            report.priorReports = priorReports;
            const [imageRows] = await db.query(
                "SELECT stored_filename, image_path, mime_type, file_size FROM report_images WHERE report_id = ? ORDER BY image_order ASC",
                [report.report_id]
            );
            const files = imageRows.map(image => {
                const storedName = path.basename(image.stored_filename || path.basename(image.image_path || ""));
                return { path: path.join(reportsUploadDirectory, storedName), mimetype: image.mime_type, size: Number(image.file_size) || 0 };
            }).filter(file => fs.existsSync(file.path));
            await db.execute(
                `INSERT INTO report_ai_analyses (report_id, provider, model, analysis_status, image_analysis_status)
                 VALUES (?, 'groq', ?, 'pending', ?)
                 ON DUPLICATE KEY UPDATE provider = VALUES(provider), model = VALUES(model), analysis_status = 'pending',
                   error_message = NULL, image_analysis_status = VALUES(image_analysis_status), analyzed_at = NULL`,
                [report.report_id, GROQ_MODEL, files.length ? "pending" : "no_images"]
            );
            if (enqueueReportAnalysis(report.report_id, report, files)) queuedCount++;
        }
        return res.status(202).json({
            success: true,
            queuedCount,
            message: queuedCount
                ? `Queued ${queuedCount} reports for AI analysis. The worker processes them one at a time.`
                : "No unprocessed reports need AI analysis."
        });
    } catch (error) {
        console.error("Queue unprocessed AI reports error:", error.message);
        return res.status(500).json({ success: false, message: "Unable to queue unanalyzed reports." });
    }
});

app.get("/api/admin/duplicate-suggestions", requireRole("admin"), async (req, res) => {
    try {
        const [suggestions] = await db.query(
            `SELECT a.report_id AS report_id, CONCAT('CF-', a.report_id) AS tracking_code,
                    current.title, current.description, current.category, current.location, current.created_at,
                    a.suggested_duplicate_report_id AS candidate_report_id,
                    CONCAT('CF-', candidate.report_id) AS candidate_tracking_code,
                    candidate.title AS candidate_title, candidate.description AS candidate_description,
                    candidate.category AS candidate_category, candidate.location AS candidate_location,
                    candidate.created_at AS candidate_created_at, a.confidence_score, a.explanation, a.analyzed_at
             FROM report_ai_analyses a
             JOIN reports current ON current.report_id = a.report_id
             JOIN reports candidate ON candidate.report_id = a.suggested_duplicate_report_id
             LEFT JOIN report_duplicate_group_members current_member ON current_member.report_id = current.report_id
             LEFT JOIN report_duplicate_group_members candidate_member ON candidate_member.report_id = candidate.report_id
             WHERE a.analysis_status = 'complete' AND a.is_possible_duplicate = 1
               AND a.suggested_duplicate_report_id IS NOT NULL
               AND (current_member.duplicate_group_id IS NULL
                    OR candidate_member.duplicate_group_id IS NULL
                    OR current_member.duplicate_group_id <> candidate_member.duplicate_group_id)
             ORDER BY a.analyzed_at DESC, current.created_at DESC`
        );
        const [groupRows] = await db.query(
            `SELECT g.duplicate_group_id, g.confirmed_at, m.report_id,
                    CONCAT('CF-', r.report_id) AS tracking_code, r.title, r.description,
                    r.category, r.location, r.created_at
             FROM report_duplicate_groups g
             JOIN report_duplicate_group_members m ON m.duplicate_group_id = g.duplicate_group_id
             JOIN reports r ON r.report_id = m.report_id
             ORDER BY g.duplicate_group_id DESC, r.created_at ASC, r.report_id ASC`
        );
        const groupsById = new Map();
        for (const row of groupRows) {
            if (!groupsById.has(row.duplicate_group_id)) {
                groupsById.set(row.duplicate_group_id, {
                    duplicate_group_id: row.duplicate_group_id,
                    confirmed_at: row.confirmed_at,
                    reports: []
                });
            }
            groupsById.get(row.duplicate_group_id).reports.push({
                report_id: row.report_id,
                tracking_code: row.tracking_code,
                title: row.title,
                description: row.description,
                category: row.category,
                location: row.location,
                created_at: row.created_at
            });
        }
        return res.json({ success: true, suggestions, groups: [...groupsById.values()] });
    } catch (error) {
        console.error("Admin duplicate dashboard error:", error.message);
        return res.status(500).json({
            success: false,
            message: "Unable to load duplicate reviews. Run the updated civic_fix_admin_migration.sql migration."
        });
    }
});

app.post("/api/admin/duplicate-suggestions/:reportId/confirm", requireRole("admin"), async (req, res) => {
    const reportId = Number(req.params.reportId);
    const candidateReportId = Number(req.body?.candidateReportId);
    if (!Number.isSafeInteger(reportId) || reportId < 1 || !Number.isSafeInteger(candidateReportId) || candidateReportId < 1 || reportId === candidateReportId) {
        return res.status(400).json({ success: false, message: "Choose two different valid reports." });
    }

    let connection;
    try {
        const [suggestions] = await db.execute(
            `SELECT analysis_id FROM report_ai_analyses
             WHERE report_id = ? AND suggested_duplicate_report_id = ?
               AND is_possible_duplicate = 1 AND analysis_status = 'complete'
             ORDER BY analysis_id DESC LIMIT 1`,
            [reportId, candidateReportId]
        );
        if (!suggestions.length) return res.status(409).json({ success: false, message: "This duplicate suggestion is no longer available. Refresh the dashboard." });

        connection = await db.getConnection();
        await connection.beginTransaction();
        const [members] = await connection.execute(
            "SELECT report_id, duplicate_group_id FROM report_duplicate_group_members WHERE report_id IN (?, ?) FOR UPDATE",
            [reportId, candidateReportId]
        );
        const groupFor = new Map(members.map(member => [Number(member.report_id), Number(member.duplicate_group_id)]));
        let groupId = groupFor.get(reportId) || groupFor.get(candidateReportId) || null;
        const otherGroupId = groupFor.get(reportId) && groupFor.get(candidateReportId)
            ? (groupFor.get(reportId) === groupFor.get(candidateReportId) ? null : groupFor.get(candidateReportId))
            : null;

        if (!groupId) {
            const admin = getAuthenticatedUser(req);
            const [created] = await connection.execute(
                "INSERT INTO report_duplicate_groups (confirmed_by_admin_id) VALUES (?)",
                [admin.user_id]
            );
            groupId = Number(created.insertId);
        }
        if (otherGroupId) {
            await connection.execute(
                "UPDATE report_duplicate_group_members SET duplicate_group_id = ? WHERE duplicate_group_id = ?",
                [groupId, otherGroupId]
            );
            await connection.execute("DELETE FROM report_duplicate_groups WHERE duplicate_group_id = ?", [otherGroupId]);
        }
        await connection.execute(
            "INSERT IGNORE INTO report_duplicate_group_members (duplicate_group_id, report_id) VALUES (?, ?), (?, ?)",
            [groupId, reportId, groupId, candidateReportId]
        );
        await connection.execute(
            "INSERT INTO admin_activity_logs (admin_user_id, action, report_id, description) VALUES (?, 'duplicate_confirmed', ?, ?)",
            [getAuthenticatedUser(req).user_id, reportId, `Confirmed CF-${reportId} and CF-${candidateReportId} as duplicate reports in group ${groupId}.`]
        );
        await connection.commit();
        return res.json({ success: true, message: `CF-${reportId} and CF-${candidateReportId} are now linked as duplicate reports.`, duplicateGroupId: groupId });
    } catch (error) {
        if (connection) await connection.rollback().catch(() => {});
        console.error("Confirm duplicate reports error:", error.message);
        return res.status(500).json({ success: false, message: "Unable to confirm duplicate reports. Check that the updated admin migration has been applied." });
    } finally {
        if (connection) connection.release();
    }
});

app.post("/api/admin/duplicate-suggestions/:reportId/dismiss", requireRole("admin"), async (req, res) => {
    const reportId = Number(req.params.reportId);
    const candidateReportId = Number(req.body?.candidateReportId);
    if (!Number.isSafeInteger(reportId) || reportId < 1 || !Number.isSafeInteger(candidateReportId) || candidateReportId < 1) {
        return res.status(400).json({ success: false, message: "Choose a valid report pair." });
    }
    try {
        const [result] = await db.execute(
            `UPDATE report_ai_analyses SET is_possible_duplicate = 0, suggested_duplicate_report_id = NULL
             WHERE report_id = ? AND suggested_duplicate_report_id = ? AND is_possible_duplicate = 1`,
            [reportId, candidateReportId]
        );
        if (!result.affectedRows) return res.status(409).json({ success: false, message: "This duplicate suggestion is no longer available. Refresh the dashboard." });
        await db.execute(
            "INSERT INTO admin_activity_logs (admin_user_id, action, report_id, description) VALUES (?, 'duplicate_dismissed', ?, ?)",
            [getAuthenticatedUser(req).user_id, reportId, `Dismissed the suspected duplicate link between CF-${reportId} and CF-${candidateReportId}.`]
        );
        return res.json({ success: true, message: "The reports were marked as not duplicates." });
    } catch (error) {
        console.error("Dismiss duplicate suggestion error:", error.message);
        return res.status(500).json({ success: false, message: "Unable to dismiss this duplicate suggestion." });
    }
});

app.get(
    "/api/admin/institutions",
    requireRole("admin"),
    async (req, res) => {
        try {
            const [institutions] = await db.query(
                "SELECT institution_id, institution_name FROM institutions ORDER BY institution_name"
            );
            return res.json({ success: true, institutions });
        } catch (error) {
            console.error("Admin institutions error:", error.message);
            return res.status(500).json({ success: false, message: "Unable to load the institution directory." });
        }
    }
);

app.get("/api/institution/reports", requireRole("institution"), async (req, res) => {
    try {
        const [reports] = await db.execute(
            `SELECT r.report_id, CONCAT('CF-', r.report_id) AS tracking_code, r.title, r.description,
                    r.category AS category_name, r.location AS location_address, r.image_path,
                    r.latitude, r.longitude, r.status, r.created_at,
                    u.full_name AS citizen_name, w.priority, w.assigned_at, w.due_at, w.resolution_note,
                    w.resolution_submitted_at, w.citizen_decision
             FROM reports r JOIN institution_report_workflow w ON w.report_id = r.report_id
             LEFT JOIN users u ON u.user_id = r.user_id
             WHERE r.assigned_institution_id = ?
             ORDER BY (w.citizen_decision = 'pending') DESC, w.due_at ASC, r.created_at DESC`,
            [req.session.user.institution_id]
        );
        for (const report of reports) report.duplicate_reports = [];
        if (reports.length) {
            const reportIds = reports.map(report => Number(report.report_id));
            const placeholders = reportIds.map(() => "?").join(", ");
            const [duplicateTables] = await db.query(
                "SELECT TABLE_NAME FROM information_schema.tables WHERE table_schema = DATABASE() AND TABLE_NAME = 'report_duplicate_group_members'"
            );
            if (duplicateTables.length) {
                const [duplicateRows] = await db.execute(
                    `SELECT current_member.report_id AS assigned_report_id,
                            linked.report_id, CONCAT('CF-', linked.report_id) AS tracking_code,
                            linked.title, linked.description, linked.category AS category_name,
                            linked.location AS location_address, linked.image_path, linked.status, linked.created_at
                     FROM report_duplicate_group_members current_member
                     JOIN report_duplicate_group_members linked_member
                       ON linked_member.duplicate_group_id = current_member.duplicate_group_id
                      AND linked_member.report_id <> current_member.report_id
                     JOIN reports linked ON linked.report_id = linked_member.report_id
                     WHERE current_member.report_id IN (${placeholders})
                     ORDER BY linked.created_at DESC, linked.report_id DESC`,
                    reportIds
                );
                const reportsById = new Map(reports.map(report => [Number(report.report_id), report]));
                for (const duplicate of duplicateRows) {
                    reportsById.get(Number(duplicate.assigned_report_id))?.duplicate_reports.push({
                        report_id: duplicate.report_id,
                        tracking_code: duplicate.tracking_code,
                        title: duplicate.title,
                        description: duplicate.description,
                        category_name: duplicate.category_name,
                        location_address: duplicate.location_address,
                        image_path: duplicate.image_path,
                        status: duplicate.status,
                        created_at: duplicate.created_at
                    });
                }
            }
        }
        return res.json({ success: true, reports });
    } catch (error) {
        console.error("Institution reports error:", error.message);
        return res.status(500).json({ success: false, message: "Unable to load assigned reports. Apply the institution migration." });
    }
});

app.patch("/api/institution/reports/:reportId", requireRole("institution"), async (req, res) => {
    const reportId = Number(req.params.reportId);
    const { status, resolutionNote } = req.body || {};
    if (!Number.isSafeInteger(reportId) || reportId < 1 || !["in_progress", "resolved"].includes(status))
        return res.status(400).json({ success: false, message: "Choose a valid report update." });
    if (status === "resolved" && (typeof resolutionNote !== "string" || resolutionNote.trim().length < 10 || resolutionNote.trim().length > 2000))
        return res.status(400).json({ success: false, message: "Describe the completed work in 10 to 2,000 characters." });
    try {
        const [owned] = await db.execute(
            "SELECT r.report_id, r.user_id, r.status FROM reports r JOIN institution_report_workflow w ON w.report_id = r.report_id WHERE r.report_id = ? AND r.assigned_institution_id = ? LIMIT 1",
            [reportId, req.session.user.institution_id]
        );
        if (!owned.length) return res.status(404).json({ success: false, message: "This report is not assigned to your institution." });
        if (status === "in_progress") {
            await db.execute("UPDATE reports SET status = 'in_progress' WHERE report_id = ?", [reportId]);
        } else {
            await db.execute("UPDATE reports SET status = 'resolved' WHERE report_id = ?", [reportId]);
            await db.execute("UPDATE institution_report_workflow SET resolution_note = ?, resolution_submitted_at = NOW(), citizen_decision = 'pending', citizen_decided_at = NULL WHERE report_id = ?",
                [resolutionNote.trim(), reportId]);
        }
        if (owned[0].status !== status) {
            void notifyCitizenOfReportActivity({
                userId: owned[0].user_id,
                reportId,
                eventType: "report_status",
                title: "Your report was updated",
                body: `CF-${reportId} is now ${status.replaceAll("_", " ")}.`
            });
        }
        return res.json({ success: true, message: status === "resolved" ? "Resolution sent to the citizen for confirmation." : "Report marked in progress." });
    } catch (error) {
        console.error("Institution report update error:", error.message);
        return res.status(500).json({ success: false, message: "Unable to update this report." });
    }
});

app.patch("/api/citizen/reports/:reportId/confirmation", requireRole("citizen"), async (req, res) => {
    const reportId = Number(req.params.reportId);
    const accepted = req.body?.accepted;
    if (!Number.isSafeInteger(reportId) || reportId < 1 || typeof accepted !== "boolean")
        return res.status(400).json({ success: false, message: "Choose whether the reported fix is complete." });
    try {
        const [result] = await db.execute(
            `UPDATE reports r JOIN institution_report_workflow w ON w.report_id = r.report_id
             SET w.citizen_decision = ?, w.citizen_decided_at = NOW(), r.status = ?
             WHERE r.report_id = ? AND r.user_id = ? AND r.status = 'resolved' AND w.citizen_decision = 'pending'`,
            [accepted ? "accepted" : "rejected", accepted ? "closed" : "reopened", reportId, getLoggedInUserId(req)]
        );
        if (!result.affectedRows) return res.status(409).json({ success: false, message: "This report is not waiting for your confirmation." });
        return res.json({ success: true, status: accepted ? "closed" : "reopened", message: accepted ? "Thank you. The issue is marked solved." : "The report has been reopened for more work." });
    } catch (error) {
        console.error("Citizen resolution confirmation error:", error.message);
        return res.status(500).json({ success: false, message: "Unable to save your confirmation." });
    }
});

app.get(
    "/api/admin/activity",
    requireRole("admin"),
    async (req, res) => {
        try {
            const [activities] = await db.query(`
                SELECT a.activity_id, a.action, a.description, a.created_at,
                       u.full_name AS admin_name
                FROM admin_activity_logs a
                LEFT JOIN users u ON u.user_id = a.admin_user_id
                ORDER BY a.created_at DESC, a.activity_id DESC
                LIMIT 50
            `);
            return res.json({ success: true, activities });
        } catch (error) {
            console.error("Admin activity error:", error.message);
            return res.status(500).json({ success: false, message: "Unable to load admin activity. Apply the admin database migration and try again." });
        }
    }
);

// Persist an administrator's decision so the web portal and citizen app read
// the same report status from MySQL.
app.patch(
    "/api/admin/reports/:reportId",
    requireRole("admin"),
    async (req, res) => {
        let connection;
        const reportId = Number(req.params.reportId);
        const { status, institution } = req.body || {};

        if (!Number.isSafeInteger(reportId) || reportId < 1) {
            return res.status(400).json({ success: false, message: "Invalid report ID." });
        }
        const allowedStatuses = new Set(["pending", "under_review", "forwarded", "in_progress", "resolved", "reopened", "on_hold", "rejected", "closed"]);
        if (!allowedStatuses.has(status)) {
            return res.status(400).json({ success: false, message: "Choose a valid report status." });
        }

        try {
            if (status === "forwarded") {
                const [assignmentColumns] = await db.query("SHOW COLUMNS FROM reports LIKE 'assigned_institution_id'");
                if (!assignmentColumns.length) {
                    return res.status(409).json({
                        success: false,
                        message: "The reports table is missing assigned_institution_id. Add the institution assignment column in phpMyAdmin, then try forwarding again."
                    });
                }
            }
            const [existingReports] = await db.execute(
                "SELECT report_id, user_id, status FROM reports WHERE report_id = ? LIMIT 1",
                [reportId]
            );
            if (!existingReports.length) return res.status(404).json({ success: false, message: "Report not found." });

            let institutionRecord = null;
            if (status === "forwarded") {
                if (typeof institution !== "string" || !institution.trim()) {
                    return res.status(400).json({ success: false, message: "Choose a responsible institution before forwarding." });
                }
                const [institutions] = await db.execute(
                    "SELECT institution_id FROM institutions WHERE institution_name = ? LIMIT 1",
                    [institution.trim()]
                );
                if (!institutions.length) {
                    return res.status(400).json({ success: false, message: "That institution is not in the directory." });
                }
                institutionRecord = institutions[0];
            }

            connection = await db.getConnection();
            await connection.beginTransaction();
            if (institutionRecord) {
                await connection.execute(
                    "UPDATE reports SET status = ?, assigned_institution_id = ? WHERE report_id = ?",
                    [status, institutionRecord.institution_id, reportId]
                );
                let priorityRows = [];
                try {
                    [priorityRows] = await connection.execute(
                        "SELECT suggested_priority FROM report_ai_analyses WHERE report_id = ? ORDER BY analysis_id DESC LIMIT 1",
                        [reportId]
                    );
                } catch (priorityError) {
                    // Forwarding should still work if AI analysis has not been configured.
                    if (!/doesn't exist|unknown column/i.test(priorityError.message)) throw priorityError;
                }
                const priority = String(priorityRows[0]?.suggested_priority || "medium").toLowerCase();
                const slaHours = { urgent: 24, high: 72, medium: 168, low: 336 }[priority] || 168;
                await connection.execute(
                    `INSERT INTO institution_report_workflow (report_id, assigned_at, due_at, priority)
                     VALUES (?, NOW(), DATE_ADD(NOW(), INTERVAL ? HOUR), ?)
                     ON DUPLICATE KEY UPDATE assigned_at = NOW(), due_at = VALUES(due_at), priority = VALUES(priority),
                       resolution_note = NULL, resolution_submitted_at = NULL, citizen_decision = NULL, citizen_decided_at = NULL`,
                    [reportId, slaHours, priority]
                );
            } else {
                await connection.execute(
                    "UPDATE reports SET status = ? WHERE report_id = ?",
                    [status, reportId]
                );
            }

            const admin = getAuthenticatedUser(req);
            const activityDescription = status === "forwarded"
                ? `Report CF-${reportId} forwarded to ${institution.trim()}.`
                : `Report CF-${reportId} status changed to ${status.replaceAll("_", " ")}.`;
            await connection.execute(
                "INSERT INTO admin_activity_logs (admin_user_id, action, report_id, description) VALUES (?, ?, ?, ?)",
                [admin.user_id, status, reportId, activityDescription]
            );
            await connection.commit();

            if (existingReports[0].status !== status) {
                void notifyCitizenOfReportActivity({
                    userId: existingReports[0].user_id,
                    reportId,
                    eventType: "report_status",
                    title: "Your report was updated",
                    body: status === "forwarded"
                        ? `CF-${reportId} was forwarded to ${institution.trim()}.`
                        : `CF-${reportId} is now ${status.replaceAll("_", " ")}.`
                });
            }

            return res.json({ success: true, message: `Report status updated to ${status.replaceAll("_", " ")}.`, reportId, status });
        } catch (error) {
            if (connection) await connection.rollback().catch(() => {});
            console.error("Admin report update error:", error.message);
            return res.status(500).json({ success: false, message: `Unable to update this report: ${String(error.message || "database error").slice(0, 220)}` });
        } finally {
            if (connection) connection.release();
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

            const [aiTables] = await db.query(
                "SELECT TABLE_NAME FROM information_schema.tables WHERE table_schema = DATABASE() AND TABLE_NAME IN ('report_ai_analyses', 'ai_analyses')"
            );
            const aiStatsTable = aiTables.some(row => row.TABLE_NAME === "report_ai_analyses")
                ? "report_ai_analyses" : aiTables.some(row => row.TABLE_NAME === "ai_analyses") ? "ai_analyses" : null;
            const flaggedReportsExpr = aiStatsTable
                ? `SUM(CASE WHEN status NOT IN ('rejected', 'closed') AND EXISTS (
                       SELECT 1 FROM ${aiStatsTable} a WHERE a.report_id = reports.report_id
                       AND (a.is_suspicious = 1 OR a.is_possible_duplicate = 1)
                   ) THEN 1 ELSE 0 END) AS flagged_reports`
                : "0 AS flagged_reports";

            const sql = `

                SELECT

                    COUNT(*)
                        AS total_reports,

                    SUM(

                        CASE

                            WHEN status IN (

                                'pending',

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

                    ${flaggedReportsExpr}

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
        const newImagePath = req.file ? `/uploads/profiles/${req.file.filename}` : null;

        try {
            const fullName = typeof req.body.fullName === "string" ? req.body.fullName.trim() : "";
            const rawEmail = typeof req.body.email === "string" ? req.body.email.trim().toLowerCase() : "";
            const rawPhone = typeof req.body.phone === "string" ? req.body.phone.trim() : "";
            const city = typeof req.body.city === "string" ? req.body.city.trim() : "";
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
                "SELECT password_hash, auth_provider, profile_image, email, phone, email_verified, phone_verified FROM users WHERE user_id = ? LIMIT 1",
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

            const passwordHash = newPassword
                ? await bcrypt.hash(newPassword, 12)
                : current.password_hash;
            const profileImage = newImagePath || current.profile_image;

            await db.query(
                `UPDATE users
                 SET email_verified = ?, phone_verified = ?, full_name = ?, email = ?, phone = ?, city = ?, profile_image = ?, password_hash = ?
                 WHERE user_id = ?`,
                [
                    emailChanged ? 0 : current.email_verified,
                    phoneChanged ? 0 : current.phone_verified,
                    fullName,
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
            if (newImagePath && oldImage && oldImage.startsWith("/uploads/profiles/")) {
                const oldPath = path.resolve(uploadsDirectory, oldImage.slice("/uploads/".length));
                if (oldPath.startsWith(profilesUploadDirectory + path.sep)) {
                    await fs.promises.unlink(oldPath).catch(() => {});
                }
            }

            return res.json({
                success: true,
                message: "Profile updated successfully.",
                profile: {
                    user_id: userId,
                    full_name: fullName,
                    email: rawEmail || null,
                    phone,
                    city: city || null,
                    profile_image: profileImage
                }
            });
        } catch (error) {
            if (req.file) await fs.promises.unlink(req.file.path).catch(() => {});
            console.error("Citizen profile update error:", error.message);
            return res.status(500).json({ success: false, message: "Unable to update your profile." });
        }
    }
);


// ==========================================
// 19. GET LOGGED-IN CITIZEN REPORTS
// ==========================================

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
        return res.status(500).json({ success: false, message: "Unable to enable report notifications. Apply the notification database migration." });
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
        return res.status(500).json({ success: false, message: "Unable to load notifications. Apply the notification database migration." });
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
                    r.created_at
                FROM reports r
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

            const errorMessage = error instanceof Error ? error.message : String(error);
            console.error(
                "Citizen reports error:",
                errorMessage
            );


            res
                .status(500)
                .json({

                    success: false,

                    message:
                        "Unable to load your reports.",
                    ...(process.env.NODE_ENV !== "production" && process.env.DB_HOST === "localhost"
                        ? { details: errorMessage.slice(0, 240) }
                        : {})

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
            if (typeof description !== "string" || description.trim().length < 20 || description.trim().length > 2000)
                return reject(400, "The description must be between 20 and 2000 characters.");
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

            const imagePath = uploadedFiles.length
                ? "/uploads/reports/" + uploadedFiles[0].filename
                : null;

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
                    [reportId, "/uploads/reports/" + file.filename, file.originalname,
                        file.filename, file.mimetype, file.size, index + 1]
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

            const aiReport = {
                title: title.trim(),
                description: description.trim(),
                category: category.trim(),
                location: location.trim()
            };
            enqueueReportAnalysis(reportId, aiReport, uploadedFiles);

            const images = uploadedFiles.map(file => ({
                image_path: "/uploads/reports/" + file.filename,
                image_url: "/uploads/reports/" + file.filename,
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

                                'forwarded',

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
    requireRole("citizen", "institution"),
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

// 22. LOCAL CITIZEN NEWSFEED
// Uses browser-provided coordinates only for this request; there is no background tracking.
// ==========================================

app.get(
    "/api/citizen/newsfeed",
    requireRole("citizen"),
    async (req, res) => {
        const latitude = Number(req.query.lat);
        const longitude = Number(req.query.lng);
        const radiusKm = Number(req.query.radiusKm || 10);

        if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 ||
            !Number.isFinite(longitude) || longitude < -180 || longitude > 180 ||
            !Number.isFinite(radiusKm) || radiusKm < 1 || radiusKm > 50) {
            return res.status(400).json({ success: false, message: "Provide valid coordinates and a radius between 1 and 50 km." });
        }

        try {
            const [reports] = await db.query(`
                SELECT
                    r.report_id,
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
                    ROUND(6371 * ACOS(LEAST(1, GREATEST(-1,
                        SIN(RADIANS(?)) * SIN(RADIANS(r.latitude)) +
                        COS(RADIANS(?)) * COS(RADIANS(r.latitude)) *
                        COS(RADIANS(r.longitude) - RADIANS(?))
                    ))), 2) AS distance_km,
                    (SELECT COUNT(*) FROM report_comments rc WHERE rc.report_id = r.report_id) AS comment_count
                FROM reports r
                INNER JOIN users u ON u.user_id = r.user_id
                WHERE u.role = 'citizen'
                    AND u.account_status = 'active'
                    AND r.latitude IS NOT NULL
                    AND r.longitude IS NOT NULL
                HAVING distance_km <= ?
                ORDER BY r.created_at DESC, r.report_id DESC
            `, [latitude, latitude, longitude, radiusKm]);

            // Public citizen newsfeed images must not expose internal AI review fields.
            await addImagesToReports(reports, false);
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
            const commenterId = getLoggedInUserId(req);
            const [result] = await db.query(
                "INSERT INTO report_comments (report_id, user_id, comment_text) VALUES (?, ?, ?)",
                [reportId, commenterId, comment]
            );
            if (reports[0].user_id !== commenterId) {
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
                    COUNT(r.report_id) AS legitimate_reports
                FROM users u
                LEFT JOIN reports r
                    ON r.user_id = u.user_id
                    AND r.status IN ('in_progress', 'resolved')
                WHERE u.role = 'citizen'
                    AND u.account_status = 'active'
                GROUP BY u.user_id, u.full_name
                ORDER BY legitimate_reports DESC, u.full_name ASC, u.user_id ASC
            `);

            const leaderboard = rows.map((row, index) => {
                const legitimateReports = Number(row.legitimate_reports || 0);
                return {
                    rank: index + 1,
                    name: row.full_name || "Citizen",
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
                    points: current ? current.points : 0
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
    "0.0.0.0",
    () => {

        console.log(
            `Civic Fix server running at http://localhost:${PORT}`
        );


        console.log(
            `Image upload folder: ${reportsUploadDirectory}`
        );

    }
);
