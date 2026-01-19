import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { api } from '@/src/services/api';
import { COLORS } from '@/src/constants/theme';

interface ETADisplayProps {
  jobId: string;
  status: string;
}

interface ETAData {
  eta_minutes: number | null;
  eta_text: string;
  distance_km: number | null;
  status: string;
}

export const ETADisplay: React.FC<ETADisplayProps> = ({ jobId, status }) => {
  const [eta, setEta] = useState<ETAData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (status === 'accepted' || status === 'in_progress') {
      fetchETA();
      const interval = setInterval(fetchETA, 10000); // Update every 10 seconds
      return () => clearInterval(interval);
    }
  }, [jobId, status]);

  const fetchETA = async () => {
    try {
      const response = await api.get(`/estimate-eta/${jobId}`);
      setEta(response.data);
    } catch (err) {
      console.error('ETA fetch error:', err);
    } finally {
      setLoading(false);
    }
  };

  // Don't show for completed or pending jobs
  if (status !== 'accepted' && status !== 'in_progress') {
    return null;
  }

  if (loading) {
    return (
      <View style={styles.container}>
        <ActivityIndicator size="small" color={COLORS.primary} />
      </View>
    );
  }

  if (!eta || eta.eta_minutes === null) {
    return (
      <View style={styles.container}>
        <View style={styles.iconContainer}>
          <Ionicons name="time-outline" size={24} color={COLORS.primary} />
        </View>
        <View style={styles.textContainer}>
          <Text style={styles.label}>Estimated Arrival</Text>
          <Text style={styles.etaText}>Calculating...</Text>
        </View>
      </View>
    );
  }

  const getETAColor = () => {
    if (eta.eta_minutes! < 5) return COLORS.success;
    if (eta.eta_minutes! < 15) return COLORS.primary;
    if (eta.eta_minutes! < 30) return COLORS.warning;
    return COLORS.error;
  };

  const getETAIcon = () => {
    if (eta.eta_minutes! < 2) return 'checkmark-circle';
    if (status === 'in_progress') return 'construct';
    return 'car';
  };

  return (
    <View style={[styles.container, { borderColor: getETAColor() + '50' }]}>
      <View style={[styles.iconContainer, { backgroundColor: getETAColor() + '20' }]}>
        <Ionicons name={getETAIcon()} size={28} color={getETAColor()} />
      </View>
      <View style={styles.textContainer}>
        <Text style={styles.label}>
          {status === 'in_progress' ? 'Service in Progress' : 'Estimated Arrival'}
        </Text>
        <Text style={[styles.etaText, { color: getETAColor() }]}>
          {eta.eta_text}
        </Text>
        {eta.distance_km && eta.distance_km > 0 && status === 'accepted' && (
          <Text style={styles.distanceText}>
            {eta.distance_km.toFixed(1)} km away
          </Text>
        )}
      </View>
      {eta.eta_minutes! < 3 && status === 'accepted' && (
        <View style={styles.arrivingBadge}>
          <Text style={styles.arrivingText}>Almost there!</Text>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 16,
    marginVertical: 8,
    borderWidth: 2,
    borderColor: COLORS.primary + '30',
  },
  iconContainer: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: COLORS.primary + '15',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16,
  },
  textContainer: {
    flex: 1,
  },
  label: {
    fontSize: 13,
    color: COLORS.textSecondary,
    marginBottom: 2,
  },
  etaText: {
    fontSize: 28,
    fontWeight: '700',
    color: COLORS.primary,
  },
  distanceText: {
    fontSize: 13,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  arrivingBadge: {
    backgroundColor: COLORS.success,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
  },
  arrivingText: {
    color: COLORS.white,
    fontSize: 12,
    fontWeight: '600',
  },
});
