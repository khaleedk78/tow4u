import React from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider } from '@/src/context/AuthContext';
import { NotificationProvider } from '@/src/context/NotificationContext';
import { LanguageProvider } from '@/src/i18n/LanguageContext';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { Platform, View, StyleSheet, useWindowDimensions } from 'react-native';

export default function RootLayout() {
  const { height: windowHeight } = useWindowDimensions();
  
  const content = (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <LanguageProvider>
          <AuthProvider>
            <NotificationProvider>
              <StatusBar style="dark" />
              <Stack screenOptions={{ headerShown: false }}>
                <Stack.Screen name="index" />
                <Stack.Screen name="(auth)" />
                <Stack.Screen name="(customer)" />
                <Stack.Screen name="(driver)" />
              </Stack>
            </NotificationProvider>
          </AuthProvider>
        </LanguageProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );

  // On web, wrap in a phone-sized container for better preview
  if (Platform.OS === 'web') {
    // Calculate phone height to fit in viewport with padding
    const phoneHeight = Math.min(750, windowHeight - 40);
    
    return (
      <View style={styles.webContainer}>
        <View style={[styles.phoneFrame, { height: phoneHeight }]}>
          {content}
        </View>
      </View>
    );
  }

  return content;
}

const styles = StyleSheet.create({
  webContainer: {
    flex: 1,
    backgroundColor: '#1a1a2e',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  phoneFrame: {
    width: 390,
    backgroundColor: '#fff',
    borderRadius: 40,
    overflow: 'hidden',
    boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.5)',
  },
});
