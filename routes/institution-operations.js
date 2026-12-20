"use strict";

const express = require("express");
const db = require("../config/db");
const router = express.Router();

async function institution(req) {
  const [[row]] = await db.query(
    `SELECT i.institution_id, i.institution_name, u.user_id
     FROM institution_user_accounts m
     JOIN institutions i ON i.institution_id=m.institution_id
     JOIN users u ON u.user_id=m.user_id
     WHERE m.user_id=? AND u.account_status='active' LIMIT 1`,
    [req.session.user.user_id]
  );
  return row || null;
}
function id(value) { const n=Number(value); return Number.isSafeInteger(n)&&n>0?n:null; }
function fail(res,error,label) {
  console.error(label,error.message);
  return res.status(500).json({success:false,message:"The operation could not be completed."});
}
router.use((req,res,next)=>{
  if (!req.session?.user) return res.status(401).json({success:false,message:"Sign-in required."});
  if (req.path.startsWith("/citizen/") && req.session.user.role === "citizen") return next();
  if (req.session.user.role !== "institution") return res.status(403).json({success:false,message:"Institution access required."});
  next();
});

router.get("/officers", async(req,res)=>{
  try { const a=await institution(req); if(!a)return res.status(403).json({success:false});
    const [officers]=await db.query(
      `SELECT o.*, COUNT(ro.report_id) AS active_assignments
       FROM institution_field_officers o
       LEFT JOIN institution_report_officers ro ON ro.officer_id=o.officer_id
       LEFT JOIN reports r ON r.report_id=ro.report_id AND r.status NOT IN ('resolved','closed','rejected')
       WHERE o.institution_id=? GROUP BY o.officer_id ORDER BY o.is_active DESC,o.full_name`,[a.institution_id]);
    res.json({success:true,officers});
  } catch(e){fail(res,e,"Officer list");}
});
router.post("/officers",async(req,res)=>{
  const name=String(req.body?.full_name||"").trim();
  if(!name||name.length>150)return res.status(400).json({success:false,message:"Officer name is required (150 characters maximum)."});
  try{const a=await institution(req);if(!a)return res.status(403).json({success:false});
    const [result]=await db.query(
      `INSERT INTO institution_field_officers(institution_id,full_name,phone,email,designation,service_area,created_by_user_id)
       VALUES(?,?,?,?,?,?,?)`,
      [a.institution_id,name,String(req.body.phone||"").trim().slice(0,40)||null,String(req.body.email||"").trim().slice(0,190)||null,String(req.body.designation||"").trim().slice(0,100)||null,String(req.body.service_area||"").trim().slice(0,190)||null,req.session.user.user_id]);
    res.status(201).json({success:true,officerId:result.insertId});
  }catch(e){fail(res,e,"Officer create");}
});
router.patch("/officers/:officerId",async(req,res)=>{
  const officerId=id(req.params.officerId);if(!officerId)return res.status(400).json({success:false,message:"Invalid officer."});
  try{const a=await institution(req);if(!a)return res.status(403).json({success:false});
    const [result]=await db.query(
      `UPDATE institution_field_officers SET full_name=?,phone=?,email=?,designation=?,service_area=?,is_active=?
       WHERE officer_id=? AND institution_id=?`,
      [String(req.body.full_name||"").trim().slice(0,150),String(req.body.phone||"").trim().slice(0,40)||null,String(req.body.email||"").trim().slice(0,190)||null,String(req.body.designation||"").trim().slice(0,100)||null,String(req.body.service_area||"").trim().slice(0,190)||null,req.body.is_active===false?0:1,officerId,a.institution_id]);
    res.json({success:!!result.affectedRows});
  }catch(e){fail(res,e,"Officer update");}
});
router.put("/reports/:reportId/officer",async(req,res)=>{
  const reportId=id(req.params.reportId),officerId=id(req.body?.officer_id);
  if(!reportId||!officerId)return res.status(400).json({success:false,message:"Choose a valid report and officer."});
  try{const a=await institution(req);if(!a)return res.status(403).json({success:false});
    const [[assigned]]=await db.query("SELECT report_id FROM admin_report_assignments WHERE report_id=? AND institution_id=?",[reportId,a.institution_id]);
    const [[officer]]=await db.query("SELECT officer_id FROM institution_field_officers WHERE officer_id=? AND institution_id=? AND is_active=1",[officerId,a.institution_id]);
    if(!assigned||!officer)return res.status(404).json({success:false,message:"Report or active officer not found for this institution."});
    await db.query(`INSERT INTO institution_report_officers(report_id,institution_id,officer_id,assigned_by_user_id)
      VALUES(?,?,?,?) ON DUPLICATE KEY UPDATE institution_id=VALUES(institution_id),officer_id=VALUES(officer_id),assigned_by_user_id=VALUES(assigned_by_user_id),assigned_at=CURRENT_TIMESTAMP`,
      [reportId,a.institution_id,officerId,req.session.user.user_id]);
    res.json({success:true});
  }catch(e){fail(res,e,"Officer assignment");}
});
router.get("/inspections",async(req,res)=>{
  try{const a=await institution(req);if(!a)return res.status(403).json({success:false});
    const [inspections]=await db.query(
      `SELECT x.*,r.title AS report_title,CONCAT('CF-',r.report_id) AS tracking_code,o.full_name AS officer_name
       FROM institution_field_inspections x JOIN reports r ON r.report_id=x.report_id
       LEFT JOIN institution_field_officers o ON o.officer_id=x.officer_id
       WHERE x.institution_id=? ORDER BY x.inspected_at DESC LIMIT 250`,[a.institution_id]);
    res.json({success:true,inspections});
  }catch(e){fail(res,e,"Inspection list");}
});
router.post("/reports/:reportId/inspections",async(req,res)=>{
  const reportId=id(req.params.reportId),officerId=req.body?.officer_id?id(req.body.officer_id):null;
  const notes=String(req.body?.notes||"").trim(),status=String(req.body?.inspection_status||"completed");
  const evidence=String(req.body?.evidence_url||"").trim();
  if(!reportId||notes.length<3||notes.length>5000||!["scheduled","completed","blocked","follow_up"].includes(status))
    return res.status(400).json({success:false,message:"Provide inspection notes and a valid inspection status."});
  if(evidence&&!/^https:\/\//i.test(evidence))return res.status(400).json({success:false,message:"Evidence must be an HTTPS URL."});
  try{const a=await institution(req);if(!a)return res.status(403).json({success:false});
    const [[assigned]]=await db.query("SELECT report_id FROM admin_report_assignments WHERE report_id=? AND institution_id=?",[reportId,a.institution_id]);
    if(!assigned)return res.status(404).json({success:false,message:"Report is not assigned to this institution."});
    if(officerId){const [[o]]=await db.query("SELECT officer_id FROM institution_field_officers WHERE officer_id=? AND institution_id=?",[officerId,a.institution_id]);if(!o)return res.status(400).json({success:false,message:"Invalid officer."});}
    await db.query(`INSERT INTO institution_field_inspections(report_id,institution_id,officer_id,inspected_by_user_id,inspection_status,notes,evidence_url,inspected_at)
      VALUES(?,?,?,?,?,?,?,COALESCE(?,CURRENT_TIMESTAMP))`,
      [reportId,a.institution_id,officerId,req.session.user.user_id,status,notes,evidence||null,req.body.inspected_at||null]);
    res.status(201).json({success:true});
  }catch(e){fail(res,e,"Inspection create");}
});
router.get("/sla",async(req,res)=>{
  try{const a=await institution(req);if(!a)return res.status(403).json({success:false});
    const [policies]=await db.query("SELECT priority,target_days,warning_days,escalation_days,updated_at FROM institution_sla_policies WHERE institution_id=? ORDER BY priority",[a.institution_id]);
    res.json({success:true,policies});
  }catch(e){fail(res,e,"SLA list");}
});
router.put("/sla",async(req,res)=>{
  const policies=Array.isArray(req.body?.policies)?req.body.policies:[];
  if(!policies.length||policies.length>10||policies.some(p=>!["low","medium","high","urgent","critical"].includes(String(p.priority).toLowerCase())||!Number.isInteger(Number(p.target_days))||Number(p.target_days)<1||Number(p.target_days)>365||!Number.isInteger(Number(p.warning_days))||Number(p.warning_days)<0||Number(p.warning_days)>365||!Number.isInteger(Number(p.escalation_days))||Number(p.escalation_days)<0||Number(p.escalation_days)>365))
    return res.status(400).json({success:false,message:"Provide valid SLA values for each priority."});
  try{const a=await institution(req);if(!a)return res.status(403).json({success:false});
    const c=await db.getConnection();try{await c.beginTransaction();for(const p of policies)await c.query(
      `INSERT INTO institution_sla_policies(institution_id,priority,target_days,warning_days,escalation_days,updated_by_user_id)
       VALUES(?,?,?,?,?,?) ON DUPLICATE KEY UPDATE target_days=VALUES(target_days),warning_days=VALUES(warning_days),escalation_days=VALUES(escalation_days),updated_by_user_id=VALUES(updated_by_user_id)`,
      [a.institution_id,String(p.priority).toLowerCase(),Number(p.target_days),Number(p.warning_days),Number(p.escalation_days),req.session.user.user_id]);await c.commit();}catch(e){await c.rollback();throw e;}finally{c.release();}
    res.json({success:true});
  }catch(e){fail(res,e,"SLA save");}
});
router.get("/analytics",async(req,res)=>{
  try{const a=await institution(req);if(!a)return res.status(403).json({success:false});
    const [[summary]]=await db.query(
      `SELECT COUNT(*) total,
       SUM(r.status IN ('resolved','closed')) resolved,
       SUM(r.status NOT IN ('resolved','closed','rejected')) open_count,
       SUM(s.end_date<CURRENT_DATE AND r.status NOT IN ('resolved','closed','rejected')) overdue
       FROM reports r JOIN admin_report_assignments x ON x.report_id=r.report_id
       LEFT JOIN institution_report_schedules s ON s.report_id=r.report_id AND s.institution_id=x.institution_id
       WHERE x.institution_id=?`,[a.institution_id]);
    const [categories]=await db.query(`SELECT r.category,COUNT(*) total FROM reports r JOIN admin_report_assignments x ON x.report_id=r.report_id WHERE x.institution_id=? GROUP BY r.category ORDER BY total DESC LIMIT 10`,[a.institution_id]);
    const [monthly]=await db.query(`SELECT DATE_FORMAT(r.created_at,'%Y-%m') month,COUNT(*) total FROM reports r JOIN admin_report_assignments x ON x.report_id=r.report_id WHERE x.institution_id=? AND r.created_at>=DATE_SUB(CURRENT_DATE,INTERVAL 12 MONTH) GROUP BY DATE_FORMAT(r.created_at,'%Y-%m') ORDER BY month`,[a.institution_id]);
    const [areas]=await db.query(`SELECT r.location area,COUNT(*) total FROM reports r JOIN admin_report_assignments x ON x.report_id=r.report_id WHERE x.institution_id=? AND r.location IS NOT NULL AND r.location<>'' GROUP BY r.location ORDER BY total DESC LIMIT 10`,[a.institution_id]);
    res.json({success:true,summary,categories,monthly,areas});
  }catch(e){fail(res,e,"Institution analytics");}
});
router.get("/escalations",async(req,res)=>{
  try{const a=await institution(req);if(!a)return res.status(403).json({success:false});
    const [rows]=await db.query(
      `SELECT r.report_id,r.title,r.status,r.created_at,x.priority,s.end_date,
       COALESCE(p.escalation_days,0) escalation_days,
       DATEDIFF(CURRENT_DATE,COALESCE(s.end_date,DATE_ADD(r.created_at,INTERVAL COALESCE(p.target_days,7) DAY))) days_late
       FROM reports r JOIN admin_report_assignments x ON x.report_id=r.report_id
       LEFT JOIN institution_report_schedules s ON s.report_id=r.report_id AND s.institution_id=x.institution_id
       LEFT JOIN institution_sla_policies p ON p.institution_id=x.institution_id AND LOWER(p.priority)=LOWER(r.priority)
       WHERE x.institution_id=? AND r.status NOT IN ('resolved','closed','rejected')
       AND CURRENT_DATE>COALESCE(s.end_date,DATE_ADD(r.created_at,INTERVAL COALESCE(p.target_days,7) DAY))
       ORDER BY days_late DESC LIMIT 100`,[a.institution_id]);
    for(const r of rows){const level=r.days_late>=Math.max(1,Number(r.escalation_days||3))?2:1;await db.query(
      "INSERT IGNORE INTO institution_report_escalations(report_id,institution_id,escalation_level,reason) VALUES(?,?,?,?)",
      [r.report_id,a.institution_id,level,`SLA target exceeded by ${r.days_late} day(s).`]);}
    const [history]=await db.query(`SELECT e.*,r.title FROM institution_report_escalations e JOIN reports r ON r.report_id=e.report_id WHERE e.institution_id=? ORDER BY e.created_at DESC LIMIT 100`,[a.institution_id]);
    res.json({success:true,overdue:rows,history});
  }catch(e){fail(res,e,"SLA escalation list");}
});
router.get("/reports/:reportId/feedback",async(req,res)=>{
  const reportId=id(req.params.reportId);if(!reportId)return res.status(400).json({success:false});
  try{const a=await institution(req);if(!a)return res.status(403).json({success:false});
    const [[assigned]]=await db.query("SELECT report_id FROM admin_report_assignments WHERE report_id=? AND institution_id=?",[reportId,a.institution_id]);
    if(!assigned)return res.status(404).json({success:false});
    const [feedback]=await db.query("SELECT decision,message,created_at FROM citizen_resolution_feedback WHERE report_id=? ORDER BY created_at DESC",[reportId]);
    res.json({success:true,feedback});
  }catch(e){fail(res,e,"Resolution feedback");}
});
router.post("/citizen/reports/:reportId/resolution-feedback",async(req,res)=>{
  if(req.session.user.role!=="citizen")return res.status(403).json({success:false,message:"Citizen account required."});
  const reportId=id(req.params.reportId),decision=String(req.body?.decision||"");
  const message=String(req.body?.message||"").trim();
  if(!reportId||!["confirmed","disputed"].includes(decision)||message.length>2000||(decision==="disputed"&&message.length<5))
    return res.status(400).json({success:false,message:"Choose confirmation or provide a short explanation of the issue."});
  const userId=req.session.user.user_id;
  const c=await db.getConnection();
  try{await c.beginTransaction();
    const [[report]]=await c.query(
      `SELECT r.report_id,r.user_id,r.status,x.institution_id,i.institution_name
       FROM reports r JOIN admin_report_assignments x ON x.report_id=r.report_id JOIN institutions i ON i.institution_id=x.institution_id
       WHERE r.report_id=? AND r.user_id=? FOR UPDATE`,[reportId,userId]);
    if(!report){await c.rollback();return res.status(404).json({success:false,message:"Report not found for this citizen."});}
    if(!["resolved","closed"].includes(String(report.status).toLowerCase())){await c.rollback();return res.status(409).json({success:false,message:"This report is not awaiting resolution feedback."});}
    await c.query("INSERT INTO citizen_resolution_feedback(report_id,citizen_user_id,institution_id,decision,message) VALUES(?,?,?,?,?)",[reportId,userId,report.institution_id,decision,message||null]);
    if(decision==="disputed")await c.query("UPDATE reports SET status='in_progress',updated_at=CURRENT_TIMESTAMP WHERE report_id=?",[reportId]);
    const title=decision==="confirmed"?"Citizen confirmed resolution":"Citizen disputed resolution";
    const body=decision==="confirmed"?`The citizen confirmed report CF-${reportId} was resolved.`:`The citizen requested a review of report CF-${reportId}: ${message}`;
    await c.query("INSERT INTO admin_announcements(title,message,audience,recipient_user_id,report_id,created_by_user_id) VALUES(?,?,'admin',NULL,?,?)",[title,body,reportId,userId]);
    await c.commit();res.status(201).json({success:true,reopened:decision==="disputed"});
  }catch(e){await c.rollback().catch(()=>{});fail(res,e,"Citizen resolution feedback");}finally{c.release();}
});
module.exports=router;
