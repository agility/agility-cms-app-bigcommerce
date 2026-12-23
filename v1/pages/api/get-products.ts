import { bearerToken, errorResponse, getGraphQLEndpoint, parseStore, requiredHeader, StoreRequestError } from "@/lib/bc-store";
import { getGQLClient } from "@/lib/get-gql-client";
import { gql } from "@apollo/client";

import { NextApiRequest, NextApiResponse } from "next";

/**
 * A page of products matching a search.
 *
 * Query: store ("stores/<hash>"), search, cursor.
 * Headers: Authorization (the storefront GraphQL token) and X-Auth-Token (the
 * store's API access token, used to look the storefront address up).
 */
export default async function handler(request: NextApiRequest, response: NextApiResponse) {

	response.setHeader('Cache-Control', 'private, no-store')

	try {
		const store = parseStore(request.query.store)
		const token = bearerToken(request.headers.authorization)
		const accessToken = requiredHeader(request.headers['x-auth-token'], 'X-Auth-Token')

		// Written into the query as GraphQL string literals. JSON's escaping is valid there.
		const cursor = JSON.stringify(`${request.query.cursor || ''}`)
		const search = JSON.stringify(`${request.query.search || ''}`.replaceAll("\"", ""))

		const graphqlUrl = await getGraphQLEndpoint(store, accessToken)
		const client = getGQLClient({ graphqlUrl, token })

		const { data } = await client.query({

			query: gql`{
	  site {
	    search {
	      searchProducts(filters: { searchTerm: ${search} }) {
	        products (first:10, after: ${cursor}){
				 collectionInfo {
	            totalItems
	          }
	          pageInfo {
	            startCursor
	            endCursor
	            hasNextPage
	            hasPreviousPage
	          }
	          edges {
					cursor
	            node {
	              entityId
	              id
	              sku
	              name
	              plainTextDescription
	              path
					  defaultImage {
	                url100wide: url(width: 100)
	                url640wide: url(width: 640)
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
					  prices {
	                price {
	                  currencyCode
	                  value
	                }
	              }

	            }
	          }
	        }
	      }
	    }
	  }
	}
			`})

		return response.status(200).json(data || { data: null })
	} catch (error) {
		if (!(error instanceof StoreRequestError)) console.error("[bigcommerce] get-products failed")
		const { status, body } = errorResponse(error, "Could not get products.")
		return response.status(status).json(body)
	}

}
