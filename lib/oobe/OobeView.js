"use strict";
async function getAnuraServiceWorker() {
    if (navigator.serviceWorker.controller)
        return navigator.serviceWorker.controller;
    const registration = await navigator.serviceWorker.ready;
    const worker = registration.active;
    if (worker && worker.state === "activated")
        return worker;
    throw new Error("AnuraOS service worker is not active yet. Reload the page and try again.");
}
class OobeView {
    state = $state({
        color: "white",
        text: "#202124",
        step: 0,
        offlineEnabled: true,
        v86Enabled: false,
        localfsdriver: false,
        dlsize: "0MB",
    });
    constructor() {
        useChange([this.state.offlineEnabled, this.state.v86Enabled], () => {
            this.state.dlsize = "0MB";
            if (this.state.offlineEnabled) {
                this.state.dlsize = "~25MB";
            }
            if (this.state.v86Enabled) {
                this.state.dlsize = "1GB";
                if (this.state.offlineEnabled) {
                    this.state.dlsize = "~1GB";
                }
            }
        });
    }
    css = css `
		color-scheme: light;
		z-index: 9996;
		position: absolute;
		width: 100%;
		height: 100%;
		top: 0;
		left: 0;
		display: flex;
		justify-content: center;
		align-content: center;
		flex-wrap: wrap;

		--matter-onsurface-rgb: #121212 !important;
		* {
			--matter-helper-theme: 26, 115, 232 !important;
		}

		#content {
			padding: 79.6px 40px 23.8px 40px;
			width: ${anura.platform.type === "mobile" ? "100vw;" : "1040px;"};
			height: ${anura.platform.type === "mobile" ? "100vh;" : "680px;"};
			box-sizing: border-box;

			&:has(#features) {
				padding-top: 0;
			}
		}

		#content .screen {
			width: 100%;
			height: 100%;
		}

		.screen h1 {
			margin: 48px 0 0 0;
		}

		.screen #subtitle {
			margin: 16px 0 64px 0;
			font-size: 24px;
			/* https://partnermarketinghub.withgoogle.com/brands/chromebook/visual-identity/visual-identity/color-palette/ */
			color: #5f6368;
		}

		.screen #gridContent {
			display: grid;
			grid-template-columns: auto minmax(0, 1fr);
			grid-template-rows: minmax(0, 1fr) minmax(0, 1fr);
		}

		.screen #gridContent #topButtons {
			grid-column: 1 / span 1;
			grid-row: 1 / span 1;
		}

		.screen #gridContent #bottomButtons {
			align-self: end;
			justify-self: start;
			grid-column: 1 / span 1;
			grid-row: 2 / span 1;
		}

		.screen .preferredButton {
			background-color: rgb(26, 115, 232);
			border-radius: 16px;
			border-style: none;
			color: white;
			height: 2em;
			padding-left: 1em;
			padding-right: 1em;
			transition: 0s;
		}

		.screen .preferredButton:hover {
			background-color: rgb(26, 115, 232);
			filter: brightness(1.1);
		}

		.screen button {
			background-color: var(--oobe-bg);
			border-radius: 16px;
			border: 1px solid gray;
			color: rgb(26, 115, 232);
			height: 2em;
			margin: 0.5em;
			padding-left: 1em;
			padding-right: 1em;
			cursor: pointer;
			font-family: var(--theme-font-sans);
		}

		.screen #animation {
			grid-column: 2 / span 1;
			grid-row: 1 / span 2;
			margin-left: auto;
			display: ${anura.platform.type === "mobile" ? "none;" : "unset;"};
		}

		.material-symbols-outlined {
			font-size: 1rem;
		}

		.sub {
			color: #96969f;
			font-size: 1.05rem;
			display: flex;
			align-items: center;
			& > .material-symbols-outlined {
				font-size: 1.1rem;
			}
		}

		#features #subtitle {
			margin-bottom: 2rem;
		}
	`;
    steps = [
        {
            elm: (h("div", { class: "screen", id: "welcome" },
                h("h1", null, "Welcome to AnuraOS"),
                h("div", { id: "subtitle" }, "Effortless. Modern. Powerful."),
                h("div", { id: "gridContent" },
                    h("img", { id: "animation", src: "assets/oobe/welcome.gif" }),
                    h("div", { id: "bottomButtons" },
                        h("button", { "on:click": () => this.nextStep(), class: "preferredButton" }, "Get Started"))))),
            on: () => { },
        },
        {
            elm: (h("div", { class: "screen", id: "features" },
                h("h1", null, "Choose your experience"),
                h("div", { id: "subtitle" }, "What kind of Anura user are you?"),
                h("label", { class: "matter-checkbox" },
                    h("input", { type: "checkbox", "bind:checked": use(this.state.offlineEnabled) }),
                    h("span", null, "Offline Functionality")),
                h("div", { class: "sub" },
                    h("span", { class: "material-symbols-outlined" }, "info"),
                    "\u00A0This allows you to use AnuraOS without an internet connection."),
                h("br", null),
                h("label", { class: "matter-checkbox" },
                    h("input", { type: "checkbox", "bind:checked": use(this.state.v86Enabled), disabled: anura.config.x86?.[anura.settings.get("x86-image") || "alpine"]?.available !== true }),
                    h("span", null, "Linux Emulation")),
                h("div", { class: "sub" },
                    h("span", { class: "material-symbols-outlined" }, "info"),
                    "\u00A0Linux Emulation is being prepared for this build and will activate when its virtual machine image is published."),
                h("br", null),
                h("label", { class: "matter-checkbox" },
                    h("input", { type: "checkbox", "bind:checked": use(this.state.localfsdriver) }),
                    h("span", null, "Experimental OPFS Driver")),
                h("div", { class: "sub" },
                    h("span", { class: "material-symbols-outlined" }, "info"),
                    "\u00A0Use experimental OPFS based filesystem driver. Comes with a speed improvement at the cost of system stability."),
                h("br", null),
                h("div", { id: "size", class: "sub" },
                    h("span", { class: "material-symbols-outlined" }, "download"),
                    "\u00A0",
                    use(this.state.dlsize),
                    " download"),
                h("div", { class: "sub" },
                    h("span", { class: "material-symbols-outlined" }, "info"),
                    "\u00A0These features can always be enabled in Settings."),
                h("div", { id: "gridContent" },
                    h("img", { id: "animation", src: "assets/oobe/checking_for_update.gif" }),
                    h("div", { id: "bottomButtons" },
                        h("button", { "on:click": async () => {
                                anura.settings.set("x86-disabled", !this.state.v86Enabled);
                                if (anura.config.x86?.alpine?.available === true) {
                                    await anura.settings.set("x86-image-migration-v1", true);
                                }
                                anura.settings.set("use-sw-cache", this.state.offlineEnabled);
                                anura.settings.set("applist", [
                                    ...anura.settings.get("applist"),
                                    this.state.v86Enabled ? "anura.term" : "anura.ashell",
                                ]);
                                if (this.state.localfsdriver) {
                                    await window.idbKeyval.set("bootFromOPFS", true);
                                    const worker = await getAnuraServiceWorker();
                                    worker.postMessage({
                                        anura_target: "anura.bootFromOPFS",
                                        value: true,
                                    });
                                }
                                this.nextStep();
                            }, class: "preferredButton" },
                            h("div", { style: {
                                    display: "flex",
                                    alignItems: "center",
                                    fontSize: "0.7rem!important",
                                } },
                                $if(use(this.state.v86Enabled), h("span", null, "Next"), h("span", null,
                                    h("span", null, "Finish"))),
                                $if(use(this.state.v86Enabled), h("span", { class: "material-symbols-outlined" }, "chevron_right")))))))),
            on: () => { },
        },
        {
            elm: (h("div", { class: "screen", id: "downloadingFiles" },
                h("div", { id: "assetsDiv", style: "display:none;" }),
                h("h1", null, "Downloading assets"),
                h("div", { id: "subtitle", style: "color: white;" }, "For the best experience, AnuraOS needs to download required assets."),
                h("img", { src: "/AnuraOS/assets/oobe/spinner.gif" }),
                h("br", null),
                h("span", { id: "tracker" }))),
            on: async () => {
                const worker = await getAnuraServiceWorker();
                worker.postMessage({
                    anura_target: "anura.cache",
                    value: anura.settings.get("use-sw-cache"),
                });
                this.state.color = "var(--material-bg)";
                this.state.text = "whitesmoke";
                const selectedX86 = anura.settings.get("x86-image") || "alpine";
                const selectedX86Config = anura.config.x86?.[selectedX86];
                if (!anura.settings.get("x86-disabled") && selectedX86Config?.available === true) {
                    await anura.settings.set("x86-image", selectedX86);
                    await installx86();
                }
                else {
                    if (selectedX86Config?.available !== true) {
                        // Fail closed: older cached configs may not contain the availability flag.
                        await anura.settings.set("x86-disabled", true);
                        const subtitle = document.getElementById("subtitle");
                        if (subtitle) {
                            subtitle.textContent = "The x86 virtual machine image is not included in this static build. The desktop can still be used normally.";
                        }
                    }
                    console.info("Skipping unavailable optional x86 image bundle.");
                }
                if (anura.settings.get("use-sw-cache"))
                    await preloadFiles();
                console.debug("Cached important files");
                this.complete();
            },
        },
    ];
    element = (h("div", { class: this.css, style: {
            backgroundColor: use(this.state.color),
            color: use(this.state.text),
        } },
        h("div", { id: "oobe-top" },
            h("div", { id: "content" }, use(this.state.step, (step) => this.steps[step].elm)))));
    nextStep() {
        this.state.step++;
        const step = this.steps[this.state.step];
        if (step.on)
            step.on();
    }
    async complete() {
        await anura.settings.set("oobe-complete", true);
        if (this.state.localfsdriver) {
            await anura.fs.promises.writeFile("/opfs/anura_settings.json", JSON.stringify(anura.settings.cache));
            window.location.reload(); // need to reboot to go through firstboot again if using new opfs driver
        }
        document.dispatchEvent(new Event("anura-login-completed"));
        this.element.remove();
    }
}
async function installx86(tracker = document.getElementById("tracker")) {
    const x86image = anura.settings.get("x86-image") || "alpine";
    const imageConfig = anura.config.x86?.[x86image];
    if (!imageConfig)
        throw new Error(`Unknown x86 image: ${x86image}`);
    if (imageConfig.available !== true) {
        console.info(`Skipping x86 image "${x86image}": its bundle is not available in this build.`);
        return;
    }
    // Resolve root-relative asset paths beneath this GitHub Pages subdirectory.
    const resolveAsset = (asset) => asset.startsWith("https://") || asset.startsWith("http://")
        ? new URL(asset).href
        : new URL(asset.replace(/^[/]+/, ""), new URL("./", location.href)).href;
    const fetchAsset = async (asset, label = asset) => {
        const url = resolveAsset(asset);
        const sameOrigin = new URL(url).origin === location.origin;
        let lastError;
        for (let attempt = 1; attempt <= 3; attempt++) {
            const controller = new AbortController();
            let reader;
            const waitFor = async (operation, phase) => {
                let timeout = 0;
                try {
                    return await Promise.race([
                        operation,
                        new Promise((_, reject) => {
                            timeout = window.setTimeout(() => {
                                controller.abort();
                                reject(new Error(label + " stalled while " + phase + "; no data arrived for 90 seconds"));
                            }, 90000);
                        }),
                    ]);
                }
                finally {
                    window.clearTimeout(timeout);
                }
            };
            try {
                const response = await waitFor(sameOrigin
                    ? fetch(url, { signal: controller.signal })
                    : anura.net.fetch(url, {
                        redirect: "follow",
                        signal: controller.signal,
                    }), "connecting");
                if (!response.ok) {
                    throw new Error("HTTP " + response.status + " while downloading " + label);
                }
                if (!response.body) {
                    throw new Error(label + " did not provide a readable response body");
                }
                reader = response.body.getReader();
                const parts = [];
                let received = 0;
                while (true) {
                    const result = await waitFor(reader.read(), "receiving data");
                    if (result.done)
                        break;
                    if (result.value?.byteLength) {
                        parts.push(new Blob([result.value]));
                        received += result.value.byteLength;
                    }
                }
                const blob = new Blob(parts);
                if (blob.size === 0 || received === 0) {
                    throw new Error(label + " downloaded as an empty file");
                }
                return blob;
            }
            catch (error) {
                lastError = error;
                try {
                    reader?.cancel().catch(() => { });
                }
                catch { }
                if (attempt < 3) {
                    tracker.innerText = "Retrying " + label + " (" + (attempt + 1) + "/3)";
                    await new Promise((resolve) => setTimeout(resolve, attempt * 1500));
                }
            }
        }
        throw new Error("Unable to download " + label + " after 3 attempts: " + (lastError instanceof Error ? lastError.message : String(lastError)));
    };
    console.debug("installing x86 image", x86image);
    try {
        await anura.fs.promises.mkdir("/boot");
    }
    catch (error) {
        if (error?.code !== "EEXIST" && error?.name !== "EEXIST")
            throw error;
    }
    tracker.innerText = "Downloading x86 kernel";
    const bzimage = await fetchAsset(imageConfig.bzimage);
    await anura.fs.promises.writeFile("/boot/bzimage", new Uint8Array(await bzimage.arrayBuffer()));
    tracker.innerText = "Downloading x86 initrd";
    const initrd = await fetchAsset(imageConfig.initrd);
    await anura.fs.promises.writeFile("/boot/initrd.img", new Uint8Array(await initrd.arrayBuffer()));
    const rootfs = imageConfig.rootfs;
    const diskAlreadyInstalled = Number(anura.x86hdd.size) > 0;
    if (diskAlreadyInstalled) {
        console.info("[Anura x86] Reusing the existing Linux virtual disk.");
    }
    else if (typeof rootfs === "string") {
        const rootfsBlob = await fetchAsset(rootfs);
        //@ts-ignore
        await anura.x86hdd.loadfile(rootfsBlob);
    }
    else if (Array.isArray(rootfs) && rootfs.length > 0) {
        const files = [];
        // Download one 50 MB disk chunk at a time. Parallel transfers can
        // overwhelm the browser's memory/network proxy on lower-memory devices.
        for (let index = 0; index < rootfs.length; index++) {
            const part = rootfs[index];
            const label = `Linux disk chunk ${index + 1}/${rootfs.length}`;
            tracker.innerText = `Downloading x86 rootfs: ${label}`;
            const chunk = await fetchAsset(part, label);
            if (chunk.size === 0) {
                throw new Error(`${label} downloaded as an empty file`);
            }
            files.push(chunk);
            tracker.innerText = `Downloaded x86 rootfs. Chunk ${files.length}/${rootfs.length} done`;
        }
        tracker.innerText = "Installing x86 rootfs";
        //@ts-ignore
        await anura.x86hdd.loadfile(new Blob(files));
    }
    await anura.settings.set("x86-image-installed", true);
    console.debug("done installing x86");
}
async function preloadFiles(tracker = document.getElementById("tracker")) {
    try {
        const appBase = new URL("./", document.baseURI);
        const listResponse = await fetch(new URL("cache-load.json", appBase));
        if (!listResponse.ok) {
            throw new Error("Unable to load cache-load.json: HTTP " + listResponse.status);
        }
        const list = await listResponse.json();
        const items = Object.values(list);
        const chunkSize = 10;
        let batch = [];
        for (let i = 0; i < items.length; i++) {
            const assetURL = new URL(String(items[i]), appBase);
            batch.push(fetch(assetURL)
                .then((response) => {
                if (!response.ok) {
                    console.debug("[Anura OOBE] Optional preload asset unavailable:", assetURL.href, response.status);
                }
            })
                .catch((error) => {
                console.warn("[Anura OOBE] Could not preload asset:", assetURL.href, error);
            }));
            if (tracker)
                tracker.innerText = `Downloading Anura system files: ${i + 1}/${items.length}`;
            if (batch.length >= chunkSize) {
                await Promise.all(batch);
                batch = [];
            }
        }
        await Promise.all(batch);
        console.info("[Anura OOBE] Asset preload finished", { total: items.length });
    }
    catch (e) {
        console.warn("Error during OOBE preload", e);
    }
}