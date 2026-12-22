"use strict";

require("dotenv").config();

const bcrypt = require("bcrypt");
const crypto = require("crypto");
const db = require("../config/db");
const { analyzeReport } = require("../services/reportAiAnalysis");
const stats = require("./reportStatistics");

const citizens = [
    {
        name: "Civic Fix Test Citizen 6",
        username: "cf_test_citizen_6",
        email: "civicfix.test.citizen6@example.com"
    },
    {
        name: "Civic Fix Test Citizen 7",
        username: "cf_test_citizen_7",
        email: "civicfix.test.citizen7@example.com"
    }
];

// Fictional test scenarios and approximate area-level coordinates in Savar.
// They are not verified incidents or precise GPS readings.
const reports = [
    ["Exposed electrical cable beside Savar bus stand", "A damaged electrical cable appears to be hanging low beside the pedestrian path near the bus stand. People are passing close to it. Please isolate the hazard and have the utility team inspect it urgently.", "Electricity", "Savar Bus Stand, Savar", 23.8436, 90.2570],
    ["Open manhole on a busy Savar walkway", "A manhole cover is missing beside a frequently used walkway near the market. The opening is difficult to see in low light and could cause a serious fall. Please secure the spot and replace the cover.", "Drainage", "Savar Bazar, Savar", 23.8448, 90.2562],
    ["Road surface collapsed near Nabinagar", "Part of the road edge has sunk and broken away, leaving a deep uneven section where motorcycles and pedestrians pass. Please put warning barriers in place and arrange an urgent inspection.", "Road Damage", "Nabinagar, Savar", 23.9160, 90.2550],
    ["Sewage overflowing beside residential homes", "Wastewater is overflowing from a roadside inspection chamber and spreading along the lane beside homes. The area needs urgent sanitation attention and repair of the damaged sewer connection.", "Sewage", "Bank Town, Savar", 23.8585, 90.2585],
    ["Large waterlogging blocking access road", "Standing rainwater is covering much of the access road and hiding uneven sections of the surface. Residents and emergency vehicles may have difficulty passing. Please inspect the drainage outlet and clear the blockage.", "Drainage", "Radio Colony, Savar", 23.8470, 90.2540],
    ["Damaged electric pole leaning toward road", "An electric pole appears tilted toward the roadside and its attached cables look unusually low. Please arrange an urgent safety inspection and secure the area if required.", "Electricity", "Hemayetpur, Savar", 23.7890, 90.2700],
    ["Broken bridge railing beside pedestrian route", "A section of the pedestrian-side railing on the local bridge is broken, leaving an exposed edge above the water channel. Please install a temporary barrier and repair the railing.", "Public Property", "Ashulia, Savar", 23.9200, 90.2650],
    ["Deep pothole creating a traffic hazard", "A deep pothole has formed in the vehicle lane near the local junction. Drivers are swerving around it and pedestrians are crossing between vehicles. Please mark and repair the damaged section.", "Road Damage", "Jahangirnagar University Gate, Savar", 23.8790, 90.2670],
    ["Water pipe burst flooding the street", "Water is flowing continuously from a damaged supply pipe and flooding the road surface. The leak is wasting treated water and making the road slippery. Please isolate and repair the pipe.", "Water Supply", "Savar Cantonment Road area, Savar", 23.8610, 90.2600],
    ["Missing drain cover near school entrance", "A drain cover is missing beside the school approach. Children and other pedestrians use this path, and the uncovered drain is a fall risk. Please place a secure temporary cover and replace it.", "Drainage", "Savar Model Town, Savar", 23.8510, 90.2590],
    ["Streetlight failure on an unlit road section", "Several streetlights along this short road section are not working, leaving the pedestrian route very dark after sunset. Please inspect the power supply and restore the lights.", "Street Light", "Ashulia Bazar, Savar", 23.9150, 90.2680],
    ["Garbage pile blocking roadside drainage", "A large pile of mixed household waste has accumulated over the drain opening and rainwater cannot flow away. Please remove the waste safely and clear the drainage inlet.", "Garbage", "Genda, Savar", 23.8500, 90.2500],
    ["Damaged footpath creating wheelchair access risk", "The footpath surface has broken into uneven pieces near the crossing. People using wheelchairs and older pedestrians cannot pass safely. Please repair the surface and keep the route accessible.", "Public Property", "Savar Bazar Road, Savar", 23.8460, 90.2550],
    ["Possible contamination from broken water line", "A damaged water pipe is exposed beside a roadside wastewater channel. It is unclear whether contaminated water can enter the supply line. Please inspect the pipe and confirm the supply is safe.", "Water Supply", "Kashimpur Road area, Savar", 23.9000, 90.2800],
    ["Roadside drain wall has collapsed", "The side wall of the roadside drain has collapsed into the lane, leaving a sharp drop and loose concrete pieces. Please cordon off the damaged section and arrange repairs.", "Drainage", "Kaundia, Savar", 23.8200, 90.2450],
    ["Electrical sparks reported at damaged street connection", "A roadside electrical connection box appears damaged and intermittent sparks have been observed. Please keep the public away from the box and send a qualified utility team to inspect it.", "Electricity", "Jamgora, Ashulia, Savar", 23.8970, 90.3000],
    ["Broken road slab beside pedestrian crossing", "A concrete road slab beside the pedestrian crossing is cracked and one edge is raised. People are stepping into traffic to avoid it. Please secure and repair the crossing approach.", "Road Damage", "Baipayl, Ashulia, Savar", 23.9230, 90.2850],
    ["Overflowing public waste container near shops", "A public waste container is overflowing and loose rubbish has spread across the walking area. Please arrange collection and clean the surrounding drain before more rain.", "Garbage", "Ashulia Bazar, Savar", 23.9140, 90.2660],
    ["Sewage leak entering roadside drain", "Dark wastewater is leaking from a damaged sewer joint into the open roadside drain. The leak is persistent and creates an unsanitary condition near homes. Please inspect and repair the joint.", "Sewage", "Tetuljhora, Savar", 23.8000, 90.2650],
    ["Traffic signal not functioning at busy junction", "The traffic signal at the junction is not operating consistently, and vehicles are entering from multiple directions without a clear signal. Please inspect the controller and arrange traffic management until it is fixed.", "Public Property", "Savar Thana Road Junction, Savar", 23.8440, 90.2580],
    ["Waterlogging around a community health facility", "Water is pooling across the approach to the community health facility and making it difficult for patients to enter. Please clear the blocked drain and restore safe access.", "Drainage", "Savar, near local health facility", 23.8490, 90.2620],
    ["Damaged transformer enclosure barrier", "The protective barrier around an electrical installation is damaged and the equipment is accessible from the roadside. Please secure the enclosure and arrange an inspection by authorized utility staff.", "Electricity", "Ashulia, near Jamgora", 23.9000, 90.2970],
    ["Collapsed footpath section beside bus route", "A section of the footpath has collapsed beside the bus route, forcing pedestrians to walk close to moving traffic. Please install temporary protection and rebuild the damaged section.", "Public Property", "Nabinagar bus route, Savar", 23.9150, 90.2580],
    ["Blocked culvert causing water to back up", "Water is backing up on both sides of a roadside culvert because rubbish and sediment appear to be blocking the opening. Please inspect and clear the culvert to reduce flooding risk.", "Drainage", "Ashulia, Savar", 23.9180, 90.2750],
    ["Damaged streetlight cable exposed near homes", "A streetlight cable is exposed beside the footpath near residential entrances. The cable should be treated as unsafe until a qualified team checks and secures it.", "Street Light", "Bank Town, Savar", 23.8560, 90.2600]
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
    if (!process.env.CONFIRM_LIVE_SEED_SAVAR || process.env.CONFIRM_LIVE_SEED_SAVAR !== "YES") {
        throw new Error("Set CONFIRM_LIVE_SEED_SAVAR=YES only after checking that .env points to the intended database.");
    }
    if (!process.env.TEST_CITIZEN_SHARED_PASSWORD) {
        throw new Error("Set TEST_CITIZEN_SHARED_PASSWORD in your local environment. The password is never stored in this script.");
    }
    if (!process.env.GROQ_API_KEY) throw new Error("GROQ_API_KEY is missing. No data was inserted.");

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
            throw new Error("Citizen 6 or 7 already exists. Nothing inserted; refusing to duplicate accounts.");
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
            const userId = userIds[index % userIds.length];
            const [created] = await connection.query(
                "INSERT INTO reports (user_id, title, description, category, location, latitude, longitude, status) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending')",
                [userId, report[0], report[1], report[2], report[3], report[4], report[5]]
            );
            const reportId = created.insertId;
            reportIds.push(reportId);

            await connection.query(
                "INSERT INTO report_status_history (report_id, old_status, new_status, actor_user_id, actor_role, action_label, remarks) VALUES (?, NULL, 'pending', ?, 'citizen', 'Complaint submitted', 'Synthetic Savar test report; scenario is not a verified incident.')",
                [reportId, userId]
            );
            await connection.query(
                "INSERT INTO report_submission_idempotency (user_id, request_key, report_id) VALUES (?, ?, ?)",
                [userId, "cf-savar-test-" + String(index + 1).padStart(2, "0"), reportId]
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

    console.log("Created 2 test citizens and 25 synthetic Savar reports.");
    console.log("Citizen 6: " + citizens[0].email + " (13 reports)");
    console.log("Citizen 7: " + citizens[1].email + " (12 reports)");
    console.log("Shared password was read from TEST_CITIZEN_SHARED_PASSWORD and was not printed.");
    console.log("Reports have been inserted. Starting existing Groq AI analysis with rate-limit-aware retries.");

    const failed = [];
    for (let index = 0; index < reportIds.length; index++) {
        const reportId = reportIds[index];
        try {
            await analyzeWithRateLimit(reportId);
            console.log("AI analysis complete for report " + reportId + " (" + (index + 1) + "/25).");
        } catch (error) {
            failed.push(reportId);
            console.error("AI analysis failed for report " + reportId + ": " + error.message);
        }
        if (index < reportIds.length - 1) await sleep(65000);
    }

    console.log("Finished. AI completed: " + (reportIds.length - failed.length) + "/25; failed: " + failed.length + ".");
    if (failed.length) {
        console.error("Failed report IDs: " + failed.join(", "));
        process.exitCode = 2;
    }
}

main()
    .catch(error => {
        console.error("Savar seed failed: " + (error.sqlMessage || error.message || error.code || String(error)));
        process.exitCode = 1;
    })
    .finally(async () => {
        await db.end().catch(() => {});
    });
