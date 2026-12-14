// Builds the Windows installer from Linux or macOS without Wine.
// electron-builder normally runs the half-built installer under Wine to produce the uninstaller.
// It also ships a pure-JavaScript reader that pulls the uninstaller out directly (used on macOS);
// this script makes it use that reader everywhere, so no Wine is needed. On Windows use `npm run dist`.
const { build, Platform } = require('electron-builder')
const macos = require('app-builder-lib/out/util/macosVersion')
macos.isMacOsCatalina = () => true

build({ targets: Platform.WINDOWS.createTarget(['nsis'], require('builder-util').Arch.x64), publish: 'never' })
  .then((files) => console.log('Built:\n' + files.join('\n')))
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
