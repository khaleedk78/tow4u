import React, { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react';
import { Platform, Alert } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAuth } from './AuthContext';

interface Notification {
  id: string;
  type: string;
  title: string;
  message: string;
  data?: any;
  read: boolean;
  timestamp: Date;
}

interface NotificationContextType {
  notifications: Notification[];
  unreadCount: number;
  connected: boolean;
  markAsRead: (id: string) => void;
  clearAll: () => void;
}

const NotificationContext = createContext<NotificationContextType | undefined>(undefined);

export function useNotifications() {
  const context = useContext(NotificationContext);
  if (!context) {
    throw new Error('useNotifications must be used within a NotificationProvider');
  }
  return context;
}

export function NotificationProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [connected, setConnected] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const unreadCount = notifications.filter(n => !n.read).length;

  const addNotification = useCallback((type: string, title: string, message: string, data?: any) => {
    const notification: Notification = {
      id: `notif_${Date.now()}`,
      type,
      title,
      message,
      data,
      read: false,
      timestamp: new Date(),
    };
    
    setNotifications(prev => [notification, ...prev].slice(0, 50)); // Keep last 50
    
    // Show alert for important notifications
    if (type === 'quote_accepted' || type === 'new_quote' || type === 'job_started') {
      Alert.alert(title, message);
    }
  }, []);

  const connectWebSocket = useCallback(async () => {
    if (!user?.user_id) return;
    
    try {
      const token = await AsyncStorage.getItem('session_token');
      if (!token) {
        console.log('[WS] No token, skipping connection');
        return;
      }

      // Determine WebSocket URL
      let wsUrl: string;
      if (Platform.OS === 'web') {
        const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        wsUrl = `${protocol}//${window.location.host}/api/ws/notifications?token=${token}`;
      } else {
        const backendUrl = process.env.EXPO_PUBLIC_BACKEND_URL || '';
        const wsProtocol = backendUrl.startsWith('https') ? 'wss:' : 'ws:';
        const host = backendUrl.replace(/^https?:\/\//, '');
        wsUrl = `${wsProtocol}//${host}/api/ws/notifications?token=${token}`;
      }

      console.log('[WS] Connecting to:', wsUrl.substring(0, 50) + '...');
      
      const ws = new WebSocket(wsUrl);
      
      ws.onopen = () => {
        console.log('[WS] Connected');
        setConnected(true);
      };
      
      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          console.log('[WS] Message received:', data.type);
          
          switch (data.type) {
            case 'quote_accepted':
              addNotification(
                'quote_accepted',
                'Quote Accepted! 🎉',
                `Your quote for ${data.request?.service_type || 'service'} has been accepted. Job is ready to start.`,
                data
              );
              break;
            case 'new_quote':
              addNotification(
                'new_quote',
                'New Quote Received',
                `${data.quote?.company_name || 'A company'} quoted $${data.quote?.price || '0'} for your request.`,
                data
              );
              break;
            case 'job_started':
              addNotification(
                'job_started',
                'Driver On The Way! 🚗',
                'Your driver has started the job and is heading to your location.',
                data
              );
              break;
            case 'job_completed':
              addNotification(
                'job_completed',
                'Job Completed ✅',
                'The service has been completed. Please rate your experience.',
                data
              );
              break;
            case 'new_message':
              addNotification(
                'new_message',
                'New Message',
                data.message?.text || 'You have a new message',
                data
              );
              break;
          }
        } catch (e) {
          console.log('[WS] Parse error:', e);
        }
      };
      
      ws.onerror = (error) => {
        console.log('[WS] Error:', error);
        setConnected(false);
      };
      
      ws.onclose = () => {
        console.log('[WS] Disconnected');
        setConnected(false);
        wsRef.current = null;
        
        // Reconnect after 5 seconds
        if (user?.user_id) {
          reconnectTimeoutRef.current = setTimeout(() => {
            console.log('[WS] Attempting reconnect...');
            connectWebSocket();
          }, 5000);
        }
      };
      
      wsRef.current = ws;
    } catch (error) {
      console.log('[WS] Connection error:', error);
    }
  }, [user?.user_id, addNotification]);

  useEffect(() => {
    if (user?.user_id) {
      connectWebSocket();
    }
    
    return () => {
      if (wsRef.current) {
        wsRef.current.close();
      }
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }
    };
  }, [user?.user_id, connectWebSocket]);

  const markAsRead = useCallback((id: string) => {
    setNotifications(prev => 
      prev.map(n => n.id === id ? { ...n, read: true } : n)
    );
  }, []);

  const clearAll = useCallback(() => {
    setNotifications([]);
  }, []);

  return (
    <NotificationContext.Provider value={{
      notifications,
      unreadCount,
      connected,
      markAsRead,
      clearAll,
    }}>
      {children}
    </NotificationContext.Provider>
  );
}
