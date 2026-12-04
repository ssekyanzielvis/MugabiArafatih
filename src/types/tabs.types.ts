export type TabType = 'page' | 'gallery' | 'external_link'
export type TabLayoutStyle = 'two_column' | 'centered' | 'gallery'

export interface TabMediaItem {
    id: string
    url: string
    storage_path?: string | null
    type: 'image' | 'video'
    caption?: string | null
    alt_text?: string | null
    link_url?: string | null
}

export interface SiteTab {
    id: string
    name: string
    slug: string
    path: string
    tab_type: TabType
    layout_style: TabLayoutStyle
    is_system: boolean
    is_visible: boolean
    position: number
    open_in_new_tab: boolean
    external_url: string | null
    page_subtitle: string | null
    page_heading: string | null
    page_body: string | null
    cta_label: string | null
    cta_url: string | null
    media_items: TabMediaItem[]
    meta_title: string | null
    meta_description: string | null
    created_at?: string
    updated_at?: string
    created_by?: string | null
}

export interface NavTabItem {
    id: string
    name: string
    slug: string
    path: string
    tab_type: TabType
    open_in_new_tab: boolean
    external_url: string | null
}

/**
 * Built-in fallback tabs used if the site_tabs migration has not yet been applied
 * or if the table is temporarily empty.
 */
export const DEFAULT_SYSTEM_TABS: NavTabItem[] = [
    {
        id: 'system-home',
        name: 'Home',
        slug: 'home',
        path: '/',
        tab_type: 'gallery',
        open_in_new_tab: false,
        external_url: null,
    },
    {
        id: 'system-about',
        name: 'About',
        slug: 'about',
        path: '/about',
        tab_type: 'page',
        open_in_new_tab: false,
        external_url: null,
    },
    {
        id: 'system-kinsmen',
        name: 'Kinsmen',
        slug: 'kinsmen',
        path: '/kinsmen',
        tab_type: 'page',
        open_in_new_tab: false,
        external_url: null,
    },
    {
        id: 'system-collaborate',
        name: 'Collaborate',
        slug: 'collaborate',
        path: '/collaborate',
        tab_type: 'page',
        open_in_new_tab: false,
        external_url: null,
    },
]

/**
 * Reserved route slugs that custom tabs cannot overwrite.
 */
export const RESERVED_TAB_SLUGS = new Set([
    'home',
    'about',
    'kinsmen',
    'collaborate',
    'admin',
    'api',
    'login',
    'auth',
    '_next',
    'favicon.ico',
    'icon.png',
    'apple-icon.png',
    'robots.txt',
    'sitemap.xml',
])

export function slugifyTabName(input: string): string {
    return input
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9\s-]/g, '')
        .replace(/\s+/g, '-')
        .replace(/-+/g, '-')
        .replace(/^-|-$/g, '')
}

export function formatTabHref(tab: Pick<NavTabItem, 'tab_type' | 'path' | 'external_url'>): string {
    if (tab.tab_type === 'external_link') {
        const raw = (tab.external_url || '').trim()
        if (!raw) return '#'
        if (
            raw.startsWith('http://') ||
            raw.startsWith('https://') ||
            raw.startsWith('mailto:') ||
            raw.startsWith('tel:') ||
            raw.startsWith('/')
        ) {
            return raw
        }
        return `https://${raw}`
    }
    return tab.path || '/'
}
