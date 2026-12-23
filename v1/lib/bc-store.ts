/**
 * Where a store lives, worked out on the server.
 *
 * The routes are told which store to use by its hash ("stores/abc123") and
 * nothing else. The storefront address comes from BigCommerce's own API,
 * asked with the caller's access token, and is checked before anything is
 * sent to it: https only, a public host, and no redirects (see storefrontFetch).
 *
 * SERVER ONLY.
 */

import { createHash } from "crypto"
import { lookup } from "dns/promises"
import { BlockList, isIP } from "net"

export class StoreRequestError extends Error {
	status: number

	constructor(message: string, status: number) {
		super(message)
		this.name = "StoreRequestError"
		this.status = status
		// Keeps instanceof working whatever the compile target is.
		Object.setPrototypeOf(this, StoreRequestError.prototype)
	}
}

const STORE_PATTERN = /^stores\/[a-z0-9]{1,40}$/i

/** "stores/<hash>", exactly. It becomes part of a BigCommerce API path. */
export function parseStore(value: unknown): string {
	const store = Array.isArray(value) ? `${value[0]}` : `${value ?? ""}`
	if (!STORE_PATTERN.test(store)) throw new StoreRequestError("Invalid store.", 400)
	return store.toLowerCase()
}

/** The token from an "Authorization: Bearer ..." header. */
export function bearerToken(value: unknown): string {
	const header = Array.isArray(value) ? `${value[0]}` : `${value ?? ""}`
	const token = header.replace(/^Bearer\s+/i, "").trim()
	if (!token) throw new StoreRequestError("Missing token.", 401)
	return token
}

/** A single header value, required. */
export function requiredHeader(value: unknown, name: string): string {
	const header = (Array.isArray(value) ? `${value[0]}` : `${value ?? ""}`).trim()
	if (!header) throw new StoreRequestError(`Missing ${name}.`, 401)
	return header
}

/** The store's record from the BigCommerce API, read with the caller's own token. */
export async function getStoreInfo(store: string, accessToken: string): Promise<any> {
	const res = await fetch(`https://api.bigcommerce.com/${store}/v2/store`, {
		method: "GET",
		headers: {
			Accept: "application/json",
			"Content-Type": "application/json",
			"X-Auth-Token": accessToken
		},
		cache: "no-store"
	})

	if (res.status === 401 || res.status === 403) throw new StoreRequestError("The token does not open this store.", res.status)
	if (!res.ok) throw new StoreRequestError("Could not get store info.", 502)

	return res.json()
}

const PRIVATE_V4 = new BlockList()
const PRIVATE_V4_RANGES: [string, number][] = [
	["0.0.0.0", 8],
	["10.0.0.0", 8],
	["100.64.0.0", 10],
	["127.0.0.0", 8],
	["169.254.0.0", 16],
	["172.16.0.0", 12],
	["192.0.0.0", 24],
	["192.0.2.0", 24],
	["192.168.0.0", 16],
	["198.18.0.0", 15],
	["198.51.100.0", 24],
	["203.0.113.0", 24],
	["224.0.0.0", 4],
	["240.0.0.0", 4]
]
PRIVATE_V4_RANGES.forEach(([net, prefix]) => PRIVATE_V4.addSubnet(net, prefix, "ipv4"))

/** Public IPv6 is all inside 2000::/3, so allow that and carve out the exceptions. */
const GLOBAL_V6 = new BlockList()
GLOBAL_V6.addSubnet("2000::", 3, "ipv6")

const SPECIAL_V6 = new BlockList()
SPECIAL_V6.addSubnet("2001::", 23, "ipv6")
SPECIAL_V6.addSubnet("2001:db8::", 32, "ipv6")
SPECIAL_V6.addSubnet("2002::", 16, "ipv6")

export function isPublicAddress(address: string): boolean {
	const version = isIP(address)
	if (version === 4) return !PRIVATE_V4.check(address, "ipv4")
	if (version === 6) return GLOBAL_V6.check(address, "ipv6") && !SPECIAL_V6.check(address, "ipv6")
	return false
}

/**
 * The origin of a storefront URL, or an error: https, a host name (never a
 * bare IP), no credentials, and every address it resolves to must be public.
 * Only the origin is kept, so a path, query or fragment cannot change where
 * the request goes.
 *
 * The name is resolved here and again by fetch, so a DNS record that changes
 * in between is not covered.
 */
export async function publicHttpsOrigin(value: unknown): Promise<string> {
	let url: URL
	try {
		url = new URL(`${value ?? ""}`)
	} catch {
		throw new StoreRequestError("The store has no usable storefront URL.", 502)
	}

	const host = url.hostname.replace(/^\[|\]$/g, "")
	if (url.protocol !== "https:" || url.username || url.password || isIP(host) || !host.includes(".")) {
		throw new StoreRequestError("The store has no usable storefront URL.", 502)
	}

	let addresses: string[]
	try {
		addresses = (await lookup(host, { all: true })).map(({ address }) => address)
	} catch {
		throw new StoreRequestError("The storefront could not be found.", 502)
	}
	if (!addresses.length || !addresses.every(isPublicAddress)) {
		throw new StoreRequestError("The store has no usable storefront URL.", 502)
	}

	return url.origin
}

/** Answers are remembered briefly, per store AND per token, so nobody is served another caller's answer. */
const ENDPOINT_TTL_MS = 5 * 60 * 1000
const ENDPOINT_MAX = 500
const endpoints = new Map<string, { at: number; url: string }>()

/**
 * The store's GraphQL endpoint: `secure_url` from the BigCommerce API, plus /graphql.
 * Needs the store's API access token, which is what proves the caller may use the store.
 */
export async function getGraphQLEndpoint(store: string, accessToken: string): Promise<string> {
	const key = `${store}:${createHash("sha256").update(accessToken).digest("hex")}`
	const hit = endpoints.get(key)
	if (hit && Date.now() - hit.at < ENDPOINT_TTL_MS) return hit.url

	const info = await getStoreInfo(store, accessToken)
	const url = `${await publicHttpsOrigin(info?.secure_url)}/graphql`

	if (endpoints.size >= ENDPOINT_MAX) endpoints.clear()
	endpoints.set(key, { at: Date.now(), url })
	return url
}

/** fetch for storefront calls: never cached, and a redirect is an error, not a new destination. */
export const storefrontFetch: typeof fetch = (input, init) => fetch(input, { ...init, redirect: "error", cache: "no-store" })

/** Turns a thrown error into a response body and status, without passing upstream detail along. */
export function errorResponse(error: unknown, fallback: string): { status: number; body: { error: string } } {
	if (error instanceof StoreRequestError) return { status: error.status, body: { error: error.message } }
	return { status: 500, body: { error: fallback } }
}
