'use client'

import Link from 'next/link'
import Image from 'next/image'
import { usePathname, useRouter } from 'next/navigation'
import {
    LayoutDashboard,
    FileText,
    BarChart3,
    Users,
    Settings,
    LogOut,
    ChevronLeft,
    ChevronRight,
    Sun,
    Moon,
    FolderOpen,
    Share2,
    Images,
    PanelTop,
} from 'lucide-react'
import { useState } from 'react'
import { useAdminTheme } from './AdminThemeContext'
import { showToast } from '@/components/ui/toaster'

const navItems = [
    { name: 'Dashboard', path: '/admin/dashboard', icon: LayoutDashboard },
    { name: 'Home Page', path: '/admin/homepage', icon: Images },
    { name: 'Navigation Tabs', path: '/admin/tabs', icon: PanelTop },
    { name: 'Content', path: '/admin/content', icon: FileText },
    { name: 'Media Library', path: '/admin/media', icon: FolderOpen },
    { name: 'Social Links', path: '/admin/social', icon: Share2 },
    { name: 'Analytics', path: '/admin/analytics', icon: BarChart3 },
    { name: 'Users', path: '/admin/users', icon: Users },
    { name: 'Settings', path: '/admin/settings', icon: Settings },
]

export default function AdminSidebar() {
    const pathname = usePathname()
    const router = useRouter()
    const [isCollapsed, setIsCollapsed] = useState(false)
    const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false)
    const { theme, toggleTheme } = useAdminTheme()

    const handleLogout = async () => {
        try {
            showToast('info', 'Logging out...')
            setTimeout(() => {
                router.push('/admin/login')
            }, 500)
        } catch {
            showToast('error', 'Failed to logout')
        }
    }

    return (
        <>
            {/* Mobile Menu Button */}
            <button
                type="button"
                onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
                className="md:hidden fixed top-4 left-4 z-50 p-2 border-2 admin-button"
                style={{ borderColor: 'var(--admin-border)' }}
                aria-label="Toggle menu"
            >
                {isMobileMenuOpen ? <ChevronLeft size={22} /> : <ChevronRight size={22} />}
            </button>

            {/* Mobile Backdrop */}
            {isMobileMenuOpen && (
                <div
                    className="md:hidden fixed inset-0 bg-black/50 z-30"
                    onClick={() => setIsMobileMenuOpen(false)}
                />
            )}

            <aside
                className={`admin-panel border-r-2 transition-all duration-300 shrink-0 h-full overflow-hidden flex flex-col relative ${
                    isCollapsed ? 'w-18' : 'w-60'
                } ${isMobileMenuOpen ? 'fixed inset-y-0 left-0 z-40' : 'hidden md:flex'}`}
                style={{ borderColor: 'var(--admin-border)' }}
            >
                {/* Header */}
                <div
                    className={`px-4 py-3.5 border-b-2 flex items-center shrink-0 min-h-[64px] ${
                        isCollapsed ? 'justify-center' : 'justify-between'
                    }`}
                    style={{ borderColor: 'var(--admin-border)' }}
                >
                    {!isCollapsed && (
                        <div className="flex items-center gap-2.5 min-w-0">
                            <Image
                                src="/brand-logo.png"
                                alt="Mugabi Arafatih Logo"
                                width={36}
                                height={36}
                                className={`object-contain shrink-0 ${
                                    theme === 'light' ? 'invert' : ''
                                }`}
                                priority
                            />
                            <div className="min-w-0">
                                <h2 className="font-bold text-base uppercase tracking-tight leading-tight truncate">
                                    Admin
                                </h2>
                                <p className="text-[11px] opacity-60 font-medium leading-tight truncate">
                                    Dashboard
                                </p>
                            </div>
                        </div>
                    )}
                    <button
                        type="button"
                        onClick={() => setIsCollapsed(!isCollapsed)}
                        className="p-1.5 border-2 transition-all hover:shadow-[2px_2px_0_var(--admin-border)] focus:outline-none focus-visible:ring-2 shrink-0 cursor-pointer"
                        style={{ borderColor: 'var(--admin-border)' }}
                        aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                        title={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                    >
                        {isCollapsed ? <ChevronRight size={18} /> : <ChevronLeft size={18} />}
                    </button>
                </div>

                {/* Navigation */}
                <nav
                    className="flex-1 min-h-0 px-3 py-3 space-y-1 overflow-y-auto overflow-x-hidden"
                    role="navigation"
                    aria-label="Main navigation"
                >
                    {navItems.map((item) => {
                        const Icon = item.icon
                        const isActive = pathname === item.path

                        return (
                            <Link
                                key={item.path}
                                href={item.path}
                                onClick={() => setIsMobileMenuOpen(false)}
                                className={`flex items-center ${
                                    isCollapsed ? 'justify-center px-2' : 'gap-3 px-3'
                                } py-2 text-sm border-2 transition-all duration-200 font-semibold focus:outline-none focus-visible:ring-2 ${
                                    isActive
                                        ? 'admin-button'
                                        : 'border-transparent hover:border-inherit'
                                }`}
                                style={isActive ? {} : { borderColor: 'transparent' }}
                                title={isCollapsed ? item.name : undefined}
                                aria-current={isActive ? 'page' : undefined}
                            >
                                <Icon size={18} className="shrink-0" aria-hidden="true" />
                                {!isCollapsed && <span className="truncate">{item.name}</span>}
                            </Link>
                        )
                    })}
                </nav>

                {/* Footer Actions */}
                <div
                    className="p-3 border-t-2 space-y-1.5 shrink-0"
                    style={{ borderColor: 'var(--admin-border)' }}
                >
                    <button
                        type="button"
                        onClick={toggleTheme}
                        className={`flex items-center ${
                            isCollapsed ? 'justify-center px-2' : 'gap-3 px-3'
                        } py-2 text-sm border-2 border-transparent hover:border-inherit transition-all duration-200 w-full font-semibold focus:outline-none focus-visible:ring-2 cursor-pointer`}
                        title={
                            isCollapsed
                                ? theme === 'light'
                                    ? 'Switch to Dark Mode'
                                    : 'Switch to Light Mode'
                                : undefined
                        }
                        aria-label={
                            theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'
                        }
                    >
                        {theme === 'light' ? (
                            <Moon size={18} className="shrink-0" aria-hidden="true" />
                        ) : (
                            <Sun size={18} className="shrink-0" aria-hidden="true" />
                        )}
                        {!isCollapsed && (
                            <span className="truncate">
                                {theme === 'light' ? 'Dark Mode' : 'Light Mode'}
                            </span>
                        )}
                    </button>

                    <button
                        type="button"
                        onClick={handleLogout}
                        className={`flex items-center ${
                            isCollapsed ? 'justify-center px-2' : 'gap-3 px-3'
                        } py-2 text-sm border-2 transition-all duration-200 w-full font-semibold hover:bg-red-600 hover:text-white hover:border-red-600 focus:outline-none focus-visible:ring-2 cursor-pointer`}
                        style={{ borderColor: 'var(--admin-border)' }}
                        title={isCollapsed ? 'Logout' : undefined}
                        aria-label="Logout"
                    >
                        <LogOut size={18} className="shrink-0" aria-hidden="true" />
                        {!isCollapsed && <span className="truncate">Logout</span>}
                    </button>
                </div>
            </aside>
        </>
    )
}
