import { bearerToken, errorResponse, parseStore, StoreRequestError } from "@/lib/bc-store";
import { NextApiRequest, NextApiResponse } from "next";

export default async function handler(request: NextApiRequest, response: NextApiResponse) {

	// The answer is a token: it belongs to this caller only.
	response.setHeader('Cache-Control', 'private, no-store')

	try {
		const store = parseStore(request.query.store)
		const token = bearerToken(request.headers.authorization)

		const url = `https://api.bigcommerce.com/${store}/v3/storefront/api-token`

		const tokenRes = await fetch(url, {
			method: 'POST',
			headers: {
				'Accept': 'application/json',
				'Content-Type': 'application/json',
				'X-Auth-Token': token
			},
			body: JSON.stringify({
				"allowed_cors_origins": [

				],
				"channel_id": 1,
				"expires_at": 1885635176
			})
		})

		if (!tokenRes.ok) {
			const denied = tokenRes.status === 401 || tokenRes.status === 403
			throw new StoreRequestError("Error creating token", denied ? tokenRes.status : 502)
		}

		const gqlToken = await tokenRes.json()

		return response.status(200)
			.json(gqlToken?.data?.token || { token: null })
	} catch (error) {
		const { status, body } = errorResponse(error, "Error creating token")
		return response.status(status).json(body)
	}
}
