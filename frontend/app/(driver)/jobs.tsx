import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  SafeAreaView,
  RefreshControl,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { api } from '@/src/services/api';
import { COLORS, SIZES, REQUEST_STATUS, SERVICE_TYPES } from '@/src/constants/theme';
import { BrandHeader } from '@/src/components/BrandHeader';

interface Job {
  job_id: string;
  status: string;
  payment_amount: number;
  created_at: string;
  request?: {
    service_type: string;
    customer_name: string;
    pickup_location: { address?: string };
  };
}

export default function DriverJobsScreen() {
  const router = useRouter();
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<string>('all');
  const [processingJob, setProcessingJob] = useState<string | null>(null);

  useEffect(() => {
    fetchJobs();
  }, []);

  const fetchJobs = async () => {
    try {
      const response = await api.get('/driver/jobs');
      setJobs(response.data);
    } catch (error) {
      console.error('Fetch jobs error:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fetchJobs();
  }, []);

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

  const handleStartJob = async (jobId: string) => {
    Alert.alert(
      'Start Job',
      'Are you ready to start this job?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Start',
          onPress: async () => {
            setProcessingJob(jobId);
            try {
              await api.put(`/jobs/${jobId}/start`);
              Alert.alert('Job Started', 'Navigate to the pickup location.');
              fetchJobs();
            } catch (error: any) {
              Alert.alert('Error', error.response?.data?.detail || 'Failed to start job');
            } finally {
              setProcessingJob(null);
            }
          },
        },
      ]
    );
  };

  const handleCompleteJob = async (jobId: string) => {
    Alert.alert(
      'Complete Job',
      'Have you finished this job?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Complete',
          onPress: async () => {
            setProcessingJob(jobId);
            try {
              await api.put(`/jobs/${jobId}/complete`);
              Alert.alert('Job Completed!', 'Payment will be processed.');
              fetchJobs();
            } catch (error: any) {
              Alert.alert('Error', error.response?.data?.detail || 'Failed to complete job');
            } finally {
              setProcessingJob(null);
            }
          },
        },
      ]
    );
  };

  const filteredJobs = jobs.filter((job) => {
    if (filter === 'all') return true;
    if (filter === 'active') return ['accepted', 'in_progress'].includes(job.status);
    if (filter === 'completed') return job.status === 'completed';
    return true;
  });

  const renderJob = ({ item }: { item: Job }) => {
    const statusInfo = getStatusInfo(item.status);
    const isProcessing = processingJob === item.job_id;

    return (
      <View style={styles.jobCard}>
        <View style={styles.jobHeader}>
          <Text style={styles.serviceType}>
            {item.request?.service_type
              ? getServiceLabel(item.request.service_type)
              : 'Service'}
          </Text>
          <View style={[styles.statusBadge, { backgroundColor: statusInfo.color + '20' }]}>
            <Text style={[styles.statusText, { color: statusInfo.color }]}>
              {statusInfo.label}
            </Text>
          </View>
        </View>

        <View style={styles.jobDetails}>
          <View style={styles.detailRow}>
            <Ionicons name="person" size={16} color={COLORS.textSecondary} />
            <Text style={styles.detailText}>
              {item.request?.customer_name || 'Customer'}
            </Text>
          </View>
          <View style={styles.detailRow}>
            <Ionicons name="location" size={16} color={COLORS.textSecondary} />
            <Text style={styles.detailText} numberOfLines={1}>
              {item.request?.pickup_location?.address || 'Location set'}
            </Text>
          </View>
          <View style={styles.detailRow}>
            <Ionicons name="cash" size={16} color={COLORS.success} />
            <Text style={styles.priceText}>${item.payment_amount?.toFixed(2)}</Text>
          </View>
        </View>

        <View style={styles.jobFooter}>
          <Text style={styles.timeText}>
            {new Date(item.created_at).toLocaleDateString()}
          </Text>
          <View style={styles.actionButtons}>
            {item.status === 'accepted' && (
              <TouchableOpacity
                style={styles.actionButton}
                onPress={() => handleStartJob(item.job_id)}
                disabled={isProcessing}
              >
                {isProcessing ? (
                  <ActivityIndicator size="small" color={COLORS.white} />
                ) : (
                  <Text style={styles.actionButtonText}>Start Job</Text>
                )}
              </TouchableOpacity>
            )}
            {item.status === 'in_progress' && (
              <TouchableOpacity
                style={[styles.actionButton, styles.completeButton]}
                onPress={() => handleCompleteJob(item.job_id)}
                disabled={isProcessing}
              >
                {isProcessing ? (
                  <ActivityIndicator size="small" color={COLORS.white} />
                ) : (
                  <Text style={styles.actionButtonText}>Complete</Text>
                )}
              </TouchableOpacity>
            )}
            <TouchableOpacity
              style={styles.chatButton}
              onPress={() => router.push({
                pathname: '/(driver)/job-details',
                params: { jobId: item.job_id },
              })}
            >
              <Ionicons name="chevron-forward" size={20} color={COLORS.primary} />
            </TouchableOpacity>
          </View>
        </View>
      </View>
    );
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <BrandHeader />
      <View style={styles.header}>
        <Text style={styles.title}>My Jobs</Text>
      </View>

      <View style={styles.filterContainer}>
        {['all', 'active', 'completed'].map((f) => (
          <TouchableOpacity
            key={f}
            style={[styles.filterButton, filter === f && styles.filterButtonActive]}
            onPress={() => setFilter(f)}
          >
            <Text
              style={[
                styles.filterText,
                filter === f && styles.filterTextActive,
              ]}
            >
              {f.charAt(0).toUpperCase() + f.slice(1)}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <FlatList
        data={filteredJobs}
        renderItem={renderJob}
        keyExtractor={(item) => item.job_id}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Ionicons name="briefcase-outline" size={60} color={COLORS.border} />
            <Text style={styles.emptyText}>No jobs yet</Text>
            <Text style={styles.emptySubtext}>
              Accepted jobs will appear here
            </Text>
          </View>
        }
      />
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
  header: {
    paddingHorizontal: SIZES.padding,
    paddingTop: SIZES.padding,
    paddingBottom: 8,
  },
  title: {
    fontSize: SIZES.h2,
    fontWeight: 'bold',
    color: COLORS.text,
  },
  filterContainer: {
    flexDirection: 'row',
    paddingHorizontal: SIZES.padding,
    paddingVertical: 12,
    gap: 8,
  },
  filterButton: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  filterButtonActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  filterText: {
    fontSize: SIZES.body3,
    color: COLORS.textSecondary,
  },
  filterTextActive: {
    color: COLORS.white,
    fontWeight: '600',
  },
  listContent: {
    paddingHorizontal: SIZES.padding,
    paddingBottom: 20,
  },
  jobCard: {
    backgroundColor: COLORS.surface,
    borderRadius: SIZES.radius,
    padding: SIZES.padding,
    marginBottom: 12,
    shadowColor: COLORS.black,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  jobHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  serviceType: {
    fontSize: SIZES.body1,
    fontWeight: '600',
    color: COLORS.text,
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  statusText: {
    fontSize: SIZES.body3,
    fontWeight: '500',
  },
  jobDetails: {
    marginBottom: 12,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  detailText: {
    flex: 1,
    fontSize: SIZES.body2,
    color: COLORS.text,
    marginLeft: 8,
  },
  priceText: {
    fontSize: SIZES.body1,
    fontWeight: '600',
    color: COLORS.success,
    marginLeft: 8,
  },
  jobFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingTop: 12,
  },
  timeText: {
    fontSize: SIZES.body3,
    color: COLORS.textLight,
  },
  actionButtons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  actionButton: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: SIZES.radius,
  },
  completeButton: {
    backgroundColor: COLORS.success,
  },
  actionButtonText: {
    fontSize: SIZES.body3,
    fontWeight: '600',
    color: COLORS.white,
  },
  chatButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.primaryLight + '30',
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 100,
  },
  emptyText: {
    fontSize: SIZES.body1,
    fontWeight: '600',
    color: COLORS.text,
    marginTop: 16,
  },
  emptySubtext: {
    fontSize: SIZES.body2,
    color: COLORS.textSecondary,
    marginTop: 8,
  },
});
