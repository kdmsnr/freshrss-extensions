// FreshRSS handles shortcuts on document during bubbling.
document.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  if (key !== 'j' && key !== 'k') return;
  if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey || event.defaultPrevented || event.isComposing) return;
  if (event.target.isContentEditable || event.target.closest?.('input, textarea, select, [role="textbox"]')) return;

  const forward = key === 'j';
  const action = forward ? 'next_entry' : 'prev_entry';
  if (window.context?.shortcuts?.[action]?.toLowerCase() !== key) return;

  const sibling = forward ? 'nextElementSibling' : 'previousElementSibling';
  const current = document.querySelector('#stream > .flux.current');
  if (!current) return;
  for (let entry = current[sibling]; entry; entry = entry[sibling]) {
    if (entry.classList.contains('flux')) return;
  }

  const folder = document.querySelector('#aside_feed .category.active[id^="c_"]');
  if (!folder) return;

  // More entries can only be appended at the end of the stream.
  if (!forward || !document.getElementById('load_more')) {
    const active = folder.querySelector('.feed.active');
    for (let feed = active?.[sibling]; feed; feed = feed[sibling]) {
      if (feed.classList.contains('feed') && getComputedStyle(feed).display !== 'none') return;
    }
  }

  event.preventDefault();
  event.stopPropagation();
}, {capture: true});
