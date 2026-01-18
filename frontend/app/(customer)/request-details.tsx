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
  Alert,
  Image,
  TextInput,
} from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { api } from '@/src/services/api';
import { COLORS, SIZES, REQUEST_STATUS, SERVICE_TYPES } from '@/src/constants/theme';

interface Quote {
  quote_id: string;
  company_name: string;
  company_rating: number;
  price: number;
  eta_minutes: number;
  notes?: string;
  status: string;
  created_at: string;
}

interface ServiceRequest {
  request_id: string;
  service_type: string;
  status: string;
  pickup_location: { lat: number; lng: number; address?: string };
  destination_location?: { lat: number; lng: number; address?: string };
  notes?: string;
  photos: string[];
  created_at: string;
  accepted_quote_id?: string;
}

interface Job {
  job_id: string;
  status: string;
  payment_amount: number;
  company?: any;
}

export default function RequestDetailsScreen() {
  const router = useRouter();
  const { requestId } = useLocalSearchParams();
  const [request, setRequest] = useState<ServiceRequest | null>(null);
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [job, setJob] = useState<Job | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [acceptingQuote, setAcceptingQuote] = useState<string | null>(null);
  
  // Promo code state
  const [promoCode, setPromoCode] = useState('');
  const [promoApplied, setPromoApplied] = useState<{
    code: string;
    discount_percent: number;
    message: string;
  } | null>(null);
  const [promoError, setPromoError] = useState('');
  const [applyingPromo, setApplyingPromo] = useState(false);

  useEffect(() => {
    fetchData();
    // Set up polling for real-time updates
    const interval = setInterval(fetchData, 10000);
    return () => clearInterval(interval);
  }, [requestId]);

  const fetchData = async () => {
    try {
      const [requestRes, quotesRes] = await Promise.all([
        api.get(`/requests/${requestId}`),
        api.get(`/requests/${requestId}/quotes`),
      ]);
      
      setRequest(requestRes.data);
      setQuotes(quotesRes.data);

      // If request is accepted/in_progress/completed, fetch job details
      if (['accepted', 'in_progress', 'completed'].includes(requestRes.data.status)) {
        // Find the accepted quote to get job
        const acceptedQuote = quotesRes.data.find((q: Quote) => q.status === 'accepted');
        if (acceptedQuote) {
          // For now, we'll construct a simplified job view
          // In production, you'd fetch the actual job
        }
      }
    } catch (error) {
      console.error('Fetch error:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fetchData();
  }, []);

  const handleAcceptQuote = async (quoteId: string) => {
    Alert.alert(
      'Accept Quote',
      'Are you sure you want to accept this quote? Payment will be authorized.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Accept',
          onPress: async () => {
            setAcceptingQuote(quoteId);
            try {
              const response = await api.put(`/quotes/${quoteId}/accept`);
              Alert.alert(
                'Quote Accepted!',
                'The tow company has been notified and is on their way.',
                [
                  {
                    text: 'Track Job',
                    onPress: () => router.push({
                      pathname: 'job-tracking',
                      params: { jobId: response.data.job_id },
                    }),
                  },
                ]
              );
              fetchData();
            } catch (error: any) {
              Alert.alert('Error', error.response?.data?.detail || 'Failed to accept quote.');
            } finally {
              setAcceptingQuote(null);
            }
          },
        },
      ]
    );
  };

  const handleCancelRequest = async () => {
    Alert.alert(
      'Cancel Request',
      'Are you sure you want to cancel this request?',
      [
        { text: 'No', style: 'cancel' },
        {
          text: 'Yes, Cancel',
          style: 'destructive',
          onPress: async () => {
            try {
              await api.put(`/requests/${requestId}/cancel`);
              Alert.alert('Request Cancelled', 'Your request has been cancelled.');
              router.back();
            } catch (error: any) {
              Alert.alert('Error', error.response?.data?.detail || 'Failed to cancel request.');
            }
          },
        },
      ]
    );
  };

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

  const renderStars = (rating: number) => {
    return (
      <View style={styles.starsContainer}>
        {[1, 2, 3, 4, 5].map((star) => (
          <Ionicons
            key={star}
            name={star <= rating ? 'star' : 'star-outline'}
            size={14}
            color={star <= rating ? '#FFC107' : COLORS.border}
          />
        ))}
        <Text style={styles.ratingText}>{rating.toFixed(1)}</Text>
      </View>
    );
  };

  // Promo code functions
  const handleApplyPromo = async () => {
    if (!promoCode.trim()) {
      setPromoError('Please enter a promo code');
      return;
    }
    
    setApplyingPromo(true);
    setPromoError('');
    
    try {
      // Use a sample order amount for validation (we'll use actual quote price when accepting)
      const response = await api.post('/promo-codes/validate', {
        code: promoCode.trim(),
        order_amount: 100, // Sample amount for validation
      });
      
      if (response.data.valid) {
        setPromoApplied({
          code: response.data.code,
          discount_percent: response.data.discount_percent,
          message: response.data.message,
        });
        setPromoCode('');
      } else {
        setPromoError(response.data.message);
      }
    } catch (error: any) {
      setPromoError(error.response?.data?.detail || 'Invalid promo code');
    } finally {
      setApplyingPromo(false);
    }
  };

  const handleRemovePromo = () => {
    setPromoApplied(null);
    setPromoError('');
  };

  // Calculate discounted price
  const getDiscountedPrice = (originalPrice: number) => {
    if (!promoApplied) return originalPrice;
    const discount = originalPrice * (promoApplied.discount_percent / 100);
    return originalPrice - discount;
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </SafeAreaView>
    );
  }

  if (!request) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.errorContainer}>
          <Ionicons name="alert-circle" size={60} color={COLORS.error} />
          <Text style={styles.errorText}>Request not found</Text>
          <TouchableOpacity onPress={() => router.back()}>
            <Text style={styles.backLink}>Go Back</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  const statusInfo = getStatusInfo(request.status);
  const canCancel = ['pending', 'quoted'].includes(request.status);
  const showQuotes = ['pending', 'quoted'].includes(request.status);
  const pendingQuotes = quotes.filter((q) => q.status === 'pending');

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={24} color={COLORS.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Request Details</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView
        style={styles.scrollView}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
      >
        <View style={styles.statusCard}>
          <View style={[styles.statusBadge, { backgroundColor: statusInfo.color + '20' }]}>
            <Text style={[styles.statusText, { color: statusInfo.color }]}>
              {statusInfo.label}
            </Text>
          </View>
          <Text style={styles.serviceType}>{getServiceLabel(request.service_type)}</Text>
          <Text style={styles.requestDate}>
            {new Date(request.created_at).toLocaleString()}
          </Text>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Pickup Location</Text>
          <View style={styles.locationCard}>
            <Ionicons name="location" size={20} color={COLORS.primary} />
            <Text style={styles.locationText}>
              {request.pickup_location?.address || 'Location coordinates set'}
            </Text>
          </View>
        </View>

        {request.destination_location && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Destination</Text>
            <View style={styles.locationCard}>
              <Ionicons name="flag" size={20} color={COLORS.success} />
              <Text style={styles.locationText}>
                {request.destination_location?.address || 'Destination set'}
              </Text>
            </View>
          </View>
        )}

        {request.notes && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Notes</Text>
            <Text style={styles.notesText}>{request.notes}</Text>
          </View>
        )}

        {request.photos && request.photos.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Photos</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View style={styles.photosContainer}>
                {request.photos.map((photo, index) => (
                  <Image key={index} source={{ uri: photo }} style={styles.photo} />
                ))}
              </View>
            </ScrollView>
          </View>
        )}

        {showQuotes && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>
              Quotes {pendingQuotes.length > 0 ? `(${pendingQuotes.length})` : ''}
            </Text>

            {/* Promo Code Section */}
            {pendingQuotes.length > 0 && (
              <View style={styles.promoSection}>
                {!promoApplied ? (
                  <>
                    <View style={styles.promoInputRow}>
                      <TextInput
                        style={styles.promoInput}
                        placeholder="Enter promo code"
                        placeholderTextColor={COLORS.textSecondary}
                        value={promoCode}
                        onChangeText={(text) => {
                          setPromoCode(text.toUpperCase());
                          setPromoError('');
                        }}
                        autoCapitalize="characters"
                        editable={!applyingPromo}
                      />
                      <TouchableOpacity
                        style={[styles.promoApplyBtn, !promoCode.trim() && styles.promoApplyBtnDisabled]}
                        onPress={handleApplyPromo}
                        disabled={applyingPromo || !promoCode.trim()}
                      >
                        {applyingPromo ? (
                          <ActivityIndicator size="small" color={COLORS.white} />
                        ) : (
                          <Text style={styles.promoApplyBtnText}>Apply</Text>
                        )}
                      </TouchableOpacity>
                    </View>
                    {promoError ? (
                      <Text style={styles.promoError}>{promoError}</Text>
                    ) : (
                      <Text style={styles.promoHint}>Try: FIRST10, WELCOME20, or SAVE5</Text>
                    )}
                  </>
                ) : (
                  <View style={styles.promoAppliedBadge}>
                    <View style={styles.promoAppliedInfo}>
                      <Ionicons name="pricetag" size={18} color={COLORS.success} />
                      <View>
                        <Text style={styles.promoAppliedCode}>{promoApplied.code}</Text>
                        <Text style={styles.promoAppliedMsg}>{promoApplied.message}</Text>
                      </View>
                    </View>
                    <TouchableOpacity onPress={handleRemovePromo}>
                      <Ionicons name="close-circle" size={22} color={COLORS.textSecondary} />
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            )}
            
            {pendingQuotes.length === 0 ? (
              <View style={styles.emptyQuotes}>
                <ActivityIndicator size="small" color={COLORS.primary} />
                <Text style={styles.emptyQuotesText}>
                  Waiting for quotes from nearby tow companies...
                </Text>
              </View>
            ) : (
              pendingQuotes.map((quote) => (
                <View key={quote.quote_id} style={styles.quoteCard}>
                  <View style={styles.quoteHeader}>
                    <View>
                      <Text style={styles.companyName}>{quote.company_name}</Text>
                      {renderStars(quote.company_rating)}
                    </View>
                    <View style={styles.priceContainer}>
                      {promoApplied ? (
                        <>
                          <Text style={styles.originalPrice}>${quote.price.toFixed(2)}</Text>
                          <Text style={styles.discountedPrice}>
                            ${getDiscountedPrice(quote.price).toFixed(2)}
                          </Text>
                        </>
                      ) : (
                        <>
                          <Text style={styles.priceLabel}>Price</Text>
                          <Text style={styles.price}>${quote.price.toFixed(2)}</Text>
                        </>
                      )}
                    </View>
                  </View>
                  
                  <View style={styles.quoteDetails}>
                    <View style={styles.etaContainer}>
                      <Ionicons name="time-outline" size={16} color={COLORS.textSecondary} />
                      <Text style={styles.etaText}>ETA: {quote.eta_minutes} mins</Text>
                    </View>
                    {quote.notes && (
                      <Text style={styles.quoteNotes}>{quote.notes}</Text>
                    )}
                  </View>
                  
                  <TouchableOpacity
                    style={styles.acceptButton}
                    onPress={() => handleAcceptQuote(quote.quote_id)}
                    disabled={acceptingQuote !== null}
                  >
                    {acceptingQuote === quote.quote_id ? (
                      <ActivityIndicator color={COLORS.white} />
                    ) : (
                      <Text style={styles.acceptButtonText}>Accept Quote</Text>
                    )}
                  </TouchableOpacity>
                </View>
              ))
            )}
          </View>
        )}

        {['accepted', 'in_progress'].includes(request.status) && (
          <View style={styles.section}>
            <TouchableOpacity
              style={styles.trackButton}
              onPress={() => {
                // Find the job ID - in production, this would come from the API
                router.push({
                  pathname: 'job-tracking',
                  params: { requestId: request.request_id },
                });
              }}
            >
              <Ionicons name="navigate" size={20} color={COLORS.white} />
              <Text style={styles.trackButtonText}>Track Your Help</Text>
            </TouchableOpacity>
          </View>
        )}

        {request.status === 'completed' && (
          <View style={styles.section}>
            <View style={styles.completedCard}>
              <Ionicons name="checkmark-circle" size={48} color={COLORS.success} />
              <Text style={styles.completedText}>Service Completed</Text>
              <TouchableOpacity
                style={styles.rateButton}
                onPress={() => Alert.alert('Rating', 'Rating feature coming soon!')}
              >
                <Text style={styles.rateButtonText}>Rate Service</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {canCancel && (
          <TouchableOpacity style={styles.cancelButton} onPress={handleCancelRequest}>
            <Text style={styles.cancelButtonText}>Cancel Request</Text>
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
  scrollView: {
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
    marginBottom: 12,
  },
  statusText: {
    fontSize: SIZES.body2,
    fontWeight: '600',
  },
  serviceType: {
    fontSize: SIZES.h3,
    fontWeight: 'bold',
    color: COLORS.text,
    marginBottom: 4,
  },
  requestDate: {
    fontSize: SIZES.body3,
    color: COLORS.textSecondary,
  },
  section: {
    paddingHorizontal: SIZES.padding,
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: SIZES.body1,
    fontWeight: '600',
    color: COLORS.text,
    marginBottom: 8,
  },
  locationCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    padding: SIZES.padding,
    borderRadius: SIZES.radius,
  },
  locationText: {
    flex: 1,
    fontSize: SIZES.body2,
    color: COLORS.text,
    marginLeft: 12,
  },
  notesText: {
    fontSize: SIZES.body2,
    color: COLORS.textSecondary,
    backgroundColor: COLORS.surface,
    padding: SIZES.padding,
    borderRadius: SIZES.radius,
  },
  photosContainer: {
    flexDirection: 'row',
    gap: 12,
  },
  photo: {
    width: 120,
    height: 90,
    borderRadius: SIZES.radius,
  },
  emptyQuotes: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    padding: SIZES.padding,
    borderRadius: SIZES.radius,
  },
  emptyQuotesText: {
    fontSize: SIZES.body2,
    color: COLORS.textSecondary,
    marginLeft: 12,
    flex: 1,
  },
  quoteCard: {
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
  quoteHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  companyName: {
    fontSize: SIZES.body1,
    fontWeight: '600',
    color: COLORS.text,
    marginBottom: 4,
  },
  starsContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  ratingText: {
    fontSize: SIZES.body3,
    color: COLORS.textSecondary,
    marginLeft: 4,
  },
  priceContainer: {
    alignItems: 'flex-end',
  },
  priceLabel: {
    fontSize: SIZES.caption,
    color: COLORS.textSecondary,
  },
  price: {
    fontSize: SIZES.h3,
    fontWeight: 'bold',
    color: COLORS.success,
  },
  quoteDetails: {
    marginBottom: 12,
  },
  etaContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  etaText: {
    fontSize: SIZES.body2,
    color: COLORS.textSecondary,
    marginLeft: 6,
  },
  quoteNotes: {
    fontSize: SIZES.body3,
    color: COLORS.textSecondary,
    marginTop: 8,
    fontStyle: 'italic',
  },
  acceptButton: {
    backgroundColor: COLORS.primary,
    height: 44,
    borderRadius: SIZES.radius,
    justifyContent: 'center',
    alignItems: 'center',
  },
  acceptButtonText: {
    fontSize: SIZES.body1,
    fontWeight: '600',
    color: COLORS.white,
  },
  trackButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.primary,
    height: SIZES.buttonHeight,
    borderRadius: SIZES.radius,
    gap: 8,
  },
  trackButtonText: {
    fontSize: SIZES.body1,
    fontWeight: '600',
    color: COLORS.white,
  },
  completedCard: {
    backgroundColor: COLORS.surface,
    borderRadius: SIZES.radius,
    padding: SIZES.paddingLarge,
    alignItems: 'center',
  },
  completedText: {
    fontSize: SIZES.h4,
    fontWeight: '600',
    color: COLORS.success,
    marginTop: 12,
    marginBottom: 16,
  },
  rateButton: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: SIZES.radius,
  },
  rateButtonText: {
    fontSize: SIZES.body1,
    fontWeight: '600',
    color: COLORS.white,
  },
  cancelButton: {
    marginHorizontal: SIZES.padding,
    marginTop: 8,
    padding: SIZES.padding,
    borderRadius: SIZES.radius,
    borderWidth: 1,
    borderColor: COLORS.error,
    alignItems: 'center',
  },
  cancelButtonText: {
    fontSize: SIZES.body1,
    fontWeight: '600',
    color: COLORS.error,
  },
  // Promo code styles
  promoSection: {
    backgroundColor: COLORS.surface,
    borderRadius: SIZES.radius,
    padding: 12,
    marginBottom: 12,
  },
  promoInputRow: {
    flexDirection: 'row',
    gap: 10,
  },
  promoInput: {
    flex: 1,
    height: 44,
    backgroundColor: COLORS.background,
    borderRadius: 8,
    paddingHorizontal: 12,
    fontSize: SIZES.body2,
    color: COLORS.text,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  promoApplyBtn: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 20,
    height: 44,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  promoApplyBtnDisabled: {
    backgroundColor: COLORS.textSecondary,
  },
  promoApplyBtnText: {
    color: COLORS.white,
    fontSize: SIZES.body2,
    fontWeight: '600',
  },
  promoError: {
    color: COLORS.error,
    fontSize: SIZES.body3,
    marginTop: 8,
  },
  promoHint: {
    color: COLORS.textSecondary,
    fontSize: SIZES.body3,
    marginTop: 8,
  },
  promoAppliedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.success + '15',
    borderRadius: 8,
    padding: 12,
    borderWidth: 1,
    borderColor: COLORS.success + '30',
  },
  promoAppliedInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  promoAppliedCode: {
    fontSize: SIZES.body2,
    fontWeight: '600',
    color: COLORS.success,
  },
  promoAppliedMsg: {
    fontSize: SIZES.body3,
    color: COLORS.textSecondary,
  },
  originalPrice: {
    fontSize: SIZES.body3,
    color: COLORS.textSecondary,
    textDecorationLine: 'line-through',
  },
  discountedPrice: {
    fontSize: SIZES.h3,
    fontWeight: 'bold',
    color: COLORS.success,
  },
});
