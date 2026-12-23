document.addEventListener('DOMContentLoaded', () => {
  const header = document.querySelector('[data-site-header]');
  const menuToggle = header?.querySelector('.site-header__toggle');
  const servicesToggle = header?.querySelector('.site-nav__services-toggle');
  const servicesMenu = header?.querySelector('.site-nav__submenu');
  const languageScrollKey = 'afp-language-scroll-y';
  const mobileMenuQuery = window.matchMedia('(max-width: 760px)');

  if (!header) return;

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

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const menuItems = Array.from(header.querySelectorAll('.site-nav > *'));

  const setServicesMenuOpen = (isOpen) => {
    if (!servicesToggle || !servicesMenu || servicesMenu.hidden === !isOpen) return;

    // On phones the submenu pushes the other items away. Let them glide to
    // their new places instead of jumping there.
    const glides = mobileMenuQuery.matches && !reducedMotion.matches &&
      header.classList.contains('site-header--menu-open');
    const before = glides ? menuItems.map((item) => item.offsetTop) : [];

    servicesToggle.setAttribute('aria-expanded', String(isOpen));
    servicesMenu.hidden = !isOpen;

    before.forEach((top, index) => {
      const distance = top - menuItems[index].offsetTop;
      if (!distance) return;
      menuItems[index].animate(
        [{ translate: `0 ${distance}px` }, { translate: '0 0' }],
        { duration: 420, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
      );
    });
  };

  const setMobileMenuOpen = (isOpen) => {
    if (!menuToggle) return;
    if (!isOpen) setServicesMenuOpen(false);
    header.classList.toggle('site-header--menu-open', isOpen);
    menuToggle.setAttribute('aria-expanded', String(isOpen));
    document.body.classList.toggle('site-menu-open', isOpen);
  };

  menuToggle?.addEventListener('click', () => {
    setMobileMenuOpen(menuToggle.getAttribute('aria-expanded') !== 'true');
  });

  servicesToggle?.addEventListener('click', () => {
    setServicesMenuOpen(servicesToggle.getAttribute('aria-expanded') !== 'true');
  });

  document.addEventListener('pointerdown', (event) => {
    if (!header.contains(event.target)) {
      setServicesMenuOpen(false);
      setMobileMenuOpen(false);
    }
  });

  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;

    if (menuToggle?.getAttribute('aria-expanded') === 'true') {
      setMobileMenuOpen(false);
      menuToggle.focus();
      return;
    }

    if (servicesToggle?.getAttribute('aria-expanded') === 'true') {
      setServicesMenuOpen(false);
      servicesToggle.focus();
    }
  });

  header.querySelectorAll('a').forEach((link) => {
    link.addEventListener('click', () => {
      setServicesMenuOpen(false);
      setMobileMenuOpen(false);

      if (!link.hasAttribute('data-language-switch')) return;
      try {
        sessionStorage.setItem(languageScrollKey, String(window.scrollY));
      } catch {
        // The language preference is stored by the server-side cookie.
      }
    });
  });

  mobileMenuQuery.addEventListener('change', (event) => {
    if (!event.matches) setMobileMenuOpen(false);
  });
});
