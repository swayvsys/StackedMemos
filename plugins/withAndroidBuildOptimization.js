const { withGradleProperties } = require('@expo/config-plugins');

const OPTIMIZED_PROPERTIES = {
  // Single ABI (modern Android devices are arm64-v8a): cuts ~55-65 MB and ~60% native build time
  reactNativeArchitectures: 'arm64-v8a',
  // R8 bytecode shrinking, resource shrinking & PNG crunching for release APK builds
  'android.enableProguardInReleaseBuilds': 'true',
  'android.enableShrinkResourcesInReleaseBuilds': 'true',
  'android.enablePngCrunchInReleaseBuilds': 'true',
};

module.exports = function withAndroidBuildOptimization(config) {
  return withGradleProperties(config, (modConfig) => {
    const props = modConfig.modResults || [];

    for (const [key, value] of Object.entries(OPTIMIZED_PROPERTIES)) {
      const existing = props.find(
        (item) => item.type === 'property' && item.key === key
      );
      if (existing) {
        existing.value = value;
      } else {
        props.push({ type: 'property', key, value });
      }
    }

    modConfig.modResults = props;
    return modConfig;
  });
};
