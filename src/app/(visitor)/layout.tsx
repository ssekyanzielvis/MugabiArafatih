import type { Metadata } from 'next'
import Header from '@/components/visitor/Header'
import AnalyticsTracker from '@/components/visitor/AnalyticsTracker'
import VisitorMain from '@/components/visitor/VisitorMain'
import { createClient } from '@/lib/supabase/server'
import { DEFAULT_SYSTEM_TABS, type NavTabItem } from '@/types/tabs.types'
import '../globals.css'

export const metadata: Metadata = {
    title: 'Mugabi Arafatih',
    description: 'Showcasing expertise and collaboration opportunities',
}

export const dynamic = 'force-dynamic'

export default async function VisitorLayout({
    children,
}: {
    children: React.ReactNode
}) {
    let navTabs: NavTabItem[] = DEFAULT_SYSTEM_TABS
    let galleryPaths: string[] = ['/']

    try {
        const supabase = await createClient()
        const { data, error } = await supabase
            .from('site_tabs')
            .select('id, name, slug, path, tab_type, layout_style, open_in_new_tab, external_url')
            .eq('is_visible', true)
            .order('position', { ascending: true })
            .order('created_at', { ascending: true })

        if (!error && Array.isArray(data)) {
            navTabs = data.map((row) => ({
                id: row.id,
                name: row.name,
                slug: row.slug,
                path: row.path,
                tab_type: row.tab_type,
                open_in_new_tab: Boolean(row.open_in_new_tab),
                external_url: row.external_url || null,
            }))

            galleryPaths = [
                '/',
                ...data
                    .filter(
                        (row) =>
                            row.tab_type === 'gallery' || row.layout_style === 'gallery'
                    )
                    .map((row) => row.path),
            ]
        }
    } catch (err) {
        console.warn('Falling back to default navigation tabs:', err)
    }

    return (
        <div className="visitor-theme min-h-screen flex flex-col antialiased w-full">
            <AnalyticsTracker />
            <Header tabs={navTabs} />
            <VisitorMain galleryPaths={galleryPaths}>{children}</VisitorMain>
        </div>
    )
}
