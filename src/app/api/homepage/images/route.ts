import { NextRequest, NextResponse } from 'next/server'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'

export async function GET(request: NextRequest) {
    try {
        const supabase = await createClient()
        const { searchParams } = new URL(request.url)
        const includeInactive = searchParams.get('all') === 'true'

        let query = supabase
            .from('homepage_images')
            .select('*')
            .order('position', { ascending: true })
            .order('created_at', { ascending: true })

        if (!includeInactive) {
            query = query.eq('is_active', true)
        } else {
            const { data: { user } } = await supabase.auth.getUser()
            if (!user) {
                query = query.eq('is_active', true)
            }
        }

        const { data, error } = await query

        if (error) {
            console.error('Error fetching homepage images:', error)
            return NextResponse.json(
                { error: error.message, code: error.code },
                { status: 500 }
            )
        }

        return NextResponse.json(data || [])
    } catch (error) {
        console.error('Homepage images GET error:', error)
        return NextResponse.json(
            { error: 'Failed to fetch homepage images' },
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
        const {
            image_url,
            storage_path = null,
            title = null,
            alt_text = null,
            link_url = null,
            position,
            is_active = true,
        } = body

        if (!image_url || typeof image_url !== 'string' || !image_url.trim()) {
            return NextResponse.json(
                { error: 'Image URL is required' },
                { status: 400 }
            )
        }

        // Determine next position if not provided
        let resolvedPosition = typeof position === 'number' ? position : 0
        if (position === undefined || position === null) {
            const { data: lastRow } = await supabase
                .from('homepage_images')
                .select('position')
                .order('position', { ascending: false })
                .limit(1)
                .maybeSingle()

            resolvedPosition = lastRow ? (lastRow.position ?? 0) + 1 : 0
        }

        const { data: userRecord } = await supabase
            .from('users')
            .select('id')
            .eq('id', user.id)
            .maybeSingle()

        const insertPayload: Record<string, unknown> = {
            image_url: image_url.trim(),
            storage_path: storage_path ? String(storage_path).trim() : null,
            title: title ? String(title).trim() : null,
            alt_text: alt_text ? String(alt_text).trim() : null,
            link_url: link_url ? String(link_url).trim() : null,
            position: resolvedPosition,
            is_active: Boolean(is_active),
        }

        if (userRecord) {
            insertPayload.created_by = user.id
        }

        const { data, error } = await supabase
            .from('homepage_images')
            .insert([insertPayload])
            .select()
            .single()

        if (error) {
            console.error('Error creating homepage image:', error)
            return NextResponse.json(
                { error: error.message, code: error.code },
                { status: 500 }
            )
        }

        revalidatePath('/')
        return NextResponse.json(data, { status: 201 })
    } catch (error) {
        console.error('Homepage images POST error:', error)
        return NextResponse.json(
            { error: 'Failed to create homepage image' },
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
                    .from('homepage_images')
                    .update({ position: item.position })
                    .eq('id', item.id)

                if (error) {
                    console.error('Error reordering homepage image:', error)
                    return NextResponse.json({ error: error.message }, { status: 500 })
                }
            }
            revalidatePath('/')
            return NextResponse.json({ success: true })
        }

        // Mode 2: Bulk active toggle
        if (Array.isArray(body.bulkIds) && typeof body.is_active === 'boolean') {
            const { error } = await supabase
                .from('homepage_images')
                .update({ is_active: body.is_active })
                .in('id', body.bulkIds)

            if (error) {
                console.error('Error bulk updating homepage images:', error)
                return NextResponse.json({ error: error.message }, { status: 500 })
            }
            revalidatePath('/')
            return NextResponse.json({ success: true })
        }

        // Mode 3: Single image update
        const { id, ...rawUpdates } = body
        if (!id) {
            return NextResponse.json({ error: 'Image ID is required' }, { status: 400 })
        }

        const updates: Record<string, unknown> = {}
        if (rawUpdates.image_url !== undefined) updates.image_url = String(rawUpdates.image_url).trim()
        if (rawUpdates.storage_path !== undefined) updates.storage_path = rawUpdates.storage_path || null
        if (rawUpdates.title !== undefined) updates.title = rawUpdates.title ? String(rawUpdates.title).trim() : null
        if (rawUpdates.alt_text !== undefined) updates.alt_text = rawUpdates.alt_text ? String(rawUpdates.alt_text).trim() : null
        if (rawUpdates.link_url !== undefined) updates.link_url = rawUpdates.link_url ? String(rawUpdates.link_url).trim() : null
        if (rawUpdates.position !== undefined) updates.position = Number(rawUpdates.position) || 0
        if (rawUpdates.is_active !== undefined) updates.is_active = Boolean(rawUpdates.is_active)

        const { data, error } = await supabase
            .from('homepage_images')
            .update(updates)
            .eq('id', id)
            .select()
            .single()

        if (error) {
            console.error('Error updating homepage image:', error)
            return NextResponse.json({ error: error.message }, { status: 500 })
        }

        revalidatePath('/')
        return NextResponse.json(data)
    } catch (error) {
        console.error('Homepage images PUT error:', error)
        return NextResponse.json(
            { error: 'Failed to update homepage image' },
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
        const idsParam = searchParams.get('ids')

        const idsToDelete: string[] = idsParam
            ? idsParam.split(',').map((s) => s.trim()).filter(Boolean)
            : id
                ? [id]
                : []

        if (idsToDelete.length === 0) {
            return NextResponse.json({ error: 'Image ID is required' }, { status: 400 })
        }

        // Look up storage paths before deleting rows so we can clean up Supabase storage
        const { data: rows } = await supabase
            .from('homepage_images')
            .select('id, storage_path')
            .in('id', idsToDelete)

        const { error } = await supabase
            .from('homepage_images')
            .delete()
            .in('id', idsToDelete)

        if (error) {
            console.error('Error deleting homepage image(s):', error)
            return NextResponse.json({ error: error.message }, { status: 500 })
        }

        // Best-effort storage cleanup
        if (rows && rows.length > 0) {
            const byBucket: Record<string, string[]> = {}
            for (const row of rows) {
                if (!row.storage_path) continue
                // Format: "bucketName:objectPath" or plain objectPath in "homepage-images"
                const colonIdx = row.storage_path.indexOf(':')
                const bucket = colonIdx > 0 ? row.storage_path.slice(0, colonIdx) : 'homepage-images'
                const path = colonIdx > 0 ? row.storage_path.slice(colonIdx + 1) : row.storage_path
                if (!byBucket[bucket]) byBucket[bucket] = []
                byBucket[bucket].push(path)
            }
            for (const [bucket, paths] of Object.entries(byBucket)) {
                await supabase.storage.from(bucket).remove(paths).catch((err) => {
                    console.warn(`Storage cleanup warning (${bucket}):`, err)
                })
            }
        }

        revalidatePath('/')
        return NextResponse.json({ success: true, deletedCount: idsToDelete.length })
    } catch (error) {
        console.error('Homepage images DELETE error:', error)
        return NextResponse.json(
            { error: 'Failed to delete homepage image' },
            { status: 500 }
        )
    }
}
