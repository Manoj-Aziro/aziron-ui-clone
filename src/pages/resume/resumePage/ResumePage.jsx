'use client';

import { useRef, useState, useLayoutEffect } from 'react';
import PropTypes from 'prop-types';

import { ResumeTemplate } from './ResumeTemplate';
import { PAGE_HEIGHT, PAGE_WIDTH } from '../../../constants';
import aziroSymbol from '@/assets/png/aziroSymbol.png';

export default function ResumePage({ resumeData, styleConfig }) {
  const containerRef = useRef(null);
  const headerRef = useRef(null);
  const footerRef = useRef(null);
  const [pages, setPages] = useState([]);

  useLayoutEffect(() => {
    if (!containerRef.current) return;

    // Measure actual header and footer heights dynamically
    let headerHeight = 0;
    let footerHeight = 0;

    if (headerRef.current) {
      headerHeight = headerRef.current.offsetHeight;
    }
    if (footerRef.current) {
      footerHeight = footerRef.current.offsetHeight;
    }

    // Calculate available content height
    // PAGE_PADDING (160) is for header + footer reserve, but we use actual measured heights
    // Page has 40px padding on all sides (p-[40px])
    // Footer is positioned at bottom-[40px], so we need 40px + footer height space at bottom
    const pagePadding = 80; // 40px top + 40px bottom
    const footerBottomSpace = 40; // Extra space for footer positioning from bottom
    const availableHeight =
      PAGE_HEIGHT - headerHeight - footerHeight - pagePadding - footerBottomSpace;
    const availableWidth = PAGE_WIDTH - 80; // 40px left + 40px right

    // Create temporary container with exact content area dimensions
    const tempContainer = document.createElement('div');
    tempContainer.style.width = `${availableWidth}px`;
    tempContainer.style.position = 'absolute';
    tempContainer.style.visibility = 'hidden';
    tempContainer.style.top = '-9999px';
    tempContainer.style.left = '0';
    tempContainer.className = styleConfig.main; // Apply same styles as main content

    document.body.appendChild(tempContainer);

    const allPages = [];
    let currentPageContent = document.createElement('div');

    // Process each section from the source template at element level
    const sections = Array.from(containerRef.current.children);

    sections.forEach((section) => {
      // Get all direct children of the section (h2, p, div, etc.)
      const sectionElements = Array.from(section.children);

      sectionElements.forEach((element) => {
        const elementClone = element.cloneNode(true);

        // Try adding the element to current page
        currentPageContent.appendChild(elementClone);
        tempContainer.innerHTML = currentPageContent.innerHTML;
        const currentHeight = tempContainer.offsetHeight;

        // Check if adding this element exceeds available height
        if (currentHeight > availableHeight) {
          // Remove the element that caused overflow
          currentPageContent.removeChild(elementClone);

          // Check if current page has any content
          if (currentPageContent.innerHTML.trim()) {
            // Save current page
            allPages.push(currentPageContent.cloneNode(true));
          }

          // Start new page with the overflowing element
          currentPageContent = document.createElement('div');
          currentPageContent.appendChild(elementClone);

          // Check if single element is too large for one page
          tempContainer.innerHTML = currentPageContent.innerHTML;
          if (tempContainer.offsetHeight > availableHeight) {
            // Element needs to be split (e.g., long list)
            const splitPages = splitLargeElementContent(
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
                allPages.push(currentPageContent.cloneNode(true));
                currentPageContent.innerHTML = '';
                currentPageContent.appendChild(pagePart);
              }
            });
          }
        }
        // If element fits, it's already added - continue to next element
      });
    });

    // Add the last page if it has content
    if (currentPageContent.innerHTML.trim()) {
      allPages.push(currentPageContent.cloneNode(true));
    }

    document.body.removeChild(tempContainer);

    setPages(allPages.length > 0 ? allPages : []);
  }, [resumeData, styleConfig]);

  // Helper function to split large elements across multiple pages
  const splitLargeElementContent = (element, maxHeight, maxWidth, styleConfig, reuseContainer = null) => {
    let tempDiv = reuseContainer;
    let shouldCleanup = false;

    if (!tempDiv) {
      tempDiv = document.createElement('div');
      tempDiv.style.width = `${maxWidth}px`;
      tempDiv.style.position = 'absolute';
      tempDiv.style.visibility = 'hidden';
      tempDiv.style.top = '-9999px';
      tempDiv.className = styleConfig.main;
      document.body.appendChild(tempDiv);
      shouldCleanup = true;
    }

    const pages = [];
    let currentPage = document.createElement('div');

    // Get element wrapper (preserve element type)
    const elementWrapper = element.cloneNode(false);

    // Process each child node within the element
    const children = Array.from(element.childNodes);

    children.forEach((child) => {
      const childClone = child.cloneNode(true);
      currentPage.appendChild(childClone);

      // Create a temporary element wrapper to measure with proper styling
      const testElement = elementWrapper.cloneNode(false);
      testElement.appendChild(currentPage.cloneNode(true));
      tempDiv.innerHTML = testElement.outerHTML;

      if (tempDiv.offsetHeight > maxHeight) {
        currentPage.removeChild(childClone);

        if (currentPage.innerHTML.trim()) {
          const pageElement = elementWrapper.cloneNode(false);
          pageElement.innerHTML = currentPage.innerHTML;
          pages.push(pageElement);
        }

        currentPage = document.createElement('div');
        currentPage.appendChild(childClone);
      }
    });

    if (currentPage.innerHTML.trim()) {
      const pageElement = elementWrapper.cloneNode(false);
      pageElement.innerHTML = currentPage.innerHTML;
      pages.push(pageElement);
    }

    if (shouldCleanup) {
      document.body.removeChild(tempDiv);
    }

    return pages;
  };

  // Render each page with header/footer
  return (
    <div className={styleConfig.resumeWrapper}>
      {/* Temporary header/footer for measurement (hidden) */}
      <div style={{ position: 'absolute', visibility: 'hidden', top: '-9999px' }}>
        <header ref={headerRef} className={styleConfig.header}>
          <img src={aziroSymbol} alt="Logo" className={styleConfig.logo} />
        </header>
        <footer ref={footerRef} className={styleConfig.footer}>
          Page 1 of 1
        </footer>
      </div>

      {pages.length > 0
        ? pages.map((pageContent, pageIndex) => (
            <div
              key={pageIndex}
              className={styleConfig.page}
              style={{ height: `${PAGE_HEIGHT}px`, width: `${PAGE_WIDTH}px` }}
            >
              {/* Header */}
              <header className={styleConfig.header}>
                <img src={aziroSymbol} alt="Logo" className={styleConfig.logo} />
              </header>

              {/* Main Content */}
              <main
                className={styleConfig.main}
                dangerouslySetInnerHTML={{ __html: pageContent.innerHTML }}
              />

              {/* Footer */}
              <footer className={styleConfig.footer}>
                Page {pageIndex + 1} of {pages.length}
              </footer>
            </div>
          ))
        : null}

      {/* Hidden container to measure block heights */}
      <ResumeTemplate
        resumeData={resumeData}
        styleConfig={styleConfig}
        containerRef={containerRef}
      />
    </div>
  );
}

ResumePage.propTypes = {
  resumeData: PropTypes.shape({
    personal_info: PropTypes.object,
    professional_summary: PropTypes.string,
    technical_skills: PropTypes.object,
    work_experience: PropTypes.array,
    education: PropTypes.array,
  }).isRequired,
  styleConfig: PropTypes.shape({
    resumeWrapper: PropTypes.string,
    page: PropTypes.string,
    header: PropTypes.string,
    logo: PropTypes.string,
    main: PropTypes.string,
    footer: PropTypes.string,
  }).isRequired,
};
