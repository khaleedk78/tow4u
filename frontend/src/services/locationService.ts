import * as Location from 'expo-location';

/**
 * Get high-precision current location (like Uber)
 */
export async function getPreciseLocation() {
  try {
    // Request permissions
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') {
      throw new Error('Location permission denied');
    }

    console.log('[Location] Getting precise location...');

    // Use high accuracy for best results
    const location = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.BestForNavigation,
      timeInterval: 1000,
      distanceInterval: 0,
    });

    console.log('[Location] Got precise coordinates:', location.coords);

    // Get detailed address using reverse geocoding
    const addresses = await Location.reverseGeocodeAsync({
      latitude: location.coords.latitude,
      longitude: location.coords.longitude,
    });

    if (addresses && addresses.length > 0) {
      const addr = addresses[0];
      const formattedAddress = formatAddress(addr);
      
      return {
        lat: location.coords.latitude,
        lng: location.coords.longitude,
        address: formattedAddress,
        fullAddressObject: addr,
      };
    }

    // Fallback to coordinates if geocoding fails
    return {
      lat: location.coords.latitude,
      lng: location.coords.longitude,
      address: `${location.coords.latitude.toFixed(6)}, ${location.coords.longitude.toFixed(6)}`,
      fullAddressObject: null,
    };
  } catch (error) {
    console.error('[Location] Error getting precise location:', error);
    throw error;
  }
}

/**
 * Format geocoded address object into readable string
 */
function formatAddress(addr: Location.LocationGeocodedAddress): string {
  const parts = [];
  
  if (addr.streetNumber) parts.push(addr.streetNumber);
  if (addr.street) parts.push(addr.street);
  if (addr.city) parts.push(addr.city);
  if (addr.region) parts.push(addr.region);
  if (addr.postalCode) parts.push(addr.postalCode);
  
  return parts.join(', ') || 'Location detected';
}

/**
 * Search for addresses AND businesses using Nominatim (OpenStreetMap)
 * Free service, no API key required
 * Searches for: street addresses, businesses, landmarks, POIs
 */
export async function searchAddresses(query: string): Promise<AddressSuggestion[]> {
  if (!query || query.length < 3) {
    return [];
  }

  try {
    // Add "Winnipeg MB Canada" to query for better local results
    const searchQuery = `${query}, Winnipeg, MB, Canada`;
    
    // Winnipeg bounding box for focused results
    const winnipegBounds = {
      minLat: 49.7,
      maxLat: 50.1,
      minLng: -97.3,
      maxLng: -97.0,
    };
    
    const response = await fetch(
      `https://nominatim.openstreetmap.org/search?` +
      `q=${encodeURIComponent(searchQuery)}&` +
      `format=json&` +
      `addressdetails=1&` +
      `limit=8&` + // Increased to 8 for more business results
      `viewbox=${winnipegBounds.minLng},${winnipegBounds.minLat},${winnipegBounds.maxLng},${winnipegBounds.maxLat}&` +
      `bounded=1&` + // Stay within Winnipeg bounds
      `extratags=1&` + // Get business info
      `namedetails=1`, // Get name variations
      {
        headers: {
          'User-Agent': 'TOW4U-RoadsideAssistance/1.0', // Required by Nominatim
        },
      }
    );

    if (!response.ok) {
      throw new Error('Address search failed');
    }

    const data = await response.json();
    
    return data.map((item: any) => ({
      placeId: item.place_id,
      displayName: item.display_name,
      address: formatNominatimAddress(item),
      businessName: item.namedetails?.name || item.name || null,
      category: item.category,
      type: item.type,
      lat: parseFloat(item.lat),
      lng: parseFloat(item.lon),
    }));
  } catch (error) {
    console.error('[Address Search] Error:', error);
    return [];
  }
}

function formatNominatimAddress(item: any): string {
  const addr = item.address;
  const parts = [];
  
  // If it's a business/POI, show the name first
  if (item.category === 'amenity' || item.category === 'shop' || item.type === 'fuel' || 
      item.type === 'restaurant' || item.type === 'hospital' || item.type === 'pharmacy') {
    if (item.name) {
      return item.name;
    }
  }
  
  // For regular addresses
  if (addr.house_number && addr.road) {
    parts.push(`${addr.house_number} ${addr.road}`);
  } else if (addr.road) {
    parts.push(addr.road);
  }
  
  if (addr.city || addr.town || addr.village) {
    parts.push(addr.city || addr.town || addr.village);
  }
  
  if (addr.state) {
    parts.push(addr.state);
  }
  
  return parts.join(', ') || item.display_name;
}

export interface AddressSuggestion {
  placeId: number;
  displayName: string;
  address: string;
  businessName?: string | null;
  category?: string;
  type?: string;
  lat: number;
  lng: number;
}
