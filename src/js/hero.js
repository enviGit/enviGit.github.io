// Hero: the name is a window onto the photo.
// Scrolling through the pinned hero zooms into the stem of the final "I" until
// the photo fills the screen and the whoami card lands on it. Then the photo
// shrinks, regains its colour and docks into the avatar frame in About.
// Enabled by the `hero-mask` class on <html> (set in <head>); without JS the
// original hero layout stays.
function initHeroMask() {
    if (!document.documentElement.classList.contains("hero-mask")) return;

    const home = document.getElementById("home");
    const container = document.querySelector("#home .home");
    const copy = document.querySelector(".home-copy");
    const nav = document.querySelector(".glass-nav");
    const avatar = document.querySelector(".about-img img");
    if (!home || !container || !copy || !avatar) return;

    const smooth = (t) => t * t * (3 - 2 * t);
    // Scroll progress at which the zoom is done; the card and the flight come after it.
    const ZOOM_END = 0.62;
    const FLIGHT_START = 0.95;
    const DOCK_AT = 0.55; // avatar's place on screen when the photo lands

    // Cached in layout(): innerHeight changes with the mobile URL bar mid-scroll.
    let vw = 0;
    let vh = 0;
    let homeTop = 0;
    let scrollRange = 0;
    const isStatic = () => scrollRange <= 0 || document.body.classList.contains("motion-reduced");

    // The whoami card lands on the full-screen photo near the end of the zoom.
    // initVisibility() writes inline opacity on elements visible at load, so the
    // card's visibility is driven inline too, starting hidden.
    const card = document.querySelector(".hero-terminal-wrap");
    const cardLines = card ? [...card.querySelectorAll(".hero-terminal-body p")] : [];
    if (card) card.style.opacity = "0";

    const stage = photoMask.createStage(container);
    const { frame } = stage;
    const grain = document.createElement("div");
    grain.className = "mask-grain";
    grain.style.backgroundImage = `url("${makeGrain()}")`;
    stage.element.appendChild(grain);

    // The photo that flies to About: green duotone with the colour avatar on top.
    const COLOUR_WIDTH = 320;
    const { photo } = photoMask;
    const flight = document.createElement("div");
    flight.className = "hero-flight";
    flight.setAttribute("aria-hidden", "true");
    flight.appendChild(photo);
    const colour = new Image();
    colour.alt = "";
    colour.decoding = "async";
    flight.appendChild(colour);
    document.body.appendChild(flight);

    // Small tileable noise texture for film grain.
    function makeGrain() {
        const c = document.createElement("canvas");
        c.width = c.height = 160;
        const grainCtx = c.getContext("2d");
        const data = grainCtx.createImageData(160, 160);
        for (let i = 0; i < data.data.length; i += 4) {
            const v = (Math.random() * 255) | 0;
            data.data[i] = data.data[i + 1] = data.data[i + 2] = v;
            data.data[i + 3] = 255;
        }
        grainCtx.putImageData(data, 0, 0);
        return c.toDataURL("image/png");
    }

    function layout() {
        vw = container.clientWidth;
        vh = container.clientHeight;
        homeTop = home.offsetTop;
        scrollRange = home.offsetHeight - vh;

        // Two lines of capitals, ~1.62em together, between the nav and the text below.
        const GAP = 14;
        const top = (nav ? nav.getBoundingClientRect().bottom : 0) + GAP;
        const bottom = copy.offsetTop - GAP;
        // Measure the long line at 100px, then size it to 86% of the width.
        const longLine = stage.measureAt("TROJAŃSKI", 100) - 18;
        const fontSize = Math.min((vw * 0.86 * 100) / longLine, vh * 0.3, Math.max(24, (bottom - top) / 1.62));
        const y = Math.min(vh * 0.44, bottom - fontSize * 0.9);

        stage.layout({
            vw,
            vh,
            fontSize,
            lines: [
                { text: "PAWEŁ", y },
                { text: "TROJAŃSKI", y: y + fontSize * 0.9 },
            ],
            stem: -1,
        });
        settled = false;
        requestRender();
    }

    // Shrinks the full-screen photo into the avatar in About.
    function fly(scrolled) {
        const slot = avatar.getBoundingClientRect();
        const travelled = scrolled - scrollRange * FLIGHT_START;
        const remaining = slot.top + slot.height / 2 - vh * DOCK_AT;
        const canFly = !isStatic() && photoMask.isReady();
        const t = canFly ? clamp01(travelled / (travelled + remaining)) : 1;
        const flying = t > 0 && t < 1;

        flight.style.visibility = flying ? "visible" : "hidden";
        stage.canvas.style.visibility = t > 0 && canFly ? "hidden" : "";
        avatar.style.opacity = t < 1 ? "0" : "";
        if (!flying) return;

        const k = smooth(t);
        // The avatar may still be below the fold, so aim where it will be.
        const slotTop = slot.top - remaining * (1 - k);
        // Same crop as object-fit: cover on the avatar.
        const cover = Math.max(slot.width / frame.w, slot.height / frame.h);
        const scale = lerp(1, cover, k);
        const x = lerp(frame.x, slot.left + (slot.width - frame.w * cover) / 2, k);
        const y = lerp(frame.y, slotTop + (slot.height - frame.h * cover) / 2, k);
        const left = lerp(0, slot.left, k);
        const top = lerp(0, slotTop, k);
        flight.style.width = `${lerp(vw, slot.width, k)}px`;
        flight.style.height = `${lerp(vh, slot.height, k)}px`;
        flight.style.borderRadius = `${14 * k + 24 * Math.sin(Math.PI * k)}px`;
        flight.style.transform = `translate(${left}px, ${top}px)`;
        const shift = `translate(${x - left}px, ${y - top}px)`;
        photo.style.transform = `${shift} scale(${scale})`;
        colour.style.transform = `${shift} scale(${(scale * frame.w) / COLOUR_WIDTH})`;
        colour.style.opacity = clamp01((t - 0.5) / 0.4).toFixed(3);
    }

    function render() {
        rafId = 0;
        const scrolled = getScrollEl().scrollTop - homeTop;
        const p = isStatic() ? 0 : clamp01(scrolled / scrollRange);

        fly(scrolled);
        stage.draw(clamp01(p / ZOOM_END));
        grain.classList.toggle("is-off", p > 0.85);
        // Direct opacity (no custom property): no style recalc of the whole copy subtree.
        const copyOpacity = clamp01(1 - p * 6);
        copy.style.opacity = copyOpacity.toFixed(3);
        copy.style.visibility = copyOpacity > 0 ? "" : "hidden";

        if (card) {
            // In after the photo fills the screen, out before it flies to About.
            const cardIn = clamp01((p - ZOOM_END) / 0.1) * (1 - clamp01((p - 0.88) / 0.07));
            card.style.transform = `translateY(${(40 * (1 - cardIn)).toFixed(1)}px)`;
            card.style.opacity = cardIn.toFixed(3);
            card.classList.toggle("is-live", cardIn > 0.6);
            // Lines appear one by one, like commands being typed.
            cardLines.forEach((line, i) => line.classList.toggle("on", p >= ZOOM_END + 0.02 + i * 0.02));
        }
    }

    // Render only when something changed (scroll, resize, layout). Past About the
    // hero is done, so the rest of the page scrolls without it.
    let rafId = 0;
    let settled = false;
    function requestRender() {
        const past = getScrollEl().scrollTop > homeTop + scrollRange + vh * 2.5;
        if (past && settled) return;
        settled = past;
        if (!rafId) rafId = requestAnimationFrame(render);
    }

    // The flight reveals this tile, so skip its own fade-in.
    if (!document.body.classList.contains("motion-reduced")) {
        avatar.closest(".hidden")?.classList.remove("hidden");
    }

    const showColour = () => (colour.src = avatar.currentSrc);
    if (avatar.complete) showColour();
    else avatar.addEventListener("load", showColour, { once: true });

    // A failed photo or font must never leave the hero blank: lay out anyway.
    document.fonts
        .load('900 100px "Geist"')
        .then(() => document.fonts.ready)
        .catch(() => {})
        .then(() => {
            layout();
            onPageScroll(requestRender);
            document.fonts.addEventListener("loadingdone", layout);

            // Ignore resizes that come only from the URL bar sliding.
            let resizeTimer;
            new ResizeObserver(() => {
                clearTimeout(resizeTimer);
                resizeTimer = setTimeout(() => {
                    const range = home.offsetHeight - container.clientHeight;
                    if (container.clientWidth !== vw || container.clientHeight !== vh || range !== scrollRange) layout();
                }, 120);
            }).observe(home);
            return photoMask.load();
        })
        .then(layout)
        .catch(() => {});
}
