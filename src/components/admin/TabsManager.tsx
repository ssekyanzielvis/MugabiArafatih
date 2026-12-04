'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { showToast } from '@/components/ui/toaster'
import {
    slugifyTabName,
    formatTabHref,
    type SiteTab,
    type TabType,
    type TabLayoutStyle,
    type TabMediaItem,
} from '@/types/tabs.types'
import {
    Plus,
    Edit2,
    Trash2,
    Save,
    X,
    ArrowUp,
    ArrowDown,
    GripVertical,
    ExternalLink,
    Lock,
    FileText,
    Images,
    Link2,
    Upload,
    AlertTriangle,
    RefreshCw,
    Eye,
    EyeOff,
    Copy,
    Globe,
    Columns2,
    AlignCenter,
    SlidersHorizontal,
} from 'lucide-react'

const VALID_MEDIA_TYPES = [
    'image/jpeg',
    'image/png',
    'image/gif',
    'image/webp',
    'image/svg+xml',
    'image/avif',
    'video/mp4',
    'video/webm',
    'video/quicktime',
]
const MAX_MEDIA_SIZE = 50 * 1024 * 1024 // 50MB

interface TabFormState {
    name: string
    slug: string
    tab_type: TabType
    layout_style: TabLayoutStyle
    is_visible: boolean
    position: number
    open_in_new_tab: boolean
    external_url: string
    page_subtitle: string
    page_heading: string
    page_body: string
    cta_label: string
    cta_url: string
    media_items: TabMediaItem[]
    meta_title: string
    meta_description: string
}

const EMPTY_FORM: TabFormState = {
    name: '',
    slug: '',
    tab_type: 'page',
    layout_style: 'two_column',
    is_visible: true,
    position: 4,
    open_in_new_tab: false,
    external_url: '',
    page_subtitle: '',
    page_heading: '',
    page_body: '',
    cta_label: '',
    cta_url: '',
    media_items: [],
    meta_title: '',
    meta_description: '',
}

export default function TabsManager() {
    const supabase = createClient()
    const fileInputRef = useRef<HTMLInputElement>(null)

    const [tabs, setTabs] = useState<SiteTab[]>([])
    const [loading, setLoading] = useState(true)
    const [setupNeeded, setSetupNeeded] = useState(false)

    // Modal / Editor state
    const [isEditorOpen, setIsEditorOpen] = useState(false)
    const [editingTab, setEditingTab] = useState<SiteTab | null>(null)
    const [slugManuallyEdited, setSlugManuallyEdited] = useState(false)
    const [form, setForm] = useState<TabFormState>(EMPTY_FORM)
    const [saving, setSaving] = useState(false)

    // Media upload & add-by-URL inside editor
    const [uploadingMedia, setUploadingMedia] = useState(false)
    const [mediaUrlInput, setMediaUrlInput] = useState('')
    const [mediaCaptionInput, setMediaCaptionInput] = useState('')

    // Reorder state
    const [draggedId, setDraggedId] = useState<string | null>(null)
    const [reordering, setReordering] = useState(false)

    const fetchTabs = useCallback(async () => {
        setLoading(true)
        try {
            const res = await fetch('/api/tabs?all=true', { cache: 'no-store' })
            if (res.ok) {
                const data = await res.json()
                setTabs(Array.isArray(data) ? data : [])
                setSetupNeeded(false)
            } else {
                const err = await res.json().catch(() => ({}))
                if (
                    err?.code === '42P01' ||
                    String(err?.error || '').toLowerCase().includes('does not exist') ||
                    String(err?.error || '').toLowerCase().includes('schema cache')
                ) {
                    setSetupNeeded(true)
                } else {
                    showToast('error', err?.error || 'Failed to load tabs')
                }
            }
        } catch (error) {
            console.error('Failed to fetch tabs:', error)
            showToast('error', 'Failed to load navigation tabs')
        } finally {
            setLoading(false)
        }
    }, [])

    useEffect(() => {
        fetchTabs()
    }, [fetchTabs])

    function openCreateModal() {
        const nextPos = tabs.length > 0 ? Math.max(...tabs.map((t) => t.position ?? 0)) + 1 : 4
        setEditingTab(null)
        setSlugManuallyEdited(false)
        setForm({ ...EMPTY_FORM, position: nextPos })
        setMediaUrlInput('')
        setMediaCaptionInput('')
        setIsEditorOpen(true)
    }

    function openEditModal(tab: SiteTab) {
        if (tab.is_system) return
        setEditingTab(tab)
        setSlugManuallyEdited(true)
        setForm({
            name: tab.name,
            slug: tab.slug,
            tab_type: tab.tab_type,
            layout_style: tab.layout_style,
            is_visible: tab.is_visible,
            position: tab.position ?? 0,
            open_in_new_tab: Boolean(tab.open_in_new_tab),
            external_url: tab.external_url || '',
            page_subtitle: tab.page_subtitle || '',
            page_heading: tab.page_heading || '',
            page_body: tab.page_body || '',
            cta_label: tab.cta_label || '',
            cta_url: tab.cta_url || '',
            media_items: Array.isArray(tab.media_items) ? tab.media_items : [],
            meta_title: tab.meta_title || '',
            meta_description: tab.meta_description || '',
        })
        setMediaUrlInput('')
        setMediaCaptionInput('')
        setIsEditorOpen(true)
    }

    function handleNameChange(value: string) {
        setForm((prev) => ({
            ...prev,
            name: value,
            slug: slugManuallyEdited ? prev.slug : slugifyTabName(value),
        }))
    }

    async function uploadMediaFile(file: File): Promise<TabMediaItem> {
        const isGallery = form.tab_type === 'gallery'
        if (isGallery && !file.type.startsWith('image/')) {
            throw new Error(`"${file.name}" is not an image. Image Gallery tabs support images only.`)
        }
        if (!VALID_MEDIA_TYPES.includes(file.type)) {
            throw new Error(`Unsupported file type (${file.type || 'unknown'}).`)
        }
        if (file.size > MAX_MEDIA_SIZE) {
            throw new Error(`"${file.name}" exceeds the 50MB limit.`)
        }

        const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg'
        const uniqueName = `${Math.random().toString(36).substring(2)}-${Date.now()}.${ext}`
        const mediaType: 'image' | 'video' = file.type.startsWith('video/') ? 'video' : 'image'
        const cleanLabel = file.name.replace(/\.[^/.]+$/, '').replace(/[-_]+/g, ' ')

        // Primary bucket: tab-media, fallbacks: homepage-images (images), home-media
        const bucketsToTry: { bucket: string; path: string }[] = [
            { bucket: 'tab-media', path: uniqueName },
            ...(mediaType === 'image' ? [{ bucket: 'homepage-images', path: `tabs/${uniqueName}` }] : []),
            { bucket: 'home-media', path: `tabs/${uniqueName}` },
        ]

        let lastErrorMessage = 'Storage upload failed'
        for (const target of bucketsToTry) {
            const { error } = await supabase.storage
                .from(target.bucket)
                .upload(target.path, file, { upsert: false })

            if (!error) {
                const { data: { publicUrl } } = supabase.storage
                    .from(target.bucket)
                    .getPublicUrl(target.path)

                return {
                    id: `media-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
                    url: publicUrl,
                    storage_path: `${target.bucket}:${target.path}`,
                    type: mediaType,
                    caption: cleanLabel,
                    alt_text: cleanLabel,
                    link_url: null,
                }
            }
            lastErrorMessage = error.message
        }

        throw new Error(lastErrorMessage)
    }

    async function handleMediaUpload(files: FileList | null) {
        if (!files || files.length === 0) return
        setUploadingMedia(true)
        const uploaded: TabMediaItem[] = []
        try {
            for (const file of Array.from(files)) {
                try {
                    const item = await uploadMediaFile(file)
                    uploaded.push(item)
                } catch (err: unknown) {
                    const msg = err instanceof Error ? err.message : 'Upload failed'
                    showToast('error', msg)
                }
            }
            if (uploaded.length > 0) {
                setForm((prev) => ({
                    ...prev,
                    media_items: [...prev.media_items, ...uploaded],
                }))
                showToast('success', `${uploaded.length} file${uploaded.length > 1 ? 's' : ''} added!`)
            }
        } finally {
            setUploadingMedia(false)
            if (fileInputRef.current) fileInputRef.current.value = ''
        }
    }

    function handleAddMediaByUrl() {
        const trimmedUrl = mediaUrlInput.trim()
        if (!trimmedUrl) {
            showToast('error', 'Please enter a valid media URL')
            return
        }
        const isVideo = /\.(mp4|webm|mov)(\?.*)?$/i.test(trimmedUrl)
        if (form.tab_type === 'gallery' && isVideo) {
            showToast('error', 'Image Gallery tabs only accept image URLs')
            return
        }
        const newItem: TabMediaItem = {
            id: `media-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
            url: trimmedUrl,
            storage_path: null,
            type: isVideo ? 'video' : 'image',
            caption: mediaCaptionInput.trim() || null,
            alt_text: mediaCaptionInput.trim() || null,
            link_url: null,
        }
        setForm((prev) => ({
            ...prev,
            media_items: [...prev.media_items, newItem],
        }))
        setMediaUrlInput('')
        setMediaCaptionInput('')
    }

    function moveFormMedia(index: number, direction: -1 | 1) {
        const target = index + direction
        if (target < 0 || target >= form.media_items.length) return
        const next = [...form.media_items]
        const [item] = next.splice(index, 1)
        next.splice(target, 0, item)
        setForm((prev) => ({ ...prev, media_items: next }))
    }

    function updateFormMediaField(
        index: number,
        field: 'caption' | 'link_url',
        value: string
    ) {
        setForm((prev) => ({
            ...prev,
            media_items: prev.media_items.map((item, i) =>
                i === index
                    ? {
                          ...item,
                          [field]: value,
                          ...(field === 'caption' ? { alt_text: value } : {}),
                      }
                    : item
            ),
        }))
    }

    function removeFormMedia(index: number) {
        setForm((prev) => ({
            ...prev,
            media_items: prev.media_items.filter((_, i) => i !== index),
        }))
    }

    async function handleSaveTab(e: React.FormEvent) {
        e.preventDefault()
        if (!form.name.trim()) {
            showToast('error', 'Tab name is required')
            return
        }
        if (form.tab_type === 'external_link' && !form.external_url.trim()) {
            showToast('error', 'Target URL is required for External Link tabs')
            return
        }

        setSaving(true)
        try {
            const payload = {
                ...(editingTab ? { id: editingTab.id } : {}),
                name: form.name.trim(),
                slug: form.slug.trim() || slugifyTabName(form.name),
                tab_type: form.tab_type,
                layout_style: form.tab_type === 'gallery' ? 'gallery' : form.layout_style,
                is_visible: form.is_visible,
                position: Number(form.position) || 0,
                open_in_new_tab: form.open_in_new_tab,
                external_url: form.tab_type === 'external_link' ? form.external_url.trim() : null,
                page_subtitle: form.page_subtitle.trim() || null,
                page_heading: form.page_heading.trim() || null,
                page_body: form.page_body.trim() || null,
                cta_label: form.cta_label.trim() || null,
                cta_url: form.cta_url.trim() || null,
                media_items: form.media_items,
                meta_title: form.meta_title.trim() || null,
                meta_description: form.meta_description.trim() || null,
            }

            const res = await fetch('/api/tabs', {
                method: editingTab ? 'PUT' : 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
            })

            const data = await res.json().catch(() => ({}))
            if (!res.ok) {
                throw new Error(data.error || 'Failed to save tab')
            }

            showToast(
                'success',
                editingTab
                    ? `Tab "${form.name.trim()}" updated successfully!`
                    : `Tab "${form.name.trim()}" created successfully!`
            )
            setIsEditorOpen(false)
            await fetchTabs()
        } catch (error: unknown) {
            const msg = error instanceof Error ? error.message : 'Failed to save tab'
            showToast('error', msg)
        } finally {
            setSaving(false)
        }
    }

    async function handleToggleVisibility(tab: SiteTab) {
        const nextVisible = !tab.is_visible
        setTabs((prev) =>
            prev.map((t) => (t.id === tab.id ? { ...t, is_visible: nextVisible } : t))
        )

        try {
            const res = await fetch('/api/tabs', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    id: tab.id,
                    is_visible: nextVisible,
                }),
            })

            if (!res.ok) {
                const err = await res.json().catch(() => ({}))
                throw new Error(err.error || 'Failed to update visibility')
            }

            showToast(
                'success',
                nextVisible
                    ? `"${tab.name}" is now visible to visitors`
                    : `"${tab.name}" is now hidden from visitors`
            )
        } catch (error: unknown) {
            const msg = error instanceof Error ? error.message : 'Failed to update visibility'
            showToast('error', msg)
            await fetchTabs()
        }
    }

    async function handleDuplicateTab(tab: SiteTab) {
        if (tab.is_system) return
        const copySlug = `${tab.slug}-copy-${Date.now().toString().slice(-4)}`
        try {
            const res = await fetch('/api/tabs', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    name: `${tab.name} (Copy)`,
                    slug: copySlug,
                    tab_type: tab.tab_type,
                    layout_style: tab.layout_style,
                    is_visible: false, // Start duplicated tab hidden so admin can review first
                    open_in_new_tab: tab.open_in_new_tab,
                    external_url: tab.external_url,
                    page_subtitle: tab.page_subtitle,
                    page_heading: tab.page_heading,
                    page_body: tab.page_body,
                    cta_label: tab.cta_label,
                    cta_url: tab.cta_url,
                    media_items: (tab.media_items || []).map((m) => ({
                        ...m,
                        storage_path: null, // Do not share storage path with original
                    })),
                    meta_title: tab.meta_title,
                    meta_description: tab.meta_description,
                }),
            })
            if (!res.ok) {
                const err = await res.json().catch(() => ({}))
                throw new Error(err.error || 'Failed to duplicate tab')
            }
            showToast('success', 'Tab duplicated as hidden draft!')
            await fetchTabs()
        } catch (error: unknown) {
            const msg = error instanceof Error ? error.message : 'Failed to duplicate tab'
            showToast('error', msg)
        }
    }

    async function handleDeleteTab(tab: SiteTab) {
        if (tab.is_system) return
        if (!confirm(`Delete custom tab "${tab.name}"? This will permanently remove the tab and its page.`)) {
            return
        }
        try {
            const res = await fetch(`/api/tabs?id=${encodeURIComponent(tab.id)}`, {
                method: 'DELETE',
            })
            if (!res.ok) {
                const err = await res.json().catch(() => ({}))
                throw new Error(err.error || 'Failed to delete tab')
            }
            showToast('success', `Tab "${tab.name}" deleted!`)
            await fetchTabs()
        } catch (error: unknown) {
            const msg = error instanceof Error ? error.message : 'Failed to delete tab'
            showToast('error', msg)
        }
    }

    async function persistTabOrder(reordered: SiteTab[]) {
        setTabs(reordered.map((t, idx) => ({ ...t, position: idx })))
        setReordering(true)
        try {
            const res = await fetch('/api/tabs', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    reorder: reordered.map((t, idx) => ({ id: t.id, position: idx })),
                }),
            })
            if (!res.ok) throw new Error('Failed to save tab order')
            showToast('success', 'Navigation order updated!')
        } catch {
            showToast('error', 'Failed to update navigation order')
            await fetchTabs()
        } finally {
            setReordering(false)
        }
    }

    function moveTab(index: number, targetIndex: number) {
        if (targetIndex < 0 || targetIndex >= tabs.length || index === targetIndex) return
        const next = [...tabs]
        const [moved] = next.splice(index, 1)
        next.splice(targetIndex, 0, moved)
        persistTabOrder(next)
    }

    function handleDropTab(targetId: string) {
        if (!draggedId || draggedId === targetId) {
            setDraggedId(null)
            return
        }
        const fromIdx = tabs.findIndex((t) => t.id === draggedId)
        const toIdx = tabs.findIndex((t) => t.id === targetId)
        setDraggedId(null)
        if (fromIdx === -1 || toIdx === -1) return
        moveTab(fromIdx, toIdx)
    }

    const visibleTabs = tabs.filter((t) => t.is_visible)
    const hiddenTabs = tabs.filter((t) => !t.is_visible)
    const customTabs = tabs.filter((t) => !t.is_system)

    const getTabTypeMeta = (tab: SiteTab) => {
        if (tab.is_system) {
            return { label: 'Built-in Tab', icon: Lock }
        }
        if (tab.tab_type === 'gallery') {
            return { label: 'Image Gallery', icon: Images }
        }
        if (tab.tab_type === 'external_link') {
            return { label: 'External Link', icon: Link2 }
        }
        return { label: 'Content Page', icon: FileText }
    }

    return (
        <div className="space-y-8 max-w-7xl">
            {/* Page Header */}
            <div
                className="pb-6 border-b-2 flex flex-col md:flex-row md:items-center md:justify-between gap-4"
                style={{ borderColor: 'var(--admin-border)' }}
            >
                <div>
                    <h1 className="text-3xl md:text-4xl font-bold uppercase tracking-tight">
                        Navigation Tabs
                    </h1>
                    <p className="mt-2 font-medium opacity-70">
                        Create new website tabs, define their attributes and content, and control visitor visibility across all tabs
                    </p>
                </div>

                <button
                    type="button"
                    onClick={openCreateModal}
                    disabled={setupNeeded}
                    className="admin-button px-6 py-3 text-sm font-bold uppercase tracking-wider inline-flex items-center gap-2 self-start md:self-auto disabled:opacity-40"
                >
                    <Plus size={18} />
                    <span>Create New Tab</span>
                </button>
            </div>

            {/* Setup Required Banner */}
            {setupNeeded && (
                <div className="p-5 border-2 border-amber-500 bg-amber-500/10 space-y-2">
                    <div className="flex items-center gap-2 font-bold uppercase text-sm text-amber-600 dark:text-amber-400">
                        <AlertTriangle size={18} />
                        <span>Database Migration Required</span>
                    </div>
                    <p className="text-sm opacity-90">
                        The <code className="font-mono font-bold">site_tabs</code> table was not found in Supabase.
                        Please run <code className="font-mono font-bold">site-tabs-setup.sql</code> in your Supabase SQL Editor, then click Refresh.
                    </p>
                    <button
                        type="button"
                        onClick={fetchTabs}
                        className="mt-2 border-2 px-4 py-1.5 text-xs font-bold uppercase inline-flex items-center gap-2 cursor-pointer"
                        style={{ borderColor: 'var(--admin-border)' }}
                    >
                        <RefreshCw size={14} />
                        <span>Refresh Status</span>
                    </button>
                </div>
            )}

            {/* Stats Overview */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="border-2 p-5" style={{ borderColor: 'var(--admin-border)' }}>
                    <p className="text-xs font-bold uppercase opacity-60 tracking-wider">Total Tabs</p>
                    <p className="text-3xl font-bold mt-2">{tabs.length}</p>
                </div>
                <div className="border-2 p-5" style={{ borderColor: 'var(--admin-border)' }}>
                    <p className="text-xs font-bold uppercase opacity-60 tracking-wider">Visible to Visitors</p>
                    <p className="text-3xl font-bold mt-2 text-green-600 dark:text-green-400">
                        {visibleTabs.length}
                    </p>
                </div>
                <div className="border-2 p-5" style={{ borderColor: 'var(--admin-border)' }}>
                    <p className="text-xs font-bold uppercase opacity-60 tracking-wider">Hidden Tabs</p>
                    <p className="text-3xl font-bold mt-2 opacity-70">{hiddenTabs.length}</p>
                </div>
                <div className="border-2 p-5" style={{ borderColor: 'var(--admin-border)' }}>
                    <p className="text-xs font-bold uppercase opacity-60 tracking-wider">Custom Tabs</p>
                    <p className="text-3xl font-bold mt-2">{customTabs.length}</p>
                </div>
            </div>

            {/* Live Visitor Navbar Preview */}
            <div className="border-2 p-6 space-y-4" style={{ borderColor: 'var(--admin-border)' }}>
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                    <div>
                        <h2 className="text-base font-bold uppercase tracking-wider flex items-center gap-2">
                            <Globe size={17} />
                            <span>Live Visitor Navigation Preview</span>
                        </h2>
                        <p className="text-xs opacity-65 mt-0.5">
                            Visitors currently see these {visibleTabs.length} tab{visibleTabs.length !== 1 ? 's' : ''} in this exact order
                        </p>
                    </div>
                    <Link
                        href="/"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs font-bold uppercase underline inline-flex items-center gap-1 opacity-80 hover:opacity-100"
                    >
                        <span>Open Website</span>
                        <ExternalLink size={13} />
                    </Link>
                </div>

                <div className="bg-black text-white px-6 py-4 flex items-center justify-between gap-4 overflow-x-auto border-2 border-neutral-800">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                        src="/brand-logo.png"
                        alt="Mugabi Arafatih Logo"
                        className="w-8 h-8 object-contain shrink-0"
                    />
                    <div className="flex items-center gap-2 sm:gap-3">
                        {visibleTabs.length === 0 ? (
                            <span className="text-xs italic opacity-50">
                                All tabs are currently hidden from visitors
                            </span>
                        ) : (
                            visibleTabs.map((tab, idx) => (
                                <span
                                    key={tab.id}
                                    className={`px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap ${
                                        idx === 0
                                            ? 'bg-white text-black'
                                            : 'text-white/90'
                                    }`}
                                >
                                    {tab.name}
                                    {tab.tab_type === 'external_link' && (
                                        <ExternalLink size={10} className="inline ml-1 opacity-70" />
                                    )}
                                </span>
                            ))
                        )}
                    </div>
                </div>
            </div>

            {/* Tabs Management List */}
            <div className="border-2 p-6 space-y-5" style={{ borderColor: 'var(--admin-border)' }}>
                <div>
                    <h2 className="text-xl font-bold uppercase tracking-tight">
                        All Tabs ({tabs.length})
                    </h2>
                    <p className="text-xs opacity-65 mt-1">
                        Toggle visibility for any built-in or custom tab, drag rows or use arrows to reorder the navigation bar. Built-in tabs remain untouched and protected from deletion.
                    </p>
                </div>

                {loading ? (
                    <div className="text-center py-12 opacity-60 font-bold uppercase text-sm tracking-widest">
                        Loading Navigation Tabs...
                    </div>
                ) : tabs.length === 0 ? (
                    <div
                        className="text-center py-12 border-2 border-dashed opacity-60"
                        style={{ borderColor: 'var(--admin-border)' }}
                    >
                        <p className="font-bold uppercase text-sm">No tabs configured</p>
                    </div>
                ) : (
                    <div className="space-y-3">
                        {tabs.map((tab, idx) => {
                            const typeMeta = getTabTypeMeta(tab)
                            const TypeIcon = typeMeta.icon
                            const href = formatTabHref(tab)

                            return (
                                <div
                                    key={tab.id}
                                    draggable={!reordering}
                                    onDragStart={() => setDraggedId(tab.id)}
                                    onDragOver={(e) => e.preventDefault()}
                                    onDrop={() => handleDropTab(tab.id)}
                                    className={`border-2 p-4 md:p-5 flex flex-col lg:flex-row lg:items-center gap-4 transition-all border-l-8 ${
                                        tab.is_visible
                                            ? 'border-l-green-500'
                                            : 'border-l-gray-400 opacity-70'
                                    } ${draggedId === tab.id ? 'opacity-40' : ''}`}
                                    style={{
                                        borderTopColor: 'var(--admin-border)',
                                        borderRightColor: 'var(--admin-border)',
                                        borderBottomColor: 'var(--admin-border)',
                                    }}
                                >
                                    {/* Drag Handle + Position */}
                                    <div className="flex items-center gap-3 shrink-0">
                                        <div
                                            className="cursor-grab active:cursor-grabbing opacity-50 hover:opacity-100"
                                            title="Drag to reorder"
                                        >
                                            <GripVertical size={18} />
                                        </div>
                                        <span
                                            className="px-2.5 py-1 border-2 font-mono text-xs font-bold"
                                            style={{ borderColor: 'var(--admin-border)' }}
                                        >
                                            #{idx + 1}
                                        </span>
                                    </div>

                                    {/* Tab Info */}
                                    <div className="flex-1 min-w-0 space-y-1.5">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <h3 className="font-bold text-base tracking-tight">
                                                {tab.name}
                                            </h3>
                                            <span
                                                className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 border font-bold uppercase tracking-wider"
                                                style={{ borderColor: 'var(--admin-border)' }}
                                            >
                                                <TypeIcon size={11} />
                                                <span>{typeMeta.label}</span>
                                            </span>
                                            <span
                                                className={`text-[10px] px-2 py-0.5 font-bold uppercase tracking-wider ${
                                                    tab.is_visible
                                                        ? 'bg-green-600 text-white'
                                                        : 'bg-gray-500 text-white'
                                                }`}
                                            >
                                                {tab.is_visible ? 'Visible' : 'Hidden'}
                                            </span>
                                        </div>

                                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs opacity-70 font-mono">
                                            <span className="truncate max-w-md">
                                                {tab.tab_type === 'external_link'
                                                    ? `URL: ${tab.external_url}`
                                                    : `Route: ${tab.path}`}
                                            </span>
                                            {!tab.is_system && tab.tab_type === 'page' && (
                                                <span>
                                                    Layout: {tab.layout_style === 'centered' ? 'Centered' : 'Two-Column'}
                                                </span>
                                            )}
                                            {!tab.is_system && tab.media_items?.length > 0 && (
                                                <span>
                                                    Media: {tab.media_items.length} item{tab.media_items.length !== 1 ? 's' : ''}
                                                </span>
                                            )}
                                        </div>
                                    </div>

                                    {/* Visibility Switch + Reorder + Actions */}
                                    <div className="flex flex-wrap items-center gap-3 shrink-0">
                                        {/* Visitor Visibility Toggle */}
                                        <div className="flex items-center gap-2 pr-2 border-r" style={{ borderColor: 'var(--admin-border)' }}>
                                            <span className="text-[11px] font-bold uppercase opacity-75">
                                                {tab.is_visible ? (
                                                    <span className="inline-flex items-center gap-1">
                                                        <Eye size={13} /> Shown
                                                    </span>
                                                ) : (
                                                    <span className="inline-flex items-center gap-1">
                                                        <EyeOff size={13} /> Hidden
                                                    </span>
                                                )}
                                            </span>
                                            <button
                                                type="button"
                                                role="switch"
                                                aria-checked={tab.is_visible}
                                                aria-label={`Toggle visibility for ${tab.name}`}
                                                onClick={() => handleToggleVisibility(tab)}
                                                className={`relative w-12 h-6 rounded-full transition-colors cursor-pointer border-2 ${
                                                    tab.is_visible
                                                        ? 'bg-green-600 border-green-600'
                                                        : 'bg-gray-400 border-gray-400'
                                                }`}
                                            >
                                                <span
                                                    className={`block w-4 h-4 rounded-full bg-white transition-transform ${
                                                        tab.is_visible ? 'translate-x-6' : 'translate-x-0.5'
                                                    }`}
                                                />
                                            </button>
                                        </div>

                                        {/* Order Arrows */}
                                        <div className="flex items-center gap-1">
                                            <button
                                                type="button"
                                                onClick={() => moveTab(idx, idx - 1)}
                                                disabled={idx === 0 || reordering}
                                                className="p-2 border-2 disabled:opacity-30 hover:opacity-75 cursor-pointer disabled:cursor-not-allowed"
                                                style={{ borderColor: 'var(--admin-border)' }}
                                                title="Move left / up"
                                            >
                                                <ArrowUp size={14} />
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => moveTab(idx, idx + 1)}
                                                disabled={idx === tabs.length - 1 || reordering}
                                                className="p-2 border-2 disabled:opacity-30 hover:opacity-75 cursor-pointer disabled:cursor-not-allowed"
                                                style={{ borderColor: 'var(--admin-border)' }}
                                                title="Move right / down"
                                            >
                                                <ArrowDown size={14} />
                                            </button>
                                        </div>

                                        {/* Tab-specific Actions */}
                                        {tab.is_system ? (
                                            <Link
                                                href={tab.slug === 'home' ? '/admin/homepage' : '/admin/content'}
                                                className="border-2 px-3 py-2 text-xs font-bold uppercase inline-flex items-center gap-1.5 hover:opacity-75"
                                                style={{ borderColor: 'var(--admin-border)' }}
                                                title="Manage existing page content"
                                            >
                                                <SlidersHorizontal size={13} />
                                                <span>Manage Content</span>
                                            </Link>
                                        ) : (
                                            <div className="flex items-center gap-1.5">
                                                {tab.is_visible && (
                                                    <a
                                                        href={href}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="p-2 border-2 hover:opacity-75"
                                                        style={{ borderColor: 'var(--admin-border)' }}
                                                        title="Open live page"
                                                    >
                                                        <ExternalLink size={14} />
                                                    </a>
                                                )}
                                                <button
                                                    type="button"
                                                    onClick={() => openEditModal(tab)}
                                                    className="p-2 border-2 hover:opacity-75 cursor-pointer"
                                                    style={{ borderColor: 'var(--admin-border)' }}
                                                    title="Edit tab attributes and content"
                                                >
                                                    <Edit2 size={14} />
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => handleDuplicateTab(tab)}
                                                    className="p-2 border-2 hover:opacity-75 cursor-pointer"
                                                    style={{ borderColor: 'var(--admin-border)' }}
                                                    title="Duplicate tab"
                                                >
                                                    <Copy size={14} />
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => handleDeleteTab(tab)}
                                                    className="p-2 border-2 border-red-500 text-red-500 hover:bg-red-500 hover:text-white transition-colors cursor-pointer"
                                                    title="Delete custom tab"
                                                >
                                                    <Trash2 size={14} />
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            )
                        })}
                    </div>
                )}
            </div>

            {/* CREATE / EDIT CUSTOM TAB MODAL */}
            {isEditorOpen && (
                <div
                    className="fixed inset-0 bg-black/80 z-50 flex items-center justify-center p-4"
                    onClick={() => setIsEditorOpen(false)}
                >
                    <div
                        className="max-w-3xl w-full admin-panel border-2 max-h-[92vh] flex flex-col overflow-hidden"
                        style={{ borderColor: 'var(--admin-border)' }}
                        onClick={(e) => e.stopPropagation()}
                    >
                        {/* Modal Header */}
                        <div
                            className="px-6 py-4 border-b-2 flex items-center justify-between shrink-0"
                            style={{ borderColor: 'var(--admin-border)' }}
                        >
                            <div>
                                <h3 className="text-xl font-bold uppercase tracking-tight">
                                    {editingTab ? `Edit Tab: ${editingTab.name}` : 'Create New Navigation Tab'}
                                </h3>
                                <p className="text-xs opacity-65 mt-0.5">
                                    Configure tab identity, type, layout, visibility, and content attributes
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setIsEditorOpen(false)}
                                className="p-1.5 hover:opacity-70 cursor-pointer"
                            >
                                <X size={22} />
                            </button>
                        </div>

                        {/* Modal Form Body */}
                        <form onSubmit={handleSaveTab} className="overflow-y-auto p-6 space-y-8">
                            {/* 1. TAB IDENTITY & TYPE */}
                            <div className="space-y-5">
                                <h4 className="text-sm font-bold uppercase tracking-widest border-b pb-2 opacity-80" style={{ borderColor: 'var(--admin-border)' }}>
                                    1. Tab Identity &amp; Navigation Attributes
                                </h4>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-xs font-bold uppercase mb-1.5 opacity-80">
                                            Tab Name *
                                        </label>
                                        <input
                                            type="text"
                                            required
                                            value={form.name}
                                            onChange={(e) => handleNameChange(e.target.value)}
                                            placeholder="e.g. Events, Gallery, Omweso, Shop"
                                            className="w-full px-3.5 py-2.5 border-2 bg-transparent text-sm font-medium"
                                            style={{ borderColor: 'var(--admin-border)' }}
                                        />
                                    </div>

                                    <div>
                                        <label className="block text-xs font-bold uppercase mb-1.5 opacity-80">
                                            URL Slug *
                                        </label>
                                        <div className="flex items-center border-2" style={{ borderColor: 'var(--admin-border)' }}>
                                            <span className="px-3 py-2.5 text-xs font-mono opacity-60 border-r" style={{ borderColor: 'var(--admin-border)' }}>
                                                /
                                            </span>
                                            <input
                                                type="text"
                                                required
                                                value={form.slug}
                                                onChange={(e) => {
                                                    setSlugManuallyEdited(true)
                                                    setForm({ ...form, slug: slugifyTabName(e.target.value) })
                                                }}
                                                placeholder="events"
                                                className="w-full px-3 py-2.5 bg-transparent text-sm font-mono focus:outline-none"
                                            />
                                        </div>
                                    </div>
                                </div>

                                {/* Tab Type Selector Cards */}
                                <div className="space-y-2">
                                    <label className="block text-xs font-bold uppercase opacity-80">
                                        Tab Type
                                    </label>
                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                        {(
                                            [
                                                {
                                                    id: 'page',
                                                    label: 'Content Page',
                                                    desc: 'Heading, text, media & optional button',
                                                    icon: FileText,
                                                },
                                                {
                                                    id: 'gallery',
                                                    label: 'Image Gallery',
                                                    desc: 'Vertical zero-gap image stack (like Home)',
                                                    icon: Images,
                                                },
                                                {
                                                    id: 'external_link',
                                                    label: 'External Link',
                                                    desc: 'Links directly to an external URL',
                                                    icon: Link2,
                                                },
                                            ] as const
                                        ).map((option) => {
                                            const Icon = option.icon
                                            const selected = form.tab_type === option.id
                                            return (
                                                <button
                                                    key={option.id}
                                                    type="button"
                                                    onClick={() =>
                                                        setForm((prev) => ({
                                                            ...prev,
                                                            tab_type: option.id,
                                                            layout_style:
                                                                option.id === 'gallery'
                                                                    ? 'gallery'
                                                                    : prev.layout_style === 'gallery'
                                                                        ? 'two_column'
                                                                        : prev.layout_style,
                                                            open_in_new_tab:
                                                                option.id === 'external_link' ? true : prev.open_in_new_tab,
                                                        }))
                                                    }
                                                    className={`p-3.5 border-2 text-left transition-all cursor-pointer ${
                                                        selected
                                                            ? 'opacity-100 shadow-[3px_3px_0_var(--admin-border)]'
                                                            : 'opacity-55 hover:opacity-90'
                                                    }`}
                                                    style={{ borderColor: 'var(--admin-border)' }}
                                                >
                                                    <Icon size={18} className="mb-2" />
                                                    <p className="font-bold text-xs uppercase">{option.label}</p>
                                                    <p className="text-[11px] opacity-70 mt-0.5">{option.desc}</p>
                                                </button>
                                            )
                                        })}
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
                                    <div>
                                        <label className="block text-xs font-bold uppercase mb-1.5 opacity-80">
                                            Display Order (Position)
                                        </label>
                                        <input
                                            type="number"
                                            min={0}
                                            value={form.position}
                                            onChange={(e) =>
                                                setForm({
                                                    ...form,
                                                    position: parseInt(e.target.value, 10) || 0,
                                                })
                                            }
                                            className="w-full px-3.5 py-2.5 border-2 bg-transparent text-sm"
                                            style={{ borderColor: 'var(--admin-border)' }}
                                        />
                                    </div>

                                    <div className="pt-4 sm:pt-5">
                                        <label className="flex items-center gap-3 cursor-pointer">
                                            <input
                                                type="checkbox"
                                                checked={form.is_visible}
                                                onChange={(e) =>
                                                    setForm({ ...form, is_visible: e.target.checked })
                                                }
                                                className="w-4 h-4 cursor-pointer"
                                            />
                                            <span className="text-xs font-bold uppercase">
                                                Visible to Website Visitors
                                            </span>
                                        </label>
                                    </div>
                                </div>
                            </div>

                            {/* 2. DESTINATION OR PAGE CONTENT */}
                            {form.tab_type === 'external_link' ? (
                                <div className="space-y-4">
                                    <h4 className="text-sm font-bold uppercase tracking-widest border-b pb-2 opacity-80" style={{ borderColor: 'var(--admin-border)' }}>
                                        2. External Link Destination
                                    </h4>
                                    <div>
                                        <label className="block text-xs font-bold uppercase mb-1.5 opacity-80">
                                            Target URL *
                                        </label>
                                        <input
                                            type="text"
                                            required
                                            value={form.external_url}
                                            onChange={(e) =>
                                                setForm({ ...form, external_url: e.target.value })
                                            }
                                            placeholder="https://example.com or https://wa.me/..."
                                            className="w-full px-3.5 py-2.5 border-2 bg-transparent text-sm font-mono"
                                            style={{ borderColor: 'var(--admin-border)' }}
                                        />
                                    </div>
                                    <label className="flex items-center gap-3 cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={form.open_in_new_tab}
                                            onChange={(e) =>
                                                setForm({ ...form, open_in_new_tab: e.target.checked })
                                            }
                                            className="w-4 h-4 cursor-pointer"
                                        />
                                        <span className="text-xs font-bold uppercase">
                                            Open link in a new browser tab
                                        </span>
                                    </label>
                                </div>
                            ) : (
                                <div className="space-y-5">
                                    <h4 className="text-sm font-bold uppercase tracking-widest border-b pb-2 opacity-80" style={{ borderColor: 'var(--admin-border)' }}>
                                        2. {form.tab_type === 'gallery' ? 'Gallery Images' : 'Page Content & Layout'}
                                    </h4>

                                    {form.tab_type === 'page' && (
                                        <>
                                            {/* Layout Style */}
                                            <div className="space-y-2">
                                                <label className="block text-xs font-bold uppercase opacity-80">
                                                    Page Layout Style
                                                </label>
                                                <div className="grid grid-cols-2 gap-3">
                                                    {(
                                                        [
                                                            {
                                                                id: 'two_column',
                                                                label: 'Two-Column',
                                                                desc: 'Media on left, text on right (matches About / Kinsmen)',
                                                                icon: Columns2,
                                                            },
                                                            {
                                                                id: 'centered',
                                                                label: 'Centered Editorial',
                                                                desc: 'Single centered column with media below text',
                                                                icon: AlignCenter,
                                                            },
                                                        ] as const
                                                    ).map((layout) => {
                                                        const Icon = layout.icon
                                                        const selected = form.layout_style === layout.id
                                                        return (
                                                            <button
                                                                key={layout.id}
                                                                type="button"
                                                                onClick={() =>
                                                                    setForm({ ...form, layout_style: layout.id })
                                                                }
                                                                className={`p-3 border-2 text-left cursor-pointer transition-all ${
                                                                    selected
                                                                        ? 'opacity-100 shadow-[3px_3px_0_var(--admin-border)]'
                                                                        : 'opacity-55 hover:opacity-90'
                                                                }`}
                                                                style={{ borderColor: 'var(--admin-border)' }}
                                                            >
                                                                <div className="flex items-center gap-2 font-bold text-xs uppercase">
                                                                    <Icon size={15} />
                                                                    <span>{layout.label}</span>
                                                                </div>
                                                                <p className="text-[11px] opacity-70 mt-1">
                                                                    {layout.desc}
                                                                </p>
                                                            </button>
                                                        )
                                                    })}
                                                </div>
                                            </div>

                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                                <div>
                                                    <label className="block text-xs font-bold uppercase mb-1.5 opacity-80">
                                                        Subtitle / Eyebrow (Optional)
                                                    </label>
                                                    <input
                                                        type="text"
                                                        value={form.page_subtitle}
                                                        onChange={(e) =>
                                                            setForm({ ...form, page_subtitle: e.target.value })
                                                        }
                                                        placeholder="e.g. Upcoming Event"
                                                        className="w-full px-3.5 py-2.5 border-2 bg-transparent text-sm"
                                                        style={{ borderColor: 'var(--admin-border)' }}
                                                    />
                                                </div>
                                                <div>
                                                    <label className="block text-xs font-bold uppercase mb-1.5 opacity-80">
                                                        Page Heading (Defaults to Tab Name)
                                                    </label>
                                                    <input
                                                        type="text"
                                                        value={form.page_heading}
                                                        onChange={(e) =>
                                                            setForm({ ...form, page_heading: e.target.value })
                                                        }
                                                        placeholder={form.name || 'Page main title'}
                                                        className="w-full px-3.5 py-2.5 border-2 bg-transparent text-sm"
                                                        style={{ borderColor: 'var(--admin-border)' }}
                                                    />
                                                </div>
                                            </div>

                                            <div>
                                                <label className="block text-xs font-bold uppercase mb-1.5 opacity-80">
                                                    Body Description / Content
                                                </label>
                                                <textarea
                                                    rows={5}
                                                    value={form.page_body}
                                                    onChange={(e) =>
                                                        setForm({ ...form, page_body: e.target.value })
                                                    }
                                                    placeholder="Write the main text content for this tab..."
                                                    className="w-full px-3.5 py-2.5 border-2 bg-transparent text-sm"
                                                    style={{ borderColor: 'var(--admin-border)' }}
                                                />
                                            </div>

                                            {/* Optional Call-To-Action Button */}
                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                                <div>
                                                    <label className="block text-xs font-bold uppercase mb-1.5 opacity-80">
                                                        Action Button Label (Optional)
                                                    </label>
                                                    <input
                                                        type="text"
                                                        value={form.cta_label}
                                                        onChange={(e) =>
                                                            setForm({ ...form, cta_label: e.target.value })
                                                        }
                                                        placeholder="e.g. Register Now"
                                                        className="w-full px-3.5 py-2.5 border-2 bg-transparent text-sm"
                                                        style={{ borderColor: 'var(--admin-border)' }}
                                                    />
                                                </div>
                                                <div>
                                                    <label className="block text-xs font-bold uppercase mb-1.5 opacity-80">
                                                        Action Button Link URL
                                                    </label>
                                                    <input
                                                        type="text"
                                                        value={form.cta_url}
                                                        onChange={(e) =>
                                                            setForm({ ...form, cta_url: e.target.value })
                                                        }
                                                        placeholder="https://... or /collaborate"
                                                        className="w-full px-3.5 py-2.5 border-2 bg-transparent text-sm font-mono"
                                                        style={{ borderColor: 'var(--admin-border)' }}
                                                    />
                                                </div>
                                            </div>
                                        </>
                                    )}

                                    {/* Media Uploader & List (shared by both Content Page and Image Gallery tabs) */}
                                    <div className="space-y-3">
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <label className="block text-xs font-bold uppercase opacity-80">
                                                {form.tab_type === 'gallery'
                                                    ? `Gallery Images (${form.media_items.length})`
                                                    : `Page Media — Images / Videos (${form.media_items.length})`}
                                            </label>
                                            <input
                                                ref={fileInputRef}
                                                type="file"
                                                accept={form.tab_type === 'gallery' ? 'image/*' : 'image/*,video/*'}
                                                multiple
                                                onChange={(e) => handleMediaUpload(e.target.files)}
                                                className="hidden"
                                            />
                                            <button
                                                type="button"
                                                disabled={uploadingMedia}
                                                onClick={() => fileInputRef.current?.click()}
                                                className="border-2 px-3.5 py-1.5 text-xs font-bold uppercase inline-flex items-center gap-1.5 hover:opacity-75 cursor-pointer disabled:opacity-50"
                                                style={{ borderColor: 'var(--admin-border)' }}
                                            >
                                                <Upload size={14} />
                                                <span>
                                                    {uploadingMedia ? 'Uploading...' : 'Upload File(s)'}
                                                </span>
                                            </button>
                                        </div>

                                        {/* Quick Add by URL */}
                                        <div className="flex flex-col sm:flex-row gap-2">
                                            <input
                                                type="text"
                                                value={mediaUrlInput}
                                                onChange={(e) => setMediaUrlInput(e.target.value)}
                                                placeholder="Or paste image/video URL..."
                                                className="flex-1 px-3 py-2 border-2 bg-transparent text-xs font-mono"
                                                style={{ borderColor: 'var(--admin-border)' }}
                                            />
                                            <input
                                                type="text"
                                                value={mediaCaptionInput}
                                                onChange={(e) => setMediaCaptionInput(e.target.value)}
                                                placeholder="Caption / Alt (optional)"
                                                className="sm:w-44 px-3 py-2 border-2 bg-transparent text-xs"
                                                style={{ borderColor: 'var(--admin-border)' }}
                                            />
                                            <button
                                                type="button"
                                                onClick={handleAddMediaByUrl}
                                                className="border-2 px-4 py-2 text-xs font-bold uppercase hover:opacity-75 cursor-pointer shrink-0"
                                                style={{ borderColor: 'var(--admin-border)' }}
                                            >
                                                Add URL
                                            </button>
                                        </div>

                                        {/* Attached Media Items */}
                                        {form.media_items.length > 0 && (
                                            <div className="space-y-2 pt-1">
                                                {form.media_items.map((item, idx) => (
                                                    <div
                                                        key={item.id}
                                                        className="border-2 p-3 flex flex-col sm:flex-row sm:items-center gap-3"
                                                        style={{ borderColor: 'var(--admin-border)' }}
                                                    >
                                                        <div className="w-16 h-16 border shrink-0 overflow-hidden bg-black/10 flex items-center justify-center" style={{ borderColor: 'var(--admin-border)' }}>
                                                            {item.type === 'video' ? (
                                                                <video src={item.url} className="w-full h-full object-cover" />
                                                            ) : (
                                                                // eslint-disable-next-line @next/next/no-img-element
                                                                <img
                                                                    src={item.url}
                                                                    alt={item.alt_text || 'Tab media'}
                                                                    className="w-full h-full object-cover"
                                                                />
                                                            )}
                                                        </div>

                                                        <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-2">
                                                            <input
                                                                type="text"
                                                                value={item.caption || ''}
                                                                onChange={(e) =>
                                                                    updateFormMediaField(idx, 'caption', e.target.value)
                                                                }
                                                                placeholder="Caption / Alt text"
                                                                className="px-2.5 py-1.5 border bg-transparent text-xs"
                                                                style={{ borderColor: 'var(--admin-border)' }}
                                                            />
                                                            {form.tab_type === 'gallery' && (
                                                                <input
                                                                    type="text"
                                                                    value={item.link_url || ''}
                                                                    onChange={(e) =>
                                                                        updateFormMediaField(idx, 'link_url', e.target.value)
                                                                    }
                                                                    placeholder="Optional click URL"
                                                                    className="px-2.5 py-1.5 border bg-transparent text-xs font-mono"
                                                                    style={{ borderColor: 'var(--admin-border)' }}
                                                                />
                                                            )}
                                                        </div>

                                                        <div className="flex items-center gap-1 shrink-0">
                                                            <button
                                                                type="button"
                                                                disabled={idx === 0}
                                                                onClick={() => moveFormMedia(idx, -1)}
                                                                className="p-1.5 border disabled:opacity-30 cursor-pointer"
                                                                style={{ borderColor: 'var(--admin-border)' }}
                                                                title="Move up"
                                                            >
                                                                <ArrowUp size={13} />
                                                            </button>
                                                            <button
                                                                type="button"
                                                                disabled={idx === form.media_items.length - 1}
                                                                onClick={() => moveFormMedia(idx, 1)}
                                                                className="p-1.5 border disabled:opacity-30 cursor-pointer"
                                                                style={{ borderColor: 'var(--admin-border)' }}
                                                                title="Move down"
                                                            >
                                                                <ArrowDown size={13} />
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => removeFormMedia(idx)}
                                                                className="p-1.5 border border-red-500 text-red-500 hover:bg-red-500 hover:text-white cursor-pointer"
                                                                title="Remove"
                                                            >
                                                                <Trash2 size={13} />
                                                            </button>
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                </div>
                            )}

                            {/* 3. SEO & METADATA (OPTIONAL) */}
                            {form.tab_type !== 'external_link' && (
                                <div className="space-y-4">
                                    <h4 className="text-sm font-bold uppercase tracking-widest border-b pb-2 opacity-80" style={{ borderColor: 'var(--admin-border)' }}>
                                        3. SEO &amp; Browser Metadata (Optional)
                                    </h4>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                        <div>
                                            <label className="block text-xs font-bold uppercase mb-1.5 opacity-80">
                                                Browser Tab Title
                                            </label>
                                            <input
                                                type="text"
                                                value={form.meta_title}
                                                onChange={(e) =>
                                                    setForm({ ...form, meta_title: e.target.value })
                                                }
                                                placeholder={
                                                    form.name
                                                        ? `${form.name} - Mugabi Arafatih`
                                                        : 'Custom page title'
                                                }
                                                className="w-full px-3.5 py-2.5 border-2 bg-transparent text-sm"
                                                style={{ borderColor: 'var(--admin-border)' }}
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-xs font-bold uppercase mb-1.5 opacity-80">
                                                Meta Description
                                            </label>
                                            <input
                                                type="text"
                                                value={form.meta_description}
                                                onChange={(e) =>
                                                    setForm({ ...form, meta_description: e.target.value })
                                                }
                                                placeholder="Short summary for search engines & previews"
                                                className="w-full px-3.5 py-2.5 border-2 bg-transparent text-sm"
                                                style={{ borderColor: 'var(--admin-border)' }}
                                            />
                                        </div>
                                    </div>
                                </div>
                            )}

                            {/* Submit Footer */}
                            <div
                                className="flex gap-3 pt-4 border-t-2"
                                style={{ borderColor: 'var(--admin-border)' }}
                            >
                                <button
                                    type="submit"
                                    disabled={saving}
                                    className="flex-1 admin-button py-3 text-xs font-bold uppercase tracking-wider inline-flex items-center justify-center gap-2 disabled:opacity-50"
                                >
                                    <Save size={16} />
                                    <span>
                                        {saving
                                            ? 'Saving Tab...'
                                            : editingTab
                                                ? 'Save Tab Changes'
                                                : 'Create Tab'}
                                    </span>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setIsEditorOpen(false)}
                                    className="px-6 py-3 border-2 text-xs font-bold uppercase cursor-pointer"
                                    style={{ borderColor: 'var(--admin-border)' }}
                                >
                                    Cancel
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    )
}
