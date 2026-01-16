import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  SafeAreaView,
  ActivityIndicator,
  Alert,
  Platform,
  ScrollView,
} from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { api } from '@/src/services/api';
import { COLORS, SIZES, REQUEST_STATUS } from '@/src/constants/theme';

// Conditional import for MapView (mobile only)
let MapView: any = null;
let Marker: any = null;
if (Platform.OS !== 'web') {
  const RNMaps = require('react-native-maps');
  MapView = RNMaps.default;
  Marker = RNMaps.Marker;
}

export default function JobTrackingScreen() {
  const router = useRouter();
  const { jobId, requestId } = useLocalSearchParams();
  const [job, setJob] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [driverLocation, setDriverLocation] = useState<{ lat: number; lng: number } | null>(null);

  useEffect(() => {
    fetchJobDetails();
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
          try {
            const jobsRes = await api.get('/customer/jobs');
            const relatedJob = jobsRes.data.find((j: any) => j.request_id === requestId);
            if (relatedJob) {
              jobData = relatedJob;
            }
          } catch (e) {}
          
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
        if (jobData.driver_location) {
          setDriverLocation({
            lat: jobData.driver_location.lat,
            lng: jobData.driver_location.lng,
          });
        }
      }
    } catch (error) {
      console.error('Fetch job error:', error);
    } finally {
      setLoading(false);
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

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={24} color={COLORS.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Track Your Help</Text>
        <TouchableOpacity onPress={openChat} style={styles.chatButton}>
          <Ionicons name="chatbubble" size={24} color={COLORS.primary} />
        </TouchableOpacity>
      </View>

      <ScrollView style={styles.content}>
        {/* Map Area - Mobile only with real map, Web gets placeholder */}
        <View style={styles.mapArea}>
          {Platform.OS !== 'web' && MapView && driverLocation && job?.request?.pickup_location ? (
            <MapView
              style={styles.map}
              initialRegion={{
                latitude: job.request.pickup_location.lat,
                longitude: job.request.pickup_location.lng,
                latitudeDelta: 0.05,
                longitudeDelta: 0.05,
              }}
              region={
                driverLocation
                  ? {
                      latitude: driverLocation.lat,
                      longitude: driverLocation.lng,
                      latitudeDelta: 0.05,
                      longitudeDelta: 0.05,
                    }
                  : undefined
              }
            >
              {/* Customer Location Marker */}
              <Marker
                coordinate={{
                  latitude: job.request.pickup_location.lat,
                  longitude: job.request.pickup_location.lng,
                }}
                title="Your Location"
                description="Pickup location"
              >
                <View style={styles.customerMarker}>
                  <Ionicons name="person" size={20} color={COLORS.white} />
                </View>
              </Marker>

              {/* Driver Location Marker */}
              {driverLocation && (
                <Marker
                  coordinate={{
                    latitude: driverLocation.lat,
                    longitude: driverLocation.lng,
                  }}
                  title="Driver Location"
                  description="Your driver"
                >
                  <View style={styles.driverMarker}>
                    <Ionicons name="car-sport" size={24} color={COLORS.white} />
                  </View>
                </Marker>
              )}
            </MapView>
          ) : (
            <View style={styles.mapContent}>
              {driverLocation ? (
                <>
                  <View style={styles.driverMarkerLarge}>
                    <Ionicons name="car-sport" size={40} color={COLORS.white} />
                  </View>
                  <View style={styles.liveIndicator}>
                    <View style={styles.liveDot} />
                    <Text style={styles.liveText}>LIVE TRACKING</Text>
                  </View>
                  <Text style={styles.locationText}>
                    Driver Location: {driverLocation.lat.toFixed(4)}, {driverLocation.lng.toFixed(4)}
                  </Text>
                  {Platform.OS === 'web' && (
                    <Text style={styles.mobileHint}>
                      📱 Open on mobile app for interactive map view
                    </Text>
                  )}
                </>
              ) : (
                <>
                  <Ionicons name="navigate-circle" size={60} color={COLORS.primary} />
                  <Text style={styles.waitingText}>Waiting for driver location...</Text>
                  <Text style={styles.waitingSubtext}>Location updates will appear here</Text>
                </>
              )}
            </View>
          )}
        </View>

        {/* Status Card */}
        <View style={styles.statusCard}>
          <View style={styles.statusRow}>
            <View style={[styles.statusBadge, { backgroundColor: statusInfo.color + '20' }]}>
              <View style={[styles.statusDot, { backgroundColor: statusInfo.color }]} />
              <Text style={[styles.statusText, { color: statusInfo.color }]}>
                {statusInfo.label}
              </Text>
            </View>
          </View>
          
          {job.status === 'accepted' && (
            <Text style={styles.statusMessage}>🚗 Your tow truck is on the way!</Text>
          )}
          {job.status === 'in_progress' && (
            <Text style={styles.statusMessage}>🔧 Service in progress</Text>
          )}
          {job.status === 'completed' && (
            <Text style={styles.statusMessage}>✅ Service completed!</Text>
          )}
        </View>

        {/* Company Info */}
        <View style={styles.companyCard}>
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
                  {job.status === 'accepted' ? `ETA: ~${job.quote.eta_minutes} mins` : 'En route'}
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
              <Ionicons name="chatbubble" size={20} color={COLORS.primary} />
              <Text style={styles.actionText}>Message</Text>
            </TouchableOpacity>
            
            <TouchableOpacity 
              style={styles.actionButton}
              onPress={() => Alert.alert('Call', 'Calling driver...')}
            >
              <Ionicons name="call" size={20} color={COLORS.success} />
              <Text style={styles.actionText}>Call</Text>
            </TouchableOpacity>
            
            <TouchableOpacity 
              style={styles.actionButton}
              onPress={() => Alert.alert('Share', 'Share tracking link')}
            >
              <Ionicons name="share-social" size={20} color={COLORS.secondary} />
              <Text style={styles.actionText}>Share</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Location Details */}
        <View style={styles.detailsCard}>
          <Text style={styles.detailsTitle}>Trip Details</Text>
          
          <View style={styles.locationRow}>
            <View style={styles.locationDot}>
              <Ionicons name="location" size={16} color={COLORS.success} />
            </View>
            <View style={styles.locationInfo}>
              <Text style={styles.locationLabel}>Pickup</Text>
              <Text style={styles.locationAddress}>
                {job.request?.pickup_location?.address || 'Your location'}
              </Text>
            </View>
          </View>
          
          {job.request?.destination_location && (
            <>
              <View style={styles.locationLine} />
              <View style={styles.locationRow}>
                <View style={styles.locationDot}>
                  <Ionicons name="flag" size={16} color={COLORS.error} />
                </View>
                <View style={styles.locationInfo}>
                  <Text style={styles.locationLabel}>Destination</Text>
                  <Text style={styles.locationAddress}>
                    {job.request.destination_location.address || 'Destination'}
                  </Text>
                </View>
              </View>
            </>
          )}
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

        <View style={{ height: 40 }} />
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
  chatButton: {
    width: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
  content: {
    flex: 1,
  },
  mapArea: {
    backgroundColor: COLORS.primaryLight + '10',
    margin: SIZES.padding,
    borderRadius: SIZES.radius,
    height: 300,
    overflow: 'hidden',
    justifyContent: 'center',
    alignItems: 'center',
  },
  mapContent: {
    alignItems: 'center',
  },
  driverMarkerLarge: {
    backgroundColor: COLORS.primary,
    width: 80,
    height: 80,
    borderRadius: 40,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 6,
  },
  liveIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.error + '20',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    marginBottom: 8,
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
  locationText: {
    fontSize: SIZES.body3,
    color: COLORS.textSecondary,
  },
  waitingText: {
    fontSize: SIZES.body1,
    fontWeight: '600',
    color: COLORS.text,
    marginTop: 12,
  },
  waitingSubtext: {
    fontSize: SIZES.body3,
    color: COLORS.textSecondary,
    marginTop: 4,
  },
  statusCard: {
    backgroundColor: COLORS.surface,
    marginHorizontal: SIZES.padding,
    marginBottom: SIZES.padding,
    padding: SIZES.padding,
    borderRadius: SIZES.radius,
    alignItems: 'center',
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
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
  statusMessage: {
    fontSize: SIZES.body1,
    fontWeight: '500',
    color: COLORS.text,
  },
  companyCard: {
    backgroundColor: COLORS.surface,
    marginHorizontal: SIZES.padding,
    marginBottom: SIZES.padding,
    padding: SIZES.padding,
    borderRadius: SIZES.radius,
  },
  companyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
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
  detailsCard: {
    backgroundColor: COLORS.surface,
    marginHorizontal: SIZES.padding,
    padding: SIZES.padding,
    borderRadius: SIZES.radius,
  },
  detailsTitle: {
    fontSize: SIZES.body1,
    fontWeight: '600',
    color: COLORS.text,
    marginBottom: 16,
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  locationDot: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: COLORS.background,
    justifyContent: 'center',
    alignItems: 'center',
  },
  locationInfo: {
    flex: 1,
    marginLeft: 12,
  },
  locationLabel: {
    fontSize: SIZES.body3,
    color: COLORS.textSecondary,
    marginBottom: 2,
  },
  locationAddress: {
    fontSize: SIZES.body2,
    color: COLORS.text,
  },
  locationLine: {
    width: 2,
    height: 20,
    backgroundColor: COLORS.border,
    marginLeft: 15,
    marginVertical: 4,
  },
  rateButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.primary,
    marginHorizontal: SIZES.padding,
    marginTop: SIZES.padding,
    height: 48,
    borderRadius: 12,
    gap: 8,
  },
  rateButtonText: {
    fontSize: SIZES.body2,
    fontWeight: '600',
    color: COLORS.white,
  },
  // Map styles
  map: {
    width: '100%',
    height: '100%',
    borderRadius: SIZES.radius,
  },
  customerMarker: {
    backgroundColor: COLORS.success,
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 3,
    borderColor: COLORS.white,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 5,
  },
  driverMarker: {
    backgroundColor: COLORS.primary,
    width: 48,
    height: 48,
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 3,
    borderColor: COLORS.white,
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.5,
    shadowRadius: 6,
    elevation: 8,
  },
  mobileHint: {
    fontSize: SIZES.body3,
    color: COLORS.textSecondary,
    marginTop: 12,
    fontStyle: 'italic',
    textAlign: 'center',
  },
});
