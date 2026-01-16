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
import { COLORS, SIZES } from '@/src/constants/theme';

const TIERS = {
  Bronze: { color: '#CD7F32', icon: 'shield', discount: 0 },
  Silver: { color: '#C0C0C0', icon: 'shield', discount: 5 },
  Gold: { color: '#FFD700', icon: 'shield', discount: 10 },
  Platinum: { color: '#E5E4E2', icon: 'diamond', discount: 15 },
};

export default function RewardsScreen() {
  const router = useRouter();
  const [rewards, setRewards] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [redeeming, setRedeeming] = useState(false);

  useEffect(() => {
    fetchRewards();
  }, []);

  const fetchRewards = async () => {
    try {
      const response = await api.get('/rewards');
      setRewards(response.data);
    } catch (error) {
      console.error('Failed to fetch rewards:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleRedeem = (points: number) => {
    if (!rewards || rewards.points < points) {
      Alert.alert('Insufficient Points', `You need ${points} points to redeem this reward`);
      return;
    }

    Alert.alert(
      'Redeem Points',
      `Redeem ${points} points for $${(points / 100) * 5} discount on your next service?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Redeem',
          onPress: async () => {
            setRedeeming(true);
            try {
              await api.post('/rewards/redeem', { points });
              Alert.alert('Success!', `You've redeemed ${points} points for $${(points / 100) * 5} off!`);
              fetchRewards();
            } catch (error: any) {
              Alert.alert('Error', error.response?.data?.detail || 'Failed to redeem');
            } finally {
              setRedeeming(false);
            }
          },
        },
      ]
    );
  };

  const tierInfo = rewards ? TIERS[rewards.tier as keyof typeof TIERS] : TIERS.Bronze;

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={24} color={COLORS.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>TOW4U Rewards</Text>
        <View style={{ width: 40 }} />
      </View>

      {loading ? (
        <ActivityIndicator size="large" color={COLORS.primary} style={{ flex: 1 }} />
      ) : (
        <ScrollView style={styles.content}>
          {/* Tier Card */}
          <View style={[styles.tierCard, { borderColor: tierInfo.color }]}>
            <View style={[styles.tierBadge, { backgroundColor: tierInfo.color + '30' }]}>
              <Ionicons name={tierInfo.icon as any} size={40} color={tierInfo.color} />
            </View>
            <Text style={[styles.tierName, { color: tierInfo.color }]}>{rewards?.tier} Member</Text>
            <Text style={styles.tierDiscount}>
              {tierInfo.discount > 0 ? `${tierInfo.discount}% off all services` : 'Earn points to unlock discounts'}
            </Text>
          </View>

          {/* Points Balance */}
          <View style={styles.pointsCard}>
            <View style={styles.pointsRow}>
              <View>
                <Text style={styles.pointsLabel}>Available Points</Text>
                <Text style={styles.pointsValue}>{rewards?.points || 0}</Text>
              </View>
              <View style={styles.pointsDivider} />
              <View>
                <Text style={styles.pointsLabel}>Lifetime Earned</Text>
                <Text style={styles.pointsValue}>{rewards?.lifetime_points || 0}</Text>
              </View>
            </View>
            
            {rewards?.next_tier_points > 0 && (
              <View style={styles.progressSection}>
                <Text style={styles.progressLabel}>
                  {rewards.next_tier_points} points to next tier
                </Text>
                <View style={styles.progressBar}>
                  <View style={[styles.progressFill, { width: `${Math.min(100, ((rewards.lifetime_points || 0) / (rewards.lifetime_points + rewards.next_tier_points)) * 100)}%` }]} />
                </View>
              </View>
            )}
          </View>

          {/* How to Earn */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>How to Earn Points</Text>
            <View style={styles.earnCard}>
              <View style={styles.earnRow}>
                <Ionicons name="checkmark-circle" size={20} color={COLORS.success} />
                <Text style={styles.earnText}>Complete a service: <Text style={styles.earnPoints}>+100 points</Text></Text>
              </View>
              <View style={styles.earnRow}>
                <Ionicons name="star" size={20} color={COLORS.warning} />
                <Text style={styles.earnText}>Leave a 5-star review: <Text style={styles.earnPoints}>+25 points</Text></Text>
              </View>
              <View style={styles.earnRow}>
                <Ionicons name="people" size={20} color={COLORS.primary} />
                <Text style={styles.earnText}>Refer a friend: <Text style={styles.earnPoints}>+200 points</Text></Text>
              </View>
            </View>
          </View>

          {/* Redeem Options */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Redeem Rewards</Text>
            {[100, 200, 500].map((points) => (
              <TouchableOpacity
                key={points}
                style={[styles.redeemCard, (rewards?.points || 0) < points && styles.redeemDisabled]}
                onPress={() => handleRedeem(points)}
                disabled={redeeming || (rewards?.points || 0) < points}
              >
                <View style={styles.redeemInfo}>
                  <Text style={styles.redeemValue}>${(points / 100) * 5} Off</Text>
                  <Text style={styles.redeemPoints}>{points} points</Text>
                </View>
                <Ionicons name="chevron-forward" size={20} color={COLORS.textSecondary} />
              </TouchableOpacity>
            ))}
          </View>

          {/* Points History */}
          {rewards?.history?.length > 0 && (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Recent Activity</Text>
              {rewards.history.slice(0, 5).map((item: any, idx: number) => (
                <View key={idx} style={styles.historyRow}>
                  <Ionicons
                    name={item.type === 'earned' ? 'add-circle' : 'remove-circle'}
                    size={20}
                    color={item.type === 'earned' ? COLORS.success : COLORS.error}
                  />
                  <Text style={styles.historyText}>{item.reason}</Text>
                  <Text style={[styles.historyPoints, { color: item.type === 'earned' ? COLORS.success : COLORS.error }]}>
                    {item.type === 'earned' ? '+' : ''}{item.points}
                  </Text>
                </View>
              ))}
            </View>
          )}
        </ScrollView>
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
  tierCard: { backgroundColor: COLORS.surface, borderRadius: SIZES.radius, padding: 24, alignItems: 'center', marginBottom: 16, borderWidth: 2 },
  tierBadge: { width: 80, height: 80, borderRadius: 40, justifyContent: 'center', alignItems: 'center', marginBottom: 12 },
  tierName: { fontSize: SIZES.h3, fontWeight: '700' },
  tierDiscount: { fontSize: SIZES.body2, color: COLORS.textSecondary, marginTop: 4 },
  pointsCard: { backgroundColor: COLORS.surface, borderRadius: SIZES.radius, padding: 20, marginBottom: 20 },
  pointsRow: { flexDirection: 'row', alignItems: 'center' },
  pointsLabel: { fontSize: SIZES.body3, color: COLORS.textSecondary },
  pointsValue: { fontSize: 28, fontWeight: '700', color: COLORS.primary, marginTop: 4 },
  pointsDivider: { width: 1, height: 50, backgroundColor: COLORS.border, marginHorizontal: 24 },
  progressSection: { marginTop: 16, paddingTop: 16, borderTopWidth: 1, borderTopColor: COLORS.border },
  progressLabel: { fontSize: SIZES.body3, color: COLORS.textSecondary, marginBottom: 8 },
  progressBar: { height: 8, backgroundColor: COLORS.border, borderRadius: 4 },
  progressFill: { height: '100%', backgroundColor: COLORS.primary, borderRadius: 4 },
  section: { marginBottom: 24 },
  sectionTitle: { fontSize: SIZES.body1, fontWeight: '600', color: COLORS.text, marginBottom: 12 },
  earnCard: { backgroundColor: COLORS.surface, borderRadius: SIZES.radius, padding: 16 },
  earnRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  earnText: { fontSize: SIZES.body2, color: COLORS.text, flex: 1 },
  earnPoints: { fontWeight: '600', color: COLORS.success },
  redeemCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.surface, padding: 16, borderRadius: SIZES.radius, marginBottom: 8 },
  redeemDisabled: { opacity: 0.5 },
  redeemInfo: { flex: 1 },
  redeemValue: { fontSize: SIZES.body1, fontWeight: '600', color: COLORS.text },
  redeemPoints: { fontSize: SIZES.body3, color: COLORS.textSecondary },
  historyRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  historyText: { flex: 1, fontSize: SIZES.body2, color: COLORS.text },
  historyPoints: { fontSize: SIZES.body2, fontWeight: '600' },
});