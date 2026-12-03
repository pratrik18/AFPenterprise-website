// ============================================================
// CONTACT FORM
// ============================================================

document.addEventListener('DOMContentLoaded', () => {

  const form =
    document.getElementById('contactForm');

  if (!form) return;

  const messages = document.documentElement.lang === 'en'
    ? {
        sending: 'Sending your enquiry…',
        sendFailed: 'Your enquiry could not be sent.',
        fallbackError: 'There was a problem sending your message. Please try again.'
      }
    : {
        sending: 'Odosielam dopyt…',
        sendFailed: 'Dopyt sa nepodarilo odoslať.',
        fallbackError: 'Nastala chyba pri odosielaní. Skúste to, prosím, znova.'
      };


  form.addEventListener('submit', (event) => {
    event.preventDefault();

    // --------------------------------------------------------
    // HTML VALIDATION
    // --------------------------------------------------------

    if (!form.checkValidity()) {

      form.reportValidity();

      return;

    }


    // --------------------------------------------------------
    submitForm();
  });

  async function submitForm() {
    const submitButton = form.querySelector('[type="submit"]');
    let status = form.querySelector('.contact-form__status');

    if (!status) {
      status = document.createElement('p');
      status.className = 'contact-form__status';
      status.setAttribute('role', 'status');
      status.setAttribute('aria-live', 'polite');
      form.append(status);
    }

    submitButton.disabled = true;
    status.textContent = messages.sending;

    try {
      const response = await fetch('/api/contact', {
        method: 'POST',
        body: new FormData(form),
        headers: { Accept: 'application/json' },
      });
      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || messages.sendFailed);
      }

      status.textContent = result.message;
      form.reset();
    } catch (error) {
      status.textContent = error.message || messages.fallbackError;
    } finally {
      submitButton.disabled = false;
    }
  }

});
