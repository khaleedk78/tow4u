import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, SIZES } from '@/src/constants/theme';
import { api } from '@/src/services/api';

interface ReviewModalProps {
  visible: boolean;
  onClose: () => void;
  onSuccess: () => void;
  jobId: string;
  companyName?: string;
}

export function ReviewModal({
  visible,
  onClose,
  onSuccess,
  jobId,
  companyName = 'the service provider',
}: ReviewModalProps) {
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    if (rating === 0) {
      Alert.alert('Rating Required', 'Please select a star rating before submitting.');
      return;
    }

    setSubmitting(true);
    try {
      await api.post('/reviews', {
        job_id: jobId,
        rating,
        comment: comment.trim() || undefined,
      });

      Alert.alert(
        'Thank You!',
        'Your review has been submitted successfully.',
        [{ text: 'OK', onPress: onSuccess }]
      );

      // Reset form
      setRating(0);
      setComment('');
    } catch (error: any) {
      console.error('Review submission error:', error);
      const message = error.response?.data?.detail || 'Failed to submit review. Please try again.';
      Alert.alert('Error', message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleClose = () => {
    if (!submitting) {
      setRating(0);
      setComment('');
      onClose();
    }
  };

  const getRatingLabel = (stars: number) => {
    switch (stars) {
      case 1:
        return 'Poor';
      case 2:
        return 'Fair';
      case 3:
        return 'Good';
      case 4:
        return 'Very Good';
      case 5:
        return 'Excellent!';
      default:
        return 'Tap a star to rate';
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={true}
      onRequestClose={handleClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.modalOverlay}
      >
        <View style={styles.modalContent}>
          {/* Header */}
          <View style={styles.modalHeader}>
            <TouchableOpacity
              onPress={handleClose}
              style={styles.closeButton}
              disabled={submitting}
            >
              <Ionicons name="close" size={24} color={COLORS.textSecondary} />
            </TouchableOpacity>
            <Text style={styles.modalTitle}>Rate Your Experience</Text>
            <View style={{ width: 40 }} />
          </View>

          <ScrollView
            style={styles.scrollContent}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {/* Company Info */}
            <View style={styles.companySection}>
              <View style={styles.companyIcon}>
                <Ionicons name="car-sport" size={32} color={COLORS.primary} />
              </View>
              <Text style={styles.companyText}>How was your experience with</Text>
              <Text style={styles.companyName}>{companyName}?</Text>
            </View>

            {/* Star Rating */}
            <View style={styles.ratingSection}>
              <View style={styles.starsContainer}>
                {[1, 2, 3, 4, 5].map((star) => (
                  <TouchableOpacity
                    key={star}
                    onPress={() => setRating(star)}
                    style={styles.starButton}
                    disabled={submitting}
                  >
                    <Ionicons
                      name={star <= rating ? 'star' : 'star-outline'}
                      size={44}
                      color={star <= rating ? COLORS.warning : COLORS.border}
                    />
                  </TouchableOpacity>
                ))}
              </View>
              <Text
                style={[
                  styles.ratingLabel,
                  rating > 0 && styles.ratingLabelActive,
                ]}
              >
                {getRatingLabel(rating)}
              </Text>
            </View>

            {/* Comment Input */}
            <View style={styles.commentSection}>
              <Text style={styles.commentLabel}>Share your feedback (optional)</Text>
              <TextInput
                style={styles.commentInput}
                placeholder="What did you like or what could be improved?"
                placeholderTextColor={COLORS.textSecondary}
                multiline
                numberOfLines={4}
                maxLength={500}
                value={comment}
                onChangeText={setComment}
                editable={!submitting}
                textAlignVertical="top"
              />
              <Text style={styles.characterCount}>
                {comment.length}/500
              </Text>
            </View>

            {/* Quick Feedback Tags */}
            {rating > 0 && rating <= 3 && (
              <View style={styles.tagsSection}>
                <Text style={styles.tagsLabel}>What could be better?</Text>
                <View style={styles.tagsContainer}>
                  {['Wait time', 'Communication', 'Price', 'Service quality'].map((tag) => (
                    <TouchableOpacity
                      key={tag}
                      style={[
                        styles.tag,
                        comment.includes(tag) && styles.tagSelected,
                      ]}
                      onPress={() => {
                        if (comment.includes(tag)) {
                          setComment(comment.replace(tag + '. ', '').replace(tag, ''));
                        } else {
                          setComment((prev) => (prev ? prev + ' ' + tag + '.' : tag + '.'));
                        }
                      }}
                      disabled={submitting}
                    >
                      <Text
                        style={[
                          styles.tagText,
                          comment.includes(tag) && styles.tagTextSelected,
                        ]}
                      >
                        {tag}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            )}

            {rating >= 4 && (
              <View style={styles.tagsSection}>
                <Text style={styles.tagsLabel}>What stood out?</Text>
                <View style={styles.tagsContainer}>
                  {['Fast service', 'Friendly driver', 'Great value', 'Professional'].map((tag) => (
                    <TouchableOpacity
                      key={tag}
                      style={[
                        styles.tag,
                        comment.includes(tag) && styles.tagSelected,
                      ]}
                      onPress={() => {
                        if (comment.includes(tag)) {
                          setComment(comment.replace(tag + '. ', '').replace(tag, ''));
                        } else {
                          setComment((prev) => (prev ? prev + ' ' + tag + '.' : tag + '.'));
                        }
                      }}
                      disabled={submitting}
                    >
                      <Text
                        style={[
                          styles.tagText,
                          comment.includes(tag) && styles.tagTextSelected,
                        ]}
                      >
                        {tag}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            )}
          </ScrollView>

          {/* Submit Button */}
          <View style={styles.submitSection}>
            <TouchableOpacity
              style={[
                styles.submitButton,
                rating === 0 && styles.submitButtonDisabled,
              ]}
              onPress={handleSubmit}
              disabled={submitting || rating === 0}
            >
              {submitting ? (
                <ActivityIndicator size="small" color={COLORS.white} />
              ) : (
                <>
                  <Ionicons name="send" size={20} color={COLORS.white} />
                  <Text style={styles.submitButtonText}>Submit Review</Text>
                </>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.skipButton}
              onPress={handleClose}
              disabled={submitting}
            >
              <Text style={styles.skipButtonText}>Maybe Later</Text>
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '90%',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SIZES.padding,
    paddingTop: 16,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  closeButton: {
    width: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalTitle: {
    fontSize: SIZES.h4,
    fontWeight: '600',
    color: COLORS.text,
  },
  scrollContent: {
    paddingHorizontal: SIZES.padding,
  },
  companySection: {
    alignItems: 'center',
    paddingVertical: 24,
  },
  companyIcon: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: COLORS.primaryLight + '20',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  companyText: {
    fontSize: SIZES.body2,
    color: COLORS.textSecondary,
  },
  companyName: {
    fontSize: SIZES.h4,
    fontWeight: '600',
    color: COLORS.text,
    marginTop: 4,
  },
  ratingSection: {
    alignItems: 'center',
    paddingBottom: 24,
  },
  starsContainer: {
    flexDirection: 'row',
    gap: 8,
  },
  starButton: {
    padding: 4,
  },
  ratingLabel: {
    fontSize: SIZES.body2,
    color: COLORS.textSecondary,
    marginTop: 12,
  },
  ratingLabelActive: {
    color: COLORS.warning,
    fontWeight: '600',
  },
  commentSection: {
    marginBottom: 16,
  },
  commentLabel: {
    fontSize: SIZES.body2,
    fontWeight: '500',
    color: COLORS.text,
    marginBottom: 8,
  },
  commentInput: {
    backgroundColor: COLORS.background,
    borderRadius: 12,
    padding: 16,
    fontSize: SIZES.body2,
    color: COLORS.text,
    minHeight: 100,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  characterCount: {
    fontSize: SIZES.body3,
    color: COLORS.textSecondary,
    textAlign: 'right',
    marginTop: 4,
  },
  tagsSection: {
    marginBottom: 16,
  },
  tagsLabel: {
    fontSize: SIZES.body3,
    color: COLORS.textSecondary,
    marginBottom: 8,
  },
  tagsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  tag: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: COLORS.background,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  tagSelected: {
    backgroundColor: COLORS.primaryLight + '30',
    borderColor: COLORS.primary,
  },
  tagText: {
    fontSize: SIZES.body3,
    color: COLORS.textSecondary,
  },
  tagTextSelected: {
    color: COLORS.primary,
    fontWeight: '500',
  },
  submitSection: {
    padding: SIZES.padding,
    paddingBottom: 32,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  submitButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.primary,
    height: 52,
    borderRadius: 12,
    gap: 8,
  },
  submitButtonDisabled: {
    backgroundColor: COLORS.textSecondary,
  },
  submitButtonText: {
    fontSize: SIZES.body1,
    fontWeight: '600',
    color: COLORS.white,
  },
  skipButton: {
    alignItems: 'center',
    paddingVertical: 12,
    marginTop: 8,
  },
  skipButtonText: {
    fontSize: SIZES.body2,
    color: COLORS.textSecondary,
  },
});
