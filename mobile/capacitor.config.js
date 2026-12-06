const appUrl = process.env.CIVIC_FIX_APP_URL || "http://10.0.2.2:3000/citizen.html";
const parsedAppUrl = new URL(appUrl);

module.exports = {
  appId: "org.civicfix.citizen",
  appName: "Civic Fix Citizen",
  webDir: "www",
  server: {
    url: appUrl,
    cleartext: parsedAppUrl.protocol === "http:",
    allowNavigation: [parsedAppUrl.hostname]
  }
};
