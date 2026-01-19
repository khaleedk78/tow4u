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
  Share,
  TextInput,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { api } from '@/src/services/api';
import { COLORS, SIZES } from '@/src/constants/theme';
import { BrandHeader } from '@/src/components/BrandHeader';

interface ReferralInfo {
  referral_code: string;
  total_referrals: number;
  total_earned: number;
  reward_amount: number;
  referred_users: { name: string; created_at: string }[];
}

export default function ReferralScreen() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [referralInfo, setReferralInfo] = useState<ReferralInfo | null>(null);
  const [referralCode, setReferralCode] = useState('');
  const [applying, setApplying] = useState(false);
  const [credits, setCredits] = useState(0);

  useEffect(() => {
    fetchReferralInfo();
    fetchCredits();
  }, []);

  const fetchReferralInfo = async () => {
    try {
      const response = await api.get('/referral');
      setReferralInfo(response.data);
    } catch (error) {
      console.error('Fetch referral error:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchCredits = async () => {
    try {
      const response = await api.get('/credits');
      setCredits(response.data.balance || 0);
    } catch (error) {
      console.error('Fetch credits error:', error);
    }
  };

  const handleCopyCode = async () => {
    if (referralInfo) {
      await Clipboard.setStringAsync(referralInfo.referral_code);
      Alert.alert('Copied!', 'Referral code copied to clipboard');
    }
  };

  const handleShare = async () => {
    if (!referralInfo) return;

    try {
      await Share.share({
        message: `Use my TOW4U referral code ${referralInfo.referral_code} and we both get $${referralInfo.reward_amount} credit! Download the app: https://tow4u.app`,
        title: 'TOW4U Referral',
      });
    } catch (error) {
      console.error('Share error:', error);
    }
  };

  const handleApplyCode = async () => {
    if (!referralCode.trim()) {
      Alert.alert('Error', 'Please enter a referral code');
      return;
    }

    setApplying(true);
    try {
      const response = await api.post('/referral/apply', {
        code: referralCode.trim(),
      });

      Alert.alert('Success! 🎉', response.data.message);
      setReferralCode('');
      fetchCredits();
    } catch (error: any) {
      Alert.alert('Error', error.response?.data?.detail || 'Invalid referral code');
    } finally {
      setApplying(false);
    }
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
        <Text style={styles.title}>Referral Program</Text>
        <View style={{ width: 32 }} />
      </View>

      <ScrollView style={styles.content}>
        {/* Credits Balance */}
        <View style={styles.creditsCard}>
          <View style={styles.creditsIcon}>
            <Ionicons name="wallet" size={32} color={COLORS.success} />
          </View>
          <View>
            <Text style={styles.creditsLabel}>Your Credits</Text>
            <Text style={styles.creditsAmount}>${credits.toFixed(2)}</Text>
          </View>
        </View>

        {/* Your Referral Code */}
        <View style={styles.codeCard}>
          <Text style={styles.codeTitle}>🎁 Your Referral Code</Text>
          <View style={styles.codeContainer}>
            <Text style={styles.code}>{referralInfo?.referral_code || 'Loading...'}</Text>
            <TouchableOpacity onPress={handleCopyCode} style={styles.copyButton}>
              <Ionicons name="copy" size={20} color={COLORS.primary} />
            </TouchableOpacity>
          </View>
          
          <Text style={styles.earnDescription}>
            Share your code with friends. You both get{' '}
            <Text style={styles.earnAmount}>${referralInfo?.reward_amount || 10}</Text>
            {' '}credit when they sign up!
          </Text>

          <TouchableOpacity style={styles.shareButton} onPress={handleShare}>
            <Ionicons name="share-social" size={20} color={COLORS.white} />
            <Text style={styles.shareButtonText}>Share Code</Text>
          </TouchableOpacity>
        </View>

        {/* Stats */}
        <View style={styles.statsContainer}>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>{referralInfo?.total_referrals || 0}</Text>
            <Text style={styles.statLabel}>Total Referrals</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>${referralInfo?.total_earned || 0}</Text>
            <Text style={styles.statLabel}>Total Earned</Text>
          </View>
        </View>

        {/* Apply Code */}
        <View style={styles.applyCard}>
          <Text style={styles.applyTitle}>Have a referral code?</Text>
          <View style={styles.applyInputContainer}>
            <TextInput
              style={styles.applyInput}
              placeholder="Enter code"
              placeholderTextColor={COLORS.textSecondary}
              value={referralCode}
              onChangeText={setReferralCode}
              autoCapitalize="characters"
            />
            <TouchableOpacity 
              style={[styles.applyButton, applying && styles.applyButtonDisabled]}
              onPress={handleApplyCode}
              disabled={applying}
            >
              {applying ? (
                <ActivityIndicator size="small" color={COLORS.white} />
              ) : (
                <Text style={styles.applyButtonText}>Apply</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>

        {/* How It Works */}
        <View style={styles.howItWorksCard}>
          <Text style={styles.howItWorksTitle}>How It Works</Text>
          <View style={styles.step}>
            <View style={styles.stepNumber}><Text style={styles.stepNumberText}>1</Text></View>
            <Text style={styles.stepText}>Share your unique code with friends</Text>
          </View>
          <View style={styles.step}>
            <View style={styles.stepNumber}><Text style={styles.stepNumberText}>2</Text></View>
            <Text style={styles.stepText}>They sign up and enter your code</Text>
          </View>
          <View style={styles.step}>
            <View style={styles.stepNumber}><Text style={styles.stepNumberText}>3</Text></View>
            <Text style={styles.stepText}>You both get ${referralInfo?.reward_amount || 10} credit!</Text>
          </View>
        </View>

        {/* Referred Users */}
        {referralInfo && referralInfo.referred_users.length > 0 && (
          <View style={styles.referredCard}>
            <Text style={styles.referredTitle}>Your Referrals</Text>
            {referralInfo.referred_users.map((user, index) => (
              <View key={index} style={styles.referredUser}>
                <View style={styles.userAvatar}>
                  <Ionicons name="person" size={16} color={COLORS.primary} />
                </View>
                <Text style={styles.userName}>{user.name}</Text>
                <Text style={styles.userDate}>
                  {new Date(user.created_at).toLocaleDateString()}
                </Text>
              </View>
            ))}
          </View>
        )}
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
  content: {
    flex: 1,
    padding: 16,
  },
  creditsCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.success + '15',
    padding: 20,
    borderRadius: 16,
    marginBottom: 16,
    gap: 16,
  },
  creditsIcon: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: COLORS.success + '20',
    justifyContent: 'center',
    alignItems: 'center',
  },
  creditsLabel: {
    fontSize: 14,
    color: COLORS.textSecondary,
  },
  creditsAmount: {
    fontSize: 32,
    fontWeight: '700',
    color: COLORS.success,
  },
  codeCard: {
    backgroundColor: COLORS.surface,
    padding: 20,
    borderRadius: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: COLORS.primary + '30',
  },
  codeTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: COLORS.text,
    marginBottom: 16,
    textAlign: 'center',
  },
  codeContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.primary + '10',
    padding: 16,
    borderRadius: 12,
    marginBottom: 16,
    gap: 12,
  },
  code: {
    fontSize: 24,
    fontWeight: '700',
    color: COLORS.primary,
    letterSpacing: 2,
  },
  copyButton: {
    padding: 8,
  },
  earnDescription: {
    fontSize: 14,
    color: COLORS.textSecondary,
    textAlign: 'center',
    marginBottom: 16,
    lineHeight: 20,
  },
  earnAmount: {
    fontWeight: '700',
    color: COLORS.success,
  },
  shareButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.primary,
    padding: 14,
    borderRadius: 12,
    gap: 8,
  },
  shareButtonText: {
    color: COLORS.white,
    fontSize: 16,
    fontWeight: '600',
  },
  statsContainer: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 16,
  },
  statCard: {
    flex: 1,
    backgroundColor: COLORS.surface,
    padding: 20,
    borderRadius: 16,
    alignItems: 'center',
  },
  statValue: {
    fontSize: 28,
    fontWeight: '700',
    color: COLORS.primary,
  },
  statLabel: {
    fontSize: 13,
    color: COLORS.textSecondary,
    marginTop: 4,
  },
  applyCard: {
    backgroundColor: COLORS.surface,
    padding: 16,
    borderRadius: 16,
    marginBottom: 16,
  },
  applyTitle: {
    fontSize: 14,
    fontWeight: '500',
    color: COLORS.text,
    marginBottom: 12,
  },
  applyInputContainer: {
    flexDirection: 'row',
    gap: 12,
  },
  applyInput: {
    flex: 1,
    backgroundColor: COLORS.background,
    padding: 14,
    borderRadius: 12,
    fontSize: 16,
    color: COLORS.text,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  applyButton: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 24,
    borderRadius: 12,
    justifyContent: 'center',
  },
  applyButtonDisabled: {
    opacity: 0.6,
  },
  applyButtonText: {
    color: COLORS.white,
    fontSize: 14,
    fontWeight: '600',
  },
  howItWorksCard: {
    backgroundColor: COLORS.surface,
    padding: 16,
    borderRadius: 16,
    marginBottom: 16,
  },
  howItWorksTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.text,
    marginBottom: 16,
  },
  step: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 12,
  },
  stepNumber: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: COLORS.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  stepNumberText: {
    color: COLORS.white,
    fontSize: 14,
    fontWeight: '600',
  },
  stepText: {
    flex: 1,
    fontSize: 14,
    color: COLORS.text,
  },
  referredCard: {
    backgroundColor: COLORS.surface,
    padding: 16,
    borderRadius: 16,
    marginBottom: 40,
  },
  referredTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.text,
    marginBottom: 12,
  },
  referredUser: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  userAvatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: COLORS.primary + '20',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  userName: {
    flex: 1,
    fontSize: 14,
    color: COLORS.text,
  },
  userDate: {
    fontSize: 12,
    color: COLORS.textSecondary,
  },
});
