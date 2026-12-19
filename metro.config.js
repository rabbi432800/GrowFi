const { getDefaultConfig } = require('expo/metro-config');
const { existsSync } = require('node:fs');
const path = require('node:path');

const config = getDefaultConfig(__dirname);
const localFile = path.join(__dirname, 'src/features/investments/localDeposits.private.ts');

// Only the opted-in development server can resolve the private records.
config.resolver.resolveRequest = (context, name, platform) => {
  if (context.dev && name === '../investments/localDeposits' &&
      process.env.EXPO_PUBLIC_GROWFI_LOCAL_IMPORT === 'personal-deposits-2026' && existsSync(localFile)) {
    return { type: 'sourceFile', filePath: localFile };
  }
  return context.resolveRequest(context, name, platform);
};

module.exports = config;
