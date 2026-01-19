import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  SafeAreaView,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { useAuth } from '@/src/context/AuthContext';
import { api } from '@/src/services/api';
import { COLORS, SIZES, SERVICE_TYPES } from '@/src/constants/theme';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BrandHeader } from '@/src/components/BrandHeader';
import { HomeMapView } from '@/src/components/HomeMapView';

export default function CustomerHomeScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  const [location, setLocation] = useState<Location.LocationObject | null>(null);
  const [address, setAddress] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [checkingArea, setCheckingArea] = useState(false);
  const [isInServiceArea, setIsInServiceArea] = useState(true);

  useEffect(() => {
    getCurrentLocation();
  }, []);

  const getCurrentLocation = async () => {
    try {
      console.log('[Location] Requesting permissions...');
      const { status } = await Location.requestForegroundPermissionsAsync();
      console.log('[Location] Permission status:', status);
      
      if (status !== 'granted') {
        console.log('[Location] Permission denied, using default location');
        // Use Winnipeg as default location
        setAddress('Winnipeg, MB (Default)');
        setIsInServiceArea(true);
        setLoading(false);
        return;
      }

      console.log('[Location] Getting precise position (like Uber)...');
      
      // Use HIGH ACCURACY for precise location (like Uber)
      const loc = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.BestForNavigation, // Highest accuracy
        timeInterval: 1000,
        distanceInterval: 0,
      });
      
      console.log('[Location] Got precise position:', loc.coords.latitude, loc.coords.longitude);
      console.log('[Location] Accuracy:', loc.coords.accuracy, 'meters');
      setLocation(loc);

      // Get detailed address
      try {
        const addresses = await Location.reverseGeocodeAsync({
          latitude: loc.coords.latitude,
          longitude: loc.coords.longitude,
        });
        
        if (addresses && addresses.length > 0) {
          const addr = addresses[0];
          const parts = [];
          
          // Build detailed address (like Uber)
          if (addr.streetNumber) parts.push(addr.streetNumber);
          if (addr.street) parts.push(addr.street);
          if (addr.city) parts.push(addr.city);
          if (addr.region) parts.push(addr.region);
          if (addr.postalCode) parts.push(addr.postalCode);
          
          const formattedAddress = parts.join(', ') || 'Location detected';
          setAddress(formattedAddress);
          console.log('[Location] Precise address:', formattedAddress);
        } else {
          setAddress('Location detected');
        }
      } catch (geocodeError) {
        console.log('[Location] Geocode error, using coordinates');
        setAddress(`${loc.coords.latitude.toFixed(6)}, ${loc.coords.longitude.toFixed(6)}`);
      }

      // Check service area
      await checkServiceArea(loc.coords.latitude, loc.coords.longitude);
    } catch (error: any) {
      console.error('[Location] Error:', error?.message || error);
      // Fallback to Winnipeg center
      setAddress('Winnipeg, MB (Default)');
      setIsInServiceArea(true);
      // Set default Winnipeg coordinates
      setLocation({
        coords: {
          latitude: 49.8951,
          longitude: -97.1384,
          altitude: null,
          accuracy: null,
          altitudeAccuracy: null,
          heading: null,
          speed: null,
        },
        timestamp: Date.now(),
      } as Location.LocationObject);
    } finally {
      setLoading(false);
    }
  };

  const checkServiceArea = async (lat: number, lng: number) => {
    setCheckingArea(true);
    try {
      const response = await api.post('/check-service-area', { lat, lng });
      setIsInServiceArea(response.data.within_service_area);
    } catch (error) {
      console.error('Service area check error:', error);
    } finally {
      setCheckingArea(false);
    }
  };

  // Handle when user drags pin to new location
  const handleLocationChange = async (lat: number, lng: number) => {
    console.log('[Location] Pin moved to:', lat, lng);
    
    // Update location state
    setLocation({
      coords: {
        latitude: lat,
        longitude: lng,
        altitude: null,
        accuracy: null,
        altitudeAccuracy: null,
        heading: null,
        speed: null,
      },
      timestamp: Date.now(),
    } as Location.LocationObject);

    // Reverse geocode to get new address
    try {
      const geocoded = await Location.reverseGeocodeAsync({ latitude: lat, longitude: lng });
      if (geocoded.length > 0) {
        const loc = geocoded[0];
        const parts = [
          loc.streetNumber,
          loc.street,
          loc.city,
          loc.region
        ].filter(Boolean);
        setAddress(parts.join(', ') || 'Location updated');
      }
    } catch (error) {
      console.log('[Location] Reverse geocode error');
      setAddress(`${lat.toFixed(5)}, ${lng.toFixed(5)}`);
    }

    // Check if new location is in service area
    await checkServiceArea(lat, lng);
  };

  const handleServiceSelect = (serviceId: string) => {
    if (!isInServiceArea) {
      Alert.alert(
        'Service Not Available',
        'We currently only serve Winnipeg and surrounding areas within 100km. Service will be available in your area soon!'
      );
      return;
    }

    router.push({
      pathname: '/(customer)/new-request',
      params: {
        serviceType: serviceId,
        lat: location?.coords.latitude.toString() || '',
        lng: location?.coords.longitude.toString() || '',
        address: address,
      },
    });
  };

  const getServiceIcon = (iconName: string) => {
    const iconMap: { [key: string]: string } = {
      'car-tire-alert': 'car',
      'car-battery': 'battery-charging',
      'tow-truck': 'car',
      'car-wrench': 'construct',
      'car-off': 'warning',
      'car-key': 'key',
      'help-circle': 'help-circle',
    };
    return iconMap[iconName] || 'help-circle';
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={COLORS.primary} />
        <Text style={styles.loadingText}>Getting your location...</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <BrandHeader />
      <ScrollView 
        style={styles.scrollView} 
        contentContainerStyle={{ paddingTop: 8 }}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <View>
            <Text style={styles.greeting}>Hello, {user?.name?.split(' ')[0] || 'there'}!</Text>
            <Text style={styles.subGreeting}>Need roadside assistance?</Text>
          </View>
        </View>

        {/* Map Section - Uber Style */}
        {location && (
          <View style={styles.mapSection}>
            <HomeMapView
              latitude={location.coords.latitude}
              longitude={location.coords.longitude}
              address={address}
              onLocationChange={handleLocationChange}
              editable={true}
            />
          </View>
        )}

        <View style={styles.locationCard}>
          <View style={styles.locationHeader}>
            <Ionicons name="location" size={20} color={COLORS.primary} />
            <Text style={styles.locationLabel}>Current Location</Text>
          </View>
          <Text style={styles.locationAddress} numberOfLines={2}>
            {address || 'Unable to get address'}
          </Text>
          {!isInServiceArea && (
            <View style={styles.outOfAreaBanner}>
              <Ionicons name="warning" size={16} color={COLORS.warning} />
              <Text style={styles.outOfAreaText}>
                You're outside our service area
              </Text>
            </View>
          )}
        </View>

        <Text style={styles.sectionTitle}>What do you need help with?</Text>

        <View style={styles.servicesGrid}>
          {SERVICE_TYPES.map((service) => (
            <TouchableOpacity
              key={service.id}
              style={[
                styles.serviceCard,
                !isInServiceArea && styles.serviceCardDisabled,
              ]}
              onPress={() => handleServiceSelect(service.id)}
              disabled={!isInServiceArea}
            >
              <View style={styles.serviceIconContainer}>
                <Ionicons
                  name={getServiceIcon(service.icon) as any}
                  size={28}
                  color={isInServiceArea ? COLORS.primary : COLORS.disabled}
                />
              </View>
              <Text
                style={[
                  styles.serviceLabel,
                  !isInServiceArea && styles.serviceLabelDisabled,
                ]}
                numberOfLines={2}
              >
                {service.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Quick Actions */}
        <View style={styles.quickActions}>
          <TouchableOpacity
            style={styles.quickActionButton}
            onPress={() => router.push('/(customer)/scheduled')}
          >
            <Ionicons name="calendar" size={20} color={COLORS.primary} />
            <Text style={styles.quickActionText}>Schedule for Later</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.quickActionButton}
            onPress={() => router.push('/(customer)/history')}
          >
            <Ionicons name="time" size={20} color={COLORS.primary} />
            <Text style={styles.quickActionText}>Service History</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.infoCard}>>
          <Ionicons name="information-circle" size={24} color={COLORS.primary} />
          <View style={styles.infoContent}>
            <Text style={styles.infoTitle}>How it works</Text>
            <Text style={styles.infoText}>
              1. Select the service you need{"\n"}
              2. Confirm your location{"\n"}
              3. Receive quotes from nearby tow companies{"\n"}
              4. Accept a quote and track your help in real-time
            </Text>
          </View>
        </View>

        {/* Emergency SOS Button */}
        <TouchableOpacity
          style={styles.emergencyButton}
          onPress={() => router.push('/(customer)/emergency')}
        >
          <Ionicons name="alert-circle" size={24} color={COLORS.white} />
          <View style={styles.emergencyTextContainer}>
            <Text style={styles.emergencyTitle}>Emergency SOS</Text>
            <Text style={styles.emergencySubtitle}>Tap for immediate assistance</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={COLORS.white} />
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
  loadingContainer: {
    flex: 1,
    backgroundColor: COLORS.background,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 16,
    fontSize: SIZES.body2,
    color: COLORS.textSecondary,
  },
  scrollView: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: SIZES.padding,
    paddingTop: SIZES.padding,
    paddingBottom: 8,
  },
  greeting: {
    fontSize: SIZES.h3,
    fontWeight: 'bold',
    color: COLORS.text,
  },
  subGreeting: {
    fontSize: SIZES.body2,
    color: COLORS.textSecondary,
    marginTop: 4,
  },
  mapSection: {
    marginHorizontal: SIZES.padding,
    marginTop: 12,
    borderRadius: 16,
    overflow: 'hidden',
    shadowColor: COLORS.black,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 4,
  },
  locationCard: {
    backgroundColor: COLORS.surface,
    marginHorizontal: SIZES.padding,
    marginVertical: 12,
    padding: SIZES.padding,
    borderRadius: SIZES.radius,
    shadowColor: COLORS.black,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  locationHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  locationLabel: {
    fontSize: SIZES.body3,
    color: COLORS.textSecondary,
    marginLeft: 8,
  },
  locationAddress: {
    fontSize: SIZES.body1,
    color: COLORS.text,
    fontWeight: '500',
  },
  outOfAreaBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.warning + '20',
    padding: 8,
    borderRadius: 8,
    marginTop: 12,
  },
  outOfAreaText: {
    fontSize: SIZES.body3,
    color: COLORS.warning,
    marginLeft: 8,
  },
  sectionTitle: {
    fontSize: SIZES.h4,
    fontWeight: '600',
    color: COLORS.text,
    paddingHorizontal: SIZES.padding,
    marginTop: 8,
    marginBottom: 12,
  },
  servicesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: SIZES.padding - 6,
    gap: 12,
  },
  serviceCard: {
    width: '30%',
    backgroundColor: COLORS.surface,
    borderRadius: SIZES.radius,
    padding: 12,
    alignItems: 'center',
    shadowColor: COLORS.black,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 1,
    minHeight: 100,
  },
  serviceCardDisabled: {
    opacity: 0.6,
  },
  serviceIconContainer: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: COLORS.primaryLight + '20',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
  },
  serviceLabel: {
    fontSize: SIZES.body3,
    color: COLORS.text,
    textAlign: 'center',
    fontWeight: '500',
  },
  serviceLabelDisabled: {
    color: COLORS.disabled,
  },
  quickActions: {
    flexDirection: 'row',
    marginHorizontal: SIZES.padding,
    marginTop: 8,
    marginBottom: 8,
    gap: 12,
  },
  quickActionButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.surface,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.primary + '30',
    gap: 8,
  },
  quickActionText: {
    fontSize: 13,
    fontWeight: '500',
    color: COLORS.primary,
  },
  infoCard: {
    flexDirection: 'row',
    backgroundColor: COLORS.primaryLight + '15',
    marginHorizontal: SIZES.padding,
    marginVertical: 16,
    padding: SIZES.padding,
    borderRadius: SIZES.radius,
  },
  infoContent: {
    flex: 1,
    marginLeft: 12,
  },
  infoTitle: {
    fontSize: SIZES.body1,
    fontWeight: '600',
    color: COLORS.primary,
    marginBottom: 8,
  },
  infoText: {
    fontSize: SIZES.body3,
    color: COLORS.textSecondary,
    lineHeight: 20,
  },
  emergencyButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.error,
    marginHorizontal: SIZES.padding,
    marginTop: 16,
    marginBottom: 24,
    padding: 16,
    borderRadius: SIZES.radius,
  },
  emergencyTextContainer: {
    flex: 1,
    marginLeft: 12,
  },
  emergencyTitle: {
    fontSize: SIZES.body1,
    fontWeight: '600',
    color: COLORS.white,
  },
  emergencySubtitle: {
    fontSize: SIZES.body3,
    color: COLORS.white,
    opacity: 0.8,
  },
});
