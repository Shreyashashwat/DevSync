import express from 'express';
import multer from 'multer';
import storage from '../Configs/cloudinary.js';
import { protect, authorizeRoles } from '../middlewares/auth.js';
import Complaint from '../models/Complaint.js';
import { rateLimiter } from '../middlewares/rateLimiter.js';

import {
  submitComplaint,
  getComplaints,
  assignComplaint,
  updateComplaintStatus,
  assignBulkComplaints

} from '../controllers/complaintController.js';
import { deleteComplaint } from "../controllers/complaintController.js";
import { updateComplaint } from "../controllers/complaintController.js";
import { staffBulkUpdateComplaints } from '../controllers/complaintController.js';
import { checkDuplicates, mergeComplaint } from '../controllers/complaintController.js';
import { validate } from '../middlewares/validate.js';
import { createComplaintSchema, updateStatusSchema, checkDuplicatesSchema } from '../validators/schemas.js';
const router = express.Router();
const upload = multer({ storage });





// router.post('/', protect, upload.single('photo'), submitComplaint);
router.post(
  '/',
  protect,
  rateLimiter("submit_complaint", 3, 60),  // 10 complaints per minute
  upload.single('photo'),
  validate(createComplaintSchema),  // after multer, so req.body is populated
  submitComplaint
);

router.get('/', protect, getComplaints);

// Duplicate / similar-complaint detection
router.post('/check-duplicates', protect, validate(checkDuplicatesSchema), checkDuplicates);
router.patch('/:id/merge', protect, authorizeRoles('admin', 'staff'), mergeComplaint);



router.patch('/assign', protect, authorizeRoles('admin'), assignComplaint);


router.patch('/status', protect, authorizeRoles('staff', 'admin'), validate(updateStatusSchema), updateComplaintStatus);

router.patch(
  "/assign-bulk",
  protect,
  authorizeRoles("admin"),
  assignBulkComplaints
);
router.patch("/:id",protect,authorizeRoles("citizen"),upload.single("photo"),updateComplaint);
router.delete("/:id",protect,authorizeRoles("citizen"),deleteComplaint)
router.patch("/staff/bulk-update",protect,authorizeRoles("staff"),staffBulkUpdateComplaints);
router.post('/:id/rate', async (req, res) => {
  const { rating } = req.body;
  const complaintId = req.params.id;
  try {
    const complaint = await Complaint.findById(complaintId);
    if (!complaint) return res.status(404).json({ message: 'Not found' });
    complaint.rating = rating;
    await complaint.save();
    res.json({ message: 'Rating saved', complaint });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});
router.get('/hi',async(req,res)=>{
    console.log("HI");
})

export default router;

