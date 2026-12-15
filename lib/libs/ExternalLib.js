"use strict";
function externalLibDeploymentBase() {
    return new URL("./", navigator.serviceWorker.controller?.scriptURL ?? document.baseURI);
}
function externalLibURL(path, base) {
    const value = String(path);
    if (/^(?:[a-z][a-z0-9+.-]*:)?\/\//i.test(value) || /^(?:data|blob):/i.test(value)) return new URL(value);
    const root = externalLibDeploymentBase();
    if (value.startsWith(root.pathname)) return new URL(value, location.origin);
    if (value.startsWith("/")) return new URL(value.replace(/^\/+/, ""), root);
    return new URL(value, base ?? root);
}
function externalLibDirectory(source) {
    const url = externalLibURL(source);
    url.pathname = url.pathname.replace(/\/+$/, "") + "/";
    url.search = ""; url.hash = "";
    return url;
}
class ExternalLib extends Lib {
    source;
    manifest;
    // Import caching is optional
    cache = {};
    // The installed libs at the time of the last cache
    // If more libs are installed, the cache is invalidated
    // This is to prevent a race condition where a lib is installed
    // before the dependency is installed
    installedLibs = [];
    installPromise = Promise.resolve();
    installError = null;
    constructor(manifest, source) {
        super();
        const sourceURL = externalLibDirectory(source);
        this.manifest = manifest;
        this.name = manifest.name;
        this.icon = externalLibURL(manifest.icon, sourceURL).href;
        this.source = sourceURL.href;
        this.package = manifest.package;
        this.latestVersion = manifest.currentVersion;
        Object.keys(manifest.versions).forEach((version) => {
            this.versions[version] = externalLibURL(manifest.versions[version], sourceURL).href;
        });
        if (manifest.installHook) {
            const installHookURL = externalLibURL(manifest.installHook, sourceURL).href;
            this.installPromise = import(installHookURL)
                .then((module) => module.default(anura, this))
                .catch((error) => {
                this.installError = error;
                console.error(`Failed to load install hook for ${this.name}:`, error);
            });
        }
    }

    async getImport(version) {
        await this.installPromise;
        if (this.installError) throw this.installError;
        if (!version) {
            version = this.latestVersion;
        }
        if (this.manifest.cache &&
            this.cache[version] &&
            this.installedLibs === Object.keys(anura.libs)) {
            return this.cache[version];
        }
        if (this.versions[version]) {
            const mod = await import(this.versions[version]);
            if (this.manifest.cache) {
                this.cache[version] = mod;
                this.installedLibs = Object.keys(anura.libs);
            }
            return mod;
        }
        else {
            throw new Error(`Library ${this.name} does not supply version ${version}`);
        }
    }
}
//# sourceMappingURL=ExternalLib.js.map