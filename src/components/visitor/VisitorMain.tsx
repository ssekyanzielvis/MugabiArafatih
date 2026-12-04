'use client'

import { usePathname } from 'next/navigation'

interface VisitorMainProps {
    children: React.ReactNode
    galleryPaths?: string[]
}

export default function VisitorMain({
    children,
    galleryPaths = ['/'],
}: VisitorMainProps) {
    const pathname = usePathname()
    const isGalleryPage = galleryPaths.includes(pathname)

    if (isGalleryPage) {
        return (
            <main className="flex-1 w-full flex flex-col items-center p-0 m-0">
                {children}
            </main>
        )
    }

    return (
        <main
            className="flex-1 w-full flex flex-col justify-center items-center"
            style={{
                paddingLeft: '2cm',
                paddingRight: '2cm',
                paddingTop: '1rem',
                paddingBottom: '2rem',
            }}
        >
            <div className="w-full max-w-7xl mx-auto flex-1 flex flex-col justify-center items-center">
                {children}
            </div>
        </main>
    )
}
