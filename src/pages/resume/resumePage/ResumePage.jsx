"use client";

import { useRef, useState, useLayoutEffect } from "react";

import { ResumeTemplate } from "./ResumeTemplate";
import { PAGE_HEIGHT, PAGE_WIDTH, PAGE_PADDING } from "../../../constants";
import aziroSymbol from "@/assets/png/aziroSymbol.png";

export default function ResumePage({ resumeData, styleConfig }) {
  const containerRef = useRef(null);
  const [pages, setPages] = useState([]);

  useLayoutEffect(() => {
    if (!containerRef.current) return;

    const blocks = Array.from(containerRef.current.children);
    const tempContainer = document.createElement("div");
    let currentPage = [];
    const allPages = [];

    blocks.forEach((block, i) => {
      const blockClone = block.cloneNode(true);
      tempContainer.appendChild(blockClone);
      document.body.appendChild(tempContainer);
      const containerHeight = tempContainer.getBoundingClientRect().height;
      document.body.removeChild(tempContainer);

      if (containerHeight > PAGE_HEIGHT - PAGE_PADDING) {
        // Remove the last block that caused overflow
        tempContainer.removeChild(blockClone);
        allPages.push([...currentPage]);
        currentPage = [block.cloneNode(true)];
        tempContainer.innerHTML = '';
        tempContainer.appendChild(block.cloneNode(true));
      } else {
        currentPage.push(block.cloneNode(true));
      }
    });

    if (currentPage.length) allPages.push(currentPage);
    setPages(allPages);
  }, [resumeData]);

  console.log("pages", pages)

  // Render each page with header/footer
  return (
    <div className={styleConfig.resumeWrapper}>
      {pages.length
        ? pages.map((pageBlocks, pageIndex) => (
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
            <main className={styleConfig.main}>
              {pageBlocks.map((block, i) => (
                <div key={i} dangerouslySetInnerHTML={{ __html: block.innerHTML }} />
              ))}
            </main>

            {/* Footer */}
            <footer className={styleConfig.footer}>
              Page {pageIndex + 1} of {pages.length}
            </footer>
          </div>
        ))
        : null}

      {/* Hidden container to measure block heights */}
      <ResumeTemplate resumeData={resumeData} styleConfig={styleConfig} containerRef={containerRef} />
    </div>
  );
}
