import { NextRequest, NextResponse } from 'next/server'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { DEFAULT_HOMEPAGE_SETTINGS } from '@/types/homepage.types'

export async function GET() {
    try {
        const supabase = await createClient()

        const { data, error } = await supabase
            .from('homepage_settings')
            .select('*')
            .order('updated_at', { ascending: false })
            .limit(1)
            .maybeSingle()

        if (error) {
            console.error('Error fetching homepage settings:', error)
            return NextResponse.json(
                { error: error.message, code: error.code },
                { status: 500 }
            )
        }

        return NextResponse.json(data || DEFAULT_HOMEPAGE_SETTINGS)
    } catch (error) {
        console.error('Homepage settings GET error:', error)
        return NextResponse.json(
            { error: 'Failed to fetch homepage settings' },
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
        const whatsapp_enabled = Boolean(body.whatsapp_enabled)
        const whatsapp_position = body.whatsapp_position === 'left' ? 'left' : 'right'
        const whatsapp_url = typeof body.whatsapp_url === 'string' ? body.whatsapp_url.trim() : ''
        const whatsapp_prefill_message =
            typeof body.whatsapp_prefill_message === 'string'
                ? body.whatsapp_prefill_message.trim()
                : ''
        const whatsapp_hover_message =
            typeof body.whatsapp_hover_message === 'string' && body.whatsapp_hover_message.trim()
                ? body.whatsapp_hover_message.trim()
                : DEFAULT_HOMEPAGE_SETTINGS.whatsapp_hover_message

        const { data: userRecord } = await supabase
            .from('users')
            .select('id')
            .eq('id', user.id)
            .maybeSingle()

        const payload: Record<string, unknown> = {
            whatsapp_enabled,
            whatsapp_position,
            whatsapp_url,
            whatsapp_prefill_message,
            whatsapp_hover_message,
            updated_at: new Date().toISOString(),
        }

        if (userRecord) {
            payload.updated_by = user.id
        }

        const { data: existing } = await supabase
            .from('homepage_settings')
            .select('id')
            .order('updated_at', { ascending: false })
            .limit(1)
            .maybeSingle()

        let result
        if (existing?.id) {
            result = await supabase
                .from('homepage_settings')
                .update(payload)
                .eq('id', existing.id)
                .select()
                .single()
        } else {
            result = await supabase
                .from('homepage_settings')
                .insert([payload])
                .select()
                .single()
        }

        if (result.error) {
            console.error('Error saving homepage settings:', result.error)
            return NextResponse.json(
                { error: result.error.message, code: result.error.code },
                { status: 500 }
            )
        }

        revalidatePath('/')
        return NextResponse.json(result.data)
    } catch (error) {
        console.error('Homepage settings PUT error:', error)
        return NextResponse.json(
            { error: 'Failed to save homepage settings' },
            { status: 500 }
        )
    }
}

export async function DELETE() {
    try {
        const supabase = await createClient()
        const { data: { user } } = await supabase.auth.getUser()

        if (!user) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
        }

        const { data: existing } = await supabase
            .from('homepage_settings')
            .select('id')
            .order('updated_at', { ascending: false })
            .limit(1)
            .maybeSingle()

        if (!existing?.id) {
            revalidatePath('/')
            return NextResponse.json({
                ...DEFAULT_HOMEPAGE_SETTINGS,
                whatsapp_url: '',
                whatsapp_enabled: false,
            })
        }

        const { data, error } = await supabase
            .from('homepage_settings')
            .update({
                whatsapp_url: '',
                whatsapp_enabled: false,
                updated_at: new Date().toISOString(),
            })
            .eq('id', existing.id)
            .select()
            .single()

        if (error) {
            console.error('Error deleting WhatsApp number:', error)
            return NextResponse.json({ error: error.message }, { status: 500 })
        }

        revalidatePath('/')
        return NextResponse.json(data)
    } catch (error) {
        console.error('Homepage settings DELETE error:', error)
        return NextResponse.json(
            { error: 'Failed to delete WhatsApp number' },
            { status: 500 }
        )
    }
}
