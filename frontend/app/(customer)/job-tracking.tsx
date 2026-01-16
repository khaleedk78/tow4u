import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  SafeAreaView,
  ActivityIndicator,
  Alert,
  Platform,
  Dimensions,
} from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import MapView, { Marker, Polyline, PROVIDER_GOOGLE } from 'react-native-maps';
import { api } from '@/src/services/api';
import { COLORS, SIZES, REQUEST_STATUS } from '@/src/constants/theme';

const { width } = Dimensions.get('window');

export default function JobTrackingScreen() {
  const router = useRouter();
  const { jobId, requestId } = useLocalSearchParams();
  const mapRef = useRef<MapView>(null);
  const [job, setJob] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [driverLocation, setDriverLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [pickupLocation, setPickupLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [destinationLocation, setDestinationLocation] = useState<{ lat: number; lng: number } | null>(null);

  useEffect(() => {
    fetchJobDetails();
    // Poll for updates every 3 seconds for real-time tracking
    const interval = setInterval(fetchJobDetails, 3000);
    return () => clearInterval(interval);
  }, [jobId, requestId]);

  const fetchJobDetails = async () => {
    try {
      let jobData = null;
      
      if (jobId) {
        const response = await api.get(`/jobs/${jobId}`);
        jobData = response.data;
      } else if (requestId) {
        const requestRes = await api.get(`/requests/${requestId}`);
        const quotesRes = await api.get(`/requests/${requestId}/quotes`);
        const acceptedQuote = quotesRes.data.find((q: any) => q.status === 'accepted');
        
        if (acceptedQuote) {
          // Try to find the job
          try {
            const jobsRes = await api.get('/customer/jobs');
            const relatedJob = jobsRes.data.find((j: any) => j.request_id === requestId);
            if (relatedJob) {
              jobData = relatedJob;
            }
          } catch (e) {
            // Fallback
          }
          
          if (!jobData) {
            jobData = {
              request: requestRes.data,
              quote: acceptedQuote,
              company_name: acceptedQuote.company_name,
              status: requestRes.data.status,
              payment_amount: acceptedQuote.price,
            };
          }
        }
      }
      
      if (jobData) {
        setJob(jobData);
        
        // Update driver location if available
        if (jobData.driver_location) {
          setDriverLocation({
            lat: jobData.driver_location.lat,
            lng: jobData.driver_location.lng,
          });
        }
        
        // Set pickup location
        const pickupLoc = jobData.request?.pickup_location || jobData.pickup_location;
        if (pickupLoc) {
          setPickupLocation({
            lat: pickupLoc.lat,
            lng: pickupLoc.lng,
          });
        }
        
        // Set destination if available
        const destLoc = jobData.request?.destination_location || jobData.destination_location;
        if (destLoc) {
          setDestinationLocation({
            lat: destLoc.lat,
            lng: destLoc.lng,
          });
        }
      }
    } catch (error) {
      console.error('Fetch job error:', error);
    } finally {
      setLoading(false);
    }
  };

  const fitMapToMarkers = () => {
    if (!mapRef.current) return;
    
    const coordinates = [];
    if (pickupLocation) coordinates.push({ latitude: pickupLocation.lat, longitude: pickupLocation.lng });
    if (driverLocation) coordinates.push({ latitude: driverLocation.lat, longitude: driverLocation.lng });
    if (destinationLocation) coordinates.push({ latitude: destinationLocation.lat, longitude: destinationLocation.lng });
    
    if (coordinates.length > 1) {
      mapRef.current.fitToCoordinates(coordinates, {
        edgePadding: { top: 80, right: 50, bottom: 80, left: 50 },
        animated: true,
      });
    }
  };

  const getStatusInfo = (status: string) => {
    return REQUEST_STATUS[status as keyof typeof REQUEST_STATUS] || {
      label: status,
      color: COLORS.textSecondary,
    };
  };

  const openChat = () => {
    if (job?.job_id) {
      router.push({
        pathname: '/(customer)/chat',
        params: { jobId: job.job_id },
      });
    } else {
      Alert.alert('Chat', 'Chat will be available once the job is confirmed.');
    }
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={COLORS.primary} />
        <Text style={styles.loadingText}>Loading job details...</Text>
      </SafeAreaView>
    );
  }

  if (!job) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.errorContainer}>
          <Ionicons name="alert-circle" size={60} color={COLORS.error} />
          <Text style={styles.errorText}>Job details not found</Text>
          <TouchableOpacity onPress={() => router.back()}>
            <Text style={styles.backLink}>Go Back</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  const statusInfo = getStatusInfo(job.status);
  
  // Default to Winnipeg if no coordinates
  const defaultRegion = {
    latitude: pickupLocation?.lat || 49.8951,
    longitude: pickupLocation?.lng || -97.1384,
    latitudeDelta: 0.05,
    longitudeDelta: 0.05,
  };

  return (
    <View style={styles.container}>
      {/* Map */}
      <MapView
        ref={mapRef}
        style={styles.map}
        provider={Platform.OS === 'android' ? PROVIDER_GOOGLE : undefined}
        initialRegion={defaultRegion}
        onMapReady={fitMapToMarkers}
        showsUserLocation
        showsMyLocationButton={false}
      >
        {/* Pickup Marker */}
        {pickupLocation && (
          <Marker
            coordinate={{
              latitude: pickupLocation.lat,
              longitude: pickupLocation.lng,
            }}
            title="Pickup Location"
            description="Your location"
          >
            <View style={styles.pickupMarker}>
              <Ionicons name="location" size={24} color={COLORS.success} />
            </View>
          </Marker>
        )}
        
        {/* Driver/Tow Truck Marker */}
        {driverLocation && (
          <Marker
            coordinate={{
              latitude: driverLocation.lat,
              longitude: driverLocation.lng,
            }}
            title="Tow Truck"
            description="Driver's current location"
          >
            <View style={styles.driverMarker}>
              <Ionicons name="car-sport" size={24} color={COLORS.white} />
            </View>
          </Marker>
        )}
        
        {/* Destination Marker */}
        {destinationLocation && (
          <Marker
            coordinate={{
              latitude: destinationLocation.lat,
              longitude: destinationLocation.lng,
            }}
            title="Destination"
            description="Drop-off location"
          >
            <View style={styles.destinationMarker}>
              <Ionicons name="flag" size={20} color={COLORS.white} />
            </View>
          </Marker>
        )}
        
        {/* Route line from driver to pickup */}
        {driverLocation && pickupLocation && job.status === 'accepted' && (
          <Polyline
            coordinates={[
              { latitude: driverLocation.lat, longitude: driverLocation.lng },
              { latitude: pickupLocation.lat, longitude: pickupLocation.lng },
            ]}
            strokeColor={COLORS.primary}
            strokeWidth={4}
            lineDashPattern={[10, 5]}
          />
        )}
        
        {/* Route line from pickup to destination when in progress */}
        {pickupLocation && destinationLocation && job.status === 'in_progress' && (
          <Polyline
            coordinates={[
              { latitude: pickupLocation.lat, longitude: pickupLocation.lng },
              { latitude: destinationLocation.lat, longitude: destinationLocation.lng },
            ]}
            strokeColor={COLORS.secondary}
            strokeWidth={4}
          />
        )}
      </MapView>
      
      {/* Back button overlay */}
      <SafeAreaView style={styles.headerOverlay}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={24} color={COLORS.text} />
        </TouchableOpacity>
        <TouchableOpacity onPress={fitMapToMarkers} style={styles.fitButton}>
          <Ionicons name="scan" size={24} color={COLORS.text} />
        </TouchableOpacity>
      </SafeAreaView>
      
      {/* Bottom sheet */}
      <View style={styles.bottomSheet}>
        {/* Status */}
        <View style={styles.statusRow}>
          <View style={[styles.statusBadge, { backgroundColor: statusInfo.color + '20' }]}>
            <View style={[styles.statusDot, { backgroundColor: statusInfo.color }]} />
            <Text style={[styles.statusText, { color: statusInfo.color }]}>
              {statusInfo.label}
            </Text>
          </View>
          
          {driverLocation ? (
            <View style={styles.liveIndicator}>
              <View style={styles.liveDot} />
              <Text style={styles.liveText}>LIVE</Text>
            </View>
          ) : (
            <Text style={styles.waitingText}>Waiting for driver...</Text>
          )}
        </View>
        
        {/* Company info */}
        <View style={styles.companyRow}>
          <View style={styles.companyAvatar}>
            <Ionicons name="car-sport" size={24} color={COLORS.primary} />
          </View>
          <View style={styles.companyInfo}>
            <Text style={styles.companyName}>
              {job.company?.business_name || job.company_name || 'Tow Company'}
            </Text>
            {job.quote?.eta_minutes && (
              <Text style={styles.etaText}>
                {job.status === 'accepted' ? `Arriving in ~${job.quote.eta_minutes} mins` : 'En route'}
              </Text>
            )}
          </View>
          <View style={styles.priceTag}>
            <Text style={styles.priceText}>${job.payment_amount?.toFixed(0) || '0'}</Text>
          </View>
        </View>
        
        {/* Action buttons */}
        <View style={styles.actionRow}>
          <TouchableOpacity style={styles.actionButton} onPress={openChat}>
            <Ionicons name="chatbubble" size={22} color={COLORS.primary} />
            <Text style={styles.actionText}>Message</Text>
          </TouchableOpacity>
          
          <TouchableOpacity 
            style={styles.actionButton}
            onPress={() => Alert.alert('Call', 'Calling driver...')}
          >
            <Ionicons name="call" size={22} color={COLORS.success} />
            <Text style={styles.actionText}>Call</Text>
          </TouchableOpacity>
          
          <TouchableOpacity 
            style={styles.actionButton}
            onPress={() => Alert.alert('Share', 'Share tracking link')}
          >
            <Ionicons name="share-social" size={22} color={COLORS.secondary} />
            <Text style={styles.actionText}>Share</Text>
          </TouchableOpacity>
        </View>
        
        {/* Service details */}
        <View style={styles.detailsRow}>
          <View style={styles.detailItem}>
            <Ionicons name="construct" size={16} color={COLORS.textSecondary} />
            <Text style={styles.detailText}>
              {job.request?.service_type?.replace(/_/g, ' ').replace(/\b\w/g, (c: string) => c.toUpperCase()) || 'Tow Service'}
            </Text>
          </View>
          <View style={styles.detailItem}>
            <Ionicons name="card" size={16} color={COLORS.success} />
            <Text style={[styles.detailText, { color: COLORS.success }]}>
              {job.payment_status === 'completed' ? 'Paid' : 'Authorized'}
            </Text>
          </View>
        </View>
        
        {job.status === 'completed' && (
          <TouchableOpacity
            style={styles.rateButton}
            onPress={() => Alert.alert('Rate Service', 'Rating feature coming soon!')}
          >
            <Ionicons name="star" size={20} color={COLORS.white} />
            <Text style={styles.rateButtonText}>Rate Your Experience</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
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
    marginTop: 12,
    fontSize: SIZES.body2,
    color: COLORS.textSecondary,
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  errorText: {
    fontSize: SIZES.body1,
    color: COLORS.text,
    marginTop: 16,
  },
  backLink: {
    fontSize: SIZES.body1,
    color: COLORS.primary,
    marginTop: 16,
  },
  map: {
    flex: 1,
  },
  headerOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: Platform.OS === 'ios' ? 50 : 16,
  },
  backButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.white,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: COLORS.black,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 4,
  },
  fitButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.white,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: COLORS.black,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 4,
  },
  pickupMarker: {
    backgroundColor: COLORS.white,
    padding: 8,
    borderRadius: 20,
    borderWidth: 2,
    borderColor: COLORS.success,
  },
  driverMarker: {
    backgroundColor: COLORS.primary,
    padding: 10,
    borderRadius: 24,
    borderWidth: 3,
    borderColor: COLORS.white,
    shadowColor: COLORS.black,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 5,
  },
  destinationMarker: {
    backgroundColor: COLORS.error,
    padding: 8,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: COLORS.white,
  },
  bottomSheet: {
    backgroundColor: COLORS.white,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: Platform.OS === 'ios' ? 34 : 20,
    shadowColor: COLORS.black,
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 10,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    gap: 6,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  statusText: {
    fontSize: SIZES.body3,
    fontWeight: '600',
  },
  liveIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.error,
  },
  liveText: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.error,
    letterSpacing: 1,
  },
  waitingText: {
    fontSize: SIZES.body3,
    color: COLORS.textSecondary,
  },
  companyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  companyAvatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: COLORS.primaryLight + '20',
    justifyContent: 'center',
    alignItems: 'center',
  },
  companyInfo: {
    flex: 1,
    marginLeft: 12,
  },
  companyName: {
    fontSize: SIZES.body1,
    fontWeight: '600',
    color: COLORS.text,
  },
  etaText: {
    fontSize: SIZES.body3,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  priceTag: {
    backgroundColor: COLORS.success + '15',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
  },
  priceText: {
    fontSize: SIZES.body1,
    fontWeight: '700',
    color: COLORS.success,
  },
  actionRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 16,
  },
  actionButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.background,
    paddingVertical: 12,
    borderRadius: 12,
    gap: 4,
  },
  actionText: {
    fontSize: SIZES.body3,
    fontWeight: '500',
    color: COLORS.text,
  },
  detailsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  detailItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  detailText: {
    fontSize: SIZES.body3,
    color: COLORS.textSecondary,
  },
  rateButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.primary,
    marginTop: 16,
    height: 48,
    borderRadius: 12,
    gap: 8,
  },
  rateButtonText: {
    fontSize: SIZES.body2,
    fontWeight: '600',
    color: COLORS.white,
  },
});
