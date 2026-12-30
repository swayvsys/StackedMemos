const fs = require('node:fs');
const path = require('node:path');
const { withAndroidManifest, withDangerousMod } = require('@expo/config-plugins');

const DEFAULT_PACKAGE = 'io.github.swayvsys.stackedmemos';
const TILE_SERVICE_NAME = '.QuickCaptureTileService';

function buildShortcutsXml(packageName = DEFAULT_PACKAGE) {
  return `<?xml version="1.0" encoding="utf-8"?>
<shortcuts xmlns:android="http://schemas.android.com/apk/res/android">
  <shortcut
    android:shortcutId="quick_capture_memo"
    android:enabled="true"
    android:icon="@mipmap/ic_launcher"
    android:shortcutShortLabel="@string/shortcut_new_memo_short"
    android:shortcutLongLabel="@string/shortcut_new_memo_long">
    <intent
      android:action="android.intent.action.VIEW"
      android:data="stackedmemos://quick-capture"
      android:targetPackage="${packageName}"
      android:targetClass="${packageName}.MainActivity" />
  </shortcut>
  <shortcut
    android:shortcutId="quick_capture_todo"
    android:enabled="true"
    android:icon="@mipmap/ic_launcher"
    android:shortcutShortLabel="@string/shortcut_new_todo_short"
    android:shortcutLongLabel="@string/shortcut_new_todo_long">
    <intent
      android:action="android.intent.action.VIEW"
      android:data="stackedmemos://quick-capture?mode=todo"
      android:targetPackage="${packageName}"
      android:targetClass="${packageName}.MainActivity" />
  </shortcut>
</shortcuts>
`;
}

function buildShortcutStringsXml() {
  return `<?xml version="1.0" encoding="utf-8"?>
<resources>
  <string name="shortcut_new_memo_short">New Memo</string>
  <string name="shortcut_new_memo_long">Create a new memo</string>
  <string name="shortcut_new_todo_short">New To-do</string>
  <string name="shortcut_new_todo_long">Create a checklist memo</string>
  <string name="qs_tile_quick_capture">Quick Memo</string>
</resources>
`;
}

function buildQuickCaptureTileKotlin(packageName = DEFAULT_PACKAGE) {
  return `package ${packageName}

import android.app.PendingIntent
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.service.quicksettings.Tile
import android.service.quicksettings.TileService

class QuickCaptureTileService : TileService() {
  override fun onStartListening() {
    super.onStartListening()
    qsTile?.let { tile ->
      tile.state = Tile.STATE_INACTIVE
      tile.label = getString(R.string.qs_tile_quick_capture)
      tile.updateTile()
    }
  }

  override fun onClick() {
    super.onClick()
    val intent = Intent(Intent.ACTION_VIEW, Uri.parse("stackedmemos://quick-capture")).apply {
      addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
      setPackage(packageName)
    }

    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
      val pendingIntent = PendingIntent.getActivity(
        this,
        0,
        intent,
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
      )
      startActivityAndCollapse(pendingIntent)
    } else {
      @Suppress("DEPRECATION")
      startActivityAndCollapse(intent)
    }
  }
}
`;
}

function withQuickCapture(config) {
  const packageName = config?.android?.package || DEFAULT_PACKAGE;

  config = withAndroidManifest(config, (modConfig) => {
    const manifest = modConfig.modResults?.manifest;
    const app = manifest?.application?.[0];
    if (!app) return modConfig;

    // 1. Attach @xml/shortcuts meta-data to MainActivity
    if (Array.isArray(app.activity)) {
      const mainActivity = app.activity.find((act) => {
        const name = act?.$?.['android:name'] || '';
        return name === '.MainActivity' || name.endsWith('.MainActivity');
      });
      if (mainActivity) {
        if (!Array.isArray(mainActivity['meta-data'])) {
          mainActivity['meta-data'] = [];
        }
        const hasShortcuts = mainActivity['meta-data'].some(
          (md) => md?.$?.['android:name'] === 'android.app.shortcuts'
        );
        if (!hasShortcuts) {
          mainActivity['meta-data'].push({
            $: {
              'android:name': 'android.app.shortcuts',
              'android:resource': '@xml/shortcuts',
            },
          });
        }
      }
    }

    // 2. Register Quick Settings TileService
    if (!Array.isArray(app.service)) {
      app.service = [];
    }
    const hasTileService = app.service.some(
      (svc) => svc?.$?.['android:name'] === TILE_SERVICE_NAME
    );
    if (!hasTileService) {
      app.service.push({
        $: {
          'android:name': TILE_SERVICE_NAME,
          'android:label': '@string/qs_tile_quick_capture',
          'android:icon': '@mipmap/ic_launcher',
          'android:permission': 'android.permission.BIND_QUICK_SETTINGS_TILE',
          'android:exported': 'true',
        },
        'intent-filter': [
          {
            action: [
              {
                $: {
                  'android:name': 'android.service.quicksettings.action.QS_TILE',
                },
              },
            ],
          },
        ],
      });
    }

    return modConfig;
  });

  config = withDangerousMod(config, [
    'android',
    async (modConfig) => {
      const projectRoot = modConfig.modRequest.projectRoot;
      const resXmlDir = path.join(projectRoot, 'android', 'app', 'src', 'main', 'res', 'xml');
      const resValuesDir = path.join(projectRoot, 'android', 'app', 'src', 'main', 'res', 'values');
      const pkgPath = packageName.split('.');
      const javaDir = path.join(
        projectRoot,
        'android',
        'app',
        'src',
        'main',
        'java',
        ...pkgPath
      );

      fs.mkdirSync(resXmlDir, { recursive: true });
      fs.mkdirSync(resValuesDir, { recursive: true });
      fs.mkdirSync(javaDir, { recursive: true });

      fs.writeFileSync(
        path.join(resXmlDir, 'shortcuts.xml'),
        buildShortcutsXml(packageName),
        'utf8'
      );
      fs.writeFileSync(
        path.join(resValuesDir, 'quick_capture_strings.xml'),
        buildShortcutStringsXml(),
        'utf8'
      );
      fs.writeFileSync(
        path.join(javaDir, 'QuickCaptureTileService.kt'),
        buildQuickCaptureTileKotlin(packageName),
        'utf8'
      );

      return modConfig;
    },
  ]);

  return config;
}

withQuickCapture.buildShortcutsXml = buildShortcutsXml;
withQuickCapture.buildQuickCaptureTileKotlin = buildQuickCaptureTileKotlin;
withQuickCapture.buildShortcutStringsXml = buildShortcutStringsXml;

module.exports = withQuickCapture;
