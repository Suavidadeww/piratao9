import type { Title, Episode } from './title'
type Row = { id: string; created_at: string; updated_at: string }
type Reference = { movie_id: string | null; series_id: string | null; episode_id: string | null }
type Release = { status: NonNullable<Title['status']>; publish_at: string | null }
type Content = Row &
  Release &
  Omit<
    Title,
    | 'kind'
    | 'published'
    | 'genres'
    | 'episodes'
    | 'trailer'
    | 'trailer_date'
    | 'video'
    | 'cast_names'
    | 'directors'
    | 'rankings'
    | 'playable_ids'
    | 'main_source'
    | 'original_title'
    | 'release_status'
    | 'platforms'
  >
type Media = Row & Release & Reference & { position: number }
export type Creative = {
  receipt: string
  sponsor: string
  format: 'banner' | 'responsive' | 'card' | 'sponsored' | 'button' | 'linked'
  image: string | null
  mobile_image: string | null
  url: string | null
  headline: string | null
  copy_text: string | null
  expires_at: string | null
}
export type Records = {
  inquiries: Row & {
    category: 'contato' | 'privacidade' | 'direitos'
    email: string
    message: string
    resolved: boolean
  }
  profiles: Row & { display_name: string | null; active: boolean }
  movies: Content
  series: Content
  seasons: Row &
    Release & { tmdb_id: number | null; series_id: string; number: number; title: string | null }
  episodes: Row &
    Release & {
      tmdb_id: number | null
      still: string | null
      runtime: number | null
      air_date: string | null
      directors: string[] | null
      season_id: string
      number: number
      title: string
      synopsis: string | null
    }
  genres: Row & { name: string }
  content_genres: Row & Reference & { genre_id: string; position: number }
  trailers: Media & { uploaded_on: string | null; youtube_id: string; label: string | null }
  players: Media & {
    provider: 'mp4' | 'torrent' | 'hls' | 'youtube' | 'vimeo' | 'iframe' | 'external'
    language: string
    quality: string
    sort_order: number
    available: boolean
    authorized: boolean
    rights: string | null
    availability: string | null
    subtitles: string | null
    url: string
    label: string | null
  }
  custom_buttons: Media & {
    page_path: string | null
    icon: string
    color: string
    behavior: 'new' | 'same' | 'copy'
    label: string
    url: string
  }
  banners: Media & {
    image: string
    mobile_image: string | null
    description: string | null
    title: string | null
    cta: string | null
    destination: string | null
    expires_at: string | null
  }
  advertisers: Row & { label: string; contact: string | null }
  advertisements: Row &
    Release & {
      advertiser_id: string | null
      format: Creative['format']
      reviewed: boolean
      mobile_image: string | null
      headline: string | null
      copy_text: string | null
      priority: number
      impression_limit: number | null
      click_limit: number | null
      label: string
      slot: string
      image: string | null
      url: string | null
      expires_at: string | null
    }
  site_settings: Row &
    Release & {
      key:
        | 'logo'
        | 'site_name'
        | 'description'
        | 'support_url'
        | 'favicon'
        | 'instagram'
        | 'facebook'
        | 'contact'
        | 'seo_title'
        | 'accent'
        | 'action'
      value: string
    }
  content_reports: Row &
    Reference & { player_id: string | null; category: string; message: string; resolved: boolean }
  analytics_events: Row &
    Reference & {
      ad_id: string | null
      event: 'click' | 'impression' | 'view' | 'play' | 'complete' | 'favorite'
    }
  import_logs: Row & {
    actor_id: string | null
    source: string
    result: 'running' | 'success' | 'error'
    detail: string | null
    total: number
  }
  admin_audit_logs: Row & {
    actor_id: string | null
    resource: string
    action: 'INSERT' | 'UPDATE' | 'DELETE'
    record_id: string
  }
}
type Table<R, I = Partial<R>> = { Row: R; Insert: I; Update: Partial<I>; Relationships: [] }
export type Database = {
  public: {
    Tables: {
      [K in keyof Records]: Table<
        Records[K],
        K extends 'profiles' | 'admin_audit_logs' ? never : Partial<Records[K]>
      >
    } & { admins: Table<{ user_id: string }, never> }
    Views: {
      top_titles: Table<{ id: string; views: number }>
      campaign_results: Table<{ ad_id: string; impressions: number; clicks: number; ctr: number }>
      episode_guide: Table<Episode & { series_id: string }>
      titles: Table<Title, Title>
    }
    Functions: {
      serve_ad: { Args: { placement: string; session_key: string }; Returns: Creative | null }
      measure_ad: {
        Args: { receipt: string; session_key: string; action: 'impression' | 'click' }
        Returns: boolean
      }
      contact_site: { Args: { topic: string; reply_to: string; body: string }; Returns: string }
      record_event: { Args: { target: string; action: string }; Returns: undefined }
      send_report: {
        Args: { slug: string; description: string; reason: string; source_id: string | null }
        Returns: undefined
      }
      report_problem: { Args: { slug: string; description: string }; Returns: undefined }
    }
    Enums: { content_status: Release['status'] }
    CompositeTypes: Record<never, never>
  }
}
