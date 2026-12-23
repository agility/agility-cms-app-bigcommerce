import { getBigCommerceClient } from "@/lib/bc-auth/auth";
import { QueryParams } from "@/types/QueryParams";
import { NextRequest, NextResponse } from "next/server";

export async function GET(request: NextRequest, response: NextResponse) {

	 const { searchParams } = new URL(request.url);

	const params: QueryParams = {
		account_uuid: searchParams.get('account_uuid') || '',
		code: searchParams.get('code') || '',
		scope: searchParams.get('scope') || '',
		context: searchParams.get('context') || '',
	}

	const bigcommerce = getBigCommerceClient()

	// Nothing from the exchange is logged: the code and the session are credentials.
	await bigcommerce.authorize(params)

	return NextResponse.json({authorized: true})
}
