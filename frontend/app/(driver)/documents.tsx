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
import * as DocumentPicker from 'expo-document-picker';
import { api } from '@/src/services/api';
import { COLORS, SIZES } from '@/src/constants/theme';
import { BrandHeader } from '@/src/components/BrandHeader';

interface Document {
  doc_id: string;
  doc_type: string;
  name: string;
  expiry_date?: string;
  verified: boolean;
  uploaded_at: string;
  days_until_expiry?: number;
  is_expiring_soon?: boolean;
  is_expired?: boolean;
}

const DOC_TYPES = [
  { id: 'license', label: "Driver's License", icon: 'card', required: true },
  { id: 'insurance', label: 'Insurance Certificate', icon: 'shield-checkmark', required: true },
  { id: 'registration', label: 'Vehicle Registration', icon: 'car', required: true },
  { id: 'certification', label: 'Tow Certification', icon: 'ribbon', required: false },
  { id: 'other', label: 'Other Document', icon: 'document', required: false },
];

export default function DocumentsScreen() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [documents, setDocuments] = useState<Document[]>([]);
  const [showAddModal, setShowAddModal] = useState(false);
  const [uploading, setUploading] = useState(false);
  
  // Form state
  const [docType, setDocType] = useState('license');
  const [docName, setDocName] = useState('');
  const [expiryDate, setExpiryDate] = useState('');

  useEffect(() => {
    fetchDocuments();
  }, []);

  const fetchDocuments = async () => {
    try {
      const response = await api.get('/driver/documents');
      setDocuments(response.data);
    } catch (error) {
      console.error('Fetch documents error:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleUploadDocument = async () => {
    if (!docName.trim()) {
      Alert.alert('Error', 'Please enter a document name');
      return;
    }

    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['image/*', 'application/pdf'],
        copyToCacheDirectory: true,
      });

      if (result.canceled) return;

      setUploading(true);

      // In production, you would upload to cloud storage
      // For now, we'll just store the URI reference
      await api.post('/driver/documents', {
        doc_type: docType,
        name: docName.trim(),
        file_url: result.assets[0].uri,
        expiry_date: expiryDate || null,
      });

      Alert.alert('Success', 'Document uploaded successfully');
      setShowAddModal(false);
      resetForm();
      fetchDocuments();
    } catch (error: any) {
      Alert.alert('Error', error.response?.data?.detail || 'Failed to upload document');
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteDocument = async (docId: string) => {
    Alert.alert(
      'Delete Document',
      'Are you sure you want to delete this document?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await api.delete(`/driver/documents/${docId}`);
              fetchDocuments();
            } catch (error) {
              Alert.alert('Error', 'Failed to delete document');
            }
          },
        },
      ]
    );
  };

  const resetForm = () => {
    setDocType('license');
    setDocName('');
    setExpiryDate('');
  };

  const getDocTypeInfo = (type: string) => {
    return DOC_TYPES.find(d => d.id === type) || DOC_TYPES[4];
  };

  const getExpiryStatus = (doc: Document) => {
    if (doc.is_expired) return { color: COLORS.error, text: 'Expired', icon: 'alert-circle' };
    if (doc.is_expiring_soon) return { color: COLORS.warning, text: `Expires in ${doc.days_until_expiry} days`, icon: 'warning' };
    if (doc.verified) return { color: COLORS.success, text: 'Verified', icon: 'checkmark-circle' };
    return { color: COLORS.textSecondary, text: 'Pending Review', icon: 'time' };
  };

  const getMissingDocs = () => {
    const uploadedTypes = documents.map(d => d.doc_type);
    return DOC_TYPES.filter(dt => dt.required && !uploadedTypes.includes(dt.id));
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

  const missingDocs = getMissingDocs();
  const expiringDocs = documents.filter(d => d.is_expiring_soon || d.is_expired);

  return (
    <SafeAreaView style={styles.container}>
      <BrandHeader />
      
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={24} color={COLORS.text} />
        </TouchableOpacity>
        <Text style={styles.title}>My Documents</Text>
        <TouchableOpacity 
          style={styles.addButton}
          onPress={() => setShowAddModal(true)}
        >
          <Ionicons name="add" size={24} color={COLORS.white} />
        </TouchableOpacity>
      </View>

      <ScrollView style={styles.content}>
        {/* Alerts */}
        {missingDocs.length > 0 && (
          <View style={styles.alertCard}>
            <Ionicons name="warning" size={24} color={COLORS.warning} />
            <View style={styles.alertContent}>
              <Text style={styles.alertTitle}>Missing Required Documents</Text>
              <Text style={styles.alertText}>
                {missingDocs.map(d => d.label).join(', ')}
              </Text>
            </View>
          </View>
        )}

        {expiringDocs.length > 0 && (
          <View style={[styles.alertCard, { backgroundColor: COLORS.error + '15', borderColor: COLORS.error }]}>
            <Ionicons name="alert-circle" size={24} color={COLORS.error} />
            <View style={styles.alertContent}>
              <Text style={styles.alertTitle}>Documents Need Attention</Text>
              <Text style={styles.alertText}>
                {expiringDocs.length} document(s) expiring or expired
              </Text>
            </View>
          </View>
        )}

        {/* Documents List */}
        <Text style={styles.sectionTitle}>Your Documents</Text>
        {documents.length === 0 ? (
          <View style={styles.emptyState}>
            <Ionicons name="folder-open-outline" size={48} color={COLORS.textSecondary} />
            <Text style={styles.emptyText}>No documents uploaded</Text>
            <Text style={styles.emptySubtext}>Upload your required documents to get started</Text>
          </View>
        ) : (
          documents.map((doc) => {
            const typeInfo = getDocTypeInfo(doc.doc_type);
            const status = getExpiryStatus(doc);
            
            return (
              <View key={doc.doc_id} style={styles.documentCard}>
                <View style={styles.documentIcon}>
                  <Ionicons name={typeInfo.icon as any} size={24} color={COLORS.primary} />
                </View>
                <View style={styles.documentDetails}>
                  <Text style={styles.documentName}>{doc.name}</Text>
                  <Text style={styles.documentType}>{typeInfo.label}</Text>
                  <View style={styles.statusRow}>
                    <Ionicons name={status.icon as any} size={14} color={status.color} />
                    <Text style={[styles.statusText, { color: status.color }]}>
                      {status.text}
                    </Text>
                  </View>
                </View>
                <TouchableOpacity 
                  onPress={() => handleDeleteDocument(doc.doc_id)}
                  style={styles.deleteButton}
                >
                  <Ionicons name="trash-outline" size={20} color={COLORS.error} />
                </TouchableOpacity>
              </View>
            );
          })
        )}

        {/* Document Checklist */}
        <Text style={styles.sectionTitle}>Required Documents</Text>
        <View style={styles.checklistCard}>
          {DOC_TYPES.filter(d => d.required).map((docType) => {
            const hasDoc = documents.some(d => d.doc_type === docType.id);
            return (
              <View key={docType.id} style={styles.checklistItem}>
                <Ionicons 
                  name={hasDoc ? 'checkmark-circle' : 'ellipse-outline'} 
                  size={20} 
                  color={hasDoc ? COLORS.success : COLORS.textSecondary} 
                />
                <Text style={[styles.checklistText, hasDoc && styles.checklistTextComplete]}>
                  {docType.label}
                </Text>
              </View>
            );
          })}
        </View>
      </ScrollView>

      {/* Add Document Modal */}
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
            <Text style={styles.modalTitle}>Upload Document</Text>
            <View style={{ width: 60 }} />
          </View>

          <ScrollView style={styles.modalContent}>
            <Text style={styles.formLabel}>Document Type</Text>
            <View style={styles.typeGrid}>
              {DOC_TYPES.map((type) => (
                <TouchableOpacity
                  key={type.id}
                  style={[
                    styles.typeOption,
                    docType === type.id && styles.typeOptionSelected
                  ]}
                  onPress={() => setDocType(type.id)}
                >
                  <Ionicons 
                    name={type.icon as any} 
                    size={24} 
                    color={docType === type.id ? COLORS.white : COLORS.primary} 
                  />
                  <Text style={[
                    styles.typeText,
                    docType === type.id && styles.typeTextSelected
                  ]}>
                    {type.label}
                  </Text>
                  {type.required && (
                    <Text style={styles.requiredBadge}>Required</Text>
                  )}
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.formLabel}>Document Name</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g., My Driver's License"
              placeholderTextColor={COLORS.textSecondary}
              value={docName}
              onChangeText={setDocName}
            />

            <Text style={styles.formLabel}>Expiry Date (Optional)</Text>
            <TextInput
              style={styles.input}
              placeholder="YYYY-MM-DD"
              placeholderTextColor={COLORS.textSecondary}
              value={expiryDate}
              onChangeText={setExpiryDate}
            />

            <TouchableOpacity
              style={[styles.submitButton, uploading && styles.submitButtonDisabled]}
              onPress={handleUploadDocument}
              disabled={uploading}
            >
              {uploading ? (
                <ActivityIndicator color={COLORS.white} />
              ) : (
                <>
                  <Ionicons name="cloud-upload" size={20} color={COLORS.white} />
                  <Text style={styles.submitButtonText}>Select & Upload File</Text>
                </>
              )}
            </TouchableOpacity>

            <Text style={styles.helpText}>
              Accepted formats: PDF, JPG, PNG (max 10MB)
            </Text>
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
  alertCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.warning + '15',
    padding: 16,
    borderRadius: 12,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: COLORS.warning,
    gap: 12,
  },
  alertContent: {
    flex: 1,
  },
  alertTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.text,
  },
  alertText: {
    fontSize: 13,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.text,
    marginBottom: 12,
    marginTop: 8,
  },
  emptyState: {
    alignItems: 'center',
    padding: 40,
    backgroundColor: COLORS.surface,
    borderRadius: 16,
  },
  emptyText: {
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.text,
    marginTop: 12,
  },
  emptySubtext: {
    fontSize: 14,
    color: COLORS.textSecondary,
    marginTop: 4,
    textAlign: 'center',
  },
  documentCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    padding: 16,
    borderRadius: 12,
    marginBottom: 12,
    gap: 12,
  },
  documentIcon: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: COLORS.primary + '15',
    justifyContent: 'center',
    alignItems: 'center',
  },
  documentDetails: {
    flex: 1,
  },
  documentName: {
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.text,
  },
  documentType: {
    fontSize: 13,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 4,
  },
  statusText: {
    fontSize: 12,
    fontWeight: '500',
  },
  deleteButton: {
    padding: 8,
  },
  checklistCard: {
    backgroundColor: COLORS.surface,
    padding: 16,
    borderRadius: 12,
    gap: 12,
    marginBottom: 40,
  },
  checklistItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  checklistText: {
    fontSize: 14,
    color: COLORS.text,
  },
  checklistTextComplete: {
    color: COLORS.success,
    textDecorationLine: 'line-through',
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
  typeGrid: {
    gap: 8,
  },
  typeOption: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderRadius: 12,
    backgroundColor: COLORS.surface,
    borderWidth: 2,
    borderColor: 'transparent',
    gap: 12,
  },
  typeOptionSelected: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  typeText: {
    flex: 1,
    fontSize: 15,
    fontWeight: '500',
    color: COLORS.text,
  },
  typeTextSelected: {
    color: COLORS.white,
  },
  requiredBadge: {
    fontSize: 10,
    fontWeight: '600',
    color: COLORS.error,
    backgroundColor: COLORS.error + '20',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  input: {
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    padding: 14,
    fontSize: 16,
    color: COLORS.text,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  submitButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.primary,
    padding: 16,
    borderRadius: 12,
    marginTop: 24,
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
  helpText: {
    textAlign: 'center',
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 12,
    marginBottom: 40,
  },
});
