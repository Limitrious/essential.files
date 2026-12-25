// Particle background + liquid glass card and theme button.
// Particles live on the four sheets in the vertex shader. Each one circles its sheet's
// centre line, so they bunch up at the turning points and draw the bright edges.
(function () {
    const canvas = document.getElementById("particles");
    const gl = canvas.getContext("webgl", {
        alpha: false,
        antialias: false,
        depth: false,
        preserveDrawingBuffer: true
    });
    if (!gl) return; // plain background and CSS blur stay in place

    // Tweak these
    const DENSITY = 0.16;       // particles per screen pixel
    const MIN_PARTICLES = 110000;
    const MAX_PARTICLES = 320000;
    const SPEED = 2.5;          // 1 = slow drift, 0 = frozen
    const TITLE_DIM = 0.25;     // particle brightness behind the title; 1 = no dimming
    const GLASS = {
        refraction: 0.02,
        bevelDepth: 0.06,
        bevelWidth: 0.12,
        aberration: 0.08,
        frost: 1.3
    };
    // The theme button is tiny, so the card's numbers would bend it out of shape
    const BUTTON_GLASS = {
        refraction: 0.008,
        bevelDepth: 0.03,
        bevelWidth: 0.3,
        aberration: 0.08,
        frost: 0.6
    };
    const GLASSES = [[".card", GLASS], [".theme-toggle", BUTTON_GLASS]];

    // If the page lags it moves down this list one line at a time, and stays there
    // until the next visit. The current line number is on the canvas as data-quality.
    const QUALITY = [
        { particles: 1, resolution: 1, glass: true },
        { particles: 0.6, resolution: 1, glass: true },
        { particles: 0.35, resolution: 1, glass: true },
        { particles: 0.35, resolution: 0.7, glass: true },
        { particles: 0.25, resolution: 0.5, glass: true },
        { particles: 0.25, resolution: 0.5, glass: false }
    ];
    const SLOW_FRAME = 22;      // ms; a smooth 60 fps is about 17

    const VERTEX = `
        precision highp float;
        attribute vec4 seed;    // along, around, random, random
        attribute float sheet;
        uniform vec2 size;
        uniform float time, scale, dark, boost, titleDim;
        uniform vec4 title;     // centre and half size of the title, in screen pixels
        varying vec3 tone;
        varying float soft;

        void main() {
            float t = time;
            float x = fract(seed.x + t * (0.008 + 0.012 * seed.z));
            float around = seed.y * 6.28318 + t * (0.05 + 0.09 * seed.w);
            float mid, wide, blur, glow;

            if (sheet < 0.5) {
                // rises from bottom left to top right
                mid = mix(0.83, 0.06, smoothstep(-0.05, 1.25, x) * 1.12) + 0.035 * sin(x * 5.0 - t * 0.23);
                wide = 0.03 + 0.115 * sin(x * 3.3 + 0.15 + 0.35 * sin(t * 0.13)) + 0.02 * sin(x * 9.0 + t * 0.2);
                blur = 0.0012; glow = 1.0;
            } else if (sheet < 1.5) {
                // crosses it, opening out to the right, then folding shut
                mid = 0.53 + 0.17 * x + 0.05 * sin(x * 4.2 + t * 0.17);
                wide = 0.045 + 0.2 * sin(x * 3.5 + 0.1 + 0.25 * sin(t * 0.11)) + 0.015 * sin(x * 8.0 - t * 0.24);
                blur = 0.0016; glow = 1.0;
            } else if (sheet < 2.5) {
                // wide, out of focus, falling from top left
                mid = 0.27 + 0.62 * x * x + 0.03 * sin(x * 4.0 - t * 0.15);
                wide = 0.23 - 0.2 * x + 0.03 * sin(x * 6.0 + t * 0.19);
                blur = 0.009; glow = 0.62;
            } else {
                // faint one on the right
                mid = 0.5 + 0.1 * sin(x * 3.0 + t * 0.12);
                wide = 0.34 * smoothstep(0.35, 1.0, x) + 0.02 * sin(x * 7.0 - t * 0.2);
                blur = 0.012; glow = 0.3 * smoothstep(0.4, 0.8, x);
            }

            around += 0.36 * sin(2.0 * around); // linger near the edges

            float scatter = (fract(seed.z * 91.7) + fract(seed.w * 57.3) + fract(seed.y * 733.1) - 1.5);
            float y = mid + wide * sin(around) + scatter * blur;
            y += 0.004 * sin(x * 40.0 + seed.w * 6.28318 + t * 0.4) * cos(around);

            // on tall screens show the middle stretch instead of squeezing it all in
            float stretch = max(1.0, 1.25 * size.y / size.x);
            float px = (x - 0.5) * stretch * 1.04 + 0.5;
            gl_Position = vec4(px * 2.0 - 1.0, 1.0 - y * 2.0, 0.0, 1.0);

            float speck = step(0.9965, seed.w);
            float twinkle = 0.55 + 0.45 * sin(t * (0.4 + seed.z) + seed.x * 80.0);
            float depth = 0.65 + 0.35 * cos(around);
            float haze = step(seed.w, 0.045); // big, very faint dots that fill the sheet with a glow
            soft = max(speck, haze);
            gl_PointSize = scale * mix(1.25 + 0.5 * seed.z, 2.5 + 4.5 * seed.z * step(1.5, sheet) + seed.z, speck);
            gl_PointSize = mix(gl_PointSize, scale * (12.0 + 10.0 * seed.z), haze);

            float strength = glow * depth * mix(0.27, 0.6 * twinkle, speck);
            strength = mix(strength, glow * 0.045, haze);
            vec3 light = mix(vec3(0.54, 0.53, 0.80), vec3(0.80, 0.78, 0.86), speck);
            vec3 ink = mix(vec3(0.62, 0.55, 0.26), vec3(0.75, 0.66, 0.35), speck) * 0.75;
            // fade out softly around the title so it stays readable
            vec2 screen = vec2(px, y) * size / scale;
            float away = length(max(abs(screen - title.xy) - title.zw, 0.0));
            strength *= mix(titleDim, 1.0, smoothstep(0.0, 40.0 + 2.0 * title.w, away));

            tone = mix(ink, light, dark) * strength * boost;
        }`;

    const FRAGMENT = `
        precision mediump float;
        varying vec3 tone;
        varying float soft;
        void main() {
            float d = length(gl_PointCoord - 0.5) * 2.0;
            gl_FragColor = vec4(tone * mix(1.0, smoothstep(1.0, 0.35, d), soft), 1.0);
        }`;

    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        console.error("Particle background:", gl.getProgramInfoLog(program));
        return;
    }
    gl.useProgram(program);

    const SHARE = [0.3, 0.68, 0.9]; // how the particles split between the four sheets
    const data = new Float32Array(MAX_PARTICLES * 5);
    for (let i = 0; i < data.length; i += 5) {
        const pick = Math.random();
        for (let j = 0; j < 4; j++) data[i + j] = Math.random();
        data[i + 4] = SHARE.filter(limit => pick > limit).length;
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    for (const [name, length, offset] of [["seed", 4, 0], ["sheet", 1, 16]]) {
        const at = gl.getAttribLocation(program, name);
        gl.enableVertexAttribArray(at);
        gl.vertexAttribPointer(at, length, gl.FLOAT, false, 20, offset);
    }

    const uniform = name => gl.getUniformLocation(program, name);
    const uSize = uniform("size"), uTime = uniform("time"), uScale = uniform("scale"), uDark = uniform("dark"), uBoost = uniform("boost");
    const uTitle = uniform("title");
    gl.uniform1f(uniform("titleDim"), TITLE_DIM);

    const titleText = document.createRange(); // the words only; the h1 itself is as wide as the card
    titleText.selectNodeContents(document.querySelector("h1"));

    gl.enable(gl.BLEND);

    let scale = 1, count = 0, dark = true, paper = [0, 0, 0];
    let clock = 40, last = 0, lenses = [];
    let quality = 0, gaps = [], watched = 0, wait = 2000, firstGap = 0, watching = true;

    function resize() {
        const w = canvas.clientWidth, h = canvas.clientHeight;
        const level = QUALITY[quality];
        scale = Math.min(window.devicePixelRatio || 1, 2) * level.resolution;
        canvas.width = Math.round(w * scale);
        canvas.height = Math.round(h * scale);
        gl.viewport(0, 0, canvas.width, canvas.height);
        count = Math.round(Math.min(MAX_PARTICLES, Math.max(MIN_PARTICLES, w * h * DENSITY)) * level.particles);
        restartWatch(500);
    }

    function addGlass() {
        if (!window.liquidGL) return;
        lenses = GLASSES.map(([target, look]) => liquidGL({
            target,
            snapshot: "#particles",
            engine: "webgl2",
            resolution: scale,
            content: false,
            shadow: false,
            specular: true,
            tint: tint(),
            ...look
        }));
    }

    function setQuality(next) {
        quality = next;
        canvas.dataset.quality = quality;
        const level = QUALITY[quality];
        if (level.glass && !lenses.length) addGlass();
        if (!level.glass) {
            lenses.forEach(lens => lens.destroy());
            lenses = [];
        }
        for (const [target] of GLASSES) {
            document.querySelector(target).classList.toggle("plain", !level.glass);
        }
        lenses.forEach((lens, i) => { lens.options.frost = GLASSES[i][1].frost * level.resolution; });
        resize();
    }

    function restartWatch(delay) {
        gaps = [];
        watched = 0;
        wait = Math.max(wait, delay);
    }

    // Looks at 1.5 seconds of frames at a time. The median ignores one-off hitches.
    function watchSpeed(gap) {
        if (!watching) return;
        if (wait > 0) {
            wait -= gap;
            return;
        }
        gaps.push(gap);
        watched += gap;
        if (watched < 1500 || gaps.length < 5) return;

        const typical = gaps.sort((a, b) => a - b)[gaps.length >> 1];
        restartWatch(0);
        if (typical <= SLOW_FRAME) return;
        if (quality === 0) firstGap = typical;
        if (quality < QUALITY.length - 1) {
            setQuality(quality + 1);
            return;
        }
        watching = false;
        // Nothing helped, so the limit is elsewhere (a 30 fps battery saver, say): go back to full.
        if (typical > firstGap * 0.9) setQuality(0);
    }

    function readTheme() {
        dark = document.documentElement.classList.contains("dark");
        const hex = getComputedStyle(document.documentElement).getPropertyValue("--bg").trim();
        paper = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
        for (const lens of lenses) if (lens.renderer) lens.setTint(tint());
    }

    function tint() {
        return dark ? "rgba(120, 120, 150, 0.6)" : "rgba(255, 255, 255, 0)";
    }

    // Hand the current frame to liquidGL so the glass bends the moving particles.
    function feedGlass() {
        const renderer = lenses.length && lenses[0].renderer; // both pieces of glass share it
        if (!renderer || !renderer.backend || !renderer.hasTexture) return;
        if (renderer.textureWidth !== canvas.width || renderer.textureHeight !== canvas.height) {
            renderer.scaleFactor = scale;
            renderer._uploadTexture(canvas, true);
        } else {
            renderer.backend.uploadRegion(0, 0, canvas);
            renderer._renderSignature = null;
        }
    }

    function frame(now) {
        requestAnimationFrame(frame);
        const gap = now - last;
        const step = Math.min(gap, 50) / 1000;
        last = now;
        watchSpeed(gap);
        clock += step * SPEED;

        gl.clearColor(paper[0], paper[1], paper[2], 1);
        gl.clear(gl.COLOR_BUFFER_BIT);
        if (dark) gl.blendFunc(gl.ONE, gl.ONE);
        else gl.blendFunc(gl.ZERO, gl.ONE_MINUS_SRC_COLOR);
        gl.uniform2f(uSize, canvas.width, canvas.height);
        gl.uniform1f(uTime, clock);
        gl.uniform1f(uScale, scale);
        gl.uniform1f(uDark, dark ? 1 : 0);
        gl.uniform1f(uBoost, 1 / Math.sqrt(QUALITY[quality].particles));
        // measured every frame, so it follows scrolling, resizing and the font loading in
        const box = titleText.getBoundingClientRect();
        gl.uniform4f(uTitle, box.left + box.width / 2, box.top + box.height / 2, box.width / 2, box.height / 2);
        gl.drawArrays(gl.POINTS, 0, count);

        feedGlass();
    }

    canvas.addEventListener("webglcontextlost", () => { canvas.style.display = "none"; });
    window.addEventListener("resize", resize);
    document.addEventListener("visibilitychange", () => restartWatch(1000));
    new MutationObserver(readTheme).observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });

    resize();
    readTheme();
    requestAnimationFrame(frame);

    addGlass();
})();
