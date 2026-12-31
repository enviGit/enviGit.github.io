// The photo seen through big letters, shared by the hero and Contact.
// `zoom` goes from 0 (readable text) to 1 (the photo fills the screen), through
// the stem of one letter.
const photoMask = (() => {
    const FACE = { x: 0.41, y: 0.37 }; // in the source photo, fractions of width / height
    const MAX_DPR = 2;

    const source = new Image();
    const photo = document.createElement("canvas");
    const size = { w: 0, h: 0, key: "" };
    let ready = false;
    let loading = null;

    const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
    const getDpr = () => Math.min(window.devicePixelRatio || 1, MAX_DPR);

    // me-hero.webp: 2400px with the green duotone baked in.
    function load() {
        if (!loading) {
            source.src = "./assets/img/me-hero.webp";
            loading = source.decode().then(() => (ready = true));
        }
        return loading;
    }

    // Resamples the photo once per screen size: cover, with ~15% spare to move it.
    function fitPhoto(vw, vh) {
        const key = `${vw}x${vh}@${getDpr()}`;
        if (!ready || key === size.key) return;
        const scale = Math.max(vw / source.width, vh / source.height) * 1.15;
        size.w = source.width * scale;
        size.h = source.height * scale;
        size.key = key;
        const density = Math.min(getDpr(), 1 / scale);
        photo.width = Math.round(size.w * density);
        photo.height = Math.round(size.h * density);
        photo.style.width = `${size.w}px`;
        photo.style.height = `${size.h}px`;
        const ctx = photo.getContext("2d");
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(source, 0, 0, photo.width, photo.height);
    }

    // floor: the darkest tone inside the letters.
    function createStage(host, floor = "#2c3c32") {
        const element = document.createElement("div");
        element.className = "mask-stage";
        element.setAttribute("aria-hidden", "true");
        const canvas = element.appendChild(document.createElement("canvas"));
        const ctx = canvas.getContext("2d");
        host.appendChild(element);

        const frame = { x: 0, y: 0, w: 0, h: 0 }; // the photo covering the screen
        let vw = 0;
        let vh = 0;
        let fontSize = 0;
        let letters = []; // every glyph with its position at scale 1
        let origin = { x: 0, y: 0 }; // centre of the stem the zoom goes through
        let maxScale = 1;
        let drawnZoom = -1;
        let prints = []; // the text drawn once at a few sizes, smallest first
        const box = { x: 0, y: 0, w: 0, h: 0 };

        const setFont = (px) => (ctx.font = `900 ${px}px Geist, system-ui, sans-serif`);
        const measure = (text) => ctx.measureText(text).width;

        // Canvas letter-spacing is not supported everywhere, so place glyphs by hand.
        function placeLine({ text, y }) {
            const spacing = -0.02 * fontSize;
            const left = (vw - measure(text) - spacing * text.length) / 2;
            return [...text].map((char, i) => {
                const w = measure(char);
                return { char, w, y, x: left + measure(text.slice(0, i + 1)) - w + spacing * i };
            });
        }

        // Drawing type at a new size every frame is slow in Safari, so the first part
        // of the zoom only scales these pictures down.
        function makePrints(dpr) {
            const last = letters.at(-1);
            box.x = Math.floor(Math.min(...letters.map((l) => l.x)) - fontSize * 0.1);
            box.y = Math.floor(letters[0].y - fontSize);
            box.w = Math.ceil(Math.max(...letters.map((l) => l.x + l.w)) + fontSize * 0.1) - box.x;
            box.h = Math.ceil(last.y + fontSize * 0.3) - box.y;
            const limit = Math.max(1, 4096 / (box.w * dpr));

            prints = [1, 2, 4]
                .filter((level) => level <= limit)
                .map((level) => {
                    const image = document.createElement("canvas");
                    image.width = Math.round(box.w * dpr * level);
                    image.height = Math.round(box.h * dpr * level);
                    const print = image.getContext("2d");
                    print.scale(dpr * level, dpr * level);
                    print.translate(-box.x, -box.y);
                    print.font = ctx.font;
                    print.fillStyle = floor;
                    letters.forEach(({ char, x, y }) => print.fillText(char, x, y));
                    return { level, image };
                });
        }

        // lines: [{ text, y }] with y as the baseline, stem: index of an "I" among all glyphs.
        function layout(options) {
            ({ vw, vh, fontSize } = options);
            const dpr = getDpr();
            canvas.width = Math.round(vw * dpr);
            canvas.height = Math.round(vh * dpr);
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            setFont(fontSize);

            letters = options.lines.flatMap(placeLine);
            const stem = letters.at(options.stem);
            origin = { x: stem.x + stem.w / 2, y: stem.y - fontSize * 0.25 };
            // Enough scale for the stem (~0.2em wide) to cover the screen.
            maxScale = (Math.max(vw, vh) / (fontSize * 0.2)) * 1.3;
            makePrints(dpr);

            // The face sits behind the first line.
            fitPhoto(vw, vh);
            const faceY = options.lines[0].y - fontSize * 0.36;
            frame.w = size.w;
            frame.h = size.h;
            frame.x = Math.min(0, Math.max(vw - size.w, vw / 2 - size.w * FACE.x));
            frame.y = Math.min(0, Math.max(vh - size.h, faceY - size.h * FACE.y));
            drawnZoom = -1;
        }

        function drawLetters(cx, cy, scale) {
            ctx.save();
            ctx.translate(cx, cy);
            ctx.scale(scale, scale);
            ctx.translate(-origin.x, -origin.y);
            const print = prints.find(({ level }) => level >= scale);
            if (print) {
                ctx.drawImage(print.image, box.x, box.y, box.w, box.h);
                ctx.restore();
                return;
            }
            letters.forEach(({ char, x, y, w }) => {
                const left = cx + (x - origin.x) * scale;
                const top = cy + (y - fontSize - origin.y) * scale;
                const bottom = cy + (y + fontSize * 0.3 - origin.y) * scale;
                if (left < vw && left + w * scale > 0 && top < vh && bottom > 0) ctx.fillText(char, x, y);
            });
            ctx.restore();
        }

        // Letters first, then the photo only where they were painted. source-atop and
        // not source-in: Safari needs an extra full-screen buffer for the latter.
        function draw(zoom) {
            if (zoom === drawnZoom) return;
            drawnZoom = zoom;

            // Exponential scale reads as a constant-speed zoom.
            const scale = Math.pow(maxScale, zoom * zoom);
            const move = easeInOut(clamp01(zoom * 1.4));
            const cx = lerp(origin.x, vw / 2, move);
            const cy = lerp(origin.y, vh / 2, move);

            ctx.clearRect(0, 0, vw, vh);
            ctx.fillStyle = floor;
            if (zoom < 1) drawLetters(cx, cy, scale);
            if (!ready) return;

            if (zoom < 1) {
                // Near the end open the whole mask so the photo always fills the screen.
                ctx.globalAlpha = clamp01((zoom - 0.9) / 0.1);
                ctx.fillRect(0, 0, vw, vh);
                ctx.globalAlpha = 1;
                ctx.globalCompositeOperation = "source-atop";
            }
            // Slow push-in on the photo for depth.
            const push = lerp(1.12, 1, zoom);
            const faceX = frame.x + frame.w * FACE.x;
            const faceY = frame.y + frame.h * FACE.y;
            ctx.drawImage(
                photo,
                faceX - (faceX - frame.x) * push,
                faceY - (faceY - frame.y) * push,
                frame.w * push,
                frame.h * push
            );

            // Lift the darkest parts of the photo inside the letters.
            const floorOpacity = 1 - clamp01(zoom * 2.5);
            if (floorOpacity > 0) {
                ctx.globalAlpha = floorOpacity;
                ctx.globalCompositeOperation = "lighten";
                drawLetters(cx, cy, scale);
                ctx.globalAlpha = 1;
            }
            ctx.globalCompositeOperation = "source-over";
        }

        function measureAt(text, px) {
            setFont(px);
            return measure(text);
        }

        return { element, canvas, frame, layout, draw, measureAt };
    }

    return { photo, load, isReady: () => ready, createStage };
})();
