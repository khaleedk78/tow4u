import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  SafeAreaView,
  RefreshControl,
  ActivityIndicator,
  Switch,
  Alert,
  Animated,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { useAuth } from '@/src/context/AuthContext';
import { useNotifications } from '@/src/context/NotificationContext';
import { api } from '@/src/services/api';
import { COLORS, SIZES, SERVICE_TYPES } from '@/src/constants/theme';
import { BrandHeader } from '@/src/components/BrandHeader';

export default function DriverHomeScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { notifications } = useNotifications();
  const [company, setCompany] = useState<any>(null);
  const [earnings, setEarnings] = useState<any>(null);
  const [recentJobs, setRecentJobs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [togglingOnline, setTogglingOnline] = useState(false);
  const [lastUpdate, setLastUpdate] = useState<Date>(new Date());
  
  // Animation for live indicator
  const pulseAnim = useRef(new Animated.Value(1)).current;

  // Listen to notifications for real-time updates
  useEffect(() => {
    if (notifications.length > 0) {
      const lastNotif = notifications[0];
      // Refresh dashboard when job-related events occur
      if (['quote_accepted', 'job_completed'].includes(lastNotif.type)) {
        console.log('[Dashboard] Auto-refreshing due to:', lastNotif.type);
        fetchData(true);
      }
    }
  }, [notifications]);

  useEffect(() => {
    fetchData();
    updateLocation();
    
    // Set up live updates every 10 seconds
    const interval = setInterval(() => {
      fetchData(true); // silent refresh
    }, 10000);
    
    // Pulse animation for live indicator
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1.2, duration: 1000, useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 1, duration: 1000, useNativeDriver: true }),
      ])
    );
    pulse.start();
    
    return () => {
      clearInterval(interval);
      pulse.stop();
    };
  }, []);

  const fetchData = async (silent = false) => {
    try {
      const [companyRes, earningsRes, jobsRes] = await Promise.all([
        api.get('/companies/me').catch(() => null),
        api.get('/driver/earnings').catch(() => null),
        api.get('/driver/jobs').catch(() => null),
      ]);
      
      if (companyRes) setCompany(companyRes.data);
      if (earningsRes) setEarnings(earningsRes.data);
      if (jobsRes) {
        // Get last 5 completed jobs
        const completed = jobsRes.data
          .filter((j: any) => j.status === 'completed')
          .slice(0, 5);
        setRecentJobs(completed);
      }
      setLastUpdate(new Date());
    } catch (error) {
      console.error('Fetch error:', error);
    } finally {
      if (!silent) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  };

  const updateLocation = async () => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') return;

      const location = await Location.getCurrentPositionAsync({});
      await api.put('/companies/me/location', {
        location: {
          lat: location.coords.latitude,
          lng: location.coords.longitude,
        },
      });
    } catch (error) {
      console.log('Location update error:', error);
    }
  };

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fetchData();
  }, []);

  const toggleOnline = async () => {
    if (!company) return;
    
    if (company.status !== 'approved') {
      Alert.alert('Not Approved', 'Your company must be approved by admin before you can go online.');
      return;
    }

    setTogglingOnline(true);
    try {
      const response = await api.put('/companies/me/toggle-online');
      setCompany({ ...company, is_online: response.data.is_online });
      if (response.data.is_online) {
        updateLocation();
      }
    } catch (error: any) {
      Alert.alert('Error', error.response?.data?.detail || 'Failed to toggle status');
    } finally {
      setTogglingOnline(false);
    }
  };

  const getServiceLabel = (type: string) => {
    return SERVICE_TYPES.find(s => s.id === type)?.label || type;
  };

  const formatTime = (dateStr: string) => {
    if (!dateStr) return '';
    const date = new Date(dateStr);
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  const formatDate = (dateStr: string) => {
    if (!dateStr) return '';
    const date = new Date(dateStr);
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    
    if (date.toDateString() === today.toDateString()) return 'Today';
    if (date.toDateString() === yesterday.toDateString()) return 'Yesterday';
    return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </SafeAreaView>
    );
  }

  if (!company) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.onboardingContainer}>
          <MaterialCommunityIcons name="tow-truck" size={80} color={COLORS.primary} />
          <Text style={styles.onboardingTitle}>Complete Your Registration</Text>
          <Text style={styles.onboardingText}>
            Register your tow company to start receiving service requests
          </Text>
          <TouchableOpacity
            style={styles.registerButton}
            onPress={() => router.push('/(driver)/onboarding')}
          >
            <Text style={styles.registerButtonText}>Register Company</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  const getStatusBadge = () => {
    const statusConfig: any = {
      pending: { color: COLORS.warning, label: 'Pending Approval' },
      approved: { color: COLORS.success, label: 'Approved' },
      rejected: { color: COLORS.error, label: 'Rejected' },
      suspended: { color: COLORS.error, label: 'Suspended' },
    };
    return statusConfig[company.status] || statusConfig.pending;
  };

  const statusBadge = getStatusBadge();

  return (
    <SafeAreaView style={styles.container}>
      <BrandHeader />
      <ScrollView
        style={styles.scrollView}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
      >
        {/* Header */}
        <View style={styles.header}>
          <View>
            <Text style={styles.greeting}>Hello, {user?.name?.split(' ')[0] || 'Driver'}!</Text>
            <Text style={styles.companyName}>{company.business_name}</Text>
          </View>
          <View style={styles.headerRight}>
            <Animated.View style={[styles.liveIndicator, { transform: [{ scale: pulseAnim }] }]}>
              <View style={styles.liveDot} />
              <Text style={styles.liveText}>LIVE</Text>
            </Animated.View>
            <View style={[styles.statusBadge, { backgroundColor: statusBadge.color + '20' }]}>
              <Text style={[styles.statusText, { color: statusBadge.color }]}>
                {statusBadge.label}
              </Text>
            </View>
          </View>
        </View>

        {/* Online Toggle Card */}
        <View style={styles.onlineCard}>
          <View style={styles.onlineContent}>
            <View style={[
              styles.onlineIndicator,
              { backgroundColor: company.is_online ? COLORS.success : COLORS.disabled },
            ]} />
            <View>
              <Text style={styles.onlineLabel}>
                {company.is_online ? 'Online' : 'Offline'}
              </Text>
              <Text style={styles.onlineSubtext}>
                {company.is_online ? 'Receiving service requests' : 'Not receiving requests'}
              </Text>
            </View>
          </View>
          <Switch
            value={company.is_online}
            onValueChange={toggleOnline}
            disabled={togglingOnline || company.status !== 'approved'}
            trackColor={{ false: COLORS.border, true: COLORS.primaryLight }}
            thumbColor={company.is_online ? COLORS.primary : COLORS.disabled}
          />
        </View>

        {company.status === 'pending' && (
          <View style={styles.warningBanner}>
            <Ionicons name="time" size={20} color={COLORS.warning} />
            <Text style={styles.warningText}>
              Your company is pending approval. You will be notified once approved.
            </Text>
          </View>
        )}

        {/* Today's Summary Card */}
        <View style={styles.summaryCard}>
          <View style={styles.summaryHeader}>
            <Text style={styles.summaryTitle}>Today's Summary</Text>
            <Text style={styles.lastUpdate}>
              Updated {formatTime(lastUpdate.toISOString())}
            </Text>
          </View>
          
          <View style={styles.earningsRow}>
            <View style={styles.earningsMain}>
              <Text style={styles.earningsLabel}>Earnings</Text>
              <Text style={styles.earningsValue}>
                ${earnings?.today_earnings?.toFixed(2) || '0.00'}
              </Text>
            </View>
            <View style={styles.earningsDivider} />
            <View style={styles.earningsSecondary}>
              <View style={styles.statItem}>
                <Ionicons name="briefcase" size={18} color={COLORS.primary} />
                <Text style={styles.statItemValue}>{earnings?.today_jobs || 0}</Text>
                <Text style={styles.statItemLabel}>Jobs</Text>
              </View>
              <View style={styles.statItem}>
                <Ionicons name="star" size={18} color="#FFC107" />
                <Text style={styles.statItemValue}>{company?.rating?.toFixed(1) || '0.0'}</Text>
                <Text style={styles.statItemLabel}>Rating</Text>
              </View>
            </View>
          </View>
        </View>

        {/* Earnings Breakdown */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Earnings Breakdown</Text>
          <View style={styles.earningsBreakdown}>
            <View style={styles.breakdownItem}>
              <View style={styles.breakdownIcon}>
                <Ionicons name="today" size={20} color={COLORS.primary} />
              </View>
              <View style={styles.breakdownInfo}>
                <Text style={styles.breakdownLabel}>Today</Text>
                <Text style={styles.breakdownValue}>
                  ${earnings?.today_earnings?.toFixed(2) || '0.00'}
                </Text>
              </View>
              <Text style={styles.breakdownJobs}>{earnings?.today_jobs || 0} jobs</Text>
            </View>
            
            <View style={styles.breakdownItem}>
              <View style={styles.breakdownIcon}>
                <Ionicons name="calendar" size={20} color={COLORS.secondary} />
              </View>
              <View style={styles.breakdownInfo}>
                <Text style={styles.breakdownLabel}>This Week</Text>
                <Text style={styles.breakdownValue}>
                  ${earnings?.week_earnings?.toFixed(2) || '0.00'}
                </Text>
              </View>
              <Text style={styles.breakdownJobs}>{earnings?.week_jobs || 0} jobs</Text>
            </View>
            
            <View style={styles.breakdownItem}>
              <View style={styles.breakdownIcon}>
                <Ionicons name="calendar-outline" size={20} color={COLORS.success} />
              </View>
              <View style={styles.breakdownInfo}>
                <Text style={styles.breakdownLabel}>This Month</Text>
                <Text style={styles.breakdownValue}>
                  ${earnings?.month_earnings?.toFixed(2) || '0.00'}
                </Text>
              </View>
              <Text style={styles.breakdownJobs}>{earnings?.month_jobs || 0} jobs</Text>
            </View>
            
            <View style={[styles.breakdownItem, styles.breakdownTotal]}>
              <View style={styles.breakdownIcon}>
                <Ionicons name="wallet" size={20} color={COLORS.text} />
              </View>
              <View style={styles.breakdownInfo}>
                <Text style={styles.breakdownLabel}>All Time</Text>
                <Text style={[styles.breakdownValue, styles.totalValue]}>
                  ${earnings?.total_earnings?.toFixed(2) || '0.00'}
                </Text>
              </View>
              <Text style={styles.breakdownJobs}>{earnings?.total_jobs || 0} jobs</Text>
            </View>
          </View>
        </View>

        {/* Recent Completed Jobs */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Recent Completions</Text>
            <TouchableOpacity onPress={() => router.push('/(driver)/jobs')}>
              <Text style={styles.viewAllText}>View All</Text>
            </TouchableOpacity>
          </View>
          
          {recentJobs.length === 0 ? (
            <View style={styles.emptyJobs}>
              <Ionicons name="briefcase-outline" size={40} color={COLORS.border} />
              <Text style={styles.emptyJobsText}>No completed jobs yet</Text>
            </View>
          ) : (
            recentJobs.map((job) => (
              <TouchableOpacity
                key={job.job_id}
                style={styles.recentJobCard}
                onPress={() => router.push({
                  pathname: '/(driver)/job-details',
                  params: { jobId: job.job_id },
                })}
              >
                <View style={styles.jobIconContainer}>
                  <Ionicons name="checkmark-circle" size={24} color={COLORS.success} />
                </View>
                <View style={styles.jobInfo}>
                  <Text style={styles.jobService}>
                    {getServiceLabel(job.request?.service_type || 'tow')}
                  </Text>
                  <Text style={styles.jobCustomer}>{job.request?.customer_name || 'Customer'}</Text>
                  <Text style={styles.jobTime}>
                    {formatDate(job.completed_at)} • {formatTime(job.completed_at)}
                  </Text>
                </View>
                <View style={styles.jobEarnings}>
                  <Text style={styles.jobAmount}>
                    +${(job.payment_amount - (job.platform_commission || 0)).toFixed(2)}
                  </Text>
                  {job.rating && (
                    <View style={styles.jobRating}>
                      <Ionicons name="star" size={12} color="#FFC107" />
                      <Text style={styles.jobRatingText}>{job.rating}</Text>
                    </View>
                  )}
                </View>
              </TouchableOpacity>
            ))
          )}
        </View>

        {/* Quick Actions */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Quick Actions</Text>
          <View style={styles.actionsGrid}>
            <TouchableOpacity
              style={styles.actionCard}
              onPress={() => router.push('/(driver)/requests')}
            >
              <View style={[styles.actionIcon, { backgroundColor: COLORS.primary + '15' }]}>
                <Ionicons name="list" size={24} color={COLORS.primary} />
              </View>
              <Text style={styles.actionText}>View Requests</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.actionCard}
              onPress={() => router.push('/(driver)/jobs')}
            >
              <View style={[styles.actionIcon, { backgroundColor: COLORS.success + '15' }]}>
                <Ionicons name="briefcase" size={24} color={COLORS.success} />
              </View>
              <Text style={styles.actionText}>My Jobs</Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={{ height: 24 }} />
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
  scrollView: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingHorizontal: SIZES.padding,
    paddingTop: SIZES.padding,
    paddingBottom: 8,
  },
  headerRight: {
    alignItems: 'flex-end',
    gap: 8,
  },
  greeting: {
    fontSize: SIZES.body2,
    color: COLORS.textSecondary,
  },
  companyName: {
    fontSize: SIZES.h3,
    fontWeight: 'bold',
    color: COLORS.text,
    marginTop: 4,
  },
  liveIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.error + '15',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: COLORS.error,
    marginRight: 4,
  },
  liveText: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.error,
    letterSpacing: 1,
  },
  statusBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
  },
  statusText: {
    fontSize: SIZES.body3,
    fontWeight: '600',
  },
  onlineCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    marginHorizontal: SIZES.padding,
    marginVertical: 12,
    padding: SIZES.padding,
    borderRadius: SIZES.radius,
  },
  onlineContent: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  onlineIndicator: {
    width: 12,
    height: 12,
    borderRadius: 6,
    marginRight: 12,
  },
  onlineLabel: {
    fontSize: SIZES.body1,
    fontWeight: '600',
    color: COLORS.text,
  },
  onlineSubtext: {
    fontSize: SIZES.body3,
    color: COLORS.textSecondary,
  },
  warningBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.warning + '20',
    marginHorizontal: SIZES.padding,
    marginBottom: 12,
    padding: 12,
    borderRadius: SIZES.radius,
  },
  warningText: {
    flex: 1,
    fontSize: SIZES.body3,
    color: COLORS.warning,
    marginLeft: 8,
  },
  summaryCard: {
    backgroundColor: COLORS.primary,
    marginHorizontal: SIZES.padding,
    marginBottom: 16,
    padding: SIZES.padding,
    borderRadius: SIZES.radius,
  },
  summaryHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  summaryTitle: {
    fontSize: SIZES.body1,
    fontWeight: '600',
    color: COLORS.white,
  },
  lastUpdate: {
    fontSize: SIZES.body3,
    color: COLORS.white,
    opacity: 0.7,
  },
  earningsRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  earningsMain: {
    flex: 1,
  },
  earningsLabel: {
    fontSize: SIZES.body3,
    color: COLORS.white,
    opacity: 0.8,
  },
  earningsValue: {
    fontSize: 36,
    fontWeight: '700',
    color: COLORS.white,
  },
  earningsDivider: {
    width: 1,
    height: 60,
    backgroundColor: COLORS.white,
    opacity: 0.3,
    marginHorizontal: 20,
  },
  earningsSecondary: {
    flexDirection: 'row',
    gap: 24,
  },
  statItem: {
    alignItems: 'center',
  },
  statItemValue: {
    fontSize: SIZES.h4,
    fontWeight: '700',
    color: COLORS.white,
    marginTop: 4,
  },
  statItemLabel: {
    fontSize: SIZES.body3,
    color: COLORS.white,
    opacity: 0.7,
  },
  section: {
    paddingHorizontal: SIZES.padding,
    marginBottom: 20,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: SIZES.body1,
    fontWeight: '600',
    color: COLORS.text,
    marginBottom: 12,
  },
  viewAllText: {
    fontSize: SIZES.body2,
    color: COLORS.primary,
    fontWeight: '500',
  },
  earningsBreakdown: {
    backgroundColor: COLORS.surface,
    borderRadius: SIZES.radius,
    overflow: 'hidden',
  },
  breakdownItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  breakdownTotal: {
    borderBottomWidth: 0,
    backgroundColor: COLORS.background,
  },
  breakdownIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.background,
    justifyContent: 'center',
    alignItems: 'center',
  },
  breakdownInfo: {
    flex: 1,
    marginLeft: 12,
  },
  breakdownLabel: {
    fontSize: SIZES.body3,
    color: COLORS.textSecondary,
  },
  breakdownValue: {
    fontSize: SIZES.body1,
    fontWeight: '600',
    color: COLORS.text,
  },
  totalValue: {
    fontSize: SIZES.h4,
  },
  breakdownJobs: {
    fontSize: SIZES.body3,
    color: COLORS.textSecondary,
  },
  emptyJobs: {
    backgroundColor: COLORS.surface,
    borderRadius: SIZES.radius,
    padding: 32,
    alignItems: 'center',
  },
  emptyJobsText: {
    fontSize: SIZES.body2,
    color: COLORS.textSecondary,
    marginTop: 12,
  },
  recentJobCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: SIZES.radius,
    padding: 12,
    marginBottom: 8,
  },
  jobIconContainer: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.success + '15',
    justifyContent: 'center',
    alignItems: 'center',
  },
  jobInfo: {
    flex: 1,
    marginLeft: 12,
  },
  jobService: {
    fontSize: SIZES.body2,
    fontWeight: '600',
    color: COLORS.text,
  },
  jobCustomer: {
    fontSize: SIZES.body3,
    color: COLORS.textSecondary,
  },
  jobTime: {
    fontSize: SIZES.body3,
    color: COLORS.textLight,
    marginTop: 2,
  },
  jobEarnings: {
    alignItems: 'flex-end',
  },
  jobAmount: {
    fontSize: SIZES.body1,
    fontWeight: '700',
    color: COLORS.success,
  },
  jobRating: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
    gap: 2,
  },
  jobRatingText: {
    fontSize: SIZES.body3,
    color: COLORS.textSecondary,
  },
  actionsGrid: {
    flexDirection: 'row',
    gap: 12,
  },
  actionCard: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderRadius: SIZES.radius,
    padding: SIZES.padding,
    alignItems: 'center',
  },
  actionIcon: {
    width: 50,
    height: 50,
    borderRadius: 25,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
  },
  actionText: {
    fontSize: SIZES.body2,
    color: COLORS.text,
    fontWeight: '500',
  },
  onboardingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: SIZES.paddingLarge,
  },
  onboardingTitle: {
    fontSize: SIZES.h2,
    fontWeight: 'bold',
    color: COLORS.text,
    marginTop: 24,
    marginBottom: 12,
  },
  onboardingText: {
    fontSize: SIZES.body1,
    color: COLORS.textSecondary,
    textAlign: 'center',
    marginBottom: 32,
  },
  registerButton: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 32,
    paddingVertical: 16,
    borderRadius: SIZES.radius,
  },
  registerButtonText: {
    fontSize: SIZES.body1,
    fontWeight: '600',
    color: COLORS.white,
  },
});
