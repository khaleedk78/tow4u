import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  SafeAreaView,
  ScrollView,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { api } from '@/src/services/api';
import { COLORS, SIZES, SERVICE_TYPES } from '@/src/constants/theme';
import { ReviewModal } from '@/src/components/ReviewModal';

export default function HistoryScreen() {
  const router = useRouter();
  const [history, setHistory] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showReviewModal, setShowReviewModal] = useState(false);
  const [selectedJob, setSelectedJob] = useState<any>(null);

  useEffect(() => {
    fetchHistory();
  }, []);

  const fetchHistory = async () => {
    try {
      const response = await api.get('/history');
      // Fetch review status for each job
      const jobsWithReviews = await Promise.all(
        response.data.map(async (job: any) => {
          try {
            const reviewRes = await api.get(`/reviews/job/${job.job_id}`);
            return { ...job, user_rating: reviewRes.data };
          } catch {
            return { ...job, user_rating: null };
          }
        })
      );
      setHistory(jobsWithReviews);
    } catch (error) {
      console.error('Failed to fetch history:', error);
    } finally {
      setLoading(false);
    }
  };

  const openReviewModal = (job: any) => {
    setSelectedJob(job);
    setShowReviewModal(true);
  };

  const handleReviewSuccess = () => {
    setShowReviewModal(false);
    setSelectedJob(null);
    fetchHistory(); // Refresh to show the new review
  };

  const getServiceLabel = (type: string) => {
    return SERVICE_TYPES.find(s => s.id === type)?.label || type;
  };

  const formatDate = (dateStr: string) => {
    if (!dateStr) return 'N/A';
    const date = new Date(dateStr);
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  };

  const viewReceipt = async (jobId: string) => {
    try {
      const response = await api.get(`/history/${jobId}/receipt`);
      const r = response.data;
      Alert.alert(
        `Receipt #${r.receipt_id}`,
        `Date: ${formatDate(r.date)}\nService: ${getServiceLabel(r.service_type)}\nCompany: ${r.company_name}\n\nPickup: ${r.pickup_address || 'N/A'}\nDestination: ${r.destination_address || 'N/A'}\n\nTotal: $${r.total?.toFixed(2)}\nPayment: ${r.payment_status}`,
        [{ text: 'Close' }]
      );
    } catch (error) {
      Alert.alert('Error', 'Failed to load receipt');
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={24} color={COLORS.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Service History</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView style={styles.content}>
        {loading ? (
          <ActivityIndicator size="large" color={COLORS.primary} style={{ marginTop: 40 }} />
        ) : history.length === 0 ? (
          <View style={styles.emptyState}>
            <Ionicons name="time-outline" size={60} color={COLORS.textSecondary} />
            <Text style={styles.emptyTitle}>No Service History</Text>
            <Text style={styles.emptyText}>Your completed services will appear here</Text>
          </View>
        ) : (
          history.map((job) => (
            <View key={job.job_id} style={styles.historyCard}>
              <View style={styles.cardHeader}>
                <View style={styles.serviceIcon}>
                  <Ionicons name="checkmark-circle" size={24} color={COLORS.success} />
                </View>
                <View style={styles.cardInfo}>
                  <Text style={styles.serviceType}>{getServiceLabel(job.request?.service_type)}</Text>
                  <Text style={styles.cardDate}>{formatDate(job.completed_at)}</Text>
                </View>
                <View style={styles.priceTag}>
                  <Text style={styles.priceText}>${job.payment_amount?.toFixed(0)}</Text>
                </View>
              </View>

              <View style={styles.cardDetails}>
                <View style={styles.detailRow}>
                  <Ionicons name="business" size={16} color={COLORS.textSecondary} />
                  <Text style={styles.detailText}>{job.company?.business_name || 'Company'}</Text>
                </View>
                <View style={styles.detailRow}>
                  <Ionicons name="location" size={16} color={COLORS.textSecondary} />
                  <Text style={styles.detailText} numberOfLines={1}>
                    {job.request?.pickup_location?.address || 'Location'}
                  </Text>
                </View>
              </View>

              {job.user_rating && (
                <View style={styles.ratingSection}>
                  <View style={styles.ratingRow}>
                    <Text style={styles.ratingLabel}>Your Rating:</Text>
                    <View style={styles.stars}>
                      {[1, 2, 3, 4, 5].map((star) => (
                        <Ionicons
                          key={star}
                          name={star <= job.user_rating.rating ? 'star' : 'star-outline'}
                          size={16}
                          color={COLORS.warning}
                        />
                      ))}
                    </View>
                  </View>
                  {job.user_rating.comment && (
                    <Text style={styles.reviewComment} numberOfLines={2}>
                      "{job.user_rating.comment}"
                    </Text>
                  )}
                </View>
              )}

              {!job.user_rating && (
                <TouchableOpacity 
                  style={styles.rateServiceBtn}
                  onPress={() => openReviewModal(job)}
                >
                  <Ionicons name="star-outline" size={16} color={COLORS.warning} />
                  <Text style={styles.rateServiceText}>Rate this service</Text>
                </TouchableOpacity>
              )}

              <View style={styles.cardActions}>
                <TouchableOpacity style={styles.actionBtn} onPress={() => viewReceipt(job.job_id)}>
                  <Ionicons name="receipt-outline" size={18} color={COLORS.primary} />
                  <Text style={styles.actionText}>View Receipt</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.actionBtn} onPress={() => Alert.alert('Support', 'Contact support@tow4u.com')}>
                  <Ionicons name="help-circle-outline" size={18} color={COLORS.textSecondary} />
                  <Text style={[styles.actionText, { color: COLORS.textSecondary }]}>Get Help</Text>
                </TouchableOpacity>
              </View>
            </View>
          ))
        )}
      </ScrollView>

      {/* Review Modal */}
      {selectedJob && (
        <ReviewModal
          visible={showReviewModal}
          onClose={() => {
            setShowReviewModal(false);
            setSelectedJob(null);
          }}
          onSuccess={handleReviewSuccess}
          jobId={selectedJob.job_id}
          companyName={selectedJob.company?.business_name || 'the service provider'}
        />
      )}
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
  historyCard: { backgroundColor: COLORS.surface, borderRadius: SIZES.radius, padding: 16, marginBottom: 16 },
  cardHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  serviceIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: COLORS.success + '15', justifyContent: 'center', alignItems: 'center' },
  cardInfo: { flex: 1, marginLeft: 12 },
  serviceType: { fontSize: SIZES.body1, fontWeight: '600', color: COLORS.text },
  cardDate: { fontSize: SIZES.body3, color: COLORS.textSecondary, marginTop: 2 },
  priceTag: { backgroundColor: COLORS.background, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12 },
  priceText: { fontSize: SIZES.body1, fontWeight: '700', color: COLORS.text },
  cardDetails: { borderTopWidth: 1, borderTopColor: COLORS.border, paddingTop: 12, marginBottom: 12 },
  detailRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
  detailText: { fontSize: SIZES.body3, color: COLORS.textSecondary, flex: 1 },
  ratingSection: { marginBottom: 12, paddingTop: 8, borderTopWidth: 1, borderTopColor: COLORS.border },
  ratingRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 4 },
  ratingLabel: { fontSize: SIZES.body3, color: COLORS.textSecondary, marginRight: 8 },
  stars: { flexDirection: 'row', gap: 2 },
  reviewComment: { fontSize: SIZES.body3, color: COLORS.text, fontStyle: 'italic', marginTop: 4 },
  rateServiceBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: COLORS.warning + '15', paddingVertical: 10, borderRadius: 10, marginBottom: 12 },
  rateServiceText: { fontSize: SIZES.body3, fontWeight: '500', color: COLORS.warning },
  cardActions: { flexDirection: 'row', gap: 12 },
  actionBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.background, paddingVertical: 10, borderRadius: 10, gap: 6 },
  actionText: { fontSize: SIZES.body3, fontWeight: '500', color: COLORS.primary },
});