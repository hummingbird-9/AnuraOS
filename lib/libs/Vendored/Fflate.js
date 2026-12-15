"use strict";
class Fflate extends Lib {
    icon = "/AnuraOS/assets/icons/generic.svg";
    package = "npm:fflate";
    name = "fflate";
    versions = {};
    latestVersion = "0.0.0";
    async getImport(version) {
        if (this.latestVersion === "0.0.0") {
            const appBase = new URL("./", navigator.serviceWorker.controller?.scriptURL ?? document.baseURI);
            const versionURL = new URL("libs/fflate/version", appBase);
            const moduleURL = new URL("libs/fflate/browser.js", appBase);
            const response = await fetch(versionURL);
            if (!response.ok) throw new Error(`Unable to load fflate version metadata (HTTP ${response.status})`);
            this.latestVersion = await response.json();
            this.versions[this.latestVersion] = await import(moduleURL.href);
        }
        if (!version) version = this.latestVersion;
        if (!this.versions[version]) throw new Error("Version not found");
        return this.versions[version];
    }
}
//# sourceMappingURL=Fflate.js.map
