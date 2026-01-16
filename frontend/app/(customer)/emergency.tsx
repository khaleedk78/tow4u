import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  SafeAreaView,
  Alert,
  ActivityIndicator,
  Vibration,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { api } from '@/src/services/api';
import { COLORS, SIZES } from '@/src/constants/theme';

export default function EmergencyScreen() {
  const router = useRouter();
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [location, setLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [detecting, setDetecting] = useState(true);
  const [result, setResult] = useState<any>(null);

  useEffect(() => {
    detectLocation();
  }, []);

  const detectLocation = async () => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status === 'granted') {
        const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
        setLocation({ lat: loc.coords.latitude, lng: loc.coords.longitude });
      }
    } catch (error) {
      console.error('Location error:', error);
    } finally {
      setDetecting(false);
    }
  };

  const sendSOS = async () => {
    if (!location) {
      Alert.alert('Location Required', 'Please enable location services to send SOS');
      return;
    }

    Alert.alert(
      '🚨 Send Emergency SOS?',
      'This will immediately notify all nearby tow companies that you need urgent assistance.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'SEND SOS',
          style: 'destructive',
          onPress: async () => {
            setSending(true);
            Vibration.vibrate([0, 200, 100, 200]);
            
            try {
              const response = await api.post('/emergency/sos', {
                lat: location.lat,
                lng: location.lng,
                message: 'Emergency SOS - Need immediate assistance!',
              });
              
              setResult(response.data);
              setSent(true);
              Vibration.vibrate(500);
            } catch (error: any) {
              Alert.alert('Error', error.response?.data?.detail || 'Failed to send SOS. Please call 911.');
            } finally {
              setSending(false);
            }
          },
        },
      ]
    );
  };

  if (sent && result) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.successContainer}>
          <View style={styles.successIcon}>
            <Ionicons name="checkmark-circle" size={80} color={COLORS.success} />
          </View>
          <Text style={styles.successTitle}>SOS Sent!</Text>
          <Text style={styles.successText}>
            {result.drivers_notified} drivers have been notified in your area
          </Text>
          <Text style={styles.instructionsText}>{result.instructions}</Text>
          
          <View style={styles.requestInfo}>
            <Text style={styles.requestLabel}>Request ID</Text>
            <Text style={styles.requestId}>{result.request_id}</Text>
          </View>

          <TouchableOpacity
            style={styles.trackButton}
            onPress={() => router.replace({
              pathname: '/(customer)/requests',
            })}
          >
            <Text style={styles.trackButtonText}>View Request Status</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.homeButton}
            onPress={() => router.replace('/(customer)/home')}
          >
            <Text style={styles.homeButtonText}>Return to Home</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <Ionicons name="close" size={28} color={COLORS.text} />
        </TouchableOpacity>
      </View>

      <View style={styles.content}>
        <View style={styles.warningBanner}>
          <Ionicons name="warning" size={24} color={COLORS.error} />
          <Text style={styles.warningText}>For life-threatening emergencies, call 911</Text>
        </View>

        <View style={styles.sosSection}>
          <Text style={styles.sosTitle}>Emergency SOS</Text>
          <Text style={styles.sosSubtitle}>
            Press the button below to immediately alert all nearby tow companies
          </Text>

          <TouchableOpacity
            style={[styles.sosButton, sending && styles.sosButtonDisabled]}
            onPress={sendSOS}
            disabled={sending || detecting}
            activeOpacity={0.8}
          >
            {sending ? (
              <ActivityIndicator size="large" color={COLORS.white} />
            ) : (
              <>
                <Ionicons name="alert-circle" size={60} color={COLORS.white} />
                <Text style={styles.sosButtonText}>SOS</Text>
              </>
            )}
          </TouchableOpacity>

          {detecting ? (
            <View style={styles.locationStatus}>
              <ActivityIndicator size="small" color={COLORS.primary} />
              <Text style={styles.locationText}>Detecting your location...</Text>
            </View>
          ) : location ? (
            <View style={styles.locationStatus}>
              <Ionicons name="location" size={18} color={COLORS.success} />
              <Text style={styles.locationText}>Location detected</Text>
            </View>
          ) : (
            <View style={styles.locationStatus}>
              <Ionicons name="location-outline" size={18} color={COLORS.error} />
              <Text style={[styles.locationText, { color: COLORS.error }]}>Location not available</Text>
            </View>
          )}
        </View>

        <View style={styles.infoSection}>
          <Text style={styles.infoTitle}>What happens when you send SOS:</Text>
          <View style={styles.infoItem}>
            <Ionicons name="flash" size={20} color={COLORS.primary} />
            <Text style={styles.infoText}>All nearby tow companies are immediately notified</Text>
          </View>
          <View style={styles.infoItem}>
            <Ionicons name="navigate" size={20} color={COLORS.primary} />
            <Text style={styles.infoText}>Your exact location is shared with responders</Text>
          </View>
          <View style={styles.infoItem}>
            <Ionicons name="time" size={20} color={COLORS.primary} />
            <Text style={styles.infoText}>Expect a response within minutes</Text>
          </View>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  header: { flexDirection: 'row', justifyContent: 'flex-end', paddingHorizontal: SIZES.padding, paddingVertical: 12 },
  backButton: { width: 44, height: 44, justifyContent: 'center', alignItems: 'center' },
  content: { flex: 1, padding: SIZES.padding },
  warningBanner: { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.error + '15', padding: 16, borderRadius: SIZES.radius, marginBottom: 24, gap: 12 },
  warningText: { flex: 1, fontSize: SIZES.body2, color: COLORS.error, fontWeight: '500' },
  sosSection: { alignItems: 'center', marginBottom: 32 },
  sosTitle: { fontSize: 28, fontWeight: '700', color: COLORS.text, marginBottom: 8 },
  sosSubtitle: { fontSize: SIZES.body2, color: COLORS.textSecondary, textAlign: 'center', marginBottom: 32, paddingHorizontal: 20 },
  sosButton: { width: 180, height: 180, borderRadius: 90, backgroundColor: COLORS.error, justifyContent: 'center', alignItems: 'center', shadowColor: COLORS.error, shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.4, shadowRadius: 16, elevation: 10 },
  sosButtonDisabled: { opacity: 0.7 },
  sosButtonText: { fontSize: 32, fontWeight: '800', color: COLORS.white, marginTop: 8 },
  locationStatus: { flexDirection: 'row', alignItems: 'center', marginTop: 20, gap: 8 },
  locationText: { fontSize: SIZES.body2, color: COLORS.textSecondary },
  infoSection: { backgroundColor: COLORS.surface, borderRadius: SIZES.radius, padding: 20 },
  infoTitle: { fontSize: SIZES.body1, fontWeight: '600', color: COLORS.text, marginBottom: 16 },
  infoItem: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 12 },
  infoText: { flex: 1, fontSize: SIZES.body2, color: COLORS.textSecondary },
  successContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: SIZES.padding },
  successIcon: { marginBottom: 24 },
  successTitle: { fontSize: 28, fontWeight: '700', color: COLORS.success, marginBottom: 8 },
  successText: { fontSize: SIZES.body1, color: COLORS.text, textAlign: 'center', marginBottom: 8 },
  instructionsText: { fontSize: SIZES.body2, color: COLORS.textSecondary, textAlign: 'center', marginBottom: 32, paddingHorizontal: 20 },
  requestInfo: { backgroundColor: COLORS.surface, padding: 16, borderRadius: SIZES.radius, alignItems: 'center', marginBottom: 32 },
  requestLabel: { fontSize: SIZES.body3, color: COLORS.textSecondary },
  requestId: { fontSize: SIZES.body1, fontWeight: '600', color: COLORS.text, marginTop: 4 },
  trackButton: { backgroundColor: COLORS.primary, paddingHorizontal: 32, paddingVertical: 16, borderRadius: SIZES.radius, marginBottom: 12 },
  trackButtonText: { fontSize: SIZES.body1, fontWeight: '600', color: COLORS.white },
  homeButton: { paddingHorizontal: 32, paddingVertical: 16 },
  homeButtonText: { fontSize: SIZES.body1, color: COLORS.textSecondary },
});