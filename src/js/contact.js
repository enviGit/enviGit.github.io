// Contact: the hero played backwards. The photo fills the screen, then closes
// into the letters of the title. The real <h2> sets the size and place of the
// text and stays readable without the photo or JS.
function initContactMask() {
    if (!document.documentElement.classList.contains("hero-mask")) return;

    const section = document.getElementById("contact");
    const container = document.querySelector(".contact-container");
    const main = document.querySelector(".contact-main");
    const title = document.querySelector(".contact-title");
    if (!section || !container || !main || !title) return;

    let vw = 0;
    let vh = 0;
    let range = 0; // pinned scroll
    let onScreen = false;
    const stage = photoMask.createStage(container, "#4b6856");
    const isStatic = () => range <= 0 || document.body.classList.contains("motion-reduced");

    // The scroll decides when the text shows up, not the usual reveal.
    [...main.children].forEach((node) => node.classList.remove("hidden"));

    function layout() {
        const style = getComputedStyle(title);
        const fontSize = parseFloat(style.fontSize);
        const lineHeight = parseFloat(style.lineHeight);
        vw = container.clientWidth;
        vh = stage.element.clientHeight;
        range = section.offsetHeight - container.offsetHeight;

        const lines = [...title.children].map((line, i) => ({
            text: line.textContent.trim().toUpperCase(),
            // Capitals are ~0.71em tall and sit in the middle of the line box.
            y: title.offsetTop + main.offsetTop + lineHeight * (i + 0.5) + fontSize * 0.355,
        }));
        stage.layout({ vw, vh, fontSize, lines, stem: lines[0].text.length });
        title.classList.add("on-canvas");
        if (!rafId) rafId = requestAnimationFrame(render);
    }

    function render() {
        rafId = 0;
        const top = section.getBoundingClientRect().top;
        // Starts closing just before the section is pinned, done a bit before its end.
        const progress = isStatic() ? 1 : clamp01((vh * 0.12 - top) / (vh * 0.12 + range * 0.88));
        const zoom = photoMask.isReady() ? 1 - progress : 0;
        stage.draw(zoom);

        const shown = clamp01((0.24 - zoom) / 0.2);
        main.style.opacity = shown.toFixed(3);
        main.style.pointerEvents = shown > 0.5 ? "" : "none";
    }

    let rafId = 0;
    function requestRender() {
        if (onScreen && !rafId) rafId = requestAnimationFrame(render);
    }

    new IntersectionObserver(([entry]) => {
        onScreen = entry.isIntersecting;
        requestRender();
    }).observe(section);

    // Tabbing in lands on the finished layout, not on the photo.
    main.addEventListener("focusin", (event) => {
        if (main.style.pointerEvents === "none" && event.target.matches(":focus-visible")) {
            section.scrollIntoView({ behavior: "instant" });
        }
    });

    document.fonts
        .load('900 100px "Geist"')
        .catch(() => {})
        .then(() => {
            layout();
            onPageScroll(requestRender);
            let resizeTimer;
            new ResizeObserver(() => {
                clearTimeout(resizeTimer);
                resizeTimer = setTimeout(layout, 120);
            }).observe(container);
            return photoMask.load();
        })
        .then(layout)
        .catch(() => {});
}
