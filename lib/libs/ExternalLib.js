"use strict";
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
    constructor(manifest, source) {
        super();
        const sourceURL = new URL(source.endsWith("/") ? source : `${source}/`, document.baseURI);
        this.manifest = manifest;
        this.name = manifest.name;
        this.icon = new URL(manifest.icon.replace(/^\\/+/, ""), sourceURL).href;
        this.source = sourceURL.href;
        this.package = manifest.package;
        this.latestVersion = manifest.currentVersion;
        Object.keys(manifest.versions).forEach((version) => {
            this.versions[version] = new URL(manifest.versions[version], sourceURL).href;
        });
        if (manifest.installHook) {
            const installHookURL = new URL(manifest.installHook, sourceURL).href;
            void import(installHookURL)
                .then((module) => {
                module.default(anura, this);
            })
                .catch((error) => {
                console.error(`Failed to load install hook for ${this.name}:`, error);
            });
        }
    }
    async getImport(version) {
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