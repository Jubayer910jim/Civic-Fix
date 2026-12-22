"use strict";

require("dotenv").config();

const bcrypt = require("bcrypt");
const db = require("../config/db");
const { analyzeReport } = require("../services/reportAiAnalysis");
const stats = require("./reportStatistics");

const citizens = [
    {
        name: "Civic Fix Test Citizen 8",
        username: "cf_test_citizen_8",
        email: "civicfix.test.citizen8@example.com"
    },
    {
        name: "Civic Fix Test Citizen 9",
        username: "cf_test_citizen_9",
        email: "civicfix.test.citizen9@example.com"
    }
];

// Coordinates are approximate area-level test points, not precise GPS readings.
// All reports are synthetic and do not describe verified real incidents.
const reports = [
    // Intended low-priority scenarios: minor maintenance, no immediate danger.
    ["Small litter accumulation beside Bashundhara R/A park", "A small amount of ordinary household litter has collected beside the park walkway. The path remains clear and there is no immediate health or safety hazard. Please include this spot in the next routine cleaning round.", "Garbage", "Bashundhara Residential Area, Dhaka", 23.8130, 90.4250],
    ["Faded paint on a quiet residential footpath in Uttara", "The painted edge marking on a quiet residential footpath has faded. The walking surface is intact, pedestrians can pass normally, and there is no exposed hazard. Please repaint it during routine maintenance.", "Public Property", "Sector 4, Uttara, Dhaka", 23.8680, 90.3970],
    ["One decorative park light not working in Dhanmondi", "A decorative garden light inside a small park is not illuminating. Other lights are working, the main paths remain lit, and there is no exposed wiring. Please check it during the regular maintenance visit.", "Street Light", "Dhanmondi, Dhaka", 23.7465, 90.3760],
    ["Minor sidewalk tile looseness in Mirpur", "One sidewalk tile is slightly loose on a low-footfall residential lane. It is still mostly level and does not block the walkway. Please secure the tile as part of routine footpath maintenance.", "Public Property", "Mirpur 10, Dhaka", 23.8065, 90.3680],
    ["Routine drain cleaning requested in Bashundhara R/A", "A small amount of leaves and dust has collected at the edge of an open roadside drain. Water is flowing normally and there is no flooding or overflow. Please clear it during scheduled drain cleaning.", "Drainage", "Bashundhara Residential Area, Dhaka", 23.8150, 90.4230],
    ["Public bin needs routine collection in Uttara", "A public waste bin is nearly full but rubbish is contained inside it and has not spread onto the road. Please arrange collection during the normal sanitation round.", "Garbage", "Sector 7, Uttara, Dhaka", 23.8720, 90.3975],
    ["Small pothole patch needed on a quiet Dhanmondi lane", "A shallow surface depression has appeared on a quiet residential lane. Vehicles can pass safely at normal low speed and there is no sudden drop or traffic disruption. Please patch it during routine road maintenance.", "Road Damage", "Dhanmondi, Dhaka", 23.7440, 90.3790],
    ["Public bench needs repainting in Mirpur", "The paint on a public park bench is peeling and the bench looks worn. The structure is stable, has no sharp broken parts, and remains usable. Please repaint it during routine park maintenance.", "Public Property", "Mirpur 2, Dhaka", 23.8060, 90.3620],
    ["Minor tap handle leak at Bashundhara community point", "A public water tap handle drips slowly after being closed. There is no continuous flow, street flooding, or water contamination reported. Please inspect and replace the washer during routine maintenance.", "Water Supply", "Bashundhara Residential Area, Dhaka", 23.8115, 90.4260],
    ["Tree leaves covering a small section of Uttara walkway", "Dry leaves have gathered over a short section of a residential walkway. The surface is intact and pedestrians can still pass safely. Please sweep the area during the next routine cleaning round.", "Garbage", "Sector 11, Uttara, Dhaka", 23.8760, 90.3910],

    // Intended high-priority scenarios: immediate public-safety or major service risks.
    ["Live electrical wire hanging over Bashundhara R/A road", "A damaged electrical cable is hanging low over a public road and appears to have exposed conductors. Pedestrians and vehicles are passing underneath. Treat this as an immediate electrocution risk: isolate the power, secure the area and send an authorised emergency utility crew.", "Electricity", "Bashundhara Residential Area, Dhaka", 23.8140, 90.4240],
    ["Open deep manhole beside Uttara school crossing", "A heavy manhole cover is missing beside a busy school crossing, leaving a deep opening directly next to the pedestrian route. Children and other pedestrians could fall into it, especially in poor visibility. Immediately barricade the opening and replace the cover.", "Drainage", "Sector 10, Uttara, Dhaka", 23.8690, 90.3920],
    ["Major road collapse creating danger in Dhanmondi", "A large section of the road has collapsed, leaving a deep cavity and unstable edges in an active traffic lane. Vehicles are swerving into oncoming traffic to avoid it. Close and barricade the affected lane immediately and arrange urgent structural repair.", "Road Damage", "Dhanmondi, Dhaka", 23.7500, 90.3740],
    ["Sewage flooding homes and walkway in Mirpur", "A major sewer line appears to have ruptured and raw sewage is flowing into a residential walkway and toward ground-floor homes. The contamination is spreading and residents are exposed. Arrange urgent isolation, sanitation and sewer repair.", "Sewage", "Mirpur 11, Dhaka", 23.8170, 90.3660],
    ["Burst main water pipe flooding Uttara access road", "A large water-supply pipe has burst and a strong continuous flow is flooding the access road. The water is undermining the road edge and disrupting nearby supply. Immediately isolate the main, protect the road and dispatch an emergency repair team.", "Water Supply", "Sector 3, Uttara, Dhaka", 23.8640, 90.4000],
    ["Electrical transformer sparking beside Dhanmondi shops", "A roadside transformer enclosure is damaged and visible electrical sparks are occurring near shops and pedestrians. The public can approach the equipment. Immediately keep people away, isolate the electrical supply and send qualified utility personnel.", "Electricity", "Dhanmondi, Dhaka", 23.7460, 90.3810],
    ["Severe waterlogging blocking emergency access in Mirpur", "Deep water has accumulated across the only access road to a residential block and is preventing emergency vehicles from passing. The water is rising and the drain outlet appears blocked. Urgently clear the drainage system and restore safe access.", "Drainage", "Mirpur 1, Dhaka", 23.7950, 90.3540],
    ["Collapsed bridge railing over canal in Bashundhara R/A", "A long section of bridge railing has collapsed over a canal, leaving an unprotected drop directly beside the pedestrian and vehicle route. People could fall into the canal. Immediately barricade the edge and install temporary protection before repairing it.", "Public Property", "Bashundhara Residential Area, Dhaka", 23.8170, 90.4200],
    ["Large sinkhole opening near Uttara bus route", "A deep sinkhole has opened in the road near a busy bus route and its edges are continuing to crumble. A vehicle or pedestrian could fall into it. Close the affected section, establish a safety perimeter and arrange urgent inspection and repair.", "Road Damage", "Sector 9, Uttara, Dhaka", 23.8720, 90.3940],
    ["Damaged sewer chamber overflowing beside Dhanmondi homes", "A sewer inspection chamber is broken and a continuous flow of wastewater is spreading across the lane beside homes. The overflow is creating a serious sanitation hazard. Isolate the flow and arrange emergency sewer repair and disinfection.", "Sewage", "Dhanmondi, Dhaka", 23.7410, 90.3770],
    ["Exposed high-voltage cable near Mirpur pedestrian path", "A high-voltage cable has become exposed beside a busy pedestrian path. The cable is within reach of the public and the surrounding ground is wet. This presents an immediate risk of fatal electric shock. Secure the area and dispatch an emergency electrical crew.", "Electricity", "Mirpur 10, Dhaka", 23.8070, 90.3660],
    ["Drain wall collapse undermining Bashundhara R/A road", "A large roadside drain wall has collapsed and the road shoulder above it is sinking. Cracks are spreading toward the traffic lane and the ground may give way under vehicles. Immediately restrict traffic and arrange an urgent engineering inspection.", "Drainage", "Bashundhara Residential Area, Dhaka", 23.8120, 90.4210],
    ["Water contamination suspected after main pipe rupture in Uttara", "A major drinking-water pipe has ruptured beside a wastewater channel. Dirty water is entering the damaged supply pipe and residents report discoloured tap water. Urgently isolate the affected section, test the supply and provide safe alternative water.", "Water Supply", "Sector 12, Uttara, Dhaka", 23.8790, 90.3890],
    ["Streetlight pole fallen across Dhanmondi road", "A streetlight pole has fallen across part of the road and its electrical cable is lying on the ground. Traffic and pedestrians are passing close to it. Treat the cable as live, isolate the supply and clear the road urgently.", "Street Light", "Dhanmondi, Dhaka", 23.7480, 90.3700],
    ["Major culvert blockage causing floodwater into Mirpur homes", "A major culvert is completely blocked and floodwater is entering nearby homes. Water is rising rapidly and residents are struggling to leave the affected lane. Dispatch an urgent drainage response, clear the culvert and help protect residents.", "Drainage", "Mirpur 6, Dhaka", 23.8100, 90.3600]
];

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

async function analyzeWithRateLimit(reportId) {
    const maxAttempts = 3;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        try {
            return await analyzeReport(reportId, null);
        } catch (error) {
            const message = String(error.message || error);
            const rateLimited = /rate limit|429/i.test(message);
            const retryableNetwork = /fetch failed|network|timeout|socket/i.test(message);
            if ((!rateLimited && !retryableNetwork) || attempt === maxAttempts) throw error;
            const waitMs = rateLimited ? 65000 : 15000;
            console.warn("AI analysis for report " + reportId + " failed temporarily; retry " + attempt + "/" + maxAttempts + " in " + Math.round(waitMs / 1000) + " seconds.");
            await sleep(waitMs);
        }
    }
}

async function main() {
    if (process.env.CONFIRM_LIVE_SEED_DHAKA !== "YES") {
        throw new Error("Set CONFIRM_LIVE_SEED_DHAKA=YES only after confirming .env points to the intended database.");
    }
    if (!process.env.TEST_CITIZEN_SHARED_PASSWORD) {
        throw new Error("Set TEST_CITIZEN_SHARED_PASSWORD in your local environment. The password is never stored in this script.");
    }
    if (!process.env.GROQ_API_KEY) throw new Error("GROQ_API_KEY is missing. No data was inserted.");
    if (reports.length !== 25) throw new Error("Expected exactly 25 report scenarios.");

    await stats.ensureReportStatisticsSchema(db);
    const connection = await db.getConnection();
    const passwordHash = await bcrypt.hash(process.env.TEST_CITIZEN_SHARED_PASSWORD, 12);
    const reportIds = [];
    const reportOwners = [];

    try {
        await connection.beginTransaction();
        const emails = citizens.map(citizen => citizen.email);
        const [existing] = await connection.query(
            "SELECT user_id, email FROM users WHERE email IN (" + emails.map(() => "?").join(",") + ")",
            emails
        );
        if (existing.length) {
            throw new Error("Citizen 8 or 9 already exists. Nothing inserted; refusing to duplicate accounts.");
        }

        await stats.initializeReportStatistics(connection);
        const userIds = [];
        for (const citizen of citizens) {
            const [created] = await connection.query(
                "INSERT INTO users (full_name, username, email, password_hash, auth_provider, role, account_status, email_verified) VALUES (?, ?, ?, ?, 'email', 'citizen', 'active', 1)",
                [citizen.name, citizen.username, citizen.email, passwordHash]
            );
            userIds.push(created.insertId);
        }

        for (let index = 0; index < reports.length; index++) {
            const report = reports[index];
            const userIndex = index % 2;
            const userId = userIds[userIndex];
            const [created] = await connection.query(
                "INSERT INTO reports (user_id, title, description, category, location, latitude, longitude, status) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending')",
                [userId, report[0], report[1], report[2], report[3], report[4], report[5]]
            );
            const reportId = created.insertId;
            reportIds.push(reportId);
            reportOwners.push(userIndex);

            await connection.query(
                "INSERT INTO report_status_history (report_id, old_status, new_status, actor_user_id, actor_role, action_label, remarks) VALUES (?, NULL, 'pending', ?, 'citizen', 'Complaint submitted', 'Synthetic Dhaka test report; scenario is not a verified incident.')",
                [reportId, userId]
            );
            await connection.query(
                "INSERT INTO report_submission_idempotency (user_id, request_key, report_id) VALUES (?, ?, ?)",
                [userId, "cf-dhaka-test-" + String(index + 1).padStart(2, "0"), reportId]
            );
            await stats.incrementSubmitted(connection);
        }
        await connection.commit();
    } catch (error) {
        await connection.rollback().catch(() => {});
        throw error;
    } finally {
        connection.release();
    }

    console.log("Created 2 test citizens and 25 synthetic Dhaka reports.");
    console.log("Citizen 8: " + citizens[0].email + " (13 reports)");
    console.log("Citizen 9: " + citizens[1].email + " (12 reports)");
    console.log("Shared password was read from TEST_CITIZEN_SHARED_PASSWORD and was not printed.");
    console.log("Reports inserted. Starting existing Groq AI analysis; priority is not manually assigned.");

    const actualPriorities = { low: 0, medium: 0, high: 0, unknown: 0 };
    const failed = [];
    for (let index = 0; index < reportIds.length; index++) {
        const reportId = reportIds[index];
        try {
            const result = await analyzeWithRateLimit(reportId);
            const priority = String(result?.priority || "").toLowerCase();
            if (Object.hasOwn(actualPriorities, priority)) actualPriorities[priority]++;
            else actualPriorities.unknown++;
            console.log("AI analysis complete for report " + reportId + " (" + (index + 1) + "/25): " + (priority || "unknown") + ".");
        } catch (error) {
            failed.push(reportId);
            console.error("AI analysis failed for report " + reportId + ": " + error.message);
        }
        if (index < reportIds.length - 1) await sleep(65000);
    }

    console.log("Final AI priority totals — low: " + actualPriorities.low + ", medium: " + actualPriorities.medium + ", high: " + actualPriorities.high + ", unknown: " + actualPriorities.unknown + ".");
    console.log("AI analysis completed: " + (reportIds.length - failed.length) + "/25; failed: " + failed.length + ".");
    if (actualPriorities.low !== 10 || actualPriorities.high !== 15 || actualPriorities.medium || actualPriorities.unknown || failed.length) {
        console.error("The requested 10-low / 15-high AI distribution was not achieved exactly. Review the actual AI results; no priorities were overwritten.");
        if (failed.length) console.error("Failed report IDs: " + failed.join(", "));
        process.exitCode = 2;
    }
}

main()
    .catch(error => {
        console.error("Dhaka seed failed: " + (error.sqlMessage || error.message || error.code || String(error)));
        process.exitCode = 1;
    })
    .finally(async () => {
        await db.end().catch(() => {});
    });
