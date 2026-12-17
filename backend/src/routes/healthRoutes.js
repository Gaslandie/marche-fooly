const express = require("express");

const { getHealth, getLive } = require("../controllers/healthController");

const router = express.Router();

router.get("/", getHealth);
router.get("/live", getLive);

module.exports = router;
