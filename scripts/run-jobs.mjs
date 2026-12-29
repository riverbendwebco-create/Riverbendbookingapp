/** Run by the scheduler every 10 minutes. A failure exits with 1, so it shows up in Render. */
const { WEB_HOST, JOBS_SECRET } = process.env;
if (!WEB_HOST || !JOBS_SECRET) throw new Error("WEB_HOST and JOBS_SECRET must be set.");
const base = /^localhost(:\d+)?$/.test(WEB_HOST) ? `http://${WEB_HOST}` : `https://${WEB_HOST}`;
const response = await fetch(`${base}/api/jobs`, { method: "POST", headers: { "x-jobs-secret": JOBS_SECRET }, signal: AbortSignal.timeout(120_000) });
console.log(response.status, await response.text());
if (!response.ok) process.exit(1);
