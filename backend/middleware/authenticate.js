const jwt = require("jsonwebtoken");
const User = require("../model/user");

async function authenticate(req, res, next) {
  const token = req.cookies?.pulsework_session;
  if (!token) return res.status(401).json({ error: "Authentication required" });

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(payload.sub).select("_id email");
    if (!user) return res.status(401).json({ error: "Invalid or expired session" });
    req.user = user;
    next();
  } catch (error) {
    if (error.name === "JsonWebTokenError" || error.name === "TokenExpiredError") {
      return res.status(401).json({ error: "Invalid or expired session" });
    }
    next(error);
  }
}

module.exports = authenticate;
