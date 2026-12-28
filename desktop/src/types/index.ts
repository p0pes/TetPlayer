export interface AuthSession {
  is_authenticated: boolean;
  user_name?: string | null;
  email?: string | null;
  avatar_url?: string | null;
  browser?: string;
  profile?: string;
}

export interface Track {
  id: string;
  title: string;
  artist: string;
  artist_id?: string;
  album?: string;
  album_id?: string;
  duration?: string;
  duration_seconds?: number;
  artwork_url?: string;
  set_video_id?: string;
}

export interface ArtistDetail {
  id: string;
  name: string;
  description?: string;
  subscribers?: string;
  monthly_listeners?: string;
  artwork_url?: string;
  tracks: Track[];
  albums: Album[];
}

export type AlbumType = "album" | "single" | "ep";

export interface Album {
  id: string;
  title: string;
  artist: string;
  artist_id?: string;
  year?: string;
  artwork_url?: string;
  track_count?: number;
  duration_text?: string;
  album_type?: AlbumType;
}

export interface AlbumDetail extends Album {
  description?: string;
  release_date?: string;
  copyright?: string;
  tracks: Track[];
  related_albums?: Album[];
}

export interface Playlist {
  id: string;
  title: string;
  subtitle?: string;
  description?: string;
  artwork_url?: string;
  track_count?: string;
}

export interface LyricsData {
  synced?: string | null;
  plain?: string | null;
  source: string;
}

export interface LyricLine {
  time: number;
  text: string;
}

export interface TrackStat {
  track_id: string;
  title: string;
  artist: string;
  album?: string;
  artwork_url?: string;
  play_count: number;
  last_played: number;
}

export interface ArtistStat {
  artist: string;
  play_count: number;
  track_count: number;
}

export interface ListeningPeriodStat {
  id: "dawn" | "morning" | "afternoon" | "night" | string;
  label: string;
  range_label: string;
  play_count: number;
  share_percent: number;
  peak_hour: number;
}

export interface ListeningMilestone {
  id: string;
  kind: "fan" | "repeat" | "streak" | "explorer" | "marathon" | string;
  title: string;
  subtitle: string;
  badge: string;
}

export interface PlaybackStats {
  total_plays: number;
  total_time_seconds: number;
  unique_tracks: number;
  unique_artists: number;
  top_tracks: TrackStat[];
  top_artists: ArtistStat[];
  recent_tracks: TrackStat[];
  favorite_period?: ListeningPeriodStat | null;
  active_days?: number;
  current_streak_days?: number;
  longest_streak_days?: number;
  period_discovery?: TrackStat | null;
  milestones?: ListeningMilestone[];
}

export type RepeatMode = "off" | "all" | "one";
export type SleepTimerMode = "off" | "minutes" | "end_of_track";
export type NowPlayingTab = "queue" | "lyrics";
export type NowPlayingMediaMode = "music" | "video" | "vinyl";
export type ActiveTab = "library" | "search" | "stats";

export interface PlaybackSyncEvent {
  type: "seek" | "play" | "pause";
  time: number;
  isPlaying: boolean;
}

export interface CounterpartSegment {
  audio_start_ms: number;
  video_start_ms: number;
  duration_ms: number;
}

export interface VideoCounterpartInfo {
  source_video_id: string;
  audio_video_id: string;
  music_video_id: string;
  has_distinct_counterpart: boolean;
  source_type: string;
  resolution_source: string;
  audio_duration_seconds?: number | null;
  video_duration_seconds?: number | null;
  segments?: CounterpartSegment[];
}

export interface YouTubePlayerEvent {
  data: number;
  target?: YouTubePlayerInstance;
}

export interface YouTubePlayerInstance {
  playVideo: () => void;
  pauseVideo: () => void;
  stopVideo: () => void;
  loadVideoById: (videoId: string, startSeconds?: number) => void;
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void;
  setVolume: (volume: number) => void;
  mute: () => void;
  unMute: () => void;
  setPlaybackRate: (rate: number) => void;
  getPlayerState: () => number;
  getCurrentTime: () => number;
  getDuration: () => number;
  destroy?: () => void;
}

export interface YouTubeNamespace {
  Player: new (
    elementId: string,
    options: {
      height: string;
      width: string;
      videoId: string;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: () => void;
        onStateChange?: (event: YouTubePlayerEvent) => void;
        onError?: (event: YouTubePlayerEvent) => void;
      };
    }
  ) => YouTubePlayerInstance;
}

declare global {
  interface Window {
    onYouTubeIframeAPIReady?: () => void;
    YT?: YouTubeNamespace;
  }
}
