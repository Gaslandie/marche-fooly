const { mongoose } = require("../config/db");

// La surveillance du processus reste indépendante de la disponibilité du catalogue.
const getLive = (req, res) => res.status(200).json({ success: true });

const getHealth = async (req, res) => {
  let ready = false;
  if (mongoose.connection.readyState === 1) {
    try {
      const hello = await mongoose.connection.db.admin().command({ hello: 1 }, { timeoutMS: 2000 });
      ready = Boolean(hello.isWritablePrimary && (hello.setName || hello.msg === "isdbgrid"));
    } catch {
      // Ne pas exposer le nom du serveur ni ses paramètres.
    }
  }
  res.status(ready ? 200 : 503).json({
    success: ready,
    message: ready ? "Service backend disponible" : "Service temporairement indisponible",
    timestamp: new Date().toISOString(),
    database: { status: ready ? "connectee" : "indisponible" },
  });
};

module.exports = { getHealth, getLive };
