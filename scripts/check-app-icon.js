const ICON_FORMATS = { darwin: 'icns', win32: 'ico', linux: 'set' };

/** electron-builder only logs a warning when it can't use the configured icon, and ships Electron's default one. */
module.exports = async function checkAppIcon({ packager, electronPlatformName }) {
  const icon = packager.platformSpecificBuildOptions.icon ?? packager.config.icon;
  const icons = icon ? await packager.resolveIcon([icon], [], ICON_FORMATS[electronPlatformName]) : [];
  if (!icons.length) {
    throw new Error(`The app icon "${icon}" can't be used, the ${electronPlatformName} package would get Electron's default icon`);
  }
};
