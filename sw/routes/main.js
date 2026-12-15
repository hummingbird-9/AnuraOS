/* global workbox, bootStrapFSReady, idbKeyval, cacheenabled, opfs, filerfs, opfssh, filersh, serveFile, corsheaders */

workbox.routing.registerRoute(
	// Only intercept requests belonging to this AnuraOS origin. Returning false
	// from a route handler is not a valid FetchEvent response and breaks
	// cross-origin requests such as website images and favicons.
	({ url }) =>
		url.origin === self.location.origin &&
		!/(\/config\.json|\/MILESTONE|\/COMMIT|\/x86images\/)/.test(url.pathname),
	async (event) => {
		const scopePath = new URL(self.registration.scope).pathname;
		let requestPath = event.url.pathname.startsWith(scopePath)
			? `/${event.url.pathname.slice(scopePath.length)}`
			: event.url.pathname;
		await bootStrapFSReady;
		if (cacheenabled === undefined) {
			console.debug("retrieving cache value");
			cacheenabled = await idbKeyval.get("cacheenabled");
		}
		if (
			(!cacheenabled && requestPath === "/" && !navigator.onLine) ||
			(!cacheenabled &&
				requestPath === "/index.html" &&
				!navigator.onLine)
		) {
			return new Response(offlineError(), {
				status: 500,
				headers: { "content-type": "text/html" },
			});
		}
		if (!cacheenabled) {
			const fetchResponse = await fetch(event.request);
			return new Response(await fetchResponse.arrayBuffer(), {
				headers: {
					...Object.fromEntries(fetchResponse.headers.entries()),
					...corsheaders,
				},
			});
		}
		if (requestPath === "/") {
			requestPath = "/index.html";
			event.url.pathname = new URL("index.html", self.registration.scope).pathname;
		}
		if (event.url.password)
			return new Response(
				"<script>window.location.href = window.location.href</script>",
				{ headers: { "content-type": "text/html" } },
			);
		const basepath = "/anura_files";
		let path = decodeURI(requestPath);

		// Force Filer to be used in cache routes, as it does not require waiting for anura to be connected
		const fs = opfs || filerfs;
		const sh = opfssh || filersh;

		const response = await serveFile(`${basepath}${path}`, fs, sh);

		if (response.ok) {
			return response;
		} else {
			try {
				const fetchResponse = await fetch(event.request);
				const buffer = await fetchResponse.arrayBuffer();
				const responseBody = [204, 205, 304].includes(fetchResponse.status)
					? null
					: buffer;
				const corsResponse = new Response(responseBody, {
					status: fetchResponse.status,
					statusText: fetchResponse.statusText,
					headers: {
						...Object.fromEntries(fetchResponse.headers.entries()),
						...corsheaders,
					},
				});

				if (fetchResponse.ok) {
					// Cache in the background without risking an invalid FetchEvent response.
					const cacheWrite = (async () => {
						await sh.promises.mkdirp(
							`${basepath}${path.replace(/[^/]*$/g, "")}`,
						);
						// Use Filer's fs because Buffer inheritance is lost through Anura's wrapper.
						await fs.promises.writeFile(
							`${basepath}${path}`,
							Buffer.from(buffer),
						);
					})().catch((error) => {
						console.warn("Unable to cache fetched response:", error);
					});
					event.event.waitUntil(cacheWrite);
				}
				return corsResponse;
			} catch (e) {
				return new Response(
					JSON.stringify({
						error: e instanceof Error ? e.message : String(e),
						status: 502,
					}),
					{
						status: 502,
						headers: {
							"Content-Type": "application/json",
							...corsheaders,
						},
					},
				);
			}
		}
	},
);

// have to put this here because no cache
function offlineError() {
	return `<!DOCTYPE html>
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
            <h1>AnuraOS is offline without offline support enabled.</h1>
            <p>If you have offline support enabled and you are seeing this, please refresh the page.</p>
            </div>
            </body>
            </html>
            `;
}
