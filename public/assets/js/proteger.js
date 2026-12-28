/* Dificulta guardar fotos y videos: sin menú contextual, sin arrastrar y sin botón de descarga.
   Ningún sitio puede impedir una captura de pantalla; por eso las fotos del blog llevan marca de agua. */
(function () {
    const media = 'img, video, canvas, picture';
    const block = (e) => { if (e.target.closest && e.target.closest(media)) e.preventDefault(); };
    document.addEventListener('contextmenu', block);
    document.addEventListener('dragstart', block);
    const style = document.createElement('style');
    style.textContent = 'img, video, canvas { -webkit-touch-callout: none; -webkit-user-drag: none; -webkit-user-select: none; user-select: none; }';
    document.head.appendChild(style);
    const videos = (root) => root.querySelectorAll && root.querySelectorAll('video').forEach((v) => {
        v.setAttribute('controlslist', 'nodownload noremoteplayback');
        v.disablePictureInPicture = true;
    });
    const ready = () => {
        videos(document);
        new MutationObserver((list) => list.forEach((m) => m.addedNodes.forEach((n) => videos(n.parentNode || n))))
            .observe(document.body, { childList: true, subtree: true });
    };
    if (document.body) ready(); else document.addEventListener('DOMContentLoaded', ready);
})();
