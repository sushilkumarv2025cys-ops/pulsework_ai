const mongoose = require("mongoose");

const employeeSchema = new mongoose.Schema({
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  phone: { type: String, default: "" },
  company: { type: String, default: "" },
});

module.exports = mongoose.model("Employee", employeeSchema);
