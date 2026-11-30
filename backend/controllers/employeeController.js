const Employee = require("../model/employee");

const fail = (res, label) => (error) => {
  console.error(label, error);
  res.status(500).json({ error: "Internal server error" });
};

const getEmployees = (req, res) => {
  Employee.find()
    .then((employees) => res.json(employees))
    .catch(fail(res, "Error fetching employees:"));
};

const getEmployeeById = (req, res) => {
  Employee.findById(req.params.id)
    .then((employee) => {
      if (!employee) return res.status(404).json({ error: "Employee not found" });
      res.json(employee);
    })
    .catch(fail(res, "Error fetching employee:"));
};

const createEmployee = (req, res) => {
  const { name, email } = req.body;
  new Employee({ name, email })
    .save()
    .then((employee) => res.status(201).json(employee))
    .catch(fail(res, "Error creating employee:"));
};

const updateEmployee = (req, res) => {
  const { name, email } = req.body;
  Employee.findByIdAndUpdate(req.params.id, { name, email }, { new: true })
    .then((employee) => {
      if (!employee) return res.status(404).json({ error: "Employee not found" });
      res.json(employee);
    })
    .catch(fail(res, "Error updating employee:"));
};

const deleteEmployee = (req, res) => {
  Employee.findByIdAndDelete(req.params.id)
    .then((employee) => {
      if (!employee) return res.status(404).json({ error: "Employee not found" });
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
