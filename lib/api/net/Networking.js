"use strict";
class Networking {
    bus;
    libcurl;
    libcurlReady;
    libcurl_src = "/AnuraOS/libs/libcurl/libcurl.mjs";
    libcurl_wasm = "/AnuraOS/libs/libcurl/libcurl.wasm";
    external = {
        fetch: window.fetch, // Default until another thing is registered ig
    };
    WebSocket;
    Socket;
    TLSSocket;
    constructor(wisp_server) {
        const upstream = new WebSocket(wisp_server);
        upstream.addEventListener("error", () => {
            console.error("Wisp WebSocket connection failed:", wisp_server);
        });
        this.bus = new WispBus(upstream);
        // Initialize libcurl before exposing network fetches to the browser.
        // Previously fetch() could silently fall back to native cross-origin
        // fetch while WASM was still loading, making pages appear offline.
        this.libcurlReady = import(this.libcurl_src)
            .then(async (m) => {
            this.libcurl = m.libcurl;
            this.libcurl.transport = this.bus.getFakeWSProxySocket();
            await this.libcurl.load_wasm(this.libcurl_wasm);
            this.libcurl.set_websocket(wisp_server);
            this.external.fetch = this.libcurl.fetch;
            Object.assign(this, {
                WebSocket: this.libcurl.WebSocket,
                Socket: this.libcurl.WispConnection,
                TLSSocket: this.libcurl.TLSSocket,
            });
            console.debug("libcurl.js ready!");
        })
            .catch((error) => {
            console.error("Unable to initialize libcurl networking:", error);
            throw error;
        });
        // Mark the rejection as handled even if no page has attempted a fetch yet.
        void this.libcurlReady.catch(() => { });
    }
    loopback = {
        addressMap: new Map(),
        call: async (port, request) => {
            return await this.loopback.addressMap.get(port)(request);
        },
        set: async (port, handler) => {
            this.loopback.addressMap.set(port, handler);
        },
        deregister: async (port) => {
            this.loopback.addressMap.delete(port);
        },
    };
    fetch = async (input, init) => {
        const url = new URL(input instanceof Request ? input.url : input.toString());
        if (url.hostname === "localhost") {
            // we will assume if theres no port, its 80, god forbid it being 443
            const port = Number(url.port) || 80;
            let request;
            if (typeof input === "string" || input instanceof URL) {
                request = new Request(input, init);
            }
            else if (input instanceof Request) {
                request = input;
            }
            if (this.loopback.addressMap.has(port)) {
                return this.loopback.call(port, request);
            }
        }
        await this.libcurlReady;
        return this.external.fetch(input, init);
    };
}
//# sourceMappingURL=Networking.js.map