import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  SafeAreaView,
  ScrollView,
  Alert,
  Image,
  ActivityIndicator,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '@/src/context/AuthContext';
import { api } from '@/src/services/api';
import { COLORS, SIZES } from '@/src/constants/theme';
import { BrandHeader } from '@/src/components/BrandHeader';

export default function CustomerProfileScreen() {
  const router = useRouter();
  const { user, logout, refreshUser } = useAuth();
  const [loggingOut, setLoggingOut] = useState(false);
  const [switching, setSwitching] = useState(false);

  const handleLogout = () => {
    Alert.alert('Logout', 'Are you sure you want to logout?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Logout',
        style: 'destructive',
        onPress: async () => {
          setLoggingOut(true);
          await logout();
          router.replace('/(auth)/welcome');
        },
      },
    ]);
  };

  const handleSwitchToDriver = () => {
    Alert.alert(
      'Switch to Driver Mode',
      'Switch to driver mode to view and respond to service requests.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Switch Now',
          onPress: async () => {
            setSwitching(true);
            try {
              await api.put('/auth/role', { role: 'driver' });
              await refreshUser();
              router.replace('/(driver)/home');
            } catch (error) {
              Alert.alert('Error', 'Failed to switch to driver mode. Please try again.');
            } finally {
              setSwitching(false);
            }
          },
        },
      ]
    );
  };

  const menuItems = [
    {
      id: 'vehicles',
      title: 'My Vehicles',
      icon: 'car',
      subtitle: 'Manage your saved vehicles',
      onPress: () => router.push('/(customer)/vehicles'),
    },
    {
      id: 'locations',
      title: 'Saved Locations',
      icon: 'location',
      subtitle: 'Home, work, and favorite places',
      onPress: () => router.push('/(customer)/locations'),
    },
    {
      id: 'history',
      title: 'Service History',
      icon: 'time',
      subtitle: 'View past services and receipts',
      onPress: () => router.push('/(customer)/history'),
    },
    {
      id: 'scheduled',
      title: 'Scheduled Services',
      icon: 'calendar',
      subtitle: 'Manage upcoming scheduled services',
      onPress: () => router.push('/(customer)/scheduled'),
    },
    {
      id: 'payment',
      title: 'Payment Methods',
      icon: 'card',
      subtitle: 'Manage your payment options',
      onPress: () => router.push('/(customer)/payments'),
    },
    {
      id: 'referral',
      title: 'Referral Program',
      icon: 'gift',
      subtitle: 'Invite friends and earn credits',
      onPress: () => router.push('/(customer)/referral'),
      badge: '$10',
    },
    {
      id: 'language',
      title: 'Language',
      icon: 'language',
      subtitle: 'English / Français',
      onPress: () => router.push('/(customer)/language'),
    },
    {
      id: 'driver',
      title: 'Switch to Driver Mode',
      icon: 'swap-horizontal',
      subtitle: 'View and respond to service requests',
      onPress: handleSwitchToDriver,
      highlight: true,
    },
    {
      id: 'help',
      title: 'Help & Support',
      icon: 'help-circle',
      subtitle: 'FAQ and contact support',
      onPress: () => Alert.alert('Support', 'Contact us at support@tow4u.com'),
    },
    {
      id: 'about',
      title: 'About TOW4U',
      icon: 'information-circle',
      subtitle: 'Version 1.0.0',
      onPress: () => Alert.alert('TOW4U', 'Version 1.0.0\nRoadside assistance on demand.'),
    },
  ];

  return (
    <SafeAreaView style={styles.container}>
      <BrandHeader />
      <ScrollView showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <Text style={styles.title}>Profile</Text>
        </View>

        <View style={styles.profileCard}>
          <View style={styles.avatarContainer}>
            {user?.picture ? (
              <Image source={{ uri: user.picture }} style={styles.avatar} />
            ) : (
              <View style={styles.avatarPlaceholder}>
                <Text style={styles.avatarText}>
                  {user?.name?.charAt(0).toUpperCase() || 'U'}
                </Text>
              </View>
            )}
          </View>
          <Text style={styles.userName}>{user?.name || 'User'}</Text>
          <Text style={styles.userEmail}>{user?.email || ''}</Text>
          <View style={styles.roleBadge}>
            <Text style={styles.roleText}>Customer</Text>
          </View>
        </View>

        <View style={styles.menuContainer}>
          {menuItems.map((item) => (
            <TouchableOpacity
              key={item.id}
              style={styles.menuItem}
              onPress={item.onPress}
            >
              <View style={styles.menuIconContainer}>
                <Ionicons name={item.icon as any} size={22} color={COLORS.primary} />
              </View>
              <View style={styles.menuContent}>
                <Text style={styles.menuTitle}>{item.title}</Text>
                <Text style={styles.menuSubtitle}>{item.subtitle}</Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={COLORS.textSecondary} />
            </TouchableOpacity>
          ))}
        </View>

        <TouchableOpacity
          style={styles.logoutButton}
          onPress={handleLogout}
          disabled={loggingOut}
        >
          {loggingOut ? (
            <ActivityIndicator color={COLORS.error} />
          ) : (
            <>
              <Ionicons name="log-out-outline" size={22} color={COLORS.error} />
              <Text style={styles.logoutText}>Logout</Text>
            </>
          )}
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  header: {
    paddingHorizontal: SIZES.padding,
    paddingTop: SIZES.padding,
    paddingBottom: 8,
  },
  title: {
    fontSize: SIZES.h2,
    fontWeight: 'bold',
    color: COLORS.text,
  },
  profileCard: {
    backgroundColor: COLORS.surface,
    marginHorizontal: SIZES.padding,
    marginVertical: 16,
    padding: SIZES.paddingLarge,
    borderRadius: SIZES.radius,
    alignItems: 'center',
    shadowColor: COLORS.black,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  avatarContainer: {
    marginBottom: 16,
  },
  avatar: {
    width: 80,
    height: 80,
    borderRadius: 40,
  },
  avatarPlaceholder: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: COLORS.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarText: {
    fontSize: 32,
    fontWeight: 'bold',
    color: COLORS.white,
  },
  userName: {
    fontSize: SIZES.h3,
    fontWeight: '600',
    color: COLORS.text,
    marginBottom: 4,
  },
  userEmail: {
    fontSize: SIZES.body2,
    color: COLORS.textSecondary,
    marginBottom: 12,
  },
  roleBadge: {
    backgroundColor: COLORS.primaryLight + '30',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
  },
  roleText: {
    fontSize: SIZES.body3,
    color: COLORS.primary,
    fontWeight: '500',
  },
  menuContainer: {
    backgroundColor: COLORS.surface,
    marginHorizontal: SIZES.padding,
    borderRadius: SIZES.radius,
    overflow: 'hidden',
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: SIZES.padding,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  menuIconContainer: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.primaryLight + '20',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  menuContent: {
    flex: 1,
  },
  menuTitle: {
    fontSize: SIZES.body1,
    fontWeight: '500',
    color: COLORS.text,
  },
  menuSubtitle: {
    fontSize: SIZES.body3,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  logoutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.surface,
    marginHorizontal: SIZES.padding,
    marginVertical: 24,
    padding: SIZES.padding,
    borderRadius: SIZES.radius,
    borderWidth: 1,
    borderColor: COLORS.error + '30',
  },
  logoutText: {
    fontSize: SIZES.body1,
    fontWeight: '600',
    color: COLORS.error,
    marginLeft: 8,
  },
});
