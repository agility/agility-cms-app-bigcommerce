import useSWR from "swr"
import useGraphQLToken from "./useGraphQLToken"

interface Props {
	store: string
	token: string
	entityID?: number
}


export default function useProductDetails({ store, token, entityID }: Props) {

	const { gqlToken } = useGraphQLToken({ store, token: token })

	const { data, error, isLoading } = useSWR(`/api/get-product-detail-${store}-${gqlToken}-${entityID}`, async () => {

		if (!store || !token || !gqlToken || !entityID) return null

		const res = await fetch(`/api/get-product?store=${encodeURIComponent(store)}&entityID=${entityID}`, {
			method: "GET",
			headers: {
				'Accept': 'application/json',
				'Authorization': 'Bearer ' + gqlToken,
				// the store's API token: the server uses it to look the storefront up
				'X-Auth-Token': token
			}
		})

		if (res.ok) {
			const data = await res.json()
			return data
		}

		throw new Error(`Could not get Product for entity ID ${entityID}`)

	})

	return {
		productDetail: data,
		isLoading,
		error
	}

}