import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  SafeAreaView,
  ScrollView,
  ActivityIndicator,
  Alert,
  Platform,
} from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { api } from '@/src/services/api';
import { COLORS, SIZES, REQUEST_STATUS, SERVICE_TYPES } from '@/src/constants/theme';

export default function DriverJobDetailsScreen() {
  const router = useRouter();
  const { jobId } = useLocalSearchParams();
  const [job, setJob] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [trackingLocation, setTrackingLocation] = useState(false);
  const locationIntervalRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    fetchJobDetails();
    const interval = setInterval(fetchJobDetails, 10000);
    return () => {
      clearInterval(interval);
      if (locationIntervalRef.current) {
        clearInterval(locationIntervalRef.current);
      }
    };
  }, [jobId]);

  // Start location tracking when job is in progress
  useEffect(() => {
    if (job?.status === 'in_progress' || job?.status === 'accepted') {
      startLocationTracking();
    } else {
      stopLocationTracking();
    }
    
    return () => stopLocationTracking();
  }, [job?.status]);

  const startLocationTracking = async () => {
    if (trackingLocation) return;
    
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        console.log('Location permission denied');
        return;
      }
      
      setTrackingLocation(true);
      console.log('[Location Tracking] Started for job:', jobId);
      
      // Send location immediately
      sendLocationUpdate();
      
      // Then send every 10 seconds
      locationIntervalRef.current = setInterval(sendLocationUpdate, 10000);
    } catch (error) {
      console.error('Failed to start location tracking:', error);
    }
  };

  const stopLocationTracking = () => {
    if (locationIntervalRef.current) {
      clearInterval(locationIntervalRef.current);
      locationIntervalRef.current = null;
    }
    setTrackingLocation(false);
    console.log('[Location Tracking] Stopped');
  };

  const sendLocationUpdate = async () => {
    try {
      const location = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });
      
      console.log('[Location] Sending update:', location.coords.latitude, location.coords.longitude);
      
      await api.put(`/jobs/${jobId}/location`, {
        lat: location.coords.latitude,
        lng: location.coords.longitude,
      });
    } catch (error) {
      console.error('Failed to send location update:', error);
    }
  };

export default function DriverJobDetailsScreen() {
  const router = useRouter();
  const { jobId } = useLocalSearchParams();
  const [job, setJob] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);

  useEffect(() => {
    fetchJobDetails();
    const interval = setInterval(fetchJobDetails, 10000);
    return () => clearInterval(interval);
  }, [jobId]);

  const fetchJobDetails = async () => {
    try {
      const response = await api.get(`/jobs/${jobId}`);
      setJob(response.data);
    } catch (error) {
      console.error('Fetch job error:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleStartJob = async () => {
    setProcessing(true);
    try {
      await api.put(`/jobs/${jobId}/start`);
      Alert.alert('Job Started', 'Navigate to the pickup location.');
      fetchJobDetails();
    } catch (error: any) {
      Alert.alert('Error', error.response?.data?.detail || 'Failed to start job');
    } finally {
      setProcessing(false);
    }
  };

  const handleCompleteJob = async () => {
    setProcessing(true);
    try {
      await api.put(`/jobs/${jobId}/complete`);
      Alert.alert('Job Completed!', 'Payment will be processed.');
      fetchJobDetails();
    } catch (error: any) {
      Alert.alert('Error', error.response?.data?.detail || 'Failed to complete job');
    } finally {
      setProcessing(false);
    }
  };

  const getServiceLabel = (serviceType: string) => {
    const service = SERVICE_TYPES.find((s) => s.id === serviceType);
    return service?.label || serviceType;
  };

  const getStatusInfo = (status: string) => {
    return REQUEST_STATUS[status as keyof typeof REQUEST_STATUS] || {
      label: status,
      color: COLORS.textSecondary,
    };
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </SafeAreaView>
    );
  }

  if (!job) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.errorContainer}>
          <Ionicons name="alert-circle" size={60} color={COLORS.error} />
          <Text style={styles.errorText}>Job not found</Text>
        </View>
      </SafeAreaView>
    );
  }

  const statusInfo = getStatusInfo(job.status);

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={24} color={COLORS.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Job Details</Text>
        <TouchableOpacity
          onPress={() => router.push({
            pathname: '/(driver)/chat',
            params: { jobId: job.job_id },
          })}
        >
          <Ionicons name="chatbubble" size={24} color={COLORS.primary} />
        </TouchableOpacity>
      </View>

      <ScrollView style={styles.content}>
        <View style={styles.statusCard}>
          <View style={[styles.statusBadge, { backgroundColor: statusInfo.color + '20' }]}>
            <Text style={[styles.statusText, { color: statusInfo.color }]}>
              {statusInfo.label}
            </Text>
          </View>
          <Text style={styles.serviceType}>
            {job.request ? getServiceLabel(job.request.service_type) : 'Service'}
          </Text>
          
          {/* Location tracking indicator */}
          {trackingLocation && (
            <View style={styles.trackingIndicator}>
              <View style={styles.trackingDot} />
              <Text style={styles.trackingText}>Sharing your location with customer</Text>
            </View>
          )}
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Customer</Text>
          <View style={styles.infoCard}>
            <View style={styles.infoRow}>
              <Ionicons name="person" size={18} color={COLORS.textSecondary} />
              <Text style={styles.infoText}>{job.request?.customer_name || 'Customer'}</Text>
            </View>
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Pickup Location</Text>
          <View style={styles.infoCard}>
            <View style={styles.infoRow}>
              <Ionicons name="location" size={18} color={COLORS.primary} />
              <Text style={styles.infoText}>
                {job.request?.pickup_location?.address || 'Location set'}
              </Text>
            </View>
            <TouchableOpacity
              style={styles.navigateButton}
              onPress={() => Alert.alert('Navigation', 'Opening maps for navigation')}
            >
              <Ionicons name="navigate" size={18} color={COLORS.white} />
              <Text style={styles.navigateButtonText}>Navigate</Text>
            </TouchableOpacity>
          </View>
        </View>

        {job.request?.destination_location && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Destination</Text>
            <View style={styles.infoCard}>
              <View style={styles.infoRow}>
                <Ionicons name="flag" size={18} color={COLORS.success} />
                <Text style={styles.infoText}>
                  {job.request.destination_location.address || 'Destination set'}
                </Text>
              </View>
            </View>
          </View>
        )}

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Payment</Text>
          <View style={styles.infoCard}>
            <View style={styles.paymentRow}>
              <Text style={styles.paymentLabel}>Service Amount</Text>
              <Text style={styles.paymentValue}>${job.payment_amount?.toFixed(2)}</Text>
            </View>
            <View style={styles.paymentRow}>
              <Text style={styles.paymentLabel}>Platform Fee</Text>
              <Text style={styles.paymentFee}>-${job.platform_commission?.toFixed(2)}</Text>
            </View>
            <View style={[styles.paymentRow, styles.paymentTotal]}>
              <Text style={styles.paymentTotalLabel}>Your Earnings</Text>
              <Text style={styles.paymentTotalValue}>
                ${(job.payment_amount - job.platform_commission).toFixed(2)}
              </Text>
            </View>
          </View>
        </View>

        {job.request?.notes && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Notes</Text>
            <View style={styles.infoCard}>
              <Text style={styles.notesText}>{job.request.notes}</Text>
            </View>
          </View>
        )}
      </ScrollView>

      <View style={styles.footer}>
        {job.status === 'accepted' && (
          <TouchableOpacity
            style={styles.actionButton}
            onPress={handleStartJob}
            disabled={processing}
          >
            {processing ? (
              <ActivityIndicator color={COLORS.white} />
            ) : (
              <>
                <Ionicons name="play" size={20} color={COLORS.white} />
                <Text style={styles.actionButtonText}>Start Job</Text>
              </>
            )}
          </TouchableOpacity>
        )}

        {job.status === 'in_progress' && (
          <TouchableOpacity
            style={[styles.actionButton, styles.completeButton]}
            onPress={handleCompleteJob}
            disabled={processing}
          >
            {processing ? (
              <ActivityIndicator color={COLORS.white} />
            ) : (
              <>
                <Ionicons name="checkmark-circle" size={20} color={COLORS.white} />
                <Text style={styles.actionButtonText}>Complete Job</Text>
              </>
            )}
          </TouchableOpacity>
        )}

        {job.status === 'completed' && (
          <View style={styles.completedBanner}>
            <Ionicons name="checkmark-circle" size={24} color={COLORS.success} />
            <Text style={styles.completedText}>Job Completed</Text>
          </View>
        )}
      </View>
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
  content: {
    flex: 1,
  },
  statusCard: {
    backgroundColor: COLORS.surface,
    margin: SIZES.padding,
    padding: SIZES.padding,
    borderRadius: SIZES.radius,
    alignItems: 'center',
  },
  statusBadge: {
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: 16,
    marginBottom: 8,
  },
  statusText: {
    fontSize: SIZES.body2,
    fontWeight: '600',
  },
  serviceType: {
    fontSize: SIZES.h3,
    fontWeight: 'bold',
    color: COLORS.text,
  },
  trackingIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 12,
    backgroundColor: COLORS.success + '15',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
  },
  trackingDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.success,
    marginRight: 8,
  },
  trackingText: {
    fontSize: SIZES.body3,
    color: COLORS.success,
    fontWeight: '500',
  },
  section: {
    paddingHorizontal: SIZES.padding,
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: SIZES.body2,
    fontWeight: '600',
    color: COLORS.textSecondary,
    marginBottom: 8,
  },
  infoCard: {
    backgroundColor: COLORS.surface,
    padding: SIZES.padding,
    borderRadius: SIZES.radius,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  infoText: {
    flex: 1,
    fontSize: SIZES.body2,
    color: COLORS.text,
    marginLeft: 12,
  },
  navigateButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.primary,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: SIZES.radius,
    marginTop: 12,
    alignSelf: 'flex-start',
  },
  navigateButtonText: {
    fontSize: SIZES.body2,
    fontWeight: '600',
    color: COLORS.white,
    marginLeft: 8,
  },
  paymentRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
  },
  paymentLabel: {
    fontSize: SIZES.body2,
    color: COLORS.textSecondary,
  },
  paymentValue: {
    fontSize: SIZES.body2,
    color: COLORS.text,
  },
  paymentFee: {
    fontSize: SIZES.body2,
    color: COLORS.error,
  },
  paymentTotal: {
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    marginTop: 8,
    paddingTop: 12,
  },
  paymentTotalLabel: {
    fontSize: SIZES.body1,
    fontWeight: '600',
    color: COLORS.text,
  },
  paymentTotalValue: {
    fontSize: SIZES.body1,
    fontWeight: 'bold',
    color: COLORS.success,
  },
  notesText: {
    fontSize: SIZES.body2,
    color: COLORS.textSecondary,
    fontStyle: 'italic',
  },
  footer: {
    padding: SIZES.padding,
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.primary,
    height: SIZES.buttonHeight,
    borderRadius: SIZES.radius,
    gap: 8,
  },
  completeButton: {
    backgroundColor: COLORS.success,
  },
  actionButtonText: {
    fontSize: SIZES.body1,
    fontWeight: '600',
    color: COLORS.white,
  },
  completedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
  },
  completedText: {
    fontSize: SIZES.body1,
    fontWeight: '600',
    color: COLORS.success,
    marginLeft: 8,
  },
});
