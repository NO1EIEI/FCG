export async function secureSite(domain: string, timeout = 4000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  const probe = (method: "HEAD" | "GET") =>
    fetch(`https://${domain}/`, { method, redirect: "follow", signal: controller.signal });
  try {
    const response = await probe("HEAD").catch(error => {
      if (controller.signal.aborted) throw error;
      return probe("GET");
    });
    // Runtimes that hide the final URL still completed a TLS handshake with the https:// homepage.
    return !response.url || response.url.startsWith("https://");
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
    // Also discards a GET body that is never read.
    controller.abort();
  }
}
