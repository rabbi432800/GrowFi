const brand = require('./src/features/theme/brandColors.json');

module.exports = ({ config }) => ({
  ...config,
  backgroundColor: brand.secondary,
  android: {
    ...config.android,
    adaptiveIcon: {
      ...config.android.adaptiveIcon,
      backgroundColor: brand.primary,
    },
  },
  plugins: [
    ...config.plugins,
    ['expo-splash-screen', {
      backgroundColor: brand.black,
      image: './assets/growfi-splash-pink.png',
      imageWidth: 88,
    }],
  ],
});
