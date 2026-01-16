import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  SafeAreaView,
  TextInput,
  Alert,
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import { api } from '../../src/services/api';
import { COLORS, SIZES, TRUCK_TYPES } from '../../src/constants/theme';

export default function DriverOnboardingScreen() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [existingCompany, setExistingCompany] = useState<any>(null);
  
  const [businessName, setBusinessName] = useState('');
  const [licenseDoc, setLicenseDoc] = useState<string | null>(null);
  const [insuranceDoc, setInsuranceDoc] = useState<string | null>(null);
  const [selectedTruckTypes, setSelectedTruckTypes] = useState<string[]>([]);
  const [serviceRadius, setServiceRadius] = useState('100');

  useEffect(() => {
    fetchExistingCompany();
  }, []);

  const fetchExistingCompany = async () => {
    try {
      const response = await api.get('/companies/me');
      if (response.data) {
        setExistingCompany(response.data);
        setBusinessName(response.data.business_name || '');
        setLicenseDoc(response.data.license_document || null);
        setInsuranceDoc(response.data.insurance_document || null);
        setSelectedTruckTypes(response.data.truck_types || []);
        setServiceRadius(response.data.service_radius_km?.toString() || '100');
      }
    } catch (error) {
      // No company exists yet
    } finally {
      setLoading(false);
    }
  };

  const pickImage = async (type: 'license' | 'insurance') => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission needed', 'Please grant photo library access.');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [4, 3],
      quality: 0.5,
      base64: true,
    });

    if (!result.canceled && result.assets[0].base64) {
      const base64Image = `data:image/jpeg;base64,${result.assets[0].base64}`;
      if (type === 'license') {
        setLicenseDoc(base64Image);
      } else {
        setInsuranceDoc(base64Image);
      }
    }
  };

  const toggleTruckType = (truckId: string) => {
    if (selectedTruckTypes.includes(truckId)) {
      setSelectedTruckTypes(selectedTruckTypes.filter((t) => t !== truckId));
    } else {
      setSelectedTruckTypes([...selectedTruckTypes, truckId]);
    }
  };

  const handleSubmit = async () => {
    if (!businessName.trim()) {
      Alert.alert('Error', 'Please enter your business name');
      return;
    }

    if (selectedTruckTypes.length === 0) {
      Alert.alert('Error', 'Please select at least one truck type');
      return;
    }

    setSubmitting(true);
    try {
      // Get current location
      const { status } = await Location.requestForegroundPermissionsAsync();
      let location = null;
      
      if (status === 'granted') {
        const loc = await Location.getCurrentPositionAsync({});
        location = {
          lat: loc.coords.latitude,
          lng: loc.coords.longitude,
        };
      }

      const companyData = {
        business_name: businessName.trim(),
        license_document: licenseDoc,
        insurance_document: insuranceDoc,
        truck_types: selectedTruckTypes,
        service_radius_km: parseFloat(serviceRadius) || 100,
        location,
      };

      if (existingCompany) {
        await api.put('/companies/me', companyData);
        Alert.alert('Success', 'Company details updated!');
      } else {
        await api.post('/companies', companyData);
        Alert.alert(
          'Registration Submitted!',
          'Your company registration is pending approval. You will be notified once approved.',
          [{ text: 'OK', onPress: () => router.replace('/(driver)/home') }]
        );
      }
      
      fetchExistingCompany();
    } catch (error: any) {
      Alert.alert('Error', error.response?.data?.detail || 'Failed to save company details');
    } finally {
      setSubmitting(false);
    }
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
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
      >
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
            <Ionicons name="arrow-back" size={24} color={COLORS.text} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>
            {existingCompany ? 'Edit Company' : 'Register Company'}
          </Text>
          <View style={{ width: 40 }} />
        </View>

        <ScrollView style={styles.scrollView} showsVerticalScrollIndicator={false}>
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Business Information</Text>
            <TextInput
              style={styles.input}
              placeholder="Business Name *"
              placeholderTextColor={COLORS.textLight}
              value={businessName}
              onChangeText={setBusinessName}
            />
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Truck Types *</Text>
            <Text style={styles.sectionSubtitle}>Select all that apply</Text>
            <View style={styles.truckTypesContainer}>
              {TRUCK_TYPES.map((truck) => (
                <TouchableOpacity
                  key={truck.id}
                  style={[
                    styles.truckTypeCard,
                    selectedTruckTypes.includes(truck.id) && styles.truckTypeCardSelected,
                  ]}
                  onPress={() => toggleTruckType(truck.id)}
                >
                  <MaterialCommunityIcons
                    name="tow-truck"
                    size={24}
                    color={selectedTruckTypes.includes(truck.id) ? COLORS.primary : COLORS.textSecondary}
                  />
                  <Text
                    style={[
                      styles.truckTypeLabel,
                      selectedTruckTypes.includes(truck.id) && styles.truckTypeLabelSelected,
                    ]}
                  >
                    {truck.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Service Radius</Text>
            <View style={styles.radiusContainer}>
              <TextInput
                style={[styles.input, styles.radiusInput]}
                placeholder="100"
                placeholderTextColor={COLORS.textLight}
                value={serviceRadius}
                onChangeText={setServiceRadius}
                keyboardType="number-pad"
              />
              <Text style={styles.radiusUnit}>km from your location</Text>
            </View>
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Documents (Optional)</Text>
            <Text style={styles.sectionSubtitle}>Upload license and insurance for verification</Text>
            
            <View style={styles.documentsContainer}>
              <TouchableOpacity
                style={styles.documentCard}
                onPress={() => pickImage('license')}
              >
                {licenseDoc ? (
                  <Image source={{ uri: licenseDoc }} style={styles.documentImage} />
                ) : (
                  <>
                    <Ionicons name="document" size={32} color={COLORS.textSecondary} />
                    <Text style={styles.documentLabel}>Business License</Text>
                  </>
                )}
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.documentCard}
                onPress={() => pickImage('insurance')}
              >
                {insuranceDoc ? (
                  <Image source={{ uri: insuranceDoc }} style={styles.documentImage} />
                ) : (
                  <>
                    <Ionicons name="shield-checkmark" size={32} color={COLORS.textSecondary} />
                    <Text style={styles.documentLabel}>Insurance</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          </View>

          {existingCompany?.status === 'pending' && (
            <View style={styles.pendingBanner}>
              <Ionicons name="time" size={20} color={COLORS.warning} />
              <Text style={styles.pendingText}>
                Your registration is pending admin approval
              </Text>
            </View>
          )}
        </ScrollView>

        <View style={styles.footer}>
          <TouchableOpacity
            style={[styles.submitButton, submitting && styles.submitButtonDisabled]}
            onPress={handleSubmit}
            disabled={submitting}
          >
            {submitting ? (
              <ActivityIndicator color={COLORS.white} />
            ) : (
              <Text style={styles.submitButtonText}>
                {existingCompany ? 'Update Company' : 'Submit Registration'}
              </Text>
            )}
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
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
  section: {
    paddingHorizontal: SIZES.padding,
    marginTop: 20,
  },
  sectionTitle: {
    fontSize: SIZES.body1,
    fontWeight: '600',
    color: COLORS.text,
    marginBottom: 8,
  },
  sectionSubtitle: {
    fontSize: SIZES.body3,
    color: COLORS.textSecondary,
    marginBottom: 12,
  },
  input: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: SIZES.radius,
    padding: SIZES.padding,
    fontSize: SIZES.body2,
    color: COLORS.text,
  },
  truckTypesContainer: {
    flexDirection: 'row',
    gap: 12,
  },
  truckTypeCard: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderWidth: 2,
    borderColor: COLORS.border,
    borderRadius: SIZES.radius,
    padding: 16,
    alignItems: 'center',
  },
  truckTypeCardSelected: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.primaryLight + '10',
  },
  truckTypeLabel: {
    fontSize: SIZES.body3,
    color: COLORS.textSecondary,
    marginTop: 8,
    textAlign: 'center',
  },
  truckTypeLabelSelected: {
    color: COLORS.primary,
    fontWeight: '500',
  },
  radiusContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  radiusInput: {
    width: 100,
  },
  radiusUnit: {
    fontSize: SIZES.body2,
    color: COLORS.textSecondary,
  },
  documentsContainer: {
    flexDirection: 'row',
    gap: 12,
  },
  documentCard: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderWidth: 2,
    borderColor: COLORS.border,
    borderStyle: 'dashed',
    borderRadius: SIZES.radius,
    padding: 20,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 120,
  },
  documentImage: {
    width: '100%',
    height: 100,
    borderRadius: 8,
  },
  documentLabel: {
    fontSize: SIZES.body3,
    color: COLORS.textSecondary,
    marginTop: 8,
    textAlign: 'center',
  },
  pendingBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.warning + '20',
    marginHorizontal: SIZES.padding,
    marginTop: 20,
    padding: 12,
    borderRadius: SIZES.radius,
  },
  pendingText: {
    flex: 1,
    fontSize: SIZES.body3,
    color: COLORS.warning,
    marginLeft: 8,
  },
  footer: {
    padding: SIZES.padding,
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  submitButton: {
    backgroundColor: COLORS.primary,
    height: SIZES.buttonHeight,
    borderRadius: SIZES.radius,
    justifyContent: 'center',
    alignItems: 'center',
  },
  submitButtonDisabled: {
    opacity: 0.6,
  },
  submitButtonText: {
    fontSize: SIZES.body1,
    fontWeight: '600',
    color: COLORS.white,
  },
});
