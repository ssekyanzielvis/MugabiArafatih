'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { showToast } from '@/components/ui/toaster'
import HomepageGallery from '@/components/visitor/HomepageGallery'
import WhatsAppFloatingButton from '@/components/visitor/WhatsAppFloatingButton'
import {
    HomepageImage,
    HomepageSettings,
    DEFAULT_HOMEPAGE_SETTINGS,
    WhatsAppPosition,
    formatWhatsAppRegistrationHref,
    validateWhatsAppNumberInput,
} from '@/types/homepage.types'
import {
    Upload,
    Plus,
    Trash2,
    Edit2,
    Eye,
    EyeOff,
    ArrowUp,
    ArrowDown,
    ChevronsUp,
    ChevronsDown,
    GripVertical,
    X,
    Save,
    ExternalLink,
    Image as ImageIcon,
    Link2,
    Copy,
    Maximize2,
    CheckSquare,
    Square,
    MessageCircle,
    AlertTriangle,
    Monitor,
    RefreshCw,
    Search,
    Phone,
    RotateCcw,
    Check,
} from 'lucide-react'

const VALID_IMAGE_TYPES = [
    'image/jpeg',
    'image/png',
    'image/gif',
    'image/webp',
    'image/svg+xml',
    'image/avif',
]
const MAX_FILE_SIZE = 50 * 1024 * 1024 // 50MB

export default function HomePageManager() {
    const supabase = createClient()
    const fileInputRef = useRef<HTMLInputElement>(null)
    const replaceFileInputRef = useRef<HTMLInputElement>(null)
    const whatsAppInputRef = useRef<HTMLInputElement>(null)

    const [activeTab, setActiveTab] = useState<'images' | 'whatsapp'>('images')
    const [images, setImages] = useState<HomepageImage[]>([])
    const [settings, setSettings] = useState<HomepageSettings>(DEFAULT_HOMEPAGE_SETTINGS)
    const [savedWhatsAppUrl, setSavedWhatsAppUrl] = useState('')
    const [deletingNumber, setDeletingNumber] = useState(false)
    const [copiedLink, setCopiedLink] = useState(false)
    const [loading, setLoading] = useState(true)
    const [setupNeeded, setSetupNeeded] = useState(false)

    // Upload state
    const [uploading, setUploading] = useState(false)
    const [uploadProgressText, setUploadProgressText] = useState('')
    const [dragActive, setDragActive] = useState(false)

    // Add by URL modal state
    const [showAddUrlModal, setShowAddUrlModal] = useState(false)
    const [newUrlForm, setNewUrlForm] = useState({
        image_url: '',
        title: '',
        alt_text: '',
        link_url: '',
        is_active: true,
    })

    // Edit modal state
    const [editingImage, setEditingImage] = useState<HomepageImage | null>(null)
    const [editForm, setEditForm] = useState({
        image_url: '',
        storage_path: '' as string | null,
        title: '',
        alt_text: '',
        link_url: '',
        position: 0,
        is_active: true,
    })
    const [replacingFile, setReplacingFile] = useState(false)
    const [savingEdit, setSavingEdit] = useState(false)

    // Preview modals
    const [lightboxImage, setLightboxImage] = useState<HomepageImage | null>(null)
    const [showLivePreview, setShowLivePreview] = useState(false)

    // Filter, search, bulk selection, drag reorder
    const [filterStatus, setFilterStatus] = useState<'all' | 'active' | 'hidden'>('all')
    const [searchQuery, setSearchQuery] = useState('')
    const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
    const [draggedId, setDraggedId] = useState<string | null>(null)
    const [reordering, setReordering] = useState(false)

    // WhatsApp settings state
    const [savingSettings, setSavingSettings] = useState(false)

    const fetchAll = useCallback(async () => {
        setLoading(true)
        try {
            const [imgRes, setRes] = await Promise.all([
                fetch('/api/homepage/images?all=true', { cache: 'no-store' }),
                fetch('/api/homepage/settings', { cache: 'no-store' }),
            ])

            let missingTable = false

            if (imgRes.ok) {
                const imgData = await imgRes.json()
                setImages(Array.isArray(imgData) ? imgData : [])
            } else {
                const err = await imgRes.json().catch(() => ({}))
                if (
                    err?.code === '42P01' ||
                    String(err?.error || '').toLowerCase().includes('does not exist') ||
                    String(err?.error || '').toLowerCase().includes('schema cache')
                ) {
                    missingTable = true
                }
            }

            if (setRes.ok) {
                const setData = await setRes.json()
                const merged = {
                    ...DEFAULT_HOMEPAGE_SETTINGS,
                    ...setData,
                }
                setSettings(merged)
                setSavedWhatsAppUrl(merged.whatsapp_url || '')
            } else {
                const err = await setRes.json().catch(() => ({}))
                if (
                    err?.code === '42P01' ||
                    String(err?.error || '').toLowerCase().includes('does not exist') ||
                    String(err?.error || '').toLowerCase().includes('schema cache')
                ) {
                    missingTable = true
                }
            }

            setSetupNeeded(missingTable)
        } catch (error) {
            console.error('Error loading homepage data:', error)
            showToast('error', 'Failed to load homepage data')
        } finally {
            setLoading(false)
        }
    }, [])

    useEffect(() => {
        fetchAll()
    }, [fetchAll])

    // Upload a single file to Supabase Storage (primary bucket: homepage-images, fallback: home-media)
    async function uploadImageToStorage(file: File): Promise<{ publicUrl: string; storagePath: string }> {
        if (!VALID_IMAGE_TYPES.includes(file.type)) {
            throw new Error(`Unsupported file type (${file.type || 'unknown'}). Please upload JPG, PNG, GIF, WebP, AVIF, or SVG images.`)
        }
        if (file.size > MAX_FILE_SIZE) {
            throw new Error(`"${file.name}" exceeds the 50MB file size limit.`)
        }

        const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg'
        const uniqueName = `${Math.random().toString(36).substring(2)}-${Date.now()}.${ext}`

        // Try dedicated homepage-images bucket first
        const primaryUpload = await supabase.storage
            .from('homepage-images')
            .upload(uniqueName, file, { upsert: false })

        if (!primaryUpload.error) {
            const { data: { publicUrl } } = supabase.storage
                .from('homepage-images')
                .getPublicUrl(uniqueName)
            return {
                publicUrl,
                storagePath: `homepage-images:${uniqueName}`,
            }
        }

        // Fallback to existing home-media bucket if homepage-images bucket hasn't been created yet
        const fallbackPath = `homepage/${uniqueName}`
        const fallbackUpload = await supabase.storage
            .from('home-media')
            .upload(fallbackPath, file, { upsert: false })

        if (fallbackUpload.error) {
            throw new Error(primaryUpload.error.message || fallbackUpload.error.message)
        }

        const { data: { publicUrl } } = supabase.storage
            .from('home-media')
            .getPublicUrl(fallbackPath)

        return {
            publicUrl,
            storagePath: `home-media:${fallbackPath}`,
        }
    }

    async function handleFileUploadList(fileList: FileList | File[]) {
        const files = Array.from(fileList)
        if (files.length === 0) return

        setUploading(true)
        let successCount = 0
        let nextPosition =
            images.length > 0 ? Math.max(...images.map((i) => i.position || 0)) + 1 : 0

        try {
            for (let idx = 0; idx < files.length; idx++) {
                const file = files[idx]
                setUploadProgressText(`Uploading ${idx + 1} of ${files.length}: ${file.name}`)

                try {
                    const { publicUrl, storagePath } = await uploadImageToStorage(file)
                    const cleanTitle = file.name.replace(/\.[^/.]+$/, '').replace(/[-_]+/g, ' ')

                    const res = await fetch('/api/homepage/images', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            image_url: publicUrl,
                            storage_path: storagePath,
                            title: cleanTitle,
                            alt_text: cleanTitle,
                            position: nextPosition,
                            is_active: true,
                        }),
                    })

                    if (!res.ok) {
                        const err = await res.json().catch(() => ({}))
                        throw new Error(err.error || 'Failed to save image record')
                    }

                    nextPosition += 1
                    successCount += 1
                } catch (fileError: unknown) {
                    const msg = fileError instanceof Error ? fileError.message : 'Upload failed'
                    showToast('error', `${file.name}: ${msg}`)
                }
            }

            if (successCount > 0) {
                showToast(
                    'success',
                    `${successCount} image${successCount > 1 ? 's' : ''} added to Home page!`
                )
                await fetchAll()
            }
        } finally {
            setUploading(false)
            setUploadProgressText('')
            if (fileInputRef.current) fileInputRef.current.value = ''
        }
    }

    const handleDragZone = (e: React.DragEvent) => {
        e.preventDefault()
        e.stopPropagation()
        if (e.type === 'dragenter' || e.type === 'dragover') {
            setDragActive(true)
        } else if (e.type === 'dragleave') {
            setDragActive(false)
        }
    }

    const handleDropZone = (e: React.DragEvent) => {
        e.preventDefault()
        e.stopPropagation()
        setDragActive(false)
        if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
            handleFileUploadList(e.dataTransfer.files)
        }
    }

    async function handleAddByUrl(e: React.FormEvent) {
        e.preventDefault()
        if (!newUrlForm.image_url.trim()) {
            showToast('error', 'Please enter an image URL')
            return
        }

        try {
            const res = await fetch('/api/homepage/images', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    image_url: newUrlForm.image_url.trim(),
                    title: newUrlForm.title.trim() || null,
                    alt_text: newUrlForm.alt_text.trim() || newUrlForm.title.trim() || null,
                    link_url: newUrlForm.link_url.trim() || null,
                    is_active: newUrlForm.is_active,
                }),
            })

            if (!res.ok) {
                const err = await res.json().catch(() => ({}))
                throw new Error(err.error || 'Failed to add image')
            }

            showToast('success', 'Image added successfully!')
            setShowAddUrlModal(false)
            setNewUrlForm({
                image_url: '',
                title: '',
                alt_text: '',
                link_url: '',
                is_active: true,
            })
            await fetchAll()
        } catch (error: unknown) {
            const msg = error instanceof Error ? error.message : 'Failed to add image'
            showToast('error', msg)
        }
    }

    function openEditModal(img: HomepageImage) {
        setEditingImage(img)
        setEditForm({
            image_url: img.image_url,
            storage_path: img.storage_path,
            title: img.title || '',
            alt_text: img.alt_text || '',
            link_url: img.link_url || '',
            position: img.position ?? 0,
            is_active: img.is_active,
        })
    }

    async function handleReplaceImageFile(e: React.ChangeEvent<HTMLInputElement>) {
        const file = e.target.files?.[0]
        if (!file) return
        setReplacingFile(true)
        try {
            const { publicUrl, storagePath } = await uploadImageToStorage(file)
            setEditForm((prev) => ({
                ...prev,
                image_url: publicUrl,
                storage_path: storagePath,
            }))
            showToast('success', 'Replacement image uploaded — click Save Changes to apply.')
        } catch (error: unknown) {
            const msg = error instanceof Error ? error.message : 'Failed to upload replacement image'
            showToast('error', msg)
        } finally {
            setReplacingFile(false)
            if (replaceFileInputRef.current) replaceFileInputRef.current.value = ''
        }
    }

    async function handleSaveEdit(e: React.FormEvent) {
        e.preventDefault()
        if (!editingImage) return
        if (!editForm.image_url.trim()) {
            showToast('error', 'Image URL cannot be empty')
            return
        }

        setSavingEdit(true)
        try {
            const res = await fetch('/api/homepage/images', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    id: editingImage.id,
                    image_url: editForm.image_url.trim(),
                    storage_path: editForm.storage_path,
                    title: editForm.title.trim() || null,
                    alt_text: editForm.alt_text.trim() || null,
                    link_url: editForm.link_url.trim() || null,
                    position: Number(editForm.position) || 0,
                    is_active: editForm.is_active,
                }),
            })

            if (!res.ok) {
                const err = await res.json().catch(() => ({}))
                throw new Error(err.error || 'Failed to update image')
            }

            showToast('success', 'Image updated successfully!')
            setEditingImage(null)
            await fetchAll()
        } catch (error: unknown) {
            const msg = error instanceof Error ? error.message : 'Failed to update image'
            showToast('error', msg)
        } finally {
            setSavingEdit(false)
        }
    }

    async function handleToggleActive(img: HomepageImage) {
        try {
            const res = await fetch('/api/homepage/images', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    id: img.id,
                    is_active: !img.is_active,
                }),
            })
            if (!res.ok) throw new Error('Failed to update visibility')
            setImages((prev) =>
                prev.map((item) =>
                    item.id === img.id ? { ...item, is_active: !img.is_active } : item
                )
            )
            showToast('success', !img.is_active ? 'Image is now visible' : 'Image hidden from Home page')
        } catch {
            showToast('error', 'Failed to toggle image visibility')
        }
    }

    async function handleDuplicate(img: HomepageImage) {
        try {
            const res = await fetch('/api/homepage/images', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    image_url: img.image_url,
                    storage_path: null, // Don't share storage_path so deleting duplicate won't delete original file
                    title: img.title ? `${img.title} (Copy)` : 'Copy',
                    alt_text: img.alt_text,
                    link_url: img.link_url,
                    position: (img.position ?? 0) + 1,
                    is_active: img.is_active,
                }),
            })
            if (!res.ok) throw new Error('Failed to duplicate image')
            showToast('success', 'Image duplicated!')
            await fetchAll()
        } catch {
            showToast('error', 'Failed to duplicate image')
        }
    }

    async function handleDelete(img: HomepageImage) {
        if (!confirm(`Delete "${img.title || 'this image'}"? This action cannot be undone.`)) {
            return
        }

        try {
            const res = await fetch(`/api/homepage/images?id=${encodeURIComponent(img.id)}`, {
                method: 'DELETE',
            })
            if (!res.ok) throw new Error('Failed to delete image')
            setSelectedIds((prev) => {
                const next = new Set(prev)
                next.delete(img.id)
                return next
            })
            showToast('success', 'Image deleted successfully!')
            await fetchAll()
        } catch {
            showToast('error', 'Failed to delete image')
        }
    }

    // Persist a newly ordered array of images
    async function persistOrder(reordered: HomepageImage[]) {
        setImages(reordered.map((item, idx) => ({ ...item, position: idx })))
        setReordering(true)
        try {
            const res = await fetch('/api/homepage/images', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    reorder: reordered.map((item, idx) => ({
                        id: item.id,
                        position: idx,
                    })),
                }),
            })
            if (!res.ok) throw new Error('Failed to save new order')
            showToast('success', 'Image order updated!')
        } catch {
            showToast('error', 'Failed to save new order')
            await fetchAll()
        } finally {
            setReordering(false)
        }
    }

    function moveImage(index: number, targetIndex: number) {
        if (targetIndex < 0 || targetIndex >= images.length || index === targetIndex) return
        const next = [...images]
        const [moved] = next.splice(index, 1)
        next.splice(targetIndex, 0, moved)
        persistOrder(next)
    }

    function handleRowDragStart(id: string) {
        setDraggedId(id)
    }

    function handleRowDragOver(e: React.DragEvent) {
        e.preventDefault()
    }

    function handleRowDrop(targetId: string) {
        if (!draggedId || draggedId === targetId) {
            setDraggedId(null)
            return
        }
        const fromIdx = images.findIndex((i) => i.id === draggedId)
        const toIdx = images.findIndex((i) => i.id === targetId)
        setDraggedId(null)
        if (fromIdx === -1 || toIdx === -1) return
        moveImage(fromIdx, toIdx)
    }

    // Bulk actions
    function toggleSelect(id: string) {
        setSelectedIds((prev) => {
            const next = new Set(prev)
            if (next.has(id)) next.delete(id)
            else next.add(id)
            return next
        })
    }

    function toggleSelectAll() {
        if (selectedIds.size === filteredImages.length) {
            setSelectedIds(new Set())
        } else {
            setSelectedIds(new Set(filteredImages.map((i) => i.id)))
        }
    }

    async function handleBulkVisibility(isActive: boolean) {
        if (selectedIds.size === 0) return
        try {
            const res = await fetch('/api/homepage/images', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    bulkIds: Array.from(selectedIds),
                    is_active: isActive,
                }),
            })
            if (!res.ok) throw new Error('Bulk update failed')
            showToast(
                'success',
                `${selectedIds.size} image${selectedIds.size > 1 ? 's' : ''} marked as ${isActive ? 'visible' : 'hidden'}.`
            )
            setSelectedIds(new Set())
            await fetchAll()
        } catch {
            showToast('error', 'Failed to update selected images')
        }
    }

    async function handleBulkDelete() {
        if (selectedIds.size === 0) return
        if (
            !confirm(
                `Delete ${selectedIds.size} selected image${selectedIds.size > 1 ? 's' : ''}? This cannot be undone.`
            )
        ) {
            return
        }
        try {
            const idsParam = Array.from(selectedIds).join(',')
            const res = await fetch(`/api/homepage/images?ids=${encodeURIComponent(idsParam)}`, {
                method: 'DELETE',
            })
            if (!res.ok) throw new Error('Bulk delete failed')
            showToast('success', `${selectedIds.size} image(s) deleted!`)
            setSelectedIds(new Set())
            await fetchAll()
        } catch {
            showToast('error', 'Failed to delete selected images')
        }
    }

    // Save WhatsApp settings
    async function handleSaveSettings(e: React.FormEvent) {
        e.preventDefault()

        const validationWarning = validateWhatsAppNumberInput(settings.whatsapp_url)
        if (validationWarning) {
            showToast('error', validationWarning)
            whatsAppInputRef.current?.focus()
            return
        }

        if (settings.whatsapp_enabled && !settings.whatsapp_url.trim()) {
            showToast('error', 'Please enter a WhatsApp phone number before enabling the icon.')
            whatsAppInputRef.current?.focus()
            return
        }

        setSavingSettings(true)
        try {
            const res = await fetch('/api/homepage/settings', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(settings),
            })

            if (!res.ok) {
                const err = await res.json().catch(() => ({}))
                throw new Error(err.error || 'Failed to save WhatsApp settings')
            }

            const saved = await res.json()
            const merged = { ...DEFAULT_HOMEPAGE_SETTINGS, ...saved }
            setSettings(merged)
            setSavedWhatsAppUrl(merged.whatsapp_url || '')
            showToast('success', 'WhatsApp number & registration settings saved!')
        } catch (error: unknown) {
            const msg = error instanceof Error ? error.message : 'Failed to save settings'
            showToast('error', msg)
        } finally {
            setSavingSettings(false)
        }
    }

    async function handleDeleteWhatsAppNumber() {
        if (
            !confirm(
                'Delete the configured WhatsApp number? This will also hide the WhatsApp icon on the Home page until a new number is added.'
            )
        ) {
            return
        }

        setDeletingNumber(true)
        try {
            const res = await fetch('/api/homepage/settings', {
                method: 'DELETE',
            })
            if (!res.ok) {
                const err = await res.json().catch(() => ({}))
                throw new Error(err.error || 'Failed to delete WhatsApp number')
            }
            const updated = await res.json()
            const merged = { ...DEFAULT_HOMEPAGE_SETTINGS, ...updated }
            setSettings(merged)
            setSavedWhatsAppUrl('')
            showToast('success', 'WhatsApp number deleted successfully!')
        } catch (error: unknown) {
            const msg = error instanceof Error ? error.message : 'Failed to delete WhatsApp number'
            showToast('error', msg)
        } finally {
            setDeletingNumber(false)
        }
    }

    async function handleCopyWhatsAppLink() {
        if (!resolvedWhatsAppPreviewHref) return
        try {
            await navigator.clipboard.writeText(resolvedWhatsAppPreviewHref)
            setCopiedLink(true)
            showToast('success', 'WhatsApp direct inbox link copied to clipboard!')
            setTimeout(() => setCopiedLink(false), 2000)
        } catch {
            showToast('error', 'Could not copy link to clipboard')
        }
    }

    function handleResetWhatsAppDefaults() {
        setSettings((prev) => ({
            ...prev,
            whatsapp_position: DEFAULT_HOMEPAGE_SETTINGS.whatsapp_position,
            whatsapp_prefill_message: DEFAULT_HOMEPAGE_SETTINGS.whatsapp_prefill_message,
            whatsapp_hover_message: DEFAULT_HOMEPAGE_SETTINGS.whatsapp_hover_message,
        }))
        showToast('info', 'Position and messages reset to defaults — click Save to apply.')
    }

    const activeImages = images.filter((img) => img.is_active)
    const hiddenImages = images.filter((img) => !img.is_active)

    const filteredImages = images.filter((img) => {
        if (filterStatus === 'active' && !img.is_active) return false
        if (filterStatus === 'hidden' && img.is_active) return false
        if (searchQuery.trim()) {
            const q = searchQuery.toLowerCase()
            const hay = `${img.title || ''} ${img.alt_text || ''} ${img.image_url || ''} ${img.link_url || ''}`.toLowerCase()
            if (!hay.includes(q)) return false
        }
        return true
    })

    const isFiltered = filterStatus !== 'all' || searchQuery.trim().length > 0
    const whatsAppValidationWarning = validateWhatsAppNumberInput(settings.whatsapp_url)
    const resolvedWhatsAppPreviewHref = formatWhatsAppRegistrationHref(
        settings.whatsapp_url,
        settings.whatsapp_prefill_message
    )

    return (
        <div className="space-y-8 max-w-7xl">
            {/* Header */}
            <div
                className="pb-6 border-b-2 flex flex-col md:flex-row md:items-center md:justify-between gap-4"
                style={{ borderColor: 'var(--admin-border)' }}
            >
                <div>
                    <h1 className="text-3xl md:text-4xl font-bold uppercase tracking-tight">
                        Home Page Manager
                    </h1>
                    <p className="mt-2 font-medium opacity-70">
                        Manage the single-column vertical image feed and floating WhatsApp registration icon
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                    <button
                        type="button"
                        onClick={() => setShowLivePreview(true)}
                        className="border-2 px-4 py-2.5 text-sm font-bold uppercase tracking-wide flex items-center gap-2 hover:opacity-75 transition-opacity cursor-pointer"
                        style={{ borderColor: 'var(--admin-border)' }}
                    >
                        <Monitor size={18} />
                        <span>Live Preview</span>
                    </button>
                    <Link
                        href="/"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="admin-button px-5 py-2.5 text-sm font-bold uppercase tracking-wide flex items-center gap-2"
                    >
                        <span>View Public Home</span>
                        <ExternalLink size={16} />
                    </Link>
                </div>
            </div>

            {/* Database Setup Alert if migration hasn't been executed yet */}
            {setupNeeded && (
                <div className="p-5 border-2 border-amber-500 bg-amber-500/10 space-y-2">
                    <div className="flex items-center gap-2 font-bold uppercase text-sm text-amber-600 dark:text-amber-400">
                        <AlertTriangle size={18} />
                        <span>Database Migration Required</span>
                    </div>
                    <p className="text-sm opacity-90">
                        The <code className="font-mono font-bold">homepage_images</code> and{' '}
                        <code className="font-mono font-bold">homepage_settings</code> tables were not found in Supabase.
                        Please run <code className="font-mono font-bold">homepage-gallery-setup.sql</code> in your Supabase SQL Editor, then click Refresh.
                    </p>
                    <button
                        type="button"
                        onClick={fetchAll}
                        className="mt-2 border-2 px-4 py-1.5 text-xs font-bold uppercase inline-flex items-center gap-2 cursor-pointer"
                        style={{ borderColor: 'var(--admin-border)' }}
                    >
                        <RefreshCw size={14} />
                        <span>Refresh Status</span>
                    </button>
                </div>
            )}

            {/* Quick Summary Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="border-2 p-5" style={{ borderColor: 'var(--admin-border)' }}>
                    <p className="text-xs font-bold uppercase opacity-60 tracking-wider">Total Images</p>
                    <p className="text-3xl font-bold mt-2">{images.length}</p>
                </div>
                <div className="border-2 p-5" style={{ borderColor: 'var(--admin-border)' }}>
                    <p className="text-xs font-bold uppercase opacity-60 tracking-wider">Visible on Home</p>
                    <p className="text-3xl font-bold mt-2 text-green-600 dark:text-green-400">
                        {activeImages.length}
                    </p>
                </div>
                <div className="border-2 p-5" style={{ borderColor: 'var(--admin-border)' }}>
                    <p className="text-xs font-bold uppercase opacity-60 tracking-wider">Hidden Drafts</p>
                    <p className="text-3xl font-bold mt-2 opacity-70">{hiddenImages.length}</p>
                </div>
                <div className="border-2 p-5" style={{ borderColor: 'var(--admin-border)' }}>
                    <p className="text-xs font-bold uppercase opacity-60 tracking-wider">WhatsApp Icon</p>
                    <p className="text-lg font-bold mt-2 uppercase">
                        {!savedWhatsAppUrl
                            ? 'No Number Set'
                            : settings.whatsapp_enabled
                                ? `Live (${settings.whatsapp_position})`
                                : 'Hidden'}
                    </p>
                    {savedWhatsAppUrl && (
                        <p className="text-xs font-mono opacity-65 truncate mt-0.5">
                            {savedWhatsAppUrl}
                        </p>
                    )}
                </div>
            </div>

            {/* Section Tabs */}
            <div className="border-b-2" style={{ borderColor: 'var(--admin-border)' }}>
                <nav className="flex gap-2 -mb-0.5">
                    <button
                        type="button"
                        onClick={() => setActiveTab('images')}
                        className={`px-6 py-3 font-bold text-sm uppercase tracking-wide transition-all border-b-4 flex items-center gap-2 cursor-pointer ${
                            activeTab === 'images'
                                ? 'border-current opacity-100'
                                : 'border-transparent opacity-50 hover:opacity-100'
                        }`}
                    >
                        <ImageIcon size={18} />
                        <span>Homepage Images ({images.length})</span>
                    </button>
                    <button
                        type="button"
                        onClick={() => setActiveTab('whatsapp')}
                        className={`px-6 py-3 font-bold text-sm uppercase tracking-wide transition-all border-b-4 flex items-center gap-2 cursor-pointer ${
                            activeTab === 'whatsapp'
                                ? 'border-current opacity-100'
                                : 'border-transparent opacity-50 hover:opacity-100'
                        }`}
                    >
                        <MessageCircle size={18} />
                        <span>WhatsApp Registration Icon</span>
                    </button>
                </nav>
            </div>

            {/* TAB 1: HOMEPAGE IMAGES */}
            {activeTab === 'images' && (
                <div className="space-y-8">
                    {/* Upload & Add Controls */}
                    <div className="border-2 p-6 md:p-8 space-y-6" style={{ borderColor: 'var(--admin-border)' }}>
                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                            <div>
                                <h2 className="text-xl font-bold uppercase tracking-tight">
                                    Add Homepage Images
                                </h2>
                                <p className="text-sm opacity-70 mt-1">
                                    Upload one or multiple images. They display vertically in a single seamless column with zero vertical spacing.
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setShowAddUrlModal(true)}
                                className="border-2 px-4 py-2.5 text-xs font-bold uppercase tracking-wider flex items-center gap-2 hover:opacity-75 transition-opacity self-start sm:self-auto cursor-pointer"
                                style={{ borderColor: 'var(--admin-border)' }}
                            >
                                <Link2 size={16} />
                                <span>Add Image by URL</span>
                            </button>
                        </div>

                        {/* Drag and Drop Upload Area */}
                        <div
                            onDragEnter={handleDragZone}
                            onDragLeave={handleDragZone}
                            onDragOver={handleDragZone}
                            onDrop={handleDropZone}
                            className={`border-2 border-dashed p-8 md:p-10 text-center transition-all ${
                                dragActive ? 'opacity-100 scale-[1.01]' : 'opacity-75 hover:opacity-100'
                            }`}
                            style={{ borderColor: 'var(--admin-border)' }}
                        >
                            <input
                                ref={fileInputRef}
                                type="file"
                                accept="image/*"
                                multiple
                                onChange={(e) => {
                                    if (e.target.files && e.target.files.length > 0) {
                                        handleFileUploadList(e.target.files)
                                    }
                                }}
                                className="hidden"
                            />

                            <div className="space-y-4">
                                <div className="flex justify-center">
                                    {uploading ? (
                                        <div className="w-12 h-12 border-4 border-current border-t-transparent rounded-full animate-spin" />
                                    ) : (
                                        <Upload className="w-12 h-12 opacity-60" />
                                    )}
                                </div>
                                <div>
                                    <p className="text-base md:text-lg font-bold uppercase tracking-wide">
                                        {uploading
                                            ? uploadProgressText || 'Uploading images...'
                                            : 'Drag & Drop Images Here or Click to Browse'}
                                    </p>
                                    <p className="text-xs opacity-60 mt-1">
                                        Supports multiple selection • JPG, PNG, WebP, GIF, AVIF, SVG (Max 50MB each)
                                    </p>
                                </div>
                                {!uploading && (
                                    <button
                                        type="button"
                                        onClick={() => fileInputRef.current?.click()}
                                        className="admin-button px-8 py-3 text-xs font-bold uppercase tracking-widest inline-flex items-center gap-2"
                                    >
                                        <Plus size={16} />
                                        <span>Select Image(s)</span>
                                    </button>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* Manage Existing Images */}
                    <div className="border-2 p-6 space-y-5" style={{ borderColor: 'var(--admin-border)' }}>
                        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                            <div>
                                <h2 className="text-xl font-bold uppercase tracking-tight">
                                    Manage Images ({filteredImages.length})
                                </h2>
                                <p className="text-xs opacity-65 mt-1">
                                    Drag rows or use the arrow buttons to reorder how images stack from top to bottom.
                                </p>
                            </div>

                            {/* Search & Filter */}
                            <div className="flex flex-wrap items-center gap-3">
                                <div className="relative">
                                    <Search
                                        size={15}
                                        className="absolute left-3 top-1/2 -translate-y-1/2 opacity-50"
                                    />
                                    <input
                                        type="text"
                                        value={searchQuery}
                                        onChange={(e) => setSearchQuery(e.target.value)}
                                        placeholder="Search images..."
                                        className="border-2 pl-9 pr-3 py-1.5 text-sm bg-transparent w-48"
                                        style={{ borderColor: 'var(--admin-border)' }}
                                    />
                                </div>

                                <div
                                    className="flex border-2"
                                    style={{ borderColor: 'var(--admin-border)' }}
                                >
                                    {(['all', 'active', 'hidden'] as const).map((status) => (
                                        <button
                                            key={status}
                                            type="button"
                                            onClick={() => setFilterStatus(status)}
                                            className={`px-3 py-1.5 text-xs font-bold uppercase cursor-pointer transition-all ${
                                                filterStatus === status
                                                    ? 'admin-button'
                                                    : 'opacity-60 hover:opacity-100'
                                            }`}
                                        >
                                            {status === 'active' ? 'Visible' : status}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        </div>

                        {/* Bulk Action Bar */}
                        {filteredImages.length > 0 && (
                            <div
                                className="flex flex-wrap items-center justify-between gap-3 py-3 px-4 border-2"
                                style={{ borderColor: 'var(--admin-border)' }}
                            >
                                <button
                                    type="button"
                                    onClick={toggleSelectAll}
                                    className="flex items-center gap-2 text-xs font-bold uppercase cursor-pointer hover:opacity-75"
                                >
                                    {selectedIds.size === filteredImages.length &&
                                    filteredImages.length > 0 ? (
                                        <CheckSquare size={16} />
                                    ) : (
                                        <Square size={16} />
                                    )}
                                    <span>
                                        {selectedIds.size > 0
                                            ? `${selectedIds.size} Selected`
                                            : 'Select All'}
                                    </span>
                                </button>

                                {selectedIds.size > 0 && (
                                    <div className="flex flex-wrap items-center gap-2">
                                        <button
                                            type="button"
                                            onClick={() => handleBulkVisibility(true)}
                                            className="border-2 px-3 py-1.5 text-xs font-bold uppercase inline-flex items-center gap-1.5 hover:opacity-75 cursor-pointer"
                                            style={{ borderColor: 'var(--admin-border)' }}
                                        >
                                            <Eye size={14} />
                                            <span>Show</span>
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => handleBulkVisibility(false)}
                                            className="border-2 px-3 py-1.5 text-xs font-bold uppercase inline-flex items-center gap-1.5 hover:opacity-75 cursor-pointer"
                                            style={{ borderColor: 'var(--admin-border)' }}
                                        >
                                            <EyeOff size={14} />
                                            <span>Hide</span>
                                        </button>
                                        <button
                                            type="button"
                                            onClick={handleBulkDelete}
                                            className="border-2 border-red-500 text-red-500 px-3 py-1.5 text-xs font-bold uppercase inline-flex items-center gap-1.5 hover:bg-red-500 hover:text-white transition-colors cursor-pointer"
                                        >
                                            <Trash2 size={14} />
                                            <span>Delete Selected</span>
                                        </button>
                                    </div>
                                )}
                            </div>
                        )}

                        {/* Image List */}
                        {loading ? (
                            <div className="text-center py-12 opacity-60 font-bold uppercase text-sm tracking-widest">
                                Loading Homepage Images...
                            </div>
                        ) : filteredImages.length === 0 ? (
                            <div
                                className="text-center py-14 border-2 border-dashed opacity-60 space-y-2"
                                style={{ borderColor: 'var(--admin-border)' }}
                            >
                                <ImageIcon className="w-10 h-10 mx-auto opacity-50" />
                                <p className="font-bold uppercase text-sm">
                                    {images.length === 0
                                        ? 'No homepage images yet'
                                        : 'No images match your current filter'}
                                </p>
                                <p className="text-xs opacity-75">
                                    {images.length === 0
                                        ? 'Upload images above or add by URL to build your vertical Home page.'
                                        : 'Try clearing the search query or switching back to "All".'}
                                </p>
                            </div>
                        ) : (
                            <div className="space-y-3">
                                {filteredImages.map((img) => {
                                    const actualIndex = images.findIndex((i) => i.id === img.id)
                                    const isSelected = selectedIds.has(img.id)

                                    return (
                                        <div
                                            key={img.id}
                                            draggable={!isFiltered && !reordering}
                                            onDragStart={() => handleRowDragStart(img.id)}
                                            onDragOver={handleRowDragOver}
                                            onDrop={() => handleRowDrop(img.id)}
                                            className={`border-2 p-4 flex flex-col md:flex-row md:items-center gap-4 transition-all border-l-8 ${
                                                img.is_active
                                                    ? 'border-l-green-500'
                                                    : 'border-l-gray-400 opacity-65'
                                            } ${draggedId === img.id ? 'opacity-40' : ''}`}
                                            style={{ borderTopColor: 'var(--admin-border)', borderRightColor: 'var(--admin-border)', borderBottomColor: 'var(--admin-border)' }}
                                        >
                                            {/* Selection + Drag Handle + Order Badge */}
                                            <div className="flex items-center gap-3 shrink-0">
                                                <button
                                                    type="button"
                                                    onClick={() => toggleSelect(img.id)}
                                                    className="cursor-pointer hover:opacity-75"
                                                    aria-label="Select image"
                                                >
                                                    {isSelected ? (
                                                        <CheckSquare size={18} />
                                                    ) : (
                                                        <Square size={18} />
                                                    )}
                                                </button>

                                                {!isFiltered && (
                                                    <div
                                                        className="cursor-grab active:cursor-grabbing opacity-50 hover:opacity-100"
                                                        title="Drag to reorder"
                                                    >
                                                        <GripVertical size={18} />
                                                    </div>
                                                )}

                                                <span
                                                    className="px-2.5 py-1 border-2 font-mono text-xs font-bold"
                                                    style={{ borderColor: 'var(--admin-border)' }}
                                                >
                                                    #{actualIndex + 1}
                                                </span>
                                            </div>

                                            {/* Thumbnail */}
                                            <button
                                                type="button"
                                                onClick={() => setLightboxImage(img)}
                                                className="relative w-full md:w-32 h-24 border-2 overflow-hidden shrink-0 group cursor-pointer bg-black/5"
                                                style={{ borderColor: 'var(--admin-border)' }}
                                                title="Click to preview full image"
                                            >
                                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                                <img
                                                    src={img.image_url}
                                                    alt={img.alt_text || img.title || 'Thumbnail'}
                                                    className="w-full h-full object-cover"
                                                />
                                                <span className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                                                    <Maximize2 size={18} />
                                                </span>
                                            </button>

                                            {/* Metadata */}
                                            <div className="flex-1 min-w-0 space-y-1">
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <h3 className="font-bold text-sm truncate">
                                                        {img.title || `Untitled Image #${actualIndex + 1}`}
                                                    </h3>
                                                    <span
                                                        className={`text-[10px] px-2 py-0.5 font-bold uppercase tracking-wider ${
                                                            img.is_active
                                                                ? 'bg-green-600 text-white'
                                                                : 'bg-gray-500 text-white'
                                                        }`}
                                                    >
                                                        {img.is_active ? 'Visible' : 'Hidden'}
                                                    </span>
                                                </div>
                                                {img.alt_text && img.alt_text !== img.title && (
                                                    <p className="text-xs opacity-70 truncate">
                                                        Alt: {img.alt_text}
                                                    </p>
                                                )}
                                                {img.link_url && (
                                                    <p className="text-xs font-mono opacity-75 truncate flex items-center gap-1">
                                                        <Link2 size={12} />
                                                        <span>{img.link_url}</span>
                                                    </p>
                                                )}
                                                <p className="text-[11px] font-mono opacity-50 truncate">
                                                    {img.image_url}
                                                </p>
                                            </div>

                                            {/* Reorder & Action Buttons */}
                                            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                                {!isFiltered && (
                                                    <div className="flex items-center gap-1 mr-1">
                                                        <button
                                                            type="button"
                                                            onClick={() => moveImage(actualIndex, 0)}
                                                            disabled={actualIndex === 0 || reordering}
                                                            className="p-2 border-2 disabled:opacity-30 hover:opacity-75 cursor-pointer disabled:cursor-not-allowed"
                                                            style={{ borderColor: 'var(--admin-border)' }}
                                                            title="Move to top"
                                                        >
                                                            <ChevronsUp size={15} />
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                moveImage(actualIndex, actualIndex - 1)
                                                            }
                                                            disabled={actualIndex === 0 || reordering}
                                                            className="p-2 border-2 disabled:opacity-30 hover:opacity-75 cursor-pointer disabled:cursor-not-allowed"
                                                            style={{ borderColor: 'var(--admin-border)' }}
                                                            title="Move up"
                                                        >
                                                            <ArrowUp size={15} />
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                moveImage(actualIndex, actualIndex + 1)
                                                            }
                                                            disabled={
                                                                actualIndex === images.length - 1 ||
                                                                reordering
                                                            }
                                                            className="p-2 border-2 disabled:opacity-30 hover:opacity-75 cursor-pointer disabled:cursor-not-allowed"
                                                            style={{ borderColor: 'var(--admin-border)' }}
                                                            title="Move down"
                                                        >
                                                            <ArrowDown size={15} />
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                moveImage(
                                                                    actualIndex,
                                                                    images.length - 1
                                                                )
                                                            }
                                                            disabled={
                                                                actualIndex === images.length - 1 ||
                                                                reordering
                                                            }
                                                            className="p-2 border-2 disabled:opacity-30 hover:opacity-75 cursor-pointer disabled:cursor-not-allowed"
                                                            style={{ borderColor: 'var(--admin-border)' }}
                                                            title="Move to bottom"
                                                        >
                                                            <ChevronsDown size={15} />
                                                        </button>
                                                    </div>
                                                )}

                                                <button
                                                    type="button"
                                                    onClick={() => handleToggleActive(img)}
                                                    className="p-2 border-2 hover:opacity-75 cursor-pointer"
                                                    style={{ borderColor: 'var(--admin-border)' }}
                                                    title={img.is_active ? 'Hide image' : 'Show image'}
                                                >
                                                    {img.is_active ? (
                                                        <EyeOff size={15} />
                                                    ) : (
                                                        <Eye size={15} />
                                                    )}
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => openEditModal(img)}
                                                    className="p-2 border-2 hover:opacity-75 cursor-pointer"
                                                    style={{ borderColor: 'var(--admin-border)' }}
                                                    title="Edit image"
                                                >
                                                    <Edit2 size={15} />
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => handleDuplicate(img)}
                                                    className="p-2 border-2 hover:opacity-75 cursor-pointer"
                                                    style={{ borderColor: 'var(--admin-border)' }}
                                                    title="Duplicate image"
                                                >
                                                    <Copy size={15} />
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => handleDelete(img)}
                                                    className="p-2 border-2 border-red-500 text-red-500 hover:bg-red-500 hover:text-white transition-colors cursor-pointer"
                                                    title="Delete image"
                                                >
                                                    <Trash2 size={15} />
                                                </button>
                                            </div>
                                        </div>
                                    )
                                })}
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* TAB 2: WHATSAPP REGISTRATION ICON SETTINGS */}
            {activeTab === 'whatsapp' && (
                <div className="space-y-6">
                    {/* Active WhatsApp Contact Number Summary & Quick Actions */}
                    <div
                        className={`border-2 p-5 md:p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-l-8 ${
                            savedWhatsAppUrl && settings.whatsapp_enabled
                                ? 'border-l-green-500'
                                : savedWhatsAppUrl
                                    ? 'border-l-amber-500'
                                    : 'border-l-gray-400'
                        }`}
                        style={{
                            borderTopColor: 'var(--admin-border)',
                            borderRightColor: 'var(--admin-border)',
                            borderBottomColor: 'var(--admin-border)',
                        }}
                    >
                        <div className="flex items-start gap-3.5 min-w-0">
                            <div className="w-11 h-11 rounded-full bg-[#25D366] text-white flex items-center justify-center shrink-0">
                                <Phone size={20} />
                            </div>
                            <div className="min-w-0 space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                    <p className="text-xs font-bold uppercase opacity-65 tracking-wider">
                                        Current WhatsApp Inbox Number
                                    </p>
                                    <span
                                        className={`text-[10px] px-2 py-0.5 font-bold uppercase tracking-wider ${
                                            savedWhatsAppUrl && settings.whatsapp_enabled
                                                ? 'bg-green-600 text-white'
                                                : savedWhatsAppUrl
                                                    ? 'bg-amber-600 text-white'
                                                    : 'bg-gray-500 text-white'
                                        }`}
                                    >
                                        {savedWhatsAppUrl && settings.whatsapp_enabled
                                            ? 'Live on Home Page'
                                            : savedWhatsAppUrl
                                                ? 'Saved (Icon Hidden)'
                                                : 'No Number Set'}
                                    </span>
                                </div>
                                <p className="text-lg font-bold font-mono truncate">
                                    {savedWhatsAppUrl || 'Not configured yet'}
                                </p>
                                <p className="text-xs opacity-65">
                                    {savedWhatsAppUrl
                                        ? 'Tapping the WhatsApp icon on the Home page opens directly into this number’s WhatsApp chat inbox.'
                                        : 'Add a WhatsApp phone number below so visitors go directly to your WhatsApp inbox to register.'}
                                </p>
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <button
                                type="button"
                                onClick={() => whatsAppInputRef.current?.focus()}
                                className="border-2 px-3.5 py-2 text-xs font-bold uppercase inline-flex items-center gap-1.5 hover:opacity-75 cursor-pointer"
                                style={{ borderColor: 'var(--admin-border)' }}
                            >
                                {savedWhatsAppUrl ? <Edit2 size={14} /> : <Plus size={14} />}
                                <span>{savedWhatsAppUrl ? 'Edit Number' : 'Add Number'}</span>
                            </button>

                            {resolvedWhatsAppPreviewHref && !whatsAppValidationWarning && (
                                <>
                                    <a
                                        href={resolvedWhatsAppPreviewHref}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="border-2 px-3.5 py-2 text-xs font-bold uppercase inline-flex items-center gap-1.5 hover:opacity-75"
                                        style={{ borderColor: 'var(--admin-border)' }}
                                        title="Open this WhatsApp inbox in a new tab to test"
                                    >
                                        <ExternalLink size={14} />
                                        <span>Test Inbox</span>
                                    </a>
                                    <button
                                        type="button"
                                        onClick={handleCopyWhatsAppLink}
                                        className="border-2 px-3.5 py-2 text-xs font-bold uppercase inline-flex items-center gap-1.5 hover:opacity-75 cursor-pointer"
                                        style={{ borderColor: 'var(--admin-border)' }}
                                    >
                                        {copiedLink ? <Check size={14} /> : <Copy size={14} />}
                                        <span>{copiedLink ? 'Copied' : 'Copy Link'}</span>
                                    </button>
                                </>
                            )}

                            {savedWhatsAppUrl && (
                                <button
                                    type="button"
                                    disabled={deletingNumber}
                                    onClick={handleDeleteWhatsAppNumber}
                                    className="border-2 border-red-500 text-red-500 px-3.5 py-2 text-xs font-bold uppercase inline-flex items-center gap-1.5 hover:bg-red-500 hover:text-white transition-colors cursor-pointer disabled:opacity-50"
                                >
                                    <Trash2 size={14} />
                                    <span>{deletingNumber ? 'Deleting...' : 'Delete Number'}</span>
                                </button>
                            )}
                        </div>
                    </div>

                <div className="grid grid-cols-1 lg:grid-cols-5 gap-8">
                    {/* Settings Form */}
                    <form
                        onSubmit={handleSaveSettings}
                        className="lg:col-span-3 border-2 p-6 md:p-8 space-y-6"
                        style={{ borderColor: 'var(--admin-border)' }}
                    >
                        <div>
                            <h2 className="text-xl font-bold uppercase tracking-tight">
                                WhatsApp Registration Icon Settings
                            </h2>
                            <p className="text-sm opacity-70 mt-1">
                                Add, edit, or delete the WhatsApp inbox number and control icon visibility, position, and hover tooltip.
                            </p>
                        </div>

                        {/* WhatsApp Phone Number (Primary Field) */}
                        <div className="space-y-2">
                            <label className="block text-sm font-bold uppercase opacity-80">
                                WhatsApp Phone Number (Direct Inbox) *
                            </label>
                            <div className="flex gap-2">
                                <input
                                    ref={whatsAppInputRef}
                                    type="text"
                                    value={settings.whatsapp_url}
                                    onChange={(e) =>
                                        setSettings((prev) => ({
                                            ...prev,
                                            whatsapp_url: e.target.value,
                                        }))
                                    }
                                    placeholder="e.g. +256 756 933 395"
                                    className="flex-1 px-4 py-3 border-2 bg-transparent font-mono font-medium"
                                    style={{ borderColor: 'var(--admin-border)' }}
                                />
                                {settings.whatsapp_url && (
                                    <button
                                        type="button"
                                        onClick={() =>
                                            setSettings((prev) => ({
                                                ...prev,
                                                whatsapp_url: '',
                                            }))
                                        }
                                        className="px-3.5 border-2 text-xs font-bold uppercase hover:opacity-75 cursor-pointer"
                                        style={{ borderColor: 'var(--admin-border)' }}
                                        title="Clear input"
                                    >
                                        <X size={16} />
                                    </button>
                                )}
                            </div>
                            {whatsAppValidationWarning ? (
                                <p className="text-xs font-semibold text-amber-600 dark:text-amber-400 flex items-center gap-1.5">
                                    <AlertTriangle size={14} className="shrink-0" />
                                    <span>{whatsAppValidationWarning}</span>
                                </p>
                            ) : (
                                <p className="text-xs opacity-65">
                                    Enter the number with country code (e.g. <code className="font-mono">+256756933395</code>). When visitors tap the icon, WhatsApp automatically opens a direct chat inbox with this number.
                                </p>
                            )}
                        </div>

                        {/* Show / Hide Toggle */}
                        <div
                            className="p-4 border-2 flex items-center justify-between gap-4"
                            style={{ borderColor: 'var(--admin-border)' }}
                        >
                            <div>
                                <p className="font-bold text-sm uppercase">Show WhatsApp Icon</p>
                                <p className="text-xs opacity-70 mt-0.5">
                                    Turn off to hide the WhatsApp icon from visitors while keeping your number saved
                                </p>
                            </div>
                            <button
                                type="button"
                                role="switch"
                                aria-checked={settings.whatsapp_enabled}
                                onClick={() =>
                                    setSettings((prev) => ({
                                        ...prev,
                                        whatsapp_enabled: !prev.whatsapp_enabled,
                                    }))
                                }
                                className={`relative w-14 h-8 rounded-full transition-colors cursor-pointer shrink-0 border-2 ${
                                    settings.whatsapp_enabled
                                        ? 'bg-green-600 border-green-600'
                                        : 'bg-gray-400 border-gray-400'
                                }`}
                            >
                                <span
                                    className={`block w-6 h-6 rounded-full bg-white transition-transform ${
                                        settings.whatsapp_enabled
                                            ? 'translate-x-6'
                                            : 'translate-x-0.5'
                                    }`}
                                />
                            </button>
                        </div>

                        {/* Position Selector: Left vs Right */}
                        <div className="space-y-3">
                            <label className="block text-sm font-bold uppercase opacity-80">
                                Fixed Position on Page
                            </label>
                            <div className="grid grid-cols-2 gap-4">
                                {(['left', 'right'] as WhatsAppPosition[]).map((pos) => {
                                    const selected = settings.whatsapp_position === pos
                                    return (
                                        <button
                                            key={pos}
                                            type="button"
                                            onClick={() =>
                                                setSettings((prev) => ({
                                                    ...prev,
                                                    whatsapp_position: pos,
                                                }))
                                            }
                                            className={`p-4 border-2 text-left transition-all cursor-pointer ${
                                                selected
                                                    ? 'opacity-100 shadow-[4px_4px_0_var(--admin-border)]'
                                                    : 'opacity-50 hover:opacity-80'
                                            }`}
                                            style={{ borderColor: 'var(--admin-border)' }}
                                        >
                                            <div
                                                className="relative h-20 border border-dashed mb-3 flex items-center justify-center"
                                                style={{ borderColor: 'var(--admin-border)' }}
                                            >
                                                <span className="text-[10px] uppercase opacity-40 font-mono">
                                                    Home Page
                                                </span>
                                                <span
                                                    className={`absolute bottom-2 w-6 h-6 rounded-full bg-[#25D366] flex items-center justify-center text-white text-[10px] font-bold ${
                                                        pos === 'left' ? 'left-2' : 'right-2'
                                                    }`}
                                                >
                                                    W
                                                </span>
                                            </div>
                                            <p className="font-bold text-sm uppercase">
                                                {pos === 'left' ? 'Left Side' : 'Right Side'}
                                            </p>
                                            <p className="text-xs opacity-70">
                                                Fixed bottom-{pos} of screen
                                            </p>
                                        </button>
                                    )
                                })}
                            </div>
                        </div>

                        {/* Pre-filled Registration Message */}
                        <div className="space-y-2">
                            <label className="block text-sm font-bold uppercase opacity-80">
                                Pre-filled Inbox Message (Optional)
                            </label>
                            <input
                                type="text"
                                value={settings.whatsapp_prefill_message}
                                onChange={(e) =>
                                    setSettings((prev) => ({
                                        ...prev,
                                        whatsapp_prefill_message: e.target.value,
                                    }))
                                }
                                placeholder="Hello, I would like to register."
                                className="w-full px-4 py-3 border-2 bg-transparent font-medium"
                                style={{ borderColor: 'var(--admin-border)' }}
                            />
                            <p className="text-xs opacity-65">
                                Automatically pre-fills the visitor’s message box inside your WhatsApp inbox (leave blank for an empty message box).
                            </p>
                        </div>

                        {/* Hover Tooltip Message */}
                        <div className="space-y-2">
                            <label className="block text-sm font-bold uppercase opacity-80">
                                Cursor Hover Message
                            </label>
                            <input
                                type="text"
                                value={settings.whatsapp_hover_message}
                                onChange={(e) =>
                                    setSettings((prev) => ({
                                        ...prev,
                                        whatsapp_hover_message: e.target.value,
                                    }))
                                }
                                placeholder="Click here to register on WhatsApp"
                                required
                                className="w-full px-4 py-3 border-2 bg-transparent font-medium"
                                style={{ borderColor: 'var(--admin-border)' }}
                            />
                            <p className="text-xs opacity-65">
                                Message displayed beside the WhatsApp icon whenever a user hovers their cursor over it.
                            </p>
                        </div>

                        {/* Resolved Direct Inbox Link Preview */}
                        {resolvedWhatsAppPreviewHref && !whatsAppValidationWarning && (
                            <div
                                className="p-3 border border-dashed text-xs font-mono break-all opacity-80"
                                style={{ borderColor: 'var(--admin-border)' }}
                            >
                                <span className="font-bold uppercase">Direct Inbox URL: </span>
                                {resolvedWhatsAppPreviewHref}
                            </div>
                        )}

                        <div className="flex flex-wrap items-center gap-3 pt-2">
                            <button
                                type="submit"
                                disabled={savingSettings}
                                className="admin-button px-8 py-3.5 text-sm font-bold uppercase tracking-wider inline-flex items-center gap-2 disabled:opacity-50"
                            >
                                <Save size={18} />
                                <span>
                                    {savingSettings
                                        ? 'Saving...'
                                        : savedWhatsAppUrl
                                            ? 'Save Changes'
                                            : 'Add WhatsApp Number'}
                                </span>
                            </button>
                            <button
                                type="button"
                                onClick={handleResetWhatsAppDefaults}
                                className="border-2 px-5 py-3.5 text-xs font-bold uppercase tracking-wider inline-flex items-center gap-2 hover:opacity-75 cursor-pointer"
                                style={{ borderColor: 'var(--admin-border)' }}
                            >
                                <RotateCcw size={15} />
                                <span>Reset Defaults</span>
                            </button>
                        </div>
                    </form>

                    {/* Live Interactive Widget Preview */}
                    <div className="lg:col-span-2 space-y-4">
                        <div
                            className="border-2 p-6 space-y-4"
                            style={{ borderColor: 'var(--admin-border)' }}
                        >
                            <div>
                                <h3 className="text-lg font-bold uppercase tracking-tight">
                                    Interactive Preview
                                </h3>
                                <p className="text-xs opacity-70 mt-1">
                                    Move your cursor over the WhatsApp icon below to test the hover message and placement.
                                </p>
                            </div>

                            <div
                                className="relative h-80 border-2 overflow-hidden bg-neutral-900 text-white flex flex-col items-center justify-center p-6 text-center"
                                style={{ borderColor: 'var(--admin-border)' }}
                            >
                                {activeImages.length > 0 ? (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img
                                        src={activeImages[0].image_url}
                                        alt="Preview backdrop"
                                        className="absolute inset-0 w-full h-full object-cover opacity-50"
                                    />
                                ) : null}

                                <div className="relative z-10 bg-black/60 px-4 py-2 text-xs uppercase tracking-wider font-bold">
                                    {settings.whatsapp_enabled
                                        ? `Icon Fixed on ${settings.whatsapp_position.toUpperCase()} — Hover to Test`
                                        : 'WhatsApp Icon is Currently HIDDEN'}
                                </div>

                                <WhatsAppFloatingButton settings={settings} previewMode />
                            </div>
                        </div>
                    </div>
                </div>
                </div>
            )}

            {/* ADD IMAGE BY URL MODAL */}
            {showAddUrlModal && (
                <div
                    className="fixed inset-0 bg-black/80 z-50 flex items-center justify-center p-4"
                    onClick={() => setShowAddUrlModal(false)}
                >
                    <div
                        className="max-w-lg w-full admin-panel border-2 p-6 space-y-5 max-h-[90vh] overflow-y-auto"
                        style={{ borderColor: 'var(--admin-border)' }}
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="flex justify-between items-center">
                            <h3 className="text-xl font-bold uppercase">Add Image by URL</h3>
                            <button
                                type="button"
                                onClick={() => setShowAddUrlModal(false)}
                                className="p-1 hover:opacity-70 cursor-pointer"
                            >
                                <X size={22} />
                            </button>
                        </div>

                        <form onSubmit={handleAddByUrl} className="space-y-4">
                            <div>
                                <label className="block text-xs font-bold uppercase mb-1.5 opacity-80">
                                    Image URL *
                                </label>
                                <input
                                    type="url"
                                    required
                                    value={newUrlForm.image_url}
                                    onChange={(e) =>
                                        setNewUrlForm({ ...newUrlForm, image_url: e.target.value })
                                    }
                                    placeholder="https://example.com/image.jpg"
                                    className="w-full px-3 py-2.5 border-2 bg-transparent text-sm"
                                    style={{ borderColor: 'var(--admin-border)' }}
                                />
                            </div>

                            {newUrlForm.image_url.trim() && (
                                <div
                                    className="border-2 h-40 overflow-hidden bg-black/10 flex items-center justify-center"
                                    style={{ borderColor: 'var(--admin-border)' }}
                                >
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img
                                        src={newUrlForm.image_url}
                                        alt="Preview"
                                        className="max-h-full max-w-full object-contain"
                                    />
                                </div>
                            )}

                            <div>
                                <label className="block text-xs font-bold uppercase mb-1.5 opacity-80">
                                    Title (Admin Reference)
                                </label>
                                <input
                                    type="text"
                                    value={newUrlForm.title}
                                    onChange={(e) =>
                                        setNewUrlForm({ ...newUrlForm, title: e.target.value })
                                    }
                                    placeholder="e.g. Hero Banner 1"
                                    className="w-full px-3 py-2.5 border-2 bg-transparent text-sm"
                                    style={{ borderColor: 'var(--admin-border)' }}
                                />
                            </div>

                            <div>
                                <label className="block text-xs font-bold uppercase mb-1.5 opacity-80">
                                    Alt Text (Accessibility)
                                </label>
                                <input
                                    type="text"
                                    value={newUrlForm.alt_text}
                                    onChange={(e) =>
                                        setNewUrlForm({ ...newUrlForm, alt_text: e.target.value })
                                    }
                                    placeholder="Short description of the image"
                                    className="w-full px-3 py-2.5 border-2 bg-transparent text-sm"
                                    style={{ borderColor: 'var(--admin-border)' }}
                                />
                            </div>

                            <div>
                                <label className="block text-xs font-bold uppercase mb-1.5 opacity-80">
                                    Optional Click Link URL
                                </label>
                                <input
                                    type="text"
                                    value={newUrlForm.link_url}
                                    onChange={(e) =>
                                        setNewUrlForm({ ...newUrlForm, link_url: e.target.value })
                                    }
                                    placeholder="Leave blank for non-clickable image"
                                    className="w-full px-3 py-2.5 border-2 bg-transparent text-sm"
                                    style={{ borderColor: 'var(--admin-border)' }}
                                />
                            </div>

                            <label className="flex items-center gap-2.5 cursor-pointer pt-1">
                                <input
                                    type="checkbox"
                                    checked={newUrlForm.is_active}
                                    onChange={(e) =>
                                        setNewUrlForm({ ...newUrlForm, is_active: e.target.checked })
                                    }
                                    className="w-4 h-4 cursor-pointer"
                                />
                                <span className="text-xs font-bold uppercase">
                                    Visible on Home Page immediately
                                </span>
                            </label>

                            <div className="flex gap-3 pt-2">
                                <button
                                    type="submit"
                                    className="flex-1 admin-button py-3 text-xs font-bold uppercase tracking-wider"
                                >
                                    Add Image
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setShowAddUrlModal(false)}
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

            {/* EDIT IMAGE MODAL */}
            {editingImage && (
                <div
                    className="fixed inset-0 bg-black/80 z-50 flex items-center justify-center p-4"
                    onClick={() => setEditingImage(null)}
                >
                    <div
                        className="max-w-xl w-full admin-panel border-2 p-6 space-y-5 max-h-[90vh] overflow-y-auto"
                        style={{ borderColor: 'var(--admin-border)' }}
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="flex justify-between items-center">
                            <h3 className="text-xl font-bold uppercase">Edit Image</h3>
                            <button
                                type="button"
                                onClick={() => setEditingImage(null)}
                                className="p-1 hover:opacity-70 cursor-pointer"
                            >
                                <X size={22} />
                            </button>
                        </div>

                        <form onSubmit={handleSaveEdit} className="space-y-4">
                            {/* Current Image Preview + Replace Upload */}
                            <div
                                className="border-2 p-3 space-y-3"
                                style={{ borderColor: 'var(--admin-border)' }}
                            >
                                <div className="h-48 overflow-hidden flex items-center justify-center bg-black/10">
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img
                                        src={editForm.image_url}
                                        alt={editForm.alt_text || 'Editing preview'}
                                        className="max-h-full max-w-full object-contain"
                                    />
                                </div>
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <span className="text-xs opacity-70">
                                        Want to swap this image file while keeping its order?
                                    </span>
                                    <input
                                        ref={replaceFileInputRef}
                                        type="file"
                                        accept="image/*"
                                        onChange={handleReplaceImageFile}
                                        className="hidden"
                                    />
                                    <button
                                        type="button"
                                        disabled={replacingFile}
                                        onClick={() => replaceFileInputRef.current?.click()}
                                        className="border-2 px-3 py-1.5 text-xs font-bold uppercase inline-flex items-center gap-1.5 hover:opacity-75 cursor-pointer disabled:opacity-50"
                                        style={{ borderColor: 'var(--admin-border)' }}
                                    >
                                        <Upload size={14} />
                                        <span>
                                            {replacingFile ? 'Uploading...' : 'Replace Image File'}
                                        </span>
                                    </button>
                                </div>
                            </div>

                            <div>
                                <label className="block text-xs font-bold uppercase mb-1.5 opacity-80">
                                    Image URL *
                                </label>
                                <input
                                    type="text"
                                    required
                                    value={editForm.image_url}
                                    onChange={(e) =>
                                        setEditForm({ ...editForm, image_url: e.target.value })
                                    }
                                    className="w-full px-3 py-2.5 border-2 bg-transparent text-sm font-mono"
                                    style={{ borderColor: 'var(--admin-border)' }}
                                />
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-xs font-bold uppercase mb-1.5 opacity-80">
                                        Title
                                    </label>
                                    <input
                                        type="text"
                                        value={editForm.title}
                                        onChange={(e) =>
                                            setEditForm({ ...editForm, title: e.target.value })
                                        }
                                        placeholder="Image title"
                                        className="w-full px-3 py-2.5 border-2 bg-transparent text-sm"
                                        style={{ borderColor: 'var(--admin-border)' }}
                                    />
                                </div>

                                <div>
                                    <label className="block text-xs font-bold uppercase mb-1.5 opacity-80">
                                        Display Order (Position)
                                    </label>
                                    <input
                                        type="number"
                                        min={0}
                                        value={editForm.position}
                                        onChange={(e) =>
                                            setEditForm({
                                                ...editForm,
                                                position: parseInt(e.target.value, 10) || 0,
                                            })
                                        }
                                        className="w-full px-3 py-2.5 border-2 bg-transparent text-sm"
                                        style={{ borderColor: 'var(--admin-border)' }}
                                    />
                                </div>
                            </div>

                            <div>
                                <label className="block text-xs font-bold uppercase mb-1.5 opacity-80">
                                    Alt Text (Accessibility)
                                </label>
                                <input
                                    type="text"
                                    value={editForm.alt_text}
                                    onChange={(e) =>
                                        setEditForm({ ...editForm, alt_text: e.target.value })
                                    }
                                    placeholder="Describe image for screen readers"
                                    className="w-full px-3 py-2.5 border-2 bg-transparent text-sm"
                                    style={{ borderColor: 'var(--admin-border)' }}
                                />
                            </div>

                            <div>
                                <label className="block text-xs font-bold uppercase mb-1.5 opacity-80">
                                    Optional Click Link URL
                                </label>
                                <input
                                    type="text"
                                    value={editForm.link_url}
                                    onChange={(e) =>
                                        setEditForm({ ...editForm, link_url: e.target.value })
                                    }
                                    placeholder="https://... (leave blank if none)"
                                    className="w-full px-3 py-2.5 border-2 bg-transparent text-sm"
                                    style={{ borderColor: 'var(--admin-border)' }}
                                />
                            </div>

                            <label className="flex items-center gap-2.5 cursor-pointer pt-1">
                                <input
                                    type="checkbox"
                                    checked={editForm.is_active}
                                    onChange={(e) =>
                                        setEditForm({ ...editForm, is_active: e.target.checked })
                                    }
                                    className="w-4 h-4 cursor-pointer"
                                />
                                <span className="text-xs font-bold uppercase">
                                    Visible on Home Page
                                </span>
                            </label>

                            <div className="flex gap-3 pt-2">
                                <button
                                    type="submit"
                                    disabled={savingEdit}
                                    className="flex-1 admin-button py-3 text-xs font-bold uppercase tracking-wider inline-flex items-center justify-center gap-2 disabled:opacity-50"
                                >
                                    <Save size={16} />
                                    <span>{savingEdit ? 'Saving...' : 'Save Changes'}</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setEditingImage(null)}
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

            {/* SINGLE IMAGE LIGHTBOX MODAL */}
            {lightboxImage && (
                <div
                    className="fixed inset-0 bg-black/85 z-50 flex items-center justify-center p-4"
                    onClick={() => setLightboxImage(null)}
                >
                    <div
                        className="max-w-4xl w-full admin-panel border-2 p-5 space-y-4 max-h-[92vh] flex flex-col"
                        style={{ borderColor: 'var(--admin-border)' }}
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="flex justify-between items-center">
                            <h3 className="font-bold uppercase truncate pr-4">
                                {lightboxImage.title || 'Image Preview'}
                            </h3>
                            <button
                                type="button"
                                onClick={() => setLightboxImage(null)}
                                className="p-1 hover:opacity-70 cursor-pointer"
                            >
                                <X size={22} />
                            </button>
                        </div>
                        <div className="flex-1 overflow-auto flex items-center justify-center bg-black/20">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                                src={lightboxImage.image_url}
                                alt={lightboxImage.alt_text || lightboxImage.title || 'Preview'}
                                className="max-w-full max-h-[75vh] object-contain"
                            />
                        </div>
                    </div>
                </div>
            )}

            {/* LIVE FULL-COLUMN PAGE PREVIEW MODAL */}
            {showLivePreview && (
                <div
                    className="fixed inset-0 bg-black/85 z-50 flex items-center justify-center p-4"
                    onClick={() => setShowLivePreview(false)}
                >
                    <div
                        className="max-w-4xl w-full h-[88vh] admin-panel border-2 flex flex-col overflow-hidden"
                        style={{ borderColor: 'var(--admin-border)' }}
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div
                            className="px-5 py-4 border-b-2 flex items-center justify-between shrink-0"
                            style={{ borderColor: 'var(--admin-border)' }}
                        >
                            <div>
                                <h3 className="font-bold uppercase text-base">
                                    Home Page Live Preview (Zero Vertical Spacing)
                                </h3>
                                <p className="text-xs opacity-65">
                                    Showing {activeImages.length} visible image
                                    {activeImages.length !== 1 ? 's' : ''} • WhatsApp Icon:{' '}
                                    {settings.whatsapp_enabled
                                        ? `Fixed ${settings.whatsapp_position}`
                                        : 'Hidden'}
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setShowLivePreview(false)}
                                className="p-1.5 hover:opacity-70 cursor-pointer"
                            >
                                <X size={22} />
                            </button>
                        </div>

                        <div className="relative flex-1 bg-black overflow-hidden">
                            <div className="h-full overflow-y-auto">
                                {activeImages.length > 0 ? (
                                    <HomepageGallery
                                        images={activeImages}
                                        previewWidthClass="w-full sm:w-[82%] max-w-[680px]"
                                    />
                                ) : (
                                    <div className="h-full flex items-center justify-center text-white/50 text-sm">
                                        No visible images to preview yet.
                                    </div>
                                )}
                            </div>

                            <WhatsAppFloatingButton settings={settings} previewMode />
                        </div>
                    </div>
                </div>
            )}
        </div>
    )
}
