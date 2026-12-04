export type WhatsAppPosition = 'left' | 'right'

export interface HomepageImage {
    id: string
    image_url: string
    storage_path: string | null
    title: string | null
    alt_text: string | null
    link_url: string | null
    position: number
    is_active: boolean
    created_at: string
    updated_at: string
    created_by: string | null
}

export interface HomepageSettings {
    id?: string
    whatsapp_enabled: boolean
    whatsapp_position: WhatsAppPosition
    whatsapp_url: string
    whatsapp_prefill_message: string
    whatsapp_hover_message: string
    updated_at?: string
    updated_by?: string | null
}

export const DEFAULT_HOMEPAGE_SETTINGS: HomepageSettings = {
    whatsapp_enabled: true,
    whatsapp_position: 'right',
    whatsapp_url: '',
    whatsapp_prefill_message: 'Hello, I would like to register.',
    whatsapp_hover_message: 'Click here to register on WhatsApp',
}

/**
 * Formats a phone number or WhatsApp URL into a valid clickable WhatsApp registration link.
 */
export function formatWhatsAppRegistrationHref(
    rawUrl: string | null | undefined,
    prefillMessage?: string | null
): string {
    const trimmed = (rawUrl || '').trim()
    if (!trimmed) return ''

    const message = (prefillMessage || '').trim()

    // Full URL already provided (e.g. https://wa.me/..., https://chat.whatsapp.com/..., https://api.whatsapp.com/...)
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
        if (!message) return trimmed
        try {
            const parsed = new URL(trimmed)
            const isWaDirect =
                parsed.hostname === 'wa.me' ||
                parsed.hostname === 'api.whatsapp.com' ||
                parsed.hostname.endsWith('.whatsapp.com')
            // Only append ?text= to direct chat links (not group invites) if not already present
            if (
                isWaDirect &&
                parsed.hostname !== 'chat.whatsapp.com' &&
                !parsed.searchParams.has('text')
            ) {
                parsed.searchParams.set('text', message)
                return parsed.toString()
            }
            return trimmed
        } catch {
            return trimmed
        }
    }

    // Raw phone number (e.g. +256 700 000 000 or 256700000000)
    const digits = trimmed.replace(/[^0-9]/g, '')
    if (!digits) return ''

    const base = `https://wa.me/${digits}`
    return message ? `${base}?text=${encodeURIComponent(message)}` : base
}
