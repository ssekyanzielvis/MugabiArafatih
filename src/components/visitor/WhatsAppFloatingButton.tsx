'use client'

import { useState } from 'react'
import {
    HomepageSettings,
    DEFAULT_HOMEPAGE_SETTINGS,
    formatWhatsAppRegistrationHref,
} from '@/types/homepage.types'

interface WhatsAppFloatingButtonProps {
    settings: HomepageSettings
    /** When true, renders positioned inside a relative preview container instead of viewport-fixed */
    previewMode?: boolean
}

export default function WhatsAppFloatingButton({
    settings,
    previewMode = false,
}: WhatsAppFloatingButtonProps) {
    const [isHovered, setIsHovered] = useState(false)

    if (!settings.whatsapp_enabled) {
        return null
    }

    const resolvedHref = formatWhatsAppRegistrationHref(
        settings.whatsapp_url,
        settings.whatsapp_prefill_message
    )

    // On the public visitor page, do not display a broken WhatsApp icon if no number/link is configured
    if (!previewMode && !resolvedHref) {
        return null
    }

    const position = settings.whatsapp_position === 'left' ? 'left' : 'right'
    const hoverMessage =
        (settings.whatsapp_hover_message || '').trim() ||
        DEFAULT_HOMEPAGE_SETTINGS.whatsapp_hover_message

    const positionClasses = previewMode
        ? position === 'left'
            ? 'absolute bottom-4 left-4 z-20'
            : 'absolute bottom-4 right-4 z-20'
        : position === 'left'
            ? 'fixed bottom-5 left-5 sm:bottom-8 sm:left-8 z-40'
            : 'fixed bottom-5 right-5 sm:bottom-8 sm:right-8 z-40'

    const tooltipPositionClasses =
        position === 'left' ? 'left-full ml-3' : 'right-full mr-3'

    return (
        <div
            className={`${positionClasses} flex items-center`}
            onMouseEnter={() => setIsHovered(true)}
            onMouseLeave={() => setIsHovered(false)}
        >
            {/* Hover Tooltip Message */}
            <div
                role="tooltip"
                aria-hidden={!isHovered}
                className={`pointer-events-none absolute top-1/2 -translate-y-1/2 ${tooltipPositionClasses} transition-all duration-200 ease-out ${
                    isHovered
                        ? 'opacity-100 translate-x-0 scale-100'
                        : position === 'left'
                            ? 'opacity-0 -translate-x-2 scale-95'
                            : 'opacity-0 translate-x-2 scale-95'
                }`}
            >
                <div className="relative bg-neutral-950 text-white text-xs sm:text-sm font-semibold px-4 py-2.5 rounded-lg shadow-xl border border-white/20 whitespace-nowrap max-w-[240px] sm:max-w-xs truncate">
                    {hoverMessage}
                    {/* Directional Arrow */}
                    <span
                        className={`absolute top-1/2 -translate-y-1/2 w-2.5 h-2.5 bg-neutral-950 rotate-45 border-white/20 ${
                            position === 'left'
                                ? '-left-1.5 border-l border-b'
                                : '-right-1.5 border-r border-t'
                        }`}
                    />
                </div>
            </div>

            {/* Tappable WhatsApp Icon Button -> Opens Direct WhatsApp Inbox */}
            <a
                href={resolvedHref || '#'}
                target="_blank"
                rel="noopener noreferrer"
                onFocus={() => setIsHovered(true)}
                onBlur={() => setIsHovered(false)}
                onClick={(e) => {
                    if (previewMode || !resolvedHref) e.preventDefault()
                }}
                aria-label={hoverMessage}
                className="group relative flex items-center justify-center w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-[#25D366] hover:bg-[#20BA5A] text-white shadow-[0_6px_24px_rgba(37,211,102,0.45)] hover:shadow-[0_8px_28px_rgba(37,211,102,0.65)] ring-2 ring-white/80 transition-all duration-200 hover:scale-110 active:scale-95 focus:outline-none focus-visible:ring-4 focus-visible:ring-[#25D366]/60"
            >
                <svg
                    className="w-8 h-8 sm:w-9 sm:h-9 fill-current transition-transform duration-200 group-hover:scale-105"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                >
                    <path d="M12.04 2c-5.46 0-9.91 4.45-9.91 9.91 0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.816 9.816 0 0 0 12.04 2m.01 1.67c2.2 0 4.26.86 5.82 2.42a8.17 8.17 0 0 1 2.41 5.83c0 4.54-3.7 8.24-8.24 8.24-1.48 0-2.93-.4-4.2-1.15l-.3-.18-3.12.82.83-3.04-.2-.31a8.2 8.2 0 0 1-1.26-4.38c0-4.54 3.7-8.24 8.24-8.24M8.53 7.33c-.16 0-.43.06-.66.31-.23.25-.87.85-.87 2.07 0 1.22.89 2.4 1.01 2.57.12.16 1.73 2.64 4.2 3.7.59.25 1.05.4 1.41.52.59.19 1.13.16 1.56.1.47-.07 1.45-.59 1.66-1.17.2-.57.2-1.07.14-1.17-.06-.11-.23-.17-.48-.3s-1.45-.72-1.68-.8-.39-.12-.56.12-.66.82-.81.99c-.15.17-.3.19-.55.07-.25-.13-1.06-.39-2.02-1.25-.75-.67-1.26-1.5-1.4-1.75-.15-.25-.02-.39.11-.51.11-.11.25-.29.38-.43.12-.15.17-.25.25-.42.08-.17.04-.32-.02-.45-.06-.12-.56-1.35-.77-1.85-.2-.49-.41-.42-.56-.43h-.48z" />
                </svg>
            </a>
        </div>
    )
}
