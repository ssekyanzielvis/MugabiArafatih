import { NextRequest, NextResponse } from 'next/server'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import {
    RESERVED_TAB_SLUGS,
    slugifyTabName,
    type TabLayoutStyle,
    type TabMediaItem,
    type TabType,
} from '@/types/tabs.types'

const VALID_TAB_TYPES: TabType[] = ['page', 'gallery', 'external_link']
const VALID_LAYOUTS: TabLayoutStyle[] = ['two_column', 'centered', 'gallery']

function sanitizeMediaItems(raw: unknown): TabMediaItem[] {
    if (!Array.isArray(raw)) return []
    return raw
        .filter(
            (item): item is Record<string, unknown> =>
                Boolean(item) && typeof item === 'object' && typeof (item as Record<string, unknown>).url === 'string'
        )
        .map((item, idx) => ({
            id: typeof item.id === 'string' && item.id ? item.id : `media-${Date.now()}-${idx}`,
            url: String(item.url).trim(),
            storage_path: typeof item.storage_path === 'string' ? item.storage_path : null,
            type: (item.type === 'video' ? 'video' : 'image') as 'image' | 'video',
            caption: typeof item.caption === 'string' ? item.caption.trim() : null,
            alt_text: typeof item.alt_text === 'string' ? item.alt_text.trim() : null,
            link_url: typeof item.link_url === 'string' ? item.link_url.trim() : null,
        }))
        .filter((item) => item.url.length > 0)
}

export async function GET(request: NextRequest) {
    try {
        const supabase = await createClient()
        const { searchParams } = new URL(request.url)
        const includeHidden = searchParams.get('all') === 'true'

        let query = supabase
            .from('site_tabs')
            .select('*')
            .order('position', { ascending: true })
            .order('created_at', { ascending: true })

        if (!includeHidden) {
            query = query.eq('is_visible', true)
        } else {
            const { data: { user } } = await supabase.auth.getUser()
            if (!user) {
                query = query.eq('is_visible', true)
            }
        }

        const { data, error } = await query

        if (error) {
            console.error('Error fetching site tabs:', error)
            return NextResponse.json(
                { error: error.message, code: error.code },
                { status: 500 }
            )
        }

        return NextResponse.json(data || [])
    } catch (error) {
        console.error('Tabs API GET error:', error)
        return NextResponse.json(
            { error: 'Failed to fetch navigation tabs' },
            { status: 500 }
        )
    }
}

export async function POST(request: NextRequest) {
    try {
        const supabase = await createClient()
        const { data: { user } } = await supabase.auth.getUser()

        if (!user) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
        }

        const body = await request.json()
        const name = typeof body.name === 'string' ? body.name.trim() : ''

        if (!name) {
            return NextResponse.json(
                { error: 'Tab name is required' },
                { status: 400 }
            )
        }

        const tabType: TabType = VALID_TAB_TYPES.includes(body.tab_type)
            ? body.tab_type
            : 'page'

        const rawSlug =
            typeof body.slug === 'string' && body.slug.trim()
                ? slugifyTabName(body.slug)
                : slugifyTabName(name)

        if (!rawSlug) {
            return NextResponse.json(
                { error: 'A valid URL slug (letters, numbers, hyphens) is required' },
                { status: 400 }
            )
        }

        if (RESERVED_TAB_SLUGS.has(rawSlug)) {
            return NextResponse.json(
                { error: `The slug "${rawSlug}" is reserved by the system. Please choose a different slug.` },
                { status: 400 }
            )
        }

        const externalUrl =
            typeof body.external_url === 'string' ? body.external_url.trim() : ''
        if (tabType === 'external_link' && !externalUrl) {
            return NextResponse.json(
                { error: 'Target URL is required for an External Link tab' },
                { status: 400 }
            )
        }

        const layoutStyle: TabLayoutStyle =
            tabType === 'gallery'
                ? 'gallery'
                : VALID_LAYOUTS.includes(body.layout_style)
                    ? body.layout_style
                    : 'two_column'

        // Auto-assign position to end if not specified
        let resolvedPosition = typeof body.position === 'number' ? body.position : null
        if (resolvedPosition === null) {
            const { data: lastTab } = await supabase
                .from('site_tabs')
                .select('position')
                .order('position', { ascending: false })
                .limit(1)
                .maybeSingle()

            resolvedPosition = lastTab ? (lastTab.position ?? 0) + 1 : 4
        }

        const { data: userRecord } = await supabase
            .from('users')
            .select('id')
            .eq('id', user.id)
            .maybeSingle()

        const insertPayload: Record<string, unknown> = {
            name,
            slug: rawSlug,
            path: tabType === 'external_link' ? externalUrl : `/${rawSlug}`,
            tab_type: tabType,
            layout_style: layoutStyle,
            is_system: false,
            is_visible: body.is_visible !== undefined ? Boolean(body.is_visible) : true,
            position: resolvedPosition,
            open_in_new_tab:
                tabType === 'external_link'
                    ? body.open_in_new_tab !== undefined
                        ? Boolean(body.open_in_new_tab)
                        : true
                    : Boolean(body.open_in_new_tab),
            external_url: tabType === 'external_link' ? externalUrl : null,
            page_subtitle:
                typeof body.page_subtitle === 'string' && body.page_subtitle.trim()
                    ? body.page_subtitle.trim()
                    : null,
            page_heading:
                typeof body.page_heading === 'string' && body.page_heading.trim()
                    ? body.page_heading.trim()
                    : null,
            page_body:
                typeof body.page_body === 'string' && body.page_body.trim()
                    ? body.page_body.trim()
                    : null,
            cta_label:
                typeof body.cta_label === 'string' && body.cta_label.trim()
                    ? body.cta_label.trim()
                    : null,
            cta_url:
                typeof body.cta_url === 'string' && body.cta_url.trim()
                    ? body.cta_url.trim()
                    : null,
            media_items: sanitizeMediaItems(body.media_items),
            meta_title:
                typeof body.meta_title === 'string' && body.meta_title.trim()
                    ? body.meta_title.trim()
                    : null,
            meta_description:
                typeof body.meta_description === 'string' && body.meta_description.trim()
                    ? body.meta_description.trim()
                    : null,
        }

        if (userRecord) {
            insertPayload.created_by = user.id
        }

        const { data, error } = await supabase
            .from('site_tabs')
            .insert([insertPayload])
            .select()
            .single()

        if (error) {
            if (error.code === '23505') {
                return NextResponse.json(
                    { error: `A tab with the slug "${rawSlug}" already exists.` },
                    { status: 409 }
                )
            }
            console.error('Error creating site tab:', error)
            return NextResponse.json(
                { error: error.message, code: error.code },
                { status: 500 }
            )
        }

        revalidatePath('/', 'layout')
        return NextResponse.json(data, { status: 201 })
    } catch (error) {
        console.error('Tabs API POST error:', error)
        return NextResponse.json(
            { error: 'Failed to create navigation tab' },
            { status: 500 }
        )
    }
}

export async function PUT(request: NextRequest) {
    try {
        const supabase = await createClient()
        const { data: { user } } = await supabase.auth.getUser()

        if (!user) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
        }

        const body = await request.json()

        // Mode 1: Batch reorder
        if (Array.isArray(body.reorder)) {
            const items: { id: string; position: number }[] = body.reorder
            for (const item of items) {
                const { error } = await supabase
                    .from('site_tabs')
                    .update({ position: item.position })
                    .eq('id', item.id)

                if (error) {
                    console.error('Error reordering tabs:', error)
                    return NextResponse.json({ error: error.message }, { status: 500 })
                }
            }
            revalidatePath('/', 'layout')
            return NextResponse.json({ success: true })
        }

        // Mode 2: Update a single tab
        const { id } = body
        if (!id || typeof id !== 'string') {
            return NextResponse.json({ error: 'Tab ID is required' }, { status: 400 })
        }

        const { data: existing, error: fetchError } = await supabase
            .from('site_tabs')
            .select('*')
            .eq('id', id)
            .single()

        if (fetchError || !existing) {
            return NextResponse.json({ error: 'Tab not found' }, { status: 404 })
        }

        const updates: Record<string, unknown> = {}

        if (existing.is_system) {
            // Built-in tabs remain untouched in their route, slug, and underlying content.
            // Admin controls visibility and navigation position.
            if (body.is_visible !== undefined) updates.is_visible = Boolean(body.is_visible)
            if (body.position !== undefined) updates.position = Number(body.position) || 0
        } else {
            if (body.name !== undefined) {
                const trimmedName = String(body.name).trim()
                if (!trimmedName) {
                    return NextResponse.json({ error: 'Tab name cannot be empty' }, { status: 400 })
                }
                updates.name = trimmedName
            }

            const nextTabType: TabType =
                body.tab_type !== undefined && VALID_TAB_TYPES.includes(body.tab_type)
                    ? body.tab_type
                    : existing.tab_type
            updates.tab_type = nextTabType

            if (body.slug !== undefined) {
                const nextSlug = slugifyTabName(String(body.slug))
                if (!nextSlug) {
                    return NextResponse.json({ error: 'Invalid slug format' }, { status: 400 })
                }
                if (RESERVED_TAB_SLUGS.has(nextSlug)) {
                    return NextResponse.json(
                        { error: `The slug "${nextSlug}" is reserved by the system.` },
                        { status: 400 }
                    )
                }
                updates.slug = nextSlug
            }

            const effectiveSlug = (updates.slug as string) || existing.slug

            if (nextTabType === 'external_link') {
                const nextUrl =
                    body.external_url !== undefined
                        ? String(body.external_url).trim()
                        : existing.external_url || ''
                if (!nextUrl) {
                    return NextResponse.json(
                        { error: 'Target URL is required for an External Link tab' },
                        { status: 400 }
                    )
                }
                updates.external_url = nextUrl
                updates.path = nextUrl
            } else {
                updates.external_url = null
                updates.path = `/${effectiveSlug}`
            }

            if (nextTabType === 'gallery') {
                updates.layout_style = 'gallery'
            } else if (body.layout_style !== undefined && VALID_LAYOUTS.includes(body.layout_style)) {
                updates.layout_style = body.layout_style
            }

            if (body.is_visible !== undefined) updates.is_visible = Boolean(body.is_visible)
            if (body.position !== undefined) updates.position = Number(body.position) || 0
            if (body.open_in_new_tab !== undefined) updates.open_in_new_tab = Boolean(body.open_in_new_tab)
            if (body.page_subtitle !== undefined) {
                updates.page_subtitle = body.page_subtitle ? String(body.page_subtitle).trim() : null
            }
            if (body.page_heading !== undefined) {
                updates.page_heading = body.page_heading ? String(body.page_heading).trim() : null
            }
            if (body.page_body !== undefined) {
                updates.page_body = body.page_body ? String(body.page_body).trim() : null
            }
            if (body.cta_label !== undefined) {
                updates.cta_label = body.cta_label ? String(body.cta_label).trim() : null
            }
            if (body.cta_url !== undefined) {
                updates.cta_url = body.cta_url ? String(body.cta_url).trim() : null
            }
            if (body.media_items !== undefined) {
                updates.media_items = sanitizeMediaItems(body.media_items)
            }
            if (body.meta_title !== undefined) {
                updates.meta_title = body.meta_title ? String(body.meta_title).trim() : null
            }
            if (body.meta_description !== undefined) {
                updates.meta_description = body.meta_description
                    ? String(body.meta_description).trim()
                    : null
            }
        }

        const { data, error } = await supabase
            .from('site_tabs')
            .update(updates)
            .eq('id', id)
            .select()
            .single()

        if (error) {
            if (error.code === '23505') {
                return NextResponse.json(
                    { error: 'Another tab already uses that URL slug.' },
                    { status: 409 }
                )
            }
            console.error('Error updating site tab:', error)
            return NextResponse.json({ error: error.message }, { status: 500 })
        }

        revalidatePath('/', 'layout')
        return NextResponse.json(data)
    } catch (error) {
        console.error('Tabs API PUT error:', error)
        return NextResponse.json(
            { error: 'Failed to update navigation tab' },
            { status: 500 }
        )
    }
}

export async function DELETE(request: NextRequest) {
    try {
        const supabase = await createClient()
        const { data: { user } } = await supabase.auth.getUser()

        if (!user) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
        }

        const { searchParams } = new URL(request.url)
        const id = searchParams.get('id')

        if (!id) {
            return NextResponse.json({ error: 'Tab ID is required' }, { status: 400 })
        }

        const { data: existing, error: fetchError } = await supabase
            .from('site_tabs')
            .select('*')
            .eq('id', id)
            .single()

        if (fetchError || !existing) {
            return NextResponse.json({ error: 'Tab not found' }, { status: 404 })
        }

        if (existing.is_system) {
            return NextResponse.json(
                { error: 'Built-in tabs cannot be deleted. You can hide them from visitors instead.' },
                { status: 403 }
            )
        }

        const { error } = await supabase
            .from('site_tabs')
            .delete()
            .eq('id', id)

        if (error) {
            console.error('Error deleting site tab:', error)
            return NextResponse.json({ error: error.message }, { status: 500 })
        }

        // Best-effort storage cleanup for uploaded tab media
        const mediaItems = sanitizeMediaItems(existing.media_items)
        if (mediaItems.length > 0) {
            const byBucket: Record<string, string[]> = {}
            for (const item of mediaItems) {
                if (!item.storage_path) continue
                const colonIdx = item.storage_path.indexOf(':')
                const bucket = colonIdx > 0 ? item.storage_path.slice(0, colonIdx) : 'tab-media'
                const path = colonIdx > 0 ? item.storage_path.slice(colonIdx + 1) : item.storage_path
                if (!byBucket[bucket]) byBucket[bucket] = []
                byBucket[bucket].push(path)
            }
            for (const [bucket, paths] of Object.entries(byBucket)) {
                await supabase.storage.from(bucket).remove(paths).catch((err) => {
                    console.warn(`Tab media cleanup warning (${bucket}):`, err)
                })
            }
        }

        revalidatePath('/', 'layout')
        return NextResponse.json({ success: true })
    } catch (error) {
        console.error('Tabs API DELETE error:', error)
        return NextResponse.json(
            { error: 'Failed to delete navigation tab' },
            { status: 500 }
        )
    }
}
