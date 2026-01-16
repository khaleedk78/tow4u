import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

// Get the backend URL from environment
const getBaseUrl = () => {
  if (Platform.OS === 'web') {
    return '/api';
  }
  
  // For mobile, use EXPO_PUBLIC_BACKEND_URL from .env
  const backendUrl = process.env.EXPO_PUBLIC_BACKEND_URL;
  console.log('[API] Mobile backend URL:', backendUrl);
  
  if (backendUrl) {
    return `${backendUrl}/api`;
  }
  
  // Fallback - should not reach here in production
  return 'http://localhost:8001/api';
};

export const api = axios.create({
  baseURL: getBaseUrl(),
  headers: {
    'Content-Type': 'application/json',
  },
  withCredentials: true,
});

// Add auth token to requests
api.interceptors.request.use(async (config) => {
  try {
    let token = await AsyncStorage.getItem('session_token');
    
    // Fallback: check cookie on web
    if (!token && Platform.OS === 'web' && typeof document !== 'undefined') {
      const cookieMatch = document.cookie.match(/tow4u_token=([^;]+)/);
      if (cookieMatch) {
        token = cookieMatch[1];
        // Re-save to AsyncStorage
        await AsyncStorage.setItem('session_token', token);
      }
    }
    
    console.log('API Request - Token found:', token ? 'yes' : 'no');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
  } catch (error) {
    console.log('Error getting token:', error);
  }
  return config;
});

// Handle response errors
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    if (error.response?.status === 401) {
      // Token expired, clear storage
      await AsyncStorage.removeItem('session_token');
    }
    return Promise.reject(error);
  }
);

export default api;
