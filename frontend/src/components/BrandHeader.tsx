import React from 'react';
import { View, StyleSheet, Platform, Image } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS } from '@/src/constants/theme';

interface BrandHeaderProps {
  showBackground?: boolean;
}

export function BrandHeader({ showBackground = false }: BrandHeaderProps) {
  const insets = useSafeAreaInsets();
  
  // Ensure minimum top padding for status bar on mobile
  const topPadding = Platform.OS === 'web' ? 8 : Math.max(insets.top + 8, 44);
  
  return (
    <View style={[
      styles.container,
      showBackground && styles.withBackground,
      { paddingTop: topPadding }
    ]}>
      <Image 
        source={require('@/assets/logo.png')}
        style={styles.logo}
        resizeMode="contain"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 16,
    paddingBottom: 4,
    paddingTop: 4,
  },
  withBackground: {
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  logo: {
    width: 36,
    height: 36,
  },
});
