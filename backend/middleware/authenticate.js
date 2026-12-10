const jwt = require("jsonwebtoken");
const User = require("../model/user");

function isJwtError(error) {
  return error.name === "JsonWebTokenError" || error.name === "TokenExpiredError";
}

function extractToken(req) {
  const cookieToken = req.cookies?.pulsework_session;
  if (cookieToken) return cookieToken;

  const authHeader = req.headers.authorization;
  if (typeof authHeader === "string" && authHeader.startsWith("Bearer ")) {
    return authHeader.slice(7).trim() || null;
  }

  return null;
}

async function authenticateOptional(req, _res, next) {
  const token = extractToken(req);
  if (!token) return next();

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(payload.sub).select("_id email name role isActive");
    if (user && user.isActive !== false) req.user = user;
    next();
  } catch (error) {
    if (isJwtError(error)) return next();
    next(error);
  }
}

async function authenticate(req, res, next) {
  const token = extractToken(req);
  if (!token) return res.status(401).json({ error: "Authentication required" });

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(payload.sub).select("_id email name role isActive");
    if (!user || user.isActive === false) {
      return res.status(401).json({ error: "Invalid or expired session" });
    }
    req.user = user;
    next();
  } catch (error) {
    if (isJwtError(error)) {
      return res.status(401).json({ error: "Invalid or expired session" });
    }
    next(error);
  }
}

authenticate.optional = authenticateOptional;

module.exports = authenticate;
