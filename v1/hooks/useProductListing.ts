import useSWR from "swr"

interface Props {
	/** "stores/<hash>" */
	store: string
	/** The store's API access token: the server uses it to look the storefront up. */
	accessToken: string
	/** The storefront GraphQL token. */
	token: string
	search: string
	cursor: string
}


export default function useProductListing({ store, accessToken, token, search, cursor }: Props) {

	const { data, error, isLoading } = useSWR(`/api/get-products-${token}-${store}-${search}-${cursor}`, async () => {

		if (!store || !accessToken || !token) return null

		const res = await fetch(`/api/get-products?store=${encodeURIComponent(store)}&search=${encodeURIComponent(search)}&cursor=${encodeURIComponent(cursor)}`, {
			method: "GET",
			headers: {
				'Accept': 'application/json',
				'Authorization': 'Bearer ' + token,
				'X-Auth-Token': accessToken,
			}
		})

		if (res.ok) {
			const data = await res.json()

			return data?.site?.search?.searchProducts?.products || {}
		}

		throw new Error("Could not get Products")

	})

	return {
		products: data,
		isLoading,
		error
	}

}