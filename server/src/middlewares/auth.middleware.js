
const authMiddleware = (req, res, next) => {
  // Check whether the user is logged in
  if (!req.session.user) {
    return res.status(401).json({
      success: false,
      message: 'Authentication required',
    });
  }

  // Allow the request to continue
  next();
};

module.exports = authMiddleware;
