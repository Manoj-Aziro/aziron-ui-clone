import { useState, useEffect, useRef } from 'react';

/**
 * Custom hook to create a typing animation effect
 * Simulates character-by-character typing like ChatGPT
 *
 * @param {string} fullText - The complete text to display
 * @param {number} speed - Characters per second (default: 50)
 * @param {boolean} isStreaming - Whether the message is still streaming
 * @returns {string} The progressively revealed text
 */
export function useTypingEffect(fullText, speed = 50, isStreaming = false) {
  const [displayedText, setDisplayedText] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const indexRef = useRef(0);
  const lastFullTextRef = useRef('');

  useEffect(() => {
    // If text hasn't changed and we're done typing, return
    if (fullText === lastFullTextRef.current && !isTyping) {
      return;
    }

    // If this is a completely new message, reset
    if (fullText.length < lastFullTextRef.current.length) {
      indexRef.current = 0;
      setDisplayedText('');
      lastFullTextRef.current = fullText;
    }

    // Update last full text
    lastFullTextRef.current = fullText;

    // If we've already typed everything, just update immediately
    if (indexRef.current >= fullText.length) {
      setDisplayedText(fullText);
      setIsTyping(false);
      return;
    }

    setIsTyping(true);

    // Calculate delay between characters (in milliseconds)
    const delay = 1000 / speed;

    const interval = setInterval(() => {
      setDisplayedText((prev) => {
        const nextIndex = indexRef.current;

        if (nextIndex >= fullText.length) {
          setIsTyping(false);
          clearInterval(interval);
          return fullText;
        }

        indexRef.current = nextIndex + 1;
        return fullText.slice(0, nextIndex + 1);
      });
    }, delay);

    return () => {
      clearInterval(interval);
    };
  }, [fullText, speed]);

  // If streaming is complete and we're done typing, return full text
  return displayedText;
}
