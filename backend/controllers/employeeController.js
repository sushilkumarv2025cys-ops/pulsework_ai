const mongoose = require("mongoose");
const Employee = require("../model/employee");
const logger = require("../utils/logger");
const recordAuditLog = require("../utils/recordAuditLog");

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function parseEmployeeInput(body) {
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  const phone = typeof body?.phone === "string" ? body.phone.trim() : "";
  const company = typeof body?.company === "string" ? body.company.trim() : "";
  return { name, email, phone, company };
}

function canManageEmployee(employee, user) {
  return user.role === "admin" || String(employee.createdBy) === user.id;
}

const fail = (res, label) => (error) => {
  logger.error(label, { error: error.message, stack: error.stack });
  if (error.name === "ValidationError") {
    return res.status(400).json({ error: error.message });
  }
  if (error.code === 11000) {
    return res.status(409).json({ error: "An employee with this email already exists" });
  }
  res.status(500).json({ error: "Internal server error" });
};

const getEmployees = (req, res) => {
  Employee.find()
    .then((employees) => res.json(employees))
    .catch(fail(res, "Error fetching employees:"));
};

const getEmployeeById = (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ error: "Invalid employee ID" });
  }
  Employee.findById(req.params.id)
    .then((employee) => {
      if (!employee) return res.status(404).json({ error: "Employee not found" });
      res.json(employee);
    })
    .catch(fail(res, "Error fetching employee:"));
};

const createEmployee = (req, res) => {
  const { name, email, phone, company } = parseEmployeeInput(req.body);
  if (!name || !EMAIL_RE.test(email)) {
    return res.status(400).json({ error: "Valid name and email are required" });
  }
  new Employee({ name, email, phone, company, createdBy: req.user._id })
    .save()
    .then(async (employee) => {
      await recordAuditLog(req.user, {
        action: "directory_entry.created",
        entityType: "directory_entry",
        entityId: employee.id,
        target: employee.name,
        changedFields: ["name", "email", "phone", "company"],
      });
      res.status(201).json(employee);
    })
    .catch(fail(res, "Error creating employee:"));
};

const updateEmployee = (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ error: "Invalid employee ID" });
  }
  const { name, email, phone, company } = parseEmployeeInput(req.body);
  if (!name || !EMAIL_RE.test(email)) {
    return res.status(400).json({ error: "Valid name and email are required" });
  }
  Employee.findById(req.params.id)
    .then(async (employee) => {
      if (!employee) return res.status(404).json({ error: "Employee not found" });
      if (!canManageEmployee(employee, req.user)) {
        return res.status(403).json({ error: "You can only edit directory entries you created" });
      }
      employee.set({ name, email, phone, company });
      await employee.save();
      await recordAuditLog(req.user, {
        action: "directory_entry.updated",
        entityType: "directory_entry",
        entityId: employee.id,
        target: employee.name,
        changedFields: ["name", "email", "phone", "company"],
      });
      res.json(employee);
    })
    .catch(fail(res, "Error updating employee:"));
};

const deleteEmployee = (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ error: "Invalid employee ID" });
  }
  Employee.findById(req.params.id)
    .then(async (employee) => {
      if (!employee) return res.status(404).json({ error: "Employee not found" });
      if (!canManageEmployee(employee, req.user)) {
        return res.status(403).json({ error: "You can only delete directory entries you created" });
      }
      await employee.deleteOne();
      await recordAuditLog(req.user, {
        action: "directory_entry.deleted",
        entityType: "directory_entry",
        entityId: employee.id,
        target: employee.name,
      });
      res.json(employee);
    })
    .catch(fail(res, "Error deleting employee:"));
};

module.exports = {
  getEmployees,
  getEmployeeById,
  createEmployee,
  updateEmployee,
  deleteEmployee,
};
