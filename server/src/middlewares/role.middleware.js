
const authorizeRoles = (...allowedRoles) => {
  return (req, res, next) => {
    // Check whether the user is authenticated
    if (!req.session?.user) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required',
      });
    }

    // Check whether the user's role is allowed
    const userRoleId = Number(req.session.user.role_id)

    if (!allowedRoles.includes(userRoleId)) {
      return res.status(403).json({
        success: false,
        message: 'Access denied',
      })
    }

    next()
  }
}

module.exports = authorizeRoles
