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

    // Calculate available content height with safety margin
    const pagePadding = 80;
    const footerBottomSpace = 40;
    const safetyMargin = 20; // Extra margin to prevent overflow
    const availableHeight =
      pageHeight - headerHeight - footerHeight - pagePadding - footerBottomSpace - safetyMargin;
    const availableWidth = pageWidth - 80;

    // Create temporary container for measurement with exact styling
    const tempContainer = document.createElement('div');
    tempContainer.style.width = `${availableWidth}px`;
    tempContainer.style.maxWidth = `${availableWidth}px`;
    tempContainer.style.position = 'absolute';
    tempContainer.style.visibility = 'hidden';
    tempContainer.style.top = '-9999px';
    tempContainer.style.left = '0';
    tempContainer.style.overflow = 'hidden';
    tempContainer.style.overflowWrap = 'break-word';
    tempContainer.style.wordWrap = 'break-word';
    tempContainer.style.hyphens = 'auto';
    tempContainer.style.boxSizing = 'border-box';
    tempContainer.className = styleConfig.content;

    document.body.appendChild(tempContainer);

    const allPages = [];
    let currentPageContent = document.createElement('div');

    // Extract all individual elements for fine-grained pagination
    const allElements = [];

    function extractElements(node) {
      if (!node || !node.children) return;

      Array.from(node.children).forEach((child) => {
        const tagName = child.tagName?.toLowerCase();
        const hasChildren = child.children && child.children.length > 0;

        // Skip empty elements
        if (!child.textContent?.trim() && !child.querySelector('img')) {
          return;
        }

        // For section containers, extract their direct children
        if (tagName === 'section') {
          extractElements(child);
        }
        // For div containers, check if they have meaningful structure
        else if (tagName === 'div' && hasChildren) {
          // If div has multiple children, extract them individually
          const childCount = child.children.length;
          if (childCount > 1) {
            extractElements(child);
          } else {
            // Single child div - keep as unit
            allElements.push(child);
          }
        }
        // All other elements (h1-h6, p, ul, ol, table, etc.)
        else {
          allElements.push(child);
        }
      });
    }

    extractElements(containerRef.current);

    // Process each element individually for optimal page breaks
    allElements.forEach((element) => {
      const elementClone = element.cloneNode(true);
      currentPageContent.appendChild(elementClone);
      tempContainer.innerHTML = currentPageContent.innerHTML;
      // Use scrollHeight for accurate measurement including overflow
      const currentHeight = Math.max(tempContainer.offsetHeight, tempContainer.scrollHeight);

      if (currentHeight > availableHeight) {
        // Current page is full, remove the element that caused overflow
        currentPageContent.removeChild(elementClone);

        // Save current page if it has content
        if (currentPageContent.innerHTML.trim()) {
          allPages.push(currentPageContent.cloneNode(true));
        }

        // Start a new page with the overflowing element
        currentPageContent = document.createElement('div');
        currentPageContent.appendChild(elementClone);

        // Check if the element itself is too large for a single page
        tempContainer.innerHTML = currentPageContent.innerHTML;
        const elementHeight = Math.max(tempContainer.offsetHeight, tempContainer.scrollHeight);
        if (elementHeight > availableHeight) {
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

    if (currentPageContent.innerHTML.trim()) {
      allPages.push(currentPageContent.cloneNode(true));
    }

    document.body.removeChild(tempContainer);

    // Post-process pages to add inline styles for proper wrapping
    const processedPages = allPages.map((page) => {
      const tempDiv = document.createElement('div');
      tempDiv.innerHTML = page.innerHTML;

      // Find all flex containers and add wrapping styles
      const flexContainers = tempDiv.querySelectorAll('[class*="flex"], [style*="flex"]');
      flexContainers.forEach((el) => {
        el.style.flexWrap = 'wrap';
        el.style.gap = '0.5rem';
      });

      // Add spacing to all inline children (likely tags/badges)
      const allDivs = tempDiv.querySelectorAll('div');
      allDivs.forEach((div) => {
        const children = Array.from(div.children);
        if (children.length > 3 && children.every((child) => child.tagName === 'SPAN')) {
          // This looks like a tags container
          div.style.display = 'flex';
          div.style.flexWrap = 'wrap';
          div.style.gap = '0.5rem';
          children.forEach((child) => {
            child.style.whiteSpace = 'nowrap';
            child.style.display = 'inline-block';
          });
        }
      });

      return {
        __html: tempDiv.innerHTML,
      };
    });

    setPages(processedPages);
  }, [documentData, styleConfig, pageHeight, pageWidth]);

  const { header } = documentData;

  return (
    <>
      {/* Inject styles to prevent horizontal overflow in all content */}
      <style>{`
        [data-paginated-content] * {
          max-width: 100%;
          box-sizing: border-box;
        }
        
        /* Force all flex containers to wrap */
        [data-paginated-content] div[class*="flex"],
        [data-paginated-content] .flex,
        [data-paginated-content] [style*="display: flex"],
        [data-paginated-content] [style*="display:flex"] {
          flex-wrap: wrap !important;
          gap: 0.5rem !important;
        }
        
        /* Specific targeting for tag-like elements */
        [data-paginated-content] span,
        [data-paginated-content] div > span,
        [data-paginated-content] [class*="tag"],
        [data-paginated-content] [class*="badge"],
        [data-paginated-content] [class*="chip"] {
          display: inline-block;
          white-space: nowrap;
          margin-right: 0.5rem;
          margin-bottom: 0.5rem;
        }
        
        /* Ensure text doesn't break unnecessarily */
        [data-paginated-content] p,
        [data-paginated-content] div,
        [data-paginated-content] span {
          word-break: normal;
          overflow-wrap: break-word;
        }
      `}</style>

      <div className={styleConfig.documentWrapper}>
        {/* Hidden source template for measurements */}
        <div
          ref={containerRef}
          style={{ position: 'absolute', visibility: 'hidden', top: '-9999px' }}
        >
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

            {/* Page content with overflow constraints */}
            <main
              data-paginated-content
              className={styleConfig.content}
              style={{
                width: '100%',
                maxWidth: '100%',
                overflowWrap: 'break-word',
                wordWrap: 'break-word',
                hyphens: 'auto',
                overflow: 'hidden',
                lineHeight: '1.6',
              }}
              dangerouslySetInnerHTML={page}
            />

            {/* Footer */}
            <footer className={styleConfig.footer}>
              Page {idx + 1} of {pages.length}
            </footer>
          </div>
        ))}
      </div>
    </>
  );
}

/**
 * Helper to split large elements across pages
 * Handles lists, tables, and other complex elements
 */
function splitLargeElement(element, availableHeight, availableWidth, styleConfig, tempContainer) {
  const pages = [];
  const tagName = element.tagName.toLowerCase();

  // Handle lists (ul, ol)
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
  }
  // Handle tables
  else if (tagName === 'table') {
    const rows = Array.from(element.querySelectorAll('tr'));
    let currentTable = element.cloneNode(false); // Clone table structure without content
    let currentTbody = document.createElement('tbody');
    currentTable.appendChild(currentTbody);

    rows.forEach((row) => {
      const rowClone = row.cloneNode(true);
      currentTbody.appendChild(rowClone);
      tempContainer.innerHTML = currentTable.outerHTML;

      if (tempContainer.offsetHeight > availableHeight) {
        currentTbody.removeChild(rowClone);

        if (currentTbody.children.length > 0) {
          pages.push(currentTable.cloneNode(true));
        }

        currentTable = element.cloneNode(false);
        currentTbody = document.createElement('tbody');
        currentTable.appendChild(currentTbody);
        currentTbody.appendChild(rowClone);
      }
    });

    if (currentTbody.children.length > 0) {
      pages.push(currentTable);
    }
  }
  // Handle divs with multiple children
  else if (tagName === 'div' && element.children.length > 1) {
    const children = Array.from(element.children);
    let currentDiv = document.createElement('div');
    currentDiv.className = element.className;

    children.forEach((child) => {
      const childClone = child.cloneNode(true);
      currentDiv.appendChild(childClone);
      tempContainer.innerHTML = currentDiv.outerHTML;

      if (tempContainer.offsetHeight > availableHeight) {
        currentDiv.removeChild(childClone);

        if (currentDiv.children.length > 0) {
          pages.push(currentDiv.cloneNode(true));
        }

        currentDiv = document.createElement('div');
        currentDiv.className = element.className;
        currentDiv.appendChild(childClone);
      }
    });

    if (currentDiv.children.length > 0) {
      pages.push(currentDiv);
    }
  }
  // For other elements (p, h1-h6, etc.), keep as is
  else {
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
