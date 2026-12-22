"use strict";
require("dotenv").config();
const bcrypt = require("bcrypt");
const crypto = require("crypto");
const db = require("../config/db");
const { analyzeReport } = require("../services/reportAiAnalysis");
const stats = require("./reportStatistics");

const citizens = Array.from({ length: 5 }, (_, i) => ({
  name: "Civic Fix Test Citizen " + (i + 1),
  username: "cf_test_citizen_" + (i + 1),
  email: "civicfix.test.citizen" + (i + 1) + "@example.com"
}));

// Fictional, area-level Dhaka coordinates; these are not GPS readings.
const normal = [
["Road pothole near Mirpur market","A large pothole is near the market entrance. Motorbikes are swerving around it.","Road Damage","Mirpur 10, Dhaka",23.8067,90.3686],
["Water supply stopped in Dhanmondi","Water has not been coming from the taps since this morning in our building.","Water Supply","Dhanmondi 27, Dhaka",23.7465,90.3760],
["Street light is not working","The street light beside the school gate stays off at night and the road is dark.","Street Light","Uttara Sector 7, Dhaka",23.8759,90.3795],
["Garbage left beside the road","Several bags of household waste have been left beside the road for two days.","Garbage","Mohammadpur, Dhaka",23.7662,90.3580],
["Drain is blocked after rain","Rainwater is not draining because the roadside drain is blocked with waste.","Drainage","Bashundhara R/A, Dhaka",23.8223,90.4255],
["Exposed electric wire near footpath","A damaged electric wire is hanging low beside the footpath. Please make the area safe.","Electricity","Khilgaon, Dhaka",23.7508,90.4251],
["Broken footpath tiles","Several footpath tiles are broken near the bus stop and people may trip.","Public Property","Farmgate, Dhaka",23.7578,90.3890],
["Sewage water leaking onto road","Dirty water is flowing from a damaged sewage line onto the street.","Sewage","Jatrabari, Dhaka",23.7104,90.4358],
["Road surface damaged near school","The road surface is broken near the school entrance and makes walking difficult.","Road Damage","Banasree, Dhaka",23.7620,90.4450],
["Low water pressure in the area","Water pressure has been very low for the last two days in nearby homes.","Water Supply","Rampura, Dhaka",23.7639,90.4203],
["Street lamp flickers at night","The street lamp outside the community centre keeps flickering and then turns off.","Street Light","Gulshan 2, Dhaka",23.7937,90.4149],
["Waste collection missed","The community waste bin has not been emptied for several days and rubbish is spreading.","Garbage","Banani, Dhaka",23.7936,90.4066],
["Waterlogging at road junction","Rainwater remains at the junction because the drain cover is blocked.","Drainage","Shantinagar, Dhaka",23.7400,90.4140],
["Damaged traffic signal","The traffic signal at the crossing is not working properly and traffic is getting confused.","Public Property","Motijheel, Dhaka",23.7330,90.4172],
["Electric pole light is off","The lamp on the electric pole near the lane has been off for three nights.","Street Light","Kafrul, Dhaka",23.7960,90.3820],
["Open drain beside walkway","A drain cover is missing beside the walkway. It is difficult to see after sunset.","Drainage","Mirpur DOHS, Dhaka",23.8310,90.3650],
["Water pipe leak on street","Clean water is leaking continuously from a pipe joint near the main road.","Water Supply","Shyamoli, Dhaka",23.7740,90.3650],
["Garbage blocking drain entrance","Plastic waste and household rubbish are blocking the drain opening.","Garbage","Lalmatia, Dhaka",23.7550,90.3710],
["Broken road edge","The edge of the road has collapsed near the lane and needs repair.","Road Damage","Kallyanpur, Dhaka",23.7800,90.3600],
["Sewage smell from manhole","A manhole near the houses is overflowing and causing a strong sewage smell.","Sewage","Mugda, Dhaka",23.7240,90.4350],
["Loose electric cable","A cable is hanging close to the ground beside the local market.","Electricity","Goran, Dhaka",23.7400,90.4350],
["Footpath damaged near hospital","The footpath surface is broken near the hospital gate and wheelchair access is difficult.","Public Property","Shahbagh, Dhaka",23.7380,90.3950],
["Drain water not flowing","Water is standing in the roadside drain and has not moved for two days.","Drainage","Tejgaon, Dhaka",23.7590,90.4000],
["Missed garbage pickup","Waste has piled up beside the community bin since the last scheduled collection.","Garbage","Badda, Dhaka",23.7800,90.4260],
["Water supply pipe damaged","A small pipe leak is wasting water near the residential entrance.","Water Supply","Niketon, Dhaka",23.7790,90.4100],
["Pothole near bus stop","A deep pothole has formed near the bus stop and buses are braking suddenly.","Road Damage","Sayedabad, Dhaka",23.7190,90.4300],
["Street light out near park","The light beside the park entrance is not working, leaving the footpath dark.","Street Light","Dhanmondi 8A, Dhaka",23.7460,90.3700],
["Sewage leak near houses","Wastewater is coming out of a broken sewage cover and flowing along the lane.","Sewage","Wari, Dhaka",23.7200,90.4120],
["Damaged public bench","A public bench near the park is broken and has a sharp loose part.","Public Property","Ramna, Dhaka",23.7370,90.4040],
["Electricity cable sparking","A cable near the roadside pole is sparking occasionally. Please inspect it.","Electricity","Khilkhet, Dhaka",23.8300,90.4250]
];
const duplicates = [
["Road pothole near Mirpur market","A large pothole is near the market entrance. Motorbikes are swerving around it.","Road Damage","Mirpur 10, Dhaka",23.8067,90.3686],
["Water supply stopped in Dhanmondi","Water has not been coming from the taps since this morning in our building.","Water Supply","Dhanmondi 27, Dhaka",23.7465,90.3760],
["Street light is not working","The street light beside the school gate stays off at night and the road is dark.","Street Light","Uttara Sector 7, Dhaka",23.8759,90.3795],
["Garbage left beside the road","Several bags of household waste have been left beside the road for two days.","Garbage","Mohammadpur, Dhaka",23.7662,90.3580],
["Drain is blocked after rain","Rainwater is not draining because the roadside drain is blocked with waste.","Drainage","Bashundhara R/A, Dhaka",23.8223,90.4255],
["Large pothole at Mirpur market entrance","The pothole beside Mirpur market is still there. Bikes are moving around it.","Road Damage","Mirpur 10, Dhaka",23.8067,90.3686],
["No water in Dhanmondi building","There has been no tap water since this morning at the same building.","Water Supply","Dhanmondi 27, Dhaka",23.7465,90.3760],
["School gate street light is off","The street light beside the school gate is still not working at night.","Street Light","Uttara Sector 7, Dhaka",23.8759,90.3795],
["Waste bags beside Mohammadpur road","Household garbage is still piled beside the road near the market.","Garbage","Mohammadpur, Dhaka",23.7662,90.3580],
["Blocked roadside drain in Bashundhara","The drain is blocked and rainwater is not flowing away from the road.","Drainage","Bashundhara R/A, Dhaka",23.8223,90.4255]
];
const vague = [
["Please fix this","Please fix this issue.","Other","Mirpur, Dhaka",23.8060,90.3680],
["Problem here","There is a problem here. Do something.","Other","Dhanmondi, Dhaka",23.7460,90.3760],
["Bad issue","This is bad and needs fixing now.","Other","Uttara, Dhaka",23.8760,90.3800],
["Help needed","Help needed urgently.","Other","Mohammadpur, Dhaka",23.7660,90.3580],
["Fix it please","Please solve it. It is not good.","Other","Bashundhara, Dhaka",23.8220,90.4250],
["Something wrong","Something is wrong in this place.","Other","Farmgate, Dhaka",23.7580,90.3890],
["Very bad","Very bad situation. Fix it.","Other","Jatrabari, Dhaka",23.7100,90.4360],
["Urgent problem","This problem is happening again and again.","Other","Gulshan, Dhaka",23.7940,90.4150],
["Please check","Please check this location.","Other","Rampura, Dhaka",23.7640,90.4200],
["Need action","Need action as soon as possible.","Other","Motijheel, Dhaka",23.7330,90.4170]
];

async function main() {
  if (process.env.CONFIRM_LIVE_SEED !== "YES") throw new Error("Set CONFIRM_LIVE_SEED=YES only after checking that .env points to the intended LIVE Aiven database.");
  if (!process.env.GROQ_API_KEY) throw new Error("GROQ_API_KEY is missing. No data was inserted.");
  await stats.ensureReportStatisticsSchema(db);
  const connection = await db.getConnection();
  const password = crypto.randomBytes(12).toString("base64url");
  const hash = await bcrypt.hash(password, 12);
  const reportIds = [];
  try {
    await connection.beginTransaction();
    const emails = citizens.map(c => c.email);
    const [existing] = await connection.query("SELECT user_id,email FROM users WHERE email IN (" + emails.map(() => "?").join(",") + ")", emails);
    if (existing.length) throw new Error("One or more test accounts already exist. Nothing inserted; refusing to duplicate the seed.");
    await stats.initializeReportStatistics(connection);
    const userIds = [];
    for (const citizen of citizens) {
      const [created] = await connection.query(
        "INSERT INTO users (full_name,username,email,password_hash,auth_provider,role,account_status,email_verified) VALUES (?,?,?,?,'email','citizen','active',1)",
        [citizen.name,citizen.username,citizen.email,hash]
      );
      userIds.push(created.insertId);
    }
    const all = normal.concat(duplicates, vague);
    for (let i = 0; i < all.length; i++) {
      const row = all[i];
      const userId = userIds[i % 5];
      const [created] = await connection.query(
        "INSERT INTO reports (user_id,title,description,category,location,latitude,longitude,status) VALUES (?,?,?,?,?,?,?,'pending')",
        [userId,row[0],row[1],row[2],row[3],row[4],row[5]]
      );
      const id = created.insertId;
      reportIds.push(id);
      await connection.query(
        "INSERT INTO report_status_history (report_id,old_status,new_status,actor_user_id,actor_role,action_label,remarks) VALUES (?,NULL,'pending',?,'citizen','Complaint submitted','Synthetic test report submitted by a Civic Fix test citizen.')",
        [id,userId]
      );
      await connection.query(
        "INSERT INTO report_submission_idempotency (user_id,request_key,report_id) VALUES (?,?,?)",
        [userId,"cf-test-seed-" + String(i + 1).padStart(2,"0"),id]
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

  console.log("Created 5 active test citizens and 50 reports.");
  console.log("Login emails: " + citizens.map(c => c.email).join(", "));
  console.log("Shared password (save it now): " + password);
  console.log("Running the existing AI analysis service for each report...");
  let passed = 0;
  const failed = [];
  for (const id of reportIds) {
    try {
      await analyzeReport(id, null);
      passed++;
      console.log("AI analysis complete for report " + id + " (" + passed + "/50).");
    } catch (error) {
      failed.push(id);
      console.error("AI analysis failed for report " + id + ": " + error.message);
    }
  }
  console.log("Finished. AI completed: " + passed + "/50; failed: " + failed.length + ".");
  if (failed.length) {
    console.error("Failed report IDs: " + failed.join(", "));
    process.exitCode = 2;
  }
}
main()
  .catch(error => {
    console.error("Seed failed: " + (error.sqlMessage || error.message || error.code || String(error)));
    process.exitCode = 1;
  })
  .finally(async () => {
    await db.end().catch(() => {});
  });
