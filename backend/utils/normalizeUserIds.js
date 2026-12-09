const mongoose = require("mongoose");
const User = require("../model/user");

async function normalizeUserIds(input) {
  if (!Array.isArray(input) || input.length > 200) {
    return { error: "Members must be a list of up to 200 account IDs" };
  }
  const ids = [...new Set(input.map((value) => String(value)))];
  if (ids.some((id) => !mongoose.isValidObjectId(id))) {
    return { error: "One or more member IDs are invalid" };
  }
  const users = await User.find({ _id: { $in: ids }, isActive: { $ne: false } }).select("_id");
  if (users.length !== ids.length) {
    return { error: "One or more selected accounts do not exist or are inactive" };
  }
  return { members: users.map((user) => user._id) };
}

module.exports = normalizeUserIds;
