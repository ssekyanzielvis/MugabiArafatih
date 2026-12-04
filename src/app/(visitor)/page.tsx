import { createClient } from '@/lib/supabase/server'
import HomepageGallery from '@/components/visitor/HomepageGallery'
import WhatsAppFloatingButton from '@/components/visitor/WhatsAppFloatingButton'
import {
    HomepageImage,
    HomepageSettings,
    DEFAULT_HOMEPAGE_SETTINGS,
} from '@/types/homepage.types'

export const dynamic = 'force-dynamic'

export default async function HomePage() {
    const supabase = await createClient()

    const [imagesResult, settingsResult, whatsappSocialResult] = await Promise.all([
        supabase
            .from('homepage_images')
            .select('*')
            .eq('is_active', true)
            .order('position', { ascending: true })
            .order('created_at', { ascending: true }),
        supabase
            .from('homepage_settings')
            .select('*')
            .order('updated_at', { ascending: false })
            .limit(1)
            .maybeSingle(),
        supabase
            .from('social_links')
            .select('url')
            .eq('platform', 'whatsapp')
            .eq('is_active', true)
            .order('position', { ascending: true })
            .limit(1)
            .maybeSingle(),
    ])

    const images: HomepageImage[] = imagesResult.data || []
    const settings: HomepageSettings = settingsResult.data
        ? {
              ...DEFAULT_HOMEPAGE_SETTINGS,
              ...settingsResult.data,
          }
        : DEFAULT_HOMEPAGE_SETTINGS

    const fallbackWhatsAppUrl = whatsappSocialResult.data?.url || ''

    return (
        <div className="w-full flex-1 flex flex-col items-center p-0 m-0">
            {images.length > 0 ? (
                <HomepageGallery images={images} />
            ) : (
                <div className="flex-1 w-full flex flex-col items-center justify-center min-h-[calc(100vh-140px)] px-6 text-center">
                    <p
                        className="text-base md:text-lg font-medium opacity-50"
                        style={{ color: 'var(--theme-fg)' }}
                    >
                        No images published on the Home page yet.
                    </p>
                </div>
            )}

            <WhatsAppFloatingButton
                settings={settings}
                fallbackUrl={fallbackWhatsAppUrl}
            />
        </div>
    )
}
