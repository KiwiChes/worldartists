var api = api || {};

api.lastfm = {};
api.lastfm.url = "https://ws.audioscrobbler.com/2.0/";

(function (api) {
    const storageKey = "worldartists.lastfm.key";
    let key;
    let prompted = false;
    let keyRejected = false;
    let queue = [];
    let active = 0;
    let nextStart = 0;
    let timer = null;
    const spacing = 350; // Conservative request spacing for a single key.
    const maxActive = 4;

    function getKey() {
        if (prompted) return key;
        prompted = true;
        try { key = window.sessionStorage.getItem(storageKey); } catch (e) {}
        if (!key) {
            key = (window.prompt("Enter your personal Last.fm API key (not the shared secret). It will be remembered for this browser tab.") || "").trim();
            if (key) {
                try { window.sessionStorage.setItem(storageKey, key); } catch (e) {}
            }
        }
        if (!key) window.alert("An API key is required. Reload the page to enter your key.");
        return key;
    }

    function rejectKey() {
        if (keyRejected) return;
        keyRejected = true;
        try { window.sessionStorage.removeItem(storageKey); } catch (e) {}
        window.alert("Last.fm rejected your API key. Verify your key and API access, then reload to try again.");
    }

    function pump() {
        if (timer !== null || active >= maxActive || !queue.length) return;
        const wait = Math.max(0, nextStart - Date.now());
        timer = setTimeout(function () {
            timer = null;
            const job = queue.shift();
            if (job && !job.cancelled) {
                active++;
                nextStart = Date.now() + spacing;
                job.run(function () { active--; pump(); });
            }
            pump();
        }, wait);
    }

    api.lastfm.send = function (method, options, callback, retries) {
        const apiKey = getKey();
        const maxRetries = retries === undefined ? 3 : Math.min(3, Math.max(0, retries));
        let cancelled = false;
        let finished = false;
        let xhr = null;
        let retryTimer = null;
        let cancelActive = null;
        let job = null;

        function finish(error, data) {
            if (cancelled || finished) return;
            finished = true;
            callback(error, data);
        }

        function enqueue(attempt) {
            if (cancelled || finished) return;
            job = { cancelled: false, run: function (release) {
                if (cancelled || !apiKey || keyRejected) {
                    release();
                    const error = { error: 10, message: "A valid Last.fm API key is required." };
                    finish(error, error);
                    return;
                }
                const params = [["method", method], ["api_key", apiKey], ["format", "json"]].concat(options);
                const url = api.lastfm.url + "?" + params.map(function (pair) {
                    return encodeURIComponent(pair[0]) + "=" + encodeURIComponent(String(pair[1]));
                }).join("&");
                let settled = false;
                let timeout;
                function settle(error, data, status) {
                    if (settled) return;
                    settled = true;
                    clearTimeout(timeout);
                    xhr = null;
                    cancelActive = null;
                    if (error && (Number(error.error) === 10 || Number(error.error) === 26 || Number(error.error) === 4 || status === 401 || status === 403)) rejectKey();
                    const rateLimited = error && (Number(error.error) === 29 || status === 429);
                    const delay = rateLimited ? 10000 * (attempt + 1) : 2000 * (attempt + 1);
                    if (rateLimited) nextStart = Math.max(nextStart, Date.now() + delay);
                    release();
                    if (cancelled) return;
                    if (!error) { finish(null, data); return; }
                    const transient = rateLimited || status === 0 || status >= 500 || [8, 11, 16].includes(Number(error.error));
                    if (!keyRejected && transient && attempt < maxRetries) {
                        retryTimer = setTimeout(function () { enqueue(attempt + 1); }, delay);
                    } else {
                        console.warn("Last.fm request failed:", method, error.error, error.message);
                        finish(error, data || error);
                    }
                }
                cancelActive = function () {
                    const request = xhr;
                    settle({ error: "aborted", message: "Request cancelled." }, null, 0);
                    if (request) request.abort();
                };
                timeout = setTimeout(function () {
                    const request = xhr;
                    settle({ error: "timeout", message: "Last.fm took too long to respond." }, null, 0);
                    if (request) request.abort();
                }, 20000);
                xhr = d3.json(url, function (error, data) {
                    if (settled) return;
                    const status = error ? Number(error.status || 0) : 200;
                    if (error) {
                        let body;
                        try { body = JSON.parse(error.responseText || error.response); } catch (e) {}
                        const failure = body && body.error ? body : { error: status || "network", message: "Last.fm HTTP/network error." };
                        settle(failure, failure, status);
                    } else if (data && data.error) {
                        settle(data, data, status);
                    } else if (data == null) {
                        settle({ error: "empty", message: "Empty Last.fm response." }, null, 0);
                    } else {
                        settle(null, data, status);
                    }
                });
            }};
            queue.push(job);
            pump();
        }
        enqueue(0);
        return { abort: function () {
            cancelled = true;
            if (job) job.cancelled = true;
            clearTimeout(retryTimer);
            if (cancelActive) cancelActive();
        }};
    };
})(api);
