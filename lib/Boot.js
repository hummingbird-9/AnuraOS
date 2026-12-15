"use strict";
const channel = new BroadcastChannel("tab");
// send message to all tabs, after a new tab
channel.postMessage("newtab");
let activetab = true;
let splashToRemove = null;
channel.addEventListener("message", (msg) => {
    if (msg.data === "newtab" && activetab) {
        // if there's a previously registered tab that can read the message, tell the other tab to kill itself
        channel.postMessage("blackmanthunderstorm");
    }
    if (msg.data === "blackmanthunderstorm") {
        activetab = false;
        //@ts-ignore
        for (const elm of [...document.children]) {
            elm.remove();
        }
        document.open();
        document.write(`
            <html>
            <head>
            <style>
            body {
                font-family: "Roboto", RobotoDraft, "Droid Sans", Arial, Helvetica, -apple-system, BlinkMacSystemFont, system-ui, sans-serif;
                text-align: center;
                background: black;
                color: white;
                overflow: none;
                margin: 0;
            }
            #wrapper {
              display: flex;
              flex-direction: column;
              align-items: center;
              justify-content: center;
              height: 100vh;
            }
            </style>
            </head>
            <body>
            <div id="wrapper">
            <h1>AnuraOS is already running in another tab</h1>
            <p>Please close the other tab and reload.</p>
            </div>
            </body>
            </html>
            `);
        document.close();
    }
});
const clickoffCheckerState = $state({
    active: false,
});
const clickoffChecker = (h("div", { class: [
        use(clickoffCheckerState.active, (active) => active
            ? css `
							position: absolute;
							width: 100%;
							height: 100%;
							display: block;
							z-index: 9998;
						`
            : css `
							display: none;
						`),
    ] }));
const updateClickoffChecker = (show) => {
    clickoffCheckerState.active = show;
};
let taskbar;
let launcher;
let oobeview;
let quickSettings;
let calendar;
const alttab = new AltTabView();
let anura;
let currentBootStage = "script loaded";
const setBootStage = (stage) => {
    currentBootStage = stage;
    console.info("[Anura Boot]", stage);
};
window.addEventListener("unhandledrejection", (event) => {
    console.error("[Anura Boot] Unhandled promise rejection during " + currentBootStage, event.reason);
});
// global
window.addEventListener("load", async () => {
    setBootStage("window loaded; importing Comlink");
    window.setTimeout(() => {
        console.warn("[Anura Boot] Startup is still at stage:", currentBootStage);
    }, 12000);
    const swShared = {
        test: true,
    };
    window.swShared = swShared;
    const comlinksrc = "/AnuraOS/libs/comlink/comlink.min.mjs";
    const comlink = await import(comlinksrc);
    setBootStage("Comlink loaded; preparing filesystem and config");
    let conf, milestone, commit;
    let bootStrapFs = Filer.fs;
    if (await window.idbKeyval.get("bootFromOPFS")) {
        bootStrapFs = (await LocalFS.newRootOPFS());
    }
    try {
        conf = await (await fetch("/AnuraOS/config.json")).json();
        milestone = await (await fetch("/AnuraOS/MILESTONE")).text();
        commit = await (await fetch("/AnuraOS/COMMIT")).text();
        console.debug("writing config??");
        await bootStrapFs.promises.writeFile("/config_cached.json", JSON.stringify(conf));
    }
    catch (e) {
        conf = JSON.parse(new TextDecoder().decode(await bootStrapFs.promises.readFile("/config_cached.json")));
    }
    setBootStage("config loaded; initializing Anura storage and disk");
    anura = await Anura.new(conf);
    setBootStage("Anura instance initialized");
    // Existing installs were disabled only because this static build lacked the image.
    // Re-enable x86 once, after the matching Linux image has been published.
    if (anura.settings.get("oobe-complete") &&
        anura.config.x86?.alpine?.available === true &&
        !anura.settings.get("x86-image-migration-v1")) {
        await anura.settings.set("x86-disabled", false);
        await anura.settings.set("x86-image-migration-v1", true);
    }
    if (bootStrapFs instanceof LocalFS) {
        anura.settings.cache["bootFromOPFS"] = true;
    }
    else {
        anura.settings.cache["bootFromOPFS"] = false;
        LocalFS.newOPFS("/opfs"); // mount opfs on boot
    }
    if (anura.platform.type !== "desktop") {
        splashToRemove = bootsplashMobile;
        document.body.appendChild(bootsplashMobile);
    }
    else {
        if (anura.settings.get("i-am-a-true-gangsta")) {
            splashToRemove = gangstaBootsplash;
            document.body.appendChild(gangstaBootsplash);
        }
        else {
            splashToRemove = bootsplash;
            document.body.appendChild(bootsplash);
        }
    }
    console.log(splashToRemove);
    setBootStage("splash shown; registering service worker");
    swShared.anura = anura;
    swShared.sh = new anura.fs.Shell();
    let comlinkController = null;
    let swRegistration = null;
    async function initComlink(preferredWorker) {
        const controller = preferredWorker ?? navigator.serviceWorker.controller ?? swRegistration?.active ?? null;
        if (!controller || controller === comlinkController)
            return;
        comlinkController = controller;
        const { port1, port2 } = new MessageChannel();
        const msg = {
            anura_target: "anura.comlink.init",
            value: port2,
        };
        comlink.expose(swShared, port1);
        controller.postMessage(msg, [port2]);
        if (swShared.anura)
            controller.postMessage({
                anura_target: "anura.nohost.set",
            });
    }
    navigator.serviceWorker.addEventListener("controllerchange", () => {
        void initComlink();
    });
    const appBase = new URL("./", document.baseURI);
    const appScope = appBase.pathname.endsWith("/") ? appBase.pathname : appBase.pathname + "/";
    swRegistration = await navigator.serviceWorker.register(new URL("anura-sw.js", appBase).href, {
        scope: appScope,
        updateViaCache: "none",
    });
    setBootStage("service worker registration resolved");
    const controlReloadKey = "anura-sw-controlled:" + appScope;
    if (!navigator.serviceWorker.controller) {
        await new Promise((resolve) => {
            const watchedWorker = swRegistration?.installing ?? swRegistration?.waiting ?? swRegistration?.active ?? null;
            let settled = false;
            let timeout;
            const finish = () => {
                if (settled)
                    return;
                settled = true;
                if (timeout !== undefined)
                    window.clearTimeout(timeout);
                navigator.serviceWorker.removeEventListener("controllerchange", checkController);
                watchedWorker?.removeEventListener("statechange", checkWorkerState);
                resolve();
            };
            const checkController = () => {
                if (navigator.serviceWorker.controller)
                    finish();
            };
            const checkWorkerState = () => {
                if (!watchedWorker)
                    return;
                console.info("[Anura Boot] Service worker lifecycle state:", watchedWorker.state);
                if (watchedWorker.state === "activated" && !navigator.serviceWorker.controller) {
                    console.info("[Anura Boot] Worker is active; waiting for it to claim this page");
                }
            };
            timeout = window.setTimeout(finish, 8000);
            navigator.serviceWorker.addEventListener("controllerchange", checkController);
            watchedWorker?.addEventListener("statechange", checkWorkerState);
            checkController();
            checkWorkerState();
        });
    }
    if (navigator.serviceWorker.controller) {
        try {
            sessionStorage.removeItem(controlReloadKey);
        }
        catch { }
        initComlink(navigator.serviceWorker.controller);
    }
    else if (swRegistration?.active?.state === "activated") {
        console.warn("[Anura Boot] Active service worker has not claimed this page; initializing Comlink through the active worker");
        initComlink(swRegistration.active);
        let reloadRequired = false;
        try {
            reloadRequired = sessionStorage.getItem(controlReloadKey) !== "1";
            if (reloadRequired)
                sessionStorage.setItem(controlReloadKey, "1");
        }
        catch { }
        if (reloadRequired) {
            console.warn("[Anura Boot] Reloading once so the active service worker can control this page");
            window.location.reload();
            return;
        }
        console.error("[Anura Boot] Page is still not controlled after the one-time service worker reload", {
            scope: swRegistration.scope,
            active: swRegistration.active.state,
        });
    }
    else {
        console.error("[Anura Boot] Service worker did not become active; continuing boot without worker control", {
            scope: swRegistration?.scope,
            installing: swRegistration?.installing?.state ?? null,
            waiting: swRegistration?.waiting?.state ?? null,
            active: swRegistration?.active?.state ?? null,
        });
    }
        setBootStage("service worker ready; initializing Anura processes");
    navigator.serviceWorker.addEventListener("message", (event) => {
        if (event.data.anura_target === "anura.sw.reinit")
            initComlink(); // this could accidentally be run twice but realistically there aren't any consequences for doing so
    });
    // Create "Process" that controls the service worker
    const swProcess = new SWProcess();
    // We do not want the service worker process to be garbage collected
    // so we will store it in the Window object as well.
    anura.sw = swProcess;
    anura.processes.register(swProcess);
    setBootStage("checking deployment milestone and cached state");
    if (milestone) {
        const isValidUUID = (uuid) => /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-5][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$/.test(uuid);
        if (isValidUUID(milestone.split("\n")[0])) {
            const stored = anura.settings.get("milestone");
            if (!stored) {
                await anura.settings.set("milestone", milestone);
            }
            else if (stored !== milestone) {
                await anura.settings.set("milestone", milestone);
                if (anura.settings.get("use-sw-cache")) {
                    const existingTracker = document.getElementById("systemstatus");
                    const tracker = existingTracker ?? document.createElement("div");
                    if (!existingTracker) {
                        tracker.id = "systemstatus";
                        tracker.style.cssText = "position:fixed;left:50%;bottom:42px;transform:translateX(-50%);z-index:2147483000;max-width:min(90vw,560px);padding:12px 16px;border:1px solid rgba(255,255,255,.18);border-radius:10px;background:#202124;color:#fff;box-shadow:0 8px 28px #0006;font:14px/1.4 Arial,sans-serif;";
                        document.body.appendChild(tracker);
                    }
                    const trackerBreak = document.getElementById("systemstatus-br");
                    if (trackerBreak)
                        trackerBreak.style.display = "unset";
                    tracker.style.display = "unset";
                    tracker.innerText = "Anura is updating your system...";
                    try {
                        await new anura.fs.Shell().promises.rm("/anura_files", {
                            recursive: true,
                        });
                    }
                    catch {
                        console.debug("cache already invalidated");
                    }
                    await preloadFiles(tracker);
                    if (!existingTracker)
                        tracker.remove();
                }
                console.debug("invalidated cache");
                window.location.reload();
            }
        }
        else {
            // Domain is either expired or some non conformant milestone is being delivered (bad extension?)
            // Either way, ignore and dont try and perform an update
            console.log("Anura update poisoning detected...");
        }
    }
    const isGitRev = (hash) => /^[0-9a-f]{7,40}$/i.test(hash);
    if (commit) {
        if (isGitRev(commit.split("\n")[0])) {
            await anura.settings.set("commit", commit);
        }
        else {
            console.warn("invalid commit hash from server, ignoring...");
        }
    }
    setBootStage("initializing Anurad and filesystem directories");
    // Register requirements for anurad
    anura.registerLib(new AnuradHelpersLib());
    // Register anurad, claiming PID 1
    const anurad = new Anurad(1);
    anura.anurad = anurad;
    anura.processes.register(anurad);
    AnuradHelpers.setReady("anura.anurad");
    Object.entries(anura)
        .filter(([_, v]) => v !== undefined)
        .map(([k]) => "anura." + k)
        .forEach(AnuradHelpers.setReady);
    /**
     * These directories are used to load user apps and libs from
     * the filesystem, along with folder shortcuts and other things.
     */
    let directories = anura.settings.get("directories");
    const defaultDirectories = {
        apps: "/usr/apps",
        libs: "/usr/lib",
        init: "/usr/init",
        bin: "/usr/bin",
        opt: "/opt",
    };
    const sh = new anura.fs.Shell();
    /**
     * This is a migration for the new directory structure
     * introduced in AnuraOS 2.0.0. This is to ensure that
     * users who have been using AnuraOS for a while can
     * have a consistent experience with new installations.
     */
    const map = {
        apps: ["/userApps", "/usr/apps"],
        libs: ["/userLibs", "/usr/lib"],
        init: ["/userInit", "/usr/init"],
    };
    if (directories) {
        const needsMigration = Object.entries(map).filter(([key, [old, _new]]) => directories[key] === old);
        if (needsMigration.length > 0) {
            anura.notifications.add({
                title: "Anura Update",
                description: "AnuraOS has been updated to a new version. Users are recommended to change the installation directory of their apps and libraries to /usr/ to ensure consistency with new installations.",
                timeout: "never",
                buttons: [
                    {
                        text: "Migrate Now",
                        callback: async () => {
                            const migrate = async (oldPath, newPath) => {
                                const parent = newPath.split("/").slice(0, -1);
                                await sh.promises.mkdirp(parent.join("/"));
                                await anura.fs.promises.rename(oldPath, newPath);
                            };
                            await Promise.all(needsMigration.map(async ([key, [old, newPath]]) => {
                                directories[key] = newPath;
                                await migrate(old, newPath);
                            }));
                            await anura.settings.set("directories", directories);
                        },
                    },
                ],
            });
        }
    }
    else {
        await anura.settings.set("directories", (directories = defaultDirectories));
    }
    /**
     * These directories are required for Anura to function
     * properly, and are automatically created if they
     * don't exist.
     *
     * This is a setting so that it can be changed by applications
     * that heavily modify the system. This will also be respected by
     * the file manager and other system utilities to prevent the user
     * from removing the shortcuts.
     */
    let requiredDirectories = anura.settings.get("requiredDirectories");
    if (!requiredDirectories || !requiredDirectories.includes("bin")) {
        await anura.settings.set("requiredDirectories", (requiredDirectories = ["apps", "libs", "init", "bin", "opt"]));
    }
    requiredDirectories.forEach(async (k) => {
        if (!directories[k]) {
            directories[k] = defaultDirectories[k];
            await anura.settings.set("directories", directories);
        }
        try {
            await sh.promises.mkdirp(directories[k]);
        }
        catch (e) {
            if (e.code !== "EEXIST") {
                console.error(e, " for ", directories[k]);
            }
        }
    });
    if ((await fetch("/AnuraOS/fs/")).status !== 404) {
        try {
            const files = await anura.fs.promises.readdir(directories["init"]);
            if (files) {
                for (const file of files) {
                    // Init scripts have 2 modes:
                    // 1. Normal init scripts, ran after all apps and libs are loaded
                    // 2. anurad init scripts, ran before all apps and libs are loaded. These will end with .init.ajs and will be loaded here.
                    if (!file.endsWith(".init.ajs"))
                        continue;
                    const data = await anura.fs.promises.readFile(directories["init"] + "/" + file);
                    anurad.addInitScript(new TextDecoder("utf-8").decode(data));
                }
            }
        }
        catch (e) {
            anura.logger.error(e);
        }
    }
    anura.registerLib(new AnuraGlobalsLib());
    // Register built-in Node Polyfills
    anura.registerLib(new NodeFS());
    anura.registerLib(new NodePrelude());
    // Register vendored NPM packages
    anura.registerLib(new Comlink());
    anura.registerLib(new Mime());
    anura.registerLib(new Fflate());
    // console.log("comlink proxy", swProxy);
    // console.log(await swProxy.test);
    // console.log(await swProxy.testfn());
    setBootStage("filesystem ready; constructing desktop UI");
    launcher = new Launcher(clickoffChecker, updateClickoffChecker);
    quickSettings = new QuickSettings(clickoffChecker, updateClickoffChecker);
    calendar = new Calendar(clickoffChecker, updateClickoffChecker);
    taskbar = new Taskbar();
    oobeview = new OobeView();
    document.body.classList.add("platform-" + anura.platform.type);
    if (anura.settings.get("blur-disable")) {
        document.body.classList.add("blur-disable");
    }
    Object.assign(window, {
        $store,
        anura,
    });
    anura.ui.init();
    if (!anura.settings.get("oobe-complete")) {
        // This is a new install, so an old version containing the old extension
        // handler system can't be installed. We can skip the migration.
        anura.settings.set("handler-migration-complete", true);
    }
    if (!anura.settings.get("handler-migration-complete")) {
        // Convert legacy file handlers
        // This is a one-time migration
        const extHandlers = anura.settings.get("FileExts") || {};
        console.debug("migrating file handlers");
        console.debug(extHandlers);
        for (const ext in extHandlers) {
            const handler = extHandlers[ext];
            if (handler.handler_type === "module")
                continue;
            if (handler.handler_type === "cjs")
                continue;
            if (typeof handler === "string") {
                if (handler === "/apps/libfileview.app/fileHandler.js") {
                    extHandlers[ext] = {
                        handler_type: "module",
                        id: "anura.fileviewer",
                    };
                    continue;
                }
                extHandlers[ext] = {
                    handler_type: "cjs",
                    path: handler,
                };
            }
        }
        anura.settings.set("FileExts", extHandlers);
        anura.settings.set("handler-migration-complete", true);
    }
    setBootStage("desktop UI initialized; scheduling splash removal");
    setTimeout(() => {
        setBootStage("boot completed; dispatching OOBE");
        setTimeout(() => {
            if (splashToRemove) {
                splashToRemove.classList.add("hide");
            }
        }, 350); // give the taskbar time to init
        setTimeout(() => {
            bootsplash.remove();
            bootsplashMobile.remove();
            gangstaBootsplash.remove();
        }, 550);
        anura.logger.debug("boot completed");
        document.dispatchEvent(new Event("anura-boot-completed"));
    }, anura.settings.get("oobe-complete") ? 500 : 1500);
});
document.addEventListener("anura-boot-completed", async () => {
    AnuradHelpers.setStage("anura.boot");
    if (anura.settings.get("oobe-complete")) {
        document.dispatchEvent(new Event("anura-login-completed"));
    }
    else {
        document.body.appendChild(oobeview.element);
    }
});
document.addEventListener("anura-login-completed", async () => {
    AnuradHelpers.setStage("anura.login");
    const directories = anura.settings.get("directories");
    anura.ui.theme = Theme.new(anura.settings.get("theme"));
    anura.ui.theme.apply();
    AnuradHelpers.setReady("anura.ui.theme");
    const generic = new GenericApp();
    anura.registerApp(generic);
    const browser = new BrowserApp();
    anura.registerApp(browser);
    const settings = new SettingsApp();
    anura.registerApp(settings);
    const taskmgr = new TaskManager();
    anura.registerApp(taskmgr);
    const about = new AboutApp();
    anura.registerApp(about);
    const wallpaper = new WallpaperAndStyle();
    anura.registerApp(wallpaper);
    // const themeEditor = new ThemeEditor();
    // anura.registerApp(themeEditor);
    const explore = new ExploreApp();
    anura.registerApp(explore);
    const regedit = new RegEdit();
    anura.registerApp(regedit);
    const dialog = new Dialog();
    const dialogApp = await anura.registerApp(dialog);
    anura.dialog = dialogApp;
    AnuradHelpers.setReady("anura.dialog");
    wallpaper.setWallpaper(anura.settings.get("wallpaper") ||
        "/AnuraOS/assets/wallpaper/bundled_wallpapers/Nocturne.jpg");
    for (const bin of anura.config.bin) {
        const path = bin.split("/").slice(-1)[0];
        try {
            await anura.fs.promises.stat(directories.bin + "/" + path);
        }
        catch (e) {
            await anura.fs.promises.writeFile(directories.bin + "/" + path, await fetch(bin).then((r) => r.text()));
        }
    }
    for (const lib of anura.config.libs) {
        await anura.registerExternalLib(lib);
    }
    for (const app of anura.config.apps) {
        await anura.registerExternalApp(app);
    }
    // Initialize static UI components that utilize anura.ui after loading apps, scripts, libs, so that external apps and libraries can apply overrides.
    await quickSettings.init();
    await calendar.init();
    await launcher.init();
    await taskbar.init();
    if (anura.platform.type === "mobile") {
        // Adjust styles for Taskbar right
        const tright = taskbar.element.querySelector("#taskbar-right");
        tright.style.backgroundColor = "black";
        tright.style.top = "0";
        tright.style.right = "0";
        tright.style.height = "25px";
        tright.style.transform = "translateY(0%)";
        tright.style.width = "100%";
        tright.style.zIndex = "1000000";
        // Adjust styles taskinfo-container (has date and battery)
        const tinfocont = tright.querySelector("#taskinfo-container");
        tinfocont.style.background = "black";
        tinfocont.style.right = "0";
        tinfocont.style.position = "absolute";
        // Adjust styles for date container
        const tdatecon = tright.querySelector("#date-container");
        tdatecon.style.background = "black";
        document.body.appendChild(tright);
        // Adjust launcher CSS
        launcher.element.style.left = "0";
        launcher.element.style.top = "25px";
        launcher.element.style.borderRadius = "0";
        const aview = launcher.element.querySelector(".appsView");
        aview.style.gridTemplateColumns = "1fr 1fr 1fr 1fr";
        launcher.state.active = true;
    }
    document.body.appendChild(launcher.element);
    document.body.appendChild(launcher.clickoffChecker);
    document.body.appendChild(quickSettings.quickSettingsElement);
    document.body.appendChild(calendar.element);
    document.body.appendChild(quickSettings.notificationCenterElement);
    document.body.appendChild(taskbar.element);
    document.body.appendChild(alttab.element);
    anura.systray = new Systray();
    AnuradHelpers.setReady("anura.systray");
    anura.ui.theme.apply();
    window.taskbar = taskbar;
    // Initializes apps and libs from userApps/ and userLibs/ and runs any user specified init scripts
    await bootUserCustomizations();
    if (!anura.settings.get("x86-disabled")) {
        const selectedX86 = anura.settings.get("x86-image") || "alpine";
        const selectedX86Config = anura.config.x86?.[selectedX86];
        const x86FilesReady = async () => {
            try {
                const [kernel, initrd] = await Promise.all([
                    anura.fs.promises.readFile("/boot/bzimage"),
                    anura.fs.promises.readFile("/boot/initrd.img"),
                ]);
                return (kernel.byteLength > 0 &&
                    initrd.byteLength > 0 &&
                    Number(anura.x86hdd.size) > 0);
            }
            catch {
                return false;
            }
        };
        // Repair missing boot files even if an older settings flag says the
        // image was installed. Keep an existing virtual disk and only fetch
        // the small kernel/initrd again when those files are what went missing.
        if (anura.settings.get("oobe-complete") &&
            selectedX86Config?.available === true &&
            (!anura.settings.get("x86-image-installed") || !(await x86FilesReady()))) {
            const existingTracker = document.getElementById("systemstatus");
            const tracker = existingTracker ?? document.createElement("div");
            const createdTracker = existingTracker === null;
            if (createdTracker) {
                tracker.id = "anura-x86-install-progress";
                tracker.setAttribute("role", "status");
                tracker.setAttribute("aria-live", "polite");
                tracker.style.cssText = "position:fixed;left:50%;bottom:42px;transform:translateX(-50%);z-index:2147483000;max-width:min(90vw,560px);padding:12px 16px;border:1px solid rgba(255,255,255,.18);border-radius:10px;background:#202124;color:#fff;box-shadow:0 8px 28px #0006;font:14px/1.4 Arial,sans-serif;";
                document.body.appendChild(tracker);
            }
            const previousDisplay = tracker.style.display;
            tracker.style.display = "block";
            tracker.innerText = "Checking Linux Emulation installation...";
            try {
                await installx86(tracker);
            }
            catch (error) {
                console.error("Unable to install or repair Linux Emulation:", error);
                anura.notifications.add({
                    title: "Linux Emulation setup failed",
                    description: error instanceof Error ? error.message : String(error),
                    timeout: "never",
                });
            }
            finally {
                if (createdTracker)
                    tracker.remove();
                else {
                    tracker.style.display = previousDisplay;
                    tracker.innerText = "";
                }
            }
        }
        // V86 must not start during first-run OOBE or with incomplete files.
        if (anura.settings.get("x86-image-installed") &&
            (await x86FilesReady())) {
            await bootx86();
        }
        else if (anura.settings.get("x86-image-installed")) {
            console.error("[Anura x86] Skipping VM startup because the disk, kernel, or initrd is still missing.");
        }
    }
    if (anura.settings.get("kiosk-mode")) {
        taskbar.element.remove();
        // There is a race condition here, but it doesn't matter
        // because this feature is a joke
        await sleep(1000);
        anura.settings.get("kiosk-apps").forEach((app) => {
            anura.apps[app].open();
        });
    }
    const desktopCtx = new ContextMenu(true); // we are init'ing before anura so this is needed
    desktopCtx.addItem("Set wallpaper & style", () => {
        // this however will execute after anura is init'ed
        anura.apps["anura.wallpaper"].open();
    }, "brush");
    document.addEventListener("contextmenu", function (e) {
        if (e.shiftKey)
            return;
        e.preventDefault();
        if (e.target === document.body) {
            desktopCtx.show(e.clientX, e.clientY);
        }
    });
    document.addEventListener("keydown", (e) => {
        if (e.shiftKey && e.key.toLowerCase() === "tab") {
            e.preventDefault();
            alttab.onComboPress();
        }
        if (!navigator.platform.toUpperCase().includes("MAC") &&
            e.key.toLowerCase() === "meta" &&
            anura.settings.get("launcher-keybind")) {
            quickSettings.close();
            calendar.close();
            launcher.toggleVisible();
            return;
        }
    });
    document.addEventListener("keyup", (e) => {
        // console.log("keyup", e);
        if (e.key.toLowerCase() === "shift") {
            alttab.onModRelease();
            return;
        }
    });
    anura.initComplete = true;
    AnuradHelpers.setReady("anura.initComplete");
    taskbar.updateTaskbar();
    alttab.update();
    if (!anura.settings.get("explore-shown")) {
        explore.open();
        anura.settings.set("explore-shown", true);
    }
});
async function bootx86() {
    let kernelBuffer;
    let initrdBuffer;
    try {
        const [kernelFile, initrdFile] = await Promise.all([
            anura.fs.promises.readFile("/boot/bzimage"),
            anura.fs.promises.readFile("/boot/initrd.img"),
        ]);
        if (!kernelFile.byteLength || !initrdFile.byteLength) {
            throw new Error("The installed Linux kernel or initrd is empty.");
        }
        // V86 expects exact ArrayBuffers. Copy the Filer Uint8Arrays so their
        // backing buffers contain only the image bytes, not a pooled Buffer slice.
        kernelBuffer = Uint8Array.from(kernelFile).buffer;
        initrdBuffer = Uint8Array.from(initrdFile).buffer;
        console.info("[Anura x86] Loaded installed Linux boot files", {
            kernelBytes: kernelFile.byteLength,
            initrdBytes: initrdFile.byteLength,
        });
    }
    catch (error) {
        console.error("[Anura x86] Unable to read installed Linux boot files:", error);
        anura.notifications.add({
            title: "Linux Emulation could not start",
            description: "The installed kernel or initrd is missing. Reinstall Linux Emulation in Settings.",
            timeout: "never",
        });
        AnuradHelpers.setStage("anura.bootx86");
        return;
    }
    const mgr = new x86MgrApp();
    await anura.registerApp(mgr);
    await anura.registerApp(new XFrogApp());
    await anura.registerApp(new XAppStub("X Calculator", "anura.xcalc", "", "xcalc"));
    await anura.registerApp(new XAppStub("XTerm", "anura.xterm", "", "xterm"));
    anura.x86 = new V86Backend(anura.x86hdd, kernelBuffer, initrdBuffer);
    AnuradHelpers.setReady("anura.x86");
    anura.settings
        .get("user-xapps")
        .forEach((stub) => {
        console.debug("registering user xapp", stub);
        anura.registerApp(new XAppStub(stub.name, stub.id, "", stub.cmd));
    });
    AnuradHelpers.setStage("anura.bootx86");
}
async function bootUserCustomizations() {
    const directories = anura.settings.get("directories");
    console.debug("directories", directories);
    if ((await fetch("/AnuraOS/fs/")).status === 404) {
        // Safe mode
        // Register recovery helper app
        const recovery = new RecoveryApp();
        anura.registerApp(recovery);
        anura.notifications.add({
            title: "Anura Error",
            description: "Anura has detected a system fault and booted in safe mode. Click this notification to enter the recovery app.",
            timeout: "never",
            callback: () => anura.apps["anura.recovery"].open(),
        });
        const safeMode = document.createElement("span");
        safeMode.style.position = "absolute";
        safeMode.style.bottom = "calc(48px + 1.5rem)";
        safeMode.style.color = "#ff5533";
        safeMode.style.fontWeight = "bold";
        safeMode.style.fontSize = "1.25rem";
        safeMode.style.right = "1.5rem";
        safeMode.style.textAlign = "left";
        safeMode.textContent = "Safe Mode";
        document.body.appendChild(safeMode);
    }
    else {
        // Not in safe mode
        // Load all user provided init scripts
        try {
            const files = await anura.fs.promises.readdir(directories["init"]);
            // Fixes a weird edgecase that I was facing where no user apps are installed, nothing breaks it just throws an error which I would like to mitigate.
            if (files) {
                for (const file of files) {
                    // Init scripts have 2 modes:
                    // 1. Normal init scripts, ran after all apps and libs are loaded
                    // 2. anurad init scripts, ran before all apps and libs are loaded. These will end with .init.ajs and will not be loaded here.
                    if (file.endsWith(".init.ajs"))
                        continue;
                    try {
                        const data = await anura.fs.promises.readFile(directories["init"] + "/" + file);
                        const script = `try {
                            ${new TextDecoder("utf-8").decode(data)}
                        } catch (e) {
                            console.error(e);
                        }`;
                        const process = anura.processes.create(script);
                        process.title = file;
                    }
                    catch (e) {
                        anura.logger.error("Anura failed to load a script " + e);
                    }
                }
            }
        }
        catch (e) {
            anura.logger.error(e);
        }
    }
    // Load all persistent sideloaded libs
    try {
        const files = await anura.fs.promises.readdir(directories["libs"]);
        if (files === undefined)
            return;
        for (const file of files) {
            try {
                await anura.registerExternalLib(`/AnuraOS/fs/${directories["libs"]}/${file}/`);
            }
            catch (e) {
                anura.logger.error("Anura failed to load a lib", e);
            }
        }
    }
    catch (e) {
        anura.logger.error(e);
    }
    // Load all persistent sideloaded apps
    try {
        const files = await anura.fs.promises.readdir(directories["apps"]);
        if (files) {
            for (const file of files) {
                const { type } = await anura.fs.promises.stat(`${directories["apps"]}/${file}`);
                if (type === "DIRECTORY") {
                    try {
                        await anura.registerExternalApp(`/AnuraOS/fs/${directories["apps"]}/${file}/`);
                    }
                    catch (e) {
                        anura.logger.error("Anura failed to load an app", e);
                    }
                }
                else {
                    // This is a shortcut file
                    const shortcut = JSON.parse((await anura.fs.promises.readFile(`${directories["apps"]}/${file}`)).toString());
                    anura.registerApp(new ShortcutApp(file, shortcut));
                }
            }
        }
    }
    catch (e) {
        anura.logger.error(e);
    }
    AnuradHelpers.setStage("anura.bootUserCustomizations");
}
//# sourceMappingURL=Boot.js.map