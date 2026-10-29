/**
 * CI-only (WP-0027): the Android emulator leg talks to the API on the runner over plain HTTP
 * (http://10.0.2.2:8000). Release builds refuse cleartext by default and must keep doing so,
 * so this plugin changes nothing unless PROPTECH_CI_CLEARTEXT=1 is set at prebuild time.
 */
const { withAndroidManifest } = require("expo/config-plugins");

module.exports = function withCiCleartext(config) {
  if (process.env.PROPTECH_CI_CLEARTEXT !== "1") return config;
  return withAndroidManifest(config, (c) => {
    c.modResults.manifest.application[0].$["android:usesCleartextTraffic"] = "true";
    return c;
  });
};
