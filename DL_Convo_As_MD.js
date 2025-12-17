// ==UserScript==
// @name         LMArena Export → Markdown (Menu Integrated)
// @namespace    https://greasyfork.org/users/NateMateS
// @version      3.0.0
// @description  Export LMArena conversation as Markdown via menu option
// @license      MIT
// @match        https://lmarena.ai/*
// @require      https://unpkg.com/turndown/dist/turndown.js
// @grant        none
// @run-at       document-idle
// ==/UserScript==

(() => {
    'use strict';

    const MESSAGE_SELECTOR = '.prose.prose-sm';

    /* ---------------- Utilities ---------------- */
    function sanitizeFilename(name) {
        return name.replace(/[\/\\?%*:|"<>]/g, '-').slice(0, 150) || 'conversation';
    }

    function isoForFile() {
        return new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    }

    function fenceForContent(text) {
        const runs = text.match(/`+/g);
        const maxRun = runs ? Math.max(...runs.map(r => r.length)) : 0;
        return '`'.repeat(Math.max(3, maxRun + 1));
    }

    /* ---------------- Turndown setup ---------------- */
    function createTurndown() {
        const td = new TurndownService({
            codeBlockStyle: 'fenced',
            fence: '```',
            bulletListMarker: '-',
            strongDelimiter: '**',
            emDelimiter: '*',
            headingStyle: 'atx',
            hr: '---'
        });
        td.escape = function (string) {
            return string;
        };

        // Handle LMArena's custom code block structure
        td.addRule('lmarenaCodeBlock', {
            filter: function (node) {
                return (
                    node.nodeName === 'PRE' &&
                    node.querySelector('[data-code-block="true"]')
                );
            },
            replacement: function (content, node, options) {
                // Extract language from the span
                const langSpan = node.querySelector('.text-text-secondary.text-sm.font-medium');
                const language = langSpan ? langSpan.textContent.trim().toLowerCase() : '';

                // Extract actual code content
                const codeElement = node.querySelector('code');
                const codeContent = codeElement ? codeElement.textContent : content;

                const fence = options.fence;
                return '\n\n' + fence + language + '\n' + codeContent.replace(/\n$/, '') + '\n' + fence + '\n\n';
            }
        });

        // Standard code block rule (fallback)
        td.addRule('fencedCodeBlock', {
            filter: function (node, options) {
                return (
                    options.codeBlockStyle === 'fenced' &&
                    node.nodeName === 'PRE' &&
                    node.firstChild &&
                    node.firstChild.nodeName === 'CODE'
                );
            },
            replacement: function (content, node, options) {
                const className = node.firstChild.getAttribute('class') || '';
                const language = className.match(/language-(\S+)/)?.[1] || '';
                const fence = options.fence;
                return '\n\n' + fence + language + '\n' + content.replace(/\n$/, '') + '\n' + fence + '\n\n';
            }
        });

        return td;
    }

    const turndown = createTurndown();

    /* ---------------- HTML → Markdown ---------------- */
    function htmlToMarkdown(html) {
        return turndown.turndown(html).trimEnd();
    }

    /* ---------------- Export Assembly ---------------- */
    function buildMarkdown(nodes) {
        let md = `# Conversation export\n\nExported: ${new Date().toLocaleString()}\n\n`;
        nodes.forEach((node, i) => {
            const role = (i % 2 === 0) ? 'User' : 'Assistant';
            const content = htmlToMarkdown(node.innerHTML || '');
            const fence = fenceForContent(content);
            md += `**${role}**\n\n${fence}md\n${content}\n${fence}`;
            if (i !== nodes.length - 1) {
                md += `\n\n---\n\n`;
            }
        });
        return md;
    }

    /* ---------------- Main Export ---------------- */
    function exportConversation() {
        const found = Array.from(document.querySelectorAll(MESSAGE_SELECTOR));
        if (!found.length) {
            alert('No messages found');
            return;
        }
        const nodes = found.slice().reverse();
        const md = buildMarkdown(nodes);
        const title =
              document.querySelector('h1, h2')?.innerText ||
              document.title ||
              'lmarena';
        const filename = `${sanitizeFilename(title)}_${isoForFile()}.md`;
        const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
    }

    /* ---------------- Menu Integration ---------------- */
    function createMenuItem() {
        const menuItem = document.createElement('div');
        menuItem.setAttribute('role', 'menuitem');
        menuItem.setAttribute('tabindex', '-1');
        menuItem.setAttribute('data-orientation', 'vertical');
        menuItem.setAttribute('data-radix-collection-item', '');
        menuItem.className = 'focus:bg-accent focus:text-accent-foreground relative flex cursor-default select-none items-center px-2 py-1.5 text-sm outline-none transition-colors data-[disabled]:pointer-events-none data-[disabled]:opacity-50 [&>svg]:size-4 [&>svg]:shrink-0 text-interactive-normal hover:bg-surface-secondary hover:text-interactive-active gap-2 rounded-[4px]';

        menuItem.innerHTML = `
      <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-download size-4">
        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
        <polyline points="7 10 12 15 17 10"></polyline>
        <line x1="12" x2="12" y1="15" y2="3"></line>
      </svg>Export MD
    `;

      menuItem.onclick = (e) => {
          e.preventDefault();
          e.stopPropagation();
          exportConversation();
          // Close menu
          const menu = menuItem.closest('[role="menu"]');
          if (menu) {
              menu.setAttribute('data-state', 'closed');
              menu.style.display = 'none';
          }
      };

      return menuItem;
  }

    function injectMenuItem() {
        // Find the menu content container
        const menu = document.querySelector('[role="menu"][data-radix-menu-content]');
        if (!menu) return false;

        // Check if already injected
        if (menu.querySelector('[data-export-md]')) return true;

        // Create and inject menu item
        const menuItem = createMenuItem();
        menuItem.setAttribute('data-export-md', 'true');

        // Insert after "Delete Chat" (second item)
        const deleteChat = Array.from(menu.children).find(el =>
                                                          el.textContent?.includes('Delete Chat')
                                                         );

        if (deleteChat) {
            deleteChat.after(menuItem);
        } else {
            menu.appendChild(menuItem);
        }

        return true;
    }

    /* ---------------- Observer to Detect Menu Opening ---------------- */
    function setupObserver() {
        const observer = new MutationObserver((mutations) => {
            for (const mutation of mutations) {
                for (const node of mutation.addedNodes) {
                    if (node.nodeType === 1) {
                        // Check if menu was added
                        const menu = node.querySelector?.('[role="menu"][data-radix-menu-content]') ||
                              (node.matches?.('[role="menu"][data-radix-menu-content]') ? node : null);

                        if (menu && menu.getAttribute('data-state') === 'open') {
                            setTimeout(() => injectMenuItem(), 50);
                        }
                    }
                }
            }
        });

        observer.observe(document.body, {
            childList: true,
            subtree: true
        });
    }

    /* ---------------- Initialize ---------------- */
    function init() {
        setupObserver();
        // Try immediate injection incase menu is already open
        setTimeout(injectMenuItem, 1000);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
