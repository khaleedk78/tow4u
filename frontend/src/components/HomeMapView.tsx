import React, { useState, useEffect } from 'react';
import { View, StyleSheet, Platform, ActivityIndicator, Text } from 'react-native';
import { COLORS } from '@/src/constants/theme';
import { WebView } from 'react-native-webview';

interface HomeMapViewProps {
  latitude: number;
  longitude: number;
  address?: string;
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

export function HomeMapView({ latitude, longitude, address }: HomeMapViewProps) {
  const [mapReady, setMapReady] = useState(false);
  const [webMapLoaded, setWebMapLoaded] = useState(false);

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
            width: 24px;
            height: 24px;
            background: #6200EA;
            border: 3px solid white;
            border-radius: 50%;
            box-shadow: 0 2px 8px rgba(0,0,0,0.3);
          }
          .pulse {
            width: 50px;
            height: 50px;
            background: rgba(98, 0, 234, 0.2);
            border-radius: 50%;
            position: absolute;
            top: -13px;
            left: -13px;
            animation: pulse 2s ease-out infinite;
          }
          @keyframes pulse {
            0% { transform: scale(0.5); opacity: 1; }
            100% { transform: scale(1.5); opacity: 0; }
          }
        </style>
      </head>
      <body>
        <div id="map"></div>
        <script>
          var map = L.map('map', {
            zoomControl: false,
            attributionControl: false
          }).setView([${latitude}, ${longitude}], 16);
          
          L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            maxZoom: 19
          }).addTo(map);
          
          var pulseIcon = L.divIcon({
            className: 'custom-div-icon',
            html: '<div class="pulse"></div><div class="custom-marker"></div>',
            iconSize: [24, 24],
            iconAnchor: [12, 12]
          });
          
          L.marker([${latitude}, ${longitude}], { icon: pulseIcon }).addTo(map);
        </script>
      </body>
      </html>
    `;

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
            width: 20px;
            height: 20px;
            background: #6200EA;
            border: 3px solid white;
            border-radius: 50%;
            box-shadow: 0 2px 6px rgba(0,0,0,0.3);
          }
          .pulse {
            width: 40px;
            height: 40px;
            background: rgba(98, 0, 234, 0.25);
            border-radius: 50%;
            position: absolute;
            top: -10px;
            left: -10px;
            animation: pulse 2s ease-out infinite;
          }
          @keyframes pulse {
            0% { transform: scale(0.5); opacity: 1; }
            100% { transform: scale(1.4); opacity: 0; }
          }
        </style>
      </head>
      <body>
        <div id="map"></div>
        <script>
          var map = L.map('map', {
            zoomControl: false,
            attributionControl: false
          }).setView([${latitude}, ${longitude}], 16);
          
          L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            maxZoom: 19
          }).addTo(map);
          
          var pulseIcon = L.divIcon({
            className: 'custom-div-icon',
            html: '<div class="pulse"></div><div class="custom-marker"></div>',
            iconSize: [20, 20],
            iconAnchor: [10, 10]
          });
          
          L.marker([${latitude}, ${longitude}], { icon: pulseIcon }).addTo(map);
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
        />
        {!webMapLoaded && (
          <View style={styles.loadingOverlay}>
            <ActivityIndicator size="small" color={COLORS.primary} />
          </View>
        )}
      </View>
    );
  }

  // Native MapView for iOS/Android
  return (
    <View style={styles.container}>
      <MapView
        style={styles.map}
        initialRegion={{
          latitude,
          longitude,
          latitudeDelta: 0.008,
          longitudeDelta: 0.008,
        }}
        onMapReady={() => setMapReady(true)}
        showsUserLocation={true}
        showsMyLocationButton={false}
        showsCompass={false}
        rotateEnabled={false}
        pitchEnabled={false}
        toolbarEnabled={false}
        loadingEnabled={true}
        loadingIndicatorColor={COLORS.primary}
      >
        {mapReady && (
          <Marker
            coordinate={{ latitude, longitude }}
            title="You are here"
            description={address}
          >
            <View style={styles.markerContainer}>
              <View style={styles.markerPulse} />
              <View style={styles.markerDot} />
            </View>
          </Marker>
        )}
      </MapView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    height: 200,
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
    width: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
  markerPulse: {
    position: 'absolute',
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.primary + '30',
  },
  markerDot: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: COLORS.primary,
    borderWidth: 3,
    borderColor: COLORS.white,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 3,
    elevation: 5,
  },
});
