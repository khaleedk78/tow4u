import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { Platform } from 'react-native';

// Get the backend URL from environment
const getBaseUrl = () => {
  if (Platform.OS === 'web') {
    return '/api';
  }
  
  // For mobile, use the EXPO_PUBLIC_API_URL or construct from proxy URL
  const backendUrl = Constants.expoConfig?.extra?.EXPO_BACKEND_URL || 
                     process.env.EXPO_PUBLIC_API_URL ||
                     'http://localhost:8001';
  return `${backendUrl}/api`;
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
