/* Pass 416 (Dec 13, 2026, Raj): normalized schemas for Caravan's curation tools (search_feed, search_events, search_jobs,
 * search_food, curate_platform_content). Ranking uses recency + keywords only: no location, no distance. */
export type AdapterMode = 'mock' | 'public' | 'api';
export type WorkAuthStatus = 'sponsorship_mentioned' | 'opt_cpt_mentioned' | 'no_sponsorship' | 'unspecified';
export interface WorkAuth { status: WorkAuthStatus; supportsOpt: boolean; supportsCpt: boolean; mentionsVisaSponsorship: boolean; studentFriendly: boolean; matchedKeywords: string[]; evidenceSnippet?: string }
export interface Scores { recencyScore: number; keywordScore: number; relevanceScore: number; matchedKeywords: string[]; ageHours: number | null }
export interface FeedItem { id: string; source: 'instagram' | 'youtube'; creatorName: string; creatorHandle: string; titleOrCaption: string; mediaUrl: string; thumbnailUrl: string; externalUrl: string; publishedAt: string | null; topicTags: string[]; workAuth?: WorkAuth; scores?: Scores }
export interface EventItem { id: string; source: 'eventbrite' | 'meetup' | 'campus_labs' | 'localist' | 'luma' | 'ical'; title: string; description: string; startTime: string; endTime?: string; locationName: string; addressOrVirtual: string; organizerName: string; categoryTags: string[]; isFree?: boolean; rsvpUrl: string; city: string; workAuth?: WorkAuth; scores?: Scores }
export interface JobItem { id: string; source: 'workday' | 'greenhouse' | 'ashby' | 'lever' | 'oracle' | 'eightfold' | 'yc'; roleTitle: string; companyName: string; location: string; workMode: 'onsite' | 'hybrid' | 'remote'; postedAt: string | null; applyUrl: string; summary: string; tags: string[]; workAuth: WorkAuth; liveStatus: 'open' | 'unverified'; scores?: Scores }
export interface FoodItem { id: string; placeName: string; sources: ('google' | 'google_maps' | 'youtube' | 'instagram' | 'openstreetmap')[]; cuisineTags: string[]; priceLevel?: string; rating?: number; address: string; hoursSummary?: string; mapsUrl?: string; socialPosts: { source: 'youtube' | 'instagram'; title: string; url: string; publishedAt: string | null }[]; lastUpdatedAt: string | null; scores?: Scores }
export type SortBy = 'relevance' | 'recent' | 'keyword';
export interface WorkAuthFilters { opt?: boolean; cpt?: boolean; sponsorship?: boolean; hideNoSponsorship?: boolean }
export interface SearchArgs { query: string; keywords?: string[]; maxAgeHours?: number; sortBy?: SortBy; workAuthFilters?: WorkAuthFilters; source?: string; limit?: number; city?: string }
/** Where adapters read data. In the Worker: Caravan's own static files (/mcp-data, /food-idx) + env secrets. */
export interface CurateContext { mode: AdapterMode; loadJson(path: string): Promise<any>; fetch: typeof fetch; env: Record<string, string | undefined>; now?: number }
