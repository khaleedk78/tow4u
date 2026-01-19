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
  Modal,
  TextInput,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { api } from '@/src/services/api';
import { COLORS, SIZES } from '@/src/constants/theme';
import { BrandHeader } from '@/src/components/BrandHeader';

interface PaymentMethod {
  method_id: string;
  type: string;
  card_last_four?: string;
  card_brand?: string;
  card_exp_month?: number;
  card_exp_year?: number;
  is_default: boolean;
}

export default function PaymentMethodsScreen() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [methods, setMethods] = useState<PaymentMethod[]>([]);
  const [showAddModal, setShowAddModal] = useState(false);
  const [adding, setAdding] = useState(false);
  
  // Form state
  const [cardNumber, setCardNumber] = useState('');
  const [expMonth, setExpMonth] = useState('');
  const [expYear, setExpYear] = useState('');
  const [isDefault, setIsDefault] = useState(false);

  useEffect(() => {
    fetchMethods();
  }, []);

  const fetchMethods = async () => {
    try {
      const response = await api.get('/payment-methods');
      setMethods(response.data);
    } catch (error) {
      console.error('Fetch payment methods error:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleAddCard = async () => {
    if (cardNumber.length < 4) {
      Alert.alert('Error', 'Please enter a valid card number');
      return;
    }

    setAdding(true);
    try {
      // In production, this would integrate with Stripe
      await api.post('/payment-methods', {
        type: 'card',
        card_last_four: cardNumber.slice(-4),
        card_brand: getCardBrand(cardNumber),
        card_exp_month: parseInt(expMonth) || 12,
        card_exp_year: parseInt(expYear) || 2025,
        is_default: isDefault || methods.length === 0,
      });

      Alert.alert('Success', 'Payment method added');
      setShowAddModal(false);
      resetForm();
      fetchMethods();
    } catch (error: any) {
      Alert.alert('Error', error.response?.data?.detail || 'Failed to add payment method');
    } finally {
      setAdding(false);
    }
  };

  const handleDelete = async (methodId: string) => {
    Alert.alert(
      'Remove Payment Method',
      'Are you sure you want to remove this payment method?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: async () => {
            try {
              await api.delete(`/payment-methods/${methodId}`);
              fetchMethods();
            } catch (error) {
              Alert.alert('Error', 'Failed to remove payment method');
            }
          },
        },
      ]
    );
  };

  const handleSetDefault = async (methodId: string) => {
    try {
      await api.put(`/payment-methods/${methodId}/default`);
      fetchMethods();
    } catch (error) {
      Alert.alert('Error', 'Failed to set default payment method');
    }
  };

  const getCardBrand = (number: string) => {
    const firstDigit = number[0];
    if (firstDigit === '4') return 'Visa';
    if (firstDigit === '5') return 'Mastercard';
    if (firstDigit === '3') return 'Amex';
    return 'Card';
  };

  const getCardIcon = (brand?: string) => {
    switch (brand?.toLowerCase()) {
      case 'visa': return 'card';
      case 'mastercard': return 'card';
      case 'amex': return 'card';
      default: return 'card-outline';
    }
  };

  const resetForm = () => {
    setCardNumber('');
    setExpMonth('');
    setExpYear('');
    setIsDefault(false);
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
        <Text style={styles.title}>Payment Methods</Text>
        <TouchableOpacity 
          style={styles.addButton}
          onPress={() => setShowAddModal(true)}
        >
          <Ionicons name="add" size={24} color={COLORS.white} />
        </TouchableOpacity>
      </View>

      <ScrollView style={styles.content}>
        {/* Digital Wallets */}
        <Text style={styles.sectionTitle}>Digital Wallets</Text>
        <View style={styles.walletsContainer}>
          <TouchableOpacity style={styles.walletButton}>
            <Ionicons name="logo-apple" size={24} color={COLORS.text} />
            <Text style={styles.walletText}>Apple Pay</Text>
            <Text style={styles.walletStatus}>Not Set Up</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.walletButton}>
            <Ionicons name="logo-google" size={24} color={COLORS.text} />
            <Text style={styles.walletText}>Google Pay</Text>
            <Text style={styles.walletStatus}>Not Set Up</Text>
          </TouchableOpacity>
        </View>

        {/* Cards */}
        <Text style={styles.sectionTitle}>Credit & Debit Cards</Text>
        {methods.length === 0 ? (
          <View style={styles.emptyState}>
            <Ionicons name="card-outline" size={48} color={COLORS.textSecondary} />
            <Text style={styles.emptyText}>No cards saved</Text>
            <TouchableOpacity 
              style={styles.addCardButton}
              onPress={() => setShowAddModal(true)}
            >
              <Ionicons name="add-circle" size={20} color={COLORS.white} />
              <Text style={styles.addCardButtonText}>Add Card</Text>
            </TouchableOpacity>
          </View>
        ) : (
          methods.map((method) => (
            <View key={method.method_id} style={styles.cardItem}>
              <View style={styles.cardInfo}>
                <View style={styles.cardIconContainer}>
                  <Ionicons name={getCardIcon(method.card_brand) as any} size={24} color={COLORS.primary} />
                </View>
                <View style={styles.cardDetails}>
                  <Text style={styles.cardBrand}>
                    {method.card_brand} •••• {method.card_last_four}
                  </Text>
                  <Text style={styles.cardExpiry}>
                    Expires {method.card_exp_month}/{method.card_exp_year}
                  </Text>
                </View>
              </View>
              <View style={styles.cardActions}>
                {method.is_default ? (
                  <View style={styles.defaultBadge}>
                    <Text style={styles.defaultText}>Default</Text>
                  </View>
                ) : (
                  <TouchableOpacity 
                    style={styles.setDefaultButton}
                    onPress={() => handleSetDefault(method.method_id)}
                  >
                    <Text style={styles.setDefaultText}>Set Default</Text>
                  </TouchableOpacity>
                )}
                <TouchableOpacity 
                  onPress={() => handleDelete(method.method_id)}
                  style={styles.deleteButton}
                >
                  <Ionicons name="trash-outline" size={20} color={COLORS.error} />
                </TouchableOpacity>
              </View>
            </View>
          ))
        )}

        {/* Cash Option */}
        <Text style={styles.sectionTitle}>Other Options</Text>
        <View style={styles.cashOption}>
          <View style={styles.cashInfo}>
            <View style={[styles.cardIconContainer, { backgroundColor: COLORS.success + '20' }]}>
              <Ionicons name="cash" size={24} color={COLORS.success} />
            </View>
            <View>
              <Text style={styles.cardBrand}>Cash</Text>
              <Text style={styles.cardExpiry}>Pay the driver directly</Text>
            </View>
          </View>
          <Ionicons name="checkmark-circle" size={24} color={COLORS.success} />
        </View>
      </ScrollView>

      {/* Add Card Modal */}
      <Modal
        visible={showAddModal}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setShowAddModal(false)}
      >
        <SafeAreaView style={styles.modalContainer}>
          <View style={styles.modalHeader}>
            <TouchableOpacity onPress={() => setShowAddModal(false)}>
              <Text style={styles.modalCancel}>Cancel</Text>
            </TouchableOpacity>
            <Text style={styles.modalTitle}>Add Card</Text>
            <View style={{ width: 60 }} />
          </View>

          <View style={styles.modalContent}>
            <Text style={styles.formLabel}>Card Number</Text>
            <TextInput
              style={styles.input}
              placeholder="1234 5678 9012 3456"
              placeholderTextColor={COLORS.textSecondary}
              value={cardNumber}
              onChangeText={setCardNumber}
              keyboardType="number-pad"
              maxLength={16}
            />

            <View style={styles.row}>
              <View style={styles.halfInput}>
                <Text style={styles.formLabel}>Expiry Month</Text>
                <TextInput
                  style={styles.input}
                  placeholder="MM"
                  placeholderTextColor={COLORS.textSecondary}
                  value={expMonth}
                  onChangeText={setExpMonth}
                  keyboardType="number-pad"
                  maxLength={2}
                />
              </View>
              <View style={styles.halfInput}>
                <Text style={styles.formLabel}>Expiry Year</Text>
                <TextInput
                  style={styles.input}
                  placeholder="YY"
                  placeholderTextColor={COLORS.textSecondary}
                  value={expYear}
                  onChangeText={setExpYear}
                  keyboardType="number-pad"
                  maxLength={2}
                />
              </View>
            </View>

            <TouchableOpacity 
              style={styles.checkboxRow}
              onPress={() => setIsDefault(!isDefault)}
            >
              <View style={[styles.checkbox, isDefault && styles.checkboxChecked]}>
                {isDefault && <Ionicons name="checkmark" size={16} color={COLORS.white} />}
              </View>
              <Text style={styles.checkboxLabel}>Set as default payment method</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.submitButton, adding && styles.submitButtonDisabled]}
              onPress={handleAddCard}
              disabled={adding}
            >
              {adding ? (
                <ActivityIndicator color={COLORS.white} />
              ) : (
                <>
                  <Ionicons name="card" size={20} color={COLORS.white} />
                  <Text style={styles.submitButtonText}>Add Card</Text>
                </>
              )}
            </TouchableOpacity>

            <Text style={styles.securityNote}>
              🔒 Your card information is encrypted and secure
            </Text>
          </View>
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
  sectionTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.textSecondary,
    marginTop: 16,
    marginBottom: 12,
  },
  walletsContainer: {
    flexDirection: 'row',
    gap: 12,
  },
  walletButton: {
    flex: 1,
    backgroundColor: COLORS.surface,
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 8,
  },
  walletText: {
    fontSize: 14,
    fontWeight: '500',
    color: COLORS.text,
  },
  walletStatus: {
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  emptyState: {
    alignItems: 'center',
    padding: 40,
    backgroundColor: COLORS.surface,
    borderRadius: 16,
  },
  emptyText: {
    fontSize: 16,
    color: COLORS.textSecondary,
    marginTop: 12,
    marginBottom: 20,
  },
  addCardButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.primary,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 24,
    gap: 8,
  },
  addCardButtonText: {
    color: COLORS.white,
    fontSize: 14,
    fontWeight: '600',
  },
  cardItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    padding: 16,
    borderRadius: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  cardInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  cardIconContainer: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: COLORS.primary + '15',
    justifyContent: 'center',
    alignItems: 'center',
  },
  cardDetails: {
    gap: 2,
  },
  cardBrand: {
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.text,
  },
  cardExpiry: {
    fontSize: 13,
    color: COLORS.textSecondary,
  },
  cardActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  defaultBadge: {
    backgroundColor: COLORS.success + '20',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  defaultText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.success,
  },
  setDefaultButton: {
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  setDefaultText: {
    fontSize: 12,
    color: COLORS.primary,
    fontWeight: '500',
  },
  deleteButton: {
    padding: 8,
  },
  cashOption: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  cashInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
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
    padding: 16,
  },
  formLabel: {
    fontSize: 14,
    fontWeight: '500',
    color: COLORS.text,
    marginBottom: 8,
  },
  input: {
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    padding: 14,
    fontSize: 16,
    color: COLORS.text,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 16,
  },
  row: {
    flexDirection: 'row',
    gap: 12,
  },
  halfInput: {
    flex: 1,
  },
  checkboxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginVertical: 16,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: COLORS.border,
    justifyContent: 'center',
    alignItems: 'center',
  },
  checkboxChecked: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  checkboxLabel: {
    fontSize: 14,
    color: COLORS.text,
  },
  submitButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.primary,
    padding: 16,
    borderRadius: 12,
    marginTop: 8,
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
  securityNote: {
    textAlign: 'center',
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 16,
  },
});
