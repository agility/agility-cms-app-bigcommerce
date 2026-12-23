import { bearerToken, errorResponse, getGraphQLEndpoint, parseStore, requiredHeader, StoreRequestError } from "@/lib/bc-store";
import { getGQLClient } from "@/lib/get-gql-client";
import { gql } from "@apollo/client";

import { NextApiRequest, NextApiResponse } from "next";

/**
 * One product, by entity ID.
 *
 * Query: store ("stores/<hash>"), entityID.
 * Headers: Authorization (the storefront GraphQL token) and X-Auth-Token (the
 * store's API access token, used to look the storefront address up).
 */
export default async function handler(request: NextApiRequest, response: NextApiResponse) {

	response.setHeader('Cache-Control', 'private, no-store')

	try {
		const store = parseStore(request.query.store)
		const token = bearerToken(request.headers.authorization)
		const accessToken = requiredHeader(request.headers['x-auth-token'], 'X-Auth-Token')
		const entityID = `${request.query.entityID || ''}`
		if (!/^\d{1,12}$/.test(entityID)) throw new StoreRequestError("Invalid entityID.", 400)

		const graphqlUrl = await getGraphQLEndpoint(store, accessToken)
		const client = getGQLClient({ graphqlUrl, token })
		const { data } = await client.query({

			query: gql`{
		 site {
			product(entityId: ${entityID}) {
				id
				entityId
				name
				plainTextDescription
				defaultImage {
					url(width: 640)
				}
				inventory {
					isInStock
					aggregated {
						availableToSell
						warningLevel
					}
				}
				availabilityV2 {
					status
					description
				}

				reviewSummary {
					summationOfRatings
					numberOfReviews
				}
				prices {
					price {
						value
						currencyCode
					}
				}
			}
		}
	}
			`})

		return response.status(200).json(data.site?.product || null)
	} catch (error) {
		if (!(error instanceof StoreRequestError)) console.error("[bigcommerce] get-product failed")
		const { status, body } = errorResponse(error, "Could not get the product.")
		return response.status(status).json(body)
	}

}
