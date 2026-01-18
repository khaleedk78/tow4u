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
  TextInput,
  Modal,
  KeyboardAvoidingView,
  Platform,
  Image,
  ScrollView,
  Dimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { api } from '@/src/services/api';
import { COLORS, SIZES, SERVICE_TYPES } from '@/src/constants/theme';
import { BrandHeader } from '@/src/components/BrandHeader';

const { width } = Dimensions.get('window');

interface ServiceRequest {
  request_id: string;
  service_type: string;
  customer_name: string;
  pickup_location: { lat: number; lng: number; address?: string };
  destination_location?: { lat: number; lng: number; address?: string };
  notes?: string;
  photos?: string[];
  distance_km?: number;
  created_at: string;
  is_emergency?: boolean;
}

export default function DriverRequestsScreen() {
  const [requests, setRequests] = useState<ServiceRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedRequest, setSelectedRequest] = useState<ServiceRequest | null>(null);
  const [quoteModalVisible, setQuoteModalVisible] = useState(false);
  const [price, setPrice] = useState('');
  const [eta, setEta] = useState('');
  const [quoteNotes, setQuoteNotes] = useState('');
  const [submittingQuote, setSubmittingQuote] = useState(false);
  const [photoViewerVisible, setPhotoViewerVisible] = useState(false);
  const [selectedPhoto, setSelectedPhoto] = useState<string | null>(null);

  useEffect(() => {
    fetchRequests();
    const interval = setInterval(fetchRequests, 10000);
    return () => clearInterval(interval);
  }, []);

  const fetchRequests = async () => {
    try {
      const response = await api.get('/driver/requests');
      setRequests(response.data);
    } catch (error: any) {
      if (error.response?.status !== 403) {
        console.error('Fetch requests error:', error);
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fetchRequests();
  }, []);

  const getServiceLabel = (serviceType: string) => {
    const service = SERVICE_TYPES.find((s) => s.id === serviceType);
    return service?.label || serviceType;
  };

  const handleQuote = (request: ServiceRequest) => {
    setSelectedRequest(request);
    setPrice('');
    setEta('');
    setQuoteNotes('');
    setQuoteModalVisible(true);
  };

  const submitQuote = async () => {
    if (!selectedRequest) return;
    
    if (!price || parseFloat(price) <= 0) {
      Alert.alert('Error', 'Please enter a valid price');
      return;
    }
    
    if (!eta || parseInt(eta) <= 0) {
      Alert.alert('Error', 'Please enter a valid ETA');
      return;
    }

    setSubmittingQuote(true);
    try {
      await api.post('/quotes', {
        request_id: selectedRequest.request_id,
        price: parseFloat(price),
        eta_minutes: parseInt(eta),
        notes: quoteNotes || null,
      });
      
      Alert.alert('Quote Submitted!', 'Your quote has been sent to the customer.');
      setQuoteModalVisible(false);
      fetchRequests();
    } catch (error: any) {
      Alert.alert('Error', error.response?.data?.detail || 'Failed to submit quote');
    } finally {
      setSubmittingQuote(false);
    }
  };

  const renderRequest = ({ item }: { item: ServiceRequest }) => {
    return (
      <View style={styles.requestCard}>
        {/* Emergency Badge */}
        {item.is_emergency && (
          <View style={styles.emergencyBadge}>
            <Ionicons name="alert-circle" size={14} color={COLORS.white} />
            <Text style={styles.emergencyText}>EMERGENCY</Text>
          </View>
        )}

        <View style={styles.requestHeader}>
          <View style={styles.serviceBadge}>
            <Text style={styles.serviceText}>{getServiceLabel(item.service_type)}</Text>
          </View>
          {item.distance_km && (
            <View style={styles.distanceContainer}>
              <Ionicons name="navigate" size={14} color={COLORS.primary} />
              <Text style={styles.distanceText}>{item.distance_km} km</Text>
            </View>
          )}
        </View>

        <View style={styles.requestDetails}>
          <View style={styles.detailRow}>
            <Ionicons name="person" size={16} color={COLORS.textSecondary} />
            <Text style={styles.detailText}>{item.customer_name}</Text>
          </View>
          <View style={styles.detailRow}>
            <Ionicons name="location" size={16} color={COLORS.textSecondary} />
            <Text style={styles.detailText} numberOfLines={2}>
              {item.pickup_location?.address || 'Location set'}
            </Text>
          </View>
          {item.destination_location?.address && (
            <View style={styles.detailRow}>
              <Ionicons name="flag" size={16} color={COLORS.success} />
              <Text style={styles.detailText} numberOfLines={1}>
                To: {item.destination_location.address}
              </Text>
            </View>
          )}
          {item.notes && (
            <View style={styles.detailRow}>
              <Ionicons name="document-text" size={16} color={COLORS.textSecondary} />
              <Text style={styles.notesText} numberOfLines={2}>{item.notes}</Text>
            </View>
          )}
        </View>

        {/* Photos Section */}
        {item.photos && item.photos.length > 0 && (
          <View style={styles.photosSection}>
            <View style={styles.photosSectionHeader}>
              <Ionicons name="camera" size={16} color={COLORS.textSecondary} />
              <Text style={styles.photosLabel}>{item.photos.length} Photo{item.photos.length > 1 ? 's' : ''}</Text>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.photosScroll}>
              {item.photos.map((photo, index) => (
                <TouchableOpacity
                  key={index}
                  onPress={() => {
                    setSelectedPhoto(photo);
                    setPhotoViewerVisible(true);
                  }}
                >
                  <Image
                    source={{ uri: photo.startsWith('data:') ? photo : `data:image/jpeg;base64,${photo}` }}
                    style={styles.photoThumbnail}
                    resizeMode="cover"
                  />
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        )}

        <View style={styles.requestFooter}>
          <Text style={styles.timeText}>
            {new Date(item.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </Text>
          <TouchableOpacity
            style={styles.quoteButton}
            onPress={() => handleQuote(item)}
          >
            <Text style={styles.quoteButtonText}>Submit Quote</Text>
          </TouchableOpacity>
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
        <Text style={styles.title}>Available Requests</Text>
        <TouchableOpacity onPress={onRefresh}>
          <Ionicons name="refresh" size={24} color={COLORS.primary} />
        </TouchableOpacity>
      </View>

      <FlatList
        data={requests}
        renderItem={renderRequest}
        keyExtractor={(item) => item.request_id}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Ionicons name="document-text-outline" size={60} color={COLORS.border} />
            <Text style={styles.emptyText}>No available requests</Text>
            <Text style={styles.emptySubtext}>
              New requests will appear here when customers need help
            </Text>
          </View>
        }
      />

      <Modal
        visible={quoteModalVisible}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setQuoteModalVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalContainer}
        >
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Submit Quote</Text>
              <TouchableOpacity onPress={() => setQuoteModalVisible(false)}>
                <Ionicons name="close" size={24} color={COLORS.text} />
              </TouchableOpacity>
            </View>

            {selectedRequest && (
              <View style={styles.modalRequestInfo}>
                <Text style={styles.modalServiceType}>
                  {getServiceLabel(selectedRequest.service_type)}
                </Text>
                <Text style={styles.modalCustomer}>
                  Customer: {selectedRequest.customer_name}
                </Text>
              </View>
            )}

            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Price ($) *</Text>
              <TextInput
                style={styles.input}
                placeholder="Enter your price"
                placeholderTextColor={COLORS.textLight}
                value={price}
                onChangeText={setPrice}
                keyboardType="decimal-pad"
              />
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>ETA (minutes) *</Text>
              <TextInput
                style={styles.input}
                placeholder="Estimated arrival time"
                placeholderTextColor={COLORS.textLight}
                value={eta}
                onChangeText={setEta}
                keyboardType="number-pad"
              />
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Notes (optional)</Text>
              <TextInput
                style={[styles.input, styles.textArea]}
                placeholder="Any additional information for the customer"
                placeholderTextColor={COLORS.textLight}
                value={quoteNotes}
                onChangeText={setQuoteNotes}
                multiline
                numberOfLines={3}
              />
            </View>

            <TouchableOpacity
              style={[styles.submitButton, submittingQuote && styles.submitButtonDisabled]}
              onPress={submitQuote}
              disabled={submittingQuote}
            >
              {submittingQuote ? (
                <ActivityIndicator color={COLORS.white} />
              ) : (
                <Text style={styles.submitButtonText}>Submit Quote</Text>
              )}
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Photo Viewer Modal */}
      <Modal
        visible={photoViewerVisible}
        animationType="fade"
        transparent={true}
        onRequestClose={() => setPhotoViewerVisible(false)}
      >
        <View style={styles.photoViewerContainer}>
          <TouchableOpacity
            style={styles.photoViewerClose}
            onPress={() => setPhotoViewerVisible(false)}
          >
            <Ionicons name="close-circle" size={36} color={COLORS.white} />
          </TouchableOpacity>
          {selectedPhoto && (
            <Image
              source={{ uri: selectedPhoto.startsWith('data:') ? selectedPhoto : `data:image/jpeg;base64,${selectedPhoto}` }}
              style={styles.photoViewerImage}
              resizeMode="contain"
            />
          )}
        </View>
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
    backgroundColor: COLORS.background,
    justifyContent: 'center',
    alignItems: 'center',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: SIZES.padding,
    paddingTop: SIZES.padding,
    paddingBottom: 8,
  },
  title: {
    fontSize: SIZES.h2,
    fontWeight: 'bold',
    color: COLORS.text,
  },
  listContent: {
    paddingHorizontal: SIZES.padding,
    paddingBottom: 20,
  },
  requestCard: {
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
  requestHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  serviceBadge: {
    backgroundColor: COLORS.primaryLight + '30',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
  },
  serviceText: {
    fontSize: SIZES.body3,
    fontWeight: '600',
    color: COLORS.primary,
  },
  distanceContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  distanceText: {
    fontSize: SIZES.body3,
    color: COLORS.primary,
    marginLeft: 4,
    fontWeight: '500',
  },
  requestDetails: {
    marginBottom: 12,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 8,
  },
  detailText: {
    flex: 1,
    fontSize: SIZES.body2,
    color: COLORS.text,
    marginLeft: 8,
  },
  notesText: {
    flex: 1,
    fontSize: SIZES.body3,
    color: COLORS.textSecondary,
    marginLeft: 8,
    fontStyle: 'italic',
  },
  requestFooter: {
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
  quoteButton: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: SIZES.radius,
  },
  quoteButtonText: {
    fontSize: SIZES.body2,
    fontWeight: '600',
    color: COLORS.white,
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
    textAlign: 'center',
  },
  modalContainer: {
    flex: 1,
    backgroundColor: COLORS.overlay,
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: SIZES.paddingLarge,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  modalTitle: {
    fontSize: SIZES.h3,
    fontWeight: 'bold',
    color: COLORS.text,
  },
  modalRequestInfo: {
    backgroundColor: COLORS.background,
    padding: 12,
    borderRadius: SIZES.radius,
    marginBottom: 20,
  },
  modalServiceType: {
    fontSize: SIZES.body1,
    fontWeight: '600',
    color: COLORS.primary,
  },
  modalCustomer: {
    fontSize: SIZES.body2,
    color: COLORS.textSecondary,
    marginTop: 4,
  },
  inputGroup: {
    marginBottom: 16,
  },
  inputLabel: {
    fontSize: SIZES.body2,
    fontWeight: '500',
    color: COLORS.text,
    marginBottom: 8,
  },
  input: {
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: SIZES.radius,
    padding: 12,
    fontSize: SIZES.body2,
    color: COLORS.text,
  },
  textArea: {
    minHeight: 80,
    textAlignVertical: 'top',
  },
  submitButton: {
    backgroundColor: COLORS.primary,
    height: SIZES.buttonHeight,
    borderRadius: SIZES.radius,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 8,
  },
  submitButtonDisabled: {
    opacity: 0.6,
  },
  submitButtonText: {
    fontSize: SIZES.body1,
    fontWeight: '600',
    color: COLORS.white,
  },
  // Emergency badge styles
  emergencyBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.error,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    alignSelf: 'flex-start',
    marginBottom: 8,
    gap: 4,
  },
  emergencyText: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.white,
    letterSpacing: 1,
  },
  // Photo styles
  photosSection: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  photosSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
    gap: 6,
  },
  photosLabel: {
    fontSize: SIZES.body3,
    color: COLORS.textSecondary,
    fontWeight: '500',
  },
  photosScroll: {
    flexDirection: 'row',
  },
  photoThumbnail: {
    width: 80,
    height: 80,
    borderRadius: 8,
    marginRight: 8,
    backgroundColor: COLORS.border,
  },
  // Photo viewer modal
  photoViewerContainer: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.95)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  photoViewerClose: {
    position: 'absolute',
    top: 50,
    right: 20,
    zIndex: 10,
  },
  photoViewerImage: {
    width: width - 40,
    height: '80%',
  },
});
