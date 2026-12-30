// The back link leads to a fixed address. When the visitor came from another
// page of this website, go back to it instead: the browser then restores also
// the place where they left it.
document.addEventListener('DOMContentLoaded', () => {
  const link = document.querySelector('[data-back-link]');
  if (!link) return;

  // The language switch returns to the same page, that is not a step back.
  const withoutLanguage = (path) => path.replace(/^\/en(?=\/|$)/, '') || '/';

  const cameFromOurPage = () => {
    if (!document.referrer || window.history.length < 2) return false;
    const previous = new URL(document.referrer);
    return previous.origin === window.location.origin &&
      withoutLanguage(previous.pathname) !== withoutLanguage(window.location.pathname);
  };

  link.addEventListener('click', (event) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || !cameFromOurPage()) return;
    event.preventDefault();
    window.history.back();
  });
});
