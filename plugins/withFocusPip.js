const fs = require('node:fs');
const path = require('node:path');
const { withAndroidManifest, withMainActivity, withMainApplication, withDangerousMod, AndroidConfig } = require('expo/config-plugins');

function insertOnce(source, anchor, marker, addition) {
  if (source.includes(marker)) return source;
  if (!source.includes(anchor)) throw new Error(`Focus PiP could not find ${anchor}`);
  return source.replace(anchor, `${anchor}\n${addition}`);
}

module.exports = function withFocusPip(config) {
  config = withAndroidManifest(config, mod => {
    const activity = AndroidConfig.Manifest.getMainActivityOrThrow(mod.modResults);
    activity.$['android:supportsPictureInPicture'] = 'true';
    return mod;
  });
  config = withMainActivity(config, mod => {
    mod.modResults.contents = insertOnce(
      mod.modResults.contents,
      'class MainActivity : ReactActivity() {',
      'val focusPip =',
      `  internal val focusPip = FocusPictureInPicture(this)

  override fun onUserLeaveHint() {
    super.onUserLeaveHint()
    focusPip.onUserLeave()
  }

  override fun onPictureInPictureModeChanged(active: Boolean, configuration: android.content.res.Configuration) {
    super.onPictureInPictureModeChanged(active, configuration)
    focusPip.onModeChanged(active)
  }

  override fun onDestroy() {
    focusPip.dispose()
    super.onDestroy()
  }
`);
    return mod;
  });
  config = withMainApplication(config, mod => {
    mod.modResults.contents = insertOnce(
      mod.modResults.contents,
      'PackageList(this).packages.apply {',
      'add(FocusPipPackage())',
      '              add(FocusPipPackage())',
    );
    return mod;
  });
  return withDangerousMod(config, ['android', async mod => {
    const packageName = mod.android?.package;
    if (!packageName) throw new Error('Focus PiP requires an Android application ID');
    const target = path.join(mod.modRequest.platformProjectRoot, 'app', 'src', 'main', 'java', ...packageName.split('.'));
    fs.mkdirSync(target, { recursive: true });
    const template = fs.readFileSync(path.join(__dirname, 'android', 'FocusPictureInPicture.kt'), 'utf8');
    fs.writeFileSync(path.join(target, 'FocusPictureInPicture.kt'), template.replace('package app.focuspip', `package ${packageName}`));
    return mod;
  }]);
};
