// app.json plus one dynamic part: push notifications use Firebase Cloud Messaging, which needs the Firebase project's
// google-services.json (Firebase console -> Project settings -> Your apps -> Android app "com.codenexify.hrms").
// Put it next to this file; until then the app builds and runs without push.
const { existsSync } = require('fs');
const { join } = require('path');

module.exports = ({ config }) => {
  const firebase = existsSync(join(__dirname, 'google-services.json'));
  return { ...config, android: { ...config.android, ...(firebase ? { googleServicesFile: './google-services.json' } : {}) } };
};
