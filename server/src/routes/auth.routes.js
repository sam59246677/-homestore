const express = require('express');
const validate = require('../middlewares/validate.middleware');
const { registerSchema, loginSchema} = require('../validators/auth.validator');
const userService = require('../services/user.service');
const authMiddleware = require('../middlewares/auth.middleware');
const authorizeRoles = require('../middlewares/role.middleware');

const router = express.Router();

// POST /api/auth/register
router.post(
  '/register',
  validate(registerSchema),
  async (req, res) => {
    try {
      const newUser = await userService.registerUser(req.body);

      return res.status(201).json({
        success: true,
        message: 'Registration successful',
        user: newUser,
      });
    } catch (error) {
      if (error.message === 'EMAIL_ALREADY_EXISTS') {
        return res.status(409).json({
          success: false,
          message: 'Email already exists',
        });
      }

      console.error('Registration error:', error);

      return res.status(500).json({
        success: false,
        message: 'Internal server error',
      });
    }
  }
);


// POST /api/auth/login
router.post(
  '/login',
  validate(loginSchema),
  async (req, res) => {
    try {
      const { email, password } = req.body;

      const user = await userService.loginUser(email, password);

      // Regenerate session to prevent session fixation
      req.session.regenerate((error) => {
        if (error) {
          console.error('Session regeneration error:', error);

          return res.status(500).json({
            success: false,
            message: 'Internal server error',
          });
        }

        // Store user data in the new session
        req.session.user = {
          id: user.id,
          role_id: user.role_id,
        };

        // Save session before sending response
        req.session.save((error) => {
          if (error) {
            console.error('Session save error:', error);

            return res.status(500).json({
              success: false,
              message: 'Internal server error',
            });
          }

          return res.status(200).json({
            success: true,
            message: 'Login successful',
            user,
          });
        });
      });

    } catch (error) {
      if (error.message === 'INVALID_CREDENTIALS') {
        return res.status(401).json({
          success: false,
          message: 'Invalid email or password',
        });
      }

      console.error('Login error:', error);

      return res.status(500).json({
        success: false,
        message: 'Internal server error',
      });
    }
  }
);



// POST /api/auth/logout
router.post('/logout', authMiddleware, (req, res) => {
  req.session.destroy((error) => {
    if (error) {
      console.error('Logout error:', error);

      return res.status(500).json({
        success: false,
        message: 'Logout failed',
      });
    }

    res.clearCookie('homestore.sid', {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
    });

    return res.status(200).json({
      success: true,
      message: 'Logout successful',
    });
  });
});

// GET /api/auth/me
router.get('/me', authMiddleware, (req, res) => {
  return res.status(200).json({
    success: true,
    user: req.session.user,
  });
});

// Development-only test routes
if (process.env.NODE_ENV !== 'production') {
  router.get('/admin-test', authMiddleware, authorizeRoles(1), (req, res) => {
    return res.status(200).json({
      success: true,
      message: 'Welcome Admin!',
    });
  });

  router.get('/staff-test', authMiddleware, authorizeRoles(1, 3), (req, res) => {
    return res.status(200).json({
      success: true,
      message: 'Welcome Admin or Staff!',
    });
  });
}


module.exports = router;