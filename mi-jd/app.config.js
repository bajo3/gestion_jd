// La config está en app.json; esto solo suma lo que depende del entorno.
// Firebase (notificaciones en Android): google-services.json no va en git. En EAS se carga como
// variable de tipo archivo GOOGLE_SERVICES_JSON; en local alcanza con dejar el archivo acá.
const fs = require("fs");
const path = require("path");

module.exports = ({ config }) => {
  const local = path.join(__dirname, "google-services.json");
  const googleServicesFile = process.env.GOOGLE_SERVICES_JSON || (fs.existsSync(local) ? "./google-services.json" : undefined);
  if (!googleServicesFile) return config;
  return { ...config, android: { ...config.android, googleServicesFile } };
};
