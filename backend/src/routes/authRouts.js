import express from 'express';
import { registerUser, loginUser } from '../controllers/authController.js';
import { protect, authorizeRoles } from '../middlewares/auth.js';
import { rateLimiter } from '../middlewares/rateLimiter.js';
import { validate } from '../middlewares/validate.js';
import { registerSchema, loginSchema } from '../validators/schemas.js';
const router = express.Router();

router.post('/register', validate(registerSchema), registerUser);

// router.post('/login', loginUser);

router.post('/login', rateLimiter("login_attempts", 5, 10), validate(loginSchema), loginUser);
export default router;

