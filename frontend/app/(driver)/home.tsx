import React, { useState, useEffect, useCallback } from 'react';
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
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { useAuth } from '../../src/context/AuthContext';
import { api } from '../../src/services/api';
import { COLORS, SIZES } from '../../src/constants/theme';

export default function DriverHomeScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const [company, setCompany] = useState<any>(null);
  const [earnings, setEarnings] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [togglingOnline, setTogglingOnline] = useState(false);

  useEffect(() => {
    fetchData();
    updateLocation();
  }, []);

  const fetchData = async () => {
    try {
      const [companyRes, earningsRes] = await Promise.all([
        api.get('/companies/me').catch(() => null),
        api.get('/driver/earnings').catch(() => null),
      ]);
      
      if (companyRes) setCompany(companyRes.data);
      if (earningsRes) setEarnings(earningsRes.data);
    } catch (error) {
      console.error('Fetch error:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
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
      <ScrollView
        style={styles.scrollView}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
      >
        <View style={styles.header}>
          <View>
            <Text style={styles.greeting}>Hello, {user?.name?.split(' ')[0] || 'Driver'}!</Text>
            <Text style={styles.companyName}>{company.business_name}</Text>
          </View>
          <View style={[styles.statusBadge, { backgroundColor: statusBadge.color + '20' }]}>
            <Text style={[styles.statusText, { color: statusBadge.color }]}>
              {statusBadge.label}
            </Text>
          </View>
        </View>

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

        <View style={styles.statsGrid}>
          <View style={styles.statCard}>
            <Ionicons name="cash" size={24} color={COLORS.success} />
            <Text style={styles.statValue}>${earnings?.today_earnings?.toFixed(2) || '0.00'}</Text>
            <Text style={styles.statLabel}>Today's Earnings</Text>
          </View>
          <View style={styles.statCard}>
            <Ionicons name="briefcase" size={24} color={COLORS.primary} />
            <Text style={styles.statValue}>{earnings?.today_jobs || 0}</Text>
            <Text style={styles.statLabel}>Today's Jobs</Text>
          </View>
        </View>

        <View style={styles.statsGrid}>
          <View style={styles.statCard}>
            <Ionicons name="wallet" size={24} color={COLORS.primaryDark} />
            <Text style={styles.statValue}>${earnings?.total_earnings?.toFixed(2) || '0.00'}</Text>
            <Text style={styles.statLabel}>Total Earnings</Text>
          </View>
          <View style={styles.statCard}>
            <Ionicons name="star" size={24} color="#FFC107" />
            <Text style={styles.statValue}>{earnings?.rating?.toFixed(1) || '0.0'}</Text>
            <Text style={styles.statLabel}>Rating</Text>
          </View>
        </View>

        <View style={styles.quickActions}>
          <Text style={styles.sectionTitle}>Quick Actions</Text>
          <View style={styles.actionsGrid}>
            <TouchableOpacity
              style={styles.actionCard}
              onPress={() => router.push('/(driver)/requests')}
            >
              <Ionicons name="list" size={24} color={COLORS.primary} />
              <Text style={styles.actionText}>View Requests</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.actionCard}
              onPress={() => router.push('/(driver)/jobs')}
            >
              <Ionicons name="briefcase" size={24} color={COLORS.primary} />
              <Text style={styles.actionText}>My Jobs</Text>
            </TouchableOpacity>
          </View>
        </View>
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
  statsGrid: {
    flexDirection: 'row',
    paddingHorizontal: SIZES.padding,
    gap: 12,
    marginBottom: 12,
  },
  statCard: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderRadius: SIZES.radius,
    padding: SIZES.padding,
    alignItems: 'center',
  },
  statValue: {
    fontSize: SIZES.h3,
    fontWeight: 'bold',
    color: COLORS.text,
    marginTop: 8,
  },
  statLabel: {
    fontSize: SIZES.body3,
    color: COLORS.textSecondary,
    marginTop: 4,
  },
  quickActions: {
    paddingHorizontal: SIZES.padding,
    marginTop: 8,
  },
  sectionTitle: {
    fontSize: SIZES.body1,
    fontWeight: '600',
    color: COLORS.text,
    marginBottom: 12,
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
  actionText: {
    fontSize: SIZES.body2,
    color: COLORS.text,
    marginTop: 8,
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
