import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  SafeAreaView,
  ActivityIndicator,
  Alert,
  ScrollView,
} from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../../src/services/api';
import { COLORS, SIZES, REQUEST_STATUS } from '../../src/constants/theme';

export default function JobTrackingScreen() {
  const router = useRouter();
  const { jobId, requestId } = useLocalSearchParams();
  const [job, setJob] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchJobDetails();
    const interval = setInterval(fetchJobDetails, 5000);
    return () => clearInterval(interval);
  }, [jobId, requestId]);

  const fetchJobDetails = async () => {
    try {
      if (jobId) {
        const response = await api.get(`/jobs/${jobId}`);
        setJob(response.data);
      } else if (requestId) {
        // Fetch request and find associated job
        const requestRes = await api.get(`/requests/${requestId}`);
        const quotesRes = await api.get(`/requests/${requestId}/quotes`);
        const acceptedQuote = quotesRes.data.find((q: any) => q.status === 'accepted');
        
        if (acceptedQuote) {
          setJob({
            request: requestRes.data,
            quote: acceptedQuote,
            company_name: acceptedQuote.company_name,
            status: requestRes.data.status,
            payment_amount: acceptedQuote.price,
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
        <View style={styles.statusCard}>
          <View style={[styles.statusBadge, { backgroundColor: statusInfo.color + '20' }]}>
            <Text style={[styles.statusText, { color: statusInfo.color }]}>
              {statusInfo.label}
            </Text>
          </View>
          
          {job.status === 'accepted' && (
            <Text style={styles.statusMessage}>Your tow truck is on the way!</Text>
          )}
          {job.status === 'in_progress' && (
            <Text style={styles.statusMessage}>Service in progress</Text>
          )}
          {job.status === 'completed' && (
            <Text style={styles.statusMessage}>Service completed!</Text>
          )}
        </View>

        <View style={styles.companyCard}>
          <View style={styles.companyHeader}>
            <View style={styles.companyAvatar}>
              <Ionicons name="business" size={24} color={COLORS.primary} />
            </View>
            <View style={styles.companyInfo}>
              <Text style={styles.companyName}>
                {job.company?.business_name || job.company_name || 'Tow Company'}
              </Text>
              {job.quote && (
                <Text style={styles.etaText}>ETA: {job.quote.eta_minutes} mins</Text>
              )}
            </View>
          </View>
          
          <View style={styles.companyActions}>
            <TouchableOpacity style={styles.actionButton} onPress={openChat}>
              <Ionicons name="chatbubble-outline" size={20} color={COLORS.primary} />
              <Text style={styles.actionButtonText}>Chat</Text>
            </TouchableOpacity>
            <TouchableOpacity 
              style={styles.actionButton}
              onPress={() => Alert.alert('Call', 'Calling feature coming soon')}
            >
              <Ionicons name="call-outline" size={20} color={COLORS.primary} />
              <Text style={styles.actionButtonText}>Call</Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.mapPlaceholder}>
          <Ionicons name="map" size={60} color={COLORS.border} />
          <Text style={styles.mapPlaceholderText}>Live tracking coming soon</Text>
          <Text style={styles.mapPlaceholderSubtext}>
            Real-time location tracking will be available in the next update
          </Text>
        </View>

        <View style={styles.detailsCard}>
          <Text style={styles.detailsTitle}>Service Details</Text>
          
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Service</Text>
            <Text style={styles.detailValue}>
              {job.request?.service_type?.replace(/_/g, ' ').replace(/\b\w/g, (c: string) => c.toUpperCase()) || 'Tow Service'}
            </Text>
          </View>
          
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Price</Text>
            <Text style={styles.detailValue}>${job.payment_amount?.toFixed(2) || '0.00'}</Text>
          </View>
          
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Payment Status</Text>
            <Text style={[styles.detailValue, { color: COLORS.success }]}>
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
  statusMessage: {
    fontSize: SIZES.body1,
    color: COLORS.text,
    fontWeight: '500',
  },
  companyCard: {
    backgroundColor: COLORS.surface,
    marginHorizontal: SIZES.padding,
    marginBottom: SIZES.padding,
    padding: SIZES.padding,
    borderRadius: SIZES.radius,
  },
  companyHeader: {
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
    marginRight: 12,
  },
  companyInfo: {
    flex: 1,
  },
  companyName: {
    fontSize: SIZES.body1,
    fontWeight: '600',
    color: COLORS.text,
  },
  etaText: {
    fontSize: SIZES.body2,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  companyActions: {
    flexDirection: 'row',
    gap: 12,
  },
  actionButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.primaryLight + '20',
    paddingVertical: 12,
    borderRadius: SIZES.radius,
    gap: 8,
  },
  actionButtonText: {
    fontSize: SIZES.body2,
    fontWeight: '500',
    color: COLORS.primary,
  },
  mapPlaceholder: {
    backgroundColor: COLORS.surface,
    marginHorizontal: SIZES.padding,
    marginBottom: SIZES.padding,
    padding: SIZES.paddingLarge,
    borderRadius: SIZES.radius,
    alignItems: 'center',
    minHeight: 200,
    justifyContent: 'center',
  },
  mapPlaceholderText: {
    fontSize: SIZES.body1,
    fontWeight: '500',
    color: COLORS.textSecondary,
    marginTop: 12,
  },
  mapPlaceholderSubtext: {
    fontSize: SIZES.body3,
    color: COLORS.textLight,
    textAlign: 'center',
    marginTop: 4,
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
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  detailLabel: {
    fontSize: SIZES.body2,
    color: COLORS.textSecondary,
  },
  detailValue: {
    fontSize: SIZES.body2,
    fontWeight: '500',
    color: COLORS.text,
  },
  rateButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.primary,
    marginHorizontal: SIZES.padding,
    marginTop: SIZES.padding,
    height: SIZES.buttonHeight,
    borderRadius: SIZES.radius,
    gap: 8,
  },
  rateButtonText: {
    fontSize: SIZES.body1,
    fontWeight: '600',
    color: COLORS.white,
  },
});
