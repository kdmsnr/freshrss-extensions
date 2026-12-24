// FreshRSS handles shortcuts on document during bubbling.
document.addEventListener('keydown', (event) => {
  if (event.key.toLowerCase() !== 'j' || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey ||
      event.defaultPrevented || event.isComposing || window.context?.shortcuts?.next_entry?.toLowerCase() !== 'j') return;
  if (event.target.isContentEditable || event.target.closest?.('input, textarea, select, [role="textbox"]')) return;

  const current = document.querySelector('#stream > .flux.current');
  if (!current) return;
  for (let next = current.nextElementSibling; next; next = next.nextElementSibling) {
    if (next.classList.contains('flux')) return;
  }

  const folder = document.querySelector('#aside_feed .category.active[id^="c_"]');
  if (!folder) return;

  // FreshRSS skips hidden feeds. Only let it advance to a sibling in this folder.
  if (!document.getElementById('load_more')) {
    for (const feed of folder.querySelectorAll('.feed.active ~ .feed')) {
      if (getComputedStyle(feed).display !== 'none') return;
    }
  }

  event.preventDefault();
  event.stopPropagation();
}, {capture: true});
