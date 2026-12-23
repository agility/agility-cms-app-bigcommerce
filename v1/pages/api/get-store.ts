import { bearerToken, errorResponse, getStoreInfo, parseStore } from "@/lib/bc-store";
import { NextApiRequest, NextApiResponse } from "next";

export default async function handler(request: NextApiRequest, response: NextApiResponse) {

	// Depends on the caller's token, so it is never shared.
	response.setHeader('Cache-Control', 'private, no-store')

	try {
		const store = parseStore(request.query.store)
		const token = bearerToken(request.headers.authorization)

		const res = await getStoreInfo(store, token)

		return response.status(200).json(res || { res: null })
	} catch (error) {
		const { status, body } = errorResponse(error, "Error getting store info")
		return response.status(status).json(body)
	}

}
