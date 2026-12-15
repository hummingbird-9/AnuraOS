/* global workbox, corsheaders */

// Keep virtual process endpoints exact. A broad /display/ regular expression
// also matched the physical file /sw/routes/display.js during OOBE preloading.
const appScope = new URL(self.registration.scope).pathname;
const blobEndpoint = new URL("blob", self.registration.scope).pathname;
const displayEndpoint = new URL("display", self.registration.scope).pathname;

workbox.routing.registerRoute(
	({ url }) =>
		url.origin === self.location.origin &&
		(url.pathname === blobEndpoint || url.pathname === blobEndpoint + "/"),
	async (event) => {
		const blobURL = new URL(event.request.url).searchParams.get("url");
		if (!blobURL || !blobURL.startsWith("blob:")) {
			return new Response("A blob URL is required.", { status: 400 });
		}
		try {
			const fetchResponse = await fetch(blobURL);
			return new Response(await fetchResponse.arrayBuffer(), {
				status: fetchResponse.status,
				statusText: fetchResponse.statusText,
				headers: {
					...Object.fromEntries(fetchResponse.headers.entries()),
					...corsheaders,
				},
			});
		} catch (error) {
			return new Response(error instanceof Error ? error.message : String(error), { status: 502 });
		}
	},
	"GET",
);

workbox.routing.registerRoute(
	({ url }) =>
		url.origin === self.location.origin &&
		(url.pathname === displayEndpoint || url.pathname === displayEndpoint + "/"),
	async (event) => {
		const url = new URL(event.request.url);
		const content = url.searchParams.get("content");
		if (content === null) {
			return new Response("Process content is required.", { status: 400 });
		}
		return new Response(content, {
			headers: {
				"content-type": url.searchParams.get("type") || "text/html",
				...corsheaders,
			},
		});
	},
	"GET",
);
