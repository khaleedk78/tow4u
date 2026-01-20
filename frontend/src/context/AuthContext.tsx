import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import * as WebBrowser from 'expo-web-browser';
import * as Linking from 'expo-linking';
import * as AppleAuthentication from 'expo-apple-authentication';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { api } from '../services/api';
import { registerForPushNotifications } from '../services/pushNotifications';

// Warm up browser for faster auth on mobile
WebBrowser.maybeCompleteAuthSession();

interface User {
  user_id: string;
  email: string;
  name: string;
  picture?: string;
  phone?: string;
  role: 'customer' | 'driver' | 'admin';
  created_at: string;
}

interface AuthContextType {
  user: User | null;
  loading: boolean;
  isAuthenticated: boolean;
  login: () => Promise<void>;
  loginWithApple: () => Promise<void>;
  logout: () => Promise<void>;
  updateUser: (user: User) => void;
  refreshUser: () => Promise<void>;
  appleAuthAvailable: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

// Helper to extract session_id from URL
const extractSessionId = (url: string): string | null => {
  try {
    const urlObj = new URL(url);
    
    // Check query params first (?session_id=...)
    const querySessionId = urlObj.searchParams.get('session_id');
    if (querySessionId) {
      console.log('Found session_id in query params');
      return querySessionId;
    }
    
    // Check hash (#session_id=...)
    if (urlObj.hash) {
      const hashParams = new URLSearchParams(urlObj.hash.slice(1));
      const hashSessionId = hashParams.get('session_id');
      if (hashSessionId) {
        console.log('Found session_id in hash');
        return hashSessionId;
      }
    }
    
    // Fallback: check if it's anywhere in the URL
    const match = url.match(/session_id=([^&\s#]+)/);
    if (match) {
      console.log('Found session_id via regex');
      return match[1];
    }
    
    return null;
  } catch (e) {
    console.error('Error parsing URL for session_id:', e);
    // Fallback regex for malformed URLs
    const match = url.match(/session_id=([^&\s#]+)/);
    return match ? match[1] : null;
  }
};

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [appleAuthAvailable, setAppleAuthAvailable] = useState(false);

  useEffect(() => {
    checkAuth();
    checkAppleAuthAvailability();
    
    // Set up deep link listener for mobile auth callback
    const subscription = Linking.addEventListener('url', handleDeepLink);
    
    return () => {
      subscription.remove();
    };
  }, []);

  const checkAppleAuthAvailability = async () => {
    if (Platform.OS === 'ios') {
      const available = await AppleAuthentication.isAvailableAsync();
      setAppleAuthAvailable(available);
    }
  };

  const handleDeepLink = async (event: { url: string }) => {
    console.log('Deep link received:', event.url);
    const sessionId = extractSessionId(event.url);
    if (sessionId) {
      console.log('Found session_id in deep link');
      try {
        await exchangeSession(sessionId);
      } catch (error) {
        console.error('Failed to exchange session from deep link:', error);
      }
    }
  };

  const checkAuth = async () => {
    try {
      // Check for initial URL (app opened via deep link)
      if (Platform.OS !== 'web') {
        const initialUrl = await Linking.getInitialURL();
        if (initialUrl) {
          console.log('Initial URL:', initialUrl);
          const sessionId = extractSessionId(initialUrl);
          if (sessionId) {
            console.log('Found session_id in initial URL');
            await exchangeSession(sessionId);
            return;
          }
        }
      }
      
      // Check for session_id in URL (web)
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        const fullUrl = window.location.href;
        console.log('Checking auth with URL:', fullUrl);
        
        const sessionId = extractSessionId(fullUrl);
        if (sessionId) {
          console.log('Found session_id, exchanging...');
          await exchangeSession(sessionId);
          // Clean URL - remove hash and query params
          window.history.replaceState({}, document.title, window.location.pathname);
          return;
        }
      }

      // Check stored session
      const token = await AsyncStorage.getItem('session_token');
      console.log('Stored token:', token ? 'exists' : 'none');
      if (token) {
        const response = await api.get('/auth/me');
        setUser(response.data);
        console.log('User loaded:', response.data.email);
      }
    } catch (error) {
      console.log('Auth check failed:', error);
      await AsyncStorage.removeItem('session_token');
    } finally {
      setLoading(false);
    }
  };

  const exchangeSession = async (sessionId: string) => {
    try {
      console.log('=== Exchanging session ===');
      console.log('Session ID (first 20 chars):', sessionId.substring(0, 20) + '...');
      
      const response = await api.post('/auth/session', { session_id: sessionId });
      console.log('Session exchange response received');
      
      const { user: userData, session_token } = response.data;
      console.log('Got session_token:', session_token ? 'yes (length: ' + session_token.length + ')' : 'no');
      console.log('Got user data:', userData?.email);
      
      // Store in AsyncStorage (localStorage on web)
      await AsyncStorage.setItem('session_token', session_token);
      console.log('Token saved to AsyncStorage');
      
      // Verify it was saved
      const savedToken = await AsyncStorage.getItem('session_token');
      console.log('Token verification:', savedToken === session_token ? 'MATCH' : 'MISMATCH');
      
      // Also store in a cookie for web as backup
      if (Platform.OS === 'web' && typeof document !== 'undefined') {
        document.cookie = `tow4u_token=${session_token}; path=/; max-age=${7*24*60*60}; SameSite=Lax`;
        console.log('Token also saved to cookie');
      }
      
      setUser(userData);
      console.log('User state set successfully');
      console.log('=== Session exchange complete ===');
      
      // Register for push notifications after successful login
      if (Platform.OS !== 'web') {
        registerForPushNotifications().catch(err => {
          console.log('[Push] Registration failed (non-critical):', err);
        });
      }
    } catch (error) {
      console.error('Session exchange failed:', error);
      throw error;
    }
  };

  const login = async () => {
    try {
      setLoading(true);
      
      // For web, use the current origin
      // For mobile, use deep linking with the app scheme
      let redirectUrl: string;
      
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        const origin = window.location.origin;
        redirectUrl = origin + '/';
        console.log('Web redirect URL:', redirectUrl);
      } else {
        // Use the app's custom scheme for mobile
        redirectUrl = 'tow4u://auth';
        console.log('Mobile redirect URL:', redirectUrl);
      }
      
      const authUrl = `https://auth.emergentagent.com/?redirect=${encodeURIComponent(redirectUrl)}`;
      console.log('Auth URL:', authUrl);
      
      if (Platform.OS === 'web') {
        window.location.href = authUrl;
      } else {
        // For mobile, use WebBrowser with proper scheme
        const result = await WebBrowser.openAuthSessionAsync(authUrl, redirectUrl);
        console.log('WebBrowser result type:', result.type);
        
        if (result.type === 'success' && result.url) {
          console.log('Auth callback URL:', result.url);
          const sessionId = extractSessionId(result.url);
          console.log('Extracted session_id:', sessionId ? 'found' : 'not found');
          
          if (sessionId) {
            await exchangeSession(sessionId);
          } else {
            console.error('No session_id found in callback URL');
          }
        } else if (result.type === 'cancel') {
          console.log('User cancelled authentication');
        } else {
          console.log('Auth result:', result);
        }
      }
    } catch (error) {
      console.error('Login failed:', error);
    } finally {
      setLoading(false);
    }
  };

  const loginWithApple = async () => {
    if (Platform.OS !== 'ios') {
      console.log('Apple Sign-In is only available on iOS');
      return;
    }

    try {
      setLoading(true);
      
      const credential = await AppleAuthentication.signInAsync({
        requestedScopes: [
          AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
          AppleAuthentication.AppleAuthenticationScope.EMAIL,
        ],
      });

      console.log('Apple credential:', {
        user: credential.user,
        email: credential.email,
        fullName: credential.fullName,
      });

      // Send Apple credential to backend for verification and session creation
      const response = await api.post('/auth/apple', {
        identity_token: credential.identityToken,
        user: credential.user,
        email: credential.email,
        full_name: credential.fullName ? 
          `${credential.fullName.givenName || ''} ${credential.fullName.familyName || ''}`.trim() : 
          null,
      });

      const { user: userData, session_token } = response.data;
      
      await AsyncStorage.setItem('session_token', session_token);
      setUser(userData);
      
      console.log('Apple Sign-In successful:', userData.email);
      
      // Register for push notifications
      if (Platform.OS !== 'web') {
        registerForPushNotifications().catch(err => {
          console.log('[Push] Registration failed (non-critical):', err);
        });
      }
    } catch (error: any) {
      if (error.code === 'ERR_REQUEST_CANCELED') {
        console.log('User cancelled Apple Sign-In');
      } else {
        console.error('Apple Sign-In failed:', error);
      }
    } finally {
      setLoading(false);
    }
  };

  const logout = async () => {
    try {
      await api.post('/auth/logout');
    } catch (error) {
      console.log('Logout API error:', error);
    } finally {
      await AsyncStorage.removeItem('session_token');
      setUser(null);
    }
  };

  const updateUser = (updatedUser: User) => {
    setUser(updatedUser);
  };

  const refreshUser = async () => {
    try {
      const response = await api.get('/auth/me');
      setUser(response.data);
    } catch (error) {
      console.error('Refresh user failed:', error);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isAuthenticated: !!user,
        login,
        loginWithApple,
        logout,
        updateUser,
        refreshUser,
        appleAuthAvailable,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
