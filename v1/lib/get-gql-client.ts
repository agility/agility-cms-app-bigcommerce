import { ApolloClient, InMemoryCache, ApolloLink, HttpLink, from } from '@apollo/client';
import { onError } from "@apollo/client/link/error";
import { storefrontFetch } from './bc-store';

interface Props {
	/** The full GraphQL endpoint, from getGraphQLEndpoint(). Never taken from the request. */
	graphqlUrl: string
	token: string
}

export const getGQLClient = ({ graphqlUrl, token }: Props) => {


	const errorLink = onError(({ graphQLErrors, networkError }) => {
		if (graphQLErrors)
			graphQLErrors.forEach(({ message, locations, path }) =>
				console.warn(
					`[GraphQL error]: Message: ${message}, Location: ${locations}, Path: ${path}`
				)
			);
		if (networkError) console.warn(`[Network error]: ${networkError}`);
	});


	const httpLink = new HttpLink({ uri: graphqlUrl, fetch: storefrontFetch })


	const headerLink = new ApolloLink((operation, forward) => {
		// add the authorization to the headers
		operation.setContext(({ headers = {} }) => ({
			headers: {
				...headers,
				authorization: `Bearer ${token}`,
			}
		}));

		return forward(operation);
	})


	// One client, and one cache, per request. Each request is for one store with
	// one token, and its results must not be kept for the next request.
	return new ApolloClient({
		cache: new InMemoryCache(),
		link: from([headerLink, errorLink, httpLink]),
		defaultOptions: {
			query: { fetchPolicy: 'no-cache' },
		},
	});

}
