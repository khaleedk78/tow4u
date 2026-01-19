import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ActivityIndicator,
  TouchableOpacity,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { api } from '@/src/services/api';
import { COLORS } from '@/src/constants/theme';

interface PriceEstimatorProps {
  serviceType: string;
  pickupLat: number;
  pickupLng: number;
  destinationLat?: number;
  destinationLng?: number;
  onClose?: () => void;
}

interface PriceEstimate {
  breakdown: {
    base_fee: number;
    service_fee: number;
    distance_fee: number;
    distance_km: number;
  };
  multiplier: number;
  multiplier_reason: string | null;
  subtotal: number;
  estimated_total: number;
  price_range: {
    low: number;
    high: number;
  };
  note: string;
}

export const PriceEstimator: React.FC<PriceEstimatorProps> = ({
  serviceType,
  pickupLat,
  pickupLng,
  destinationLat,
  destinationLng,
  onClose,
}) => {
  const [loading, setLoading] = useState(true);
  const [estimate, setEstimate] = useState<PriceEstimate | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchEstimate();
  }, [serviceType, pickupLat, pickupLng, destinationLat, destinationLng]);

  const fetchEstimate = async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await api.post('/estimate-price', {
        service_type: serviceType,
        pickup_lat: pickupLat,
        pickup_lng: pickupLng,
        destination_lat: destinationLat,
        destination_lng: destinationLng,
      });
      setEstimate(response.data);
    } catch (err: any) {
      setError('Unable to estimate price');
      console.error('Price estimate error:', err);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.container}>
        <ActivityIndicator size="small" color={COLORS.primary} />
        <Text style={styles.loadingText}>Calculating estimate...</Text>
      </View>
    );
  }

  if (error || !estimate) {
    return (
      <View style={styles.container}>
        <Text style={styles.errorText}>{error || 'Unable to estimate'}</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Ionicons name="calculator" size={20} color={COLORS.primary} />
          <Text style={styles.title}>Price Estimate</Text>
        </View>
        {onClose && (
          <TouchableOpacity onPress={onClose}>
            <Ionicons name="close" size={20} color={COLORS.textSecondary} />
          </TouchableOpacity>
        )}
      </View>

      <View style={styles.priceRow}>
        <Text style={styles.rangeLabel}>Estimated Price Range</Text>
        <View style={styles.priceContainer}>
          <Text style={styles.priceRange}>
            ${estimate.price_range.low.toFixed(0)} - ${estimate.price_range.high.toFixed(0)}
          </Text>
        </View>
      </View>

      <View style={styles.breakdown}>
        <View style={styles.breakdownRow}>
          <Text style={styles.breakdownLabel}>Base Fee</Text>
          <Text style={styles.breakdownValue}>${estimate.breakdown.base_fee.toFixed(2)}</Text>
        </View>
        <View style={styles.breakdownRow}>
          <Text style={styles.breakdownLabel}>Service Fee</Text>
          <Text style={styles.breakdownValue}>${estimate.breakdown.service_fee.toFixed(2)}</Text>
        </View>
        {estimate.breakdown.distance_km > 0 && (
          <View style={styles.breakdownRow}>
            <Text style={styles.breakdownLabel}>
              Distance ({estimate.breakdown.distance_km} km)
            </Text>
            <Text style={styles.breakdownValue}>${estimate.breakdown.distance_fee.toFixed(2)}</Text>
          </View>
        )}
        {estimate.multiplier > 1 && (
          <View style={[styles.breakdownRow, styles.multiplierRow]}>
            <Text style={styles.multiplierLabel}>
              ⚡ {estimate.multiplier_reason}
            </Text>
            <Text style={styles.multiplierValue}>x{estimate.multiplier}</Text>
          </View>
        )}
      </View>

      <Text style={styles.note}>{estimate.note}</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 16,
    marginVertical: 12,
    borderWidth: 1,
    borderColor: COLORS.primary + '30',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.text,
  },
  loadingText: {
    textAlign: 'center',
    color: COLORS.textSecondary,
    marginTop: 8,
  },
  errorText: {
    textAlign: 'center',
    color: COLORS.error,
  },
  priceRow: {
    alignItems: 'center',
    marginBottom: 16,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  rangeLabel: {
    fontSize: 13,
    color: COLORS.textSecondary,
    marginBottom: 4,
  },
  priceContainer: {
    backgroundColor: COLORS.primary + '15',
    paddingHorizontal: 20,
    paddingVertical: 8,
    borderRadius: 20,
  },
  priceRange: {
    fontSize: 24,
    fontWeight: '700',
    color: COLORS.primary,
  },
  breakdown: {
    gap: 8,
    marginBottom: 12,
  },
  breakdownRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  breakdownLabel: {
    fontSize: 14,
    color: COLORS.textSecondary,
  },
  breakdownValue: {
    fontSize: 14,
    fontWeight: '500',
    color: COLORS.text,
  },
  multiplierRow: {
    backgroundColor: COLORS.warning + '20',
    padding: 8,
    borderRadius: 8,
    marginTop: 4,
  },
  multiplierLabel: {
    fontSize: 13,
    color: COLORS.warning,
    fontWeight: '500',
  },
  multiplierValue: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.warning,
  },
  note: {
    fontSize: 12,
    color: COLORS.textSecondary,
    textAlign: 'center',
    fontStyle: 'italic',
  },
});
