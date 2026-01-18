import React, { useState, useEffect, useRef } from 'react';
import { View, StyleSheet, Platform, ActivityIndicator, Text, TouchableOpacity } from 'react-native';
import { COLORS } from '@/src/constants/theme';
import { Ionicons } from '@expo/vector-icons';

interface HomeMapViewProps {
  latitude: number;
  longitude: number;
  address?: string;
  onLocationChange?: (lat: number, lng: number) => void;
  editable?: boolean;
}

// Import MapView for native platforms
let MapView: any = null;
let PROVIDER_GOOGLE: any = null;

if (Platform.OS !== 'web') {
  try {
    const RNMaps = require('react-native-maps');
    MapView = RNMaps.default;
    PROVIDER_GOOGLE = RNMaps.PROVIDER_GOOGLE;
  } catch (e) {
    console.log('[HomeMapView] react-native-maps not available:', e);
  }
}

export function HomeMapView({ 
  latitude, 
  longitude, 
  address, 
  onLocationChange, 
  editable = true 
}: HomeMapViewProps) {
  const mapRef = useRef<any>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [currentLocation, setCurrentLocation] = useState({ lat: latitude, lng: longitude });
  const [hasMovedFromOriginal, setHasMovedFromOriginal] = useState(false);
  
  // Store original GPS location
  const originalLocation = useRef({ lat: latitude, lng: longitude });

  // Update original location only when GPS gives a significantly new position
  useEffect(() => {
    const dist = Math.abs(latitude - originalLocation.current.lat) + 
                 Math.abs(longitude - originalLocation.current.lng);
    if (dist > 0.001) {
      originalLocation.current = { lat: latitude, lng: longitude };
      setCurrentLocation({ lat: latitude, lng: longitude });
    }
  }, [latitude, longitude]);

  // Handle map region change
  const onRegionChange = () => {
    setIsDragging(true);
  };

  const onRegionChangeComplete = (region: any) => {
    setIsDragging(false);
    const newLat = region.latitude;
    const newLng = region.longitude;
    
    setCurrentLocation({ lat: newLat, lng: newLng });
    
    // Check if moved from original
    const dist = Math.abs(newLat - originalLocation.current.lat) + 
                 Math.abs(newLng - originalLocation.current.lng);
    setHasMovedFromOriginal(dist > 0.0005);
    
    if (onLocationChange) {
      onLocationChange(newLat, newLng);
    }
  };

  // Recenter to original GPS location
  const handleRecenter = () => {
    if (mapRef.current) {
      mapRef.current.animateToRegion({
        latitude: originalLocation.current.lat,
        longitude: originalLocation.current.lng,
        latitudeDelta: 0.006,
        longitudeDelta: 0.006,
      }, 400);
    }
    setHasMovedFromOriginal(false);
    setCurrentLocation(originalLocation.current);
    if (onLocationChange) {
      onLocationChange(originalLocation.current.lat, originalLocation.current.lng);
    }
  };

  // Web fallback - simple static display
  if (Platform.OS === 'web' || !MapView) {
    return (
      <View style={styles.container}>
        <View style={styles.webFallback}>
          <View style={styles.webPinContainer}>
            <View style={styles.webPinOuter} />
            <View style={styles.webPin} />
          </View>
          <Text style={styles.webText}>Map Preview</Text>
          <Text style={styles.webCoords}>
            {latitude.toFixed(5)}, {longitude.toFixed(5)}
          </Text>
          <Text style={styles.webNote}>
            Full map available on mobile app
          </Text>
        </View>
      </View>
    );
  }

  // Native MapView with proper pinch-to-zoom
  return (
    <View style={styles.container}>
      <MapView
        ref={mapRef}
        style={styles.map}
        provider={Platform.OS === 'android' ? PROVIDER_GOOGLE : undefined}
        initialRegion={{
          latitude,
          longitude,
          latitudeDelta: 0.006,
          longitudeDelta: 0.006,
        }}
        showsUserLocation={false}
        showsMyLocationButton={false}
        showsCompass={false}
        showsScale={false}
        showsBuildings={true}
        showsTraffic={false}
        showsIndoors={false}
        rotateEnabled={false}
        pitchEnabled={false}
        scrollEnabled={editable}
        zoomEnabled={editable}
        zoomTapEnabled={true}
        zoomControlEnabled={false}
        toolbarEnabled={false}
        loadingEnabled={true}
        loadingIndicatorColor={COLORS.primary}
        moveOnMarkerPress={false}
        onRegionChange={onRegionChange}
        onRegionChangeComplete={onRegionChangeComplete}
      />
      
      {/* Fixed Center Pin - Uber Style */}
      <View style={styles.centerPinWrapper} pointerEvents="none">
        {!isDragging && <View style={styles.pulseRing} />}
        <View style={[styles.pinContainer, isDragging && styles.pinContainerLifted]}>
          <View style={styles.pinHead}>
            <View style={styles.pinDot} />
          </View>
          <View style={styles.pinStem} />
        </View>
        <View style={[styles.pinShadow, isDragging && styles.pinShadowSmall]} />
      </View>

      {/* Recenter / My Location Button */}
      <TouchableOpacity 
        style={[
          styles.recenterBtn,
          hasMovedFromOriginal ? styles.recenterBtnActive : styles.recenterBtnInactive
        ]}
        onPress={handleRecenter}
        activeOpacity={0.8}
      >
        <Ionicons 
          name="navigate" 
          size={22} 
          color={hasMovedFromOriginal ? COLORS.primary : COLORS.textSecondary} 
        />
      </TouchableOpacity>

      {/* Bottom Instructions */}
      <View style={styles.bottomOverlay}>
        <View style={styles.instructionCard}>
          <Text style={styles.instructionText}>
            {isDragging ? 'Release to set location' : 'Drag map to adjust pickup'}
          </Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    height: 400,
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: '#E8E8E8',
  },
  map: {
    ...StyleSheet.absoluteFillObject,
  },
  
  // Center Pin Styles
  centerPinWrapper: {
    position: 'absolute',
    top: '50%',
    left: '50%',
    marginLeft: -25,
    marginTop: -60,
    width: 50,
    height: 70,
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  pinContainer: {
    alignItems: 'center',
    zIndex: 2,
  },
  pinContainerLifted: {
    transform: [{ translateY: -12 }],
  },
  pinHead: {
    width: 40,
    height: 40,
    backgroundColor: COLORS.primary,
    borderRadius: 20,
    borderBottomRightRadius: 0,
    transform: [{ rotate: '45deg' }],
    borderWidth: 4,
    borderColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
    elevation: 8,
  },
  pinDot: {
    width: 12,
    height: 12,
    backgroundColor: '#FFFFFF',
    borderRadius: 6,
    transform: [{ rotate: '-45deg' }],
  },
  pinStem: {
    width: 4,
    height: 14,
    backgroundColor: COLORS.primary,
    marginTop: -6,
    borderBottomLeftRadius: 4,
    borderBottomRightRadius: 4,
    zIndex: 1,
  },
  pinShadow: {
    width: 20,
    height: 8,
    backgroundColor: 'rgba(0,0,0,0.2)',
    borderRadius: 10,
    marginTop: 2,
  },
  pinShadowSmall: {
    width: 10,
    height: 4,
    opacity: 0.5,
    marginTop: 14,
  },
  pulseRing: {
    position: 'absolute',
    bottom: 8,
    width: 80,
    height: 80,
    borderRadius: 40,
    borderWidth: 3,
    borderColor: COLORS.primary + '40',
    backgroundColor: COLORS.primary + '10',
  },

  // Recenter Button
  recenterBtn: {
    position: 'absolute',
    top: 16,
    right: 16,
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 5,
  },
  recenterBtnActive: {
    backgroundColor: '#FFFFFF',
  },
  recenterBtnInactive: {
    backgroundColor: '#F5F5F5',
    opacity: 0.8,
  },

  // Bottom Overlay
  bottomOverlay: {
    position: 'absolute',
    bottom: 16,
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  instructionCard: {
    backgroundColor: 'rgba(255,255,255,0.95)',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 25,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 3,
  },
  instructionText: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.text,
  },

  // Web Fallback
  webFallback: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#E8F5E9',
  },
  webPinContainer: {
    width: 60,
    height: 60,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  webPinOuter: {
    position: 'absolute',
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: COLORS.primary + '20',
  },
  webPin: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: COLORS.primary,
    borderWidth: 4,
    borderColor: '#FFFFFF',
  },
  webText: {
    fontSize: 18,
    fontWeight: '600',
    color: COLORS.text,
    marginBottom: 4,
  },
  webCoords: {
    fontSize: 14,
    color: COLORS.textSecondary,
    marginBottom: 12,
  },
  webNote: {
    fontSize: 12,
    color: COLORS.textSecondary,
    fontStyle: 'italic',
  },
});
