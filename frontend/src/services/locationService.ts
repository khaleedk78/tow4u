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
 * Uses dual search: one for addresses, one for POI/business names
 */
export async function searchAddresses(query: string): Promise<AddressSuggestion[]> {
  if (!query || query.length < 3) {
    return [];
  }

  // Winnipeg + surrounding area (expanded for more results)
  const winnipegBounds = {
    minLat: 49.6,  // Expanded south
    maxLat: 50.2,  // Expanded north
    minLng: -97.4, // Expanded west
    maxLng: -96.9, // Expanded east
  };
  
  const winnipegCenter = { lat: 49.8951, lng: -97.1384 };
  
  const headers = {
    'User-Agent': 'TOW4U-RoadsideAssistance/1.0', // Required by Nominatim
  };

  try {
    // Perform TWO searches in parallel for better results:
    // 1. Address-style search (with location context)
    // 2. Pure business name search (without location in query, using viewbox)
    
    const addressQuery = `${query}, Winnipeg, MB, Canada`;
    const businessQuery = query; // Pure business name without location
    
    const [addressResults, businessResults] = await Promise.all([
      // Search 1: Address-style search
      fetch(
        `https://nominatim.openstreetmap.org/search?` +
        `q=${encodeURIComponent(addressQuery)}&` +
        `format=json&` +
        `addressdetails=1&` +
        `limit=10&` +
        `viewbox=${winnipegBounds.minLng},${winnipegBounds.minLat},${winnipegBounds.maxLng},${winnipegBounds.maxLat}&` +
        `bounded=0&` +
        `extratags=1&` +
        `namedetails=1`,
        { headers }
      ).then(r => r.ok ? r.json() : []).catch(() => []),
      
      // Search 2: Business/POI name search (biased to Winnipeg area)
      fetch(
        `https://nominatim.openstreetmap.org/search?` +
        `q=${encodeURIComponent(businessQuery)}&` +
        `format=json&` +
        `addressdetails=1&` +
        `limit=15&` +
        `viewbox=${winnipegBounds.minLng},${winnipegBounds.minLat},${winnipegBounds.maxLng},${winnipegBounds.maxLat}&` +
        `bounded=1&` + // Strictly bounded to Winnipeg area for business search
        `extratags=1&` +
        `namedetails=1`,
        { headers }
      ).then(r => r.ok ? r.json() : []).catch(() => []),
    ]);

    console.log('[Address Search] Address results:', addressResults.length);
    console.log('[Address Search] Business results:', businessResults.length);

    // Combine both result sets
    const combinedResults = [...addressResults, ...businessResults];
    
    // Remove duplicates by place_id
    const uniqueResults = combinedResults.filter((item: any, index: number, self: any[]) => 
      index === self.findIndex((t: any) => t.place_id === item.place_id)
    );
    
    // Filter to only show results reasonably close to Winnipeg
    const filtered = uniqueResults.filter((item: any) => {
      const distance = calculateDistance(
        winnipegCenter.lat,
        winnipegCenter.lng,
        parseFloat(item.lat),
        parseFloat(item.lon)
      );
      return distance <= 100; // Within 100km of Winnipeg center (expanded)
    });
    
    console.log('[Address Search] Filtered results:', filtered.length);
    
    // Map and sort results - prioritize businesses with the query in their name
    const mapped = filtered.map((item: any) => ({
      placeId: item.place_id,
      displayName: item.display_name,
      address: formatNominatimAddress(item),
      businessName: item.namedetails?.name || item.name || null,
      category: item.category,
      type: item.type,
      lat: parseFloat(item.lat),
      lng: parseFloat(item.lon),
    }));
    
    // Sort: items with query in business name come first
    const queryLower = query.toLowerCase();
    mapped.sort((a, b) => {
      const aHasMatch = (a.businessName || '').toLowerCase().includes(queryLower) ? 0 : 1;
      const bHasMatch = (b.businessName || '').toLowerCase().includes(queryLower) ? 0 : 1;
      return aHasMatch - bHasMatch;
    });
    
    return mapped;
  } catch (error) {
    console.error('[Address Search] Error:', error);
    return [];
  }
}

// Calculate distance in km between two points (Haversine formula)
function calculateDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371; // Earth's radius in km
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  
  const a = 
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function toRad(degrees: number): number {
  return degrees * (Math.PI / 180);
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
