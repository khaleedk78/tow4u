import React from 'react';
import { Platform, View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, SIZES } from '@/src/constants/theme';

interface LiveTrackingMapProps {
  customerLocation: { lat: number; lng: number };
  driverLocation: { lat: number; lng: number } | null;
  customerAddress?: string;
}

// Lazy load MapView only on mobile
let MapView: any = null;
let Marker: any = null;

if (Platform.OS !== 'web') {
  try {
    const Maps = require('react-native-maps');
    MapView = Maps.default;
    Marker = Maps.Marker;
  } catch (e) {
    console.log('[Map] react-native-maps not available');
  }
}

export function LiveTrackingMap({ customerLocation, driverLocation, customerAddress }: LiveTrackingMapProps) {
  // Mobile: Show real map
  if (Platform.OS !== 'web' && MapView) {
    const region = driverLocation || customerLocation;
    
    return (
      <MapView
        style={styles.map}
        initialRegion={{
          latitude: customerLocation.lat,
          longitude: customerLocation.lng,
          latitudeDelta: 0.02,
          longitudeDelta: 0.02,
        }}
        region={driverLocation ? {
          latitude: driverLocation.lat,
          longitude: driverLocation.lng,
          latitudeDelta: 0.02,
          longitudeDelta: 0.02,
        } : undefined}
        showsUserLocation={false}
        showsMyLocationButton={false}
        showsCompass={true}
        rotateEnabled={true}
      >
        {/* Customer Location Marker */}
        <Marker
          coordinate={{
            latitude: customerLocation.lat,
            longitude: customerLocation.lng,
          }}
          title="Your Location"
          description={customerAddress || 'Pickup location'}
        >
          <View style={styles.customerMarker}>
            <Ionicons name="person" size={20} color="#FFF" />
          </View>
        </Marker>

        {/* Driver Location Marker - Moving Truck */}
        {driverLocation && (
          <Marker
            coordinate={{
              latitude: driverLocation.lat,
              longitude: driverLocation.lng,
            }}
            title="Your Driver"
            description="Tow truck is on the way"
            anchor={{ x: 0.5, y: 0.5 }}
          >
            <View style={styles.driverMarker}>
              <Ionicons name="car-sport" size={28} color="#FFF" />
            </View>
          </Marker>
        )}
      </MapView>
    );
  }

  // Web fallback: Visual display
  return (
    <View style={styles.webFallback}>
      <View style={styles.webContent}>
        {driverLocation ? (
          <>
            <View style={styles.liveIndicator}>
              <View style={styles.liveDot} />
              <Text style={styles.liveText}>LIVE TRACKING</Text>
            </View>
            
            <View style={styles.locationGrid}>
              <View style={styles.locationPin}>
                <View style={styles.customerMarker}>
                  <Ionicons name="person" size={24} color="#FFF" />
                </View>
                <Text style={styles.pinLabel}>You</Text>
              </View>
              
              <Ionicons name="arrow-forward" size={24} color={COLORS.primary} />
              
              <View style={styles.locationPin}>
                <View style={styles.driverMarker}>
                  <Ionicons name="car-sport" size={28} color="#FFF" />
                </View>
                <Text style={styles.pinLabel}>Driver</Text>
              </View>
            </View>
            
            <Text style={styles.webHint}>
              📱 Download mobile app for interactive map
            </Text>
          </>
        ) : (
          <>
            <Ionicons name="navigate-circle" size={60} color={COLORS.primary} />
            <Text style={styles.waitingText}>Waiting for driver...</Text>
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  map: {
    width: '100%',
    height: '100%',
  },
  customerMarker: {
    backgroundColor: COLORS.success,
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 3,
    borderColor: '#FFF',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 6,
  },
  driverMarker: {
    backgroundColor: COLORS.primary,
    width: 54,
    height: 54,
    borderRadius: 27,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 3,
    borderColor: '#FFF',
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.5,
    shadowRadius: 6,
    elevation: 8,
  },
  webFallback: {
    width: '100%',
    height: '100%',
    backgroundColor: COLORS.primaryLight + '10',
    borderRadius: SIZES.radius,
    justifyContent: 'center',
    alignItems: 'center',
  },
  webContent: {
    alignItems: 'center',
    padding: 20,
  },
  liveIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.error + '20',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    marginBottom: 20,
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.error,
    marginRight: 6,
  },
  liveText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.error,
    letterSpacing: 1,
  },
  locationGrid: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 20,
    marginBottom: 16,
  },
  locationPin: {
    alignItems: 'center',
  },
  pinLabel: {
    fontSize: SIZES.body3,
    fontWeight: '600',
    color: COLORS.text,
    marginTop: 8,
  },
  webHint: {
    fontSize: SIZES.body3,
    color: COLORS.textSecondary,
    fontStyle: 'italic',
    textAlign: 'center',
  },
  waitingText: {
    fontSize: SIZES.body1,
    fontWeight: '600',
    color: COLORS.text,
    marginTop: 12,
  },
});
