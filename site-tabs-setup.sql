-- =========================================================================
-- Migration Script: Dynamic Navigation Tabs & Custom Pages Management
-- Run this script in your Supabase SQL Editor (Dashboard -> SQL Editor -> New query)
-- =========================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- =========================================================================
-- 1. SITE TABS TABLE
-- Stores both the 4 built-in navigation tabs (protected, untouched content)
-- and any new custom tabs created by the System Admin.
-- =========================================================================
CREATE TABLE IF NOT EXISTS public.site_tabs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name TEXT NOT NULL,
    slug TEXT UNIQUE NOT NULL,
    path TEXT NOT NULL,
    tab_type TEXT NOT NULL DEFAULT 'page' CHECK (tab_type IN ('page', 'gallery', 'external_link')),
    layout_style TEXT NOT NULL DEFAULT 'two_column' CHECK (layout_style IN ('two_column', 'centered', 'gallery')),
    is_system BOOLEAN NOT NULL DEFAULT false,
    is_visible BOOLEAN NOT NULL DEFAULT true,
    position INTEGER NOT NULL DEFAULT 0,
    open_in_new_tab BOOLEAN NOT NULL DEFAULT false,
    external_url TEXT,
    page_subtitle TEXT,
    page_heading TEXT,
    page_body TEXT,
    cta_label TEXT,
    cta_url TEXT,
    media_items JSONB NOT NULL DEFAULT '[]'::jsonb,
    meta_title TEXT,
    meta_description TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    created_by UUID REFERENCES public.users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_site_tabs_visible ON public.site_tabs(is_visible);
CREATE INDEX IF NOT EXISTS idx_site_tabs_position ON public.site_tabs(position ASC);
CREATE INDEX IF NOT EXISTS idx_site_tabs_slug ON public.site_tabs(slug);

DROP TRIGGER IF EXISTS update_site_tabs_updated_at ON public.site_tabs;
CREATE TRIGGER update_site_tabs_updated_at
    BEFORE UPDATE ON public.site_tabs
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

ALTER TABLE public.site_tabs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Visible site tabs viewable by all" ON public.site_tabs;
CREATE POLICY "Visible site tabs viewable by all"
    ON public.site_tabs FOR SELECT
    TO anon, authenticated
    USING (is_visible = true);

DROP POLICY IF EXISTS "Site tabs manageable by admins" ON public.site_tabs;
CREATE POLICY "Site tabs manageable by admins"
    ON public.site_tabs FOR ALL
    TO authenticated
    USING (true)
    WITH CHECK (true);

-- =========================================================================
-- 2. SEED EXISTING BUILT-IN TABS (Untouched routes, visibility controllable)
-- =========================================================================
INSERT INTO public.site_tabs (name, slug, path, tab_type, layout_style, is_system, is_visible, position)
VALUES
    ('Home', 'home', '/', 'gallery', 'gallery', true, true, 0),
    ('About', 'about', '/about', 'page', 'two_column', true, true, 1),
    ('Kinsmen', 'kinsmen', '/kinsmen', 'page', 'two_column', true, true, 2),
    ('Collaborate', 'collaborate', '/collaborate', 'page', 'two_column', true, true, 3)
ON CONFLICT (slug) DO NOTHING;

-- =========================================================================
-- 3. STORAGE BUCKET FOR CUSTOM TAB MEDIA
-- =========================================================================
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'tab-media',
    'tab-media',
    true,
    52428800,
    ARRAY['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/svg+xml', 'image/avif', 'video/mp4', 'video/webm', 'video/quicktime']::text[]
)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Tab media files are publicly accessible" ON storage.objects;
CREATE POLICY "Tab media files are publicly accessible"
    ON storage.objects FOR SELECT
    TO public
    USING (bucket_id = 'tab-media');

DROP POLICY IF EXISTS "Authenticated users can upload tab media" ON storage.objects;
CREATE POLICY "Authenticated users can upload tab media"
    ON storage.objects FOR INSERT
    TO authenticated
    WITH CHECK (bucket_id = 'tab-media');

DROP POLICY IF EXISTS "Authenticated users can update tab media" ON storage.objects;
CREATE POLICY "Authenticated users can update tab media"
    ON storage.objects FOR UPDATE
    TO authenticated
    USING (bucket_id = 'tab-media');

DROP POLICY IF EXISTS "Authenticated users can delete tab media" ON storage.objects;
CREATE POLICY "Authenticated users can delete tab media"
    ON storage.objects FOR DELETE
    TO authenticated
    USING (bucket_id = 'tab-media');
