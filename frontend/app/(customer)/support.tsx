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
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { api } from '@/src/services/api';
import { COLORS, SIZES } from '@/src/constants/theme';
import { BrandHeader } from '@/src/components/BrandHeader';

interface Ticket {
  ticket_id: string;
  category: string;
  subject: string;
  status: string;
  created_at: string;
  messages: { sender: string; message: string; timestamp: string }[];
}

const CATEGORIES = [
  { id: 'billing', label: 'Billing Issue', icon: 'card' },
  { id: 'service_issue', label: 'Service Problem', icon: 'construct' },
  { id: 'driver_complaint', label: 'Driver Complaint', icon: 'person' },
  { id: 'app_bug', label: 'App Bug', icon: 'bug' },
  { id: 'suggestion', label: 'Suggestion', icon: 'bulb' },
  { id: 'other', label: 'Other', icon: 'ellipsis-horizontal' },
];

export default function SupportScreen() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [showNewTicket, setShowNewTicket] = useState(false);
  const [selectedTicket, setSelectedTicket] = useState<Ticket | null>(null);
  const [creating, setCreating] = useState(false);
  const [replying, setReplying] = useState(false);
  
  // Form state
  const [category, setCategory] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [replyMessage, setReplyMessage] = useState('');

  useEffect(() => {
    fetchTickets();
  }, []);

  const fetchTickets = async () => {
    try {
      const response = await api.get('/support/tickets');
      setTickets(response.data);
    } catch (error) {
      console.error('Fetch tickets error:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateTicket = async () => {
    if (!category || !subject.trim() || !message.trim()) {
      Alert.alert('Error', 'Please fill in all fields');
      return;
    }

    setCreating(true);
    try {
      await api.post('/support/tickets', {
        category,
        subject: subject.trim(),
        message: message.trim(),
      });

      Alert.alert('Success', 'Your ticket has been submitted. We\'ll respond shortly.');
      setShowNewTicket(false);
      resetForm();
      fetchTickets();
    } catch (error: any) {
      Alert.alert('Error', error.response?.data?.detail || 'Failed to create ticket');
    } finally {
      setCreating(false);
    }
  };

  const handleReply = async () => {
    if (!replyMessage.trim() || !selectedTicket) return;

    setReplying(true);
    try {
      await api.post(`/support/tickets/${selectedTicket.ticket_id}/reply`, {
        message: replyMessage.trim(),
      });

      setReplyMessage('');
      // Refresh ticket details
      const response = await api.get(`/support/tickets/${selectedTicket.ticket_id}`);
      setSelectedTicket(response.data);
      fetchTickets();
    } catch (error) {
      Alert.alert('Error', 'Failed to send reply');
    } finally {
      setReplying(false);
    }
  };

  const resetForm = () => {
    setCategory('');
    setSubject('');
    setMessage('');
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'open': return COLORS.primary;
      case 'in_progress': return COLORS.warning;
      case 'awaiting_response': return COLORS.info || '#2196F3';
      case 'resolved': return COLORS.success;
      case 'closed': return COLORS.textSecondary;
      default: return COLORS.textSecondary;
    }
  };

  const getStatusLabel = (status: string) => {
    switch (status) {
      case 'open': return 'Open';
      case 'in_progress': return 'In Progress';
      case 'awaiting_response': return 'Awaiting Response';
      case 'resolved': return 'Resolved';
      case 'closed': return 'Closed';
      default: return status;
    }
  };

  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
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
        <Text style={styles.title}>Help & Support</Text>
        <TouchableOpacity 
          style={styles.addButton}
          onPress={() => setShowNewTicket(true)}
        >
          <Ionicons name="add" size={24} color={COLORS.white} />
        </TouchableOpacity>
      </View>

      <ScrollView style={styles.content}>
        {/* Quick Help */}
        <View style={styles.quickHelp}>
          <Text style={styles.sectionTitle}>Quick Help</Text>
          <View style={styles.quickHelpGrid}>
            <TouchableOpacity style={styles.quickHelpItem}>
              <Ionicons name="book" size={24} color={COLORS.primary} />
              <Text style={styles.quickHelpText}>FAQ</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.quickHelpItem}>
              <Ionicons name="call" size={24} color={COLORS.primary} />
              <Text style={styles.quickHelpText}>Call Us</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.quickHelpItem}>
              <Ionicons name="chatbubble" size={24} color={COLORS.primary} />
              <Text style={styles.quickHelpText}>Live Chat</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.quickHelpItem}>
              <Ionicons name="mail" size={24} color={COLORS.primary} />
              <Text style={styles.quickHelpText}>Email</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Tickets */}
        <Text style={styles.sectionTitle}>Your Tickets</Text>
        {tickets.length === 0 ? (
          <View style={styles.emptyState}>
            <Ionicons name="chatbubbles-outline" size={48} color={COLORS.textSecondary} />
            <Text style={styles.emptyText}>No support tickets</Text>
            <Text style={styles.emptySubtext}>Need help? Create a ticket and we'll assist you.</Text>
          </View>
        ) : (
          tickets.map((ticket) => (
            <TouchableOpacity
              key={ticket.ticket_id}
              style={styles.ticketCard}
              onPress={() => setSelectedTicket(ticket)}
            >
              <View style={styles.ticketHeader}>
                <View style={[styles.statusBadge, { backgroundColor: getStatusColor(ticket.status) + '20' }]}>
                  <Text style={[styles.statusText, { color: getStatusColor(ticket.status) }]}>
                    {getStatusLabel(ticket.status)}
                  </Text>
                </View>
                <Text style={styles.ticketDate}>{formatDate(ticket.created_at)}</Text>
              </View>
              <Text style={styles.ticketSubject}>{ticket.subject}</Text>
              <Text style={styles.ticketCategory}>
                {CATEGORIES.find(c => c.id === ticket.category)?.label || ticket.category}
              </Text>
              <View style={styles.ticketFooter}>
                <Ionicons name="chatbubbles" size={16} color={COLORS.textSecondary} />
                <Text style={styles.messageCount}>{ticket.messages?.length || 0} messages</Text>
              </View>
            </TouchableOpacity>
          ))
        )}
      </ScrollView>

      {/* New Ticket Modal */}
      <Modal
        visible={showNewTicket}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setShowNewTicket(false)}
      >
        <SafeAreaView style={styles.modalContainer}>
          <KeyboardAvoidingView 
            style={{ flex: 1 }}
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          >
            <View style={styles.modalHeader}>
              <TouchableOpacity onPress={() => setShowNewTicket(false)}>
                <Text style={styles.modalCancel}>Cancel</Text>
              </TouchableOpacity>
              <Text style={styles.modalTitle}>New Ticket</Text>
              <View style={{ width: 60 }} />
            </View>

            <ScrollView style={styles.modalContent}>
              <Text style={styles.formLabel}>Category</Text>
              <View style={styles.categoryGrid}>
                {CATEGORIES.map((cat) => (
                  <TouchableOpacity
                    key={cat.id}
                    style={[
                      styles.categoryOption,
                      category === cat.id && styles.categoryOptionSelected
                    ]}
                    onPress={() => setCategory(cat.id)}
                  >
                    <Ionicons 
                      name={cat.icon as any} 
                      size={20} 
                      color={category === cat.id ? COLORS.white : COLORS.primary} 
                    />
                    <Text style={[
                      styles.categoryText,
                      category === cat.id && styles.categoryTextSelected
                    ]}>
                      {cat.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.formLabel}>Subject</Text>
              <TextInput
                style={styles.input}
                placeholder="Brief description of your issue"
                placeholderTextColor={COLORS.textSecondary}
                value={subject}
                onChangeText={setSubject}
              />

              <Text style={styles.formLabel}>Message</Text>
              <TextInput
                style={[styles.input, styles.textArea]}
                placeholder="Describe your issue in detail..."
                placeholderTextColor={COLORS.textSecondary}
                value={message}
                onChangeText={setMessage}
                multiline
                numberOfLines={6}
                textAlignVertical="top"
              />

              <TouchableOpacity
                style={[styles.submitButton, creating && styles.submitButtonDisabled]}
                onPress={handleCreateTicket}
                disabled={creating}
              >
                {creating ? (
                  <ActivityIndicator color={COLORS.white} />
                ) : (
                  <>
                    <Ionicons name="send" size={20} color={COLORS.white} />
                    <Text style={styles.submitButtonText}>Submit Ticket</Text>
                  </>
                )}
              </TouchableOpacity>
            </ScrollView>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </Modal>

      {/* Ticket Detail Modal */}
      <Modal
        visible={!!selectedTicket}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setSelectedTicket(null)}
      >
        <SafeAreaView style={styles.modalContainer}>
          <KeyboardAvoidingView 
            style={{ flex: 1 }}
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          >
            <View style={styles.modalHeader}>
              <TouchableOpacity onPress={() => setSelectedTicket(null)}>
                <Ionicons name="close" size={24} color={COLORS.text} />
              </TouchableOpacity>
              <Text style={styles.modalTitle}>Ticket Details</Text>
              <View style={{ width: 24 }} />
            </View>

            {selectedTicket && (
              <>
                <View style={styles.ticketDetailHeader}>
                  <Text style={styles.ticketDetailSubject}>{selectedTicket.subject}</Text>
                  <View style={[styles.statusBadge, { backgroundColor: getStatusColor(selectedTicket.status) + '20' }]}>
                    <Text style={[styles.statusText, { color: getStatusColor(selectedTicket.status) }]}>
                      {getStatusLabel(selectedTicket.status)}
                    </Text>
                  </View>
                </View>

                <ScrollView style={styles.messagesContainer}>
                  {selectedTicket.messages?.map((msg, index) => (
                    <View 
                      key={index} 
                      style={[
                        styles.messageBubble,
                        msg.sender === 'admin' ? styles.adminMessage : styles.userMessage
                      ]}
                    >
                      <Text style={styles.messageSender}>
                        {msg.sender === 'admin' ? '🎧 Support' : '👤 You'}
                      </Text>
                      <Text style={styles.messageText}>{msg.message}</Text>
                      <Text style={styles.messageTime}>{formatDate(msg.timestamp)}</Text>
                    </View>
                  ))}
                </ScrollView>

                {selectedTicket.status !== 'closed' && selectedTicket.status !== 'resolved' && (
                  <View style={styles.replyContainer}>
                    <TextInput
                      style={styles.replyInput}
                      placeholder="Type your reply..."
                      placeholderTextColor={COLORS.textSecondary}
                      value={replyMessage}
                      onChangeText={setReplyMessage}
                      multiline
                    />
                    <TouchableOpacity 
                      style={styles.sendButton}
                      onPress={handleReply}
                      disabled={replying || !replyMessage.trim()}
                    >
                      {replying ? (
                        <ActivityIndicator size="small" color={COLORS.white} />
                      ) : (
                        <Ionicons name="send" size={20} color={COLORS.white} />
                      )}
                    </TouchableOpacity>
                  </View>
                )}
              </>
            )}
          </KeyboardAvoidingView>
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
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.text,
    marginBottom: 12,
    marginTop: 8,
  },
  quickHelp: {
    marginBottom: 16,
  },
  quickHelpGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  quickHelpItem: {
    width: '47%',
    backgroundColor: COLORS.surface,
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  quickHelpText: {
    fontSize: 14,
    color: COLORS.text,
    fontWeight: '500',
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
  ticketCard: {
    backgroundColor: COLORS.surface,
    padding: 16,
    borderRadius: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  ticketHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  statusText: {
    fontSize: 12,
    fontWeight: '600',
  },
  ticketDate: {
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  ticketSubject: {
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.text,
    marginBottom: 4,
  },
  ticketCategory: {
    fontSize: 13,
    color: COLORS.textSecondary,
    marginBottom: 8,
  },
  ticketFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  messageCount: {
    fontSize: 12,
    color: COLORS.textSecondary,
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
  categoryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  categoryOption: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 20,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.primary + '30',
    gap: 6,
  },
  categoryOptionSelected: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  categoryText: {
    fontSize: 13,
    color: COLORS.text,
  },
  categoryTextSelected: {
    color: COLORS.white,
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
  textArea: {
    minHeight: 120,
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
  ticketDetailHeader: {
    padding: 16,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  ticketDetailSubject: {
    fontSize: 18,
    fontWeight: '600',
    color: COLORS.text,
    marginBottom: 8,
  },
  messagesContainer: {
    flex: 1,
    padding: 16,
  },
  messageBubble: {
    maxWidth: '85%',
    padding: 12,
    borderRadius: 16,
    marginBottom: 12,
  },
  userMessage: {
    alignSelf: 'flex-end',
    backgroundColor: COLORS.primary,
  },
  adminMessage: {
    alignSelf: 'flex-start',
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  messageSender: {
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 4,
    color: COLORS.textSecondary,
  },
  messageText: {
    fontSize: 14,
    color: COLORS.text,
  },
  messageTime: {
    fontSize: 10,
    color: COLORS.textSecondary,
    marginTop: 4,
    textAlign: 'right',
  },
  replyContainer: {
    flexDirection: 'row',
    padding: 12,
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    gap: 8,
  },
  replyInput: {
    flex: 1,
    backgroundColor: COLORS.background,
    padding: 12,
    borderRadius: 20,
    fontSize: 14,
    color: COLORS.text,
    maxHeight: 100,
  },
  sendButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
