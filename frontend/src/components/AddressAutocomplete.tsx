import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  ScrollView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { searchAddresses, AddressSuggestion } from '@/src/services/locationService';
import { COLORS, SIZES } from '@/src/constants/theme';

interface AddressAutocompleteProps {
  value: string;
  onAddressSelect: (suggestion: AddressSuggestion) => void;
  placeholder?: string;
}

export function AddressAutocomplete({ value, onAddressSelect, placeholder }: AddressAutocompleteProps) {
  const [query, setQuery] = useState(value);
  const [suggestions, setSuggestions] = useState<AddressSuggestion[]>([]);
  const [loading, setLoading] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);

  useEffect(() => {
    setQuery(value);
  }, [value]);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (query.length >= 3) {
        fetchSuggestions(query);
      } else {
        setSuggestions([]);
        setShowSuggestions(false);
      }
    }, 500); // Debounce for 500ms

    return () => clearTimeout(timer);
  }, [query]);

  const fetchSuggestions = async (searchQuery: string) => {
    setLoading(true);
    try {
      const results = await searchAddresses(searchQuery);
      setSuggestions(results);
      setShowSuggestions(results.length > 0);
    } catch (error) {
      console.error('Address search error:', error);
      setSuggestions([]);
    } finally {
      setLoading(false);
    }
  };

  const handleSelectSuggestion = (suggestion: AddressSuggestion) => {
    setQuery(suggestion.address);
    setSuggestions([]);
    setShowSuggestions(false);
    onAddressSelect(suggestion);
  };

  return (
    <View style={styles.container}>
      <View style={styles.inputContainer}>
        <Ionicons name="location" size={20} color={COLORS.primary} style={styles.icon} />
        <TextInput
          style={styles.input}
          value={query}
          onChangeText={setQuery}
          placeholder={placeholder || 'Enter destination address...'}
          placeholderTextColor={COLORS.textLight}
          onFocus={() => query.length >= 3 && setShowSuggestions(true)}
        />
        {loading && <ActivityIndicator size="small" color={COLORS.primary} />}
      </View>

      {showSuggestions && suggestions.length > 0 && (
        <View style={styles.suggestionsContainer}>
          <ScrollView 
            style={styles.suggestionsList}
            nestedScrollEnabled={true}
            keyboardShouldPersistTaps="handled"
          >
            {suggestions.map((item) => (
              <TouchableOpacity
                key={item.placeId.toString()}
                style={styles.suggestionItem}
                onPress={() => handleSelectSuggestion(item)}
              >
                <Ionicons 
                  name={item.category === 'amenity' || item.category === 'shop' ? 'business' : 'location-outline'} 
                  size={18} 
                  color={COLORS.textSecondary} 
                />
                <View style={styles.suggestionText}>
                  <Text style={styles.suggestionAddress}>
                    {item.businessName || item.address}
                  </Text>
                  <Text style={styles.suggestionFull} numberOfLines={1}>
                    {item.businessName ? item.address : item.displayName}
                  </Text>
                  {item.type && (
                    <Text style={styles.suggestionType}>
                      {item.type.charAt(0).toUpperCase() + item.type.slice(1)}
                    </Text>
                  )}
                </View>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: 16,
    zIndex: 1000,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  icon: {
    marginRight: 12,
  },
  input: {
    flex: 1,
    fontSize: SIZES.body2,
    color: COLORS.text,
  },
  suggestionsContainer: {
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    marginTop: 8,
    maxHeight: 250,
    borderWidth: 1,
    borderColor: COLORS.border,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  suggestionsList: {
    maxHeight: 250,
  },
  suggestionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  suggestionText: {
    flex: 1,
    marginLeft: 12,
  },
  suggestionAddress: {
    fontSize: SIZES.body2,
    fontWeight: '600',
    color: COLORS.text,
    marginBottom: 2,
  },
  suggestionFull: {
    fontSize: SIZES.body3,
    color: COLORS.textSecondary,
  },
  suggestionType: {
    fontSize: SIZES.body3 - 1,
    color: COLORS.primary,
    marginTop: 2,
    fontStyle: 'italic',
  },
});
