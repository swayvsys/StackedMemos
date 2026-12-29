import React from 'react';
import { View } from 'react-native';

export const AnimatedScreenWrapper = ({ children, keyId, style }) => (
  <View key={keyId} style={[{ flex: 1 }, style]}>
    {children}
  </View>
);

export default AnimatedScreenWrapper;
