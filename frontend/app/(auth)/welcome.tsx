import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  Image,
  TouchableOpacity,
  SafeAreaView,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../src/context/AuthContext';
import { COLORS, SIZES } from '../../src/constants/theme';

export default function WelcomeScreen() {
  const { login, loading } = useAuth();

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.content}>
        <View style={styles.logoContainer}>
          <Image
            source={require('../../assets/logo.png')}
            style={styles.logo}
            resizeMode="contain"
          />
          <Text style={styles.title}>TOW4U</Text>
          <Text style={styles.subtitle}>Roadside Assistance On Demand</Text>
        </View>

        <View style={styles.featuresContainer}>
          <View style={styles.featureItem}>
            <Ionicons name="location" size={24} color={COLORS.primary} />
            <Text style={styles.featureText}>Quick Roadside Help</Text>
          </View>
          <View style={styles.featureItem}>
            <Ionicons name="time" size={24} color={COLORS.primary} />
            <Text style={styles.featureText}>Real-time Tracking</Text>
          </View>
          <View style={styles.featureItem}>
            <Ionicons name="shield-checkmark" size={24} color={COLORS.primary} />
            <Text style={styles.featureText}>Verified Tow Companies</Text>
          </View>
        </View>

        <View style={styles.serviceArea}>
          <Ionicons name="map" size={20} color={COLORS.textSecondary} />
          <Text style={styles.serviceAreaText}>
            Currently serving Winnipeg + 100km radius
          </Text>
        </View>
      </View>

      <View style={styles.footer}>
        <TouchableOpacity
          style={styles.googleButton}
          onPress={login}
          disabled={loading}
        >
          {loading ? (
            <ActivityIndicator color={COLORS.white} />
          ) : (
            <>
              <Ionicons name="logo-google" size={22} color={COLORS.white} />
              <Text style={styles.googleButtonText}>Continue with Google</Text>
            </>
          )}
        </TouchableOpacity>

        <Text style={styles.termsText}>
          By continuing, you agree to our Terms of Service and Privacy Policy
        </Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  content: {
    flex: 1,
    paddingHorizontal: SIZES.paddingLarge,
    justifyContent: 'center',
  },
  logoContainer: {
    alignItems: 'center',
    marginBottom: 48,
  },
  logo: {
    width: 100,
    height: 100,
    marginBottom: 16,
  },
  title: {
    fontSize: SIZES.h1,
    fontWeight: 'bold',
    color: COLORS.primary,
    marginBottom: 8,
  },
  subtitle: {
    fontSize: SIZES.body1,
    color: COLORS.textSecondary,
    textAlign: 'center',
  },
  featuresContainer: {
    backgroundColor: COLORS.surface,
    borderRadius: SIZES.radius,
    padding: SIZES.padding,
    marginBottom: 24,
    shadowColor: COLORS.black,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  featureItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  featureText: {
    fontSize: SIZES.body1,
    color: COLORS.text,
    marginLeft: 16,
  },
  serviceArea: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
  },
  serviceAreaText: {
    fontSize: SIZES.body3,
    color: COLORS.textSecondary,
    marginLeft: 8,
  },
  footer: {
    paddingHorizontal: SIZES.paddingLarge,
    paddingBottom: 32,
  },
  googleButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.primary,
    height: SIZES.buttonHeight,
    borderRadius: SIZES.radius,
    marginBottom: 16,
  },
  googleButtonText: {
    fontSize: SIZES.body1,
    fontWeight: '600',
    color: COLORS.white,
    marginLeft: 12,
  },
  termsText: {
    fontSize: SIZES.body3,
    color: COLORS.textLight,
    textAlign: 'center',
  },
});
