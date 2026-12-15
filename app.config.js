// Toma app.json y agrega el plugin de Google Sign-In para iOS cuando hay Client ID de iOS.
// (El plugin exige el "iosUrlScheme", que sale del Client ID de iOS al revés.)
const { GOOGLE_IOS_CLIENT_ID } = require('./src/ids.json');

module.exports = ({ config }) => {
  const ios = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID || GOOGLE_IOS_CLIENT_ID;
  if (ios) {
    const scheme = 'com.googleusercontent.apps.' + ios.replace('.apps.googleusercontent.com', '');
    config.plugins = [...(config.plugins || []), ['@react-native-google-signin/google-signin', { iosUrlScheme: scheme }]];
  }
  return config;
};
