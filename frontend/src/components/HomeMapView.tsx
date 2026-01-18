import React, { useState, useEffect, useRef } from 'react';
import { View, StyleSheet, Platform, ActivityIndicator, Text, TouchableOpacity } from 'react-native';
import { COLORS, SIZES } from '@/src/constants/theme';
import { WebView } from 'react-native-webview';
import { Ionicons } from '@expo/vector-icons';

interface HomeMapViewProps {
  latitude: number;
  longitude: number;
  address?: string;
  onLocationChange?: (lat: number, lng: number) => void;
  editable?: boolean;
  onRecenter?: () => void;
}

// Dynamically import MapView only on native platforms
let MapView: any = null;
let Marker: any = null;

if (Platform.OS !== 'web') {
  try {
    const Maps = require('react-native-maps');
    MapView = Maps.default;
    Marker = Maps.Marker;
  } catch (e) {
    console.log('[HomeMapView] react-native-maps not available');
  }
}

export function HomeMapView({ latitude, longitude, address, onLocationChange, editable = true, onRecenter }: HomeMapViewProps) {
  const [mapReady, setMapReady] = useState(false);
  const [webMapLoaded, setWebMapLoaded] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [hasMovedFromOriginal, setHasMovedFromOriginal] = useState(false);
  const mapRef = useRef<any>(null);
  const webViewRef = useRef<any>(null);
  
  // Store original location for recenter
  const originalLocation = useRef({ lat: latitude, lng: longitude });
  
  // Update original location when props change significantly (new GPS fix)
  useEffect(() => {
    const distance = Math.sqrt(
      Math.pow(latitude - originalLocation.current.lat, 2) + 
      Math.pow(longitude - originalLocation.current.lng, 2)
    );
    // Only update if moved more than ~100m (roughly 0.001 degrees)
    if (distance > 0.001) {
      originalLocation.current = { lat: latitude, lng: longitude };
    }
  }, [latitude, longitude]);

  const handleWebViewMessage = (event: any) => {
    try {
      const data = JSON.parse(event.nativeEvent.data);
      if (data.type === 'locationChanged') {
        if (onLocationChange) {
          onLocationChange(data.lat, data.lng);
        }
        // Check if moved from original location
        const distance = Math.sqrt(
          Math.pow(data.lat - originalLocation.current.lat, 2) + 
          Math.pow(data.lng - originalLocation.current.lng, 2)
        );
        setHasMovedFromOriginal(distance > 0.0001);
      } else if (data.type === 'dragStart') {
        setIsDragging(true);
      } else if (data.type === 'dragEnd') {
        setIsDragging(false);
      }
    } catch (e) {
      console.log('WebView message parse error:', e);
    }
  };

  // Recenter map to original GPS location
  const handleRecenter = () => {
    const { lat, lng } = originalLocation.current;
    
    // For WebView-based map, inject JavaScript to recenter
    if (webViewRef.current) {
      webViewRef.current.injectJavaScript(`
        map.setView([${lat}, ${lng}], 17, { animate: true, duration: 0.5 });
        true;
      `);
    }
    
    // For native MapView
    if (mapRef.current) {
      mapRef.current.animateToRegion({
        latitude: lat,
        longitude: lng,
        latitudeDelta: 0.004,
        longitudeDelta: 0.004,
      }, 500);
    }
    
    // Notify parent
    if (onLocationChange) {
      onLocationChange(lat, lng);
    }
    if (onRecenter) {
      onRecenter();
    }
    
    setHasMovedFromOriginal(false);
  };

  // Uber-style map HTML with fixed center pin and draggable map
  const createMapHtml = (lat: number, lng: number, isEditable: boolean) => `
    <!DOCTYPE html>
    <html>
    <head>
      <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
      <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
      <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
      <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        html, body { 
          width: 100%; 
          height: 100%; 
          overflow: hidden;
          -webkit-touch-callout: none;
          -webkit-user-select: none;
          user-select: none;
        }
        #map { 
          width: 100%; 
          height: 100%;
        }
        
        /* Fixed center pin - Uber style */
        .center-pin {
          position: absolute;
          top: 50%;
          left: 50%;
          transform: translate(-50%, -100%);
          z-index: 1000;
          pointer-events: none;
          transition: transform 0.2s cubic-bezier(0.25, 0.46, 0.45, 0.94);
        }
        .center-pin.dragging {
          transform: translate(-50%, -115%);
        }
        .pin-shadow {
          position: absolute;
          top: 50%;
          left: 50%;
          transform: translate(-50%, -50%);
          width: 14px;
          height: 7px;
          background: rgba(0,0,0,0.25);
          border-radius: 50%;
          z-index: 999;
          transition: all 0.2s cubic-bezier(0.25, 0.46, 0.45, 0.94);
        }
        .pin-shadow.dragging {
          width: 8px;
          height: 4px;
          opacity: 0.4;
        }
        .pin-marker {
          width: 36px;
          height: 48px;
          position: relative;
        }
        .pin-head {
          width: 36px;
          height: 36px;
          background: #6200EA;
          border-radius: 50% 50% 50% 0;
          transform: rotate(-45deg);
          border: 3px solid white;
          box-shadow: 0 4px 12px rgba(0,0,0,0.35);
          display: flex;
          justify-content: center;
          align-items: center;
        }
        .pin-dot {
          width: 12px;
          height: 12px;
          background: white;
          border-radius: 50%;
          transform: rotate(45deg);
        }
        .pin-stem {
          width: 4px;
          height: 12px;
          background: #6200EA;
          margin: -4px auto 0;
          border-radius: 0 0 4px 4px;
        }
        
        /* Pulse effect */
        .pulse-ring {
          position: absolute;
          top: 50%;
          left: 50%;
          transform: translate(-50%, -50%);
          width: 100px;
          height: 100px;
          border: 2px solid rgba(98, 0, 234, 0.3);
          border-radius: 50%;
          z-index: 998;
          animation: pulse-ring 2s ease-out infinite;
        }
        @keyframes pulse-ring {
          0% { transform: translate(-50%, -50%) scale(0.3); opacity: 1; }
          100% { transform: translate(-50%, -50%) scale(1); opacity: 0; }
        }
        
        /* Hide Leaflet controls */
        .leaflet-control-zoom { display: none !important; }
        .leaflet-control-attribution { display: none !important; }
        
        /* Better touch handling */
        .leaflet-container {
          touch-action: none;
        }
        .leaflet-grab {
          cursor: grab;
        }
        .leaflet-dragging .leaflet-grab {
          cursor: grabbing;
        }
      </style>
    </head>
    <body>
      <div id="map"></div>
      
      <!-- Uber-style fixed center pin -->
      <div class="pulse-ring" id="pulse"></div>
      <div class="pin-shadow" id="shadow"></div>
      <div class="center-pin" id="pin">
        <div class="pin-marker">
          <div class="pin-head">
            <div class="pin-dot"></div>
          </div>
          <div class="pin-stem"></div>
        </div>
      </div>
      
      <script>
        // Improved touch zoom handler
        L.Map.mergeOptions({
          touchZoom: true,
          bounceAtZoomLimits: true
        });

        var map = L.map('map', {
          zoomControl: false,
          attributionControl: false,
          doubleClickZoom: true,
          scrollWheelZoom: true,
          dragging: ${isEditable},
          
          // Improved touch zoom settings
          touchZoom: true,
          tap: false,
          
          // Smooth zoom settings
          zoomSnap: 0,
          zoomDelta: 1,
          wheelDebounceTime: 40,
          wheelPxPerZoomLevel: 60,
          
          // Smooth pan/drag settings
          inertia: true,
          inertiaDeceleration: 2500,
          inertiaMaxSpeed: 1200,
          easeLinearity: 0.2,
          
          // Zoom limits
          minZoom: 10,
          maxZoom: 20
        }).setView([${lat}, ${lng}], 17);
        
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
          maxZoom: 20,
          minZoom: 10
        }).addTo(map);
        
        var pin = document.getElementById('pin');
        var shadow = document.getElementById('shadow');
        var pulse = document.getElementById('pulse');
        var isMoving = false;
        var sendTimeout = null;
        
        function sendLocation() {
          var center = map.getCenter();
          var message = JSON.stringify({
            type: 'locationChanged',
            lat: center.lat,
            lng: center.lng
          });
          
          if (window.ReactNativeWebView) {
            window.ReactNativeWebView.postMessage(message);
          }
          if (window.parent !== window) {
            window.parent.postMessage(message, '*');
          }
        }
        
        function onMoveStart() {
          if (!isMoving) {
            isMoving = true;
            pin.classList.add('dragging');
            shadow.classList.add('dragging');
            pulse.style.display = 'none';
            
            var msg = JSON.stringify({ type: 'dragStart' });
            if (window.ReactNativeWebView) {
              window.ReactNativeWebView.postMessage(msg);
            }
          }
        }
        
        function onMoveEnd() {
          isMoving = false;
          pin.classList.remove('dragging');
          shadow.classList.remove('dragging');
          pulse.style.display = 'block';
          
          // Clear any pending send
          if (sendTimeout) clearTimeout(sendTimeout);
          sendLocation();
          
          var msg = JSON.stringify({ type: 'dragEnd' });
          if (window.ReactNativeWebView) {
            window.ReactNativeWebView.postMessage(msg);
          }
        }
        
        // Listen to all movement events
        map.on('movestart', onMoveStart);
        map.on('zoomstart', onMoveStart);
        map.on('moveend', onMoveEnd);
        map.on('zoomend', onMoveEnd);
        
        // Throttled updates during movement
        map.on('move', function() {
          if (sendTimeout) clearTimeout(sendTimeout);
          sendTimeout = setTimeout(sendLocation, 150);
        });
        
        // Initial location
        setTimeout(sendLocation, 300);
      </script>
    </body>
    </html>
  `;

  // For web, use iframe
  if (Platform.OS === 'web') {
    const mapHtml = createMapHtml(latitude, longitude, editable);

    useEffect(() => {
      const handleMessage = (event: MessageEvent) => {
        try {
          const data = JSON.parse(event.data);
          if (data.type === 'locationChanged') {
            if (onLocationChange) {
              onLocationChange(data.lat, data.lng);
            }
          } else if (data.type === 'dragStart') {
            setIsDragging(true);
          } else if (data.type === 'dragEnd') {
            setIsDragging(false);
          }
        } catch (e) {}
      };
      window.addEventListener('message', handleMessage);
      return () => window.removeEventListener('message', handleMessage);
    }, [onLocationChange]);

    return (
      <View style={styles.container}>
        {!webMapLoaded && (
          <View style={styles.loadingOverlay}>
            <ActivityIndicator size="small" color={COLORS.primary} />
            <Text style={styles.loadingText}>Loading map...</Text>
          </View>
        )}
        <iframe
          srcDoc={mapHtml}
          style={{
            width: '100%',
            height: '100%',
            border: 'none',
            borderRadius: 16,
          }}
          onLoad={() => setWebMapLoaded(true)}
        />
        {/* Instruction overlay */}
        <View style={styles.instructionOverlay}>
          <Text style={styles.instructionTitle}>Set your pickup spot</Text>
          <Text style={styles.instructionSubtitle}>Drag map to move pin</Text>
        </View>
      </View>
    );
  }

  // For mobile without MapView, use WebView with Leaflet
  if (!MapView) {
    const mapHtml = createMapHtml(latitude, longitude, editable);

    return (
      <View style={styles.container}>
        <WebView
          ref={webViewRef}
          source={{ html: mapHtml }}
          style={styles.webview}
          scrollEnabled={false}
          onLoadStart={() => setWebMapLoaded(false)}
          onLoadEnd={() => setWebMapLoaded(true)}
          onMessage={handleWebViewMessage}
          javaScriptEnabled={true}
          domStorageEnabled={true}
          scalesPageToFit={false}
          bounces={false}
          overScrollMode="never"
          showsHorizontalScrollIndicator={false}
          showsVerticalScrollIndicator={false}
          nestedScrollEnabled={true}
          setBuiltInZoomControls={false}
          setDisplayZoomControls={false}
          allowsInlineMediaPlayback={true}
          mediaPlaybackRequiresUserAction={false}
          originWhitelist={['*']}
          mixedContentMode="compatibility"
          androidLayerType="hardware"
        />
        {!webMapLoaded && (
          <View style={styles.loadingOverlay}>
            <ActivityIndicator size="small" color={COLORS.primary} />
          </View>
        )}
        
        {/* My Location / Recenter Button */}
        <TouchableOpacity 
          style={[styles.recenterButton, !hasMovedFromOriginal && styles.recenterButtonInactive]}
          onPress={handleRecenter}
          activeOpacity={0.7}
        >
          <Ionicons 
            name="locate" 
            size={22} 
            color={hasMovedFromOriginal ? COLORS.primary : COLORS.textSecondary} 
          />
        </TouchableOpacity>
        
        {/* Instruction overlay */}
        <View style={styles.instructionOverlay}>
          <Text style={styles.instructionTitle}>Set your pickup spot</Text>
          <Text style={styles.instructionSubtitle}>Pinch to zoom • Drag to move</Text>
        </View>
      </View>
    );
  }

  // Native MapView for iOS/Android - Uber style with fixed center marker
  const handleRegionChange = (region: any) => {
    setIsDragging(true);
  };

  const handleRegionChangeComplete = (region: any) => {
    setIsDragging(false);
    if (onLocationChange) {
      onLocationChange(region.latitude, region.longitude);
    }
  };

  return (
    <View style={styles.container}>
      <MapView
        ref={mapRef}
        style={styles.map}
        initialRegion={{
          latitude,
          longitude,
          latitudeDelta: 0.004,
          longitudeDelta: 0.004,
        }}
        onMapReady={() => setMapReady(true)}
        showsUserLocation={false}
        showsMyLocationButton={false}
        showsCompass={false}
        rotateEnabled={false}
        pitchEnabled={false}
        toolbarEnabled={false}
        loadingEnabled={true}
        loadingIndicatorColor={COLORS.primary}
        onRegionChange={handleRegionChange}
        onRegionChangeComplete={handleRegionChangeComplete}
      />
      
      {/* Fixed center pin - Uber style */}
      <View style={styles.centerPinContainer} pointerEvents="none">
        <View style={[styles.pinShadow, isDragging && styles.pinShadowDragging]} />
        <View style={[styles.pinWrapper, isDragging && styles.pinWrapperDragging]}>
          <View style={styles.pinHead}>
            <View style={styles.pinDot} />
          </View>
          <View style={styles.pinStem} />
        </View>
        {!isDragging && <View style={styles.pulseRing} />}
      </View>
      
      {/* My Location / Recenter Button */}
      <TouchableOpacity 
        style={[styles.recenterButton, !hasMovedFromOriginal && styles.recenterButtonInactive]}
        onPress={handleRecenter}
        activeOpacity={0.7}
      >
        <Ionicons 
          name="locate" 
          size={22} 
          color={hasMovedFromOriginal ? COLORS.primary : COLORS.textSecondary} 
        />
      </TouchableOpacity>
      
      {/* Instruction overlay */}
      <View style={styles.instructionOverlay}>
        <Text style={styles.instructionTitle}>Set your pickup spot</Text>
        <Text style={styles.instructionSubtitle}>Drag map to move pin</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    height: 450,
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: COLORS.surface,
  },
  map: {
    flex: 1,
  },
  webview: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  loadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: COLORS.surface,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 10,
  },
  loadingText: {
    marginTop: 8,
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  // Fixed center pin styles - Uber style
  centerPinContainer: {
    position: 'absolute',
    top: '50%',
    left: '50%',
    marginLeft: -20,
    marginTop: -50,
    width: 40,
    height: 60,
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  pinWrapper: {
    alignItems: 'center',
    transform: [{ translateY: 0 }],
  },
  pinWrapperDragging: {
    transform: [{ translateY: -10 }],
  },
  pinHead: {
    width: 32,
    height: 32,
    backgroundColor: COLORS.primary,
    borderRadius: 16,
    borderBottomRightRadius: 0,
    transform: [{ rotate: '45deg' }],
    borderWidth: 3,
    borderColor: COLORS.white,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.3,
    shadowRadius: 5,
    elevation: 6,
  },
  pinDot: {
    width: 10,
    height: 10,
    backgroundColor: COLORS.white,
    borderRadius: 5,
    transform: [{ rotate: '-45deg' }],
  },
  pinStem: {
    width: 3,
    height: 8,
    backgroundColor: COLORS.primary,
    marginTop: -4,
    borderBottomLeftRadius: 3,
    borderBottomRightRadius: 3,
  },
  pinShadow: {
    position: 'absolute',
    bottom: 0,
    width: 14,
    height: 6,
    backgroundColor: 'rgba(0,0,0,0.2)',
    borderRadius: 7,
  },
  pinShadowDragging: {
    width: 8,
    height: 4,
    opacity: 0.5,
  },
  pulseRing: {
    position: 'absolute',
    bottom: -20,
    width: 60,
    height: 60,
    borderRadius: 30,
    borderWidth: 2,
    borderColor: COLORS.primary + '40',
  },
  // Instruction overlay
  instructionOverlay: {
    position: 'absolute',
    bottom: 12,
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  instructionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.text,
    backgroundColor: COLORS.white,
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: 20,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 3,
  },
  instructionSubtitle: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 4,
  },
  // Recenter button
  recenterButton: {
    position: 'absolute',
    top: 12,
    right: 12,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.white,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 4,
    zIndex: 100,
  },
  recenterButtonInactive: {
    opacity: 0.6,
  },
});
