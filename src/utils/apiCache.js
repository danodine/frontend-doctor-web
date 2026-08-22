// src/utils/apiCache.js
// Simple in-memory cache for API responses to prevent duplicate calls and 429 errors

const cache = new Map();
const CACHE_DURATION = 5 * 60 * 1000; // 5 minutes default

/**
 * Generate a cache key from endpoint and params
 */
function getCacheKey(endpoint, params = {}) {
  const sortedParams = Object.keys(params)
    .sort()
    .map(key => `${key}=${JSON.stringify(params[key])}`)
    .join('&');
  return `${endpoint}?${sortedParams}`;
}

/**
 * Check if cached data is still valid
 */
function isCacheValid(cacheEntry, maxAge = CACHE_DURATION) {
  if (!cacheEntry) return false;
  const age = Date.now() - cacheEntry.timestamp;
  return age < maxAge;
}

/**
 * Get cached data if valid
 */
export function getCached(endpoint, params = {}) {
  const key = getCacheKey(endpoint, params);
  const entry = cache.get(key);
  
  if (isCacheValid(entry)) {
    return entry.data;
  }
  
  // Remove expired entry
  if (entry) {
    cache.delete(key);
  }
  
  return null;
}

/**
 * Store data in cache
 */
export function setCached(endpoint, params = {}, data) {
  const key = getCacheKey(endpoint, params);
  cache.set(key, {
    data,
    timestamp: Date.now(),
  });
}

/**
 * Invalidate cache for an endpoint (useful after mutations)
 */
export function invalidateCache(endpointPattern) {
  const keysToDelete = [];
  
  for (const key of cache.keys()) {
    if (key.includes(endpointPattern)) {
      keysToDelete.push(key);
    }
  }
  
  keysToDelete.forEach(key => cache.delete(key));
}

/**
 * Clear all cache
 */
export function clearCache() {
  cache.clear();
}

/**
 * Wrapper for API calls with caching
 * Only caches GET requests for list endpoints
 */
export async function cachedApiCall(apiInstance, method, endpoint, params = {}, options = {}) {
  // Only cache GET requests
  if (method.toLowerCase() !== 'get') {
    return apiInstance[method.toLowerCase()](endpoint, params, options);
  }
  
  // Check cache first
  const cached = getCached(endpoint, params);
  if (cached !== null) {
    return { data: cached };
  }
  
  // Make API call
  try {
    const response = await apiInstance.get(endpoint, { params, ...options });
    
    // Cache successful responses (but not 429 errors)
    if (response.data && response.status !== 429) {
      setCached(endpoint, params, response.data);
    }
    
    return response;
  } catch (error) {
    // Don't cache errors, but silently handle 429
    if (error?.response?.status === 429) {
      // Return cached data if available, even if expired, to prevent cascading failures
      const expiredCache = getCached(endpoint, params);
      if (expiredCache) {
        return { data: expiredCache };
      }
    }
    throw error;
  }
}
