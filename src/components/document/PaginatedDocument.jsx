'use client';

import { useRef, useState, useLayoutEffect } from 'react';
import PropTypes from 'prop-types';
import { PAGE_HEIGHT, PAGE_WIDTH } from '@/constants';
import { PDF_STYLE_CONFIG, PAGE_PADDING } from '@/templates/resume/styles-config/document-style';
import { sanitizeHTML } from '@/utils';
import aziroSymbol from '@/assets/png/aziroSymbol.png';

const isListElement = (tagName) => tagName === 'ul' || tagName === 'ol';

const appendListItems = (child, tagName, allElements) => {
  const listItems = Array.from(child.children).filter(
    (item) => item.tagName?.toLowerCase() === 'li'
  );

  if (listItems.length === 0) {
    return;
  }

  const listContext = {
    tag: tagName,
    className: child.className,
    style: child.getAttribute('style'),
  };

  for (const listItem of listItems) {
    allElements.push({
      element: listItem,
      listContext,
    });
  }
};

const applyFlexContainerStyles = (flexContainers) => {
  for (const element of flexContainers) {
    element.style.cssText += 'flex-wrap: wrap; gap: 0.5rem;';
  }
};

const applyTagContainerStyles = (allDivs) => {
  for (const div of allDivs) {
    const children = Array.from(div.children);
    if (children.length > 3 && children.every((child) => child.tagName === 'SPAN')) {
      // This looks like a tags container
      div.style.cssText += 'display: flex; flex-wrap: wrap; gap: 0.5rem;';
      for (const child of children) {
        child.style.cssText += 'white-space: nowrap; display: inline-block;';
      }
    }
  }
};

/**
 * Generic Paginated Document Component
 * Handles pagination for any document template
 * Uses optimized measurement strategy to avoid layout thrashing
 */
export default function PaginatedDocument({
  Template,
  documentData,
  styleConfig = PDF_STYLE_CONFIG,
  pageHeight = PAGE_HEIGHT,
  pageWidth = PAGE_WIDTH,
}) {
  const containerRef = useRef(null);
  const headerRef = useRef(null);
  const footerRef = useRef(null);
  const [pages, setPages] = useState([]);

  useLayoutEffect(() => {
    if (!containerRef.current) return;

    // Use ResizeObserver-friendly measurements
    const headerHeight = headerRef.current?.offsetHeight || 0;
    const footerHeight = footerRef.current?.offsetHeight || 0;

    // Calculate available content height with minimal safety margin
    // Use PAGE_PADDING from style config to ensure synchronization
    const pagePadding = PAGE_PADDING * 2; // top + bottom
    const footerBottomSpace = 20;
    const safetyMargin = 10;
    const availableHeight =
      pageHeight - headerHeight - footerHeight - pagePadding - footerBottomSpace - safetyMargin;
    const availableWidth = pageWidth - PAGE_PADDING * 2; // left + right

    // Create a single persistent measurement container
    // This avoids repeated DOM manipulation and layout thrashing
    const tempContainer = document.createElement('div');
    Object.assign(tempContainer.style, {
      width: `${availableWidth}px`,
      maxWidth: `${availableWidth}px`,
      position: 'absolute',
      visibility: 'hidden',
      top: '-9999px',
      left: '0',
      overflow: 'hidden',
      overflowWrap: 'break-word',
      wordWrap: 'break-word',
      hyphens: 'auto',
      boxSizing: 'border-box',
    });
    tempContainer.className = styleConfig.content;

    // Single DOM append - container persists throughout measurement
    document.body.appendChild(tempContainer);

    const allPages = [];
    let currentPageContent = document.createElement('div');

    // Extract all individual elements for fine-grained pagination
    const allElements = [];

    function extractElements(node) {
      if (!node || !node.children) return;

      for (const child of Array.from(node.children)) {
        const tagName = child.tagName?.toLowerCase();
        const hasChildren = child.children && child.children.length > 0;

        // Skip empty elements
        if (!child.textContent?.trim() && !child.querySelector('img')) {
          continue;
        }

        // For section containers, extract their direct children
        if (tagName === 'section') {
          extractElements(child);
        }
        // For lists (ul/ol), extract individual list items with wrapper context
        else if (isListElement(tagName)) {
          appendListItems(child, tagName, allElements);
        }
        // For div containers, check if they have meaningful structure
        else if (tagName === 'div' && hasChildren) {
          // Check if it contains lists
          const hasLists = child.querySelector('ul, ol');
          if (hasLists) {
            extractElements(child);
          } else {
            // If div has multiple children (but no lists), extract them individually
            const childCount = child.children.length;
            if (childCount > 1) {
              extractElements(child);
            } else {
              // Single child div - keep as unit
              allElements.push({ element: child, listContext: null });
            }
          }
        }
        // All other elements (h1-h6, p, table, etc.)
        else {
          allElements.push({ element: child, listContext: null });
        }
      }
    }

    extractElements(containerRef.current);

    // Track current list context to wrap list items properly
    let currentListWrapper = null;

    // Batch DOM reads to minimize layout thrashing
    // This reduces forced reflows by measuring multiple elements before DOM updates
    allElements.forEach((item) => {
      const { element, listContext } = item;

      // Handle list items with proper wrapper
      let elementToAdd;
      let listItemClone;
      if (listContext) {
        // Check if we need a new list wrapper
        if (
          !currentListWrapper ||
          currentListWrapper.tagName.toLowerCase() !== listContext.tag ||
          currentListWrapper.className !== listContext.className
        ) {
          // Create new list wrapper
          currentListWrapper = document.createElement(listContext.tag);
          currentListWrapper.className = listContext.className || '';
          if (listContext.style) {
            currentListWrapper.setAttribute('style', listContext.style);
          }
          currentPageContent.appendChild(currentListWrapper);
        }

        // Add list item to current wrapper
        listItemClone = element.cloneNode(true);
        currentListWrapper.appendChild(listItemClone);
        elementToAdd = listItemClone;
      } else {
        // Reset list wrapper for non-list elements
        currentListWrapper = null;
        const elementClone = element.cloneNode(true);
        currentPageContent.appendChild(elementClone);
        elementToAdd = elementClone;
      }

      // Measure height AFTER adding new element
      tempContainer.innerHTML = currentPageContent.innerHTML;
      const currentHeight = Math.max(tempContainer.offsetHeight, tempContainer.scrollHeight);

      if (currentHeight > availableHeight) {
        // Current page is full, remove the element that caused overflow
        if (listContext && currentListWrapper) {
          // Remove the last list item from the wrapper
          const lastItem = currentListWrapper.lastChild;
          if (lastItem) {
            currentListWrapper.removeChild(lastItem);
          }

          // If wrapper is now empty, remove it entirely
          if (currentListWrapper.children.length === 0) {
            currentPageContent.removeChild(currentListWrapper);
            currentListWrapper = null;
          }
        } else {
          currentPageContent.removeChild(elementToAdd);
        }

        // Save current page if it has content
        if (currentPageContent.innerHTML.trim()) {
          allPages.push(currentPageContent.cloneNode(true));
        }

        // Start a new page with the overflowing element
        currentPageContent = document.createElement('div');

        if (listContext) {
          // Create new list wrapper on new page
          currentListWrapper = document.createElement(listContext.tag);
          currentListWrapper.className = listContext.className || '';
          if (listContext.style) {
            currentListWrapper.setAttribute('style', listContext.style);
          }
          const listItemClone = element.cloneNode(true);
          currentListWrapper.appendChild(listItemClone);
          currentPageContent.appendChild(currentListWrapper);
        } else {
          currentListWrapper = null;
          const elementClone = element.cloneNode(true);
          currentPageContent.appendChild(elementClone);
        }

        // Check if the element itself is too large for a single page
        // Skip splitting for list items - they should stay as single units
        if (!listContext) {
          tempContainer.innerHTML = currentPageContent.innerHTML;
          const elementHeight = Math.max(tempContainer.offsetHeight, tempContainer.scrollHeight);

          if (elementHeight > availableHeight) {
            const lastChild = currentPageContent.lastChild;
            const splitPages = splitLargeElement(
              lastChild,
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
      }
    });

    if (currentPageContent.innerHTML.trim()) {
      allPages.push(currentPageContent.cloneNode(true));
    }

    // Clean up: Remove measurement container after all measurements complete
    // Single DOM removal instead of multiple appends/removes
    document.body.removeChild(tempContainer);

    // Post-process pages efficiently with minimal DOM queries
    const processedPages = allPages.map((page) => {
      const tempDiv = document.createElement('div');
      tempDiv.innerHTML = page.innerHTML;

      // Batch DOM queries to avoid multiple querySelectorAll calls
      const flexContainers = tempDiv.querySelectorAll('[class*="flex"], [style*="flex"]');
      const allDivs = tempDiv.querySelectorAll('div');

      // Apply flex wrapping styles in batch
      applyFlexContainerStyles(flexContainers);

      // Process tag containers efficiently
      applyTagContainerStyles(allDivs);

      // Sanitize HTML to prevent XSS attacks when real backend data is used
      // Currently using mock data (safe), but this protects against future user-uploaded content
      const sanitizedHTML = sanitizeHTML(tempDiv.innerHTML);

      return {
        __html: sanitizedHTML,
      };
    });

    const updateTimer = setTimeout(() => {
      setPages(processedPages);
    }, 0);

    return () => {
      clearTimeout(updateTimer);
    };
  }, [documentData, styleConfig, pageHeight, pageWidth]);

  const { header } = documentData;

  // Use aziroSymbol as default logo if header.logo is not present
  const logoSrc = header?.logo || aziroSymbol;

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
        {/* Header ref for measurement */}
        <div ref={headerRef} style={{ position: 'absolute', visibility: 'hidden', top: '-9999px' }}>
          <header className={styleConfig.header}>
            <div className={styleConfig.logoContainer}>
              <img src={logoSrc} alt="Logo" className={styleConfig.logo} />
            </div>
          </header>
        </div>

        {/* Hidden source template for measurements */}
        <div
          ref={containerRef}
          style={{ position: 'absolute', visibility: 'hidden', top: '-9999px' }}
        >
          <Template documentData={documentData} styleConfig={styleConfig} />
        </div>

        {/* Footer ref for measurement */}
        <div ref={footerRef} style={{ position: 'absolute', visibility: 'hidden', top: '-9999px' }}>
          <footer className={styleConfig.footer}>Page 1 of 1</footer>
        </div>

        {/* Render paginated pages */}
        {pages.map((page, idx) => (
          <div
            key={idx}
            className={`${styleConfig.page} ${idx < pages.length - 1 ? 'mb-4' : ''}`}
            data-page={idx + 1}
            style={{
              padding: `${PAGE_PADDING}px`,
            }}
          >
            {/* Header with logo */}
            <header className={styleConfig.header}>
              <div className={styleConfig.logoContainer}>
                <img src={logoSrc} alt="Logo" className={styleConfig.logo} />
              </div>
            </header>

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
                height: '100%',
              }}
              dangerouslySetInnerHTML={page}
            />
          </div>
        ))}
      </div>
    </>
  );
}

/**
 * Helper to split large elements across pages
 * Handles lists, tables, and other complex elements
 * Optimized to minimize DOM manipulations and reflows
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

      // Single DOM write + read per iteration
      tempContainer.innerHTML = currentPage.outerHTML;
      const height = tempContainer.offsetHeight;

      if (height > availableHeight) {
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
    let currentTable = element.cloneNode(false);
    let currentTbody = document.createElement('tbody');
    currentTable.appendChild(currentTbody);

    rows.forEach((row) => {
      const rowClone = row.cloneNode(true);
      currentTbody.appendChild(rowClone);

      // Single DOM write + read per iteration
      tempContainer.innerHTML = currentTable.outerHTML;
      const height = tempContainer.offsetHeight;

      if (height > availableHeight) {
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

      // Single DOM write + read per iteration
      tempContainer.innerHTML = currentDiv.outerHTML;
      const height = tempContainer.offsetHeight;

      if (height > availableHeight) {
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
  styleConfig: PropTypes.object,
  pageHeight: PropTypes.number,
  pageWidth: PropTypes.number,
};
