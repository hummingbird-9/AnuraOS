class Networking {
	bus: WispBus;
	libcurl: any;
	libcurlReady!: Promise<void>;
	libcurl_src = "/AnuraOS/libs/libcurl/libcurl.mjs";
	libcurl_wasm = "/AnuraOS/libs/libcurl/libcurl.wasm";
	external = {
		fetch: window.fetch, // Default until another thing is registered ig
	};
	WebSocket: typeof WebSocket;
	Socket: any;
	TLSSocket: any;

	constructor(wisp_server: string) {
		const upstream = new WebSocket(wisp_server);
		console.info("[Anura Networking] Connecting to Wisp upstream", {
			url: wisp_server,
			origin: location.origin,
		});
		upstream.addEventListener("open", () => {
			console.info("[Anura Networking] Wisp upstream connected", {
				url: wisp_server,
				readyState: upstream.readyState,
			});
		});
		upstream.addEventListener("error", (event) => {
			console.error("[Anura Networking] Wisp WebSocket connection error", {
				url: wisp_server,
				origin: location.origin,
				readyState: upstream.readyState,
			}, event);
		});
		upstream.addEventListener("close", (event) => {
			console.error("[Anura Networking] Wisp upstream closed", {
				url: wisp_server,
				origin: location.origin,
				code: event.code,
				reason: event.reason || "(empty)",
				wasClean: event.wasClean,
				readyState: upstream.readyState,
			});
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
		void this.libcurlReady.catch(() => {});
	}
	loopback = {
		addressMap: new Map(),
		call: async (port: number, request: Request) => {
			return await this.loopback.addressMap.get(port)(request);
		},
		set: async (port: number, handler: () => Response) => {
			this.loopback.addressMap.set(port, handler);
		},
		deregister: async (port: number) => {
			this.loopback.addressMap.delete(port);
		},
	};
	fetch = async (input: RequestInfo | URL, init: RequestInit) => {
		const url = new URL(
			input instanceof Request ? input.url : input.toString(),
		);
		if (url.hostname === "localhost") {
			// we will assume if theres no port, its 80, god forbid it being 443
			const port = Number(url.port) || 80;
			let request: Request;
			if (typeof input === "string" || input instanceof URL) {
				request = new Request(input, init);
			} else if (input instanceof Request) {
				request = input;
			}

			if (this.loopback.addressMap.has(port)) {
				return this.loopback.call(port, request!);
			}
		}
		await this.libcurlReady;
		return this.external.fetch(input, init);
	};
}
