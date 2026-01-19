import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  SafeAreaView,
  ActivityIndicator,
  Alert,
  Platform,
  Modal,
  TextInput,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';
import * as Location from 'expo-location';
import { api } from '@/src/services/api';
import { COLORS, SIZES, SERVICE_TYPES } from '@/src/constants/theme';
import { BrandHeader } from '@/src/components/BrandHeader';
import { AddressAutocomplete } from '@/src/components/AddressAutocomplete';

interface ScheduledRequest {
  request_id: string;
  service_type: string;
  pickup_address: string;
  destination_address?: string;
  scheduled_time: string;
  status: string;
  notes?: string;
}

export default function ScheduledJobsScreen() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [requests, setRequests] = useState<ScheduledRequest[]>([]);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [creating, setCreating] = useState(false);
  
  // Form state
  const [serviceType, setServiceType] = useState('tow');
  const [pickupAddress, setPickupAddress] = useState('');
  const [pickupCoords, setPickupCoords] = useState<{lat: number, lng: number} | null>(null);
  const [destinationAddress, setDestinationAddress] = useState('');
  const [destinationCoords, setDestinationCoords] = useState<{lat: number, lng: number} | null>(null);
  const [scheduledDate, setScheduledDate] = useState(new Date(Date.now() + 24 * 60 * 60 * 1000));
  const [notes, setNotes] = useState('');
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [showTimePicker, setShowTimePicker] = useState(false);

  useEffect(() => {
    fetchScheduledRequests();
  }, []);

  const fetchScheduledRequests = async () => {
    try {
      const response = await api.get('/scheduled-requests');
      setRequests(response.data);
    } catch (error) {
      console.error('Fetch scheduled requests error:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleCreate = async () => {
    if (!pickupAddress || !pickupCoords) {
      Alert.alert('Error', 'Please enter a pickup location');
      return;
    }

    if (serviceType === 'tow' && (!destinationAddress || !destinationCoords)) {
      Alert.alert('Error', 'Please enter a destination for towing service');
      return;
    }

    setCreating(true);
    try {
      await api.post('/scheduled-requests', {
        service_type: serviceType,
        pickup_location: pickupCoords,
        pickup_address: pickupAddress,
        destination_location: destinationCoords,
        destination_address: destinationAddress,
        scheduled_time: scheduledDate.toISOString(),
        notes: notes || null,
      });

      Alert.alert('Success', 'Service scheduled successfully!');
      setShowCreateModal(false);
      resetForm();
      fetchScheduledRequests();
    } catch (error: any) {
      Alert.alert('Error', error.response?.data?.detail || 'Failed to schedule service');
    } finally {
      setCreating(false);
    }
  };

  const handleCancel = async (requestId: string) => {
    Alert.alert(
      'Cancel Scheduled Service',
      'Are you sure you want to cancel this scheduled service?',
      [
        { text: 'No', style: 'cancel' },
        {
          text: 'Yes, Cancel',
          style: 'destructive',
          onPress: async () => {
            try {
              await api.delete(`/scheduled-requests/${requestId}`);
              Alert.alert('Success', 'Scheduled service cancelled');
              fetchScheduledRequests();
            } catch (error) {
              Alert.alert('Error', 'Failed to cancel scheduled service');
            }
          },
        },
      ]
    );
  };

  const resetForm = () => {
    setServiceType('tow');
    setPickupAddress('');
    setPickupCoords(null);
    setDestinationAddress('');
    setDestinationCoords(null);
    setScheduledDate(new Date(Date.now() + 24 * 60 * 60 * 1000));
    setNotes('');
  };

  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr);
    return date.toLocaleDateString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  };

  const getServiceIcon = (type: string) => {
    const icons: { [key: string]: string } = {
      tow: 'car',
      flat_tire: 'disc',
      dead_battery: 'battery-dead',
      lockout: 'key',
      accident_recovery: 'warning',
      vehicle_stuck: 'help-circle',
    };
    return icons[type] || 'construct';
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <BrandHeader />
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={COLORS.primary} />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <BrandHeader />
      
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={24} color={COLORS.text} />
        </TouchableOpacity>
        <Text style={styles.title}>Scheduled Services</Text>
        <TouchableOpacity 
          style={styles.addButton}
          onPress={() => setShowCreateModal(true)}
        >
          <Ionicons name="add" size={24} color={COLORS.white} />
        </TouchableOpacity>
      </View>

      <ScrollView style={styles.content}>
        {requests.length === 0 ? (
          <View style={styles.emptyState}>
            <Ionicons name="calendar-outline" size={64} color={COLORS.textSecondary} />
            <Text style={styles.emptyTitle}>No Scheduled Services</Text>
            <Text style={styles.emptyText}>
              Schedule a service in advance for convenience
            </Text>
            <TouchableOpacity 
              style={styles.scheduleButton}
              onPress={() => setShowCreateModal(true)}
            >
              <Ionicons name="add-circle" size={20} color={COLORS.white} />
              <Text style={styles.scheduleButtonText}>Schedule a Service</Text>
            </TouchableOpacity>
          </View>
        ) : (
          requests.map((req) => (
            <View key={req.request_id} style={styles.requestCard}>
              <View style={styles.requestHeader}>
                <View style={styles.serviceInfo}>
                  <View style={styles.serviceIcon}>
                    <Ionicons 
                      name={getServiceIcon(req.service_type) as any} 
                      size={24} 
                      color={COLORS.primary} 
                    />
                  </View>
                  <View>
                    <Text style={styles.serviceType}>
                      {SERVICE_TYPES.find(s => s.id === req.service_type)?.label || req.service_type}
                    </Text>
                    <Text style={styles.scheduledTime}>
                      📅 {formatDate(req.scheduled_time)}
                    </Text>
                  </View>
                </View>
                <TouchableOpacity 
                  style={styles.cancelButton}
                  onPress={() => handleCancel(req.request_id)}
                >
                  <Ionicons name="close-circle" size={24} color={COLORS.error} />
                </TouchableOpacity>
              </View>
              
              <View style={styles.locationInfo}>
                <View style={styles.locationRow}>
                  <Ionicons name="location" size={16} color={COLORS.success} />
                  <Text style={styles.locationText} numberOfLines={1}>
                    {req.pickup_address}
                  </Text>
                </View>
                {req.destination_address && (
                  <View style={styles.locationRow}>
                    <Ionicons name="flag" size={16} color={COLORS.error} />
                    <Text style={styles.locationText} numberOfLines={1}>
                      {req.destination_address}
                    </Text>
                  </View>
                )}
              </View>
              
              {req.notes && (
                <Text style={styles.notes}>📝 {req.notes}</Text>
              )}
            </View>
          ))
        )}
      </ScrollView>

      {/* Create Modal */}
      <Modal
        visible={showCreateModal}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setShowCreateModal(false)}
      >
        <SafeAreaView style={styles.modalContainer}>
          <View style={styles.modalHeader}>
            <TouchableOpacity onPress={() => setShowCreateModal(false)}>
              <Text style={styles.modalCancel}>Cancel</Text>
            </TouchableOpacity>
            <Text style={styles.modalTitle}>Schedule Service</Text>
            <View style={{ width: 60 }} />
          </View>

          <ScrollView style={styles.modalContent}>
            {/* Service Type */}
            <Text style={styles.formLabel}>Service Type</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.serviceSelector}>
              {SERVICE_TYPES.map((svc) => (
                <TouchableOpacity
                  key={svc.id}
                  style={[
                    styles.serviceOption,
                    serviceType === svc.id && styles.serviceOptionSelected
                  ]}
                  onPress={() => setServiceType(svc.id)}
                >
                  <Text style={[
                    styles.serviceOptionText,
                    serviceType === svc.id && styles.serviceOptionTextSelected
                  ]}>
                    {svc.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            {/* Pickup Location */}
            <Text style={styles.formLabel}>Pickup Location</Text>
            <AddressAutocomplete
              placeholder="Enter pickup address"
              onSelect={(suggestion) => {
                setPickupAddress(suggestion.address);
                setPickupCoords({ lat: suggestion.lat, lng: suggestion.lng });
              }}
            />

            {/* Destination (for towing) */}
            {serviceType === 'tow' && (
              <>
                <Text style={styles.formLabel}>Destination</Text>
                <AddressAutocomplete
                  placeholder="Enter destination address"
                  onSelect={(suggestion) => {
                    setDestinationAddress(suggestion.address);
                    setDestinationCoords({ lat: suggestion.lat, lng: suggestion.lng });
                  }}
                />
              </>
            )}

            {/* Date & Time */}
            <Text style={styles.formLabel}>Date & Time</Text>
            <View style={styles.dateTimeRow}>
              <TouchableOpacity 
                style={styles.dateTimeButton}
                onPress={() => setShowDatePicker(true)}
              >
                <Ionicons name="calendar" size={20} color={COLORS.primary} />
                <Text style={styles.dateTimeText}>
                  {scheduledDate.toLocaleDateString()}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity 
                style={styles.dateTimeButton}
                onPress={() => setShowTimePicker(true)}
              >
                <Ionicons name="time" size={20} color={COLORS.primary} />
                <Text style={styles.dateTimeText}>
                  {scheduledDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </Text>
              </TouchableOpacity>
            </View>

            {(showDatePicker || showTimePicker) && (
              <DateTimePicker
                value={scheduledDate}
                mode={showDatePicker ? 'date' : 'time'}
                display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                minimumDate={new Date(Date.now() + 60 * 60 * 1000)}
                onChange={(event, date) => {
                  setShowDatePicker(false);
                  setShowTimePicker(false);
                  if (date) setScheduledDate(date);
                }}
              />
            )}

            {/* Notes */}
            <Text style={styles.formLabel}>Notes (Optional)</Text>
            <TextInput
              style={styles.notesInput}
              placeholder="Any special instructions..."
              placeholderTextColor={COLORS.textSecondary}
              value={notes}
              onChangeText={setNotes}
              multiline
              numberOfLines={3}
            />

            {/* Submit Button */}
            <TouchableOpacity
              style={[styles.submitButton, creating && styles.submitButtonDisabled]}
              onPress={handleCreate}
              disabled={creating}
            >
              {creating ? (
                <ActivityIndicator color={COLORS.white} />
              ) : (
                <>
                  <Ionicons name="calendar-outline" size={20} color={COLORS.white} />
                  <Text style={styles.submitButtonText}>Schedule Service</Text>
                </>
              )}
            </TouchableOpacity>
          </ScrollView>
        </SafeAreaView>
      </Modal>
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
    justifyContent: 'center',
    alignItems: 'center',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  backButton: {
    padding: 4,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.text,
  },
  addButton: {
    backgroundColor: COLORS.primary,
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
  },
  content: {
    flex: 1,
    padding: 16,
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: 60,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: COLORS.text,
    marginTop: 16,
  },
  emptyText: {
    fontSize: 14,
    color: COLORS.textSecondary,
    marginTop: 8,
    textAlign: 'center',
  },
  scheduleButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.primary,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 24,
    marginTop: 24,
    gap: 8,
  },
  scheduleButtonText: {
    color: COLORS.white,
    fontSize: 16,
    fontWeight: '600',
  },
  requestCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  requestHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  serviceInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  serviceIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: COLORS.primary + '15',
    justifyContent: 'center',
    alignItems: 'center',
  },
  serviceType: {
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.text,
  },
  scheduledTime: {
    fontSize: 13,
    color: COLORS.primary,
    marginTop: 2,
  },
  cancelButton: {
    padding: 4,
  },
  locationInfo: {
    gap: 8,
    marginBottom: 8,
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  locationText: {
    flex: 1,
    fontSize: 13,
    color: COLORS.textSecondary,
  },
  notes: {
    fontSize: 13,
    color: COLORS.textSecondary,
    fontStyle: 'italic',
    marginTop: 8,
  },
  modalContainer: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  modalCancel: {
    color: COLORS.primary,
    fontSize: 16,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: COLORS.text,
  },
  modalContent: {
    flex: 1,
    padding: 16,
  },
  formLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.text,
    marginTop: 16,
    marginBottom: 8,
  },
  serviceSelector: {
    flexDirection: 'row',
  },
  serviceOption: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 20,
    backgroundColor: COLORS.surface,
    marginRight: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  serviceOptionSelected: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  serviceOptionText: {
    fontSize: 14,
    color: COLORS.text,
  },
  serviceOptionTextSelected: {
    color: COLORS.white,
  },
  dateTimeRow: {
    flexDirection: 'row',
    gap: 12,
  },
  dateTimeButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 8,
  },
  dateTimeText: {
    fontSize: 14,
    color: COLORS.text,
  },
  notesInput: {
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    padding: 14,
    fontSize: 14,
    color: COLORS.text,
    borderWidth: 1,
    borderColor: COLORS.border,
    minHeight: 80,
    textAlignVertical: 'top',
  },
  submitButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.primary,
    padding: 16,
    borderRadius: 12,
    marginTop: 24,
    marginBottom: 40,
    gap: 8,
  },
  submitButtonDisabled: {
    opacity: 0.6,
  },
  submitButtonText: {
    color: COLORS.white,
    fontSize: 16,
    fontWeight: '600',
  },
});
