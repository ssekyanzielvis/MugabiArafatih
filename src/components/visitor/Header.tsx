'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { usePathname } from 'next/navigation'
import { Menu, X } from 'lucide-react'
import { useTheme } from '@/contexts/ThemeContext'
import {
    DEFAULT_SYSTEM_TABS,
    formatTabHref,
    type NavTabItem,
} from '@/types/tabs.types'

interface HeaderProps {
    tabs?: NavTabItem[]
}

export default function Header({ tabs = DEFAULT_SYSTEM_TABS }: HeaderProps) {
    const pathname = usePathname()
    const { config, getSectionStyle } = useTheme()
    const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false)

    useEffect(() => {
        if (isMobileMenuOpen) {
            document.body.style.overflow = 'hidden'
        } else {
            document.body.style.overflow = 'unset'
        }
        return () => {
            document.body.style.overflow = 'unset'
        }
    }, [isMobileMenuOpen])

    const renderNavLink = (item: NavTabItem, isMobile = false) => {
        const href = formatTabHref(item)
        const isExternal = item.tab_type === 'external_link' || item.open_in_new_tab
        const isActive = item.tab_type !== 'external_link' && pathname === item.path

        const baseClasses = isMobile
            ? `px-4 py-3 text-sm transition-all duration-200 font-semibold text-center ${
                  isActive ? 'visitor-button' : 'hover:opacity-80'
              }`
            : `px-3 py-2 lg:px-8 lg:py-4 text-xs lg:text-base transition-all duration-200 font-semibold focus:outline-none whitespace-nowrap ${
                  isActive ? 'visitor-button' : 'hover:opacity-80'
              }`

        const style: React.CSSProperties = {
            backgroundColor: isActive ? 'var(--theme-fg)' : 'transparent',
            color: isActive ? 'var(--theme-bg)' : 'var(--theme-fg)',
        }

        if (isExternal) {
            return (
                <a
                    key={item.id}
                    href={href}
                    target={item.open_in_new_tab ? '_blank' : undefined}
                    rel={item.open_in_new_tab ? 'noopener noreferrer' : undefined}
                    onClick={() => setIsMobileMenuOpen(false)}
                    className={baseClasses}
                    style={style}
                >
                    {item.name}
                </a>
            )
        }

        return (
            <Link
                key={item.id}
                href={href}
                onClick={() => setIsMobileMenuOpen(false)}
                className={baseClasses}
                style={style}
            >
                {item.name}
            </Link>
        )
    }

    return (
        <header
            className="sticky top-0 z-50 transition-all duration-300"
            style={{
                ...getSectionStyle('header'),
            }}
        >
            <nav
                className="h-16 md:h-20 lg:h-[2.5cm] flex items-center"
                style={{ paddingLeft: '2cm', paddingRight: '2cm' }}
            >
                <div className="flex items-center justify-between w-full">
                    {/* Logo */}
                    <Link
                        href="/"
                        onClick={() => setIsMobileMenuOpen(false)}
                        className="flex items-center group focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 shrink-0"
                        style={{ color: 'var(--theme-fg)' }}
                    >
                        <div className="transform group-hover:scale-110 transition-transform duration-300">
                            <Image
                                src="/brand-logo.png"
                                alt="Mugabi Arafatih Logo"
                                width={64}
                                height={64}
                                className={`object-contain w-10 h-10 md:w-12 md:h-12 lg:w-16 lg:h-16 ${
                                    config.colorMode === 'light' ? 'invert' : ''
                                }`}
                                priority
                            />
                        </div>
                    </Link>

                    {/* Desktop Navigation */}
                    <div className="hidden md:flex items-center gap-2 lg:gap-4 flex-wrap justify-end">
                        {tabs.map((item) => renderNavLink(item, false))}
                    </div>

                    {/* Mobile Menu Button */}
                    {tabs.length > 0 && (
                        <button
                            className="md:hidden p-2 transition-all hover:scale-110 focus:outline-none"
                            onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
                            aria-label="Toggle menu"
                            aria-expanded={isMobileMenuOpen}
                            style={{
                                color: 'var(--theme-fg)',
                            }}
                        >
                            {isMobileMenuOpen ? <X size={28} /> : <Menu size={28} />}
                        </button>
                    )}
                </div>
            </nav>

            {isMobileMenuOpen && tabs.length > 0 && (
                <div
                    className="md:hidden px-6 pb-4 pt-2 border-t animate-fadeIn"
                    style={{
                        borderColor: 'color-mix(in srgb, var(--theme-fg) 15%, transparent)',
                        ...getSectionStyle('header'),
                    }}
                >
                    <div className="flex flex-col gap-2">
                        {tabs.map((item) => renderNavLink(item, true))}
                    </div>
                </div>
            )}
        </header>
    )
}
