import React, { useEffect, useState } from 'react';
import { mangaService } from '../services/mangaService';
import './MangaCard.css';

export default function MangaCard({ onMangaSelect, onSearch, showToast }) {
  const [selectedCategory, setSelectedCategory] = useState('Romance');
  const [mangaList, setMangaList] = useState([]);
  const [featuredManga, setFeaturedManga] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);

  const categories = ['Romance', 'Action', 'Fantasy', 'Drama', 'Comedy', 'Shounen'];

  useEffect(() => {
    loadMangaByCategory(selectedCategory);
  }, [selectedCategory]);

  const loadMangaByCategory = async (category) => {
    try {
      setLoading(true);
      setError(null);
      const data = await mangaService.searchManga(category, 12);
      const mangas = data.data || [];
      
      // Use Amongst Us as featured if available, otherwise use first result
      const featured = mangas.find(m => m.title.includes('Amongst')) || mangas[0] || {
        id: '1',
        title: 'Amongst Us',
        author: 'Shilin Huang',
        description: 'A thrilling story about friendship, mystery, and survival.',
        status: 'ongoing',
        genre: ['Romance', 'Drama'],
        coverUrl: null
      };
      
      setFeaturedManga(featured);
      setMangaList(mangas);
      
      if (showToast && mangas.length > 0) {
        showToast(`Loaded ${category} manga`, 'success');
      }
    } catch (err) {
      const errorMessage = 'Failed to load manga. Please try again.';
      setError(errorMessage);
      if (showToast) {
        showToast(errorMessage, 'error');
      }
      console.error(err);
      // Use demo data on error
      setFeaturedManga({
        id: '1',
        title: 'Amongst Us',
        author: 'Shilin Huang',
        description: 'A thrilling story about friendship, mystery, and survival as a group of friends face unexpected challenges in their everyday lives.',
        status: 'ongoing',
        genre: ['Romance', 'Drama'],
        coverUrl: null
      });
    } finally {
      setLoading(false);
    }
  };

  const handleSearch = async (e) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      setSearching(true);
      onSearch();
    }
  };

  const handleCategoryClick = (category) => {
    setSelectedCategory(category);
  };

  const handleCardClick = () => {
    if (featuredManga && featuredManga.id) {
      onMangaSelect(featuredManga);
    }
  };

  if (loading && !featuredManga) {
    return (
      <div className="manga-card-section">
        <div className="loading-state">
          <div className="spinner"></div>
          <p className="loading-message">Loading manga...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="manga-card-section">
      <div className="search-container">
        <form className="search-form" onSubmit={handleSearch}>
          <input
            type="text"
            placeholder="Search manga or webtoon..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="search-input"
            disabled={searching}
          />
          <button type="submit" className="search-button" disabled={searching}>
            {searching ? 'Searching...' : 'Search'}
          </button>
        </form>
      </div>

      <div className="categories-container">
        <div className="categories-scroll">
          {categories.map((category) => (
            <button
              key={category}
              className={`category-button ${selectedCategory === category ? 'active' : ''}`}
              onClick={() => handleCategoryClick(category)}
            >
              {category}
            </button>
          ))}
        </div>
      </div>

      <div className="featured-section">
        {error && !featuredManga && (
          <div className="error-state">
            <p className="error-message">{error}</p>
            <button onClick={() => loadMangaByCategory(selectedCategory)} className="retry-button">
              Try Again
            </button>
          </div>
        )}

        {featuredManga && (
          <div className="featured-card" onClick={handleCardClick}>
            <div className="featured-image">
              {featuredManga.coverUrl && (
                <img
                  src={mangaService.getCoverImageUrl(featuredManga.id, featuredManga.coverUrl)}
                  alt={featuredManga.title}
                  onError={(e) => {
                    e.target.src = 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 250 350"%3E%3Crect fill="%23e8e8e8" width="250" height="350"/%3E%3C/svg%3E';
                  }}
                />
              )}
            </div>
            <div className="featured-content">
              <div className="featured-header">
                <h2 className="featured-title">{featuredManga.title}</h2>
                <p className="featured-author">{featuredManga.author || 'Unknown Author'}</p>
              </div>
              {featuredManga.genre && featuredManga.genre.length > 0 && (
                <div className="featured-genres">
                  {featuredManga.genre.slice(0, 3).map((g) => (
                    <span key={g} className="genre-tag">{g}</span>
                  ))}
                </div>
              )}
              <p className="featured-description">
                {featuredManga.description || 'No description available'}
              </p>
              <div className="featured-actions">
                <button className="start-reading-btn">
                  Start Reading →
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
