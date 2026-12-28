/* Envía el formulario de contacto a vgalvan@spekmx.com por medio de FormSubmit. */
(function () {
    const form = document.getElementById('form-contacto');
    if (!form) return;
    const URL_ENVIO = 'https://formsubmit.co/ajax/vgalvan@spekmx.com';
    const button = form.querySelector('button[type="submit"]');
    const label = button.querySelector('span');
    const status = document.getElementById('form-estado');

    const show = (text, ok, whatsapp) => {
        status.textContent = text;
        status.style.color = ok ? '#16a34a' : '#ef4444';
        if (whatsapp) {
            const a = document.createElement('a');
            a.href = 'https://wa.me/528119911723?text=' + encodeURIComponent('Hola, los contacto desde su página web.');
            a.target = '_blank';
            a.rel = 'noopener noreferrer';
            a.textContent = 'Escríbenos por WhatsApp';
            a.style.textDecoration = 'underline';
            status.append(' ', a);
        }
        status.hidden = false;
    };

    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (button.disabled) return;
        const data = new FormData(form); // sin JSON: evita una consulta previa que duplica la espera
        const interest = form.elements.Asunto;
        const subject = interest.options[interest.selectedIndex].text;
        data.set('Asunto', subject);
        data.set('_subject', 'Nuevo mensaje desde spekmx.com: ' + subject);
        data.set('_template', 'table');
        button.disabled = true;
        label.textContent = 'ENVIANDO...';
        show('Enviando tu mensaje. Puede tardar unos segundos, no cierres la página.', true);
        status.style.color = '';
        const stop = new AbortController();
        const timer = setTimeout(() => stop.abort(), 75000);
        try {
            const r = await fetch(URL_ENVIO, {
                method: 'POST',
                headers: { Accept: 'application/json' },
                body: data,
                signal: stop.signal
            });
            const reply = await r.json();
            if (!r.ok || String(reply.success) !== 'true') throw new Error(reply.message || r.status);
            form.reset();
            show('Gracias, recibimos tu mensaje. Te responderemos por correo o WhatsApp.', true);
        } catch (error) {
            console.warn('Formulario de contacto:', error.message);
            show('No pudimos enviar tu mensaje.', false, true);
        } finally {
            clearTimeout(timer);
            button.disabled = false;
            label.textContent = 'ENVIAR MENSAJE';
        }
    });
})();
