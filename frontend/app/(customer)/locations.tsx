import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  SafeAreaView,
  ScrollView,
  TextInput,
  Alert,
  ActivityIndicator,
  Modal,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { api } from '@/src/services/api';
import { COLORS, SIZES } from '@/src/constants/theme';

interface SavedLocation {
  location_id: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  icon: string;
}

const LOCATION_ICONS = [
  { id: 'home', label: 'Home', icon: 'home' },
  { id: 'briefcase', label: 'Work', icon: 'briefcase' },
  { id: 'car', label: 'Mechanic', icon: 'car' },
  { id: 'heart', label: 'Family', icon: 'heart' },
  { id: 'location', label: 'Other', icon: 'location' },
];

export default function LocationsScreen() {
  const router = useRouter();
  const [locations, setLocations] = useState<SavedLocation[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editingLocation, setEditingLocation] = useState<SavedLocation | null>(null);
  const [saving, setSaving] = useState(false);
  const [detecting, setDetecting] = useState(false);
  
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [lat, setLat] = useState('');
  const [lng, setLng] = useState('');
  const [selectedIcon, setSelectedIcon] = useState('location');

  useEffect(() => {
    fetchLocations();
  }, []);

  const fetchLocations = async () => {
    try {
      const response = await api.get('/locations');
      setLocations(response.data);
    } catch (error) {
      console.error('Failed to fetch locations:', error);
    } finally {
      setLoading(false);
    }
  };

  const resetForm = () => {
    setName('');
    setAddress('');
    setLat('');
    setLng('');
    setSelectedIcon('location');
    setEditingLocation(null);
  };

  const detectCurrentLocation = async () => {
    setDetecting(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission Denied', 'Location permission is required');
        return;
      }
      
      const loc = await Location.getCurrentPositionAsync({});
      setLat(loc.coords.latitude.toString());
      setLng(loc.coords.longitude.toString());
      
      const [addr] = await Location.reverseGeocodeAsync({
        latitude: loc.coords.latitude,
        longitude: loc.coords.longitude,
      });
      if (addr) {
        setAddress(`${addr.street || ''} ${addr.city || ''}, ${addr.region || ''}`.trim());
      }
    } catch (error) {
      Alert.alert('Error', 'Failed to detect location');
    } finally {
      setDetecting(false);
    }
  };

  const handleSave = async () => {
    if (!name || !address || !lat || !lng) {
      Alert.alert('Missing Fields', 'Please fill in all fields');
      return;
    }

    setSaving(true);
    try {
      const locationData = {
        name,
        address,
        lat: parseFloat(lat),
        lng: parseFloat(lng),
        icon: selectedIcon,
      };

      if (editingLocation) {
        await api.put(`/locations/${editingLocation.location_id}`, locationData);
        Alert.alert('Success', 'Location updated');
      } else {
        await api.post('/locations', locationData);
        Alert.alert('Success', 'Location saved');
      }
      
      setShowModal(false);
      resetForm();
      fetchLocations();
    } catch (error: any) {
      Alert.alert('Error', error.response?.data?.detail || 'Failed to save');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (location: SavedLocation) => {
    Alert.alert('Delete Location', `Delete ${location.name}?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await api.delete(`/locations/${location.location_id}`);
          fetchLocations();
        },
      },
    ]);
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={24} color={COLORS.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Saved Locations</Text>
        <TouchableOpacity onPress={() => { resetForm(); setShowModal(true); }}>
          <Ionicons name="add-circle" size={28} color={COLORS.primary} />
        </TouchableOpacity>
      </View>

      <ScrollView style={styles.content}>
        {loading ? (
          <ActivityIndicator size="large" color={COLORS.primary} style={{ marginTop: 40 }} />
        ) : locations.length === 0 ? (
          <View style={styles.emptyState}>
            <Ionicons name="location-outline" size={60} color={COLORS.textSecondary} />
            <Text style={styles.emptyTitle}>No Saved Locations</Text>
            <Text style={styles.emptyText}>Save your favorite places for quick access</Text>
          </View>
        ) : (
          locations.map((loc) => (
            <TouchableOpacity
              key={loc.location_id}
              style={styles.locationCard}
              onPress={() => {
                setEditingLocation(loc);
                setName(loc.name);
                setAddress(loc.address);
                setLat(loc.lat.toString());
                setLng(loc.lng.toString());
                setSelectedIcon(loc.icon);
                setShowModal(true);
              }}
            >
              <View style={styles.locationIcon}>
                <Ionicons name={loc.icon as any} size={24} color={COLORS.primary} />
              </View>
              <View style={styles.locationInfo}>
                <Text style={styles.locationName}>{loc.name}</Text>
                <Text style={styles.locationAddress} numberOfLines={1}>{loc.address}</Text>
              </View>
              <TouchableOpacity onPress={() => handleDelete(loc)}>
                <Ionicons name="trash-outline" size={20} color={COLORS.error} />
              </TouchableOpacity>
            </TouchableOpacity>
          ))
        )}
      </ScrollView>

      <Modal visible={showModal} animationType="slide" presentationStyle="pageSheet">
        <SafeAreaView style={styles.modalContainer}>
          <View style={styles.modalHeader}>
            <TouchableOpacity onPress={() => setShowModal(false)}>
              <Text style={styles.cancelText}>Cancel</Text>
            </TouchableOpacity>
            <Text style={styles.modalTitle}>{editingLocation ? 'Edit' : 'Add'} Location</Text>
            <TouchableOpacity onPress={handleSave} disabled={saving}>
              {saving ? <ActivityIndicator size="small" /> : <Text style={styles.saveText}>Save</Text>}
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.modalContent}>
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Name</Text>
              <TextInput style={styles.input} value={name} onChangeText={setName} placeholder="e.g., Home" />
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Address</Text>
              <TextInput style={styles.input} value={address} onChangeText={setAddress} placeholder="Enter address" />
            </View>

            <TouchableOpacity style={styles.detectButton} onPress={detectCurrentLocation} disabled={detecting}>
              {detecting ? <ActivityIndicator color={COLORS.white} /> : (
                <><Ionicons name="navigate" size={20} color={COLORS.white} /><Text style={styles.detectText}>Use Current Location</Text></>
              )}
            </TouchableOpacity>

            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Icon</Text>
              <View style={styles.iconGrid}>
                {LOCATION_ICONS.map((item) => (
                  <TouchableOpacity
                    key={item.id}
                    style={[styles.iconOption, selectedIcon === item.id && styles.iconSelected]}
                    onPress={() => setSelectedIcon(item.id)}
                  >
                    <Ionicons name={item.icon as any} size={24} color={selectedIcon === item.id ? COLORS.primary : COLORS.textSecondary} />
                    <Text style={styles.iconLabel}>{item.label}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: SIZES.padding, paddingVertical: 12, backgroundColor: COLORS.surface, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  backButton: { width: 40, height: 40, justifyContent: 'center' },
  headerTitle: { fontSize: SIZES.h4, fontWeight: '600', color: COLORS.text },
  content: { flex: 1, padding: SIZES.padding },
  emptyState: { alignItems: 'center', paddingVertical: 60 },
  emptyTitle: { fontSize: SIZES.h4, fontWeight: '600', color: COLORS.text, marginTop: 16 },
  emptyText: { fontSize: SIZES.body2, color: COLORS.textSecondary, marginTop: 8 },
  locationCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.surface, padding: 16, borderRadius: SIZES.radius, marginBottom: 12 },
  locationIcon: { width: 50, height: 50, borderRadius: 25, backgroundColor: COLORS.primaryLight + '20', justifyContent: 'center', alignItems: 'center' },
  locationInfo: { flex: 1, marginLeft: 12 },
  locationName: { fontSize: SIZES.body1, fontWeight: '600', color: COLORS.text },
  locationAddress: { fontSize: SIZES.body3, color: COLORS.textSecondary, marginTop: 2 },
  modalContainer: { flex: 1, backgroundColor: COLORS.background },
  modalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: SIZES.padding, paddingVertical: 16, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  cancelText: { fontSize: SIZES.body1, color: COLORS.textSecondary },
  modalTitle: { fontSize: SIZES.h4, fontWeight: '600', color: COLORS.text },
  saveText: { fontSize: SIZES.body1, fontWeight: '600', color: COLORS.primary },
  modalContent: { flex: 1, padding: SIZES.padding },
  inputGroup: { marginBottom: 20 },
  inputLabel: { fontSize: SIZES.body2, fontWeight: '500', color: COLORS.text, marginBottom: 8 },
  input: { backgroundColor: COLORS.surface, borderRadius: SIZES.radius, padding: 16, fontSize: SIZES.body1, color: COLORS.text, borderWidth: 1, borderColor: COLORS.border },
  detectButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.primary, paddingVertical: 14, borderRadius: SIZES.radius, marginBottom: 20, gap: 8 },
  detectText: { color: COLORS.white, fontSize: SIZES.body1, fontWeight: '600' },
  iconGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  iconOption: { alignItems: 'center', padding: 12, borderRadius: 12, backgroundColor: COLORS.surface, width: 70 },
  iconSelected: { borderWidth: 2, borderColor: COLORS.primary },
  iconLabel: { fontSize: 10, color: COLORS.textSecondary, marginTop: 4 },
});