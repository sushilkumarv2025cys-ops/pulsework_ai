const express = require("express");
const router = express.Router();
const employeeController = require("../controllers/employeeController");
const requireAdmin = require("../middleware/requireAdmin");

router.get("/", requireAdmin, employeeController.getEmployees);
router.get("/:id", requireAdmin, employeeController.getEmployeeById);
router.post("/", requireAdmin, employeeController.createEmployee);
router.put("/:id", requireAdmin, employeeController.updateEmployee);
router.delete("/:id", requireAdmin, employeeController.deleteEmployee);

module.exports = router;
