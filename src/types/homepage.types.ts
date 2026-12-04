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
 * Normalizes a phone number string into international digits without leading "+" or "00".
 */
export function normalizeWhatsAppDigits(input: string): string {
    const trimmed = (input || '').trim()
    if (!trimmed) return ''
    let digits = trimmed.replace(/[^0-9]/g, '')
    // Strip international "00" dialing prefix (e.g. 00256... -> 256...)
    if (digits.startsWith('00')) {
        digits = digits.slice(2)
    }
    return digits
}

/**
 * Validates admin input for WhatsApp number or link and returns an optional warning message.
 */
export function validateWhatsAppNumberInput(rawInput: string): string | null {
    const trimmed = (rawInput || '').trim()
    if (!trimmed) return null

    if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
        try {
            new URL(trimmed)
            return null
        } catch {
            return 'Please enter a valid URL or a phone number with country code (e.g. +256756933395).'
        }
    }

    const rawDigits = trimmed.replace(/[^0-9]/g, '')
    if (!rawDigits) {
        return 'Please enter a valid phone number with country code (e.g. +256756933395).'
    }

    if (rawDigits.startsWith('0') && !rawDigits.startsWith('00')) {
        return 'Include your country code without a leading 0 (e.g. +256756933395 instead of 0756933395) so WhatsApp opens the inbox directly.'
    }

    const normalized = normalizeWhatsAppDigits(trimmed)
    if (normalized.length < 7 || normalized.length > 15) {
        return 'Phone numbers with country code should be between 7 and 15 digits (e.g. +256756933395).'
    }

    return null
}

/**
 * Formats a phone number or WhatsApp URL into a direct WhatsApp inbox link
 * (https://wa.me/<digits>?text=<encoded_message>) so tapping opens the chat inbox directly.
 */
export function formatWhatsAppRegistrationHref(
    rawUrl: string | null | undefined,
    prefillMessage?: string | null
): string {
    const trimmed = (rawUrl || '').trim()
    if (!trimmed) return ''

    const message = (prefillMessage || '').trim()

    // Full URL already provided (e.g. https://wa.me/..., https://api.whatsapp.com/send?phone=..., https://chat.whatsapp.com/...)
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
        try {
            const parsed = new URL(trimmed)
            if (!message) return parsed.toString()

            const isWaDirect =
                parsed.hostname === 'wa.me' ||
                parsed.hostname === 'api.whatsapp.com' ||
                parsed.hostname.endsWith('.whatsapp.com')

            if (
                isWaDirect &&
                parsed.hostname !== 'chat.whatsapp.com' &&
                !parsed.searchParams.has('text')
            ) {
                parsed.searchParams.set('text', message)
                return parsed.toString()
            }
            return parsed.toString()
        } catch {
            return ''
        }
    }

    // Raw phone number (e.g. +256 756 933 395 or 256756933395) -> direct WhatsApp inbox
    const digits = normalizeWhatsAppDigits(trimmed)
    if (!digits) return ''

    const base = `https://wa.me/${digits}`
    return message ? `${base}?text=${encodeURIComponent(message)}` : base
}
