const IPV4 = /^(?:\d{1,3}\.){3}\d{1,3}$/;

/** true, wenn die URL direkt auf eine IP-Adresse statt auf einen Hostnamen zeigt. */
export function isBareIpUrl(url: string): boolean {
  let host: string;
  try {
    host = new URL(url).hostname;
  } catch {
    return false;
  }
  if (host.startsWith('[') && host.endsWith(']')) return true;
  return IPV4.test(host);
}
