// Request queue and deduplication utility
// Prevents duplicate requests and handles rate limiting

class RequestQueue {
  constructor() {
    this.pendingRequests = new Map(); // key -> Promise
    this.requestCache = new Map(); // key -> { data, timestamp, ttl }
    this.queue = [];
    this.processing = false;
    this.minDelay = 100; // Minimum delay between requests (ms)
    this.lastRequestTime = 0;
  }

  // Generate a unique key for a request
  getRequestKey(config) {
    const { method = 'GET', url, params, data } = config;
    const paramsStr = params ? JSON.stringify(params) : '';
    const dataStr = data ? JSON.stringify(data) : '';
    return `${method}:${url}:${paramsStr}:${dataStr}`;
  }

  // Check if request is cached and still valid
  getCached(key, ttl = 5000) {
    const cached = this.requestCache.get(key);
    if (!cached) return null;
    
    const now = Date.now();
    if (now - cached.timestamp > ttl) {
      this.requestCache.delete(key);
      return null;
    }
    
    return cached.data;
  }

  // Set cache
  setCache(key, data, ttl = 5000) {
    this.requestCache.set(key, {
      data,
      timestamp: Date.now(),
      ttl
    });
  }

  // Clear cache for a specific key pattern
  clearCache(pattern) {
    for (const key of this.requestCache.keys()) {
      if (key.includes(pattern)) {
        this.requestCache.delete(key);
      }
    }
  }

  // Process queue with delays
  async processQueue() {
    if (this.processing || this.queue.length === 0) return;
    
    this.processing = true;
    
    while (this.queue.length > 0) {
      const now = Date.now();
      const timeSinceLastRequest = now - this.lastRequestTime;
      
      if (timeSinceLastRequest < this.minDelay) {
        await new Promise(resolve => 
          setTimeout(resolve, this.minDelay - timeSinceLastRequest)
        );
      }
      
      const { resolve, reject, requestFn } = this.queue.shift();
      this.lastRequestTime = Date.now();
      
      try {
        const result = await requestFn();
        resolve(result);
      } catch (error) {
        reject(error);
      }
    }
    
    this.processing = false;
  }

  // Add request to queue
  async queueRequest(requestFn) {
    return new Promise((resolve, reject) => {
      this.queue.push({ resolve, reject, requestFn });
      this.processQueue();
    });
  }

  // Execute request with deduplication and caching
  async execute(config, axiosInstance, options = {}) {
    const {
      cache = false,
      cacheTTL = 5000,
      skipDeduplication = false,
      skipQueue = false
    } = options;

    const key = this.getRequestKey(config);

    // Check cache first
    if (cache) {
      const cached = this.getCached(key, cacheTTL);
      if (cached !== null) {
        return cached;
      }
    }

    // Check for pending duplicate request
    if (!skipDeduplication && this.pendingRequests.has(key)) {
      try {
        const result = await this.pendingRequests.get(key);
        if (cache) this.setCache(key, result, cacheTTL);
        return result;
      } catch (error) {
        // If the pending request failed, we'll make a new one
        this.pendingRequests.delete(key);
      }
    }

    // Create request function
    const requestFn = async () => {
      try {
        const response = await axiosInstance(config);
        if (cache) this.setCache(key, response, cacheTTL);
        return response;
      } finally {
        this.pendingRequests.delete(key);
      }
    };

    // Add to pending requests
    if (!skipDeduplication) {
      const promise = skipQueue 
        ? requestFn() 
        : this.queueRequest(requestFn);
      this.pendingRequests.set(key, promise);
      return promise;
    }

    // Execute immediately if skipping queue
    return skipQueue ? requestFn() : this.queueRequest(requestFn);
  }
}

// Singleton instance
export const requestQueue = new RequestQueue();

// Helper to create a request with retry logic
export async function requestWithRetry(
  config,
  axiosInstance,
  options = {}
) {
  const {
    maxRetries = 3,
    retryDelay = 1000,
    retryOn = [429, 500, 502, 503, 504],
    exponentialBackoff = true,
    ...queueOptions
  } = options;

  let lastError;
  
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const result = await requestQueue.execute(
        config,
        axiosInstance,
        queueOptions
      );
      
      // Clear any retry-related metadata
      if (attempt > 0) {
      }
      
      return result;
    } catch (error) {
      lastError = error;
      const status = error?.response?.status;
      
      // Check if we should retry
      if (attempt < maxRetries && retryOn.includes(status)) {
        const delay = exponentialBackoff 
          ? retryDelay * Math.pow(2, attempt)
          : retryDelay;
        
        console.warn(
          `[RequestQueue] Request failed (${status}), retrying in ${delay}ms (attempt ${attempt + 1}/${maxRetries}):`,
          config.url
        );
        
        await new Promise(resolve => setTimeout(resolve, delay));
        continue;
      }
      
      // Don't retry for non-retryable errors
      if (!retryOn.includes(status)) {
        throw error;
      }
    }
  }
  
  // All retries exhausted
  console.error(
    `[RequestQueue] Request failed after ${maxRetries} retries:`,
    config.url,
    lastError
  );
  throw lastError;
}

// Clear cache helper
export function clearRequestCache(pattern) {
  requestQueue.clearCache(pattern);
}
