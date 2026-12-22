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
    // Intended low-priority WASA scenarios: minor leaks or routine maintenance.
    ["Slow-dripping public water tap in Bashundhara R/A", "A public water tap drips slowly after it is fully closed. There is no continuous flow, waterlogging, contamination or disruption to nearby supply. Please inspect the washer during routine WASA maintenance.", "Water Supply", "Bashundhara Residential Area, Dhaka", 23.8130, 90.4250],
    ["Minor water seepage near Uttara supply valve", "A small amount of water is seeping from around a neighbourhood water-supply valve. The leak is slow, the road is dry and there is no pressure loss reported by nearby residents. Please check it during the next routine WASA inspection.", "Water Supply", "Sector 4, Uttara, Dhaka", 23.8680, 90.3970],
    ["Routine cleaning requested for Dhanmondi drainage inlet", "A few leaves have collected over a roadside drainage inlet, but water is flowing normally and there is no standing water or overflow. Please clear the inlet during scheduled WASA drain maintenance.", "Drainage", "Dhanmondi, Dhaka", 23.7465, 90.3760],
    ["Small leak from water meter connection in Mirpur", "A water meter connection has a slow drip. The pipe is intact, the leak is contained and there is no flooding or reported interruption to the household supply. Please arrange a routine WASA repair.", "Water Supply", "Mirpur 10, Dhaka", 23.8065, 90.3680],
    ["Minor water pooling around Bashundhara R/A drain cover", "A shallow puddle remains beside a drainage cover after ordinary use. It is not growing, does not block the road and there is no sewage overflow. Please inspect the drain during routine WASA maintenance.", "Drainage", "Bashundhara Residential Area, Dhaka", 23.8150, 90.4230],
    ["Occasional low water pressure reported in Uttara lane", "A few households report mildly reduced water pressure during peak usage hours. Water is still available and there is no complete outage or contamination. Please monitor the supply and check the local WASA valve during routine service.", "Water Supply", "Sector 7, Uttara, Dhaka", 23.8720, 90.3975],
    ["Minor seepage at Dhanmondi sewer inspection cover", "A small damp patch is visible around a sewer inspection cover, but there is no active wastewater flow, foul-water spread or exposure to pedestrians. Please inspect and seal it during routine WASA maintenance.", "Sewage", "Dhanmondi, Dhaka", 23.7440, 90.3790],
    ["Routine inspection of water supply valve in Mirpur", "A neighbourhood water valve is difficult to turn and may need lubrication. It is not leaking and residents have normal water supply. Please include it in the next scheduled WASA maintenance visit.", "Water Supply", "Mirpur 2, Dhaka", 23.8060, 90.3620],
    ["Small drain grate partly covered in Bashundhara R/A", "A small amount of dust and leaves has gathered over a drain grate. Water is draining normally and there is no overflow or road flooding. Please clear the grate during routine WASA cleaning.", "Drainage", "Bashundhara Residential Area, Dhaka", 23.8115, 90.4260],
    ["Minor water meter reading access issue in Uttara", "A water meter access lid is stiff and difficult for the meter reader to open, but the meter and pipe show no visible leak or damage. Please adjust the lid during routine WASA maintenance.", "Water Supply", "Sector 11, Uttara, Dhaka", 23.8760, 90.3910],

    // Intended low-priority Palli Bidyut scenarios: non-urgent electrical maintenance.
    ["One streetlight lamp not illuminating in Bashundhara R/A", "A single streetlight lamp is not illuminating, but nearby lights are working and the road remains adequately lit. There are no exposed wires, sparks or damaged poles. Please replace the lamp during routine Palli Bidyut maintenance.", "Electricity", "Bashundhara Residential Area, Dhaka", 23.8140, 90.4240],
    ["Minor flickering of one residential streetlight in Uttara", "One streetlight flickers occasionally while the other lights on the road remain operational. There is no visible cable damage, sparking or power outage. Please inspect the lamp and fitting during a routine Palli Bidyut visit.", "Electricity", "Sector 10, Uttara, Dhaka", 23.8690, 90.3920],
    ["Routine trimming needed near overhead power line in Dhanmondi", "A small tree branch is growing close to an overhead distribution line but is not touching it and there are no sparks or interruptions. Please assess and arrange routine clearance by an authorised Palli Bidyut crew.", "Electricity", "Dhanmondi, Dhaka", 23.7500, 90.3740],
    ["Loose streetlight access-panel latch in Mirpur", "The access-panel latch on a streetlight pole is loose, but the panel remains closed and no wiring is exposed. There are no sparks or signs of overheating. Please secure it during routine Palli Bidyut maintenance.", "Electricity", "Mirpur 11, Dhaka", 23.8170, 90.3660],
    ["Brief scheduled-style voltage fluctuation reported in Bashundhara R/A", "A resident reports occasional mild voltage fluctuation affecting a few lights. There is no burning smell, sparking, damaged service cable or sustained outage. Please check the local distribution supply during routine Palli Bidyut monitoring.", "Electricity", "Bashundhara Residential Area, Dhaka", 23.8170, 90.4200],

    // Intended high-priority WASA scenarios: major water, drainage and sewage hazards.
    ["Major WASA water main burst flooding Bashundhara R/A road", "A large WASA water main has burst and a powerful continuous flow is flooding an active road. The water is undermining the road edge and nearby households are losing supply. Immediately isolate the main, protect the road and dispatch an emergency WASA repair crew.", "Water Supply", "Bashundhara Residential Area, Dhaka", 23.8120, 90.4210],
    ["Raw sewage overflowing beside Uttara residential homes", "A damaged sewer line is discharging raw sewage into a residential lane and toward ground-floor homes. The contaminated water is spreading and residents are exposed. Arrange immediate WASA isolation, emergency sewer repair and sanitation.", "Sewage", "Sector 3, Uttara, Dhaka", 23.8640, 90.4000],
    ["Deep drainage overflow blocking Dhanmondi emergency access", "A major WASA drainage channel is overflowing and deep water has covered the only access road to a residential block. Emergency vehicles cannot pass and the water level is rising. Urgently clear the drainage obstruction and restore safe access.", "Drainage", "Dhanmondi, Dhaka", 23.7460, 90.3810],
    ["Contaminated drinking water entering Mirpur supply line", "A broken WASA drinking-water pipe is exposed beside a sewage channel and contaminated water appears to be entering the supply. Multiple households report discoloured water. Immediately isolate the affected section, test the network and arrange safe alternative water.", "Water Supply", "Mirpur 1, Dhaka", 23.7950, 90.3540],
    ["Collapsed WASA sewer chamber beside Bashundhara R/A walkway", "A sewer chamber cover and surrounding concrete have collapsed, leaving a deep opening with wastewater flowing into the pedestrian route. People could fall in and are exposed to sewage. Barricade the opening immediately and dispatch an emergency WASA team.", "Sewage", "Bashundhara Residential Area, Dhaka", 23.8170, 90.4200],
    ["WASA transmission pipe rupture causing severe Uttara flooding", "A major water transmission pipe has ruptured and high-pressure water is flooding the street, damaging the road surface and threatening nearby properties. Isolate the supply urgently, secure the area and deploy a WASA emergency repair team.", "Water Supply", "Sector 9, Uttara, Dhaka", 23.8720, 90.3940],
    ["Sewage backflow entering Dhanmondi homes", "A blocked and damaged sewer main is forcing raw sewage back through household drains in several homes. The overflow is spreading indoors and creating an immediate public-health hazard. Arrange emergency WASA sewer clearance, repair and disinfection.", "Sewage", "Dhanmondi, Dhaka", 23.7410, 90.3770],
    ["Major WASA drainage wall collapse threatening Mirpur road", "A large section of a drainage channel wall has collapsed and the road shoulder above it is sinking. Cracks are spreading toward the traffic lane and the ground may give way. Restrict access immediately and send a WASA engineering response team.", "Drainage", "Mirpur 6, Dhaka", 23.8100, 90.3600],

    // Intended high-priority Palli Bidyut scenarios: immediate electrical danger or outage.
    ["Live exposed Palli Bidyut cable hanging over Bashundhara R/A road", "A damaged Palli Bidyut distribution cable is hanging low over a public road with exposed conductors. Pedestrians and vehicles are passing underneath. Treat this as an immediate electrocution risk: isolate the power, secure the area and dispatch an authorised emergency electrical crew.", "Electricity", "Bashundhara Residential Area, Dhaka", 23.8135, 90.4260],
    ["Palli Bidyut transformer sparking beside Uttara shops", "A distribution transformer enclosure is damaged and visible electrical sparks are occurring near shops and pedestrians. The public can approach the equipment. Keep people away, isolate the supply and send qualified Palli Bidyut personnel immediately.", "Electricity", "Sector 12, Uttara, Dhaka", 23.8790, 90.3890],
    ["Fallen power pole blocking Dhanmondi road", "A Palli Bidyut power pole has fallen across an active road and its electrical conductors are lying on the ground. Traffic and pedestrians are approaching the cables. Treat all conductors as live, isolate the circuit and secure the road urgently.", "Electricity", "Dhanmondi, Dhaka", 23.7480, 90.3700],
    ["High-voltage distribution cable exposed beside Mirpur pedestrian path", "A high-voltage Palli Bidyut cable has become exposed beside a busy pedestrian path. The cable is within reach of the public and the surrounding ground is wet. This presents an immediate risk of fatal electric shock. Secure the area and dispatch an emergency electrical crew.", "Electricity", "Mirpur 10, Dhaka", 23.8070, 90.3660],
    ["Major Palli Bidyut feeder failure affecting Uttara critical services", "A distribution feeder fault has caused a widespread power outage affecting a clinic, nearby residences and traffic signals. The outage is sustained and the fault location may involve damaged electrical equipment. Dispatch an urgent Palli Bidyut fault-response team and restore supply safely.", "Electricity", "Sector 8, Uttara, Dhaka", 23.8700, 90.3950],
    ["Electrical arcing from damaged Palli Bidyut pole in Bashundhara R/A", "A distribution pole has a cracked insulator and electrical arcing is visible during wet weather. The pole is beside a busy footpath and people are nearby. Immediately isolate the affected line, establish a safety perimeter and send an emergency Palli Bidyut crew.", "Electricity", "Bashundhara Residential Area, Dhaka", 23.8150, 90.4235],
    ["Transformer fire risk from overheated Palli Bidyut equipment in Mirpur", "A distribution transformer is emitting smoke and a strong burning smell, suggesting overheating and imminent fire risk. The equipment is close to homes. Keep residents clear, isolate the electrical supply and dispatch an emergency Palli Bidyut response team and fire support.", "Electricity", "Mirpur 2, Dhaka", 23.8060, 90.3620]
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
