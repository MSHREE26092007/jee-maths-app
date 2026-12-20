'use client';

import React, { useMemo } from 'react';
import katex from 'katex';

interface MathRendererProps {
  content: string;
  className?: string;
  inline?: boolean;
}

/**
 * Splits string by math delimiters ($$...$$, $...$, \(...\), \[...\])
 * and renders LaTeX parts using KaTeX with fallback for syntax errors.
 */
export const MathRenderer: React.FC<MathRendererProps> = ({
  content,
  className = '',
  inline = false,
}) => {
  const renderedHtml = useMemo(() => {
    if (!content) return '';

    // If whole string is intended as single pure equation
    if (content.startsWith('$$') && content.endsWith('$$') && content.length > 4) {
      try {
        return katex.renderToString(content.slice(2, -2).trim(), {
          displayMode: true,
          throwOnError: false,
        });
      } catch (e) {
        return `<span class="text-jee-coral font-mono text-sm">${escapeHtml(content)}</span>`;
      }
    }

    if (content.startsWith('$') && content.endsWith('$') && content.length > 2) {
      try {
        return katex.renderToString(content.slice(1, -1).trim(), {
          displayMode: inline ? false : false,
          throwOnError: false,
        });
      } catch (e) {
        return `<span class="text-jee-coral font-mono text-sm">${escapeHtml(content)}</span>`;
      }
    }

    // Process mixed text containing $...$ or $$...$$
    // Regex matches $$...$$ first, then $...$
    const parts = [];
    let lastIndex = 0;
    const regex = /(\$\$[\s\S]+?\$\$|\$[^\$\n]+?\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\))/g;
    let match;

    while ((match = regex.exec(content)) !== null) {
      // Push preceding plain text
      if (match.index > lastIndex) {
        const textChunk = content.slice(lastIndex, match.index);
        parts.push(escapeHtml(textChunk).replace(/\n/g, '<br />'));
      }

      const rawMatch = match[0];
      let isDisplay = false;
      let mathText = '';

      if (rawMatch.startsWith('$$') && rawMatch.endsWith('$$')) {
        isDisplay = true;
        mathText = rawMatch.slice(2, -2).trim();
      } else if (rawMatch.startsWith('\\[') && rawMatch.endsWith('\\]')) {
        isDisplay = true;
        mathText = rawMatch.slice(2, -2).trim();
      } else if (rawMatch.startsWith('\\(') && rawMatch.endsWith('\\)')) {
        isDisplay = false;
        mathText = rawMatch.slice(2, -2).trim();
      } else if (rawMatch.startsWith('$') && rawMatch.endsWith('$')) {
        isDisplay = false;
        mathText = rawMatch.slice(1, -1).trim();
      }

      try {
        const rendered = katex.renderToString(mathText, {
          displayMode: isDisplay,
          throwOnError: false,
        });
        parts.push(rendered);
      } catch (err) {
        parts.push(`<span class="text-jee-coral font-mono text-xs">[LaTeX error: ${escapeHtml(mathText)}]</span>`);
      }

      lastIndex = regex.lastIndex;
    }

    // Append remaining plain text
    if (lastIndex < content.length) {
      parts.push(escapeHtml(content.slice(lastIndex)).replace(/\n/g, '<br />'));
    }

    return parts.join('');
  }, [content, inline]);

  return (
    <span
      className={`katex-wrapper inline-block ${className}`}
      dangerouslySetInnerHTML={{ __html: renderedHtml }}
    />
  );
};

function escapeHtml(string: string) {
  return string
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

export default MathRenderer;
