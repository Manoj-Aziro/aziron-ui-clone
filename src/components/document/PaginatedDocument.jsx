'use client';

import { useRef, useState, useLayoutEffect } from 'react';
import PropTypes from 'prop-types';
import { PAGE_HEIGHT, PAGE_WIDTH } from '@/constants';

/**
 * Generic Paginated Document Component
 * Handles pagination for any document template
 */
export default function PaginatedDocument({
    Template,
    documentData,
    styleConfig,
    pageHeight = PAGE_HEIGHT,
    pageWidth = PAGE_WIDTH,
}) {
    const containerRef = useRef(null);
    const headerRef = useRef(null);
    const footerRef = useRef(null);
    const [pages, setPages] = useState([]);

    useLayoutEffect(() => {
        if (!containerRef.current) return;

        // Measure header and footer heights
        let headerHeight = 0;
        let footerHeight = 0;

        if (headerRef.current) {
            headerHeight = headerRef.current.offsetHeight;
        }
        if (footerRef.current) {
            footerHeight = footerRef.current.offsetHeight;
        }

        // Calculate available content height
        const pagePadding = 80;
        const footerBottomSpace = 40;
        const availableHeight = pageHeight - headerHeight - footerHeight - pagePadding - footerBottomSpace;
        const availableWidth = pageWidth - 80;

        // Create temporary container for measurement
        const tempContainer = document.createElement('div');
        tempContainer.style.width = `${availableWidth}px`;
        tempContainer.style.position = 'absolute';
        tempContainer.style.visibility = 'hidden';
        tempContainer.style.top = '-9999px';
        tempContainer.style.left = '0';
        tempContainer.className = styleConfig.content;

        document.body.appendChild(tempContainer);

        const allPages = [];
        let currentPageContent = document.createElement('div');

        // Process each section
        const sections = Array.from(containerRef.current.children);

        sections.forEach((section) => {
            const sectionElements = Array.from(section.children);

            sectionElements.forEach((element) => {
                const elementClone = element.cloneNode(true);
                currentPageContent.appendChild(elementClone);
                tempContainer.innerHTML = currentPageContent.innerHTML;
                const currentHeight = tempContainer.offsetHeight;

                if (currentHeight > availableHeight) {
                    currentPageContent.removeChild(elementClone);

                    if (currentPageContent.innerHTML.trim()) {
                        allPages.push(currentPageContent.cloneNode(true));
                    }

                    currentPageContent = document.createElement('div');
                    currentPageContent.appendChild(elementClone);

                    tempContainer.innerHTML = currentPageContent.innerHTML;
                    if (tempContainer.offsetHeight > availableHeight) {
                        const splitPages = splitLargeElement(
                            elementClone,
                            availableHeight,
                            availableWidth,
                            styleConfig,
                            tempContainer
                        );

                        splitPages.forEach((pagePart, index) => {
                            if (index === 0) {
                                currentPageContent.innerHTML = '';
                                currentPageContent.appendChild(pagePart);
                            } else {
                                if (currentPageContent.innerHTML.trim()) {
                                    allPages.push(currentPageContent.cloneNode(true));
                                }
                                currentPageContent = document.createElement('div');
                                currentPageContent.appendChild(pagePart);
                            }
                        });
                    }
                }
            });
        });

        if (currentPageContent.innerHTML.trim()) {
            allPages.push(currentPageContent.cloneNode(true));
        }

        document.body.removeChild(tempContainer);

        setPages(
            allPages.map((page) => ({
                __html: page.innerHTML,
            }))
        );
    }, [documentData, styleConfig, pageHeight, pageWidth]);

    const { header } = documentData;

    return (
        <div className={styleConfig.documentWrapper}>
            {/* Hidden source template for measurements */}
            <div ref={containerRef} style={{ position: 'absolute', visibility: 'hidden', top: '-9999px' }}>
                <Template documentData={documentData} styleConfig={styleConfig} />
            </div>

            {/* Header ref for measurement */}
            <div ref={headerRef} style={{ position: 'absolute', visibility: 'hidden', top: '-9999px' }}>
                {header && header.logo && (
                    <header className={styleConfig.header}>
                        <div className={styleConfig.logoContainer}>
                            <img src={header.logo} alt="Logo" className={styleConfig.logo} />
                        </div>
                    </header>
                )}
            </div>

            {/* Footer ref for measurement */}
            <div ref={footerRef} style={{ position: 'absolute', visibility: 'hidden', top: '-9999px' }}>
                <footer className={styleConfig.footer}>Page 1 of 1</footer>
            </div>

            {/* Render paginated pages */}
            {pages.map((page, idx) => (
                <div key={idx} className={styleConfig.page}>
                    {/* Header with logo only */}
                    {header && header.logo && (
                        <header className={styleConfig.header}>
                            <div className={styleConfig.logoContainer}>
                                <img src={header.logo} alt="Logo" className={styleConfig.logo} />
                            </div>
                        </header>
                    )}

                    {/* Page content */}
                    <main className={styleConfig.content} dangerouslySetInnerHTML={page} />

                    {/* Footer */}
                    <footer className={styleConfig.footer}>
                        Page {idx + 1} of {pages.length}
                    </footer>
                </div>
            ))}
        </div>
    );
}

/**
 * Helper to split large elements across pages
 */
function splitLargeElement(element, availableHeight, availableWidth, styleConfig, tempContainer) {
    const pages = [];
    const tagName = element.tagName.toLowerCase();

    if (tagName === 'ul' || tagName === 'ol') {
        const items = Array.from(element.children);
        let currentPage = document.createElement(tagName);
        currentPage.className = element.className;

        items.forEach((item) => {
            const itemClone = item.cloneNode(true);
            currentPage.appendChild(itemClone);
            tempContainer.innerHTML = currentPage.outerHTML;

            if (tempContainer.offsetHeight > availableHeight) {
                currentPage.removeChild(itemClone);

                if (currentPage.children.length > 0) {
                    pages.push(currentPage.cloneNode(true));
                }

                currentPage = document.createElement(tagName);
                currentPage.className = element.className;
                currentPage.appendChild(itemClone);
            }
        });

        if (currentPage.children.length > 0) {
            pages.push(currentPage);
        }
    } else {
        pages.push(element);
    }

    return pages.length > 0 ? pages : [element];
}

PaginatedDocument.propTypes = {
    Template: PropTypes.elementType.isRequired,
    documentData: PropTypes.object.isRequired,
    styleConfig: PropTypes.object.isRequired,
    pageHeight: PropTypes.number,
    pageWidth: PropTypes.number,
};
