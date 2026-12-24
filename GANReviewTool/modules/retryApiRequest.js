/**
 * Run an API request, and try again a few times if there's a temporary network or server problem. Only use this for requests that are safe to repeat: reading, or replacing the entire text of a page. Don't use it for appending, because sometimes the edit was saved and only the response got lost.
 *
 * @param {Function} sendRequest Sends the request, and returns the promise from mw.Api. Called once per attempt.
 * @param {number[]} [delaysInSeconds] How long to wait before each retry
 * @return {Promise<Object>} The API response. Rejects with an Error if it still fails with "http", or with the API error code (a string, same as mw.Api) for all other errors.
 */
export async function retryApiRequest( sendRequest, delaysInSeconds = [ 2, 5, 10 ] ) {
	for ( let attempt = 0; ; attempt++ ) {
		let code, details;
		try {
			// mw.Api rejects with two arguments. `await` only gives us the first one, so use .then() to get both.
			return await new Promise( ( resolve, reject ) => {
				sendRequest().then( resolve, ( ...args ) => {
					[ code, details ] = args;
					reject( code );
				} );
			} );
		} catch ( err ) {
			if ( isTemporaryError( code, details ) && attempt < delaysInSeconds.length ) {
				await new Promise( ( resolve ) => {
					setTimeout( resolve, delaysInSeconds[ attempt ] * 1000 );
				} );
				continue;
			}
			if ( code === 'http' ) {
				throw new Error( getHttpErrorMessage( details, attempt + 1 ) );
			}
			throw err;
		}
	}
}

function isTemporaryError( code, details ) {
	if ( code === 'http' ) {
		// "abort" means it was canceled on purpose
		return !( details && details.textStatus === 'abort' );
	}
	return /^internal_api_error_DB/.test( code );
}

/**
 * "http" by itself doesn't help with debugging. Say whether it was a timeout, a dropped connection (status 0), a server error (status 5xx), etc.
 */
function getHttpErrorMessage( details, numberOfAttempts ) {
	const textStatus = details && details.textStatus;
	const httpStatus = details && details.xhr && details.xhr.status;
	return `http (textStatus: ${ textStatus }, HTTP status code: ${ httpStatus }, attempts: ${ numberOfAttempts })`;
}
