import express from 'express';
import cors from 'cors';
import axios from 'axios';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 5001;
const NODE_ENV = process.env.NODE_ENV || 'development';

// CORS configuration
app.use(cors({
  origin: true,
  methods: ['GET', 'POST'],
  credentials: true
}));

app.use(express.json());

// API Base URLs
const MANGADEX_API = 'https://api.mangadex.org';
const JIKAN_API = 'https://api.jikan.moe/v4';

// Axios instances with timeout
const mangadexClient = axios.create({
  baseURL: MANGADEX_API,
  timeout: 15000
});

const jikanClient = axios.create({
  baseURL: JIKAN_API,
  timeout: 15000
});

// ============== MANGADEX HELPER FUNCTIONS ==============

async function getMangaCoverUrl(mangaId, coverFileName) {
  if (!coverFileName) return null;
  return `https://uploads.mangadex.org/covers/${mangaId}/${coverFileName}.256.jpg`;
}

async function getMangaFromMangaDex(mangaId) {
  try {
    const response = await mangadexClient.get(`/manga/${mangaId}`, {
      params: {
        includes: ['cover_art', 'author', 'artist']
      }
    });
    
    const manga = response.data.data;
    const coverArt = manga.relationships.find(r => r.type === 'cover_art');
    const coverUrl = coverArt ? await getMangaCoverUrl(mangaId, coverArt.attributes.fileName) : null;
    
    return {
      id: manga.id,
      title: manga.attributes.title.en || Object.values(manga.attributes.title)[0] || 'Unknown',
      description: manga.attributes.description.en || '',
      status: manga.attributes.status || 'unknown',
      coverUrl,
      contentRating: manga.attributes.contentRating,
      tags: manga.attributes.tags.map(t => t.attributes.name.en).filter(Boolean)
    };
  } catch (error) {
    console.error('Error fetching manga from MangaDex:', error.message);
    throw error;
  }
}

async function searchMangaDex(query, limit = 20, offset = 0) {
  try {
    const response = await mangadexClient.get('/manga', {
      params: {
        title: query,
        limit,
        offset,
        includes: ['cover_art'],
        order: { relevance: 'desc' },
        'contentRating[]': ['safe', 'suggestive', 'erotica', 'pornographic']
      }
    });

    const mangaList = await Promise.all(
      response.data.data.map(async (manga) => {
        const coverArt = manga.relationships.find(r => r.type === 'cover_art');
        const coverUrl = coverArt ? await getMangaCoverUrl(manga.id, coverArt.attributes.fileName) : null;
        
        return {
          id: manga.id,
          title: manga.attributes.title.en || Object.values(manga.attributes.title)[0] || 'Unknown',
          description: manga.attributes.description.en || '',
          status: manga.attributes.status || 'unknown',
          coverUrl,
          tags: manga.attributes.tags.map(t => t.attributes.name.en).filter(Boolean).slice(0, 3)
        };
      })
    );

    return {
      data: mangaList,
      total: response.data.total,
      limit,
      offset
    };
  } catch (error) {
    console.error('Error searching MangaDex:', error.message);
    throw error;
  }
}

async function getChaptersFromMangaDex(mangaId, limit = 50, offset = 0) {
  try {
    // Try English first, but include other languages as fallback
    const response = await mangadexClient.get(`/manga/${mangaId}/feed`, {
      params: {
        limit,
        offset,
        'translatedLanguage[]': ['en', 'ja', 'zh', 'ko', 'es', 'fr', 'de'],
        order: { chapter: 'desc' },
        includes: ['scanlation_group'],
        contentRating: ['safe', 'suggestive', 'erotica', 'pornographic']
      }
    });

    const chapters = response.data.data.map(chapter => ({
      id: chapter.id,
      chapter: chapter.attributes.chapter || '0',
      title: chapter.attributes.title || `Chapter ${chapter.attributes.chapter || 'Special'}`,
      volume: chapter.attributes.volume,
      pages: chapter.attributes.pages || 0,
      publishAt: chapter.attributes.publishAt || new Date().toISOString(),
      language: chapter.attributes.translatedLanguage || 'unknown'
    }));

    return {
      data: chapters,
      total: response.data.total,
      offset,
      limit
    };
  } catch (error) {
    console.error('Error fetching chapters from MangaDex:', error.message);
    throw error;
  }
}

async function getChapterPages(chapterId) {
  try {
    // Get the chapter data
    const response = await mangadexClient.get(`/at-home/server/${chapterId}`);
    
    const { baseUrl, chapter } = response.data;
    
    // Use data-saver for better image quality if available
    const pageFileNames = chapter.dataSaver && chapter.dataSaver.length > 0 
      ? chapter.dataSaver 
      : chapter.data;
    
    if (!pageFileNames || pageFileNames.length === 0) {
      throw new Error('No pages found for chapter');
    }

    const pages = pageFileNames.map((filename, index) => ({
      index,
      url: `${baseUrl}/data-saver/${chapter.hash}/${filename}`,
      // Also provide high quality alternative
      urlHQ: `${baseUrl}/data/${chapter.hash}/${filename}`
    }));

    return {
      pages,
      pageCount: pages.length,
      mangaId: chapter.mangaId || null
    };
  } catch (error) {
    console.error('Error fetching chapter pages from MangaDex:', error.message);
    throw error;
  }
}

// ============== API ROUTES ==============

// Search manga (MangaDex)
app.get('/api/mangadex/search', async (req, res) => {
  try {
    const { query, limit = 20, offset = 0 } = req.query;
    if (!query || query.trim() === '') {
      return res.status(400).json({ error: 'Query required' });
    }

    const results = await searchMangaDex(query, parseInt(limit), parseInt(offset));
    res.json(results);
  } catch (error) {
    console.error('Search error:', error.message);
    res.status(500).json({ error: 'Failed to search manga', message: error.message });
  }
});

// Get random manga (MangaDex)
app.get('/api/mangadex/random', async (req, res) => {
  try {
    const response = await mangadexClient.get('/manga/random', {
      params: {
        includes: ['cover_art']
      }
    });

    const manga = response.data.data;
    const coverArt = manga.relationships.find(r => r.type === 'cover_art');
    const coverUrl = coverArt ? await getMangaCoverUrl(manga.id, coverArt.attributes.fileName) : null;

    res.json({
      id: manga.id,
      title: manga.attributes.title.en || Object.values(manga.attributes.title)[0] || 'Unknown',
      description: manga.attributes.description.en || '',
      status: manga.attributes.status || 'unknown',
      coverUrl,
      tags: manga.attributes.tags.map(t => t.attributes.name.en).filter(Boolean).slice(0, 3)
    });
  } catch (error) {
    console.error('Random manga error:', error.message);
    res.status(500).json({ error: 'Failed to fetch random manga', message: error.message });
  }
});

// Get manga details (MangaDex)
app.get('/api/mangadex/manga/:id', async (req, res) => {
  try {
    const manga = await getMangaFromMangaDex(req.params.id);
    res.json(manga);
  } catch (error) {
    console.error('Manga details error:', error.message);
    res.status(500).json({ error: 'Failed to fetch manga details', message: error.message });
  }
});

// Get chapters for a manga (MangaDex)
app.get('/api/mangadex/manga/:id/chapters', async (req, res) => {
  try {
    const { limit = 50, offset = 0 } = req.query;
    const chapters = await getChaptersFromMangaDex(req.params.id, parseInt(limit), parseInt(offset));
    res.json(chapters);
  } catch (error) {
    console.error('Chapters error:', error.message);
    res.status(500).json({ error: 'Failed to fetch chapters', message: error.message });
  }
});

// Get chapter pages content (MangaDex)
app.get('/api/mangadex/chapter/:id/pages', async (req, res) => {
  try {
    const pages = await getChapterPages(req.params.id);
    res.json(pages);
  } catch (error) {
    console.error('Chapter pages error:', error.message);
    res.status(500).json({ error: 'Failed to fetch chapter pages', message: error.message });
  }
});

// Search manga using Jikan as fallback
app.get('/api/jikan/search', async (req, res) => {
  try {
    const { query, page = 1, type = 'manga' } = req.query;
    if (!query || query.trim() === '') {
      return res.status(400).json({ error: 'Query required' });
    }

    const response = await jikanClient.get(`/manga`, {
      params: { 
        query, 
        page,
        limit: 25
      }
    });

    const mangaList = response.data.data.map(manga => ({
      id: manga.mal_id,
      title: manga.title,
      description: manga.synopsis || '',
      status: manga.status || 'Unknown',
      coverUrl: manga.images?.webp?.large_image_url || manga.images?.jpg?.large_image_url || null,
      tags: manga.genres?.map(g => g.name).slice(0, 3) || []
    }));

    res.json({
      data: mangaList,
      pagination: response.data.pagination
    });
  } catch (error) {
    console.error('Jikan search error:', error.message);
    res.status(500).json({ error: 'Failed to search manga', message: error.message });
  }
});

// Get random manga using Jikan
app.get('/api/jikan/random', async (req, res) => {
  try {
    const response = await jikanClient.get('/random/manga');
    const manga = response.data.data;

    res.json({
      id: manga.mal_id,
      title: manga.title,
      description: manga.synopsis || '',
      status: manga.status || 'Unknown',
      coverUrl: manga.images?.webp?.large_image_url || manga.images?.jpg?.large_image_url || null,
      tags: manga.genres?.map(g => g.name).slice(0, 3) || []
    });
  } catch (error) {
    console.error('Jikan random error:', error.message);
    res.status(500).json({ error: 'Failed to fetch random manga', message: error.message });
  }
});

// Get manga details from Jikan
app.get('/api/jikan/manga/:id', async (req, res) => {
  try {
    const response = await jikanClient.get(`/manga/${req.params.id}`);
    const manga = response.data.data;

    res.json({
      id: manga.mal_id,
      title: manga.title,
      description: manga.synopsis || '',
      status: manga.status || 'Unknown',
      coverUrl: manga.images?.webp?.large_image_url || manga.images?.jpg?.large_image_url || null,
      tags: manga.genres?.map(g => g.name) || []
    });
  } catch (error) {
    console.error('Jikan manga error:', error.message);
    res.status(500).json({ error: 'Failed to fetch manga', message: error.message });
  }
});

// Health check
app.get('/health', (req, res) => {
  res.json({ 
    status: 'Server is running', 
    mode: NODE_ENV,
    apis: ['MangaDex', 'Jikan']
  });
});

// API documentation
app.get('/api', (req, res) => {
  res.json({ 
    message: 'Manga Reader API',
    version: '1.0.0',
    endpoints: {
      mangadex: {
        search: 'GET /api/mangadex/search?query=...&limit=20&offset=0',
        random: 'GET /api/mangadex/random',
        manga: 'GET /api/mangadex/manga/:id',
        chapters: 'GET /api/mangadex/manga/:id/chapters?limit=50&offset=0',
        chapterPages: 'GET /api/mangadex/chapter/:id/pages'
      },
      jikan: {
        search: 'GET /api/jikan/search?query=...&page=1',
        random: 'GET /api/jikan/random',
        manga: 'GET /api/jikan/manga/:id'
      }
    }
  });
});

// Serve frontend static files
const distPath = path.join(__dirname, '../frontend/dist');
app.use(express.static(distPath));

// SPA fallback
app.get('*', (req, res) => {
  if (!req.path.startsWith('/api')) {
    res.sendFile(path.join(distPath, 'index.html'));
  } else {
    res.status(404).json({ error: 'Endpoint not found' });
  }
});

// Error handler
app.use((err, req, res, next) => {
  console.error('Error:', err);
  res.status(500).json({ error: 'Internal server error', message: err.message });
});

app.listen(PORT, () => {
  console.log(`🚀 Backend server running on http://localhost:${PORT}`);
  console.log(`📚 API Docs: http://localhost:${PORT}/api`);
  console.log(`💚 Health Check: http://localhost:${PORT}/health`);
  console.log(`Environment: ${NODE_ENV}`);
});
