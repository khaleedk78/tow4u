import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ActivityIndicator,
  TouchableOpacity,
  Dimensions,
} from 'react-native';
import MapView, { Circle, Marker, PROVIDER_GOOGLE } from 'react-native-maps';
import { Ionicons } from '@expo/vector-icons';
import { api } from '@/src/services/api';
import { COLORS } from '@/src/constants/theme';

interface HeatZone {
  lat: number;
  lng: number;
  intensity: number;
  request_count: number;
  pending_count: number;
  top_service: string | null;
}

interface HeatMapViewProps {
  onClose?: () => void;
}

export const HeatMapView: React.FC<HeatMapViewProps> = ({ onClose }) => {
  const mapRef = useRef<MapView>(null);
  const [loading, setLoading] = useState(true);
  const [zones, setZones] = useState<HeatZone[]>([]);
  const [stats, setStats] = useState({ total: 0, hotZones: 0 });
  const [selectedZone, setSelectedZone] = useState<HeatZone | null>(null);

  useEffect(() => {
    fetchHeatMap();
    const interval = setInterval(fetchHeatMap, 30000); // Refresh every 30s
    return () => clearInterval(interval);
  }, []);

  const fetchHeatMap = async () => {
    try {
      const response = await api.get('/heat-map');
      setZones(response.data.zones || []);
      setStats({
        total: response.data.total_requests_24h || 0,
        hotZones: response.data.hot_zones || 0
      });
    } catch (error) {
      console.error('Heat map fetch error:', error);
    } finally {
      setLoading(false);
    }
  };

  const getZoneColor = (intensity: number) => {
    if (intensity > 0.7) return 'rgba(255, 0, 0, 0.5)';
    if (intensity > 0.4) return 'rgba(255, 165, 0, 0.5)';
    if (intensity > 0.2) return 'rgba(255, 255, 0, 0.5)';
    return 'rgba(0, 255, 0, 0.3)';
  };

  const getZoneRadius = (intensity: number) => {
    return 500 + (intensity * 1500); // 500m to 2km
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={COLORS.primary} />
        <Text style={styles.loadingText}>Loading demand map...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Ionicons name="flame" size={24} color={COLORS.warning} />
          <Text style={styles.title}>Demand Heat Map</Text>
        </View>
        {onClose && (
          <TouchableOpacity onPress={onClose} style={styles.closeButton}>
            <Ionicons name="close" size={24} color={COLORS.text} />
          </TouchableOpacity>
        )}
      </View>

      {/* Stats Bar */}
      <View style={styles.statsBar}>
        <View style={styles.statItem}>
          <Text style={styles.statValue}>{stats.total}</Text>
          <Text style={styles.statLabel}>Requests (24h)</Text>
        </View>
        <View style={styles.statDivider} />
        <View style={styles.statItem}>
          <Text style={[styles.statValue, { color: COLORS.error }]}>{stats.hotZones}</Text>
          <Text style={styles.statLabel}>Hot Zones</Text>
        </View>
        <View style={styles.statDivider} />
        <View style={styles.statItem}>
          <Text style={[styles.statValue, { color: COLORS.success }]}>{zones.length}</Text>
          <Text style={styles.statLabel}>Active Areas</Text>
        </View>
      </View>

      {/* Map */}
      <View style={styles.mapContainer}>
        <MapView
          ref={mapRef}
          style={styles.map}
          initialRegion={{
            latitude: 49.8951,
            longitude: -97.1384,
            latitudeDelta: 0.2,
            longitudeDelta: 0.2,
          }}
          showsUserLocation
          showsMyLocationButton
        >
          {zones.map((zone, index) => (
            <React.Fragment key={index}>
              <Circle
                center={{ latitude: zone.lat, longitude: zone.lng }}
                radius={getZoneRadius(zone.intensity)}
                fillColor={getZoneColor(zone.intensity)}
                strokeColor={getZoneColor(zone.intensity).replace('0.5', '0.8')}
                strokeWidth={2}
              />
              {zone.intensity > 0.3 && (
                <Marker
                  coordinate={{ latitude: zone.lat, longitude: zone.lng }}
                  onPress={() => setSelectedZone(zone)}
                >
                  <View style={[styles.marker, { backgroundColor: zone.intensity > 0.7 ? COLORS.error : COLORS.warning }]}>
                    <Text style={styles.markerText}>{zone.pending_count}</Text>
                  </View>
                </Marker>
              )}
            </React.Fragment>
          ))}
        </MapView>

        {/* Legend */}
        <View style={styles.legend}>
          <Text style={styles.legendTitle}>Demand Level</Text>
          <View style={styles.legendItems}>
            <View style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: 'rgba(255, 0, 0, 0.7)' }]} />
              <Text style={styles.legendLabel}>High</Text>
            </View>
            <View style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: 'rgba(255, 165, 0, 0.7)' }]} />
              <Text style={styles.legendLabel}>Medium</Text>
            </View>
            <View style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: 'rgba(255, 255, 0, 0.7)' }]} />
              <Text style={styles.legendLabel}>Low</Text>
            </View>
          </View>
        </View>
      </View>

      {/* Selected Zone Info */}
      {selectedZone && (
        <View style={styles.zoneInfo}>
          <View style={styles.zoneInfoHeader}>
            <Text style={styles.zoneInfoTitle}>Zone Details</Text>
            <TouchableOpacity onPress={() => setSelectedZone(null)}>
              <Ionicons name="close-circle" size={24} color={COLORS.textSecondary} />
            </TouchableOpacity>
          </View>
          <View style={styles.zoneInfoContent}>
            <View style={styles.zoneInfoRow}>
              <Text style={styles.zoneInfoLabel}>Pending Requests</Text>
              <Text style={styles.zoneInfoValue}>{selectedZone.pending_count}</Text>
            </View>
            <View style={styles.zoneInfoRow}>
              <Text style={styles.zoneInfoLabel}>Total Requests (24h)</Text>
              <Text style={styles.zoneInfoValue}>{selectedZone.request_count}</Text>
            </View>
            {selectedZone.top_service && (
              <View style={styles.zoneInfoRow}>
                <Text style={styles.zoneInfoLabel}>Most Requested</Text>
                <Text style={styles.zoneInfoValue}>{selectedZone.top_service}</Text>
              </View>
            )}
            <View style={styles.zoneInfoRow}>
              <Text style={styles.zoneInfoLabel}>Demand Level</Text>
              <Text style={[styles.zoneInfoValue, { color: selectedZone.intensity > 0.7 ? COLORS.error : COLORS.warning }]}>
                {selectedZone.intensity > 0.7 ? '🔥 High' : selectedZone.intensity > 0.4 ? '⚡ Medium' : '📍 Low'}
              </Text>
            </View>
          </View>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: COLORS.background,
  },
  loadingText: {
    marginTop: 12,
    color: COLORS.textSecondary,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.text,
  },
  closeButton: {
    padding: 4,
  },
  statsBar: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    padding: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  statItem: {
    flex: 1,
    alignItems: 'center',
  },
  statValue: {
    fontSize: 20,
    fontWeight: '700',
    color: COLORS.primary,
  },
  statLabel: {
    fontSize: 11,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  statDivider: {
    width: 1,
    backgroundColor: COLORS.border,
    marginHorizontal: 8,
  },
  mapContainer: {
    flex: 1,
    position: 'relative',
  },
  map: {
    flex: 1,
  },
  legend: {
    position: 'absolute',
    top: 12,
    right: 12,
    backgroundColor: COLORS.surface,
    padding: 12,
    borderRadius: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  legendTitle: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.text,
    marginBottom: 8,
  },
  legendItems: {
    gap: 6,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  legendDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  legendLabel: {
    fontSize: 11,
    color: COLORS.textSecondary,
  },
  marker: {
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: COLORS.white,
  },
  markerText: {
    color: COLORS.white,
    fontSize: 12,
    fontWeight: '700',
  },
  zoneInfo: {
    backgroundColor: COLORS.surface,
    padding: 16,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  zoneInfoHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  zoneInfoTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.text,
  },
  zoneInfoContent: {
    gap: 8,
  },
  zoneInfoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  zoneInfoLabel: {
    fontSize: 14,
    color: COLORS.textSecondary,
  },
  zoneInfoValue: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.text,
  },
});
