import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  ScrollView,
  SafeAreaView,
  TextInput,
  Alert,
  ActivityIndicator,
  Image,
  Platform,
  KeyboardAvoidingView,
} from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import { api } from '@/src/services/api';
import { COLORS, SIZES, SERVICE_TYPES } from '@/src/constants/theme';

// Safe import - the context might not be available during initial load
let useAuth: any;
try {
  useAuth = require('@/src/context/AuthContext').useAuth;
} catch (e) {
  useAuth = () => ({ user: null, isAuthenticated: false, loading: true });
}

export default function NewRequestScreen() {
  const router = useRouter();
  
  // Safely use auth - might not be available during initial render
  let authState = { user: null, isAuthenticated: false, loading: true };
  try {
    authState = useAuth();
  } catch (e) {
    console.log('Auth context not available yet');
  }
  const { user, isAuthenticated, loading: authLoading } = authState;
  
  const params = useLocalSearchParams();
  const { serviceType, lat, lng, address } = params as {
    serviceType: string;
    lat: string;
    lng: string;
    address: string;
  };

  // Default to Winnipeg center if no location provided
  const defaultLat = 49.8951;
  const defaultLng = -97.1384;

  const [notes, setNotes] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [pickupAddress, setPickupAddress] = useState(address || '');
  const [pickupCoords, setPickupCoords] = useState({
    lat: lat && !isNaN(parseFloat(lat)) ? parseFloat(lat) : defaultLat,
    lng: lng && !isNaN(parseFloat(lng)) ? parseFloat(lng) : defaultLng,
  });
  const [destinationAddress, setDestinationAddress] = useState('');
  const [destinationCoords, setDestinationCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [loadingLocation, setLoadingLocation] = useState(false);
  const [locationError, setLocationError] = useState('');

  const serviceName = SERVICE_TYPES.find((s) => s.id === serviceType)?.label || serviceType || 'Service';
  const requiresDestination = serviceType === 'tow';

  // Redirect to login if not authenticated
  useEffect(() => {
    if (!authLoading && !isAuthenticated) {
      Alert.alert(
        'Login Required',
        'Please log in to submit a service request.',
        [{ text: 'OK', onPress: () => router.replace('/(auth)/welcome') }]
      );
    }
  }, [authLoading, isAuthenticated]);

  // Try to get location on mount, but don't block if it fails
  useEffect(() => {
    // Only auto-fetch if we're using default coords
    if (pickupCoords.lat === defaultLat && pickupCoords.lng === defaultLng && !address) {
      getCurrentLocation();
    }
  }, []);

  const getCurrentLocation = async () => {
    setLoadingLocation(true);
    setLocationError('');
    try {
      // For web, use native geolocation API
      if (Platform.OS === 'web' && navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
          async (position) => {
            const { latitude, longitude } = position.coords;
            setPickupCoords({ lat: latitude, lng: longitude });
            
            // Try to get address via reverse geocoding
            try {
              const [addr] = await Location.reverseGeocodeAsync({ latitude, longitude });
              if (addr) {
                const addressStr = `${addr.street || ''} ${addr.city || ''}, ${addr.region || ''}`.trim();
                setPickupAddress(addressStr || 'Location detected');
              } else {
                setPickupAddress('Location detected');
              }
            } catch (e) {
              setPickupAddress('Location detected');
            }
            setLoadingLocation(false);
          },
          (error) => {
            console.log('Geolocation error:', error.message);
            setLocationError('Could not get location. Using Winnipeg center.');
            setPickupAddress('Winnipeg, MB (default)');
            setLoadingLocation(false);
          },
          { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
        );
        return;
      }

      // For mobile, use expo-location
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setLocationError('Location permission denied. Using default location.');
        setPickupAddress('Winnipeg, MB (default)');
        setLoadingLocation(false);
        return;
      }

      const loc = await Location.getCurrentPositionAsync({});
      setPickupCoords({
        lat: loc.coords.latitude,
        lng: loc.coords.longitude,
      });

      // Get address
      try {
        const [addr] = await Location.reverseGeocodeAsync({
          latitude: loc.coords.latitude,
          longitude: loc.coords.longitude,
        });
        if (addr) {
          const addressStr = `${addr.street || ''} ${addr.city || ''}, ${addr.region || ''}`.trim();
          setPickupAddress(addressStr || 'Location detected');
        } else {
          setPickupAddress('Location detected');
        }
      } catch (e) {
        setPickupAddress('Location detected');
      }
    } catch (error: any) {
      console.error('Location error:', error);
      setLocationError('Could not get location. Using default.');
      setPickupAddress('Winnipeg, MB (default)');
    } finally {
      setLoadingLocation(false);
    }
  };

  const pickImage = async () => {
    if (photos.length >= 3) {
      Alert.alert('Limit Reached', 'You can only upload up to 3 photos.');
      return;
    }

    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission needed', 'Please grant photo library access.');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [4, 3],
      quality: 0.5,
      base64: true,
    });

    if (!result.canceled && result.assets[0].base64) {
      setPhotos([...photos, `data:image/jpeg;base64,${result.assets[0].base64}`]);
    }
  };

  const takePhoto = async () => {
    if (photos.length >= 3) {
      Alert.alert('Limit Reached', 'You can only upload up to 3 photos.');
      return;
    }

    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission needed', 'Please grant camera access.');
      return;
    }

    const result = await ImagePicker.launchCameraAsync({
      allowsEditing: true,
      aspect: [4, 3],
      quality: 0.5,
      base64: true,
    });

    if (!result.canceled && result.assets[0].base64) {
      setPhotos([...photos, `data:image/jpeg;base64,${result.assets[0].base64}`]);
    }
  };

  const removePhoto = (index: number) => {
    setPhotos(photos.filter((_, i) => i !== index));
  };

  const handleSubmit = async () => {
    console.log('Submit pressed');
    console.log('Coords:', pickupCoords);
    console.log('Service type:', serviceType);
    
    // Validate we have coordinates
    if (!pickupCoords.lat || !pickupCoords.lng) {
      Alert.alert('Error', 'Location not available. Please try getting your location again.');
      return;
    }

    if (requiresDestination && !destinationCoords) {
      Alert.alert('Error', 'Please enter a destination for tow service.');
      return;
    }

    if (!serviceType) {
      Alert.alert('Error', 'Service type is required. Please go back and select a service.');
      return;
    }

    setSubmitting(true);
    try {
      const requestData = {
        service_type: serviceType,
        pickup_location: {
          lat: pickupCoords.lat,
          lng: pickupCoords.lng,
          address: pickupAddress || 'Winnipeg, MB',
        },
        destination_location: destinationCoords ? {
          lat: destinationCoords.lat,
          lng: destinationCoords.lng,
          address: destinationAddress || 'Destination',
        } : null,
        notes: notes || null,
        photos: photos,
      };

      console.log('Submitting request:', JSON.stringify(requestData));
      const response = await api.post('/requests', requestData);
      console.log('Request submitted successfully:', response.data);
      
      Alert.alert(
        'Request Submitted!',
        'Your request has been sent to nearby tow companies. You will receive quotes shortly.',
        [
          {
            text: 'View Request',
            onPress: () => router.replace({
              pathname: '/(customer)/request-details',
              params: { requestId: response.data.request_id },
            }),
          },
        ]
      );
    } catch (error: any) {
      console.error('Submit error:', error);
      console.error('Error response:', error.response?.data);
      const errorMessage = error.response?.data?.detail || 'Failed to submit request. Please try again.';
      Alert.alert('Error', errorMessage);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
      >
        <View style={styles.header}>
          <Pressable onPress={() => router.back()} style={styles.backButton}>
            <Ionicons name="arrow-back" size={24} color={COLORS.text} />
          </Pressable>
          <Text style={styles.headerTitle}>New Request</Text>
          <View style={{ width: 40 }} />
        </View>

        <ScrollView style={styles.scrollView} showsVerticalScrollIndicator={false}>
          <View style={styles.serviceCard}>
            <Ionicons name="construct" size={24} color={COLORS.primary} />
            <View style={styles.serviceInfo}>
              <Text style={styles.serviceLabel}>Service Type</Text>
              <Text style={styles.serviceName}>{serviceName}</Text>
            </View>
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Pickup Location</Text>
            {loadingLocation ? (
              <View style={styles.locationCard}>
                <ActivityIndicator size="small" color={COLORS.primary} />
                <Text style={styles.locationText}>Getting your location...</Text>
              </View>
            ) : (
              <Pressable 
                style={({ pressed }) => [
                  styles.locationCard,
                  pressed && { opacity: 0.7 }
                ]} 
                onPress={() => {
                  console.log('Location refresh pressed');
                  getCurrentLocation();
                }}
              >
                <Ionicons name="location" size={20} color={COLORS.primary} />
                <Text style={styles.locationText} numberOfLines={2}>
                  {pickupAddress || (pickupCoords.lat ? 'Location detected' : 'Tap to get location')}
                </Text>
                <Ionicons name="refresh" size={18} color={COLORS.textSecondary} />
              </Pressable>
            )}
            {locationError ? (
              <Text style={styles.locationError}>{locationError}</Text>
            ) : null}
          </View>

          {requiresDestination && (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Destination *</Text>
              <TextInput
                style={styles.input}
                placeholder="Enter destination address"
                placeholderTextColor={COLORS.textLight}
                value={destinationAddress}
                onChangeText={setDestinationAddress}
              />
              <Pressable
                style={styles.setLocationButton}
                onPress={async () => {
                  // For MVP, we'll use a simple geocoding approach
                  // In production, integrate Google Places API
                  if (destinationAddress) {
                    // Simulate setting coords (in production, use geocoding)
                    setDestinationCoords({ lat: 49.8951, lng: -97.1384 });
                    Alert.alert('Location Set', 'Destination has been set.');
                  }
                }}
              >
                <Text style={styles.setLocationText}>Confirm Destination</Text>
              </Pressable>
            </View>
          )}

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Additional Notes</Text>
            <TextInput
              style={[styles.input, styles.textArea]}
              placeholder="Describe your situation (optional)"
              placeholderTextColor={COLORS.textLight}
              value={notes}
              onChangeText={setNotes}
              multiline
              numberOfLines={4}
              textAlignVertical="top"
            />
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Photos (Optional)</Text>
            <Text style={styles.sectionSubtitle}>
              Add photos of your vehicle or situation
            </Text>
            
            <View style={styles.photosContainer}>
              {photos.map((photo, index) => (
                <View key={index} style={styles.photoWrapper}>
                  <Image source={{ uri: photo }} style={styles.photo} />
                  <Pressable
                    style={styles.removePhotoButton}
                    onPress={() => removePhoto(index)}
                  >
                    <Ionicons name="close-circle" size={24} color={COLORS.error} />
                  </Pressable>
                </View>
              ))}
              
              {photos.length < 3 && (
                <View style={styles.addPhotoButtons}>
                  <Pressable style={styles.addPhotoButton} onPress={takePhoto}>
                    <Ionicons name="camera" size={24} color={COLORS.primary} />
                    <Text style={styles.addPhotoText}>Camera</Text>
                  </Pressable>
                  <Pressable style={styles.addPhotoButton} onPress={pickImage}>
                    <Ionicons name="images" size={24} color={COLORS.primary} />
                    <Text style={styles.addPhotoText}>Gallery</Text>
                  </Pressable>
                </View>
              )}
            </View>
          </View>
        </ScrollView>

        <View style={styles.footer}>
          <Pressable
            style={({ pressed }) => [
              styles.submitButton, 
              submitting && styles.submitButtonDisabled,
              pressed && styles.submitButtonPressed
            ]}
            onPress={() => {
              console.log('Submit button pressed!');
              handleSubmit();
            }}
            disabled={submitting}
          >
            {submitting ? (
              <ActivityIndicator color={COLORS.white} />
            ) : (
              <>
                <Ionicons name="send" size={20} color={COLORS.white} />
                <Text style={styles.submitButtonText}>Submit Request</Text>
              </>
            )}
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SIZES.padding,
    paddingVertical: 12,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  backButton: {
    width: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: SIZES.h4,
    fontWeight: '600',
    color: COLORS.text,
  },
  scrollView: {
    flex: 1,
  },
  serviceCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.primaryLight + '20',
    margin: SIZES.padding,
    padding: SIZES.padding,
    borderRadius: SIZES.radius,
  },
  serviceInfo: {
    marginLeft: 12,
  },
  serviceLabel: {
    fontSize: SIZES.body3,
    color: COLORS.textSecondary,
  },
  serviceName: {
    fontSize: SIZES.body1,
    fontWeight: '600',
    color: COLORS.primary,
  },
  section: {
    paddingHorizontal: SIZES.padding,
    marginBottom: 20,
  },
  sectionTitle: {
    fontSize: SIZES.body1,
    fontWeight: '600',
    color: COLORS.text,
    marginBottom: 8,
  },
  sectionSubtitle: {
    fontSize: SIZES.body3,
    color: COLORS.textSecondary,
    marginBottom: 12,
  },
  locationCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    padding: SIZES.padding,
    borderRadius: SIZES.radius,
    borderWidth: 1,
    borderColor: COLORS.border,
    cursor: 'pointer',
  },
  locationText: {
    flex: 1,
    fontSize: SIZES.body2,
    color: COLORS.text,
    marginLeft: 12,
  },
  locationError: {
    fontSize: SIZES.body3,
    color: COLORS.warning,
    marginTop: 8,
  },
  input: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: SIZES.radius,
    padding: SIZES.padding,
    fontSize: SIZES.body2,
    color: COLORS.text,
  },
  textArea: {
    minHeight: 100,
  },
  setLocationButton: {
    alignSelf: 'flex-start',
    marginTop: 8,
  },
  setLocationText: {
    fontSize: SIZES.body2,
    color: COLORS.primary,
    fontWeight: '500',
  },
  photosContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  photoWrapper: {
    position: 'relative',
  },
  photo: {
    width: 100,
    height: 100,
    borderRadius: SIZES.radius,
  },
  removePhotoButton: {
    position: 'absolute',
    top: -8,
    right: -8,
    backgroundColor: COLORS.white,
    borderRadius: 12,
  },
  addPhotoButtons: {
    flexDirection: 'row',
    gap: 12,
  },
  addPhotoButton: {
    width: 100,
    height: 100,
    borderRadius: SIZES.radius,
    borderWidth: 2,
    borderColor: COLORS.border,
    borderStyle: 'dashed',
    justifyContent: 'center',
    alignItems: 'center',
  },
  addPhotoText: {
    fontSize: SIZES.body3,
    color: COLORS.primary,
    marginTop: 4,
  },
  footer: {
    padding: SIZES.padding,
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  submitButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.primary,
    height: SIZES.buttonHeight,
    borderRadius: SIZES.radius,
    gap: 8,
    cursor: 'pointer',
  },
  submitButtonDisabled: {
    opacity: 0.6,
    cursor: 'not-allowed',
  },
  submitButtonPressed: {
    opacity: 0.8,
    transform: [{ scale: 0.98 }],
  },
  submitButtonText: {
    fontSize: SIZES.body1,
    fontWeight: '600',
    color: COLORS.white,
  },
});
