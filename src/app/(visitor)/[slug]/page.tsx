import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import HomepageGallery from '@/components/visitor/HomepageGallery'
import { formatTabHref, type SiteTab, type TabMediaItem } from '@/types/tabs.types'
import type { HomepageImage } from '@/types/homepage.types'

export const dynamic = 'force-dynamic'

interface CustomTabPageProps {
    params: Promise<{ slug: string }>
}

async function getVisibleCustomTab(slug: string): Promise<SiteTab | null> {
    const supabase = await createClient()
    const { data, error } = await supabase
        .from('site_tabs')
        .select('*')
        .eq('slug', slug)
        .eq('is_visible', true)
        .eq('is_system', false)
        .maybeSingle()

    if (error || !data) return null
    return {
        ...data,
        media_items: Array.isArray(data.media_items) ? data.media_items : [],
    } as SiteTab
}

export async function generateMetadata({
    params,
}: CustomTabPageProps): Promise<Metadata> {
    const { slug } = await params
    const tab = await getVisibleCustomTab(slug)

    if (!tab) {
        return { title: 'Mugabi Arafatih' }
    }

    return {
        title: tab.meta_title || `${tab.name} - Mugabi Arafatih`,
        description: tab.meta_description || tab.page_subtitle || undefined,
    }
}

function formatCtaHref(rawUrl: string): string {
    const trimmed = rawUrl.trim()
    if (
        trimmed.startsWith('http://') ||
        trimmed.startsWith('https://') ||
        trimmed.startsWith('mailto:') ||
        trimmed.startsWith('tel:') ||
        trimmed.startsWith('/')
    ) {
        return trimmed
    }
    return `https://${trimmed}`
}

export default async function CustomTabPage({ params }: CustomTabPageProps) {
    const { slug } = await params
    const tab = await getVisibleCustomTab(slug)

    if (!tab) {
        notFound()
    }

    // If someone directly navigates to an external link tab's slug
    if (tab.tab_type === 'external_link' && tab.external_url) {
        redirect(formatTabHref(tab))
    }

    const mediaItems: TabMediaItem[] = tab.media_items || []

    // Gallery Tab: Single-column zero-gap vertical image feed
    if (tab.tab_type === 'gallery' || tab.layout_style === 'gallery') {
        const galleryImages: HomepageImage[] = mediaItems
            .filter((item) => item.type !== 'video')
            .map((item, idx) => ({
                id: item.id,
                image_url: item.url,
                storage_path: item.storage_path || null,
                title: item.caption || tab.name,
                alt_text: item.alt_text || item.caption || `${tab.name} image ${idx + 1}`,
                link_url: item.link_url || null,
                position: idx,
                is_active: true,
                created_at: tab.created_at || '',
                updated_at: tab.updated_at || '',
                created_by: tab.created_by || null,
            }))

        return (
            <div className="w-full flex-1 flex flex-col items-center p-0 m-0">
                {galleryImages.length > 0 ? (
                    <HomepageGallery images={galleryImages} />
                ) : (
                    <div className="flex-1 w-full flex flex-col items-center justify-center min-h-[calc(100vh-140px)] px-6 text-center">
                        <p
                            className="text-base md:text-lg font-medium opacity-50"
                            style={{ color: 'var(--theme-fg)' }}
                        >
                            No images published on {tab.name} yet.
                        </p>
                    </div>
                )}
            </div>
        )
    }

    const heading = tab.page_heading || tab.name
    const hasMedia = mediaItems.length > 0
    const ctaHref = tab.cta_url ? formatCtaHref(tab.cta_url) : ''
    const isExternalCta = ctaHref.startsWith('http://') || ctaHref.startsWith('https://')

    // Centered Editorial Layout (or Two-Column fallback when there is no media)
    if (tab.layout_style === 'centered' || !hasMedia) {
        return (
            <div className="w-full flex-1 flex flex-col justify-center items-center py-8 md:py-12">
                <div className="max-w-4xl w-full mx-auto flex flex-col items-center justify-center text-center space-y-6 md:space-y-8 animate-fadeIn">
                    {tab.page_subtitle && (
                        <p
                            className="text-sm md:text-base font-semibold uppercase tracking-widest opacity-80"
                            style={{ color: 'var(--theme-fg)' }}
                        >
                            {tab.page_subtitle}
                        </p>
                    )}

                    <h1
                        className="text-3xl sm:text-4xl md:text-5xl lg:text-6xl font-bold tracking-tight leading-tight"
                        style={{ color: 'var(--theme-fg)' }}
                    >
                        {heading}
                    </h1>

                    {tab.page_body && (
                        <p
                            className="text-sm md:text-base lg:text-lg leading-relaxed font-medium opacity-90 max-w-2xl whitespace-pre-line"
                            style={{ color: 'var(--theme-fg)' }}
                        >
                            {tab.page_body}
                        </p>
                    )}

                    {tab.cta_label && ctaHref && (
                        <div className="pt-2">
                            <a
                                href={ctaHref}
                                target={isExternalCta ? '_blank' : undefined}
                                rel={isExternalCta ? 'noopener noreferrer' : undefined}
                                className="visitor-button inline-block px-8 py-3.5 text-sm md:text-base uppercase tracking-wider"
                            >
                                {tab.cta_label}
                            </a>
                        </div>
                    )}

                    {hasMedia && (
                        <div className="w-full space-y-6 pt-4">
                            {mediaItems.map((media) => (
                                <div
                                    key={media.id}
                                    className="visitor-card overflow-hidden w-full"
                                >
                                    {media.type === 'video' ? (
                                        <video
                                            src={media.url}
                                            controls
                                            className="w-full max-h-[520px] object-contain mx-auto"
                                            aria-label={media.caption || `${tab.name} video`}
                                        />
                                    ) : (
                                        // eslint-disable-next-line @next/next/no-img-element
                                        <img
                                            src={media.url}
                                            alt={media.alt_text || media.caption || tab.name}
                                            className="w-full max-h-[560px] object-contain mx-auto block"
                                        />
                                    )}
                                    {media.caption && (
                                        <p
                                            className="text-xs opacity-70 mt-2 text-center"
                                            style={{ color: 'var(--theme-fg)' }}
                                        >
                                            {media.caption}
                                        </p>
                                    )}
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>
        )
    }

    // Two-Column Layout (matching About / Kinsmen / Collaborate)
    return (
        <div className="w-full flex-1 flex flex-col justify-center items-center py-4">
            <div className="w-full grid grid-cols-1 lg:grid-cols-2 gap-6 md:gap-8 lg:gap-12 items-start animate-fadeIn">
                {/* Left Column - Media */}
                <div className="space-y-8 order-2 lg:order-1">
                    {mediaItems.map((media) => (
                        <div
                            key={media.id}
                            className="visitor-card overflow-hidden"
                        >
                            {media.type === 'video' ? (
                                <video
                                    src={media.url}
                                    controls
                                    className="w-full max-h-[420px] object-contain"
                                    aria-label={media.caption || `${tab.name} video`}
                                />
                            ) : (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                    src={media.url}
                                    alt={media.alt_text || media.caption || tab.name}
                                    className="w-full max-h-[460px] object-contain block"
                                />
                            )}
                            {media.caption && (
                                <p
                                    className="text-xs opacity-70 mt-2"
                                    style={{ color: 'var(--theme-fg)' }}
                                >
                                    {media.caption}
                                </p>
                            )}
                        </div>
                    ))}
                </div>

                {/* Right Column - Text & CTA */}
                <div className="space-y-6 md:space-y-8 order-1 lg:order-2">
                    {tab.page_subtitle && (
                        <p
                            className="text-sm md:text-base leading-relaxed opacity-85 font-semibold uppercase tracking-wider"
                            style={{ color: 'var(--theme-fg)' }}
                        >
                            {tab.page_subtitle}
                        </p>
                    )}

                    <h1
                        className="text-3xl sm:text-4xl md:text-5xl font-bold tracking-tight leading-tight"
                        style={{ color: 'var(--theme-fg)' }}
                    >
                        {heading}
                    </h1>

                    {tab.page_body && (
                        <p
                            className="text-sm md:text-base lg:text-lg leading-relaxed font-medium opacity-90 whitespace-pre-line"
                            style={{ color: 'var(--theme-fg)' }}
                        >
                            {tab.page_body}
                        </p>
                    )}

                    {tab.cta_label && ctaHref && (
                        <div className="pt-2">
                            <a
                                href={ctaHref}
                                target={isExternalCta ? '_blank' : undefined}
                                rel={isExternalCta ? 'noopener noreferrer' : undefined}
                                className="visitor-button inline-block px-8 py-3.5 text-sm md:text-base uppercase tracking-wider"
                            >
                                {tab.cta_label}
                            </a>
                        </div>
                    )}
                </div>
            </div>
        </div>
    )
}
