import React from 'react';
import { View, Text, StyleSheet, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS } from '@/src/constants/theme';

interface BrandHeaderProps {
  showBackground?: boolean;
  compact?: boolean;
}

export function BrandHeader({ showBackground = true, compact = true }: BrandHeaderProps) {
  const insets = useSafeAreaInsets();
  
  return (
    <View style={[
      styles.container,
      showBackground && styles.withBackground,
      { paddingTop: Platform.OS === 'web' ? 8 : Math.max(insets.top, 8) }
    ]}>
      <View style={styles.logoContainer}>
        <View style={[styles.logoIcon, compact && styles.logoIconCompact]}>
          <Text style={[styles.logoIconText, compact && styles.logoIconTextCompact]}>t</Text>
        </View>
        <Text style={[styles.brandName, compact && styles.brandNameCompact]}>TOW4U</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  withBackground: {
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  logoContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  logoIcon: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: COLORS.background,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  logoIconCompact: {
    width: 28,
    height: 28,
    borderRadius: 6,
  },
  logoIconText: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.text,
    fontStyle: 'italic',
  },
  logoIconTextCompact: {
    fontSize: 15,
  },
  brandName: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.primary,
    letterSpacing: 1,
  },
  brandNameCompact: {
    fontSize: 16,
  },
});
