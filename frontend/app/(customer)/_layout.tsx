import React from 'react';
import { View, TouchableOpacity, Text, StyleSheet, Platform } from 'react-native';
import { Tabs, usePathname } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { COLORS } from '@/src/constants/theme';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const TAB_ITEMS = [
  { name: 'home', title: 'Home', icon: 'home' },
  { name: 'requests', title: 'Requests', icon: 'list' },
  { name: 'profile', title: 'Profile', icon: 'person' },
];

function LeftSidebar() {
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  
  return (
    <View style={[styles.sidebar, { paddingTop: insets.top + 20 }]}>
      {TAB_ITEMS.map((item) => {
        const isActive = pathname.includes(`/${item.name}`);
        return (
          <TouchableOpacity
            key={item.name}
            style={[styles.sidebarItem, isActive && styles.sidebarItemActive]}
            // Navigation is handled by Tabs component
          >
            <Ionicons 
              name={item.icon as any} 
              size={22} 
              color={isActive ? COLORS.primary : COLORS.textSecondary} 
            />
            <Text style={[styles.sidebarLabel, isActive && styles.sidebarLabelActive]}>
              {item.title}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

export default function CustomerLayout() {
  const insets = useSafeAreaInsets();
  
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: COLORS.primary,
        tabBarInactiveTintColor: COLORS.textSecondary,
        // Move tab bar to the left on web, bottom on mobile
        tabBarPosition: Platform.OS === 'web' ? 'left' : 'bottom',
        tabBarStyle: Platform.OS === 'web' ? {
          backgroundColor: COLORS.surface,
          borderRightWidth: 1,
          borderRightColor: COLORS.border,
          width: 80,
          paddingTop: 20,
          paddingBottom: 20,
        } : {
          backgroundColor: COLORS.surface,
          borderTopColor: COLORS.border,
          borderTopWidth: 1,
          paddingTop: 8,
          paddingBottom: insets.bottom || 8, // Use safe area insets
          height: 60 + (insets.bottom || 0), // Dynamic height based on device
        },
        tabBarLabelStyle: Platform.OS === 'web' ? {
          fontSize: 10,
          fontWeight: '500',
          marginTop: 4,
        } : {
          fontSize: 11,
          fontWeight: '500',
          marginTop: 2,
        },
        tabBarIconStyle: Platform.OS === 'web' ? {
          marginBottom: 0,
        } : {
          marginTop: 4,
        },
        tabBarItemStyle: Platform.OS === 'web' ? {
          paddingVertical: 12,
          height: 70,
        } : {
          paddingTop: 4,
        },
      }}
    >
      <Tabs.Screen
        name="home"
        options={{
          title: 'Home',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="home" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="requests"
        options={{
          title: 'Requests',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="list" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Profile',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="person" size={size} color={color} />
          ),
        }}
      />
      {/* Hidden screens - not shown in tab bar */}
      <Tabs.Screen
        name="new-request"
        options={{
          href: null,
          tabBarStyle: { display: 'none' },
        }}
      />
      <Tabs.Screen
        name="request-details"
        options={{
          href: null,
          tabBarStyle: { display: 'none' },
        }}
      />
      <Tabs.Screen
        name="job-tracking"
        options={{
          href: null,
          tabBarStyle: { display: 'none' },
        }}
      />
      <Tabs.Screen
        name="chat"
        options={{
          href: null,
          tabBarStyle: { display: 'none' },
        }}
      />
      <Tabs.Screen
        name="vehicles"
        options={{
          href: null,
          tabBarStyle: { display: 'none' },
        }}
      />
      <Tabs.Screen
        name="locations"
        options={{
          href: null,
          tabBarStyle: { display: 'none' },
        }}
      />
      <Tabs.Screen
        name="history"
        options={{
          href: null,
          tabBarStyle: { display: 'none' },
        }}
      />
      <Tabs.Screen
        name="rewards"
        options={{
          href: null,
          tabBarStyle: { display: 'none' },
        }}
      />
      <Tabs.Screen
        name="emergency"
        options={{
          href: null,
          tabBarStyle: { display: 'none' },
        }}
      />
      <Tabs.Screen
        name="language"
        options={{
          href: null,
          tabBarStyle: { display: 'none' },
        }}
      />
      <Tabs.Screen
        name="payments"
        options={{
          href: null,
          tabBarStyle: { display: 'none' },
        }}
      />
      <Tabs.Screen
        name="referral"
        options={{
          href: null,
          tabBarStyle: { display: 'none' },
        }}
      />
      <Tabs.Screen
        name="scheduled"
        options={{
          href: null,
          tabBarStyle: { display: 'none' },
        }}
      />
      <Tabs.Screen
        name="support"
        options={{
          href: null,
          tabBarStyle: { display: 'none' },
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  sidebar: {
    width: 80,
    backgroundColor: COLORS.surface,
    borderRightWidth: 1,
    borderRightColor: COLORS.border,
    paddingHorizontal: 8,
  },
  sidebarItem: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    borderRadius: 12,
    marginBottom: 8,
  },
  sidebarItemActive: {
    backgroundColor: COLORS.primary + '15',
  },
  sidebarLabel: {
    fontSize: 10,
    color: COLORS.textSecondary,
    marginTop: 4,
    fontWeight: '500',
  },
  sidebarLabelActive: {
    color: COLORS.primary,
    fontWeight: '600',
  },
});
