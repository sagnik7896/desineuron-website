(() => {
  'use strict';

  const form = document.getElementById('ai-enquiry');
  const fields = document.getElementById('ai-fields');
  const email = document.getElementById('ai-email');
  const message = document.getElementById('ai-message');
  const send = document.getElementById('ai-send');
  const status = document.getElementById('ai-status');
  const emailOption = document.getElementById('ai-email-option');
  const emailNote = document.getElementById('ai-email-note');
  const services = [...fields.querySelectorAll('input[name="service"]')];
  const unavailable = 'Form email delivery is not available.';
  const unconfirmed = 'We couldn’t confirm delivery. This page won’t resend your request. If you email us, mention that you tried the form.';
  let state = 'checking';

  async function request(options, timeout, consume) {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeout);
    try {
      const response = await fetch('/api/ai-enquiry', {
        mode: 'same-origin',
        credentials: 'same-origin',
        redirect: 'error',
        cache: 'no-store',
        signal: controller.signal,
        ...options,
        headers: { Accept: 'application/json', ...options.headers }
      });
      return await consume(response);
    } finally {
      window.clearTimeout(timer);
    }
  }

  function lockInputs(locked) {
    email.readOnly = locked;
    message.readOnly = locked;
    services.forEach((radio) => { radio.disabled = locked; });
    if (locked) send.setAttribute('aria-disabled', 'true');
    else send.removeAttribute('aria-disabled');
  }

  function leaveUnconfirmed(text) {
    state = 'unconfirmed';
    status.textContent = text;
    status.focus();
  }

  message.addEventListener('input', () => message.setCustomValidity(''));

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (state !== 'ready') return;
    const brief = message.value.trim();
    if (brief.length < 10 || brief.length > 2000) {
      message.setCustomValidity('Enter a project brief of 10–2,000 characters, not counting spaces at the start or end.');
      message.reportValidity();
      return;
    }
    if (!form.reportValidity()) return;
    const values = new FormData(form);
    const service = values.get('service');
    const replyEmail = email.value.trim();
    if (!services.some((radio) => radio.value === service) || replyEmail.length > 254) return;

    state = 'sending';
    lockInputs(true);
    status.textContent = 'Sending your enquiry…';
    try {
      const result = await request({
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: replyEmail,
          service,
          message: brief,
          website: values.get('website')
        })
      }, 28000, async (response) => ({
        code: response.status,
        confirmed: response.ok && (await response.json())?.success === true
      }));

      if (result.confirmed) {
        state = 'sent';
        form.reset();
        fields.disabled = true;
        send.disabled = true;
        form.hidden = true;
        emailOption.hidden = true;
        status.textContent = 'Your enquiry was sent to sagnik@desineuron.in.';
        status.focus();
      } else if (result.code === 503) {
        leaveUnconfirmed(`${unavailable} Your brief is still here. You can email us directly.`);
      } else if (result.code >= 400 && result.code < 500) {
        state = 'ready';
        lockInputs(false);
        status.textContent = result.code === 429
          ? 'Too many requests. Your brief is still here. Try again later or email us directly.'
          : 'The form did not accept this enquiry. Check your details or email us directly.';
      } else {
        leaveUnconfirmed(unconfirmed);
      }
    } catch {
      leaveUnconfirmed(unconfirmed);
    }
  });

  status.textContent = 'Checking form availability…';
  request({ method: 'GET' }, 8000, async (response) =>
    response.ok && (await response.json())?.available === true
  ).catch(() => false).then((available) => {
    if (!available) {
      state = 'unavailable';
      status.textContent = unavailable;
      return;
    }
    state = 'ready';
    status.textContent = '';
    emailNote.textContent = 'Prefer email?';
    fields.disabled = false;
    send.disabled = false;
    form.hidden = false;
  });
})();
