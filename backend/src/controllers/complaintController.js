// import dotenv from "dotenv";
// dotenv.config();

// import { taskQueue } from "../queues/queue.js";
// import Complaint from "../models/Complaint.js";
// import User from "../models/User.js";

// import { sendNotification, sendEmail } from "../firebase/SendNotification.js";
// // Correct Redis client import
// import redisClient from "../Configs/redisClient.js";

// export const rateStaff = async (req, res) => {
//   try {
//     const { staffId, ratingValue, raterId } = req.body;

//     const user = await User.findById(staffId);
//     if (!user) return res.status(404).json({ message: "Staff not found" });

//     user.ratings.push({
//       rater: raterId,
//       rating: ratingValue,
//       date: new Date(),
//     });

//     await user.save();

//     await safeRedisDel(`staff_ratings_${user.tenantId}`);

//     console.log("♻️ Redis cache cleared → staff ratings");

//     return res.json({ message: "Rating saved", ratings: user.ratings });
//   } catch (err) {
//     console.error("Rate staff error:", err);
//     return res.status(500).json({ message: "Server error" });
//   }
// };


// export const submitComplaint = async (req, res) => {
//   try {
//     if (!req.user?.id) {
//       return res.status(401).json({ success: false, message: "Not authenticated" });
//     }

//     if (req.user.role !== "citizen") {
//       return res
//         .status(403)
//         .json({ success: false, message: "Only citizens can submit complaints" });
//     }

//     const { title, description, category, priority, latitude, longitude, address } = req.body;

//     if (!title?.trim() || !description?.trim()) {
//       return res.status(400).json({
//         success: false,
//         message: "Title and description are required",
//       });
//     }

//     const photo_url = req.file?.path || "";

//     const complaint = await Complaint.create({
//       tenantId: req.user.tenantId,
//       submitted_by: req.user.id,
//       title: title.trim(),
//       description: description.trim(),
//       category: category || "Other",
//       priority: priority || "Low",
//       photo_url,
//       location: {
//         latitude: latitude ? Number(latitude) : undefined,
//         longitude: longitude ? Number(longitude) : undefined,
//         address: address?.trim() || "",
//       },
//     });

//     // Clear Redis cache (admin + citizen complaint list)
//     await safeRedisDel(`complaints:${req.user.tenantId}:citizen:${req.user.id}`);
//     await safeRedisDel(`complaints:${req.user.tenantId}:admin`);
//     await safeRedisDel(`admin_stats_${req.user.tenantId}`);

//     console.log("Redis cache cleared → complaint created");

//     res.status(201).json({
//       success: true,
//       message: "Complaint submitted successfully",
//       complaint,
//     });
//   } catch (error) {
//     console.error("Submit complaint error:", error);
//     res.status(500).json({ success: false, message: "Server Error" });
//   }
// };

// export const getComplaints = async (req, res) => {
//   try {
//     if (!req.user?.id) {
//       return res.status(401).json({
//         success: false,
//         message: "User not authenticated",
//       });
//     }

//     const tenantId = req.user.tenantId;
//     const filter = { tenantId };

//     // Role-based filtering
//     if (req.user.role === "citizen") filter.submitted_by = req.user.id;
//     if (req.user.role === "staff") filter.assigned_to = req.user.id;

//     // Redis cache key
//     const cacheKey = `complaints:${tenantId}:${req.user.role}:${req.user.id || "admin"}`;

//     // first to Redis cache
//     const cached = await redisClient.get(cacheKey);
//     if (cached) {
//       console.log("Complaints served from Redis Cache");
//       return res.status(200).json(JSON.parse(cached));
//     }

//     // Fetch from Mongo
//     const complaints = await Complaint.find(filter)
//       .populate("submitted_by", "username email")
//       .populate("assigned_to", "username email ratings")
//       .sort({ createdAt: -1 });

//     // Save in Redis
//     await redisClient.setEx(cacheKey, 30, JSON.stringify(complaints));

//     console.log("Complaints cached for 30s");

//     return res.status(200).json(complaints);
//   } catch (error) {
//     console.error("Get complaints error:", error);
//     res.status(500).json({
//       success: false,
//       message: "Error fetching complaints",
//     });
//   }
// };


// export const assignComplaint = async (req, res) => {
//   try {
//     const { complaintId, staffId } = req.body;

//     if (req.user.role !== "admin") {
//       return res.status(403).json({ success: false, message: "Access denied" });
//     }

//     // Validate staff
//     const staff = await User.findOne({
//       _id: staffId,
//       role: "staff",
//       tenantId: req.user.tenantId,
//     });

//     if (!staff) {
//       return res.status(400).json({ success: false, message: "Invalid staff for this tenant" });
//     }

//     const complaint = await Complaint.findOneAndUpdate(
//       { _id: complaintId, tenantId: req.user.tenantId },
//       {
//         assigned_to: staffId,
//         status: "ASSIGNED",
//         updatedAt: Date.now(),
//       },
//       { new: true }
//     )
//       .populate("assigned_to", "username email fcmToken")
//       .populate("submitted_by", "username email");

//     if (!complaint) {
//       return res.status(404).json({ success: false, message: "Complaint not found" });
//     }

//     // NOTIFICATION SYSTEM (Firebase + Email)
//     if (complaint.assigned_to?.fcmToken) {
//       await sendNotification(
//         complaint.assigned_to.fcmToken,
//         `New Complaint Assigned`,
//         `Complaint titled "${complaint.title}" has been assigned to you.`
//       );
//     }

//     if (complaint.assigned_to.email) {
//       await sendEmail(
//         complaint.assigned_to.email,
//         "New Complaint Assigned",
//         `A new complaint titled "${complaint.title}" has been assigned to you.`,
//         `<h2>New Complaint Assigned</h2><p>Please check your dashboard.</p>`
//       );
//     }

//     // Invalidate Redis Cache
//     await safeRedisDel(`complaints:${req.user.tenantId}:admin`);
//     await safeRedisDel(`complaints:${req.user.tenantId}:staff:${staffId}`);
//     await safeRedisDel(`admin_stats_${req.user.tenantId}`);

//     console.log("Cache cleared → complaint assigned");

//     // Background job queue
//     await taskQueue.add("sendNotification", {
//       userId: staffId,
//       message: "A new complaint has been assigned to you!",
//     });

//     res.status(200).json({
//       success: true,
//       message: "Complaint assigned successfully",
//       complaint,
//     });
//   } catch (error) {
//     console.error("Assign complaint error:", error);
//     res.status(500).json({ success: false, message: "Error assigning complaint" });
//   }
// };


// export const updateComplaintStatus = async (req, res) => {
//   try {
//     const { complaintId, status, remarks } = req.body;

//     const validStatuses = ["OPEN", "ASSIGNED", "IN_PROGRESS", "RESOLVED", "CLOSED"];
//     if (!validStatuses.includes(status)) {
//       return res.status(400).json({ success: false, message: "Invalid status value" });
//     }

//     const complaint = await Complaint.findOne({
//       _id: complaintId,
//       tenantId: req.user.tenantId,
//     });

//     if (!complaint) {
//       return res.status(404).json({ success: false, message: "Complaint not found" });
//     }

//     if (req.user.role === "staff" && String(complaint.assigned_to) !== req.user.id) {
//       return res.status(403).json({ success: false, message: "Not your complaint" });
//     }

//     complaint.status = status;
//     complaint.remarks = remarks ?? complaint.remarks;
//     complaint.updatedAt = Date.now();

//     await complaint.save();

//     // Cache invalidation
//     await safeRedisDel(`complaints:${req.user.tenantId}:admin`);
//     await safeRedisDel(`complaints:${req.user.tenantId}:staff:${complaint.assigned_to}`);
//     await safeRedisDel(`admin_stats_${req.user.tenantId}`);

//     console.log("Redis cache cleared");

//     res.status(200).json({
//       success: true,
//       message: "Status updated successfully",
//       complaint,
//     });
//   } catch (error) {
//     console.error("Update complaint error:", error);
//     res.status(500).json({ success: false, message: "Error updating status" });
//   }
// };


import dotenv from "dotenv";
dotenv.config();
import { computeSlaRisk, getCategoryAvgResolutionMs } from "../utils/slaRisk.js";

import { taskQueue } from "../queues/queue.js";
import Complaint from "../models/Complaint.js";
import User from "../models/User.js";
import axios from "axios";
import redisClient from "../Configs/redisClient.js";

// -------------------------------------------------
export const rateStaff = async (req, res) => {
  try {
    const { staffId, ratingValue, raterId } = req.body;

    const user = await User.findById(staffId);
    if (!user) return res.status(404).json({ message: "Staff not found" });

    user.ratings.push({
      rater: raterId,
      rating: ratingValue,
      date: new Date(),
    });

    await user.save();

    await safeRedisDel(`staff_ratings_${user.tenantId}`);
    console.log("♻️ Redis cache cleared → staff ratings");

    return res.json({ message: "Rating saved", ratings: user.ratings });
  } catch (err) {
    console.error("Rate staff error:", err);
    return res.status(500).json({ message: "Server error" });
  }
};

// -------------------------------------------------


export const submitComplaint = async (req, res) => {
  try {
    if (!req.user?.id) {
      return res.status(401).json({ success: false, message: "Not authenticated" });
    }

    if (req.user.role !== "citizen") {
      return res.status(403).json({
        success: false,
        message: "Only citizens can submit complaints",
      });
    }

    const { title, description, latitude, longitude, address } = req.body;

    if (!title?.trim() || !description?.trim()) {
      return res.status(400).json({
        success: false,
        message: "Title and description are required",
      });
    }

    // 🔥 CALL AI SERVICE
    let category = "Other";
    let priority = "Low";

    try {
      const aiRes = await axios.post(
        `${process.env.AI_CATEGORY_URL || "http://localhost:7001"}/submit`,
        { title, description },
        { timeout: 10000 }
      );

      if (aiRes?.data?.category) category = aiRes.data.category;
      if (aiRes?.data?.priority) priority = aiRes.data.priority;

      console.log("AI RESULT:", aiRes.data);
    } catch (aiErr) {
      console.warn("AI service failed, using defaults");
    }

    const photo_url = req.file?.path || "";
        // Gemini Vision analysis of the photo (best-effort — never blocks submission)
    let image_analysis = { analyzed: false, verified: null, severity: null, tags: [], summary: "" };
    if (photo_url) {
      try {
        const visRes = await axios.post(
          `${process.env.AI_CATEGORY_URL || "http://localhost:7001"}/analyze-image`,
          { photo_url, title, description },
          { timeout: 20000 }
        );
        if (visRes?.data) image_analysis = visRes.data;
        console.log("IMAGE ANALYSIS:", visRes.data);
      } catch (visErr) {
        console.warn("Image analysis failed:", visErr.message);
      }
    }

    const complaint = await Complaint.create({
      tenantId: req.user.tenantId,
      submitted_by: req.user.id,
      title: title.trim(),
      description: description.trim(),
      category,
      priority,
      photo_url,
      image_analysis,
      location: {
        latitude: latitude ? Number(latitude) : undefined,
        longitude: longitude ? Number(longitude) : undefined,
        address: address?.trim() || "",
      },
    });

    // Clear Redis cache
    await safeRedisDel(`complaints:${req.user.tenantId}:citizen:${req.user.id}`);
    await safeRedisDel(`complaints:${req.user.tenantId}:admin`);
    await safeRedisDel(`admin_stats_${req.user.tenantId}`);

    res.status(201).json({
      success: true,
      message: "Complaint submitted successfully",
      complaint,
    });
  } catch (error) {
    console.error("Submit complaint error:", error);
    res.status(500).json({ success: false, message: "Server Error" });
  }
};


// -------------------------------------------------
export const getComplaints = async (req, res) => {
  try {
    if (!req.user?.id) {
      return res.status(401).json({
        success: false,
        message: "User not authenticated",
      });
    }

    const tenantId = req.user.tenantId;
    const filter = { tenantId };

    if (req.user.role === "citizen") filter.submitted_by = req.user.id;
    if (req.user.role === "staff") filter.assigned_to = req.user.id;

    // Hide complaints that have been merged into another (duplicates).
    // `null` matches both an explicit null and docs created before this field existed.
    filter.duplicate_of = null;

    const cacheKey = `complaints:${tenantId}:${req.user.role}:${req.user.id || "admin"}`;

    // Cache is best-effort: a Redis failure must never block fetching complaints.
    try {
      const cached = await redisClient.get(cacheKey);
      if (cached) {
        console.log("Complaints served from Redis Cache");
        return res.status(200).json(JSON.parse(cached));
      }
    } catch (e) {
      console.warn("Redis get skipped (serving from DB):", e.message);
    }

    const complaints = await Complaint.find(filter)
      .populate("submitted_by", "username email")
      .populate("assigned_to", "username email ratings")
      .sort({ createdAt: -1 });

    // SLA breach-risk scoring: rank the queue by likelihood of missing deadline
    const categoryAvgMs = await getCategoryAvgResolutionMs(Complaint, tenantId);
    const now = Date.now();
    const scored = complaints.map((c) => {
      const obj = c.toObject();
      obj.sla_risk = computeSlaRisk(obj, categoryAvgMs, now);
      return obj;
    });
    scored.sort((a, b) =>
      (b.sla_risk.score - a.sla_risk.score) ||
      (new Date(b.createdAt) - new Date(a.createdAt))
    );

    try {
      await redisClient.setEx(cacheKey, 30, JSON.stringify(scored));
    } catch (e) {
      console.warn("Redis setEx skipped:", e.message);
    }

    return res.status(200).json(scored);
  } catch (error) {
    console.error("Get complaints error:", error);
    res.status(500).json({
      success: false,
      message: "Error fetching complaints",
    });
  }
};

// -------------------------------------------------
export const assignComplaint = async (req, res) => {
  console.log("******************* hi");

  try {
    const { complaintId, staffId } = req.body;
    console.log("comID", complaintId);
    console.log("staffID", staffId);

    // Admin check
    if (req.user.role !== "admin") {
      return res.status(403).json({ success: false, message: "Access denied" });
    }

    // Validate staff
    const staff = await User.findOne({
      _id: staffId,
      role: "staff",
      tenantId: req.user.tenantId,
    });

    if (!staff) {
      return res.status(400).json({
        success: false,
        message: "Invalid staff for this tenant",
      });
    }

    // Assign complaint
    const complaint = await Complaint.findOneAndUpdate(
      { _id: complaintId, tenantId: req.user.tenantId },
      {
        assigned_to: staffId,
        status: "ASSIGNED",
        updatedAt: Date.now(),
      },
      { new: true }
    )
      .populate("assigned_to", "username email fcmToken")
      .populate("submitted_by", "username email");

    if (!complaint) {
      return res.status(404).json({
        success: false,
        message: "Complaint not found",
      });
    }

    console.log(complaint);

    const title = "New Complaint Assigned";
    const body = `Complaint "${complaint.title}" has been assigned to you.`;

    // Push notification
    // if (complaint.assigned_to?.fcmToken) {
    //   console.log(complaint.assigned_to.fcmToken, "fcm");
    //   await sendNotification(
    //     complaint.assigned_to.fcmToken,
    //     title,
    //     body
    //   );
    // }

    // Email notification
    // if (complaint.assigned_to?.email) {
    //   await sendEmail(
    //     complaint.assigned_to.email,
    //     title,
    //     body
    //   );
    // }

    // -------- Queue notification --------
    console.log(
      "Queueing assignment notification",
      staffId,
      complaint.title,
      complaint._id
    );

    await taskQueue.add("complaintAssigned", {
      userId: staffId,
      complaintTitle: complaint.title,
      complaintId: complaint._id,
    });

    console.log("Job queued → complaintAssigned");

    // 🧹 Cache invalidation
    await safeRedisDel(`complaints:${req.user.tenantId}:admin`);
    await redisClient.del(
      `complaints:${req.user.tenantId}:staff:${staffId}`
    );
    await safeRedisDel(`admin_stats_${req.user.tenantId}`);

    return res.status(200).json({
      success: true,
      message: "Complaint assigned successfully",
      complaint,
    });

  } catch (error) {
    console.error("Assign complaint error:", error);
    return res.status(500).json({
      success: false,
      message: "Error assigning complaint",
    });
  }
};

// -------------------------------------------------
export const updateComplaintStatus = async (req, res) => {
  try {
    const { complaintId, status, remarks } = req.body;

    const validStatuses = ["OPEN", "ASSIGNED", "IN_PROGRESS", "RESOLVED", "CLOSED"];
    if (!validStatuses.includes(status)) {
      return res.status(400).json({ success: false, message: "Invalid status value" });
    }

    const complaint = await Complaint.findOne({
      _id: complaintId,
      tenantId: req.user.tenantId,
    });

    if (!complaint) {
      return res.status(404).json({ success: false, message: "Complaint not found" });
    }

    if (req.user.role === "staff" && String(complaint.assigned_to) !== req.user.id) {
      return res.status(403).json({ success: false, message: "Not your complaint" });
    }

    complaint.status = status;
    complaint.remarks = remarks ?? complaint.remarks;
    complaint.updatedAt = Date.now();

    await complaint.save();

    // CACHE INVALIDATION
    await safeRedisDel(`complaints:${req.user.tenantId}:admin`);
    await safeRedisDel(`complaints:${req.user.tenantId}:staff:${complaint.assigned_to}`);
    await safeRedisDel(`admin_stats_${req.user.tenantId}`);

    console.log("Redis cache cleared → complaint updated");

    res.status(200).json({
      success: true,
      message: "Status updated successfully",
      complaint,
    });
  } catch (error) {
    console.error("Update complaint error:", error);
    res.status(500).json({ success: false, message: "Error updating status" });
  }
  
};
export const assignBulkComplaints=async(req,res)=>{
  try {
    console.log("bulk assing")
    const{complaintIds,staffId}=req.body;
    if(!complaintIds?.length||!staffId){
      return res.status(400).json({msg:"Invalid Payload"});
    }
    console.log(complaintIds)
    const staff=await User.findOne({
      _id:staffId,
      role:"staff",
      tenantId:req.user.tenantId,
    })
    console.log(staff)
    if(!staff){
      return res.status(400).json({msg:"Invalid Staff"});

    }

    const result=await Complaint.updateMany(
      {
        _id:{$in:complaintIds},
        tenantId:req.user.tenantId,

      },
      {
        assigned_to:staffId,
        status:"ASSIGNED",
        updatedAt:Date.now(),
      }
    );
     return res.status(200).json({
      success: true,
      matched: result.matchedCount,
      updated: result.modifiedCount,
     });
     
  }
  catch(err){
    console.log(err);
    res.status(500).json({msg:"Bulk complaints failed"})
  }
};
export const deleteComplaint=async(req,res)=>{
  try{
    const complaint =await Complaint.findOne({
      _id:req.params.id,
      submitted_by:req.user.id,
      tenantId:req.user.tenantId,
      status:"OPEN",
    });
    if(!complaint){
      return res.status(400).json({
        msg:"Cannot delete this complaint",
      })
    }
    await complaint.deleteOne();
    res.json({success:true,msg:"Complaint deleted"});
  } catch(err){
    console.log(err);
    res.status(500).json({msg:"Delete failed"})
  }
}
export const updateComplaint = async (req, res) => {
  try {
    const complaintId = req.params.id;
    const { title, description, category, priority } = req.body;

    const complaint = await Complaint.findOne({
      _id: complaintId,
      submitted_by: req.user.id,
      tenantId: req.user.tenantId,
    });

    if (!complaint) {
      return res.status(404).json({ msg: "Complaint not found" });
    }

    if (complaint.status !== "OPEN") {
      return res.status(400).json({
        msg: "Cannot edit complaint after assignment",
      });
    }

    complaint.title = title ?? complaint.title;
    complaint.description = description ?? complaint.description;
    complaint.category = category ?? complaint.category;
    complaint.priority = priority ?? complaint.priority;

    if (req.file?.path) {
      complaint.photo_url = req.file.path;
    }

    complaint.updatedAt = Date.now();
    await complaint.save();

    res.json({
      success: true,
      msg: "Complaint updated",
      complaint,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ msg: "Update failed" });
  }
};
export const staffBulkUpdateComplaints = async(req,res)=>{
  try{
    if(req.user.role!="staff"){
      return res.status(403).json({msg:"only Staff allowed"});

    }
    const {complaintIds,status,remarks}=req.body;
    if(!complaintIds?.length||!status){
      return res.status(403).json({msg:"Invalid Payload"});
    }
    const allowedStatuses=["IN_PROGRESS","RESOLVED","CLOSED"];
    if(!allowedStatuses.includes(status)){
      return res.status(400).json({msg:"Invalid status"});
    }
    const result=await Complaint.updateMany({
      _id:{$in:complaintIds},
      assigned_to:req.user.id,
      tenantId:req.user.tenantId,

    },
    {
      $set:{
        status,
        remarks,
        updatedAt:Date.now(),
      },
    }
  

  );
  res.json({
    succes:true,
    updated:result.modifiedCount,

  });
  }catch(err){
    console.error(err);
    res.status(500).json({msg:"Bulk Update failed"});

  }
}
  


// =====================================================================
// DUPLICATE / SIMILAR COMPLAINT DETECTION
// =====================================================================

// Haversine distance between two lat/lng points, in meters.
function distanceMeters(lat1, lon1, lat2, lon2) {
  if ([lat1, lon1, lat2, lon2].some((v) => v === null || v === undefined || isNaN(v))) {
    return Infinity;
  }
  const R = 6371000; // earth radius (m)
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

// Best-effort Redis delete that never throws (so a Redis outage can't 500 a request).
async function safeRedisDel(key) {
  try {
    await redisClient.del(key);
  } catch (e) {
    console.warn("Redis del skipped:", e.message);
  }
}

/**
 * POST /api/complaints/check-duplicates
 * Body: { title, description, latitude?, longitude?, radiusMeters?, excludeId? }
 * Returns complaints in the same tenant that are semantically similar (and,
 * when a location is given, geographically nearby). Used BEFORE submitting.
 */
export const checkDuplicates = async (req, res) => {
  try {
    if (!req.user?.id) {
      return res.status(401).json({ success: false, message: "Not authenticated" });
    }

    const { title, description, latitude, longitude, radiusMeters = 500, excludeId } = req.body;

    if (!title?.trim() || !description?.trim()) {
      return res.status(200).json({ count: 0, matches: [] });
    }

    let matches = [];
    try {
      const ragRes = await axios.post(
        `${process.env.RAGBOT_URL || "http://localhost:8000"}/similar`,
        {
          title: title.trim(),
          description: description.trim(),
          tenant_id: String(req.user.tenantId),
          exclude_id: excludeId || null,
          top_k: 5,
          score_threshold: 0.5,
        },
        { timeout: 10000 }
      );
      matches = ragRes.data?.matches || [];
    } catch (err) {
      // Similarity service down should never block complaint submission.
      console.warn("Duplicate check: ragbot unavailable:", err.message);
      return res
        .status(200)
        .json({ count: 0, matches: [], note: "similarity service unavailable" });
    }

    // Optional geo filter: keep only matches within radiusMeters of the new complaint.
    const lat = latitude != null ? Number(latitude) : null;
    const lng = longitude != null ? Number(longitude) : null;
    if (lat != null && lng != null && !isNaN(lat) && !isNaN(lng)) {
      matches = matches
        .map((m) => {
          const mlat = m.location?.latitude;
          const mlng = m.location?.longitude;
          const dist =
            mlat != null && mlng != null
              ? distanceMeters(lat, lng, Number(mlat), Number(mlng))
              : null;
          return { ...m, distance_m: dist != null ? Math.round(dist) : null };
        })
        .filter((m) => m.distance_m == null || m.distance_m <= Number(radiusMeters));
    }

    return res.status(200).json({ count: matches.length, matches });
  } catch (error) {
    console.error("checkDuplicates error:", error);
    res.status(500).json({ success: false, message: "Error checking duplicates" });
  }
};

/**
 * PATCH /api/complaints/:id/merge
 * Body: { primaryId }
 * Marks complaint :id as a duplicate of primaryId: closes it, links both ways,
 * and bumps the primary's duplicate_count. Admin/staff only.
 */
export const mergeComplaint = async (req, res) => {
  try {
    const { id } = req.params; // the duplicate
    const { primaryId } = req.body; // the canonical complaint to keep

    if (!primaryId) {
      return res.status(400).json({ success: false, message: "primaryId is required" });
    }
    if (String(id) === String(primaryId)) {
      return res
        .status(400)
        .json({ success: false, message: "Cannot merge a complaint into itself" });
    }

    const tenantId = req.user.tenantId;
    const dup = await Complaint.findOne({ _id: id, tenantId });
    const primary = await Complaint.findOne({ _id: primaryId, tenantId });

    if (!dup || !primary) {
      return res.status(404).json({ success: false, message: "Complaint not found" });
    }

    // Guard against circular / double merges.
    if (dup.duplicate_of) {
      return res.status(400).json({ success: false, message: "This complaint is already merged into another." });
    }
    if (primary.duplicate_of) {
      return res.status(400).json({ success: false, message: "Cannot merge into a complaint that is itself a duplicate." });
    }

    // Link duplicate -> primary and close it.
    dup.duplicate_of = primary._id;
    dup.status = "CLOSED";
    await dup.save();

    // Record on the primary (idempotent).
    if (!primary.related_complaints.some((r) => String(r) === String(dup._id))) {
      primary.related_complaints.push(dup._id);
      primary.duplicate_count = (primary.duplicate_count || 0) + 1;
      await primary.save();
    }

    await safeRedisDel(`complaints:${tenantId}:admin`);
    await safeRedisDel(`admin_stats_${tenantId}`);
    if (dup.submitted_by) {
      await safeRedisDel(`complaints:${tenantId}:citizen:${dup.submitted_by}`);
    }

    return res.status(200).json({
      success: true,
      message: "Complaint merged",
      duplicateId: dup._id,
      primaryId: primary._id,
      duplicate_count: primary.duplicate_count,
    });
  } catch (error) {
    console.error("mergeComplaint error:", error);
    res.status(500).json({ success: false, message: "Error merging complaints" });
  }
};
