// TRUST_PROXY: "true", a number of proxy hops, or a subnet list. Unset, empty or "false" means no
// proxy is trusted, and the result is undefined.
export function trustProxySetting(value: string | undefined): boolean | number | string | undefined {
  if (!value || value === 'false') return undefined;
  if (value === 'true') return true;
  return /^\d+$/.test(value) ? Number(value) : value;
}
