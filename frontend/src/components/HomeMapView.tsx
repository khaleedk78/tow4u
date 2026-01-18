import React, { useState, useEffect } from 'react';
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

export function HomeMapView({ latitude, longitude, address, onLocationChange, editable = true }: HomeMapViewProps) {
  const [mapReady, setMapReady] = useState(false);
  const [webMapLoaded, setWebMapLoaded] = useState(false);
  const [currentLat, setCurrentLat] = useState(latitude);
  const [currentLng, setCurrentLng] = useState(longitude);

  // Update internal state when props change
  useEffect(() => {
    setCurrentLat(latitude);
    setCurrentLng(longitude);
  }, [latitude, longitude]);

  const handleWebViewMessage = (event: any) => {
    try {
      const data = JSON.parse(event.nativeEvent.data);
      if (data.type === 'locationChanged') {
        setCurrentLat(data.lat);
        setCurrentLng(data.lng);
        if (onLocationChange) {
          onLocationChange(data.lat, data.lng);
        }
      }
    } catch (e) {
      console.log('WebView message parse error:', e);
    }
  };

  // For web, use an embedded OpenStreetMap with Leaflet
  if (Platform.OS === 'web') {
    const mapHtml = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
        <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
        <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
        <style>
          * { margin: 0; padding: 0; box-sizing: border-box; }
          html, body, #map { width: 100%; height: 100%; }
          .custom-marker {
            width: 28px;
            height: 28px;
            background: #6200EA;
            border: 4px solid white;
            border-radius: 50%;
            box-shadow: 0 3px 10px rgba(0,0,0,0.4);
            cursor: grab;
          }
          .custom-marker:active { cursor: grabbing; }
          .pulse {
            width: 60px;
            height: 60px;
            background: rgba(98, 0, 234, 0.2);
            border-radius: 50%;
            position: absolute;
            top: -16px;
            left: -16px;
            animation: pulse 2s ease-out infinite;
            pointer-events: none;
          }
          @keyframes pulse {
            0% { transform: scale(0.5); opacity: 1; }
            100% { transform: scale(1.5); opacity: 0; }
          }
          .leaflet-control-zoom {
            border: none !important;
            box-shadow: 0 2px 10px rgba(0,0,0,0.2) !important;
          }
          .leaflet-control-zoom a {
            width: 36px !important;
            height: 36px !important;
            line-height: 36px !important;
            font-size: 18px !important;
            color: #333 !important;
            background: white !important;
          }
          .instruction-banner {
            position: absolute;
            bottom: 10px;
            left: 50%;
            transform: translateX(-50%);
            background: rgba(98, 0, 234, 0.9);
            color: white;
            padding: 8px 16px;
            border-radius: 20px;
            font-size: 12px;
            font-weight: 500;
            z-index: 1000;
            white-space: nowrap;
            box-shadow: 0 2px 8px rgba(0,0,0,0.3);
          }
        </style>
      </head>
      <body>
        <div id="map"></div>
        <div class="instruction-banner">Drag pin to adjust location</div>
        <script>
          var map = L.map('map', {
            zoomControl: true
          }).setView([${latitude}, ${longitude}], 17);
          
          map.zoomControl.setPosition('topright');
          
          L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            maxZoom: 19,
            attribution: ''
          }).addTo(map);
          
          var pulseIcon = L.divIcon({
            className: 'custom-div-icon',
            html: '<div class="pulse"></div><div class="custom-marker"></div>',
            iconSize: [28, 28],
            iconAnchor: [14, 14]
          });
          
          var marker = L.marker([${latitude}, ${longitude}], { 
            icon: pulseIcon,
            draggable: ${editable}
          }).addTo(map);
          
          marker.on('dragend', function(e) {
            var pos = marker.getLatLng();
            window.parent.postMessage(JSON.stringify({
              type: 'locationChanged',
              lat: pos.lat,
              lng: pos.lng
            }), '*');
          });
          
          map.on('click', function(e) {
            if (${editable}) {
              marker.setLatLng(e.latlng);
              window.parent.postMessage(JSON.stringify({
                type: 'locationChanged',
                lat: e.latlng.lat,
                lng: e.latlng.lng
              }), '*');
            }
          });
        </script>
      </body>
      </html>
    `;

    // Listen for messages from iframe
    useEffect(() => {
      const handleMessage = (event: MessageEvent) => {
        try {
          const data = JSON.parse(event.data);
          if (data.type === 'locationChanged') {
            setCurrentLat(data.lat);
            setCurrentLng(data.lng);
            if (onLocationChange) {
              onLocationChange(data.lat, data.lng);
            }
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
      </View>
    );
  }

  // For mobile without MapView available, use WebView with Leaflet
  if (!MapView) {
    const mapHtml = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
        <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
        <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
        <style>
          * { margin: 0; padding: 0; box-sizing: border-box; }
          html, body, #map { width: 100%; height: 100%; }
          .custom-marker {
            width: 26px;
            height: 26px;
            background: #6200EA;
            border: 4px solid white;
            border-radius: 50%;
            box-shadow: 0 3px 10px rgba(0,0,0,0.4);
          }
          .pulse {
            width: 50px;
            height: 50px;
            background: rgba(98, 0, 234, 0.25);
            border-radius: 50%;
            position: absolute;
            top: -12px;
            left: -12px;
            animation: pulse 2s ease-out infinite;
            pointer-events: none;
          }
          @keyframes pulse {
            0% { transform: scale(0.5); opacity: 1; }
            100% { transform: scale(1.4); opacity: 0; }
          }
          .leaflet-control-zoom {
            border: none !important;
            box-shadow: 0 2px 10px rgba(0,0,0,0.2) !important;
          }
          .leaflet-control-zoom a {
            width: 40px !important;
            height: 40px !important;
            line-height: 40px !important;
            font-size: 20px !important;
          }
          .instruction-banner {
            position: absolute;
            bottom: 12px;
            left: 50%;
            transform: translateX(-50%);
            background: rgba(98, 0, 234, 0.9);
            color: white;
            padding: 10px 20px;
            border-radius: 25px;
            font-size: 13px;
            font-weight: 600;
            z-index: 1000;
            white-space: nowrap;
            box-shadow: 0 2px 10px rgba(0,0,0,0.3);
          }
        </style>
      </head>
      <body>
        <div id="map"></div>
        <div class="instruction-banner">📍 Drag pin to set pickup location</div>
        <script>
          var map = L.map('map', {
            zoomControl: true
          }).setView([${latitude}, ${longitude}], 17);
          
          map.zoomControl.setPosition('topright');
          
          L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            maxZoom: 19
          }).addTo(map);
          
          var pulseIcon = L.divIcon({
            className: 'custom-div-icon',
            html: '<div class="pulse"></div><div class="custom-marker"></div>',
            iconSize: [26, 26],
            iconAnchor: [13, 13]
          });
          
          var marker = L.marker([${latitude}, ${longitude}], { 
            icon: pulseIcon,
            draggable: ${editable}
          }).addTo(map);
          
          marker.on('dragend', function(e) {
            var pos = marker.getLatLng();
            window.ReactNativeWebView.postMessage(JSON.stringify({
              type: 'locationChanged',
              lat: pos.lat,
              lng: pos.lng
            }));
          });
          
          map.on('click', function(e) {
            if (${editable}) {
              marker.setLatLng(e.latlng);
              window.ReactNativeWebView.postMessage(JSON.stringify({
                type: 'locationChanged',
                lat: e.latlng.lat,
                lng: e.latlng.lng
              }));
            }
          });
        </script>
      </body>
      </html>
    `;

    return (
      <View style={styles.container}>
        <WebView
          source={{ html: mapHtml }}
          style={styles.webview}
          scrollEnabled={false}
          onLoadStart={() => setWebMapLoaded(false)}
          onLoadEnd={() => setWebMapLoaded(true)}
          onMessage={handleWebViewMessage}
          javaScriptEnabled={true}
        />
        {!webMapLoaded && (
          <View style={styles.loadingOverlay}>
            <ActivityIndicator size="small" color={COLORS.primary} />
          </View>
        )}
      </View>
    );
  }

  // Native MapView for iOS/Android with draggable marker
  const handleMarkerDrag = (e: any) => {
    const { latitude: lat, longitude: lng } = e.nativeEvent.coordinate;
    setCurrentLat(lat);
    setCurrentLng(lng);
    if (onLocationChange) {
      onLocationChange(lat, lng);
    }
  };

  return (
    <View style={styles.container}>
      <MapView
        style={styles.map}
        initialRegion={{
          latitude,
          longitude,
          latitudeDelta: 0.005,
          longitudeDelta: 0.005,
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
        onPress={(e: any) => {
          if (editable) {
            const { latitude: lat, longitude: lng } = e.nativeEvent.coordinate;
            setCurrentLat(lat);
            setCurrentLng(lng);
            if (onLocationChange) {
              onLocationChange(lat, lng);
            }
          }
        }}
      >
        {mapReady && (
          <Marker
            coordinate={{ latitude: currentLat, longitude: currentLng }}
            title="Pickup Location"
            description="Drag to adjust"
            draggable={editable}
            onDragEnd={handleMarkerDrag}
          >
            <View style={styles.markerContainer}>
              <View style={styles.markerPulse} />
              <View style={styles.markerDot} />
            </View>
          </Marker>
        )}
      </MapView>
      
      {/* Instruction banner */}
      {editable && (
        <View style={styles.instructionBanner}>
          <Ionicons name="hand-left" size={14} color={COLORS.white} />
          <Text style={styles.instructionText}>Drag pin to set pickup location</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    height: 280,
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
  markerContainer: {
    width: 50,
    height: 50,
    justifyContent: 'center',
    alignItems: 'center',
  },
  markerPulse: {
    position: 'absolute',
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: COLORS.primary + '30',
  },
  markerDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: COLORS.primary,
    borderWidth: 4,
    borderColor: COLORS.white,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.4,
    shadowRadius: 4,
    elevation: 6,
  },
  instructionBanner: {
    position: 'absolute',
    bottom: 12,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.primary + 'E6',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 25,
    gap: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 5,
  },
  instructionText: {
    color: COLORS.white,
    fontSize: 13,
    fontWeight: '600',
  },
});
