import axios from 'axios';

// Get API base URL - always use the backend
const getApiBaseUrl = () => {
  if (import.meta.env.VITE_API_BASE_URL) {
    return import.meta.env.VITE_API_BASE_URL;
  }
  
  // Development fallback
  if (import.meta.env.MODE === 'development') {
    return 'http://localhost:5001';
  }
  
  // Production falls back to same origin
  return window.location.origin;
};

const API_BASE_URL = `${getApiBaseUrl()}/api`;

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
});

export const mangaService = {
  // Get random manga via MangaDex
  getRandomManga: async () => {
    try {
      const response = await api.get('/mangadex/random');
      return response.data;
    } catch (error) {
      console.error('Error fetching random manga:', error);
      throw error;
    }
  },

  // Search manga via MangaDex
  searchManga: async (query, limit = 20, offset = 0) => {
    try {
      const response = await api.get('/mangadex/search', {
        params: { query, limit, offset }
      });
      return response.data;
    } catch (error) {
      console.error('Error searching manga:', error);
      throw error;
    }
  },

  // Get manga details via MangaDex
  getMangaDetails: async (mangaId) => {
    try {
      const response = await api.get(`/mangadex/manga/${mangaId}`);
      return response.data;
    } catch (error) {
      console.error('Error fetching manga details:', error);
      throw error;
    }
  },

  // Get manga chapters via MangaDex
  getMangaChapters: async (mangaId, limit = 50, offset = 0) => {
    try {
      const response = await api.get(`/mangadex/manga/${mangaId}/chapters`, {
        params: { limit, offset }
      });
      return response.data;
    } catch (error) {
      console.error('Error fetching chapters:', error);
      throw error;
    }
  },

  // Get chapter pages/content via MangaDex
  getChapterPages: async (chapterId) => {
    try {
      const response = await api.get(`/mangadex/chapter/${chapterId}/pages`);
      return response.data;
    } catch (error) {
      console.error('Error fetching chapter pages:', error);
      throw error;
    }
  },

  // Get cover image URL
  getCoverImageUrl: (mangaId, coverFilename) => {
    if (!coverFilename) return null;
    // MangaDex direct cover URL
    if (coverFilename.includes('http')) {
      return coverFilename;
    }
    return `https://uploads.mangadex.org/covers/${mangaId}/${coverFilename}.256.jpg`;
  }
};

export default api;
