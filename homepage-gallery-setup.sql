-- =========================================================================
-- Migration Script: Homepage Vertical Image Gallery & WhatsApp Registration
-- Run this script in your Supabase SQL Editor (Dashboard -> SQL Editor -> New query)
-- =========================================================================

-- Enable UUID extension if not already enabled
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Ensure update_updated_at_column() trigger function exists
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- =========================================================================
-- 1. HOMEPAGE IMAGES TABLE
-- =========================================================================
CREATE TABLE IF NOT EXISTS public.homepage_images (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    image_url TEXT NOT NULL,
    storage_path TEXT,
    title TEXT,
    alt_text TEXT,
    link_url TEXT,
    position INTEGER NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    created_by UUID REFERENCES public.users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_homepage_images_active ON public.homepage_images(is_active);
CREATE INDEX IF NOT EXISTS idx_homepage_images_position ON public.homepage_images(position ASC);

DROP TRIGGER IF EXISTS update_homepage_images_updated_at ON public.homepage_images;
CREATE TRIGGER update_homepage_images_updated_at
    BEFORE UPDATE ON public.homepage_images
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

ALTER TABLE public.homepage_images ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Homepage images viewable by all" ON public.homepage_images;
CREATE POLICY "Homepage images viewable by all"
    ON public.homepage_images FOR SELECT
    TO anon, authenticated
    USING (is_active = true);

DROP POLICY IF EXISTS "Homepage images manageable by admins" ON public.homepage_images;
CREATE POLICY "Homepage images manageable by admins"
    ON public.homepage_images FOR ALL
    TO authenticated
    USING (true)
    WITH CHECK (true);

-- =========================================================================
-- 2. HOMEPAGE SETTINGS TABLE (WhatsApp Registration Icon Settings)
-- =========================================================================
CREATE TABLE IF NOT EXISTS public.homepage_settings (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    whatsapp_enabled BOOLEAN NOT NULL DEFAULT true,
    whatsapp_position TEXT NOT NULL DEFAULT 'right' CHECK (whatsapp_position IN ('left', 'right')),
    whatsapp_url TEXT DEFAULT '',
    whatsapp_prefill_message TEXT DEFAULT 'Hello, I would like to register.',
    whatsapp_hover_message TEXT NOT NULL DEFAULT 'Click here to register on WhatsApp',
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_by UUID REFERENCES public.users(id) ON DELETE SET NULL
);

DROP TRIGGER IF EXISTS update_homepage_settings_updated_at ON public.homepage_settings;
CREATE TRIGGER update_homepage_settings_updated_at
    BEFORE UPDATE ON public.homepage_settings
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

ALTER TABLE public.homepage_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Homepage settings viewable by all" ON public.homepage_settings;
CREATE POLICY "Homepage settings viewable by all"
    ON public.homepage_settings FOR SELECT
    TO anon, authenticated
    USING (true);

DROP POLICY IF EXISTS "Homepage settings manageable by admins" ON public.homepage_settings;
CREATE POLICY "Homepage settings manageable by admins"
    ON public.homepage_settings FOR ALL
    TO authenticated
    USING (true)
    WITH CHECK (true);

-- Insert default settings row if none exists
INSERT INTO public.homepage_settings (
    whatsapp_enabled,
    whatsapp_position,
    whatsapp_url,
    whatsapp_prefill_message,
    whatsapp_hover_message
)
SELECT
    true,
    'right',
    '',
    'Hello, I would like to register.',
    'Click here to register on WhatsApp'
WHERE NOT EXISTS (SELECT 1 FROM public.homepage_settings);

-- =========================================================================
-- 3. STORAGE BUCKET FOR HOMEPAGE IMAGES
-- =========================================================================
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'homepage-images',
    'homepage-images',
    true,
    52428800,
    ARRAY['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/svg+xml', 'image/avif']::text[]
)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Homepage images are publicly accessible" ON storage.objects;
CREATE POLICY "Homepage images are publicly accessible"
    ON storage.objects FOR SELECT
    TO public
    USING (bucket_id = 'homepage-images');

DROP POLICY IF EXISTS "Authenticated users can upload homepage images" ON storage.objects;
CREATE POLICY "Authenticated users can upload homepage images"
    ON storage.objects FOR INSERT
    TO authenticated
    WITH CHECK (bucket_id = 'homepage-images');

DROP POLICY IF EXISTS "Authenticated users can update homepage images" ON storage.objects;
CREATE POLICY "Authenticated users can update homepage images"
    ON storage.objects FOR UPDATE
    TO authenticated
    USING (bucket_id = 'homepage-images');

DROP POLICY IF EXISTS "Authenticated users can delete homepage images" ON storage.objects;
CREATE POLICY "Authenticated users can delete homepage images"
    ON storage.objects FOR DELETE
    TO authenticated
    USING (bucket_id = 'homepage-images');
