'use client'

import type { HomepageImage } from '@/types/homepage.types'

interface HomepageGalleryProps {
    images: HomepageImage[]
    /** Optional override class for column sizing inside admin preview modal */
    previewWidthClass?: string
}

export default function HomepageGallery({
    images,
    previewWidthClass,
}: HomepageGalleryProps) {
    const columnWidthClass =
        previewWidthClass || 'w-full sm:w-[82%] max-w-[768px]'

    return (
        <div
            className="homepage-gallery w-full flex flex-col items-center p-0 m-0 gap-0 leading-none"
            style={{ fontSize: 0 }}
        >
            <div
                className={`${columnWidthClass} mx-auto flex flex-col p-0 m-0 gap-0 leading-none`}
                style={{ fontSize: 0, lineHeight: 0 }}
            >
                {images.map((image, index) => {
                    const altText =
                        image.alt_text || image.title || `Homepage image ${index + 1}`

                    const imageElement = (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                            src={image.image_url}
                            alt={altText}
                            loading={index < 2 ? 'eager' : 'lazy'}
                            decoding="async"
                            className="block w-full h-auto m-0 p-0 align-bottom select-none"
                            style={{ display: 'block', margin: 0, padding: 0 }}
                        />
                    )

                    if (image.link_url && image.link_url.trim()) {
                        const href = image.link_url.trim().startsWith('http')
                            ? image.link_url.trim()
                            : `https://${image.link_url.trim()}`

                        return (
                            <a
                                key={image.id}
                                href={href}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="block w-full m-0 p-0 leading-none focus:outline-none"
                                style={{
                                    display: 'block',
                                    margin: 0,
                                    padding: 0,
                                    lineHeight: 0,
                                }}
                            >
                                {imageElement}
                            </a>
                        )
                    }

                    return (
                        <div
                            key={image.id}
                            className="block w-full m-0 p-0 leading-none"
                            style={{
                                display: 'block',
                                margin: 0,
                                padding: 0,
                                lineHeight: 0,
                            }}
                        >
                            {imageElement}
                        </div>
                    )
                })}
            </div>
        </div>
    )
}
