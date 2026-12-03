// ============================================================
// MOBILE NAVIGATION
// ============================================================

document.addEventListener('DOMContentLoaded', () => {

  const navToggle = document.getElementById('navToggle');
  const nav = document.getElementById('nav');
  const languageScrollKey = 'afp-language-scroll-y';

  if (!navToggle || !nav) return;

  try {
    const savedScroll = sessionStorage.getItem(languageScrollKey);
    if (savedScroll !== null) {
      sessionStorage.removeItem(languageScrollKey);
      const scrollY = Number(savedScroll);
      if (Number.isFinite(scrollY)) {
        requestAnimationFrame(() => {
          const previousScrollBehavior = document.documentElement.style.scrollBehavior;
          document.documentElement.style.scrollBehavior = 'auto';
          window.scrollTo(0, scrollY);
          document.documentElement.style.scrollBehavior = previousScrollBehavior;
        });
      }
    }
  } catch {
    // Language switching still works when browser storage is unavailable.
  }


  // ----------------------------------------------------------
  // OPEN / CLOSE MENU
  // ----------------------------------------------------------

  navToggle.addEventListener('click', () => {

    const isOpen =
      nav.classList.toggle('nav--open');

    navToggle.setAttribute(
      'aria-expanded',
      String(isOpen)
    );

  });


  // ----------------------------------------------------------
  // CLOSE MENU AFTER CLICKING LINK
  // ----------------------------------------------------------

  nav.querySelectorAll('a').forEach((link) => {

    link.addEventListener('click', () => {

      nav.classList.remove('nav--open');

      navToggle.setAttribute(
        'aria-expanded',
        'false'
      );

    });

  });

  nav.querySelectorAll('[data-language-switch]').forEach((link) => {
    link.addEventListener('click', () => {
      try {
        sessionStorage.setItem(languageScrollKey, String(window.scrollY));
      } catch {
        // The language preference is stored by the server-side cookie.
      }
    });
  });

});
