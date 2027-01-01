import React, { useState, useEffect, useCallback } from 'react';
import { X, RefreshCw, Plus, ArrowUpToLine, GripVertical, Trash2, ChevronRight, MonitorCog, Volume2, VolumeX } from 'lucide-react';
import { DragDropContext, Droppable, Draggable } from '@hello-pangea/dnd';
import { LAYOUTS } from '../layouts';
import { tmdbApi } from '../utils/tmdbApi';
import { episodeTitle, parseTVStreamUrl, tvStreamUrl } from '../utils/watchLink';
import useModalBehavior from '../useModalBehavior';

const CLEAR_ALL_CONFIRM_MS = 3000;

// Simple reorder function
const reorder = (list, startIndex, endIndex) => {
  const result = Array.from(list);
  const [removed] = result.splice(startIndex, 1);
  result.splice(endIndex, 0, removed);
  return result;
};

const EditStreamsModal = ({ 
  isOpen, 
  onClose, 
  videoUrls,
  onDeleteStream,
  onClearAllStreams,
  onRefreshStream,
  onReorderStreams,
  onChangeEpisode,
  onMakeMain,
  onOpenStreamBrowser,
  formatApiUrl,
  sourceIndices,
  onCycleSource,
  currentLayout,
  allowedLayouts,
  onLayoutChange,
  streamAudio
}) => {
  const [refreshingStreams, setRefreshingStreams] = useState(new Set());
  const [nextEpisodeLoading, setNextEpisodeLoading] = useState(new Set());
  const [isLayoutMenuVisible, setLayoutMenuVisible] = useState(false);
  const [isConfirmingClearAll, setIsConfirmingClearAll] = useState(false);
  
  // State for persistent stream titles
  const [streamTitles, setStreamTitles] = useState(() => {
    const saved = localStorage.getItem('streamTitles');
    return saved ? JSON.parse(saved) : {};
  });
  
  // Save stream titles to localStorage whenever they change
  useEffect(() => {
    localStorage.setItem('streamTitles', JSON.stringify(streamTitles));
  }, [streamTitles]);
  
  // Effect to clean up streamTitles if URLs are removed from videoUrls
  useEffect(() => {
    const currentBaseUrls = new Set(
      videoUrls.map(url => {
        let baseUrl = url.split('?refresh_id=')[0];
        baseUrl = baseUrl.split('&refresh_id=')[0];
        return baseUrl;
      })
    );

    const titleKeys = Object.keys(streamTitles);
    let changed = false;
    const cleanedTitles = { ...streamTitles };

    titleKeys.forEach(key => {
      if (!currentBaseUrls.has(key)) {
        delete cleanedTitles[key];
        changed = true;
      }
    });

    if (changed) {
      setStreamTitles(cleanedTitles);
    }
  }, [videoUrls, streamTitles]);

  // Looks the next episode up on TMDB, so the last one of a season leads to the next season
  const handleNextEpisode = async (url, index) => {
    const { tmdbId, season, episode, baseUrl } = parseTVStreamUrl(url);
    const currentTitle = getStreamTitle(url, index);

    setNextEpisodeLoading(prev => new Set([...prev, index]));
    const next = await tmdbApi.getNextEpisode(tmdbId, season, episode);
    setNextEpisodeLoading(prev => {
      const updated = new Set(prev);
      updated.delete(index);
      return updated;
    });

    if (!next.found) {
      onChangeEpisode(url, null, currentTitle);
      return;
    }

    const nextUrl = tvStreamUrl(tmdbId, next.season, next.episode, baseUrl);
    const nextTitle = episodeTitle(currentTitle, next.season, next.episode);
    setStreamTitles(prev => ({ ...prev, [nextUrl]: nextTitle }));
    onChangeEpisode(url, nextUrl, nextTitle);
  };

  // Clearing can't be undone, so the first click asks for a second one
  const handleClearAll = () => {
    if (!isConfirmingClearAll) {
      setIsConfirmingClearAll(true);
      return;
    }

    setIsConfirmingClearAll(false);
    onClearAllStreams();
    onClose();
  };

  // Drop the confirmation if the second click doesn't come
  useEffect(() => {
    if (!isConfirmingClearAll) return;

    const timer = setTimeout(() => setIsConfirmingClearAll(false), CLEAR_ALL_CONFIRM_MS);
    return () => clearTimeout(timer);
  }, [isConfirmingClearAll]);

  const handleRefreshStream = async (url, index) => {
    setRefreshingStreams(prev => new Set([...prev, index]));
    
    try {
      // If stream has multiple sources, cycle to next source
      if (sourceIndices[url]?.match?.sources?.length > 1) {
        await onCycleSource(url, index);
      } else {
        // Otherwise just refresh the stream
        await onRefreshStream(url, index);
      }
    } catch (error) {
      console.error('Error refreshing stream:', error);
    } finally {
      setTimeout(() => {
        setRefreshingStreams(prev => {
          const next = new Set(prev);
          next.delete(index);
          return next;
        });
      }, 1000);
    }
  };

  const getBaseUrlForKey = (url) => {
    if (!url) return '';
    let baseUrl = url.split('?refresh_id=')[0];
    baseUrl = baseUrl.split('&refresh_id=')[0];
    return baseUrl;
  };

  const getStreamTitle = useCallback((url, index) => {
    const baseKeyUrl = getBaseUrlForKey(url);
    const tvInfo = parseTVStreamUrl(url);

    // Sports streams always use the match title, over any title saved from the URL
    if (sourceIndices[url]?.match?.sources?.length > 0) {
      return sourceIndices[url].match.title;
    }

    // 1. Check for a stored custom/series title for the base URL
    if (streamTitles[baseKeyUrl]) {
      const storedTitle = streamTitles[baseKeyUrl];
      
      // If it's a TV show and we have a non-generic title, append current episode
      if (tvInfo && !/^S\d+E\d+$/.test(storedTitle) && !storedTitle.includes(' - S') && !/S\d+E\d+/.test(storedTitle)) {
        return `${storedTitle} - S${tvInfo.season}E${tvInfo.episode.toString().padStart(2, '0')}`;
      }
      
      // Return stored title as-is for movies or generic titles
      return storedTitle;
    }
    
    // 2. No stored title, generate one
    const urlData = sourceIndices[url];
    if (urlData?.match?.title) {
      const title = urlData.match.title;
      setTimeout(() => setStreamTitles(prev => ({ ...prev, [baseKeyUrl]: title })), 0);
      return title;
    }
    
    if (tvInfo) {
      // For TV shows without a stored title, just show episode info
      return `S${tvInfo.season}E${tvInfo.episode.toString().padStart(2, '0')}`;
    }
    
    // Fallback for other content types
    const formatted = formatApiUrl(url);
    if (formatted !== url) {
      setTimeout(() => setStreamTitles(prev => ({ ...prev, [baseKeyUrl]: formatted })), 0);
      return formatted;
    }
    
    // Generic on-demand content based on URL patterns
    if (url.includes('vidsrc.sh') || url.includes('2embed.cc')) {
      let title = 'On-Demand Content';
      const movieMatch = url.match(/\/movie\/(\d+)/);
      const tvMatch = url.match(/\/tv\/(\d+)/);
      
      if (movieMatch) {
        title = `Movie ${movieMatch[1]}`;
      } else if (tvMatch) {
        title = `TV Show ${tvMatch[1]}`;
      }
      setTimeout(() => setStreamTitles(prev => ({ ...prev, [baseKeyUrl]: title })), 0);
      return title;
    }
    
    // Generic fallback
    const defaultTitle = `Stream ${index + 1}`;
    setTimeout(() => setStreamTitles(prev => ({ ...prev, [baseKeyUrl]: defaultTitle })), 0);
    return defaultTitle;
  }, [streamTitles, sourceIndices, formatApiUrl]);
  
  // Initialize titles for existing streams on first load
  useEffect(() => {
    if (videoUrls.length > 0 && isOpen) {
      videoUrls.forEach((url, index) => {
        if (!streamTitles[url]) {
          getStreamTitle(url, index); // This will auto-save the title
        }
      });
    }
  }, [isOpen, videoUrls, streamTitles, getStreamTitle]); // Run when modal opens or streams change

  const getSourceInfo = (url) => {
    const urlData = sourceIndices[url];
    if (urlData?.match?.sources?.length > 1) {
      return `Source ${urlData.sourceIndex + 1}/${urlData.match.sources.length}`;
    }
    return null;
  };

  // Simple drag end handler
  const onDragEnd = (result) => {
    // dropped outside the list
    if (!result.destination) {
      return;
    }

    const items = reorder(
      videoUrls,
      result.source.index,
      result.destination.index
    );

    onReorderStreams(items);
  };

  const getLayoutPreview = (layoutId, streamCount) => {
    const getPreviewBoxes = () => {
      switch(layoutId) {
        case 'single':
          return [{ width: '100%', height: '100%', number: streamCount >= 1 ? 1 : null }];
        case 'dual':
          return [
            { width: '49%', height: '100%', left: '0%', number: streamCount >= 1 ? 1 : null },
            { width: '49%', height: '100%', left: '51%', number: streamCount >= 2 ? 2 : null }
          ];
        case 'pip':
          return [
            { width: '100%', height: '100%', number: streamCount >= 1 ? 1 : null },
            { width: '38%', height: '38%', left: '58%', top: '58%', number: streamCount >= 2 ? 2 : null, background: '#111' }
          ];
        case 'triple':
          return [
            { width: '63%', height: '100%', left: '0%', number: streamCount >= 1 ? 1 : null },
            { width: '35%', height: '49%', left: '65%', top: '0%', number: streamCount >= 2 ? 2 : null },
            { width: '35%', height: '49%', left: '65%', top: '51%', number: streamCount >= 3 ? 3 : null }
          ];
        case 'quad':
          return [
            { width: '49%', height: '49%', left: '0%', top: '0%', number: streamCount >= 1 ? 1 : null },
            { width: '49%', height: '49%', left: '51%', top: '0%', number: streamCount >= 2 ? 2 : null },
            { width: '49%', height: '49%', left: '0%', top: '51%', number: streamCount >= 3 ? 3 : null },
            { width: '49%', height: '49%', left: '51%', top: '51%', number: streamCount >= 4 ? 4 : null }
          ];
        case 'two-plus-four':
          return [
            { width: '63%', height: '49%', left: '0%', top: '0%', number: streamCount >= 1 ? 1 : null },
            { width: '63%', height: '49%', left: '0%', top: '51%', number: streamCount >= 2 ? 2 : null },
            { width: '35%', height: '24%', left: '65%', top: '0%', number: streamCount >= 3 ? 3 : null },
            { width: '35%', height: '24%', left: '65%', top: '25.5%', number: streamCount >= 4 ? 4 : null },
            { width: '35%', height: '24%', left: '65%', top: '51%', number: streamCount >= 5 ? 5 : null },
            { width: '35%', height: '24%', left: '65%', top: '76.5%', number: streamCount >= 6 ? 6 : null }
          ];
        case 'grid-3x3':
          return Array.from({ length: 9 }, (_, i) => ({
            width: '32%',
            height: '32%',
            left: `${(i % 3) * 34}%`,
            top: `${Math.floor(i / 3) * 34}%`,
            number: streamCount > i ? i + 1 : null
          }));
        case 'grid-5x2':
          return Array.from({ length: 10 }, (_, i) => ({
            width: '19%',
            height: '49%',
            left: `${(i % 5) * 20.25}%`,
            top: `${Math.floor(i / 5) * 51}%`,
            number: streamCount > i ? i + 1 : null
          }));
        case 'grid-infinite':
          const gridBoxes = Array.from({ length: Math.min(streamCount, 8) }, (_, i) => ({
            width: '32%',
            height: '32%',
            left: `${(i % 3) * 34}%`,
            top: `${Math.floor(i / 3) * 34}%`,
            number: i + 1
          }));
          if (streamCount > 8) {
            gridBoxes.push({ width: '8%', height: '8%', left: '92%', top: '92%', number: '...' });
          }
          return gridBoxes;
        default:
          return [{ width: '100%', height: '100%', number: streamCount >= 1 ? 1 : null }];
      }
    };

    return (
      <div className="layout-preview-mini">
        {getPreviewBoxes().map((box, index) => (
          <div
            key={index}
            className={`layout-preview-box-mini ${box.number ? 'active' : 'inactive'}`}
            style={{
              width: box.width,
              height: box.height,
              left: box.left || '0%',
              top: box.top || '0%',
              background: box.background
            }}
          >
            {box.number && (
              <span className="layout-preview-number">
                {box.number}
              </span>
            )}
          </div>
        ))}
      </div>
    );
  };

  const getLayoutDescription = (layoutId) => {
    switch(layoutId) {
      case 'single': return 'Single stream focus';
      case 'dual': return 'Side by side viewing';
      case 'pip': return 'Full screen + floating windows';
      case 'triple': return 'Main + two smaller';
      case 'quad': return 'Equal four-way split';
      case 'two-plus-four': return 'Two large + four small';
      case 'grid-3x3': return '3×3 grid layout';
      case 'grid-5x2': return '5×2 grid layout';
      case 'grid-infinite': return 'Unlimited streams';
      default: return '';
    }
  };

  const dialogRef = useModalBehavior(isOpen, onClose);

  if (!isOpen) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal modal--md" ref={dialogRef} role="dialog" aria-modal="true" aria-label="Manage Streams" tabIndex={-1} onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="modal__header modal__header--accent">
          <div className="header-left">
            <div>
              <h2 className="modal__title">Manage Streams</h2>
              <p className="modal__subtitle">Add, remove, or reorder streams ({videoUrls.length} active)</p>
            </div>
          </div>
          <button className="btn btn--close" onClick={onClose} aria-label="Close">
            <X size={24} />
          </button>
        </div>

        {/* Stream List */}
        <div className="modal__content">
          {videoUrls.length === 0 ? (
            <div className="modal__empty">
              <div className="empty-icon"><MonitorCog size={24} /></div>
              <h3>No streams active</h3>
              <p>Add some streams to get started</p>
            </div>
          ) : (
            <DragDropContext onDragEnd={onDragEnd}>
              <Droppable droppableId="droppable">
                {(provided, snapshot) => (
                  <div
                    {...provided.droppableProps}
                    ref={provided.innerRef}
                    className="streams-list"
                    style={{
                      background: snapshot.isDraggingOver ? 'rgba(37, 129, 95, 0.05)' : 'transparent'
                    }}
                  >
                    {videoUrls.map((url, index) => {
                      const isRefreshing = refreshingStreams.has(index);
                      const isNextEpisodeLoading = nextEpisodeLoading.has(index);
                      const sourceInfo = getSourceInfo(url);

                      return (
                        <Draggable key={`stream-${index}`} draggableId={`stream-${index}`} index={index}>
                          {(provided, snapshot) => (
                            <div
                              ref={provided.innerRef}
                              {...provided.draggableProps}
                              className={`stream-item-new ${snapshot.isDragging ? 'dragging' : ''}`}
                              style={{
                                ...provided.draggableProps.style,
                                opacity: snapshot.isDragging ? '0.5' : '1',
                              }}
                            >
                              <div className="stream-content">
                                {/* Drag Handle */}
                                <div {...provided.dragHandleProps} className="drag-handle-new">
                                  <GripVertical size={16} />
                                </div>
                                {/* Stream Info */}
                                <div className="stream-info-new">
                                  <span className="stream-item-number-inline">{index + 1}</span>
                                  <div className="stream-title-new">
                                    <span title={getStreamTitle(url, index)}>{getStreamTitle(url, index)}</span>
                                  </div>
                                  {sourceInfo && (
                                    <div className="stream-source-new">
                                      {sourceInfo}
                                    </div>
                                  )}
                                </div>
                                {/* Volume - needs the companion extension */}
                                {streamAudio.hasExtension && (
                                  <div className="stream-volume">
                                    <button
                                      className="action-btn-new"
                                      onClick={() => streamAudio.toggleMute(url)}
                                      title={streamAudio.isMuted(url) ? 'Unmute stream' : 'Mute stream'}
                                      aria-pressed={streamAudio.isMuted(url)}
                                    >
                                      {streamAudio.isMuted(url) ? <VolumeX size={16} /> : <Volume2 size={16} />}
                                    </button>
                                    <input
                                      type="range"
                                      min="0"
                                      max="1"
                                      step="0.01"
                                      value={streamAudio.isMuted(url) ? 0 : streamAudio.getVolume(url)}
                                      onChange={(event) => streamAudio.setVolume(url, Number(event.target.value))}
                                      aria-label="Stream volume"
                                      title="Stream volume"
                                    />
                                  </div>
                                )}
                                {/* Actions */}
                                <div className="stream-actions-new">
                                  {index > 0 && (
                                    <button
                                      className="action-btn-new manage-make-main"
                                      onClick={() => onMakeMain(url)}
                                      title="Make main stream"
                                      aria-label="Make main stream"
                                    >
                                      <ArrowUpToLine size={16} />
                                    </button>
                                  )}
                                  <button
                                    className={`action-btn-new refresh-btn ${isRefreshing ? 'refreshing' : ''}`}
                                    onClick={() => handleRefreshStream(url, index)}
                                    disabled={isRefreshing}
                                    title={sourceInfo ? 'Cycle Source' : 'Refresh Stream'}
                                  >
                                    <RefreshCw size={16} />
                                  </button>
                                  {/* Next Episode button for TV shows */}
                                  {parseTVStreamUrl(url) && (
                                    <button
                                      className={`action-btn-new next-episode-btn ${isNextEpisodeLoading ? 'loading' : ''}`}
                                      onClick={() => handleNextEpisode(url, index)}
                                      disabled={isNextEpisodeLoading}
                                      title={isNextEpisodeLoading ? 'Loading next episode...' : 'Next Episode'}
                                    >
                                      <ChevronRight size={16} />
                                    </button>
                                  )}
                                  <button
                                    className="action-btn-new delete-btn"
                                    onClick={() => onDeleteStream(url)}
                                    title="Remove Stream"
                                  >
                                    <X size={16} />
                                  </button>
                                </div>
                              </div>
                            </div>
                          )}
                        </Draggable>
                      );
                    })}
                    {provided.placeholder}
                  </div>
                )}
              </Droppable>
            </DragDropContext>
          )}
        </div>

        {/* Footer */}
        <div className="modal__footer">
          <div className="modal__actions flex gap-md">
            <button 
              className="btn btn--primary"
              onClick={() => {
                onClose();
                onOpenStreamBrowser();
              }}
            >
              <Plus size={20} />
              <span>Add Stream</span>
            </button>
            
            <div className="current-layout-container">
              <button 
                className="current-layout-preview clickable"
                onClick={() => setLayoutMenuVisible(!isLayoutMenuVisible)}
                title="Click to change layout"
              >
                {getLayoutPreview(currentLayout, videoUrls.length)}
              </button>
              
              {isLayoutMenuVisible && (
                <div className="layout-dropdown">
                  <div className="layout-dropdown-header">
                    <h4>Choose Layout</h4>
                    <p>Select how to arrange your streams</p>
                  </div>
                  
                  <div className="layout-dropdown-options">
                    {allowedLayouts.map((id) => (
                      <button
                        key={id}
                        className={`layout-dropdown-option ${currentLayout === id ? 'selected' : ''}`}
                        onClick={() => {
                          onLayoutChange(id);
                          setLayoutMenuVisible(false);
                        }}
                      >
                        <div className="layout-option-preview">
                          {getLayoutPreview(id, false)}
                        </div>
                        <div className="layout-option-info">
                          <div className="layout-option-name">{LAYOUTS[id].name}</div>
                          <div className="layout-option-desc">{getLayoutDescription(id)}</div>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
              
              {/* Backdrop to close dropdown */}
              {isLayoutMenuVisible && (
                <div 
                  className="layout-dropdown-backdrop"
                  onClick={() => setLayoutMenuVisible(false)}
                />
              )}
            </div>
          </div>
          
          <div className="modal__actions">
            {videoUrls.length > 0 && (
              <button
                className={`btn btn--danger manage-clear-all ${isConfirmingClearAll ? 'confirming' : ''}`}
                onClick={handleClearAll}
              >
                <Trash2 size={16} />
                <span>{isConfirmingClearAll ? 'Confirm?' : 'Clear All'}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default EditStreamsModal;
