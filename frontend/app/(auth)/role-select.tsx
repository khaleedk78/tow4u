import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  SafeAreaView,
  Alert,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useAuth } from '../../src/context/AuthContext';
import { api } from '../../src/services/api';
import { COLORS, SIZES } from '../../src/constants/theme';

export default function RoleSelectScreen() {
  const router = useRouter();
  const { user, refreshUser } = useAuth();

  const selectRole = async (role: 'customer' | 'driver') => {
    try {
      await api.put('/auth/role', { role });
      await refreshUser();
      
      if (role === 'driver') {
        router.replace('/(driver)/home');
      } else {
        router.replace('/(customer)/home');
      }
    } catch (error) {
      Alert.alert('Error', 'Failed to update role. Please try again.');
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>How would you like to use TOW4U?</Text>
        <Text style={styles.subtitle}>
          You can change this later in settings
        </Text>
      </View>

      <View style={styles.optionsContainer}>
        <TouchableOpacity
          style={styles.optionCard}
          onPress={() => selectRole('customer')}
        >
          <View style={[styles.iconContainer, { backgroundColor: COLORS.primaryLight + '30' }]}>
            <Ionicons name="car" size={40} color={COLORS.primary} />
          </View>
          <Text style={styles.optionTitle}>I Need Help</Text>
          <Text style={styles.optionDescription}>
            Request towing and roadside assistance services
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.optionCard}
          onPress={() => selectRole('driver')}
        >
          <View style={[styles.iconContainer, { backgroundColor: COLORS.secondary + '30' }]}>
            <MaterialCommunityIcons name="tow-truck" size={40} color={COLORS.primaryDark} />
          </View>
          <Text style={styles.optionTitle}>I'm a Tow Operator</Text>
          <Text style={styles.optionDescription}>
            Register your company and accept service requests
          </Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  header: {
    paddingHorizontal: SIZES.paddingLarge,
    paddingTop: 60,
    paddingBottom: 32,
  },
  title: {
    fontSize: SIZES.h2,
    fontWeight: 'bold',
    color: COLORS.text,
    marginBottom: 8,
  },
  subtitle: {
    fontSize: SIZES.body2,
    color: COLORS.textSecondary,
  },
  optionsContainer: {
    flex: 1,
    paddingHorizontal: SIZES.paddingLarge,
    gap: 16,
  },
  optionCard: {
    backgroundColor: COLORS.surface,
    borderRadius: SIZES.radius,
    padding: SIZES.paddingLarge,
    alignItems: 'center',
    shadowColor: COLORS.black,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  iconContainer: {
    width: 80,
    height: 80,
    borderRadius: 40,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  optionTitle: {
    fontSize: SIZES.h4,
    fontWeight: '600',
    color: COLORS.text,
    marginBottom: 8,
  },
  optionDescription: {
    fontSize: SIZES.body2,
    color: COLORS.textSecondary,
    textAlign: 'center',
  },
});
