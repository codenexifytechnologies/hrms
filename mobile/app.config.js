// app.json plus one dynamic part: push notifications use Firebase Cloud Messaging (project "codenexify-hrms"), which needs
// the Firebase config files next to this file (both are git-ignored):
//   google-services.json      - Android app "com.codenexify.hrms"
//   GoogleService-Info.plist  - iOS app "com.codenexify.hrms"
// Missing files are simply left out, so the app still builds and runs, just without push.
const { existsSync } = require('fs');
const { join } = require('path');

module.exports = ({ config }) => {
  const android = existsSync(join(__dirname, 'google-services.json'));
  const ios = existsSync(join(__dirname, 'GoogleService-Info.plist'));
  return {
    ...config,
    android: { ...config.android, ...(android ? { googleServicesFile: './google-services.json' } : {}) },
    ios: {
      ...config.ios,
      ...(ios ? { googleServicesFile: './GoogleService-Info.plist' } : {}),
      // Lets iOS deliver notifications while the app is in the background.
      infoPlist: { ...config.ios?.infoPlist, UIBackgroundModes: ['remote-notification'] },
    },
  };
};
