function getAllowedOrigins() {
  const origins = (process.env.CLIENT_ORIGIN || "http://localhost:5173")
    .split(",")
    .map((origin) => origin.trim().replace(/\/+$/, ""))
    .filter(Boolean);

  return origins.length === 1 ? origins[0] : origins;
}

module.exports = getAllowedOrigins;
