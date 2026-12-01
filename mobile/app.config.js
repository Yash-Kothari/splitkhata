// Dynamic wrapper around app.json. The default build is your own app for GitHub Pages, and it gets app.json's
// config untouched. Builds for a Firebase Hosting site are served from the root rather than under /splitkhata, so
// they drop the base URL: the shared edition (see lib/edition.js), and your own app when SITE_AT_ROOT is set.
module.exports = ({ config }) => {
  if (process.env.EXPO_PUBLIC_EDITION !== 'shared' && process.env.SITE_AT_ROOT !== 'true') return config;
  const { baseUrl: _pagesBaseUrl, ...experiments } = config.experiments || {};
  return {
    ...config,
    experiments: process.env.EXPO_PUBLIC_BASE_URL ? { ...experiments, baseUrl: process.env.EXPO_PUBLIC_BASE_URL } : experiments,
  };
};
